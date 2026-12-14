import test from 'node:test';
import assert from 'node:assert/strict';
import { fft, analyze, processAudio, separateComponents, learnNoiseProfile, measureLevel, selectionBounds } from '../web/dsp.mjs';

const SR = 16000;
function tone(frequency, amplitude = 0.4, duration = 1, rate = SR, phase = 0) {
  return Float32Array.from({ length: Math.round(duration * rate) }, (_, i) => amplitude * Math.sin(2 * Math.PI * frequency * i / rate + phase));
}
function add(...signals) {
  return Float32Array.from(signals[0], (_, i) => signals.reduce((sum, signal) => sum + signal[i], 0));
}
function seededNoise(length, level = 0.02, seed = 41) {
  let state = seed >>> 0;
  return Float32Array.from({ length }, () => {
    state ^= state << 13; state ^= state >>> 17; state ^= state << 5;
    return ((state >>> 0) / 4294967296 * 2 - 1) * level;
  });
}
function amplitude(signal, frequency, rate = SR, start = 0, end = signal.length) {
  let real = 0, imag = 0;
  for (let i = start; i < end; i++) {
    real += signal[i] * Math.cos(2 * Math.PI * frequency * i / rate);
    imag += signal[i] * Math.sin(2 * Math.PI * frequency * i / rate);
  }
  return 2 * Math.hypot(real, imag) / Math.max(1, end - start);
}
function maxError(a, b) {
  let error = 0;
  for (let i = 0; i < a.length; i++) error = Math.max(error, Math.abs(a[i] - b[i]));
  return error;
}
function rms(signal) { return Math.sqrt(signal.reduce((sum, value) => sum + value * value, 0) / Math.max(1, signal.length)); }
function mse(a, b) { return a.reduce((sum, x, i) => sum + (x - b[i]) ** 2, 0) / Math.max(1, a.length); }

test('FFT resolves a known bin and round-trips complex values', () => {
  const n = 1024, bin = 37;
  const real = Float64Array.from({ length: n }, (_, i) => Math.cos(2 * Math.PI * bin * i / n));
  const imag = Float64Array.from({ length: n }, (_, i) => 0.2 * Math.sin(2 * Math.PI * 17 * i / n));
  const originalR = real.slice(), originalI = imag.slice();
  fft(real, imag);
  assert.ok(Math.abs(real[bin] - n / 2) < 1e-8);
  fft(real, imag, true);
  assert.ok(maxError(real, originalR) < 1e-12);
  assert.ok(maxError(imag, originalI) < 1e-12);
  assert.throws(() => fft(new Float64Array(100), new Float64Array(100)), /power of two/);
  assert.throws(() => fft(new Float64Array(8), new Float64Array(4)), /matching/);
});

test('display analysis reports real dBFS, correct coordinates and anti-phase stereo energy', () => {
  const input = tone(1000, 0.5);
  const opposite = Float32Array.from(input, x => -x);
  const data = analyze([input, opposite], SR, { fftSize: 1024, hopSize: 64, maxFrames: 23 });
  assert.ok(data.frames <= 23);
  assert.equal(data.unit, 'dBFS');
  assert.equal(data.bins, 513);
  assert.equal(data.magnitudes.length, data.frames * data.bins);
  const frame = Math.floor(data.frames / 2);
  const row = data.magnitudes.subarray(frame * data.bins, (frame + 1) * data.bins);
  const peak = row.indexOf(Math.max(...row));
  assert.equal(peak * SR / data.fftSize, 1000);
  assert.ok(Math.abs(row[peak] - 20 * Math.log10(0.5)) < 0.01);
  assert.ok(data.hopSize >= 64);
  assert.ok((data.frames - 1) * data.hopSize / SR <= data.duration);
});

test('overlap-add reconstruction is transparent when spectral reduction is zero', () => {
  const input = add(tone(437, 0.35, 0.3), seededNoise(Math.round(SR * 0.3), 0.04));
  const copy = input.slice();
  const output = processAudio([input], SR, 'denoise', { reduction: 0, smoothing: 40, fftSize: 512 })[0];
  assert.ok(maxError(output, input) < 1e-6, `Overlap-add error ${maxError(output, input)}`);
  assert.deepEqual(input, copy, 'Input PCM must never be mutated');
  assert.notEqual(input.buffer, output.buffer);
});

