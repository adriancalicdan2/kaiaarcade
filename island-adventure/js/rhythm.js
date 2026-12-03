export const DIRECTIONS = Object.freeze(["up", "down", "left", "right"]);
export const JUDGEMENTS = Object.freeze(["Perfect", "Great", "Good", "Miss"]);
export const DEFAULT_APPROACH_MS = 1500;
export const TIMING_WINDOWS = Object.freeze({ perfect: 45, great: 90, good: 150 });
export const JUDGEMENT_POINTS = Object.freeze({ perfect: 1000, great: 800, good: 500, miss: 0 });
export const GRADE_THRESHOLDS = Object.freeze([
  Object.freeze({ grade: "S", minAccuracy: 100 }),
  Object.freeze({ grade: "A", minAccuracy: 95 }),
  Object.freeze({ grade: "B", minAccuracy: 85 }),
  Object.freeze({ grade: "C", minAccuracy: 70 }),
  Object.freeze({ grade: "D", minAccuracy: 0 }),
]);

export const DEFAULT_RHYTHM_SETTINGS = Object.freeze({
  approachMs: DEFAULT_APPROACH_MS,
  timingWindows: TIMING_WINDOWS,
  scoring: JUDGEMENT_POINTS,
  grades: GRADE_THRESHOLDS,
});

const DIRECTION_SET = new Set(DIRECTIONS);
const GRADE_KEYS = new Set(["approachMs", "timingWindows", "scoring", "grades"]);
const monotonicClock = () => globalThis.performance?.now?.() ?? Date.now();

function assertFiniteNonNegative(value, label) {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`${label} must be a finite, non-negative number.`);
  }
}

function validateSettings(settings = {}) {
  if (!settings || typeof settings !== "object" || Array.isArray(settings)) {
    throw new TypeError("Rhythm settings must be an object.");
  }
  for (const key of Object.keys(settings)) {
    if (!GRADE_KEYS.has(key)) throw new TypeError(`Unknown rhythm setting: ${key}.`);
  }

  const resolved = {
    approachMs: settings.approachMs ?? DEFAULT_RHYTHM_SETTINGS.approachMs,
    timingWindows: {
      ...DEFAULT_RHYTHM_SETTINGS.timingWindows,
      ...(settings.timingWindows ?? {}),
    },
    scoring: {
      ...DEFAULT_RHYTHM_SETTINGS.scoring,
      ...(settings.scoring ?? {}),
    },
    grades: (settings.grades ?? DEFAULT_RHYTHM_SETTINGS.grades).map((item) => ({ ...item })),
  };
  assertFiniteNonNegative(resolved.approachMs, "approachMs");

  const { perfect, great, good } = resolved.timingWindows;
  for (const [name, value] of Object.entries(resolved.timingWindows)) {
    assertFiniteNonNegative(value, `timingWindows.${name}`);
  }
  if (perfect > great || great > good) {
    throw new RangeError("Timing windows must be ordered perfect <= great <= good.");
  }

  const { perfect: perfectScore, great: greatScore, good: goodScore, miss } = resolved.scoring;
  for (const [name, value] of Object.entries(resolved.scoring)) {
    assertFiniteNonNegative(value, `scoring.${name}`);
  }
  if (perfectScore <= 0 || greatScore > perfectScore || goodScore > greatScore || miss > goodScore) {
    throw new RangeError("Scoring values must descend from a positive Perfect score to Miss.");
  }

  if (!Array.isArray(resolved.grades) || resolved.grades.length === 0) {
    throw new TypeError("At least one grade threshold is required.");
  }
  const seenGrades = new Set();
  for (const item of resolved.grades) {
    if (!item || typeof item.grade !== "string" || !item.grade.trim()
      || !Number.isFinite(item.minAccuracy) || item.minAccuracy < 0 || item.minAccuracy > 100
      || seenGrades.has(item.grade)) {
      throw new TypeError("Grade thresholds require unique names and accuracy values from 0 to 100.");
    }
    seenGrades.add(item.grade);
  }
  resolved.grades.sort((a, b) => b.minAccuracy - a.minAccuracy);
  if (resolved.grades.at(-1).minAccuracy !== 0) {
    throw new RangeError("The lowest grade threshold must include 0% accuracy.");
  }
  return resolved;
}

