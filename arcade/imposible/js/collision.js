export function aabbOverlap(a, b) {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

export function insetBox(box, padX = 0, padY = 0) {
  return {
    x: box.x + padX,
    y: box.y + padY,
    w: Math.max(2, box.w - padX * 2),
    h: Math.max(2, box.h - padY * 2),
  };
}

export function pointInBox(px, py, box) {
  return px >= box.x && px <= box.x + box.w && py >= box.y && py <= box.y + box.h;
}

export function centerOf(box) {
  return { x: box.x + box.w * 0.5, y: box.y + box.h * 0.5 };
}

export function distanceBetweenCenters(a, b) {
  const ca = centerOf(a);
  const cb = centerOf(b);
  return Math.hypot(ca.x - cb.x, ca.y - cb.y);
}

/**
 * Resolve horizontal movement against solid AABBs.
 */
export function moveAndCollideX(entity, dx, solids) {
  entity.x += dx;
  let hitLeft = false;
  let hitRight = false;
  for (let i = 0; i < solids.length; i++) {
    const s = solids[i];
    if (!s.solid) continue;
    if (s.oneWay) continue;
    if (!aabbOverlap(entity, s)) continue;
    if (dx > 0) {
      entity.x = s.x - entity.w;
      entity.vx = 0;
      hitRight = true;
    } else if (dx < 0) {
      entity.x = s.x + s.w;
      entity.vx = 0;
      hitLeft = true;
    }
  }
  return { hitLeft, hitRight };
}

/**
 * Resolve vertical movement against solid AABBs (supports gravityDir = +1 or -1).
 */
export function moveAndCollideY(entity, dy, solids, gravityDir = 1) {
  const prevY = entity.y;
  entity.y += dy;
  let grounded = false;
  let hitCeiling = false;
  let standingOn = null;

  for (let i = 0; i < solids.length; i++) {
    const s = solids[i];
    if (!s.solid) continue;
    if (!aabbOverlap(entity, s)) continue;

    if (s.oneWay) {
      if (gravityDir === 1) {
        const wasAbove = prevY + entity.h <= s.y + 4;
        if (dy >= 0 && wasAbove) {
          entity.y = s.y - entity.h;
          entity.vy = 0;
          grounded = true;
          standingOn = s;
        }
      } else {
        const wasBelow = prevY >= s.y + s.h - 4;
        if (dy <= 0 && wasBelow) {
          entity.y = s.y + s.h;
          entity.vy = 0;
          grounded = true;
          standingOn = s;
        }
      }
      continue;
    }

    if (dy > 0) {
      entity.y = s.y - entity.h;
      entity.vy = 0;
      if (gravityDir === 1) {
        grounded = true;
        standingOn = s;
      } else {
        hitCeiling = true;
      }
    } else if (dy < 0) {
      entity.y = s.y + s.h;
      entity.vy = 0;
      if (gravityDir === -1) {
        grounded = true;
        standingOn = s;
      } else {
        hitCeiling = true;
      }
    }
  }

  return { grounded, hitCeiling, standingOn };
}