test('hum notch removes mains while preserving a distant musical tone', () => {
  const input = add(tone(50, 0.2, 2), tone(100, 0.08, 2), tone(997, 0.3, 2));
  const output = processAudio([input], SR, 'hum', { frequency: 50, harmonics: 6, q: 30, reduction: 30 })[0];
  const from = SR;
  assert.ok(amplitude(output, 50, SR, from) < amplitude(input, 50, SR, from) * 0.08);
  assert.ok(amplitude(output, 100, SR, from) < amplitude(input, 100, SR, from) * 0.08);
  assert.ok(amplitude(output, 997, SR, from) > amplitude(input, 997, SR, from) * 0.98);
});

test('gain and peak normalization produce calibrated levels without mutating input', () => {
  const input = Float32Array.of(0, 0.1, -0.2, 0.05);
  const gained = processAudio([input], SR, 'gain', { gain: 20 * Math.log10(2) })[0];
  assert.ok(Math.abs(gained[2] + 0.4) < 1e-7);
  const normalized = processAudio([input], SR, 'normalize', { target: -1 })[0];
  assert.ok(Math.abs(Math.max(...normalized.map(Math.abs)) - 10 ** (-1 / 20)) < 1e-6);
  assert.deepEqual(input, Float32Array.of(0, 0.1, -0.2, 0.05));
});

test('all time-scoped processing leaves samples outside the selected interval unchanged', () => {
  const input = add(tone(330, 0.2, 0.2), seededNoise(3200, 0.01));
  const selection = { start: 0.05, end: 0.12, low: 0, high: SR / 2 };
  for (const id of ['gain', 'denoise', 'repair', 'hum', 'wind', 'deess', 'dc', 'dereverb']) {
    const out = processAudio([input], SR, id, { fftSize: 256, gain: -12 }, selection)[0];
    for (let i = 0; i < input.length; i++) {
      if (i < 800 || i >= 1920) assert.equal(out[i], input[i], `${id} changed unselected sample ${i}`);
    }
  }
});

test('spectral repair attenuates only the chosen band and selected time', () => {
  const input = add(tone(300, 0.25), tone(3000, 0.25));
  const selection = { start: 0.2, end: 0.8, low: 2500, high: 3500 };
  const output = processAudio([input], SR, 'repair', { strength: 100, mode: 'attenuate', fftSize: 1024, feather: 8 }, selection)[0];
  const from = Math.round(SR * 0.35), to = Math.round(SR * 0.65);
  assert.ok(amplitude(output, 3000, SR, from, to) < 0.02);
  assert.ok(Math.abs(amplitude(output, 300, SR, from, to) - 0.25) < 0.003);
  assert.deepEqual(output.slice(0, 3200), input.slice(0, 3200));
  assert.deepEqual(output.slice(12800), input.slice(12800));
});

test('noise learning and spectral denoise reduce broadband noise around a tone', () => {
  const noise = seededNoise(SR, 0.08);
  const clean = tone(1000, 0.35);
  const input = add(clean, noise);
  const profile = learnNoiseProfile([noise], SR, null, { fftSize: 512 });
  const output = processAudio([input], SR, 'denoise', { fftSize: 512, mode: 'learned', noiseProfile: profile, threshold: -100, reduction: 18, smoothing: 15, preserve: 90 })[0];
  assert.ok(amplitude(output, 1000, SR, SR / 4, SR * 3 / 4) > 0.32);
  assert.ok(mse(output.slice(1024, -1024), clean.slice(1024, -1024)) < mse(input.slice(1024, -1024), clean.slice(1024, -1024)) * 0.7);
  assert.throws(() => processAudio([input], SR, 'denoise', { fftSize: 1024, noiseProfile: profile }), /different FFT size/);
});

test('lasso repair honors its log-frequency polygon rather than its bounding rectangle', () => {
  const input = add(tone(1000, 0.2, 0.8), tone(2500, 0.2, 0.8), tone(5000, 0.2, 0.8));
  const selection = {
    shape: 'lasso', start: 0.1, end: 0.7, low: 800, high: 4500,
    points: [{ time: 0.1, freq: 800 }, { time: 0.7, freq: 800 }, { time: 0.1, freq: 4500 }],
  };
  const output = processAudio([input], SR, 'repair', { strength: 100, mode: 'attenuate', fftSize: 512, feather: 0, featherOctaves: 0 }, selection)[0];
  const earlyStart = Math.round(SR * 0.17), earlyEnd = Math.round(SR * 0.24);
  const lateStart = Math.round(SR * 0.53), lateEnd = Math.round(SR * 0.6);
  assert.ok(amplitude(output, 2500, SR, earlyStart, earlyEnd) < 0.025, 'Inside triangle must be attenuated');
  assert.ok(amplitude(output, 2500, SR, lateStart, lateEnd) > 0.19, 'Outside triangle but inside its box must be retained');
  assert.ok(amplitude(output, 1000, SR, lateStart, lateEnd) < 0.04, 'The low harmonic is still inside the triangle');
  assert.ok(amplitude(output, 5000, SR, earlyStart, earlyEnd) > 0.19);
  assert.deepEqual(output.slice(0, 1600), input.slice(0, 1600));
});