function validateDirection(direction) {
  if (!DIRECTION_SET.has(direction)) {
    throw new TypeError(`Direction must be one of: ${DIRECTIONS.join(", ")}.`);
  }
}

function validateChartTime(clockMs) {
  assertFiniteNonNegative(clockMs, "Chart clock");
}

function targetTimeOf(spec) {
  return spec.targetTimestamp ?? spec.timestamp;
}

export function createBeatmap(noteSpecs, { approachMs = DEFAULT_RHYTHM_SETTINGS.approachMs } = {}) {
  if (!Array.isArray(noteSpecs)) throw new TypeError("Beatmap notes must be an array.");
  assertFiniteNonNegative(approachMs, "approachMs");
  const ids = new Set();
  const notes = [];

  noteSpecs.forEach((spec, index) => {
    if (!spec || typeof spec !== "object" || Array.isArray(spec)) {
      throw new TypeError(`Beatmap note ${index} must be an object.`);
    }
    const targetTimestamp = targetTimeOf(spec);
    assertFiniteNonNegative(targetTimestamp, `Beatmap note ${index} timestamp`);
    const noteApproachMs = spec.approachMs ?? approachMs;
    assertFiniteNonNegative(noteApproachMs, `Beatmap note ${index} approachMs`);
    const directions = spec.directions ?? [spec.direction];
    if (!Array.isArray(directions) || directions.length === 0) {
      throw new TypeError(`Beatmap note ${index} must contain at least one direction.`);
    }
    const chord = directions.length > 1 || Array.isArray(spec.directions);
    const baseId = spec.id == null ? `note-${index + 1}` : String(spec.id);
    for (const direction of directions) {
      validateDirection(direction);
      const id = chord ? `${baseId}:${direction}` : baseId;
      if (ids.has(id)) throw new TypeError(`Beatmap note IDs must be unique (${id}).`);
      ids.add(id);
      notes.push({
        id,
        direction,
        timestamp: targetTimestamp,
        targetTimestamp,
        approachMs: noteApproachMs,
        spawnTimestamp: targetTimestamp - noteApproachMs,
        status: "pending",
        judgement: null,
        resolvedAt: null,
        offsetMs: null,
        score: 0,
      });
    }
  });

  notes.sort((a, b) => a.targetTimestamp - b.targetTimestamp);
  return { notes };
}

export function generateBeatmap({
  bpm,
  count,
  startTimeMs = 0,
  directions = DIRECTIONS,
  approachMs = DEFAULT_RHYTHM_SETTINGS.approachMs,
} = {}) {
  if (!Number.isFinite(bpm) || bpm <= 0) throw new RangeError("bpm must be a positive finite number.");
  if (!Number.isInteger(count) || count < 0) throw new RangeError("count must be a non-negative whole number.");
  assertFiniteNonNegative(startTimeMs, "startTimeMs");
  if (!Array.isArray(directions) || directions.length === 0) {
    throw new TypeError("Generation directions must be a non-empty array.");
  }
  const usedDirections = new Set();
  for (const direction of directions) {
    validateDirection(direction);
    if (usedDirections.has(direction)) throw new TypeError(`Generation direction repeated: ${direction}.`);
    usedDirections.add(direction);
  }
  const beatMs = 60000 / bpm;
  const notes = Array.from({ length: count }, (_, index) => ({
    id: `beat-${index + 1}`,
    direction: directions[index % directions.length],
    timestamp: startTimeMs + index * beatMs,
  }));
  return createBeatmap(notes, { approachMs });
}

export function getGrade(accuracy, grades = DEFAULT_RHYTHM_SETTINGS.grades) {
  if (!Number.isFinite(accuracy) || accuracy < 0 || accuracy > 100) {
    throw new RangeError("Accuracy must be between 0 and 100.");
  }
  const settings = validateSettings({ grades });
  return settings.grades.find((item) => accuracy >= item.minAccuracy).grade;
}

function accuracyFor(score, noteCount, perfectScore) {
  return noteCount === 0 ? 0 : (score / (noteCount * perfectScore)) * 100;
}

function rounded(value) {
  return Number(value.toFixed(2));
}

