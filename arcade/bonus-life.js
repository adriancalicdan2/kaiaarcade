(() => {
  "use strict";

  const VIDEO_ID = "RbbQ3NUd988";
  const REQUIRED_SECONDS = 60;
  const REGEN_MINUTES = 10;
  let youtubeApi;

  function addStyles() {
    if (document.getElementById("kaia-bonus-life-styles")) return;
    const style = document.createElement("style");
    style.id = "kaia-bonus-life-styles";
    style.textContent = `
      .kaia-bonus-offer { margin-top: 12px; text-align: center; }
      .kaia-bonus-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
      .kaia-bonus-offer button, .kaia-life-ready, .kaia-bonus-close, .kaia-bonus-watch {
        border: 2px solid #5d1a43; border-radius: 8px; padding: 9px 12px;
        background: #ff7bac; color: #2b1230; font: 800 12px/1.25 system-ui, sans-serif;
        cursor: pointer; box-shadow: 0 3px 0 #5d1a43;
      }
      .kaia-bonus-offer button:hover, .kaia-life-ready:hover, .kaia-bonus-watch:hover { filter: brightness(1.06); }
      .kaia-bonus-offer p { margin: 7px 0 0; color: #eef0ff; font: 700 11px/1.35 system-ui, sans-serif; }
      .kaia-bonus-watch { border-color: #8790bf; background: #303962; color: #fff7dd; box-shadow: none; }
      .kaia-bonus-watch.is-primary { border-color: #5d1a43; background: #ff7bac; color: #2b1230; box-shadow: 0 3px 0 #5d1a43; }
      .kaia-bonus-overlay {
        position: fixed; inset: 0; z-index: 10020; display: grid; place-items: center;
        padding: 16px; background: rgba(11, 13, 37, .88); backdrop-filter: blur(3px);
      }
      .kaia-bonus-video-overlay { z-index: 10030; }
      .kaia-bonus-card {
        width: min(100%, 680px); border: 3px solid #ffca62; border-radius: 12px;
        background: #20284e; color: #fff7dd; padding: 16px; box-shadow: 0 8px 0 #0b1025;
      }
      .kaia-bonus-card h2 { margin: 0 0 6px; font: 900 21px/1.1 system-ui, sans-serif; color: #ffdf69; }
      .kaia-bonus-card p { margin: 0 0 12px; font: 600 13px/1.4 system-ui, sans-serif; }
      .kaia-bonus-card .kaia-bonus-actions { justify-content: flex-start; margin-top: 12px; }
      .kaia-bonus-video { position: relative; width: 100%; aspect-ratio: 16 / 9; background: #090c1e; }
      .kaia-bonus-video iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; }
      .kaia-bonus-progress { margin-top: 10px !important; color: #bff6ce; font-weight: 900 !important; }
      .kaia-bonus-close { border-color: #8790bf; background: #303962; color: #fff7dd; box-shadow: none; }
    `;
    document.head.appendChild(style);
  }

  function loadYouTubeApi() {
    if (window.YT?.Player) return Promise.resolve(window.YT);
    if (youtubeApi) return youtubeApi;
    youtubeApi = new Promise((resolve, reject) => {
      let settled = false;
      let timeout;
      const finish = (fn, value) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeout);
        if (fn === reject) youtubeApi = null;
        fn(value);
      };
      timeout = window.setTimeout(() => {
        document.querySelector('script[src="https://www.youtube.com/iframe_api"]')?.remove();
        finish(reject, new Error("YouTube took too long to load"));
      }, 15000);
      const previous = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        if (typeof previous === "function") previous();
        finish(resolve, window.YT);
      };
      if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
        const script = document.createElement("script");
        script.src = "https://www.youtube.com/iframe_api";
        script.onerror = () => { script.remove(); finish(reject, new Error("YouTube could not load")); };
        document.head.appendChild(script);
      }
    });
    return youtubeApi;
  }

  function formatWatchTime(seconds) {
    const remaining = Math.max(0, Math.ceil(REQUIRED_SECONDS - seconds));
    return Math.floor(remaining / 60) + ":" + String(remaining % 60).padStart(2, "0");
  }

  function formatRegeneration(ms) {
    const seconds = Math.max(0, Math.ceil(ms / 1000));
    return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  }

  function lifeMessage(lifeStatus) {
    if (lifeStatus.lives >= lifeStatus.maxLives) {
      return lifeStatus.maxLives + " / " + lifeStatus.maxLives + " lives ready.";
    }
    const timer = formatRegeneration(lifeStatus.nextLifeInMs);
    if (lifeStatus.lives > 0) {
      return lifeStatus.lives + " / " + lifeStatus.maxLives + " lives ready · Next life in " + timer + ".";
    }
    return "No lives left · Next life in " + timer + ".";
  }

  function create({ gameId, onReward }) {
    addStyles();
    let offer = null;
    let lockedOverlay = null;
    let videoOverlay = null;
    let player = null;
    let watchTimer = null;
    let statusTimer = null;
    let visibilityHandler = null;
    let watched = 0;
    let lastTick = 0;
    let playing = false;

    const status = () => window.KAIA_ARCADE?.getLifeStatus?.(gameId)
      || { lives: 0, maxLives: 3, nextLifeInMs: 0 };

    function stopPlayer() {
      if (watchTimer) window.clearInterval(watchTimer);
      watchTimer = null;
      playing = false;
      try { player?.destroy?.(); } catch { /* Player may not be ready yet */ }
      player = null;
    }

    function stopStatusTimer() {
      if (statusTimer) window.clearInterval(statusTimer);
      statusTimer = null;
    }

    function closeVideo() {
      stopPlayer();
      if (visibilityHandler) document.removeEventListener("visibilitychange", visibilityHandler);
      visibilityHandler = null;
      videoOverlay?.remove();
      videoOverlay = null;
    }

    function clear() {
      stopStatusTimer();
      closeVideo();
      offer?.remove();
      offer = null;
      lockedOverlay?.remove();
      lockedOverlay = null;
    }

    function resumeWithLife(lifeStatus) {
      clear();
      onReward?.(lifeStatus);
    }

    function completeWatch() {
      const updated = window.KAIA_ARCADE?.grantLife?.(gameId, 1) || status();
      resumeWithLife(updated);
    }

    function openVideo() {
      if (videoOverlay) return;
      if (status().lives >= status().maxLives) return;
      watched = 0;
      videoOverlay = document.createElement("div");
      videoOverlay.className = "kaia-bonus-overlay kaia-bonus-video-overlay";
      videoOverlay.innerHTML = `
        <section class="kaia-bonus-card" role="dialog" aria-modal="true" aria-label="Stream POSIBLE to get a life">
          <h2>Get 1 life now</h2>
          <p>Stream the POSIBLE video for one minute. The timer only runs while the video is playing and this tab is visible.</p>
          <div class="kaia-bonus-video"><div id="kaia-bonus-player"></div></div>
          <p class="kaia-bonus-progress" aria-live="polite">Time remaining: 1:00</p>
          <button class="kaia-bonus-close" type="button">Back</button>
        </section>
      `;
      document.body.appendChild(videoOverlay);
      const mount = videoOverlay.querySelector("#kaia-bonus-player");
      const progress = videoOverlay.querySelector(".kaia-bonus-progress");
      videoOverlay.querySelector(".kaia-bonus-close").addEventListener("click", closeVideo);
      videoOverlay.addEventListener("click", (event) => { if (event.target === videoOverlay) closeVideo(); });
      visibilityHandler = () => { lastTick = performance.now(); };
      document.addEventListener("visibilitychange", visibilityHandler);

      loadYouTubeApi().then((YT) => {
        if (!videoOverlay) return;
        player = new YT.Player(mount, {
          videoId: VIDEO_ID,
          playerVars: { loop: 1, playlist: VIDEO_ID, playsinline: 1, rel: 0 },
          events: {
            onStateChange(event) {
              playing = event.data === YT.PlayerState.PLAYING;
              lastTick = performance.now();
            },
          },
        });
        watchTimer = window.setInterval(() => {
          const now = performance.now();
          if (playing && document.visibilityState === "visible") watched += Math.max(0, now - lastTick) / 1000;
          lastTick = now;
          if (!videoOverlay) return;
          progress.textContent = watched >= REQUIRED_SECONDS ? "Adding your life…" : "Time remaining: " + formatWatchTime(watched);
          if (watched >= REQUIRED_SECONDS) completeWatch();
        }, 250);
      }).catch(() => {
        if (videoOverlay) progress.textContent = "Video unavailable. Please try again when YouTube is available.";
      });
    }

    function updateOffer() {
      if (!offer) return;
      const lifeStatus = status();
      const continueButton = offer.querySelector("[data-continue]");
      const watchButton = offer.querySelector("[data-watch]");
      const message = offer.querySelector("[data-message]");
      continueButton.hidden = lifeStatus.lives <= 0;
      continueButton.textContent = lifeStatus.lives > 0
        ? "Continue with " + lifeStatus.lives + (lifeStatus.lives === 1 ? " life" : " lives")
        : "";
      watchButton.hidden = lifeStatus.lives >= lifeStatus.maxLives;
      watchButton.classList.toggle("is-primary", lifeStatus.lives <= 0);
      message.textContent = lifeMessage(lifeStatus);
    }

    function updateLocked() {
      if (!lockedOverlay) return;
      const lifeStatus = status();
      lockedOverlay.querySelector("[data-life-message]").textContent = lifeMessage(lifeStatus);
      const action = lockedOverlay.querySelector("[data-life-action]");
      action.textContent = lifeStatus.lives > 0
        ? "Play with " + lifeStatus.lives + (lifeStatus.lives === 1 ? " life" : " lives")
        : "▶ Stream POSIBLE 1 min + 1 life";
      action.classList.toggle("kaia-bonus-watch", lifeStatus.lives <= 0);
      action.classList.toggle("is-primary", lifeStatus.lives <= 0);
    }

    function startStatusTimer(update) {
      stopStatusTimer();
      update();
      statusTimer = window.setInterval(update, 1000);
    }

    return {
      offer(anchor) {
        if (offer || !anchor) return;
        offer = document.createElement("div");
        offer.className = "kaia-bonus-offer";
        offer.innerHTML = `
          <div class="kaia-bonus-actions">
            <button type="button" data-continue></button>
            <button type="button" class="kaia-bonus-watch" data-watch>▶ Stream POSIBLE 1 min + 1 life</button>
          </div>
          <p data-message></p>
        `;
        offer.querySelector("[data-continue]").addEventListener("click", () => {
          const lifeStatus = status();
          if (lifeStatus.lives > 0) resumeWithLife(lifeStatus);
        });
        offer.querySelector("[data-watch]").addEventListener("click", openVideo);
        anchor.insertAdjacentElement("afterend", offer);
        startStatusTimer(updateOffer);
      },
      showBlocked() {
        if (lockedOverlay) return;
        lockedOverlay = document.createElement("div");
        lockedOverlay.className = "kaia-bonus-overlay";
        lockedOverlay.innerHTML = `
          <section class="kaia-bonus-card" role="dialog" aria-modal="true" aria-label="No lives left">
            <h2>Out of lives</h2>
            <p>You need a life to play again. One life regenerates every ${REGEN_MINUTES} minutes, or stream POSIBLE for 1 minute to get one now.</p>
            <p class="kaia-bonus-progress" data-life-message aria-live="polite"></p>
            <div class="kaia-bonus-actions">
              <button class="kaia-life-ready" data-life-action type="button"></button>
              <button class="kaia-bonus-close" type="button">Back to game menu</button>
            </div>
          </section>
        `;
        document.body.appendChild(lockedOverlay);
        lockedOverlay.querySelector("[data-life-action]").addEventListener("click", () => {
          const lifeStatus = status();
          if (lifeStatus.lives > 0) resumeWithLife(lifeStatus);
          else openVideo();
        });
        lockedOverlay.querySelector(".kaia-bonus-close").addEventListener("click", clear);
        lockedOverlay.addEventListener("click", (event) => { if (event.target === lockedOverlay) clear(); });
        startStatusTimer(updateLocked);
      },
      openVideo,
      clear,
      reset() { watched = 0; clear(); },
      getStatus: status,
      get gameId() { return gameId; },
    };
  }

  window.KAIA_BONUS_LIFE = { create };
})();