test('brush gain affects the painted spectral stroke and preserves neighboring tones', () => {
  const input = add(tone(1000, 0.2, 0.6), tone(3000, 0.2, 0.6));
  const selection = {
    shape: 'brush', points: [{ time: 0.2, freq: 1000 }, { time: 0.4, freq: 1000 }],
    brushRadiusTime: 0.03, brushRadiusOctaves: 0.18,
  };
  const output = processAudio([input], SR, 'gain', { gain: -24, fftSize: 512, feather: 4 }, selection)[0];
  assert.ok(amplitude(output, 1000, SR, 4000, 5600) < 0.03);
  assert.ok(amplitude(output, 3000, SR, 4000, 5600) > 0.195);
  assert.deepEqual(output.slice(0, 2400), input.slice(0, 2400));
  assert.deepEqual(output.slice(7200), input.slice(7200));
});

test('harmonic selection processes partials while retaining interstitial frequencies', () => {
  const input = add(tone(500, 0.2, 0.6), tone(1000, 0.2, 0.6), tone(750, 0.2, 0.6));
  const selection = { shape: 'harmonic', start: 0.1, end: 0.5, fundamental: 500, harmonics: 4, bandwidthOctaves: 0.05 };
  const output = processAudio([input], SR, 'repair', { strength: 100, fftSize: 1024, feather: 8 }, selection)[0];
  assert.ok(amplitude(output, 500, SR, 3200, 6400) < 0.09);
  assert.ok(amplitude(output, 1000, SR, 3200, 6400) < 0.06);
  assert.ok(amplitude(output, 750, SR, 3200, 6400) > 0.19);
});

test('selection regions add spectral bands and subtract a region without erasing the other band', () => {
  const input = add(tone(1000, 0.2, 0.8), tone(3000, 0.2, 0.8));
  const selection = {
    regions: [
      { operation: 'add', shape: 'rectangle', start: 0.1, end: 0.7, low: 800, high: 1200 },
      { operation: 'add', shape: 'rectangle', start: 0.1, end: 0.7, low: 2800, high: 3200 },
      { operation: 'subtract', shape: 'rectangle', start: 0.4, end: 0.7, low: 800, high: 1200 },
    ],
  };
  assert.deepEqual(selectionBounds(selection, SR, input.length), { start: 0.1, end: 0.7, low: 800, high: 3200, startSample: 1600, endSample: 11200 });
  const output = processAudio([input], SR, 'repair', { strength: 100, fftSize: 512, feather: 4 }, selection)[0];
  assert.ok(amplitude(output, 1000, SR, 3200, 4800) < 0.015);
  assert.ok(amplitude(output, 3000, SR, 3200, 4800) < 0.015);
  assert.ok(amplitude(output, 1000, SR, 8000, 9600) > 0.195, 'Subtracting the low region must restore it');
  assert.ok(amplitude(output, 3000, SR, 8000, 9600) < 0.015, 'The independently added high region stays active');
  assert.deepEqual(output.slice(0, 1600), input.slice(0, 1600));
  assert.deepEqual(output.slice(11200), input.slice(11200));
});

test('disjoint region selections preserve the unselected time gap exactly', () => {
  const input = tone(1000, 0.25, 0.8);
  const selection = { regions: [
    { operation: 'add', start: 0.1, end: 0.25, low: 0, high: 8000 },
    { operation: 'add', start: 0.5, end: 0.7, low: 0, high: 8000 },
  ] };
  const output = processAudio([input], SR, 'gain', { gain: -24, fftSize: 512 }, selection)[0];
  assert.deepEqual(output.slice(4000, 8000), input.slice(4000, 8000));
  assert.ok(amplitude(output, 1000, SR, 2400, 3200) < 0.03);
  assert.ok(amplitude(output, 1000, SR, 8800, 10400) < 0.03);
});