function refreshAccuracy(session) {
  session.accuracy = rounded(accuracyFor(session.score, session.notes.length, session.settings.scoring.perfect));
  session.grade = session.notes.length === 0
    ? "N/A"
    : getGrade(accuracyFor(session.score, session.notes.length, session.settings.scoring.perfect), session.settings.grades);
}

export function createRhythmSession(chart, {
  countdownMs = 0,
  now = monotonicClock,
  settings = {},
} = {}) {
  if (!chart || !Array.isArray(chart.notes)) throw new TypeError("A beatmap created by createBeatmap is required.");
  assertFiniteNonNegative(countdownMs, "countdownMs");
  if (typeof now !== "function") throw new TypeError("now must be a clock function.");
  const resolvedSettings = validateSettings(settings);
  const normalizedChart = createBeatmap(chart.notes, { approachMs: resolvedSettings.approachMs });
  const notes = normalizedChart.notes;
  const judgementCounts = { Perfect: 0, Great: 0, Good: 0, Miss: 0 };
  return {
    status: "ready",
    notes,
    settings: resolvedSettings,
    countdownMs,
    countdownEndsAt: null,
    countdownRemainingMs: 0,
    pausedFrom: null,
    now,
    lastChartTimeMs: null,
    startedAt: null,
    endedAt: null,
    score: 0,
    accuracy: 0,
    combo: 0,
    maxCombo: 0,
    judgementCounts,
    grade: notes.length === 0 ? "N/A" : getGrade(0, resolvedSettings.grades),
    finalResult: null,
  };
}

function readNow(session, nowMs) {
  const value = nowMs ?? session.now();
  assertFiniteNonNegative(value, "Session clock");
  return value;
}

export function startRhythmSession(session, {
  countdownMs = session.countdownMs,
  nowMs,
} = {}) {
  if (session.status !== "ready") throw new Error("Only a ready rhythm session can be started.");
  assertFiniteNonNegative(countdownMs, "countdownMs");
  const now = readNow(session, nowMs);
  if (countdownMs > 0) {
    session.status = "countdown";
    session.countdownRemainingMs = countdownMs;
    session.countdownEndsAt = now + countdownMs;
  } else {
    session.status = "playing";
    session.startedAt = now;
  }
  return session;
}

function assertMonotonicChartTime(session, chartTimeMs) {
  validateChartTime(chartTimeMs);
  if (session.lastChartTimeMs !== null && chartTimeMs < session.lastChartTimeMs) {
    throw new RangeError("Chart clock cannot move backwards during a session.");
  }
}

function resolveNote(session, note, judgement, clockMs, offsetMs = null) {
  note.status = judgement === "Miss" ? "missed" : "hit";
  note.judgement = judgement;
  note.resolvedAt = clockMs;
  note.offsetMs = offsetMs;
  note.score = session.settings.scoring[judgement.toLowerCase()];
  session.score += note.score;
  session.judgementCounts[judgement] += 1;
  if (judgement === "Miss") {
    session.combo = 0;
  } else {
    session.combo += 1;
    session.maxCombo = Math.max(session.maxCombo, session.combo);
  }
  refreshAccuracy(session);
}

function markOverdueNotes(session, clockMs) {
  const deadline = session.settings.timingWindows.good;
  for (const note of session.notes) {
    if (note.status === "pending" && clockMs > note.targetTimestamp + deadline) {
      resolveNote(session, note, "Miss", clockMs);
    }
  }
}

export function updateRhythmSession(session, chartTimeMs, nowMs) {
  validateChartTime(chartTimeMs);
  const now = readNow(session, nowMs);
  if (session.status === "countdown" && now >= session.countdownEndsAt) {
    session.status = "playing";
    session.startedAt = now;
    session.countdownEndsAt = null;
    session.countdownRemainingMs = 0;
  }
  if (session.status !== "playing") return session;
  assertMonotonicChartTime(session, chartTimeMs);
  session.lastChartTimeMs = chartTimeMs;
  markOverdueNotes(session, chartTimeMs);
  return session;
}

export function getVisibleNotes(session, chartTimeMs) {
  validateChartTime(chartTimeMs);
  const visibleThrough = session.settings.timingWindows.good;
  return session.notes
    .filter((note) => note.status === "pending"
      && note.spawnTimestamp <= chartTimeMs
      && chartTimeMs <= note.targetTimestamp + visibleThrough)
    .map((note) => ({ ...note }));
}

