const ROOTS = [36, 32, 39, 34];
const BASS_PATTERN = new Map([[0, 0], [3, 0], [6, 12], [8, 0], [11, 7], [14, 12]]);
const LEAD_PATTERN = new Map([[2, 12], [7, 19], [10, 15], [15, 19]]);
const LOOKAHEAD = 0.085;

function frequency(note) {
  return 440 * 2 ** ((note - 69) / 12);
}

export function createSoundtrack(context) {
  const output = context.createGain();
  output.gain.value = 0;
  output.connect(context.destination);

  const noise = context.createBuffer(1, Math.ceil(context.sampleRate * 0.18), context.sampleRate);
  const samples = noise.getChannelData(0);
  let seed = 6517;
  for (let i = 0; i < samples.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    samples[i] = seed / 2147483648 - 1;
  }

  let step = 0;
  let nextStep = null;

  function playVoice(source, signal, when, duration, volume, attack) {
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0.0001, when);
    envelope.gain.linearRampToValueAtTime(volume, when + attack);
    envelope.gain.exponentialRampToValueAtTime(0.0001, when + duration);
    signal.connect(envelope).connect(output);
    source.start(when);
    source.stop(when + duration);
  }

  function synth(when, start, end, type, duration, volume) {
    const voice = context.createOscillator();
    voice.type = type;
    voice.frequency.setValueAtTime(start, when);
    if (start !== end) voice.frequency.exponentialRampToValueAtTime(end, when + duration * 0.55);
    playVoice(voice, voice, when, duration, volume, 0.008);
  }

  function percussion(when, cutoff, duration, volume) {
    const voice = context.createBufferSource();
    voice.buffer = noise;
    const filter = context.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = cutoff;
    voice.connect(filter);
    playVoice(voice, filter, when, duration, volume, 0.002);
  }

  function schedule(when, speed, interval) {
    const beat = step % 16;
    const bar = Math.floor(step / 16);
    const root = ROOTS[bar];

    if (beat === 0 || beat === 8 || (speed >= 4.4 && beat === 11 && bar % 2 === 1)) {
      synth(when, 135, 47, 'sine', 0.21, beat === 0 ? 0.32 : 0.24);
    }
    if (beat % 4 === 2) percussion(when, 7000, 0.052, 0.11);
    if (speed >= 4.4 && (beat === 4 || beat === 12)) percussion(when, 1500, 0.135, 0.18);

    const bassNote = BASS_PATTERN.get(beat);
    if (speed >= 3.9 && bassNote !== undefined) {
      const pitch = frequency(root + bassNote);
      synth(when, pitch, pitch, 'triangle', interval * 1.3, 0.23);
    }

    const leadNote = LEAD_PATTERN.get(beat);
    if (speed >= 4.8 && leadNote !== undefined) {
      const majorThird = beat === 10 && bar !== 0 ? 1 : 0;
      const pitch = frequency(root + 12 + leadNote + majorThird);
      synth(when, pitch, pitch, 'sine', interval * 2.2, 0.13);
    }
  }

  return {
    update(speed) {
      const now = context.currentTime;
      if (nextStep === null) {
        output.gain.cancelScheduledValues(now);
        output.gain.setTargetAtTime(0.52, now, 0.025);
        step = 0;
        nextStep = now + 0.028;
      } else if (nextStep < now) {
        // Re-anchor after a stalled frame instead of playing all the missed notes.
        nextStep = now + 0.028;
      }

      const bpm = Math.min(144, 92 + (speed - 3.5) * 8);
      const interval = 15 / bpm;
      while (nextStep < now + LOOKAHEAD) {
        schedule(nextStep, speed, interval);
        step = (step + 1) % (16 * ROOTS.length);
        nextStep += interval;
      }
    },

    pause() {
      if (nextStep === null) return;
      const now = context.currentTime;
      output.gain.cancelScheduledValues(now);
      output.gain.setTargetAtTime(0, now, 0.012);
      nextStep = null;
    },
  };
}
