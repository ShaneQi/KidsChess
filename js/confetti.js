const COLORS = ['#ffe04a', '#e5395f', '#2fae74', '#5b4bb5', '#ff9d57', '#ffffff'];
let frame = 0;

/** A few seconds of falling paper over the whole page. */
export function confetti(canvas) {
  confetti.stop();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const ctx = canvas.getContext('2d');
  const scale = Math.min(devicePixelRatio, 2);
  const width = innerWidth;
  const height = innerHeight;
  canvas.width = width * scale;
  canvas.height = height * scale;
  ctx.scale(scale, scale);
  const bits = Array.from({ length: 140 }, (_, i) => ({
    x: Math.random() * width,
    y: -20 - Math.random() * height * 0.9,
    size: 8 + Math.random() * 9,
    fall: 190 + Math.random() * 190,
    sway: Math.random() * 6,
    spin: 2 + Math.random() * 5,
    color: COLORS[i % COLORS.length],
  }));
  const start = performance.now();
  const tick = (now) => {
    const t = (now - start) / 1000;
    ctx.clearRect(0, 0, width, height);
    let falling = false;
    for (const b of bits) {
      const y = b.y + b.fall * t;
      if (y > height + 20) continue;
      falling = true;
      ctx.save();
      ctx.translate(b.x + Math.sin(t * 2 + b.sway) * 24, y);
      ctx.rotate(t * b.spin);
      ctx.scale(1, Math.cos(t * b.spin * 1.3));
      ctx.fillStyle = b.color;
      ctx.fillRect(-b.size / 2, -b.size / 3, b.size, b.size / 1.5);
      ctx.restore();
    }
    frame = falling ? requestAnimationFrame(tick) : 0;
  };
  frame = requestAnimationFrame(tick);
  confetti.stop = () => {
    cancelAnimationFrame(frame);
    ctx.clearRect(0, 0, width, height);
  };
}
confetti.stop = () => {};
