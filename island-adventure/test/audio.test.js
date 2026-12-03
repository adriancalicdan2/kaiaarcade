import test from "node:test";
import assert from "node:assert/strict";
import { createAudio } from "../js/audio.js";

class FakeAudioContext {
  static instance;

  constructor() {
    this.state = "running";
    this.currentTime = 0;
    this.destination = {};
    FakeAudioContext.instance = this;
  }

  createOscillator() {
    return {
      frequency: { setValueAtTime() {} },
      connect() {},
      start() {},
      stop() {},
    };
  }

  createGain() {
    return {
      gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
      connect() {},
    };
  }

  async resume() {
    this.state = "running";
  }
}

test("rhythm track preserves its countdown and chart time across pauses", async () => {
  const previousWindow = globalThis.window;
  globalThis.window = {
    AudioContext: FakeAudioContext,
    setInterval,
    clearInterval,
  };
  const audio = createAudio();
  let track;
  try {
    track = await audio.startRhythmTrack(120, 2200);
    const context = FakeAudioContext.instance;
    context.currentTime = 1;
    track.pause();
    context.currentTime = 30;
    await track.resume();
    assert.equal(track.getTimeMs(), 0);

    context.currentTime = 31.7;
    assert.equal(Math.round(track.getTimeMs()), 500);
    track.pause();
    context.currentTime = 60;
    context.state = "suspended";
    await track.resume();
    assert.equal(Math.round(track.getTimeMs()), 500);
  } finally {
    track?.stop();
    audio.setSuspended(true);
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});