test('toolbar selection feather affects time-domain edges without changing the module setting', () => {
  const input = new Float32Array(SR / 2).fill(0.4);
  const selection = { start: 0.1, end: 0.4, low: 0, high: SR / 2 };
  const params = { gain: -40, feather: 0 };
  const hard = processAudio([input], SR, 'gain', params, { ...selection, feather: 0 })[0];
  const soft = processAudio([input], SR, 'gain', params, { ...selection, feather: 100 })[0];
  assert.ok(hard[Math.round(SR * 0.11)] < 0.005);
  assert.ok(soft[Math.round(SR * 0.11)] > 0.35);
  assert.ok(soft[Math.round(SR * 0.25)] < 0.005);
  assert.deepEqual(soft.slice(0, 1600), input.slice(0, 1600));
  assert.deepEqual(soft.slice(6400), input.slice(6400));
  assert.deepEqual(params, { gain: -40, feather: 0 });
});

test('toolbar feather also shapes spectral masks and propagates through region unions', () => {
  const input = tone(1000, 0.25, 0.6);
  const region = { operation: 'add', start: 0.1, end: 0.5, low: 800, high: 1200 };
  const params = { strength: 100, feather: 0, fftSize: 512 };
  const hard = processAudio([input], SR, 'repair', params, { regions: [region], feather: 0 })[0];
  const soft = processAudio([input], SR, 'repair', params, { regions: [region], feather: 100 })[0];
  assert.ok(amplitude(soft, 1000, SR, 1920, 2240) > amplitude(hard, 1000, SR, 1920, 2240) * 5);
  assert.ok(amplitude(soft, 1000, SR, 4000, 5600) < 0.015);
  assert.deepEqual(soft.slice(0, 1600), input.slice(0, 1600));
  assert.deepEqual(soft.slice(8000), input.slice(8000));
});

test('harmonic smoothing, bleed amount and transient preservation are connected controls', () => {
  const input = add(tone(500, 0.25, 0.5), tone(1200, 0.12, 0.5));
  const range = { start: 0.1, end: 0.4, low: 0, high: 8000 };
  const hard = processAudio([input], SR, 'harmonic', { strength: 80, smoothing: 0, fftSize: 512 }, range)[0];
  const smooth = processAudio([input], SR, 'harmonic', { strength: 80, smoothing: 100, fftSize: 512 }, range)[0];
  assert.ok(maxError(hard, smooth) > 0.01, 'Harmonic smoothing must change its spectral contour');
  const reference = tone(500, 0.25, 0.5);
  const dry = processAudio([input], SR, 'bleed', { reference: [reference], strength: 0, reduction: 24 })[0];
  const reduced = processAudio([input], SR, 'bleed', { reference: [reference], strength: 100, reduction: 24 })[0];
  assert.deepEqual(dry, input);
  assert.ok(amplitude(reduced, 500, SR, 3200, 6400) < amplitude(input, 500, SR, 3200, 6400) * 0.3);
  const decaying = Float32Array.from(input, (_, i) => {
    const t = i / SR;
    return 0.3 * Math.sin(2 * Math.PI * 500 * t) * Math.exp(-t * 6) + (t > 0.22 && t < 0.24 ? 0.4 * Math.sin(2 * Math.PI * 3000 * t) : 0);
  });
  const flat = processAudio([decaying], SR, 'dereverb', { reduction: 90, tail: 400, preserve: 0, fftSize: 512 })[0];
  const protectedOnsets = processAudio([decaying], SR, 'dereverb', { reduction: 90, tail: 400, preserve: 100, fftSize: 512 })[0];
  assert.ok(maxError(flat, protectedOnsets) > 0.001, 'Global onset protection must affect lingering frequency bins');
});

