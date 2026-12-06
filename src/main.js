import './style.css';
import { createGame } from './game.js';
import { createCourse } from './course.js';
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
const controlHelp = {
  keyboard: '← → or A / D to steer',
  touch: 'Hold either side to steer',
  tilt: 'Tilt your device to steer',
};
const keyboard = new Set();
const pointers = new Map();
const directionForKey = new Map([
  ['ArrowLeft', -1], ['ArrowRight', 1], ['a', -1], ['d', 1],
]);

function readPreference(key) {
  try { return localStorage.getItem(key); }
  catch { return null; }
}

function writePreference(key, value) {
  try { localStorage.setItem(key, value); }
  catch { /* Play still works when storage is blocked. */ }
}

const records = {
  standard: Number(readPreference('blockdash.best.standard')) || 0,
  tilt: Number(readPreference('blockdash.best.tilt')) || 0,
};
let muted = readPreference('blockdash.muted') === 'true';
let phase = 'menu';
let run = createGame();
let mode = window.matchMedia('(pointer: coarse)').matches ? 'touch' : 'keyboard';
controls.querySelector(`input[value="${mode}"]`).checked = true;
let tilt = 0;
let tiltReady = false;
let endDelay = 0;
let audio;
let soundtrack;
let course;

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

function recordMode() {
  return mode === 'tilt' ? 'tilt' : 'standard';
}

function updateScores() {
  const best = records[recordMode()];
  byId('score').textContent = run.game.score;
  byId('best').textContent = best;
  byId('lives').textContent = run.game.lives;
  byId('streak').textContent = run.game.streak;
  byId('menu-best').textContent = best;
}

function updateControlHelp() {
  byId('control-help').textContent = controlHelp[mode];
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
  steering.hidden = next !== 'playing' || mode !== 'touch';
  summary.hidden = next !== 'paused' && (next !== 'over' || endDelay > 0);

  if (next === 'paused' || next === 'over') {
    summaryTitle.textContent = next === 'paused' ? 'Paused' : 'Game over';
    byId('summary-result').textContent = `Score ${run.game.score} · Best ${records[recordMode()]}`;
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
  run = createGame();
  course.resetEffects();
  updateScores();
  showPhase('playing');
}

function togglePause() {
  if (phase === 'playing') showPhase('paused');
  else if (phase === 'paused') showPhase('playing');
}

window.addEventListener('deviceorientation', ({ beta, gamma }) => {
  if (gamma === null || beta === null) return;
  const angle = window.screen.orientation?.angle ?? window.orientation ?? 0;
  const radians = angle * Math.PI / 180;
  tilt = gamma * Math.cos(radians) + beta * Math.sin(radians);
  tiltReady = true;
});

controls.addEventListener('change', (event) => {
  mode = event.target.value;
  message.hidden = true;
  updateScores();
  updateControlHelp();
});

start.addEventListener('click', async () => {
  enableSound();
  if (mode !== 'tilt') {
    beginRun();
    return;
  }

  start.disabled = true;
  controls.disabled = true;
  message.hidden = true;
  try {
    const orientation = window.DeviceOrientationEvent;
    if (!orientation) throw new Error();
    if (typeof orientation.requestPermission === 'function') {
      const permission = await orientation.requestPermission();
      if (permission !== 'granted') throw new Error();
    }
    for (let attempt = 0; !tiltReady && attempt < 12; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    if (!tiltReady) throw new Error();
    beginRun();
  } catch {
    message.textContent = 'Tilt is unavailable here. Try opening the game over HTTPS on a device with motion sensors, or choose Keyboard or Touch.';
    message.hidden = false;
  } finally {
    start.disabled = false;
    controls.disabled = false;
  }
});

pause.addEventListener('click', togglePause);
resume.addEventListener('click', () => phase === 'paused' ? togglePause() : beginRun());
byId('main-menu').addEventListener('click', () => showPhase('menu'));
sound.addEventListener('click', () => {
  muted = !muted;
  if (muted) soundtrack?.pause();
  writePreference('blockdash.muted', muted);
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
  if (phase !== 'playing' || mode !== 'keyboard' || !directionForKey.has(key)) return;
  event.preventDefault();
  keyboard.add(key);
});
window.addEventListener('keyup', (event) => keyboard.delete(normalizeKey(event.key)));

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
    if (mode === 'tilt') {
      if (Math.abs(tilt) > 4) direction = Math.sign(tilt);
    } else if (mode === 'keyboard') {
      for (const key of keyboard) direction += directionForKey.get(key);
    } else {
      for (const value of pointers.values()) direction += value;
    }

    const event = run.step(seconds, Math.sign(direction));
    if (event) {
      course.burst(event.kind, event.x, event.y);
      if (event.kind === 'pass') {
        const record = recordMode();
        if (run.game.score > records[record]) {
          records[record] = run.game.score;
          writePreference(`blockdash.best.${record}`, run.game.score);
        }
        if (event.streakReward) {
          course.pulseGrid();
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

updateScores();
updateControlHelp();

try {
  course = createCourse(byId('course'), frame);
  start.disabled = false;
} catch (error) {
  console.error(error);
  message.textContent = 'Block Dash needs a browser with WebGL enabled.';
  message.hidden = false;
}
