const NOTES = {
  ui: [659, 784],
  encounter: [523, 659, 784],
  catch: [523, 659, 784, 1047],
  shiny: [659, 880, 1175, 1568],
  legendary: [392, 523, 659, 784, 1047],
  reward: [784, 988, 1175],
  skill: [587, 784, 988, 1319],
  crit: [880, 1175, 1568],
  fever: [523, 659, 784, 1047, 1319],
  teleport: [440, 659, 880, 1319],
  fusion: [523, 784, 1047, 1568],
  fail: [392, 349],
  step: [180],
};

export const AMBIENT_TRACKS = Object.freeze([
  { id: 0, name: "Island Breeze", notes: [392, 523, 659, 523, 440, 587, 698, 587], wave: "sine", intervalMs: 750 },
  { id: 1, name: "Sunset Lullaby", notes: [349, 440, 523, 659, 587, 523, 440, 392], wave: "triangle", intervalMs: 820 },
  { id: 2, name: "Starlight Arcade", notes: [523, 659, 784, 1047, 784, 659, 587, 784], wave: "square", intervalMs: 620 },
]);

const RHYTHM_SYNTH_STYLES = {
  pop: { lead: [392, 523, 659, 523, 440, 587, 698, 587], wave: "square", bass: 110 },
  groove: { lead: [330, 392, 494, 587, 523, 494, 392, 440], wave: "triangle", bass: 98 },
  electro: { lead: [523, 659, 784, 988, 1047, 784, 659, 880], wave: "sawtooth", bass: 131 },
};

export function createAudio() {
  let context = null;
  let timer = null;
  let sound = true;
  let sfxVolume = 0.65;
  let musicVolume = 0.18;
  let homeTrack = 0;
  let musicIndex = 0;
  let suspended = false;
  let rhythmTimer = null;
  let activeRhythm = null;

  async function unlock() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return false;
    if (!context) context = new AudioContext();
    if (context.state === "suspended") await context.resume();
    if (!suspended) startMusic();
    return true;
  }

  function tone(frequency, start, duration, volume, type = "square") {
    if (!context || !sound || volume <= 0) return;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);
  }

  function play(name = "ui") {
    if (!context || !sound || sfxVolume <= 0) return;
    const notes = NOTES[name] ?? NOTES.ui;
    const start = context.currentTime + 0.005;
    notes.forEach((note, index) => tone(note, start + index * 0.075, 0.12, sfxVolume * 0.12));
  }

  function stopMusic() {
    if (timer !== null) window.clearInterval(timer);
    timer = null;
  }

  function stopRhythmScheduler() {
    if (rhythmTimer !== null) window.clearInterval(rhythmTimer);
    rhythmTimer = null;
  }

  function scheduleRhythm(state) {
    if (rhythmTimer !== null) return;
    const style = RHYTHM_SYNTH_STYLES[state.style] ?? RHYTHM_SYNTH_STYLES.pop;
    rhythmTimer = window.setInterval(() => {
      if (!context || context.state !== "running" || suspended || state.paused) return;
      const beatSeconds = 60 / state.bpm;
      while (state.startAt + state.nextBeat * beatSeconds <= context.currentTime + 0.12) {
        const beatAt = state.startAt + state.nextBeat * beatSeconds;
        const beat = state.nextBeat;
        tone(style.lead[beat % style.lead.length], beatAt, 0.13, musicVolume * 0.07, style.wave);
        if (beat % 4 === 0) tone(style.bass, beatAt, 0.18, musicVolume * 0.12, "sine");
        if (beat % 2 === 1) tone(880, beatAt, 0.055, musicVolume * 0.035, "triangle");
        state.nextBeat += 1;
      }
    }, 25);
  }

  async function startRhythmTrack(bpm, delayMs = 2000, style = "pop") {
    if (!Number.isFinite(bpm) || bpm <= 0) throw new RangeError("Rhythm tempo must be positive.");
    if (!Number.isFinite(delayMs) || delayMs < 0) throw new RangeError("Rhythm countdown must be non-negative.");
    const unlocked = await unlock();
    stopRhythmScheduler();
    if (activeRhythm) activeRhythm.stopped = true;
    activeRhythm = null;
    stopMusic();
    if (!unlocked || !context) return null;
    const state = {
      bpm,
      style,
      startAt: context.currentTime + delayMs / 1000,
      elapsedMs: 0,
      remainingDelayMs: delayMs,
      nextBeat: 0,
      paused: false,
      stopped: false,
    };
    activeRhythm = state;
    scheduleRhythm(state);
    const getTimeMs = () => {
      if (state.stopped) return state.elapsedMs;
      return state.paused
        ? state.elapsedMs
        : Math.max(0, (context.currentTime - state.startAt) * 1000);
    };
    return {
      getTimeMs,
      pause() {
        if (state.stopped || state.paused) return;
        if (context.currentTime < state.startAt) {
          state.elapsedMs = 0;
          state.remainingDelayMs = (state.startAt - context.currentTime) * 1000;
        } else {
          state.elapsedMs = getTimeMs();
          state.remainingDelayMs = 0;
        }
        state.paused = true;
      },
      async resume() {
        if (state.stopped || !state.paused || !context) return;
        if (context.state === "suspended") await context.resume();
        if (state.stopped || !state.paused) return;
        state.startAt = state.remainingDelayMs > 0
          ? context.currentTime + state.remainingDelayMs / 1000
          : context.currentTime - state.elapsedMs / 1000;
        state.remainingDelayMs = 0;
        state.nextBeat = Math.max(state.nextBeat, Math.floor(state.elapsedMs / (60000 / state.bpm)) + 1);
        state.paused = false;
        scheduleRhythm(state);
      },
      stop() {
        if (state.stopped) return;
        state.elapsedMs = getTimeMs();
        state.stopped = true;
        if (activeRhythm === state) {
          stopRhythmScheduler();
          activeRhythm = null;
          startMusic();
        }
      },
    };
  }

  function startMusic() {
    if (!context || !sound || musicVolume <= 0 || timer !== null || suspended || activeRhythm) return;
    const track = AMBIENT_TRACKS[homeTrack] ?? AMBIENT_TRACKS[0];
    const volumeScale = track.wave === "square" ? 0.025 : 0.045;
    timer = window.setInterval(() => {
      if (!context || context.state !== "running" || suspended) return;
      const activeTrack = AMBIENT_TRACKS[homeTrack] ?? AMBIENT_TRACKS[0];
      const note = activeTrack.notes[musicIndex++ % activeTrack.notes.length];
      tone(note, context.currentTime + 0.01, 0.55, musicVolume * volumeScale, activeTrack.wave);
    }, track.intervalMs);
  }

  function setSettings(settings) {
    const nextTrack = Number.isInteger(settings.homeTrack) ? Math.max(0, Math.min(2, settings.homeTrack)) : 0;
    const trackChanged = nextTrack !== homeTrack;
    homeTrack = nextTrack;
    sound = settings.sound !== false;
    sfxVolume = Math.max(0, Math.min(1, Number(settings.sfxVolume) || 0));
    musicVolume = Math.max(0, Math.min(1, Number(settings.musicVolume) || 0));
    if (!sound || musicVolume === 0) {
      stopMusic();
    } else if (trackChanged) {
      stopMusic();
      startMusic();
    } else {
      startMusic();
    }
  }

  function setSuspended(value) {
    suspended = value;
    if (value) stopMusic();
    else startMusic();
  }

  return { unlock, play, setSettings, setSuspended, startRhythmTrack };
}
