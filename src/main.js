import './style.css';
import { createGame } from './game.js';
import { createCourse as create2DCourse } from './course-2d.js';
import { createSoundtrack } from './soundtrack.js';

const byId = (id) => document.getElementById(id);
const shell = document.querySelector('.shell');
const stage = byId('stage');
const menu = byId('menu');
const hud = byId('hud');
const steering = byId('steering');
const message = byId('message');
const summary = byId('summary');
const summaryTitle = byId('summary-title');
const start = byId('start');
const pause = byId('pause');
const resume = byId('continue');
const sound = byId('sound');
const fullscreen = byId('fullscreen');
const controls = byId('modes');
const difficulties = byId('difficulty');
const views = byId('views');
const preferences = 'blockdash';
const controlHelp = {
  standard: { keyboard: '← → or A / D to steer', touch: 'Hold either side to steer' },
  hard: { keyboard: 'Space to reverse', touch: 'Tap anywhere on the playfield to reverse' },
};
const keyboard = new Set();
const pointers = new Map();
const directionForKey = new Map([
  ['ArrowLeft', -1], ['ArrowRight', 1], ['a', -1], ['d', 1],
]);

function readPreference(key) {
  try { return localStorage.getItem(`${preferences}.${key}`); }
  catch { return null; }
}

function writePreference(key, value) {
  try { localStorage.setItem(`${preferences}.${key}`, value); }
  catch { /* Play still works when storage is blocked. */ }
}

const scores = new Map();
for (const difficulty of ['standard', 'hard']) {
  for (const view of ['2d', '3d']) {
    for (const controls of ['keyboard', 'touch']) {
      const key = `best.${difficulty}.${view}.${controls}`;
      const legacy = key === 'best.standard.2d.keyboard' ? readPreference('best.standard') : null;
      scores.set(key, Number(readPreference(key) ?? legacy) || 0);
    }
  }
}

let difficulty = 'standard';
difficulties.querySelector('input[value="standard"]').checked = true;
let best = 0;
let muted = readPreference('muted') === 'true';
let phase = 'menu';
let run = createGame();
let mode = window.matchMedia('(pointer: coarse)').matches ? 'touch' : 'keyboard';
controls.querySelector(`input[value="${mode}"]`).checked = true;
let endDelay = 0;
let audio;
let soundtrack;
let course;
let viewChange = 0;

function tone(frequency, endFrequency, duration, type, volume, delay = 0) {
  if (muted || audio?.state !== 'running') return;
  const time = audio.currentTime + delay;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, time);
  oscillator.frequency.exponentialRampToValueAtTime(endFrequency, time + duration);
  gain.gain.setValueAtTime(volume, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start(time);
  oscillator.stop(time + duration);
}

function updateSound() {
  sound.textContent = muted ? 'Sound off' : 'Sound on';
  sound.setAttribute('aria-pressed', String(!muted));
}

function enableSound() {
  if (muted || !window.AudioContext) return;
  audio ??= new AudioContext();
  soundtrack ??= createSoundtrack(audio);
  if (audio.state !== 'running') void audio.resume().catch(() => {});
}

function bestScoreKey() {
  return `best.${difficulty}.${stage.dataset.view}.${mode}`;
}

function loadBestScore() {
  best = scores.get(bestScoreKey()) ?? 0;
  updateScores();
}

function updateScores() {
  byId('score').textContent = run.game.score;
  byId('best').textContent = best;
  byId('lives').textContent = run.game.lives;
  byId('streak').textContent = run.game.streak;
}

function updateMenuBest() {
  let record = 0;
  let recordKey;
  for (const [key, score] of scores) {
    if (score <= record) continue;
    record = score;
    recordKey = key;
  }
  byId('menu-best').textContent = record;
  const bestMode = byId('menu-best-mode');
  bestMode.hidden = !recordKey;
  if (recordKey) {
    const [, level, view, input] = recordKey.split('.');
    bestMode.textContent = `${level === 'hard' ? 'Hard' : 'Classic'} · ${view.toUpperCase()} · ${input === 'touch' ? 'Touch' : 'Keyboard'}`;
  }
}

function updateControlHelp() {
  byId('control-help').textContent = controlHelp[difficulty][mode];
  byId('pause-help').textContent = mode === 'keyboard' ? 'Esc to pause' : 'Ⅱ to pause';
}

function showPhase(next) {
  phase = next;
  if (next !== 'playing') soundtrack?.pause();
  keyboard.clear();
  pointers.clear();
  menu.hidden = next !== 'menu';
  hud.hidden = next === 'menu';
  pause.hidden = next !== 'playing' || mode === 'keyboard';
  steering.hidden = next !== 'playing' || mode !== 'touch' || difficulty === 'hard';
  summary.hidden = next !== 'paused' && (next !== 'over' || endDelay > 0);

  if (next === 'paused' || next === 'over') {
    summaryTitle.textContent = next === 'paused' ? 'Paused' : 'Game over';
    byId('summary-result').textContent = `Score ${run.game.score} · Best ${best}`;
    byId('summary-result').hidden = next === 'paused';
    resume.textContent = next === 'paused' ? 'Resume' : 'Play again';
    if (!summary.hidden) summaryTitle.focus({ preventScroll: true });
  } else if (next === 'playing') {
    stage.focus({ preventScroll: true });
  } else {
    byId('menu-title').focus({ preventScroll: true });
  }
}

function beginRun() {
  enableSound();
  run = createGame(Math.random, { hard: difficulty === 'hard' });
  course.resetEffects();
  updateScores();
  showPhase('playing');
}

function togglePause() {
  if (phase === 'playing') showPhase('paused');
  else if (phase === 'paused') showPhase('playing');
}

