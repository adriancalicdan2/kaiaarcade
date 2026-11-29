(() => {
  "use strict";

  const VIDEO_ID = "RbbQ3NUd988";
  const PLAYLIST = "RDRbbQ3NUd988";
  const REQUIRED_SECONDS = 60;
  let youtubeApi;

  function addStyles() {
    if (document.getElementById("kaia-bonus-life-styles")) return;
    const style = document.createElement("style");
    style.id = "kaia-bonus-life-styles";
    style.textContent = `
      .kaia-bonus-offer { margin-top: 12px; text-align: center; }
      .kaia-bonus-offer button {
        border: 2px solid #5d1a43; border-radius: 8px; padding: 9px 12px;
        background: #ff7bac; color: #2b1230; font: 800 12px/1.25 system-ui, sans-serif;
        cursor: pointer; box-shadow: 0 3px 0 #5d1a43;
      }
      .kaia-bonus-offer button:hover { filter: brightness(1.06); }
      .kaia-bonus-offer p { margin: 7px 0 0; color: #eef0ff; font: 700 11px/1.35 system-ui, sans-serif; }
      .kaia-bonus-overlay {
        position: fixed; inset: 0; z-index: 10020; display: grid; place-items: center;
        padding: 16px; background: rgba(11, 13, 37, .88); backdrop-filter: blur(3px);
      }
      .kaia-bonus-card {
        width: min(100%, 680px); border: 3px solid #ffca62; border-radius: 12px;
        background: #20284e; color: #fff7dd; padding: 16px; box-shadow: 0 8px 0 #0b1025;
      }
      .kaia-bonus-card h2 { margin: 0 0 6px; font: 900 21px/1.1 system-ui, sans-serif; color: #ffdf69; }
      .kaia-bonus-card p { margin: 0 0 12px; font: 600 13px/1.4 system-ui, sans-serif; }
      .kaia-bonus-video { aspect-ratio: 16 / 9; width: 100%; border: 0; background: #090c1e; }
      .kaia-bonus-progress { margin-top: 10px !important; color: #bff6ce; font-weight: 900 !important; }
      .kaia-bonus-close {
        margin-top: 10px; border: 1px solid #8790bf; border-radius: 6px; padding: 7px 11px;
        background: #303962; color: #fff7dd; font: 800 12px system-ui, sans-serif; cursor: pointer;
      }
    `;
    document.head.appendChild(style);
  }

  function loadYouTubeApi() {
    if (window.YT?.Player) return Promise.resolve(window.YT);
    if (youtubeApi) return youtubeApi;
    youtubeApi = new Promise((resolve, reject) => {
      const previous = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        if (typeof previous === "function") previous();
        resolve(window.YT);
      };
      if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
        const script = document.createElement("script");
        script.src = "https://www.youtube.com/iframe_api";
        script.onerror = () => reject(new Error("YouTube could not load"));
        document.head.appendChild(script);
      }
      window.setTimeout(() => reject(new Error("YouTube took too long to load")), 15000);
    });
    return youtubeApi;
  }

  function formatTime(seconds) {
    const remaining = Math.max(0, Math.ceil(REQUIRED_SECONDS - seconds));
    return "0:" + String(remaining).padStart(2, "0");
  }

  function create({ gameId, onReward }) {
    addStyles();
    let claimed = false;
    let offer = null;
    let overlay = null;
    let player = null;
    let timer = null;
    let watched = 0;
    let lastTick = 0;
    let playing = false;

    function stopPlayer() {
      if (timer) window.clearInterval(timer);
      timer = null;
      playing = false;
      if (player?.destroy) player.destroy();
      player = null;
    }

    function clear() {
      stopPlayer();
      overlay?.remove();
      overlay = null;
      offer?.remove();
      offer = null;
    }

    function finish() {
      if (claimed) return;
      claimed = true;
      clear();
      onReward();
    }

    function openVideo() {
      if (overlay || claimed) return;
      overlay = document.createElement("div");
      overlay.className = "kaia-bonus-overlay";
      overlay.innerHTML = `
        <section class="kaia-bonus-card" role="dialog" aria-modal="true" aria-label="Watch KAIA to revive">
          <h2>One more life</h2>
          <p>Play the KAIA video for one minute to revive. The timer pauses whenever the video or this tab is paused.</p>
          <iframe class="kaia-bonus-video" title="KAIA Posible Official Lyric Video" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe>
          <p class="kaia-bonus-progress" aria-live="polite">Time remaining: 1:00</p>
          <button class="kaia-bonus-close" type="button">Back to game over</button>
        </section>
      `;
      document.body.appendChild(overlay);
      const frame = overlay.querySelector("iframe");
      const progress = overlay.querySelector(".kaia-bonus-progress");
      const close = () => { stopPlayer(); overlay?.remove(); overlay = null; };
      overlay.querySelector(".kaia-bonus-close").addEventListener("click", close);
      overlay.addEventListener("click", (event) => { if (event.target === overlay) close(); });

      loadYouTubeApi().then((YT) => {
        if (!overlay) return;
        const source = "https://www.youtube.com/embed/" + VIDEO_ID
          + "?list=" + PLAYLIST + "&enablejsapi=1&playsinline=1&rel=0";
        frame.src = source;
        player = new YT.Player(frame, {
          events: {
            onStateChange(event) {
              playing = event.data === YT.PlayerState.PLAYING;
              lastTick = performance.now();
            },
          },
        });
        timer = window.setInterval(() => {
          const now = performance.now();
          if (playing && document.visibilityState === "visible") {
            watched += Math.max(0, now - lastTick) / 1000;
          }
          lastTick = now;
          if (!overlay) return;
          progress.textContent = watched >= REQUIRED_SECONDS
            ? "Reviving…" : "Time remaining: " + formatTime(watched);
          if (watched >= REQUIRED_SECONDS) finish();
        }, 250);
      }).catch(() => {
        if (overlay) progress.textContent = "Video unavailable. Please try again when YouTube is available.";
      });
    }

    return {
      offer(anchor) {
        if (claimed || offer || !anchor) return;
        offer = document.createElement("div");
        offer.className = "kaia-bonus-offer";
        offer.innerHTML = `<button type="button">▶ Watch KAIA for 1 minute · +1 life</button><p>One revive is available for this game.</p>`;
        offer.querySelector("button").addEventListener("click", openVideo);
        anchor.insertAdjacentElement("afterend", offer);
      },
      clear,
      reset() { claimed = false; watched = 0; clear(); },
      get gameId() { return gameId; },
    };
  }

  window.KAIA_BONUS_LIFE = { create };
})();
