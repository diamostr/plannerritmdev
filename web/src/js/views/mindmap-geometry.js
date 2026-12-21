// Coordinates are unscaled world units; dimensions come from the rendered node.
export function edgePath(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const gapX = Math.abs(dx) - (a.w + b.w) / 2;
  const gapY = Math.abs(dy) - (a.h + b.h) / 2;
  if (gapX <= 0 && gapY <= 0) return ''; // overlapping nodes have no visible connector gap
  if (gapX > 0 && (gapY <= 0 || Math.abs(dx) > Math.abs(dy) * 0.3)) {
    const sign = Math.sign(dx);
    const x1 = a.x + sign * a.w / 2, x2 = b.x - sign * b.w / 2, mid = (x1 + x2) / 2;
    return 'M' + x1 + ',' + a.y + ' C' + mid + ',' + a.y + ' ' + mid + ',' + b.y + ' ' + x2 + ',' + b.y;
  }
  const sign = Math.sign(dy);
  const y1 = a.y + sign * a.h / 2, y2 = b.y - sign * b.h / 2, mid = (y1 + y2) / 2;
  return 'M' + a.x + ',' + y1 + ' C' + a.x + ',' + mid + ' ' + b.x + ',' + mid + ' ' + b.x + ',' + y2;
}

export function boxBounds(boxes) {
  if (!boxes.length) return null;
  return boxes.reduce((a, b) => ({
    l: Math.min(a.l, b.x - b.w / 2), t: Math.min(a.t, b.y - b.h / 2),
    r: Math.max(a.r, b.x + b.w / 2), b: Math.max(a.b, b.y + b.h / 2),
  }), { l: Infinity, t: Infinity, r: -Infinity, b: -Infinity });
}

export function fitBoxes(boxes, area, maxZoom = 1.3) {
  const b = boxBounds(boxes);
  if (!b || area.r <= area.l || area.b <= area.t) return null;
  const k = Math.min((area.r - area.l) / Math.max(1, b.r - b.l),
    (area.b - area.t) / Math.max(1, b.b - b.t), maxZoom);
  return { k, x: (area.l + area.r - (b.l + b.r) * k) / 2,
    y: (area.t + area.b - (b.t + b.b) * k) / 2, fitted: true };
}