test('HPSS components sum to the original and separate sustained energy from transients', () => {
  const sustained = tone(750, 0.3, 0.45);
  const input = sustained.slice();
  for (const center of [1000, 3300, 5600]) for (let i = center; i < center + 40; i++) input[i] += 0.5 * Math.exp(-(i - center) / 8) * (i % 2 ? 1 : -1);
  const stereo = [input, Float32Array.from(input, x => x * 0.6)];
  const separated = separateComponents(stereo, SR, { fftSize: 512, temporalSize: 9, frequencySize: 17, margin: 2 });
  for (let ch = 0; ch < stereo.length; ch++) {
    const sum = Float32Array.from(input, (_, i) => separated.tonal[ch][i] + separated.transient[ch][i] + separated.noise[ch][i]);
    assert.ok(maxError(sum, stereo[ch]) < 1e-6);
    for (const name of ['tonal', 'transient', 'noise']) assert.ok(separated[name][ch].every(Number.isFinite));
  }
  assert.ok(amplitude(separated.tonal[0], 750) > 0.22);
  assert.ok(rms(separated.transient[0]) > 0.005);
  const sideRatio = rms(separated.tonal[1]) / rms(separated.tonal[0]);
  assert.ok(Math.abs(sideRatio - 0.6) < 1e-5, 'Shared masks must preserve stereo scaling');
});

test('click interpolation repairs an isolated impulse', () => {
  const clean = tone(300, 0.15, 0.1);
  const damaged = clean.slice(); damaged[800] += 0.8;
  const output = processAudio([damaged], SR, 'click', { sensitivity: 75, width: 3, strength: 100 })[0];
  assert.ok(Math.abs(output[800] - clean[800]) < 0.05);
  assert.ok(mse(output, clean) < mse(damaged, clean) * 0.1);
});

test('clipped peaks are reconstructed using boundary slopes', () => {
  const clean = tone(200, 0.95, 0.15);
  const threshold = 0.65;
  const damaged = Float32Array.from(clean, x => Math.max(-threshold, Math.min(threshold, x)));
  const output = processAudio([damaged], SR, 'declip', { threshold: 20 * Math.log10(threshold), strength: 100 })[0];
  assert.ok(mse(output.slice(80, -80), clean.slice(80, -80)) < mse(damaged.slice(80, -80), clean.slice(80, -80)) * 0.7);
});

test('DC correction, channel conversion and RMS metering have explicit semantics', () => {
  const input = Float32Array.of(0.2, 0.4, 0.2, 0.4);
  const corrected = processAudio([input], SR, 'dc')[0];
  assert.ok(Math.abs(corrected.reduce((a, b) => a + b, 0)) < 1e-6);
  const mono = processAudio([Float32Array.of(0.2, 0.6), Float32Array.of(0.4, 0.2)], SR, 'channels', { mode: 'mono' });
  assert.equal(mono.length, 2, 'Channel tools keep the project channel layout stable');
  assert.ok(maxError(mono[0], Float32Array.of(0.3, 0.4)) < 1e-7);
  assert.deepEqual(mono[0], mono[1]);
  const level = measureLevel([tone(1000, 0.5)], SR);
  assert.equal(level.unit, 'dBFS');
  assert.ok(Math.abs(level.peakDb + 6.0205999) < 1e-6);
  assert.ok(Math.abs(level.rmsDb + 9.0308999) < 1e-5);
});

test('empty, tiny and silent input stays finite for the available processors', () => {
  assert.equal(analyze([], SR).frames, 0);
  assert.deepEqual(processAudio([], SR, 'gain'), []);
  assert.deepEqual(separateComponents([], SR), { tonal: [], transient: [], noise: [] });
  const ids = ['repair', 'harmonic', 'denoise', 'hum', 'click', 'mouthclick', 'crackle', 'declip', 'wind', 'rustle', 'voice', 'dialogue', 'dereverb', 'plosive', 'breath', 'deess', 'eq', 'gain', 'normalize', 'loudness', 'fade', 'silence', 'channels', 'dc'];
  for (const length of [1, 7, 64]) for (const id of ids) {
    const input = new Float32Array(length);
    const output = processAudio([input], SR, id, { fftSize: 128 });
    assert.equal(output[0].length, length);
    assert.ok(output[0].every(Number.isFinite), `${id} produced a non-finite value`);
    assert.ok(output[0].every(x => x === 0), `${id} generated audio from silence`);
  }
  const split = separateComponents([Float32Array.of(0)], SR, { fftSize: 128 });
  assert.ok(split.tonal[0].every(Number.isFinite));
  assert.throws(() => processAudio([Float32Array.of(0.2)], SR, 'music-separation'), /not implemented/);
  assert.throws(() => processAudio([Float32Array.of(0.2)], SR, 'bleed'), /reference/);
  assert.throws(() => processAudio([Float32Array.of(0.2)], SR, 'gain', {}, { start: 1, end: 0 }), /reversed/);
});
