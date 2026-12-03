import test from "node:test";
import assert from "node:assert/strict";
import {
  DIRECTIONS,
  DEFAULT_RHYTHM_SETTINGS,
  createBeatmap,
  createRhythmSession,
  endRhythmSession,
  generateBeatmap,
  getRhythmStats,
  getVisibleNotes,
  judgePress,
  judgePresses,
  pauseRhythmSession,
  resumeRhythmSession,
  startRhythmSession,
  updateRhythmSession,
} from "../js/rhythm.js";

function playingSession(notes, options = {}) {
  const session = createRhythmSession(createBeatmap(notes), options);
  startRhythmSession(session, { nowMs: 0 });
  return session;
}

test("beatmap helpers generate canonical directions, timestamps, approach times, and chords", () => {
  assert.deepEqual(DIRECTIONS, ["up", "down", "left", "right"]);
  const generated = generateBeatmap({
    bpm: 120,
    count: 5,
    startTimeMs: 250,
    directions: ["left", "right"],
    approachMs: 800,
  });
  assert.deepEqual(generated.notes.map((note) => [note.direction, note.timestamp]), [
    ["left", 250],
    ["right", 750],
    ["left", 1250],
    ["right", 1750],
    ["left", 2250],
  ]);
  assert.equal(generated.notes[0].spawnTimestamp, -550);
  assert.equal(generated.notes[0].status, "pending");
  assert.equal(generated.notes[0].judgement, null);

  const chord = createBeatmap([{ id: "chord", directions: ["up", "down"], timestamp: 1000 }]);
  assert.deepEqual(chord.notes.map(({ id, direction }) => [id, direction]), [
    ["chord:up", "up"],
    ["chord:down", "down"],
  ]);
});

test("beatmap and generator reject malformed directions, times, and parameters", () => {
  assert.throws(() => createBeatmap([{ direction: "north", timestamp: 1 }]), TypeError);
  assert.throws(() => createBeatmap([{ direction: "up", timestamp: Number.NaN }]), RangeError);
  assert.throws(() => createBeatmap([{ direction: "up", timestamp: 1, approachMs: -1 }]), RangeError);
  assert.throws(() => createBeatmap([
    { id: "same", direction: "up", timestamp: 1 },
    { id: "same", direction: "down", timestamp: 2 },
  ]), TypeError);
  assert.throws(() => generateBeatmap({ bpm: 0, count: 1 }), RangeError);
  assert.throws(() => generateBeatmap({ bpm: 120, count: 1.5 }), RangeError);
  assert.throws(() => generateBeatmap({ bpm: 120, count: 2, directions: ["up", "up"] }), TypeError);
});

test("session countdown pauses and resumes with its remaining time", () => {
  let now = 0;
  const session = createRhythmSession(createBeatmap([{ direction: "up", timestamp: 1000 }]), {
    countdownMs: 500,
    now: () => now,
  });
  startRhythmSession(session);
  assert.equal(session.status, "countdown");
  updateRhythmSession(session, 0, 499);
  assert.equal(session.status, "countdown");

  now = 200;
  pauseRhythmSession(session);
  assert.equal(session.status, "paused");
  assert.equal(session.countdownRemainingMs, 300);
  now = 3000;
  resumeRhythmSession(session);
  assert.equal(session.status, "countdown");
  updateRhythmSession(session, 0, 3299);
  assert.equal(session.status, "countdown");
  updateRhythmSession(session, 0, 3300);
  assert.equal(session.status, "playing");
  pauseRhythmSession(session, 3301);
  assert.equal(judgePress(session, "up", 1000), null);
  resumeRhythmSession(session, 5000);
  assert.equal(session.status, "playing");
});

test("visible notes follow their approach timestamps and leave view after resolution", () => {
  const session = playingSession([{ direction: "up", timestamp: 1000, approachMs: 400 }]);
  assert.deepEqual(getVisibleNotes(session, 599), []);
  assert.equal(getVisibleNotes(session, 600)[0].direction, "up");
  assert.equal(getVisibleNotes(session, 1150).length, 1);
  assert.deepEqual(getVisibleNotes(session, 1151), []);
  assert.equal(judgePress(session, "up", 1000).judgement, "Perfect");
  assert.deepEqual(getVisibleNotes(session, 1000), []);
});

