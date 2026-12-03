import { CHARACTERS, PHYSICS, VIEWPORT } from "./config.js";

function loadImg(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function loadArtAssets() {
  const entries = [
    ["sky", "../../public/game-art/posible/scene/sky.png"],
    ["highCloud", "../../public/game-art/posible/scene/high-cloud.png"],
    ["cloudBank", "../../public/game-art/posible/scene/cloud-bank.png"],
    ["platforms", "../../public/game-art/posible/scene/platforms.png"],
    ["spark", "../../public/game-art/posible/ui/spark.png"],
  ];

  const assets = { characters: {} };
  await Promise.all([
    ...entries.map(async ([key, path]) => {
      assets[key] = await loadImg(path);
    }),
    ...CHARACTERS.map(async (c) => {
      assets.characters[c.id] = await loadImg(c.sprite);
    }),
  ]);
  return assets;
}

export class ImposibleRenderer {
  constructor(canvas, assets) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.assets = assets;
    this.time = 0;
    this.fps = 60;
    this.menuTime = 0;
  }

  renderMenuPreview(dt, characterId, reducedMotion = false) {
    this.menuTime += reducedMotion ? dt * 0.3 : dt;
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;

    this._drawBackground(ctx, "sky", this.menuTime * 14, this.menuTime);

    // Draw harmless animated preview stage
    const groundY = 432;
    this._drawBrickRect(ctx, 0, groundY, 360, 110, "brick");
    this._drawBrickRect(ctx, 430, groundY, 530, 110, "brick");
    this._drawBrickRect(ctx, 360, groundY, 70, 28, "brick");

    // Cheeky preview spike that pops behind character
    const cycle = this.menuTime % 5.5;
    const charX = 120 + (cycle / 5.5) * 620;
    const hopPhase = Math.sin(cycle * 3.4);
    const jumpArc = Math.max(0, Math.sin(((charX - 330) / 140) * Math.PI)) * (charX > 330 && charX < 470 ? 78 : 0);
    const charY = groundY - PHYSICS.playerHeight - jumpArc;

    // Pop a spike safely behind the character after x > 260
    if (charX > 275) {
      const ext = Math.min(1, (charX - 275) / 28);
      this._drawSpikes(ctx, 224, groundY - 22, 32, 22, "up", ext);
    }

    // Floating decorative star & exit door on the right
    this._drawStar(ctx, 560, groundY - 84 + Math.sin(this.menuTime * 4) * 5, 22, this.menuTime);
    this._drawExitDoor(ctx, 816, groundY - 48, 36, 48, this.menuTime, false);

    // Draw selected character running & hopping happily
    const fakePlayer = {
      x: charX,
      y: charY,
      w: PHYSICS.playerWidth,
      h: PHYSICS.playerHeight,
      facing: 1,
      gravityDir: 1,
      alive: true,
      pose: jumpArc > 8 ? "jump" : "run",
      animTimer: this.menuTime,
      squashX: 1,
      squashY: 1,
      surpriseTimer: charX > 280 && charX < 340 ? 0.2 : 0,
      controlsReversed: false,
      vx: 110,
      vy: hopPhase * 20,
    };
    this._drawPlayer(ctx, fakePlayer, characterId, this.menuTime);

    // Subtle dark gradient veil for menu readability
    const grad = ctx.createLinearGradient(0, 0, 0, VIEWPORT.height);
    grad.addColorStop(0, "rgba(18, 16, 42, 0.34)");
    grad.addColorStop(0.5, "rgba(18, 16, 42, 0.16)");
    grad.addColorStop(1, "rgba(18, 16, 42, 0.48)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEWPORT.width, VIEWPORT.height);
  }

  renderGame(engine, characterId, { debug = false, reducedMotion = false, hideRepeatMessages = false, dt = 1 / 60 } = {}) {
    this.time += dt;
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;

    const cam = engine.camera;
    const ox = Math.round(cam.x + (cam.offsetX || 0));
    const oy = Math.round(cam.y + (cam.offsetY || 0));

    // 1. Background
    this._drawBackground(ctx, engine.level?.theme || "sky", ox, this.time);

    ctx.save();
    ctx.translate(-ox, -oy);

    // 2. Decorative zone traps behind platforms/player
    for (const t of engine.traps) {
      if (t.type === "reverse_controls") this._drawReverseZone(ctx, t, this.time);
      else if (t.type === "gravity_switch") this._drawGravityZone(ctx, t, this.time);
    }

    // 3. Static platforms
    for (const p of engine.platforms) {
      if (p.x + p.w < ox - 40 || p.x > ox + VIEWPORT.width + 40) continue;
      this._drawBrickRect(ctx, p.x, p.y, p.w, p.h, p.oneWay ? "oneway" : p.style);
    }

    // 4. Trap platforms & walls
    for (const t of engine.traps) {
      if (!t.visible) continue;
      if (t.type === "collapse_floor") {
        this._drawCollapseFloor(ctx, t);
      } else if (t.type === "falling_brick") {
        this._drawFallingBrick(ctx, t);
      } else if (t.type === "moving_platform") {
        this._drawMovingPlatform(ctx, t);
      } else if (t.type === "moving_wall") {
        this._drawMovingWall(ctx, t);
      } else if (t.type === "invisible_platform") {
        this._drawInvisiblePlatform(ctx, t, this.time);
      } else if (t.type === "appear_platform") {
        this._drawBrickRect(ctx, t.x, t.y, t.w, t.h, "oneway");
      }
    }

    // 5. Checkpoints
    for (const cp of engine.checkpoints) {
      this._drawCheckpoint(ctx, cp, this.time);
    }

    // 6. Exits (real & fake)
    for (const t of engine.traps) {
      if (!t.visible) continue;
      if (t.type === "fake_exit" || t.type === "fake_victory") {
        this._drawExitDoor(ctx, t.x, t.y, t.w, t.h, this.time, false);
      }
    }
    if (!engine.exit.hidden) {
      this._drawExitDoor(ctx, engine.exit.x, engine.exit.y, engine.exit.w, engine.exit.h, this.time, true);
    }

    // 7. Static hazards
    for (const h of engine.hazards) {
      if (h.disabled) continue;
      this._drawSpikes(ctx, h.x, h.y, h.w, h.h, h.dir || "up", 1);
    }

    // 8. Interactive / lethal traps (springs, stars, hidden/revenge spikes, delayed hazards)
    for (const t of engine.traps) {
      if (!t.visible && t.type !== "delayed_hazard") continue;
      if (t.type === "hidden_spike") {
        if (t.extended > 0.02) this._drawSpikes(ctx, t.x, t.y, t.w, t.h, t.dir || "up", t.extended);
      } else if (t.type === "revenge_spike") {
        this._drawSpikes(ctx, t.x, t.y, t.w, t.h, t.dir || "up", 1, t.state === "active");
      } else if (t.type === "delayed_hazard") {
        this._drawDelayedHazard(ctx, t, this.time);
      } else if (t.type === "betrayal_spring") {
        this._drawSpring(ctx, t);
      } else if (t.type === "fake_star" && !t.collected) {
        this._drawStar(ctx, t.x + t.w * 0.5, t.y + t.h * 0.5 + Math.sin(this.time * 5 + t.x) * 3, Math.min(t.w, t.h), this.time);
      }
    }

    // 9. Player
    this._drawPlayer(ctx, engine.player, characterId, this.time);

    // 10. Particles
    for (const pt of engine.particles.list) {
      const alpha = Math.max(0, Math.min(1, pt.life / pt.maxLife));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      ctx.fillRect(Math.round(pt.x), Math.round(pt.y), Math.round(pt.size), Math.round(pt.size));
    }
    ctx.globalAlpha = 1;

    // 11. Floating world text (CHECKPOINT!, NOPE!, GRAVITY FLIP!)
    if (engine.floatingText) {
      const ft = engine.floatingText;
      const alpha = Math.min(1, ft.timer / Math.max(0.2, ft.maxTimer * 0.5));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '900 15px "Courier New", monospace';
      ctx.textAlign = "center";
      ctx.lineWidth = 4;
      ctx.strokeStyle = "#1d1438";
      ctx.strokeText(ft.text, Math.round(ft.x), Math.round(ft.y));
      ctx.fillStyle = "#ffdf69";
      ctx.fillText(ft.text, Math.round(ft.x), Math.round(ft.y));
      ctx.restore();
    }

    // 12. Debug world overlays
    if (debug) {
      this._drawDebugWorld(ctx, engine);
    }

    ctx.restore();

    // 13. Screen-space overlays (Reversed controls tint, Fake Victory banner, Defeat toast)
    if (engine.player.controlsReversed && engine.state === "playing") {
      ctx.save();
      ctx.strokeStyle = "rgba(186, 114, 255, 0.75)";
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, VIEWPORT.width - 6, VIEWPORT.height - 6);
      ctx.fillStyle = "rgba(42, 20, 74, 0.88)";
      ctx.fillRect(VIEWPORT.width * 0.5 - 122, 12, 244, 28);
      ctx.strokeStyle = "#d99bff";
      ctx.lineWidth = 2;
      ctx.strokeRect(VIEWPORT.width * 0.5 - 122, 12, 244, 28);
      ctx.font = '900 13px "Courier New", monospace';
      ctx.textAlign = "center";
      ctx.fillStyle = "#f4ddff";
      ctx.fillText("⇄ CONTROLS REVERSED! ⇄", VIEWPORT.width * 0.5, 30);
      ctx.restore();
    }

    if (engine.state === "fake_victory") {
      this._drawFakeVictoryBanner(ctx, engine.fakeVictoryBanner, engine.fakeVictorySub, reducedMotion ? 0 : this.time);
    }

    const showToast = !hideRepeatMessages || engine.deathsInLevel <= 1 || engine.deathsInLevel % 4 === 0;
    if (engine.state === "dead" && engine.lastDefeatMessage && showToast) {
      this._drawDeathToast(ctx, engine.lastDefeatMessage);
    }

    if (debug) {
      this._drawDebugHud(ctx, engine);
    }
  }

  _drawBackground(ctx, theme, scrollX, t) {
    const W = VIEWPORT.width;
    const H = VIEWPORT.height;

    if (this.assets.sky) {
      ctx.drawImage(this.assets.sky, 0, 0, W, H);
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, "#4ea3f8");
      grad.addColorStop(1, "#9bd8ff");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
    }

    if (theme === "sunset") {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "rgba(62, 24, 92, 0.42)");
      g.addColorStop(0.55, "rgba(255, 110, 124, 0.30)");
      g.addColorStop(1, "rgba(255, 198, 108, 0.25)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    } else if (theme === "night") {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "rgba(16, 14, 48, 0.72)");
      g.addColorStop(1, "rgba(44, 24, 82, 0.52)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      // Twinkling retro pixel stars
      ctx.fillStyle = "#fff4bd";
      for (let i = 0; i < 28; i++) {
        const sx = ((i * 137 + 41) % W);
        const sy = ((i * 73 + 23) % Math.floor(H * 0.58));
        const pulse = (Math.sin(t * 2.5 + i) + 1) * 0.5;
        ctx.globalAlpha = 0.35 + pulse * 0.65;
        const sz = i % 4 === 0 ? 4 : 2;
        ctx.fillRect(sx, sy, sz, sz);
      }
      ctx.globalAlpha = 1;
    }

    // Parallax clouds
    if (this.assets.highCloud) {
      const cw = 320;
      const ch = 120;
      const offset = -((scrollX * 0.14 + t * 6) % (cw + 160));
      ctx.globalAlpha = theme === "night" ? 0.32 : 0.85;
      for (let x = offset - cw; x < W + cw; x += cw + 160) {
        ctx.drawImage(this.assets.highCloud, Math.round(x), 24, cw, ch);
      }
      ctx.globalAlpha = 1;
    }

    if (this.assets.cloudBank) {
      const bw = 480;
      const bh = 160;
      const offset = -((scrollX * 0.26) % bw);
      ctx.globalAlpha = theme === "night" ? 0.26 : 0.78;
      for (let x = offset - bw; x < W + bw; x += bw) {
        ctx.drawImage(this.assets.cloudBank, Math.round(x), H - bh + 20, bw, bh);
      }
      ctx.globalAlpha = 1;
    }
  }

  _drawBrickRect(ctx, x, y, w, h, style = "brick") {
    const rx = Math.round(x);
    const ry = Math.round(y);
    const rw = Math.round(w);
    const rh = Math.round(h);

    if (style === "oneway") {
      ctx.fillStyle = "#fff1d0";
      ctx.fillRect(rx, ry, rw, rh);
      ctx.fillStyle = "#ff85ba";
      ctx.fillRect(rx, ry, rw, Math.min(6, rh));
      ctx.fillStyle = "#c98b5b";
      ctx.fillRect(rx, ry + rh - 4, rw, 4);
      ctx.strokeStyle = "#2b193d";
      ctx.lineWidth = 2;
      ctx.strokeRect(rx + 1, ry + 1, rw - 2, rh - 2);
      return;
    }

    const baseFill = style === "ceiling" ? "#914536" : "#bf5f43";
    const hiFill = style === "ceiling" ? "#b8644f" : "#e38c67";
    const mortar = "#5e2820";
    const border = "#291426";

    ctx.fillStyle = baseFill;
    ctx.fillRect(rx, ry, rw, rh);

    // Top warm highlight
    ctx.fillStyle = hiFill;
    ctx.fillRect(rx + 2, ry + 2, Math.max(0, rw - 4), Math.min(5, rh - 2));

    // Pixel brick mortar courses
    const brickH = 16;
    const brickW = 32;
    ctx.fillStyle = mortar;
    for (let row = 0, py = ry + brickH; py < ry + rh; row++, py += brickH) {
      ctx.fillRect(rx, py, rw, 2);
      const stagger = (row % 2) * (brickW / 2);
      for (let px = rx + stagger; px < rx + rw; px += brickW) {
        ctx.fillRect(px, py - brickH, 2, brickH);
      }
    }
    // Top row vertical seams
    for (let px = rx + brickW; px < rx + rw; px += brickW) {
      ctx.fillRect(px, ry, 2, Math.min(brickH, rh));
    }

    // Crisp retro outline
    ctx.strokeStyle = border;
    ctx.lineWidth = 2;
    ctx.strokeRect(rx + 1, ry + 1, Math.max(0, rw - 2), Math.max(0, rh - 2));
  }

  _drawCollapseFloor(ctx, t) {
    const sx = t.x + (t.shakeOffset || 0);
    this._drawBrickRect(ctx, sx, t.y, t.w, t.h, "brick");
    if (t.state === "triggered" || t.state === "active") {
      // Visible crack seams when shaking/falling
      ctx.strokeStyle = "#2b1218";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx + t.w * 0.28, t.y + 2);
      ctx.lineTo(sx + t.w * 0.36, t.y + t.h * 0.55);
      ctx.lineTo(sx + t.w * 0.25, t.y + t.h - 2);
      ctx.moveTo(sx + t.w * 0.72, t.y + 2);
      ctx.lineTo(sx + t.w * 0.64, t.y + t.h * 0.6);
      ctx.lineTo(sx + t.w * 0.76, t.y + t.h - 2);
      ctx.stroke();
    }
  }

  _drawFallingBrick(ctx, t) {
    const sx = t.x + (t.shakeOffset || 0);
    this._drawBrickRect(ctx, sx, t.y, t.w, t.h, "ceiling");
    if (t.state === "triggered" || t.state === "active") {
      ctx.fillStyle = "rgba(255, 223, 105, 0.7)";
      ctx.fillRect(Math.round(sx + 4), Math.round(t.y + t.h - 5), Math.round(t.w - 8), 3);
    }
  }

  _drawMovingPlatform(ctx, t) {
    this._drawBrickRect(ctx, t.x, t.y, t.w, t.h, "brick");
    // Gold rivets so moving blocks look crisp and tactile
    ctx.fillStyle = "#ffdf69";
    ctx.fillRect(Math.round(t.x + 5), Math.round(t.y + 5), 4, 4);
    ctx.fillRect(Math.round(t.x + t.w - 9), Math.round(t.y + 5), 4, 4);
  }

  _drawMovingWall(ctx, t) {
    this._drawBrickRect(ctx, t.x, t.y, t.w, t.h, "ceiling");
    // Pink/gold caution trim on leading edge
    ctx.fillStyle = "#ff79b0";
    ctx.fillRect(Math.round(t.x + 3), Math.round(t.y + 4), 4, Math.max(0, Math.round(t.h - 8)));
    ctx.fillRect(Math.round(t.x + t.w - 7), Math.round(t.y + 4), 4, Math.max(0, Math.round(t.h - 8)));
  }

  _drawInvisiblePlatform(ctx, t, time) {
    const pulse = 0.65 + 0.25 * Math.sin(time * 5);
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.fillStyle = "#e5d4ff";
    ctx.fillRect(Math.round(t.x), Math.round(t.y), Math.round(t.w), Math.round(t.h));
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.strokeRect(Math.round(t.x + 1), Math.round(t.y + 1), Math.round(t.w - 2), Math.round(t.h - 2));
    ctx.restore();
  }

  _drawSpikes(ctx, x, y, w, h, dir = "up", extended = 1, glowing = false) {
    const rx = Math.round(x);
    const ry = Math.round(y);
    const rw = Math.round(w);
    const rh = Math.round(h);
    const toothW = 16;
    const count = Math.max(1, Math.round(rw / toothW));
    const step = rw / count;
    const ext = Math.max(0.05, Math.min(1, extended));

    ctx.save();
    for (let i = 0; i < count; i++) {
      const tx = rx + i * step;
      ctx.beginPath();
      if (dir === "up") {
        const baseY = ry + rh;
        const tipY = baseY - rh * ext;
        ctx.moveTo(tx + 1, baseY);
        ctx.lineTo(tx + step * 0.5, tipY);
        ctx.lineTo(tx + step - 1, baseY);
      } else if (dir === "down") {
        const baseY = ry;
        const tipY = baseY + rh * ext;
        ctx.moveTo(tx + 1, baseY);
        ctx.lineTo(tx + step * 0.5, tipY);
        ctx.lineTo(tx + step - 1, baseY);
      } else if (dir === "left") {
        const baseX = rx + rw;
        const tipX = baseX - rw * ext;
        ctx.moveTo(baseX, ry + i * (rh / count));
        ctx.lineTo(tipX, ry + (i + 0.5) * (rh / count));
        ctx.lineTo(baseX, ry + (i + 1) * (rh / count));
      } else {
        const baseX = rx;
        const tipX = baseX + rw * ext;
        ctx.moveTo(baseX, ry + i * (rh / count));
        ctx.lineTo(tipX, ry + (i + 0.5) * (rh / count));
        ctx.lineTo(baseX, ry + (i + 1) * (rh / count));
      }
      ctx.closePath();
      ctx.fillStyle = glowing ? "#ff4f97" : "#f4e9ff";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#261438";
      ctx.stroke();

      // Pink hazard base stripe
      if (dir === "up") {
        ctx.fillStyle = "#ff4f97";
        ctx.fillRect(Math.round(tx + 2), ry + rh - 4, Math.max(2, Math.round(step - 4)), 4);
      } else if (dir === "down") {
        ctx.fillStyle = "#ff4f97";
        ctx.fillRect(Math.round(tx + 2), ry, Math.max(2, Math.round(step - 4)), 4);
      }
    }
    ctx.restore();
  }

  _drawDelayedHazard(ctx, t, time) {
    if (t.state === "armed") {
      // Looks like a cozy golden/mint safe pad until triggered!
      ctx.fillStyle = "rgba(110, 226, 168, 0.25)";
      ctx.fillRect(Math.round(t.x), Math.round(t.y + t.h - 6), Math.round(t.w), 6);
      return;
    }
    if (t.state === "triggered") {
      const flash = Math.sin(time * 36) > 0;
      ctx.fillStyle = flash ? "rgba(255, 94, 156, 0.78)" : "rgba(255, 223, 105, 0.78)";
      ctx.fillRect(Math.round(t.x + (t.shakeOffset || 0)), Math.round(t.y + t.h - 8), Math.round(t.w), 8);
      ctx.font = '900 13px "Courier New", monospace';
      ctx.textAlign = "center";
      ctx.fillStyle = "#ff5e9c";
      ctx.fillText("!", Math.round(t.x + t.w * 0.5), Math.round(t.y - 4));
      return;
    }
    if (t.state === "active") {
      this._drawSpikes(ctx, t.x, t.y, t.w, t.h, t.dir || "up", 1, true);
    }
  }

  _drawSpring(ctx, t) {
    const rx = Math.round(t.x);
    const ry = Math.round(t.y);
    const rw = Math.round(t.w);
    const rh = Math.round(t.h);
    const stretch = Math.round(t.bounceAnim * 10);

    // Base plate
    ctx.fillStyle = "#39224e";
    ctx.fillRect(rx + 2, ry + rh - 5, rw - 4, 5);

    // Coils
    ctx.strokeStyle = "#ffd6ea";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(rx + 6, ry + rh - 5);
    ctx.lineTo(rx + rw - 6, ry + rh - 10 - stretch * 0.4);
    ctx.lineTo(rx + 6, ry + 7 - stretch);
    ctx.stroke();

    // KAIA pink top bumper
    ctx.fillStyle = "#ff67ad";
    ctx.fillRect(rx, ry - stretch, rw, 8);
    ctx.fillStyle = "#ffc4e1";
    ctx.fillRect(rx + 2, ry + 1 - stretch, rw - 4, 3);
    ctx.strokeStyle = "#2b1334";
    ctx.lineWidth = 2;
    ctx.strokeRect(rx + 1, ry + 1 - stretch, rw - 2, 7);
  }

  _drawStar(ctx, cx, cy, size, time) {
    const rOuter = size * 0.52;
    const rInner = size * 0.24;
    const rot = Math.sin(time * 2.5) * 0.16;

    ctx.save();
    ctx.translate(Math.round(cx), Math.round(cy));
    ctx.rotate(rot);
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? rOuter : rInner;
      const a = (Math.PI / 5) * i - Math.PI / 2;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = "#ffdf69";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#5c3108";
    ctx.stroke();

    // Inner sparkle highlight
    ctx.fillStyle = "#fff9d2";
    ctx.fillRect(-2, -4, 4, 4);
    ctx.restore();
  }

  _drawExitDoor(ctx, x, y, w, h, time, isReal) {
    const rx = Math.round(x);
    const ry = Math.round(y);
    const rw = Math.round(w);
    const rh = Math.round(h);
    const glow = 0.65 + 0.35 * Math.sin(time * 4.5);

    ctx.save();
    // Subtle halo
    ctx.fillStyle = `rgba(255, 223, 105, ${0.18 * glow})`;
    ctx.fillRect(rx - 5, ry - 5, rw + 10, rh + 6);

    // Door frame
    ctx.fillStyle = "#faba32";
    ctx.fillRect(rx, ry, rw, rh);
    ctx.fillStyle = "#281c4f";
    ctx.fillRect(rx + 4, ry + 4, rw - 8, rh - 4);

    // Inner portal glow
    const grad = ctx.createLinearGradient(rx, ry + 6, rx, ry + rh);
    grad.addColorStop(0, "#ff79b0");
    grad.addColorStop(0.5, "#6b47c7");
    grad.addColorStop(1, "#321f66");
    ctx.fillStyle = grad;
    ctx.fillRect(rx + 7, ry + 7, rw - 14, rh - 7);

    // Star emblem inside door
    this._drawStar(ctx, rx + rw * 0.5, ry + rh * 0.48, 14, time);

    // Outline
    ctx.strokeStyle = "#1d1033";
    ctx.lineWidth = 2;
    ctx.strokeRect(rx + 1, ry + 1, rw - 2, rh - 2);

    // Compact EXIT sign above door
    ctx.fillStyle = "#1e163d";
    ctx.fillRect(rx - 2, ry - 16, rw + 4, 13);
    ctx.strokeStyle = isReal ? "#ffdf69" : "#ffdf69";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(rx - 2, ry - 16, rw + 4, 13);
    ctx.font = '900 9px "Courier New", monospace';
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffdf69";
    ctx.fillText("EXIT", rx + rw * 0.5, ry - 6);
    ctx.restore();
  }

  _drawCheckpoint(ctx, cp, time) {
    const rx = Math.round(cp.x + cp.w * 0.5);
    const topY = Math.round(cp.y);
    const botY = Math.round(cp.y + cp.h);
    const wave = Math.sin(time * 7) * 2;

    // Pole
    ctx.fillStyle = "#f6ebd4";
    ctx.fillRect(rx - 2, topY, 4, cp.h);
    ctx.fillStyle = "#28183c";
    ctx.fillRect(rx - 5, botY - 4, 10, 4);

    // Flag
    ctx.beginPath();
    ctx.moveTo(rx + 2, topY + 2);
    ctx.lineTo(rx + 22, topY + 9 + wave);
    ctx.lineTo(rx + 2, topY + 18);
    ctx.closePath();
    ctx.fillStyle = cp.activated ? "#6ee2a8" : "#ff79b0";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#24143a";
    ctx.stroke();

    // Top finial
    ctx.fillStyle = cp.activated ? "#ffdf69" : "#ffd6ea";
    ctx.fillRect(rx - 3, topY - 4, 6, 5);
  }

  _drawReverseZone(ctx, t, time) {
    const pulse = 0.2 + 0.08 * Math.sin(time * 4);
    ctx.save();
    ctx.fillStyle = `rgba(164, 88, 255, ${pulse})`;
    ctx.fillRect(Math.round(t.x), Math.round(t.y), Math.round(t.w), Math.round(t.h));
    ctx.strokeStyle = "rgba(218, 168, 255, 0.72)";
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(Math.round(t.x + 1), Math.round(t.y + 1), Math.round(t.w - 2), Math.round(t.h - 2));
    ctx.setLineDash([]);
    ctx.font = '900 18px "Courier New", monospace';
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(246, 224, 255, 0.9)";
    ctx.fillText("⇄", Math.round(t.x + t.w * 0.5), Math.round(t.y + 24));
    ctx.restore();
  }

  _drawGravityZone(ctx, t, time) {
    const dir = t.gravityDir ?? -1;
    const pulse = 0.2 + 0.08 * Math.sin(time * 5);
    ctx.save();
    ctx.fillStyle = dir === -1 ? `rgba(74, 198, 255, ${pulse})` : `rgba(110, 226, 168, ${pulse})`;
    ctx.fillRect(Math.round(t.x), Math.round(t.y), Math.round(t.w), Math.round(t.h));
    ctx.strokeStyle = dir === -1 ? "rgba(138, 224, 255, 0.8)" : "rgba(110, 226, 168, 0.8)";
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(Math.round(t.x + 1), Math.round(t.y + 1), Math.round(t.w - 2), Math.round(t.h - 2));
    ctx.setLineDash([]);

    const arrow = dir === -1 ? "▲" : "▼";
    const bob = Math.sin(time * 6) * 4 * dir;
    ctx.font = '900 16px "Courier New", monospace';
    ctx.textAlign = "center";
    ctx.fillStyle = "#e6faff";
    ctx.fillText(arrow, Math.round(t.x + t.w * 0.5), Math.round(t.y + t.h * 0.5 + 5 + bob));
    ctx.restore();
  }

  _drawPlayer(ctx, p, characterId, time) {
    const sheet = this.assets.characters[characterId] || this.assets.characters.Angela;
    const sw = PHYSICS.spriteWidth;
    const sh = PHYSICS.spriteHeight;
    const cx = p.x + p.w * 0.5;
    const footY = p.gravityDir === 1 ? p.y + p.h : p.y;

    ctx.save();
    ctx.translate(Math.round(cx), Math.round(footY));

    // Defeat reaction: tumble & fade
    if (!p.alive) {
      const deadT = Math.min(1, p.animTimer / PHYSICS.respawnDelay);
      ctx.translate(0, -p.h * 0.5 - Math.sin(deadT * Math.PI) * 28);
      ctx.rotate(deadT * Math.PI * 1.4 * p.facing);
      ctx.globalAlpha = Math.max(0.15, 1 - deadT * 0.9);
      ctx.translate(0, p.h * 0.5);
    }

    // Choose sprite frame (sheet: 4 frames of 160x176; 0=front, 1=profile-left, 2=action-left, 3=cheer-right)
    let frame = 0;
    let flipX = false;
    let bobY = 0;

    if (p.pose === "victory") {
      frame = 3;
      flipX = false;
      bobY = -Math.abs(Math.sin(time * 10)) * 7;
    } else if (p.pose === "jump" || p.pose === "fall" || p.pose === "surprised" || p.pose === "dead") {
      frame = 2;
      flipX = p.facing === 1;
    } else if (p.pose === "run") {
      frame = Math.floor(p.animTimer * 10) % 2 === 0 ? 1 : 2;
      flipX = p.facing === 1;
      bobY = -Math.abs(Math.sin(p.animTimer * 14)) * 2;
    } else {
      frame = 0;
      flipX = false;
      bobY = Math.sin(time * 4) * 1.2;
    }

    const scaleX = (flipX ? -1 : 1) * (p.squashX || 1);
    const scaleY = p.gravityDir * (p.squashY || 1);
    ctx.scale(scaleX, scaleY);

    if (sheet) {
      const frameW = Math.floor(sheet.width / 4) || 160;
      const frameH = sheet.height || 176;
      ctx.drawImage(
        sheet,
        frame * frameW,
        0,
        frameW,
        frameH,
        Math.round(-sw * 0.5),
        Math.round(-sh + 3 + bobY),
        sw,
        sh,
      );
    } else {
      // Crisp pixel fallback only if sprite image failed to load
      ctx.fillStyle = "#ff8cb8";
      ctx.fillRect(-12, -38, 24, 38);
      ctx.fillStyle = "#fff1d0";
      ctx.fillRect(-9, -34, 18, 14);
    }
    ctx.restore();

    // Surprise reaction bubble ("!")
    if (p.alive && p.surpriseTimer > 0) {
      const bx = Math.round(cx);
      const by = Math.round(p.gravityDir === 1 ? p.y - 14 : p.y + p.h + 22);
      ctx.save();
      ctx.fillStyle = "#ffdf69";
      ctx.strokeStyle = "#221236";
      ctx.lineWidth = 2;
      ctx.fillRect(bx - 9, by - 14, 18, 18);
      ctx.strokeRect(bx - 9, by - 14, 18, 18);
      ctx.font = '900 13px "Courier New", monospace';
      ctx.textAlign = "center";
      ctx.fillStyle = "#221236";
      ctx.fillText("!", bx, by - 1);
      ctx.restore();
    }
  }

  _drawFakeVictoryBanner(ctx, banner, sub, time) {
    ctx.save();
    ctx.fillStyle = "rgba(18, 14, 42, 0.62)";
    ctx.fillRect(0, 0, VIEWPORT.width, VIEWPORT.height);

    const bw = 420;
    const bh = 112;
    const bx = (VIEWPORT.width - bw) * 0.5;
    const by = (VIEWPORT.height - bh) * 0.5 - 24 + Math.sin(time * 8) * 3;

    ctx.fillStyle = "#251c4d";
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = "#ffdf69";
    ctx.lineWidth = 4;
    ctx.strokeRect(bx, by, bw, bh);

    ctx.font = '900 28px "Courier New", monospace';
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffdf69";
    ctx.fillText(banner || "LEVEL COMPLETE!", VIEWPORT.width * 0.5, by + 50);

    ctx.font = '700 15px "Courier New", monospace';
    ctx.fillStyle = "#ffe5f2";
    ctx.fillText(sub || "Wait a second...", VIEWPORT.width * 0.5, by + 84);
    ctx.restore();
  }

  _drawDeathToast(ctx, message) {
    ctx.save();
    const tw = Math.min(520, Math.max(260, message.length * 10 + 48));
    const th = 38;
    const tx = (VIEWPORT.width - tw) * 0.5;
    const ty = 18;
    ctx.fillStyle = "rgba(25, 17, 50, 0.92)";
    ctx.fillRect(tx, ty, tw, th);
    ctx.strokeStyle = "#ff79b0";
    ctx.lineWidth = 2.5;
    ctx.strokeRect(tx, ty, tw, th);
    ctx.font = '700 14px "Courier New", monospace';
    ctx.textAlign = "center";
    ctx.fillStyle = "#fff5d8";
    ctx.fillText(message, VIEWPORT.width * 0.5, ty + 24);
    ctx.restore();
  }

  _drawDebugWorld(ctx, engine) {
    ctx.save();
    ctx.lineWidth = 1.5;

    // Platform boxes (green)
    ctx.strokeStyle = "#3dff9b";
    for (const p of engine.platforms) {
      ctx.strokeRect(p.x, p.y, p.w, p.h);
    }

    // Hazards (red)
    ctx.strokeStyle = "#ff4466";
    for (const h of engine.hazards) {
      ctx.strokeRect(h.x, h.y, h.w, h.h);
    }

    // Traps & Triggers
    ctx.font = '700 10px "Courier New", monospace';
    ctx.textAlign = "left";
    for (const t of engine.traps) {
      ctx.strokeStyle = t.lethal ? "#ff3b7f" : t.solid ? "#59c3ff" : "#ffd25a";
      ctx.strokeRect(t.x, t.y, t.w, t.h);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(`${t.id}:${t.state}`, t.x, t.y - 3);

      if (t.trigger?.rect) {
        const r = t.trigger.rect;
        ctx.strokeStyle = "rgba(255, 223, 105, 0.85)";
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(r.x, r.y, r.w, r.h);
        ctx.setLineDash([]);
      } else if (t.trigger?.type === "cross_x") {
        ctx.strokeStyle = "rgba(255, 223, 105, 0.7)";
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(t.trigger.x, 0);
        ctx.lineTo(t.trigger.x, engine.worldHeight);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // Player hitbox (cyan)
    const p = engine.player;
    ctx.strokeStyle = "#00f6ff";
    ctx.lineWidth = 2;
    ctx.strokeRect(p.x, p.y, p.w, p.h);
    ctx.restore();
  }

  _drawDebugHud(ctx, engine) {
    const p = engine.player;
    ctx.save();
    ctx.fillStyle = "rgba(10, 10, 26, 0.82)";
    ctx.fillRect(10, 54, 240, 92);
    ctx.strokeStyle = "#00f6ff";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(10, 54, 240, 92);
    ctx.font = '700 11px "Courier New", monospace';
    ctx.textAlign = "left";
    ctx.fillStyle = "#b8f7ff";
    ctx.fillText(`DEBUG FPS:${Math.round(this.fps)} LVL:${engine.level?.id} STATE:${engine.state}`, 18, 72);
    ctx.fillText(`POS: (${Math.round(p.x)}, ${Math.round(p.y)})  VEL: (${Math.round(p.vx)}, ${Math.round(p.vy)})`, 18, 90);
    ctx.fillText(`GND:${p.grounded ? "Y" : "N"} GRAV:${p.gravityDir} REV:${p.controlsReversed ? "Y" : "N"}`, 18, 108);
    ctx.fillText(`TRAPS:${engine.traps.length} INVINCIBLE:${engine.invincible ? "ON" : "OFF"}`, 18, 126);
    ctx.restore();
  }
}
