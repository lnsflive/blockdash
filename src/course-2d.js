const PARTICLE_COLORS = {
  trail: '#efe2ff',
  pass: '#ffdc57',
  hit: '#ffa497',
  over: '#fff8ef',
};
const GRID_PULSE_SECONDS = 0.7;

export function createCourse(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Canvas 2D is unavailable.');

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const star = new Path2D();
  for (let point = 0; point < 10; point++) {
    const angle = -Math.PI / 2 + point * Math.PI / 5;
    const radius = point % 2 === 0 ? 0.38 : 0.17;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (point === 0) star.moveTo(x, y);
    else star.lineTo(x, y);
  }
  star.closePath();

  const sparks = [];
  let width = 0;
  let height = 0;
  let unit = 1;
  let elapsed = 0;
  let lastTrailY = -Infinity;
  let pulse = 0;

  function resize() {
    const bounds = canvas.getBoundingClientRect();
    width = bounds.width;
    height = bounds.height;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    unit = Math.max(1, Math.min(height / 10, width / 7.8));
  }

  function particles(kind, x, y, count) {
    for (let i = 0; i < count; i++) {
      const spread = kind === 'trail' ? 0.65 : 4.2;
      const life = 0.35 + Math.random() * 0.24;
      sparks.push({
        x,
        y,
        vx: (Math.random() - 0.5) * spread,
        vy: (Math.random() - 0.5) * spread - 0.55,
        life,
        duration: life,
        size: 0.07 + Math.random() * 0.09,
        spin: Math.random() * 10 - 5,
        color: PARTICLE_COLORS[kind],
      });
    }
  }

  function draw({ game, color, hard }, phase, seconds) {
    const motion = phase === 'paused' ? 0 : seconds;
    elapsed += motion;
    const horizontalLimit = width / (2 * unit) * 0.65;
    const cameraX = hard ? game.x
      : Math.sign(game.x) * Math.max(0, Math.abs(game.x) - horizontalLimit);
    const playerY = height - 0.95 * unit;
    const screenX = (x) => width / 2 + (x - cameraX) * unit;
    const screenY = (y) => playerY - (y - game.y) * unit;

    ctx.fillStyle = '#100d19';
    ctx.fillRect(0, 0, width, height);
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, width, height);
    ctx.globalAlpha = 1;

    const xOrigin = ((screenX(0) % unit) + unit) % unit;
    const yOrigin = ((screenY(0) % unit) + unit) % unit;
    ctx.beginPath();
    for (let x = xOrigin; x < width; x += unit) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    for (let y = yOrigin; y < height; y += unit) {
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#634679';
    ctx.globalAlpha = 0.47;
    ctx.stroke();
    const pulseAge = GRID_PULSE_SECONDS - pulse;
    if (pulse > 0) {
      ctx.strokeStyle = '#ffdc79';
      ctx.globalAlpha = Math.min(pulseAge / 0.08, pulse / (GRID_PULSE_SECONDS - 0.08)) *
        (reducedMotion.matches ? 0.33 : 0.85);
      ctx.stroke();
      pulse = Math.max(0, pulse - motion);
    }
    ctx.globalAlpha = 1;

    const brickSize = 0.7 * unit;
    for (const gate of game.gates) {
      const y = screenY(gate.y);
      if (y < -unit || y > height + unit) continue;
      ctx.fillStyle = game.wallColor;
      for (let column = 1; column <= 19; column++) {
        const offset = column + 0.5;
        for (const side of [-1, 1]) {
          const center = side * offset;
          if (gate.broken.has(center)) continue;
          const x = screenX(gate.x + center);
          ctx.fillRect(x - brickSize / 2, y - brickSize / 2, brickSize, brickSize);
        }
      }

      if (!gate.cleared) {
        ctx.save();
        ctx.translate(screenX(gate.x), y);
        if (!reducedMotion.matches) ctx.rotate(-elapsed * 5.24);
        ctx.scale(unit, unit);
        ctx.fillStyle = '#ffdc57';
        ctx.fill(star);
        ctx.restore();
      }
    }

    if (phase === 'playing' && game.y - lastTrailY > 0.1) {
      particles('trail', game.x, game.y, 1);
      lastTrailY = game.y;
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const spark = sparks[i];
      spark.life -= motion;
      if (spark.life <= 0) {
        sparks.splice(i, 1);
        continue;
      }
      spark.x += spark.vx * motion;
      spark.y += spark.vy * motion;
      const size = spark.size * unit;
      ctx.save();
      ctx.translate(screenX(spark.x), screenY(spark.y));
      if (!reducedMotion.matches) ctx.rotate((spark.duration - spark.life) * spark.spin);
      ctx.globalAlpha = Math.min(1, spark.life * 4);
      ctx.fillStyle = spark.color;
      ctx.fillRect(-size / 2, -size / 2, size, size);
      ctx.restore();
    }

    if (phase !== 'over') {
      ctx.fillStyle = '#fff8ef';
      ctx.beginPath();
      ctx.arc(screenX(game.x), playerY, 0.15 * unit, 0, 2 * Math.PI);
      ctx.fill();
    }
  }

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);
  resize();
  return {
    draw,
    resetEffects() {
      sparks.length = 0;
      elapsed = 0;
      lastTrailY = -Infinity;
      pulse = 0;
    },
    pulseStreak: () => { pulse = GRID_PULSE_SECONDS; },
    burst: (kind, x, y) => particles(kind, x, y, kind === 'over' ? 32 : 16),
    dispose: () => resizeObserver.disconnect(),
  };
}