test("presses are judged by configurable windows and overdue notes miss once", () => {
  const session = playingSession([
    { direction: "up", timestamp: 1000 },
    { direction: "down", timestamp: 1500 },
    { direction: "left", timestamp: 2000 },
    { direction: "right", timestamp: 2500 },
  ]);
  assert.equal(judgePress(session, "up", 1045).judgement, "Perfect");
  assert.equal(judgePress(session, "down", 1585).judgement, "Great");
  assert.equal(judgePress(session, "left", 2150).judgement, "Good");
  updateRhythmSession(session, 2651, 2651);
  assert.equal(session.notes[3].judgement, "Miss");
  assert.equal(judgePress(session, "right", 2651), null);

  assert.equal(session.score, 2300);
  assert.equal(session.accuracy, 57.5);
  assert.equal(session.combo, 0);
  assert.equal(session.maxCombo, 3);
  assert.deepEqual(session.judgementCounts, { Perfect: 1, Great: 1, Good: 1, Miss: 1 });
  assert.deepEqual(getRhythmStats(session), {
    score: 2300,
    accuracy: 57.5,
    combo: 0,
    maxCombo: 3,
    totalNotes: 4,
    resolvedNotes: 4,
    judgementCounts: { Perfect: 1, Great: 1, Good: 1, Miss: 1 },
    grade: "D",
  });
});

test("simultaneous-direction chords judge each key and cannot score a note twice", () => {
  const session = playingSession([
    { id: "chord", directions: ["up", "left"], timestamp: 1200 },
  ]);
  const results = judgePresses(session, ["left", "up"], 1200);
  assert.deepEqual(results.map(({ result }) => result.judgement), ["Perfect", "Perfect"]);
  assert.equal(session.score, 2000);
  assert.equal(session.combo, 2);
  assert.equal(judgePress(session, "up", 1200), null);
  assert.equal(session.score, 2000);
  assert.equal(session.judgementCounts.Perfect, 2);
  assert.throws(() => judgePresses(session, ["up", "up"], 1200), TypeError);
});

test("invalid and backwards clocks are rejected without changing session progress", () => {
  const session = playingSession([{ direction: "up", timestamp: 1000 }]);
  assert.throws(() => updateRhythmSession(session, Number.POSITIVE_INFINITY, 1), RangeError);
  assert.throws(() => judgePress(session, "up", Number.NaN), RangeError);
  updateRhythmSession(session, 100, 100);
  assert.throws(() => updateRhythmSession(session, 99, 101), RangeError);
  assert.equal(session.lastChartTimeMs, 100);
  assert.equal(session.notes[0].status, "pending");
  assert.throws(() => getVisibleNotes(session, -1), RangeError);
});

test("final result is derived, stable, and supports empty charts", () => {
  const session = playingSession([
    { id: "one", direction: "right", timestamp: 500 },
  ]);
  judgePress(session, "right", 500);
  const result = endRhythmSession(session, 600);
  assert.equal(session.status, "ended");
  assert.equal(result.score, DEFAULT_RHYTHM_SETTINGS.scoring.perfect);
  assert.equal(result.accuracy, 100);
  assert.equal(result.grade, "S");
  assert.equal(result.maxCombo, 1);
  assert.equal(result.endedAt, 600);
  assert.equal(Object.isFrozen(result), true);
  assert.equal(endRhythmSession(session, 700), result);

  const empty = createRhythmSession(createBeatmap([]));
  startRhythmSession(empty, { nowMs: 0 });
  assert.equal(endRhythmSession(empty, 1).grade, "N/A");
});

test("settings are configurable and invalid timing/scoring orders are rejected", () => {
  const session = createRhythmSession(createBeatmap([{ direction: "down", timestamp: 500 }]), {
    settings: {
      timingWindows: { perfect: 10, great: 20, good: 30 },
      scoring: { perfect: 500, great: 400, good: 200, miss: 0 },
      grades: [{ grade: "Top", minAccuracy: 100 }, { grade: "Pass", minAccuracy: 0 }],
    },
  });
  startRhythmSession(session, { nowMs: 0 });
  assert.equal(judgePress(session, "down", 515).judgement, "Great");
  assert.equal(session.score, 400);
  assert.equal(session.grade, "Pass");
  assert.throws(() => createRhythmSession(createBeatmap([]), {
    settings: { timingWindows: { perfect: 20, great: 10 } },
  }), RangeError);
  assert.throws(() => createRhythmSession(createBeatmap([]), {
    settings: { scoring: { perfect: 10, great: 20 } },
  }), RangeError);
});
