const MAX_PARTICLES = 180;

export function createParticleSystem() {
  const list = [];

  function spawn(x, y, {
    count = 6,
    color = "#fff6d8",
    colors = null,
    speedMin = 25,
    speedMax = 110,
    angleMin = 0,
    angleMax = Math.PI * 2,
    gravity = 320,
    lifeMin = 0.25,
    lifeMax = 0.55,
    sizeMin = 3,
    sizeMax = 6,
  } = {}) {
    for (let i = 0; i < count; i++) {
      if (list.length >= MAX_PARTICLES) list.shift();
      const angle = angleMin + Math.random() * (angleMax - angleMin);
      const speed = speedMin + Math.random() * (speedMax - speedMin);
      const life = lifeMin + Math.random() * (lifeMax - lifeMin);
      const c = colors ? colors[i % colors.length] : color;
      list.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        gravity,
        life,
        maxLife: life,
        size: sizeMin + Math.random() * (sizeMax - sizeMin),
        color: c,
      });
    }
  }

  function burstDust(x, y) {
    spawn(x, y, {
      count: 6,
      colors: ["#fff8e1", "#e8d6b3", "#d4bfa0"],
      speedMin: 20,
      speedMax: 75,
      angleMin: Math.PI * 1.1,
      angleMax: Math.PI * 1.9,
      gravity: 160,
      lifeMin: 0.18,
      lifeMax: 0.34,
      sizeMin: 2,
      sizeMax: 4,
    });
  }

  function burstBricks(x, y) {
    spawn(x, y, {
      count: 10,
      colors: ["#d76a2e", "#9d4019", "#f0a254"],
      speedMin: 40,
      speedMax: 145,
      angleMin: Math.PI * 1.05,
      angleMax: Math.PI * 1.95,
      gravity: 540,
      lifeMin: 0.35,
      lifeMax: 0.65,
      sizeMin: 4,
      sizeMax: 7,
    });
  }

  function burstTrap(x, y, color = "#ff5e9c") {
    spawn(x, y, {
      count: 9,
      colors: [color, "#ffe066", "#ffffff"],
      speedMin: 55,
      speedMax: 160,
      gravity: 220,
      lifeMin: 0.2,
      lifeMax: 0.45,
      sizeMin: 3,
      sizeMax: 5,
    });
  }

  function burstDeath(x, y) {
    spawn(x, y, {
      count: 18,
      colors: ["#ff6b9d", "#ffdf69", "#ffffff", "#8fd3ff"],
      speedMin: 70,
      speedMax: 210,
      gravity: 380,
      lifeMin: 0.3,
      lifeMax: 0.65,
      sizeMin: 3,
      sizeMax: 6,
    });
  }

  function burstConfetti(x, y) {
    spawn(x, y, {
      count: 34,
      colors: ["#ff6ca8", "#ffdf69", "#6fe3a9", "#78c8ff", "#c8a2ff", "#ffffff"],
      speedMin: 80,
      speedMax: 270,
      angleMin: Math.PI * 1.1,
      angleMax: Math.PI * 1.9,
      gravity: 260,
      lifeMin: 0.7,
      lifeMax: 1.35,
      sizeMin: 4,
      sizeMax: 7,
    });
  }

  function update(dt) {
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      p.life -= dt;
      if (p.life <= 0) {
        list.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  function clear() {
    list.length = 0;
  }

  return {
    list,
    spawn,
    burstDust,
    burstBricks,
    burstTrap,
    burstDeath,
    burstConfetti,
    update,
    clear,
  };
}
