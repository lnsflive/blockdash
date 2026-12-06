const FIRST_GATE = 0.5;
const GATE_SPACING = 6;
const MAX_VISIBLE_GATES = 3;
const STARS_PER_STREAK_REWARD = 5;
const PALETTE = ['#653bae', '#155c92', '#bd4168', '#146d62', '#9c412c', '#5557b0'];

export function createGame(random = Math.random) {
  function gapPosition() {
    return random() * 4 - 2;
  }

  let nextGate = FIRST_GATE;
  const game = {
    x: gapPosition() / 2,
    y: -4.5,
    speed: 3.5,
    score: 0,
    streak: 0,
    lives: 3,
    timeScale: 1,
    slowdown: 0,
    colorIndex: Math.floor(random() * PALETTE.length),
    wallColor: '#11bcef',
    gates: [],
  };

  function fillCourse() {
    while (game.gates.length < MAX_VISIBLE_GATES) {
      game.gates.push({ x: gapPosition(), y: nextGate, cleared: false, broken: new Set() });
      nextGate += GATE_SPACING;
    }
  }

  fillCourse();

  return {
    game,
    get color() { return PALETTE[game.colorIndex]; },

    step(seconds, direction) {
      if (game.slowdown > 0) {
        game.slowdown -= seconds;
        if (game.slowdown <= 0) {
          if (game.speed > 10) game.speed -= 2;
          else if (game.speed > 7) game.speed -= 1;
        }
      } else {
        game.timeScale = Math.min(1, game.timeScale + seconds / 4);
      }

      const distance = game.speed * game.timeScale * seconds;
      game.x += direction * distance;
      game.y += distance;

      if (game.x < -16 || game.x > 17) {
        game.streak = 0;
        return { kind: 'over', x: game.x, y: game.y };
      }

      let event;
      for (const gate of game.gates) {
        const dy = Math.abs(game.y - gate.y);
        if (dy > 0.5) continue;

        const dx = game.x - gate.x;
        if (Math.abs(dx) <= 0.64 && !gate.cleared) {
          gate.cleared = true;
          game.score++;
          game.streak++;
          game.speed = Math.min(15, game.speed + 0.1);
          game.wallColor = PALETTE[game.colorIndex];
          game.colorIndex = (game.colorIndex + 1 + Math.floor(random() * (PALETTE.length - 1))) % PALETTE.length;
          event = {
            kind: 'pass',
            x: gate.x,
            y: gate.y,
            streakReward: game.streak % STARS_PER_STREAK_REWARD === 0,
          };
        }

        const brick = Math.floor(Math.abs(dx));
        const center = Math.sign(dx) * (brick + 0.5);
        if (brick < 1 || brick > 19 || dy > 0.48 || gate.broken.has(center)) continue;

        gate.broken.add(center);
        game.streak = 0;
        if (game.lives === 0) return { kind: 'over', x: game.x, y: game.y };

        game.lives--;
        game.timeScale = 0.2;
        game.slowdown = 0.5;
        event = { kind: 'hit', x: gate.x + center, y: gate.y };
      }

      if (game.gates[0].y < game.y - 5) {
        game.gates.shift();
        fillCourse();
      }
      return event;
    },
  };
}
