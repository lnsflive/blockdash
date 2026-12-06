import { parseArgs } from 'node:util';
import { createGame } from '../src/game.js';

const { values } = parseArgs({
  options: {
    samples: { type: 'string', default: '4000' },
    seed: { type: 'string', default: '20261205' },
    csv: { type: 'boolean', default: false },
  },
});
const samples = Number(values.samples);
const seed = Number(values.seed);
if (!Number.isSafeInteger(samples) || samples < 400 || !Number.isSafeInteger(seed)) {
  throw new Error('Use an integer sample count of at least 400 and an integer seed.');
}

const left = createGame(() => 0).game;
const right = createGame(() => 1 - Number.EPSILON).game;
const spacing = left.gates[1].y - left.gates[0].y;
const maxShift = right.gates[0].x - left.gates[0].x;
const quarterUnit = 0.25;
const deadband = 0.2;

// Seconds unless noted. Otaki et al. report 314–336 ms mean for left/right arrows.
// The late profile tests delayed notice, higher latency and less precise release.
// Steering and aim errors are sensitivity assumptions, not measurements of Block Dash players.
// https://pmc.ncbi.nlm.nih.gov/articles/PMC6428657/#table1
const profiles = [
  { name: 'Early read', lookahead: 8.5, mean: 0.335, sd: 0.065, input: 0.018, releaseSD: 0.010, aimSD: 0.10, hz: 60, target: 0.99 },
  { name: 'Later read', lookahead: 7.25, mean: 0.390, sd: 0.085, input: 0.035, releaseSD: 0.016, aimSD: 0.14, hz: 30, target: 0.95 },
];

function createRandom(initialSeed) {
  let state = initialSeed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return (state + 0.5) / 4294967296;
  };
}

function normal(random) {
  return Math.sqrt(-2 * Math.log(random())) * Math.cos(2 * Math.PI * random());
}

function sampleInputs(profile, initialSeed) {
  const random = createRandom(initialSeed);
  // Right-skewed reaction times, with the mean and SD specified by the profile.
  const logSD = Math.sqrt(Math.log1p((profile.sd / profile.mean) ** 2));
  const logMean = Math.log(profile.mean) - logSD ** 2 / 2;
  return Array.from({ length: samples }, () => ({
    reaction: Math.exp(logMean + logSD * normal(random)),
    aim: profile.aimSD * normal(random),
    release: profile.releaseSD * normal(random),
    startError: Math.max(-0.60, Math.min(0.60, 0.16 * normal(random))),
    phase: random() / profile.hz,
  }));
}

function createTrial(profile) {
  const run = createGame(() => 0.5);
  const state = run.game;
  const [target, next, far] = state.gates;
  target.y = spacing;
  next.y = spacing * 2;
  far.y = spacing * 3;
  const dt = 1 / profile.hz;

  return (speed, shift, sample) => {
    // Tests one row-to-row transition. The runner just collected the previous star,
    // whose center was at -shift / 2. The next star is at +shift / 2.
    const startX = -shift / 2 + sample.startError;
    target.x = shift / 2;
    const desired = target.x + sample.aim - startX;
    const direction = Math.abs(desired) > deadband ? Math.sign(desired) : 0;
    const noticed = (spacing - profile.lookahead) / speed;
    const steerTime = Math.max(0.5 / speed, noticed + sample.reaction + profile.input);
    const releaseTime = steerTime + Math.max(0, Math.abs(desired) / speed + sample.release);
    const pressFrame = Math.ceil((steerTime - sample.phase) / dt);
    const releaseFrame = Math.ceil((releaseTime - sample.phase) / dt);

    // Advance past the empty stretch analytically, then use the game's real step
    // function for the encounter, including the speed gain on collecting the star.
    let frame = Math.floor(((spacing - 0.75) / speed - sample.phase) / dt);
    const steeredFrames = Math.max(0, Math.min(frame, releaseFrame) - pressFrame);
    state.x = startX + direction * steeredFrames * speed * dt;
    state.y = speed * (sample.phase + frame * dt);
    state.speed = speed;
    state.score = 0;
    state.streak = 0;
    state.lives = 3;
    state.slowdown = 0;
    state.timeScale = 1;
    target.cleared = false;
    target.broken.clear();

    while (state.y <= spacing + 0.5) {
      const steering = frame >= pressFrame && frame < releaseFrame ? direction : 0;
      const event = run.step(dt, steering);
      if (event?.kind === 'hit' || event?.kind === 'over') return false;
      frame++;
    }
    return state.score === 1;
  };
}

function lowerBound(successes) {
  const proportion = successes / samples;
  const z = 1.96;
  const factor = z ** 2 / samples;
  return (proportion + factor / 2 - z * Math.sqrt((proportion * (1 - proportion) + factor / 4) / samples)) / (1 + factor);
}

const experiments = profiles.map((profile, index) => ({
  ...profile,
  inputs: sampleInputs(profile, seed + index),
  validation: sampleInputs(profile, seed + 10000 + index),
  trial: createTrial(profile),
}));

const candidates = Array.from({ length: Math.floor((maxShift + 1e-8) / quarterUnit) + 1 }, (_, index) => index * quarterUnit);
const speeds = Array.from({ length: 116 }, (_, index) => (35 + index) / 10);
let transitions = 0;

function evaluate(experiment, speed, shift, inputs) {
  let successes = 0;
  for (const sample of inputs) successes += Number(experiment.trial(speed, shift, sample));
  transitions += inputs.length;
  return { rate: successes / samples, lower: lowerBound(successes) };
}

function findCap(experiment, speed) {
  let cap = null;
  for (const shift of candidates) {
    const result = evaluate(experiment, speed, shift, experiment.inputs);
    if (result.lower < experiment.target) break;
    const check = evaluate(experiment, speed, shift, experiment.validation);
    if (check.lower < experiment.target) break;
    cap = { shift, heldOut: check.rate };
  }
  return cap;
}

const rows = speeds.map(speed => {
  const [early, late] = experiments.map(experiment => findCap(experiment, speed));
  const shared = early && late ? Math.min(early.shift, late.shift) : null;
  return { speed, early, late, shared };
});
const percent = (value) => value == null ? '' : (value * 100).toFixed(2);

if (values.csv) {
  console.log('speed_units_per_second,seconds_between_walls,early_cap_units,early_holdout_success_percent,later_cap_units,later_holdout_success_percent,shared_cap_units');
  for (const { speed, early, late, shared } of rows) {
    console.log([speed.toFixed(1), (spacing / speed).toFixed(3), early?.shift, percent(early?.heldOut),
      late?.shift, percent(late?.heldOut), shared].join(','));
  }
} else {
  console.table(rows.filter(({ speed }) => [3.5, 5, 7, 9, 10.5, 12, 13, 14, 15].includes(speed))
    .map(({ speed, early, late, shared }) => ({
      speed,
      'seconds between walls': (spacing / speed).toFixed(3),
      'early cap': early?.shift ?? '—',
      'later cap': late?.shift ?? '—',
      'shared cap': shared ?? '—',
    })));
  console.log(`${transitions.toLocaleString('en-US')} simulated transitions across ${speeds.length} speeds. Seed ${seed}.`);
  console.log('Caps must pass independent samples using a 95% Wilson lower bound of 99% early and 95% later.');
}