controls.addEventListener('change', (event) => {
  mode = event.target.value;
  loadBestScore();
  updateControlHelp();
});

difficulties.addEventListener('change', (event) => {
  difficulty = event.target.value;
  loadBestScore();
  updateControlHelp();
});

async function updateView() {
  const view = views.querySelector('input:checked').value;
  if (course && stage.dataset.view === view) return;
  const change = ++viewChange;
  const oldCanvas = byId('course');
  const canvas = oldCanvas.cloneNode(false);
  course?.dispose();
  course = undefined;
  oldCanvas.replaceWith(canvas);
  stage.dataset.view = view;
  loadBestScore();
  start.disabled = true;
  message.hidden = true;

  try {
    const create = view === '2d' ? create2DCourse : (await import('./course-3d.js')).createCourse;
    if (change !== viewChange) return;
    course = create(canvas);
    start.disabled = false;
  } catch (error) {
    if (change !== viewChange) return;
    console.error(error);
    message.textContent = view === '3d'
      ? '3D requires WebGL. Choose 2D to play here.'
      : 'This browser could not open the 2D canvas.';
    message.hidden = false;
  }
}
views.addEventListener('change', updateView);

start.addEventListener('click', beginRun);
pause.addEventListener('click', togglePause);
resume.addEventListener('click', () => phase === 'paused' ? togglePause() : beginRun());
byId('main-menu').addEventListener('click', () => showPhase('menu'));
sound.addEventListener('click', () => {
  muted = !muted;
  if (muted) soundtrack?.pause();
  writePreference('muted', muted);
  updateSound();
  enableSound();
});
updateSound();

if (!document.fullscreenEnabled) fullscreen.hidden = true;
document.addEventListener('fullscreenchange', () => {
  fullscreen.textContent = document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen';
});
fullscreen.addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await shell.requestFullscreen();
  } catch {
    fullscreen.hidden = true;
  }
});

function normalizeKey(key) {
  return key.length === 1 ? key.toLowerCase() : key;
}

window.addEventListener('keydown', (event) => {
  const key = normalizeKey(event.key);
  if (key === 'Escape' && !event.repeat) togglePause();
  if (phase !== 'playing' || mode !== 'keyboard') return;
  if (difficulty === 'hard') {
    if (event.code === 'Space' || key === ' ') {
      event.preventDefault();
      if (!event.repeat) run.reverse();
    }
    return;
  }
  if (!directionForKey.has(key)) return;
  event.preventDefault();
  keyboard.add(key);
});
window.addEventListener('keyup', (event) => keyboard.delete(normalizeKey(event.key)));

stage.addEventListener('pointerdown', (event) => {
  if (phase !== 'playing' || difficulty !== 'hard' || mode !== 'touch') return;
  if (!event.isPrimary || event.button !== 0 || pause.contains(event.target)) return;
  run.reverse();
});

for (const [id, direction] of [['left', -1], ['right', 1]]) {
  const zone = byId(id);
  zone.addEventListener('pointerdown', (event) => {
    if (phase !== 'playing' || mode !== 'touch' || event.button !== 0) return;
    zone.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, direction);
  });
  zone.addEventListener('pointermove', (event) => {
    if (!pointers.has(event.pointerId)) return;
    const bounds = stage.getBoundingClientRect();
    pointers.set(event.pointerId, event.clientX < bounds.left + bounds.width / 2 ? -1 : 1);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    zone.addEventListener(type, (event) => pointers.delete(event.pointerId));
  }
}

function pauseOnLeave() {
  if (phase === 'playing') showPhase('paused');
}
window.addEventListener('blur', pauseOnLeave);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseOnLeave();
});

function frame(seconds) {
  if (phase === 'playing') {
    let direction = 0;
    if (mode === 'keyboard') {
      for (const key of keyboard) direction += directionForKey.get(key);
    } else {
      for (const value of pointers.values()) direction += value;
    }

    const event = run.step(seconds, Math.sign(direction));
    if (event) {
      course.burst(event.kind, event.x, event.y);
      if (event.kind === 'pass') {
        if (run.game.score > best) {
          best = run.game.score;
          const key = bestScoreKey();
          scores.set(key, best);
          writePreference(key, best);
          updateMenuBest();
        }
        if (event.streakReward) {
          course.pulseStreak();
          tone(523.25, 523.25, 0.13, 'triangle', 0.14);
          tone(659.25, 659.25, 0.13, 'triangle', 0.13, 0.085);
          tone(783.99, 783.99, 0.14, 'triangle', 0.12, 0.17);
          tone(1046.5, 1046.5, 0.24, 'sine', 0.15, 0.255);
        } else {
          tone(660, 740, 0.11, 'sine', 0.15);
          tone(880, 1040, 0.2, 'triangle', 0.09, 0.06);
        }
      } else {
        tone(150, 34, event.kind === 'over' ? 0.48 : 0.24, 'triangle', 0.2);
      }
      updateScores();
      if (event.kind === 'over') {
        endDelay = 0.75;
        showPhase('over');
      }
    }
  } else if (phase === 'over' && endDelay > 0) {
    endDelay -= seconds;
    if (endDelay <= 0) showPhase('over');
  }
  if (phase === 'playing' && !muted && run.game.timeScale === 1 && audio?.state === 'running') {
    soundtrack.update(run.game.speed);
  } else {
    soundtrack?.pause();
  }
  course.draw(run, phase, seconds);
}

updateMenuBest();
updateControlHelp();

let previousFrame;
function animate(time) {
  const seconds = previousFrame === undefined ? 0 : Math.min((time - previousFrame) / 1000, 0.05);
  previousFrame = time;
  if (course) frame(seconds);
  requestAnimationFrame(animate);
}

views.querySelector('input[value="2d"]').checked = true;
void updateView();
requestAnimationFrame(animate);