function judgeOne(session, direction, chartTimeMs) {
  const matches = session.notes
    .filter((note) => note.status === "pending" && note.direction === direction)
    .map((note) => ({ note, offset: chartTimeMs - note.targetTimestamp, absOffset: Math.abs(chartTimeMs - note.targetTimestamp) }))
    .filter(({ absOffset }) => absOffset <= session.settings.timingWindows.good)
    .sort((a, b) => a.absOffset - b.absOffset
      || a.note.targetTimestamp - b.note.targetTimestamp
      || a.note.id.localeCompare(b.note.id));
  if (matches.length === 0) return null;

  const { note, offset } = matches[0];
  const distance = Math.abs(offset);
  const windows = session.settings.timingWindows;
  const judgement = distance <= windows.perfect ? "Perfect"
    : distance <= windows.great ? "Great"
      : "Good";
  resolveNote(session, note, judgement, chartTimeMs, offset);
  return { noteId: note.id, direction, judgement, offsetMs: offset, score: note.score };
}

export function judgePress(session, direction, chartTimeMs) {
  validateDirection(direction);
  validateChartTime(chartTimeMs);
  if (session.status !== "playing") return null;
  assertMonotonicChartTime(session, chartTimeMs);
  session.lastChartTimeMs = chartTimeMs;
  markOverdueNotes(session, chartTimeMs);
  return judgeOne(session, direction, chartTimeMs);
}

export function judgePresses(session, directions, chartTimeMs) {
  if (!Array.isArray(directions) || directions.length === 0) {
    throw new TypeError("A press event must contain at least one direction.");
  }
  const seen = new Set();
  for (const direction of directions) {
    validateDirection(direction);
    if (seen.has(direction)) throw new TypeError(`Direction repeated in one press event: ${direction}.`);
    seen.add(direction);
  }
  validateChartTime(chartTimeMs);
  if (session.status !== "playing") return [];
  assertMonotonicChartTime(session, chartTimeMs);
  session.lastChartTimeMs = chartTimeMs;
  markOverdueNotes(session, chartTimeMs);
  return directions.map((direction) => ({
    direction,
    result: judgeOne(session, direction, chartTimeMs),
  }));
}

export function pauseRhythmSession(session, nowMs) {
  if (session.status !== "countdown" && session.status !== "playing") {
    throw new Error("Only a countdown or playing rhythm session can be paused.");
  }
  const now = readNow(session, nowMs);
  session.pausedFrom = session.status;
  if (session.status === "countdown") {
    session.countdownRemainingMs = Math.max(0, session.countdownEndsAt - now);
    session.countdownEndsAt = null;
  }
  session.status = "paused";
  return session;
}

export function resumeRhythmSession(session, nowMs) {
  if (session.status !== "paused") throw new Error("Only a paused rhythm session can be resumed.");
  const now = readNow(session, nowMs);
  if (session.pausedFrom === "countdown") {
    if (session.countdownRemainingMs > 0) {
      session.status = "countdown";
      session.countdownEndsAt = now + session.countdownRemainingMs;
    } else {
      session.status = "playing";
      session.startedAt = now;
    }
  } else {
    session.status = "playing";
  }
  session.pausedFrom = null;
  return session;
}

export function getRhythmStats(session) {
  return {
    score: session.score,
    accuracy: session.accuracy,
    combo: session.combo,
    maxCombo: session.maxCombo,
    totalNotes: session.notes.length,
    resolvedNotes: session.notes.length - session.notes.filter((note) => note.status === "pending").length,
    judgementCounts: { ...session.judgementCounts },
    grade: session.grade,
  };
}

export function endRhythmSession(session, nowMs) {
  if (session.finalResult) return session.finalResult;
  const endedAt = readNow(session, nowMs);
  session.status = "ended";
  session.endedAt = endedAt;
  const stats = getRhythmStats(session);
  session.finalResult = Object.freeze({
    ...stats,
    judgementCounts: Object.freeze({ ...stats.judgementCounts }),
    grade: session.notes.length === 0 ? "N/A" : stats.grade,
    endedAt,
  });
  return session.finalResult;
}
