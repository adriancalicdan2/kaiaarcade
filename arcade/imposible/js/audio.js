const SOUNDS = {
  menu: [{ f: 523, d: 0.06, t: "square" }, { f: 659, d: 0.08, t: "square", at: 0.05 }],
  jump: [{ f: 290, d: 0.07, t: "square", sweep: 540 }],
  land: [{ f: 140, d: 0.045, t: "triangle", sweep: 95 }],
  spike: [{ f: 680, d: 0.06, t: "sawtooth", sweep: 960 }],
  collapse: [{ f: 220, d: 0.08, t: "square", sweep: 110 }, { f: 140, d: 0.1, t: "triangle", at: 0.07, sweep: 70 }],
  move: [{ f: 340, d: 0.08, t: "triangle", sweep: 420 }],
  fallBrick: [{ f: 280, d: 0.1, t: "sawtooth", sweep: 120 }],
  spring: [{ f: 320, d: 0.14, t: "square", sweep: 920 }],
  fakeStar: [{ f: 880, d: 0.07, t: "square" }, { f: 622, d: 0.09, t: "sawtooth", at: 0.07 }, { f: 440, d: 0.12, t: "sawtooth", at: 0.15 }],
  death: [{ f: 420, d: 0.08, t: "sawtooth", sweep: 220 }, { f: 210, d: 0.15, t: "square", at: 0.08, sweep: 90 }],
  respawn: [{ f: 392, d: 0.06, t: "triangle" }, { f: 587, d: 0.08, t: "triangle", at: 0.05 }],
  checkpoint: [{ f: 523, d: 0.08, t: "square" }, { f: 659, d: 0.08, t: "square", at: 0.07 }, { f: 784, d: 0.12, t: "square", at: 0.14 }],
  fakeVictory: [{ f: 523, d: 0.09, t: "square" }, { f: 659, d: 0.09, t: "square", at: 0.09 }, { f: 784, d: 0.11, t: "square", at: 0.18 }, { f: 740, d: 0.22, t: "sawtooth", at: 0.31 }],
  victory: [
    { f: 523, d: 0.09, t: "square" },
    { f: 659, d: 0.09, t: "square", at: 0.08 },
    { f: 784, d: 0.09, t: "square", at: 0.16 },
    { f: 1047, d: 0.24, t: "square", at: 0.24 },
  ],
  achievement: [
    { f: 659, d: 0.08, t: "triangle" },
    { f: 880, d: 0.08, t: "triangle", at: 0.08 },
    { f: 1175, d: 0.1, t: "triangle", at: 0.16 },
    { f: 1568, d: 0.2, t: "square", at: 0.25 },
  ],
};

export function createAudio() {
  let ctx = null;
  let enabled = true;
  let volume = 0.7;

  function unlock() {
    const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioCtx) return false;
    if (!ctx) ctx = new AudioCtx();
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    return true;
  }

  function play(name) {
    if (!enabled || volume <= 0 || !ctx || ctx.state !== "running") return;
    const notes = SOUNDS[name] || SOUNDS.menu;
    const base = ctx.currentTime + 0.004;
    for (const n of notes) {
      const start = base + (n.at || 0);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = n.t || "square";
      osc.frequency.setValueAtTime(n.f, start);
      if (n.sweep) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, n.sweep), start + n.d);
      }
      const peak = Math.max(0.001, volume * 0.14);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(peak, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + n.d);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + n.d + 0.02);
    }
  }

  function setSettings({ sound, sfxVolume }) {
    if (typeof sound === "boolean") enabled = sound;
    if (Number.isFinite(sfxVolume)) volume = Math.max(0, Math.min(1, sfxVolume));
  }

  return { unlock, play, setSettings };
}
