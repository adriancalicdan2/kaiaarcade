export function createInputController({ onRestart, onPause, onUserGesture }) {
  const keys = { left: false, right: false, jump: false };
  const touch = { left: false, right: false, jump: false };
  const joy = { pointerId: null, left: false, right: false, baseEl: null, knobEl: null };
  const activePointers = new Map();
  let jumpJustPressed = false;
  let enabled = false;

  const LEFT_CODES = new Set(["ArrowLeft", "KeyA"]);
  const RIGHT_CODES = new Set(["ArrowRight", "KeyD"]);
  const JUMP_CODES = new Set(["Space", "ArrowUp", "KeyW"]);

  function resetJoystickVisual() {
    joy.pointerId = null;
    joy.left = false;
    joy.right = false;
    if (joy.knobEl) {
      joy.knobEl.style.transform = "translate(0px, 0px)";
    }
    if (joy.baseEl) {
      joy.baseEl.classList.remove("is-active", "dir-left", "dir-right");
    }
  }

  function clear() {
    keys.left = false;
    keys.right = false;
    keys.jump = false;
    touch.left = false;
    touch.right = false;
    touch.jump = false;
    activePointers.clear();
    resetJoystickVisual();
    jumpJustPressed = false;
    document.querySelectorAll("[data-touch-btn].is-down").forEach((el) => el.classList.remove("is-down"));
  }

  function syncTouchFlags() {
    touch.left = joy.left;
    touch.right = joy.right;
    touch.jump = false;
    for (const action of activePointers.values()) {
      if (action === "left") touch.left = true;
      if (action === "right") touch.right = true;
      if (action === "jump") touch.jump = true;
    }
  }

  function onKeyDown(e) {
    onUserGesture?.();
    if (e.code === "Escape" || e.code === "KeyP") {
      if (!e.repeat) onPause?.();
      return;
    }
    if (!enabled) return;
    if (e.code === "KeyR" && !e.repeat) {
      e.preventDefault();
      onRestart?.();
      return;
    }
    if (LEFT_CODES.has(e.code)) {
      e.preventDefault();
      keys.left = true;
    } else if (RIGHT_CODES.has(e.code)) {
      e.preventDefault();
      keys.right = true;
    } else if (JUMP_CODES.has(e.code)) {
      e.preventDefault();
      if (!keys.jump && !e.repeat) jumpJustPressed = true;
      keys.jump = true;
    }
  }

  function onKeyUp(e) {
    if (LEFT_CODES.has(e.code)) keys.left = false;
    else if (RIGHT_CODES.has(e.code)) keys.right = false;
    else if (JUMP_CODES.has(e.code)) keys.jump = false;
  }

  function updateJoystickFromEvent(e) {
    if (!joy.baseEl || !joy.knobEl) return;
    const rect = joy.baseEl.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const maxRadius = Math.max(24, rect.width * 0.34);
    const deadzone = 12;

    let dx = e.clientX - cx;
    let dy = e.clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }

    joy.knobEl.style.transform = `translate(${dx.toFixed(1)}px, ${(dy * 0.45).toFixed(1)}px)`;
    joy.left = dx < -deadzone;
    joy.right = dx > deadzone;
    joy.baseEl.classList.add("is-active");
    joy.baseEl.classList.toggle("dir-left", joy.left);
    joy.baseEl.classList.toggle("dir-right", joy.right);
    syncTouchFlags();
  }

  function bindTouchButtons(root = document) {
    // Bind touch action buttons (e.g. JUMP)
    root.querySelectorAll("[data-touch-btn]").forEach((btn) => {
      const action = btn.dataset.touchBtn;
      const onDown = (e) => {
        e.preventDefault();
        onUserGesture?.();
        if (!enabled) return;
        btn.setPointerCapture?.(e.pointerId);
        activePointers.set(e.pointerId, action);
        if (action === "jump" && !touch.jump) jumpJustPressed = true;
        btn.classList.add("is-down");
        syncTouchFlags();
      };
      const onUp = (e) => {
        if (e) e.preventDefault();
        activePointers.delete(e.pointerId);
        btn.classList.remove("is-down");
        syncTouchFlags();
      };
      btn.addEventListener("pointerdown", onDown);
      btn.addEventListener("pointerup", onUp);
      btn.addEventListener("pointercancel", onUp);
      btn.addEventListener("lostpointercapture", onUp);
    });

    // Bind lower-left virtual joystick
    const baseEl = root.getElementById ? root.getElementById("touch-joystick") : root.querySelector("#touch-joystick");
    const knobEl = root.getElementById ? root.getElementById("touch-joystick-knob") : root.querySelector("#touch-joystick-knob");
    if (baseEl && knobEl) {
      joy.baseEl = baseEl;
      joy.knobEl = knobEl;

      const onJoyDown = (e) => {
        e.preventDefault();
        onUserGesture?.();
        if (!enabled) return;
        if (joy.pointerId !== null && joy.pointerId !== e.pointerId) return;
        joy.pointerId = e.pointerId;
        baseEl.setPointerCapture?.(e.pointerId);
        updateJoystickFromEvent(e);
      };

      const onJoyMove = (e) => {
        if (e.pointerId !== joy.pointerId) return;
        e.preventDefault();
        if (!enabled) {
          resetJoystickVisual();
          syncTouchFlags();
          return;
        }
        updateJoystickFromEvent(e);
      };

      const onJoyUp = (e) => {
        if (e && e.pointerId !== joy.pointerId) return;
        if (e) e.preventDefault();
        resetJoystickVisual();
        syncTouchFlags();
      };

      baseEl.addEventListener("pointerdown", onJoyDown);
      baseEl.addEventListener("pointermove", onJoyMove);
      baseEl.addEventListener("pointerup", onJoyUp);
      baseEl.addEventListener("pointercancel", onJoyUp);
      baseEl.addEventListener("lostpointercapture", onJoyUp);
    }
  }

  function onBlur() {
    clear();
  }

  window.addEventListener("keydown", onKeyDown, { passive: false });
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onBlur);

  function sample() {
    const out = {
      left: keys.left || touch.left,
      right: keys.right || touch.right,
      jump: keys.jump || touch.jump,
      jumpPressed: jumpJustPressed,
    };
    jumpJustPressed = false;
    return out;
  }

  function setEnabled(flag) {
    enabled = Boolean(flag);
    if (!enabled) clear();
  }

  function destroy() {
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("keyup", onKeyUp);
    window.removeEventListener("blur", onBlur);
  }

  return {
    sample,
    clear,
    setEnabled,
    bindTouchButtons,
    destroy,
  };
}
