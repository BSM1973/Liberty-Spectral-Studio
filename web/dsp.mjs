/*
 * Liberty Spectral Studio — offline, deterministic signal processing.
 *
 * This module has no browser dependencies. Samples are linear floating-point
 * PCM. Time selections are half-open [start, end), measured in seconds.
 * Frequency selections are measured in Hz. Display magnitudes are dBFS.
 *
 * Voice focus, breath control, dereverberation and HPSS below are classical
 * signal-processing methods; they do not identify speakers or instruments.
 */

const PI2 = 2 * Math.PI;
const EPS = 1e-20;
const plans = new Map();
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const dbToGain = db => Math.pow(10, db / 20);
const square = x => x * x;

function value(params, key, fallback, min = -Infinity, max = Infinity) {
  const v = Number(params?.[key]);
  return clamp(Number.isFinite(v) ? v : fallback, min, max);
}

function validateSampleRate(sampleRate) {
  if (!Number.isFinite(sampleRate) || sampleRate < 1000 || sampleRate > 768000)
    throw new RangeError('The audio sample rate must be between 1,000 and 768,000 Hz.');
}

function validateAudio(channels, sampleRate) {
  validateSampleRate(sampleRate);
  if (!Array.isArray(channels)) throw new TypeError('Audio must be an array of PCM channels.');
  if (channels.length > 32) throw new RangeError('At most 32 audio channels are supported.');
  const length = channels[0]?.length ?? 0;
  for (const channel of channels) {
    if (!channel || typeof channel.length !== 'number' || channel.length !== length)
      throw new RangeError('Audio channels must have matching lengths.');
  }
  return length;
}

function copyAudio(channels) {
  return channels.map(channel => Float32Array.from(channel, x => Number.isFinite(x) ? x : 0));
}

function fftPlan(n) {
  if (!Number.isSafeInteger(n) || n < 1 || n > 65536 || (n & (n - 1)) !== 0)
    throw new RangeError('FFT length must be a power of two between 1 and 65,536.');
  if (plans.has(n)) return plans.get(n);
  const reverse = new Uint32Array(n);
  const cosine = new Float64Array(n / 2);
  const sine = new Float64Array(n / 2);
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    while (j & bit) { j ^= bit; bit >>= 1; }
    j ^= bit;
    reverse[i] = j;
  }
  for (let i = 0; i < n / 2; i++) {
    cosine[i] = Math.cos(PI2 * i / n);
    sine[i] = Math.sin(PI2 * i / n);
  }
  const plan = { reverse, cosine, sine };
  plans.set(n, plan);
  return plan;
}

/** In-place radix-2 FFT. The inverse is normalized by 1/N. */
export function fft(real, imag, inverse = false) {
  if (!real || !imag || real.length !== imag.length)
    throw new RangeError('Real and imaginary FFT arrays must have matching lengths.');
  const n = real.length;
  const { reverse, cosine, sine } = fftPlan(n);
  for (let i = 0; i < n; i++) {
    const j = reverse[i];
    if (i < j) {
      const r = real[i]; real[i] = real[j]; real[j] = r;
      const m = imag[i]; imag[i] = imag[j]; imag[j] = m;
    }
  }
  for (let size = 2; size <= n; size *= 2) {
    const half = size / 2;
    const stride = n / size;
    for (let base = 0; base < n; base += size) {
      for (let j = 0; j < half; j++) {
        const w = j * stride;
        const c = cosine[w];
        const s = inverse ? sine[w] : -sine[w];
        const even = base + j;
        const odd = even + half;
        const r = real[odd] * c - imag[odd] * s;
        const m = real[odd] * s + imag[odd] * c;
        real[odd] = real[even] - r;
        imag[odd] = imag[even] - m;
        real[even] += r;
        imag[even] += m;
      }
    }
  }
  if (inverse) {
    for (let i = 0; i < n; i++) { real[i] /= n; imag[i] /= n; }
  }
  return { real, imag };
}

function fftSizeOf(options = {}) {
  const requested = Number(options.fftSize ?? 2048);
  const n = clamp(2 ** Math.round(Math.log2(Number.isFinite(requested) && requested > 0 ? requested : 2048)), 128, 8192);
  return n;
}

function hann(n) {
  const window = new Float64Array(n);
  for (let i = 0; i < n; i++) window[i] = 0.5 - 0.5 * Math.cos(PI2 * i / n);
  return window;
}

function readFrame(channel, center, window, real, imag) {
  const n = window.length;
  const start = center - n / 2;
  imag.fill(0);
  for (let i = 0; i < n; i++) {
    const pos = start + i;
    const sample = pos >= 0 && pos < channel.length ? channel[pos] : 0;
    real[i] = (Number.isFinite(sample) ? sample : 0) * window[i];
  }
  fft(real, imag);
}

function mirror(real, imag) {
  const n = real.length;
  imag[0] = 0;
  imag[n / 2] = 0;
  for (let k = 1; k < n / 2; k++) {
    real[n - k] = real[k];
    imag[n - k] = -imag[k];
  }
}

/**
 * Return a frame-major log-magnitude spectrum. `magnitudes[f*bins+k]` is
 * dBFS (floor -120 dB), k is a linear FFT bin, and frame f is centered at
 * f*hopSize/sampleRate seconds. Stereo power is averaged, so anti-phase
 * channels remain visible. hopSize includes display downsampling.
 */
export function analyze(channels, sampleRate, options = {}) {
  const length = validateAudio(channels, sampleRate);
  const n = fftSizeOf(options);
  const bins = n / 2 + 1;
  const requestedHop = Math.round(value(options, 'hopSize', n / 4, 1, 100000000));
  const maxFrames = Math.round(value(options, 'maxFrames', 1800, 1, 20000));
  const hopSize = maxFrames === 1 ? Math.max(requestedHop, length) : Math.max(requestedHop, Math.ceil(Math.max(0, length - 1) / (maxFrames - 1)));
  const frames = length ? Math.min(maxFrames, Math.floor((length - 1) / hopSize) + 1) : 0;
  const magnitudes = new Float32Array(frames * bins);
  const result = { bins, frames, fftSize: n, hopSize, sampleRate, duration: length / sampleRate, magnitudes, unit: 'dBFS', minDb: -120, maxDb: 0 };
  if (!frames || !channels.length) return result;
  const window = hann(n);
  const norm = 2 / (n / 2);
  const real = new Float64Array(n), imag = new Float64Array(n);
  const powers = new Float64Array(bins);
  const sourceChannels = Number.isInteger(options.channel) && options.channel >= 0 && options.channel < channels.length ? [channels[options.channel]] : channels;
  for (let f = 0; f < frames; f++) {
    powers.fill(0);
    for (const channel of sourceChannels) {
      readFrame(channel, f * hopSize, window, real, imag);
      for (let k = 0; k < bins; k++) powers[k] += real[k] * real[k] + imag[k] * imag[k];
    }
    for (let k = 0; k < bins; k++) {
      const scale = (k === 0 || k === n / 2) ? norm / 2 : norm;
      const power = powers[k] / sourceChannels.length * scale * scale;
      magnitudes[f * bins + k] = Math.max(-120, 10 * Math.log10(Math.max(EPS, power)));
    }
  }
  return result;
}

function selectionRange(selection, length, sampleRate, depth = 0) {
  if (depth > 8) throw new RangeError('Selection regions are nested too deeply.');
  const duration = length / sampleRate;
  if (selection?.regions?.length) {
    if (selection.regions.length > 256) throw new RangeError('At most 256 selection regions can be combined.');
    const regions = selection.regions.map(region => ({
      operation: region.operation ?? region.op ?? 'add',
      range: selectionRange({ ...region, feather: region.feather ?? selection.feather ?? 0 }, length, sampleRate, depth + 1),
    }));
    let positives = [];
    for (const region of regions) {
      if (region.operation === 'replace') positives = [region.range];
      else if (region.operation !== 'subtract') positives.push(region.range);
    }
    const startTime = positives.length ? Math.min(...positives.map(r => r.startTime)) : 0;
    const endTime = positives.length ? Math.max(...positives.map(r => r.endTime)) : 0;
    const low = positives.length ? Math.min(...positives.map(r => r.low)) : 0;
    const high = positives.length ? Math.max(...positives.map(r => r.high)) : sampleRate / 2;
    return { start: Math.ceil(startTime * sampleRate), end: Math.min(length, Math.ceil(endTime * sampleRate)), startTime, endTime, low, high, selected: true, shape: 'regions', regions, positives, feather: value(selection, 'feather', 0, 0, 1000), audioLength: length };
  }
  let startTime = value(selection, 'start', 0, 0, duration);
  let endTime = value(selection, 'end', duration, 0, duration);
  let low = value(selection, 'low', 0, 0, sampleRate / 2);
  let high = value(selection, 'high', sampleRate / 2, 0, sampleRate / 2);
  if (endTime < startTime || high < low) throw new RangeError('Selection bounds are reversed.');
  const shape = selection?.shape ?? 'rectangle';
  const points = (selection?.points ?? []).filter(p => Number.isFinite(p?.time) && Number.isFinite(p?.freq) && p.freq > 0)
    .map(p => ({ time: clamp(p.time, 0, duration), freq: clamp(p.freq, 1, sampleRate / 2), octave: Math.log2(clamp(p.freq, 1, sampleRate / 2)) }));
  if (shape === 'lasso' && points.length < 3) throw new Error('A lasso selection needs at least three points.');
  if ((shape === 'brush' || shape === 'eraser') && !points.length) throw new Error('Draw a brush selection before applying a process.');
  const brushRadiusTime = value(selection, 'brushRadiusTime', 0.025, 1 / sampleRate, 30);
  const brushRadiusOctaves = value(selection, 'brushRadiusOctaves', 0.15, 0.005, 6);
  const harmonics = Math.round(value(selection, 'harmonics', 8, 1, 64));
  const fundamental = value(selection, 'fundamental', points[0]?.freq ?? Math.max(20, low), 1, sampleRate / 2);
  const bandwidthOctaves = value(selection, 'bandwidthOctaves', 0.035, 0.002, 1);
  if (shape === 'lasso' && points.length) {
    startTime = Math.min(...points.map(p => p.time)); endTime = Math.max(...points.map(p => p.time));
    low = Math.min(...points.map(p => p.freq)); high = Math.max(...points.map(p => p.freq));
  }
  if (shape === 'brush' || shape === 'eraser') {
    startTime = Math.max(0, Math.min(...points.map(p => p.time)) - brushRadiusTime);
    endTime = Math.min(duration, Math.max(...points.map(p => p.time)) + brushRadiusTime);
    low = Math.max(0, Math.min(...points.map(p => p.freq)) / (2 ** brushRadiusOctaves));
    high = Math.min(sampleRate / 2, Math.max(...points.map(p => p.freq)) * (2 ** brushRadiusOctaves));
  }
  if (shape === 'harmonic') {
    low = Math.max(0, fundamental / (2 ** bandwidthOctaves));
    high = Math.min(sampleRate / 2, fundamental * harmonics * (2 ** bandwidthOctaves));
  }
  return {
    start: Math.min(length, Math.ceil(startTime * sampleRate)),
    end: Math.min(length, Math.ceil(endTime * sampleRate)),
    startTime, endTime, low, high,
    selected: Boolean(selection), shape, points, brushRadiusTime,
    brushRadiusOctaves, harmonics, fundamental, bandwidthOctaves,
    feather: value(selection, 'feather', 0, 0, 1000), audioLength: length,
  };
}

/** Effective geometry bounds for UI readouts. length is the PCM sample count. */
export function selectionBounds(selection, sampleRate, length) {
  validateSampleRate(sampleRate);
  if (!Number.isSafeInteger(length) || length < 0) throw new RangeError('Invalid PCM length for selection bounds.');
  const range = selectionRange(selection, length, sampleRate);
  return { start: range.startTime, end: range.endTime, low: range.low, high: range.high, startSample: range.start, endSample: range.end };
}

function timeSupport(range, time) {
  if (range.positives) return range.positives.some(r => timeSupport(r, time));
  return time >= range.startTime && time < range.endTime;
}

function blendSelection(original, processed, range, sampleRate, params, defaultFeather = 8) {
  const feather = Math.min(Math.floor((range.end - range.start) / 2), Math.round(value(params, 'feather', defaultFeather, 0, 1000) * sampleRate / 1000));
  return original.map((input, ch) => {
    const output = Float32Array.from(input, x => Number.isFinite(x) ? x : 0);
    const wet = processed[ch];
    for (let i = range.start; i < range.end; i++) {
      if (range.regions && !timeSupport(range, i / sampleRate)) continue;
      let mix = 1;
      if (feather && range.start > 0) mix = Math.min(mix, (i - range.start) / feather);
      if (feather && range.end < input.length) mix = Math.min(mix, (range.end - 1 - i) / feather);
      mix = 0.5 - 0.5 * Math.cos(Math.PI * clamp(mix, 0, 1));
      const dry = Number.isFinite(input[i]) ? input[i] : 0;
      const value = Number.isFinite(wet?.[i]) ? wet[i] : dry;
      output[i] = dry + (value - dry) * mix;
    }
    return output;
  });
}

function frequencyWeight(k, n, sampleRate, range, params = {}) {
  const freq = k * sampleRate / n;
  if (freq < range.low || freq > range.high) return 0;
  const width = Math.min((range.high - range.low) / 4, value(params, 'frequencyFeather', sampleRate / n * 1.5, 0, sampleRate / 4));
  if (width <= 0) return 1;
  let amount = 1;
  if (range.low > 0) amount = Math.min(amount, (freq - range.low) / width);
  if (range.high < sampleRate / 2) amount = Math.min(amount, (range.high - freq) / width);
  return 0.5 - 0.5 * Math.cos(Math.PI * clamp(amount, 0, 1));
}

function pointSegmentDistance(x, y, a, b, xScale, yScale) {
  const ax = a.time / xScale, ay = a.octave / yScale;
  const bx = b.time / xScale, by = b.octave / yScale;
  const px = x / xScale, py = y / yScale;
  const dx = bx - ax, dy = by - ay;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / Math.max(EPS, dx * dx + dy * dy), 0, 1);
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

function shapedWeight(time, frequency, range, params) {
  if (frequency <= 0 || time < range.startTime || time > range.endTime) return 0;
  const y = Math.log2(frequency);
  const points = range.points;
  if (range.shape === 'lasso') {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const a = points[i], b = points[j];
      if (((a.octave > y) !== (b.octave > y)) && time < (b.time - a.time) * (y - a.octave) / (b.octave - a.octave) + a.time) inside = !inside;
    }
    if (!inside) return 0;
    const timeFeather = range.feather / 1000;
    const octaveFeather = value(params, 'featherOctaves', 0.025, 0, 2);
    if (timeFeather === 0 && octaveFeather === 0) return 1;
    let distance = 1;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const a = points[i], b = points[j];
      if (time < Math.min(a.time, b.time) - timeFeather || time > Math.max(a.time, b.time) + timeFeather) continue;
      distance = Math.min(distance, pointSegmentDistance(time, y, a, b, Math.max(1e-8, timeFeather), Math.max(1e-8, octaveFeather)));
    }
    return 0.5 - 0.5 * Math.cos(Math.PI * clamp(distance, 0, 1));
  }
  if (range.shape === 'brush' || range.shape === 'eraser') {
    let distance = Infinity;
    for (let i = 0; i < Math.max(1, points.length - 1); i++) {
      const a = points[i], b = points[Math.min(i + 1, points.length - 1)];
      if (time < Math.min(a.time, b.time) - range.brushRadiusTime || time > Math.max(a.time, b.time) + range.brushRadiusTime) continue;
      distance = Math.min(distance, pointSegmentDistance(time, y, a, b, range.brushRadiusTime, range.brushRadiusOctaves));
    }
    if (distance >= 1) return 0;
    const feather = clamp(range.feather / (1000 * range.brushRadiusTime), 0, 1);
    const hardness = 1 - Math.max(feather, 1 - value(params, 'brushHardness', 100, 0, 100) / 100);
    if (distance <= hardness) return 1;
    return 0.5 + 0.5 * Math.cos(Math.PI * (distance - hardness) / Math.max(EPS, 1 - hardness));
  }
  if (range.shape === 'harmonic') {
    let amount = 0;
    for (let h = 1; h <= range.harmonics && range.fundamental * h <= frequency * 2; h++) {
      const distance = Math.abs(y - Math.log2(range.fundamental * h)) / range.bandwidthOctaves;
      if (distance < 1) amount = Math.max(amount, 0.5 + 0.5 * Math.cos(Math.PI * distance));
    }
    return amount;
  }
  return 1;
}

function spectralMask(range, params, n, sampleRate, restrictTime = false) {
  const bins = n / 2 + 1;
  if (range.regions) {
    const children = range.regions.map(({ operation, range: childRange }) => ({ operation, maskAt: spectralMask(childRange, params, n, sampleRate, true) }));
    return center => {
      const time = center / sampleRate;
      if (!timeSupport(range, time)) return null;
      const combined = new Float64Array(bins);
      for (const child of children) {
        const mask = child.maskAt(center);
        if (child.operation === 'replace') combined.fill(0);
        if (!mask) continue;
        for (let k = 0; k < bins; k++) {
          if (child.operation === 'subtract') combined[k] *= 1 - mask[k];
          else combined[k] = Math.max(combined[k], mask[k]);
        }
      }
      return combined;
    };
  }
  const shaped = ['lasso', 'brush', 'eraser', 'harmonic'].includes(range.shape);
  const frequencyParams = shaped ? { ...params, frequencyFeather: 0 } : params;
  const base = Float64Array.from({ length: bins }, (_, k) => frequencyWeight(k, n, sampleRate, range, frequencyParams));
  if (!shaped && !restrictTime && range.feather <= 0) return () => base;
  const cache = new Map();
  return center => {
    const time = center / sampleRate;
    if (time < range.startTime || time > range.endTime) return null;
    if (cache.has(center)) return cache.get(center);
    let timeWeight = 1;
    if (restrictTime || range.feather > 0) {
      const feather = Math.max(range.feather, restrictTime ? value(params, 'feather', 8, 0, 1000) : 0) / 1000;
      if (feather > 0) {
        let edge = 1;
        if (range.start > 0) edge = Math.min(edge, (time - range.startTime) / feather);
        if (range.end < range.audioLength) edge = Math.min(edge, (range.endTime - time) / feather);
        timeWeight = 0.5 - 0.5 * Math.cos(Math.PI * clamp(edge, 0, 1));
      }
    }
    const mask = Float64Array.from(base, (amount, k) => amount > 0 ? amount * timeWeight * (shaped ? shapedWeight(time, k * sampleRate / n, range, params) : 1) : 0);
    // Keep geometry caches bounded even for long, elaborate selections.
    if (cache.size >= 256) cache.delete(cache.keys().next().value);
    cache.set(center, mask);
    return mask;
  };
}

function stftProcess(channels, sampleRate, options, createTransform) {
  const length = channels[0]?.length ?? 0;
  const n = fftSizeOf(options);
  const hop = Math.round(value(options, 'hopSize', n / 4, 1, n / 2));
  const window = hann(n);
  const frames = Math.ceil((length + n / 2) / hop);
  const weights = new Float64Array(length);
  for (let f = 0; f < frames; f++) {
    const start = f * hop - n / 2;
    for (let j = Math.max(0, -start); j < Math.min(n, length - start); j++) weights[start + j] += window[j] * window[j];
  }
  return channels.map((channel, ch) => {
    const real = new Float64Array(n), imag = new Float64Array(n);
    const accumulated = new Float64Array(length);
    const transform = createTransform({ n, hop, window, frames, channel, channelIndex: ch });
    for (let f = 0; f < frames; f++) {
      const center = f * hop;
      readFrame(channel, center, window, real, imag);
      transform(real, imag, center, f);
      mirror(real, imag);
      fft(real, imag, true);
      const start = center - n / 2;
      for (let j = Math.max(0, -start); j < Math.min(n, length - start); j++) accumulated[start + j] += real[j] * window[j];
    }
    const result = new Float32Array(length);
    for (let i = 0; i < length; i++) result[i] = weights[i] > EPS ? accumulated[i] / weights[i] : channel[i];
    return result;
  });
}

function percentile(values, count, quantile) {
  // Scratch is reused by callers; sorting at small fixed sizes avoids heap churn.
  for (let i = 1; i < count; i++) {
    const x = values[i]; let j = i - 1;
    while (j >= 0 && values[j] > x) { values[j + 1] = values[j]; j--; }
    values[j + 1] = x;
  }
  return values[Math.round((count - 1) * quantile)] ?? 0;
}

/** Learn a true mean-power noise profile from a user-selected noise region. */
export function learnNoiseProfile(channels, sampleRate, selection = null, options = {}) {
  const length = validateAudio(channels, sampleRate);
  const range = selectionRange(selection, length, sampleRate);
  const n = fftSizeOf(options), bins = n / 2 + 1;
  const power = new Float32Array(bins);
  if (!length || !channels.length || range.end <= range.start) return { fftSize: n, bins, sampleRate, power, unit: 'linear-power' };
  const window = hann(n);
  const real = new Float64Array(n), imag = new Float64Array(n);
  const count = Math.min(64, Math.max(1, Math.ceil((range.end - range.start) / (n / 2))));
  const scale = 4 / n;
  const centers = [];
  for (let f = 0; f < count; f++) centers.push(Math.round(range.start + (f + 0.5) * (range.end - range.start) / count));
  for (const channel of channels) {
    for (const center of centers) {
      // Mask the frame to the learning selection: adjacent speech must not be learned.
      imag.fill(0);
      let windowEnergy = 0;
      for (let j = 0; j < n; j++) {
        const pos = center - n / 2 + j;
        const inside = pos >= range.start && pos < range.end;
        const sample = inside && Number.isFinite(channel[pos]) ? channel[pos] : 0;
        real[j] = sample * window[j];
        if (inside) windowEnergy += window[j] * window[j];
      }
      fft(real, imag);
      const correction = windowEnergy > EPS ? (3 * n / 8) / windowEnergy : 0;
      for (let k = 0; k < bins; k++) {
        const edge = (k === 0 || k === n / 2) ? 0.25 : 1;
        power[k] += (real[k] * real[k] + imag[k] * imag[k]) * scale * scale * edge * correction / (count * channels.length);
      }
    }
  }
  return { fftSize: n, bins, sampleRate, power, unit: 'linear-power' };
}

function estimateNoiseProfile(channels, sampleRate, n) {
  const length = channels[0]?.length ?? 0;
  const bins = n / 2 + 1;
  const count = Math.min(48, Math.max(1, Math.ceil(length / n)));
  const samples = new Float64Array(count * bins);
  const scratch = new Float64Array(count);
  const real = new Float64Array(n), imag = new Float64Array(n);
  const window = hann(n), scale = 4 / n;
  for (let f = 0; f < count; f++) {
    const center = Math.round((f + 0.5) * length / count);
    for (const channel of channels) {
      readFrame(channel, center, window, real, imag);
      for (let k = 0; k < bins; k++) {
        const edge = (k === 0 || k === n / 2) ? 0.25 : 1;
        samples[f * bins + k] += (real[k] * real[k] + imag[k] * imag[k]) * scale * scale * edge / channels.length;
      }
    }
  }
  const profile = new Float32Array(bins);
  for (let k = 0; k < bins; k++) {
    for (let f = 0; f < count; f++) scratch[f] = samples[f * bins + k];
    profile[k] = percentile(scratch, count, 0.2) / 0.45;
  }
  return profile;
}

function denoise(channels, sampleRate, params, range) {
  const n = fftSizeOf(params);
  const provided = params.noiseProfile;
  let profile = provided?.power ?? provided;
  if (provided?.fftSize && provided.fftSize !== n) throw new Error('The learned noise profile uses a different FFT size. Learn it again.');
  if (provided?.sampleRate && provided.sampleRate !== sampleRate) throw new Error('The learned noise profile uses a different sample rate. Learn it again.');
  if (!profile || profile.length !== n / 2 + 1) profile = estimateNoiseProfile(channels, sampleRate, n);
  const reduction = value(params, 'reduction', 12, 0, 60);
  const floor = dbToGain(-reduction);
  const thresholdPower = square(dbToGain(value(params, 'threshold', -50, -120, 0)));
  const preserve = value(params, 'preserve', 60, 0, 100) / 100;
  const smooth = value(params, 'smoothing', 40, 0, 100) / 100 * 0.85;
  const adaptive = params.mode !== 'learned';
  return stftProcess(channels, sampleRate, params, ({ n }) => {
    const bins = n / 2 + 1, scale = 4 / n;
    const noise = Float64Array.from(profile, x => Math.max(EPS, Number.isFinite(x) ? x : 0));
    const previousGain = new Float64Array(bins).fill(1);
    const powers = new Float64Array(bins);
    const gains = new Float64Array(bins);
    const maskAt = spectralMask(range, params, n, sampleRate);
    let previousEnergy = 0;
    return (real, imag, center) => {
      const mask = maskAt(center);
      let energy = 0;
      for (let k = 0; k < bins; k++) {
        powers[k] = (real[k] * real[k] + imag[k] * imag[k]) * scale * scale * ((k === 0 || k === n / 2) ? 0.25 : 1);
        energy += powers[k];
      }
      const flux = previousEnergy > EPS ? clamp((energy - previousEnergy) / (energy + EPS), 0, 1) : 0;
      previousEnergy = energy;
      for (let k = 0; k < bins; k++) {
        const neighbor = (powers[Math.max(0, k - 2)] + powers[Math.min(bins - 1, k + 2)]) / 2;
        const tonal = powers[k] > neighbor * 6 && powers[k] > thresholdPower * 2;
        if (adaptive && !tonal) {
          if (powers[k] < noise[k] * 2.5) noise[k] = noise[k] * 0.97 + powers[k] * 0.03;
          else noise[k] *= 1.0002;
        }
        const expectedNoise = Math.max(noise[k], thresholdPower);
        let gain = Math.max(floor, Math.sqrt(Math.max(0, 1 - expectedNoise / (powers[k] + EPS))));
        if (tonal) gain = Math.max(gain, 1 - (1 - gain) * (1 - preserve));
        gain += (1 - gain) * flux * preserve * 0.5;
        gains[k] = gain;
      }
      for (let k = 0; k < bins; k++) {
        const spectralSmooth = (gains[Math.max(0, k - 1)] + gains[k] * 2 + gains[Math.min(bins - 1, k + 1)]) / 4;
        const target = gains[k] * (1 - smooth * 0.5) + spectralSmooth * smooth * 0.5;
        const gain = previousGain[k] * smooth + target * (1 - smooth);
        previousGain[k] = gain;
        const applied = 1 + (gain - 1) * (mask?.[k] ?? 0);
        real[k] *= applied; imag[k] *= applied;
      }
    };
  });
}

function spectralRepair(channels, sampleRate, params, range, purpose = 'repair') {
  const strength = value(params, 'strength', purpose === 'ambience' ? 75 : 65, 0, 100) / 100;
  const mode = purpose === 'harmonic' ? 'interpolate' : (params.mode ?? 'attenuate');
  const attenuation = dbToGain(-36 * strength);
  const context = value(params, 'context', 120, 1, 2000) * sampleRate / 1000;
  const direction = params.direction ?? 'combined';
  return stftProcess(channels, sampleRate, params, ({ n, window, channel, channelIndex }) => {
    const bins = n / 2 + 1;
    const leftR = new Float64Array(n), leftI = new Float64Array(n);
    const rightR = new Float64Array(n), rightI = new Float64Array(n);
    const leftCenter = Math.max(0, Math.round(range.start - context / 2 - n / 2));
    const rightCenter = Math.min(channel.length - 1, Math.round(range.end + context / 2 + n / 2));
    readFrame(channel, leftCenter, window, leftR, leftI);
    readFrame(channel, rightCenter, window, rightR, rightI);
    let leftMagnitudes = Float64Array.from({ length: bins }, (_, k) => Math.hypot(leftR[k], leftI[k]));
    let rightMagnitudes = Float64Array.from({ length: bins }, (_, k) => Math.hypot(rightR[k], rightI[k]));
    if (purpose === 'harmonic') {
      const smoothing = value(params, 'smoothing', 40, 0, 100) / 100;
      const radius = Math.max(1, Math.ceil(smoothing * 6));
      const smoothProfile = values => Float64Array.from(values, (current, k) => {
        let sum = 0, norm = 0;
        for (let j = -radius; j <= radius; j++) {
          const weight = radius + 1 - Math.abs(j);
          sum += values[clamp(k + j, 0, bins - 1)] * weight; norm += weight;
        }
        return current * (1 - smoothing) + sum / norm * smoothing;
      });
      leftMagnitudes = smoothProfile(leftMagnitudes);
      rightMagnitudes = smoothProfile(rightMagnitudes);
    }
    const lowBin = clamp(Math.floor(range.low * n / sampleRate) - 2, 0, bins - 1);
    const highBin = clamp(Math.ceil(range.high * n / sampleRate) + 2, 0, bins - 1);
    const maskAt = spectralMask(range, params, n, sampleRate);
    return (real, imag, center, frame) => {
      const mask = maskAt(center);
      if (!mask) return;
      const alpha = clamp((center - leftCenter) / Math.max(1, rightCenter - leftCenter), 0, 1);
      const lowMag = Math.hypot(real[lowBin], imag[lowBin]);
      const highMag = Math.hypot(real[highBin], imag[highBin]);
      for (let k = 0; k < bins; k++) {
        const weight = mask[k];
        if (weight <= 0) continue;
        if (mode === 'attenuate' && purpose === 'repair') {
          const gain = 1 + (attenuation - 1) * weight;
          real[k] *= gain; imag[k] *= gain;
          continue;
        }
        const leftMag = leftMagnitudes[k];
        const rightMag = rightMagnitudes[k];
        let magnitude = leftMag * (1 - alpha) + rightMag * alpha;
        if (direction !== 'time' && range.high - range.low < sampleRate * 0.45 && highBin > lowBin) {
          const beta = clamp((k - lowBin) / (highBin - lowBin), 0, 1);
          const vertical = lowMag * (1 - beta) + highMag * beta;
          magnitude = direction === 'frequency' ? vertical : (magnitude + vertical) / 2;
        }
        let phase = Math.atan2(imag[k], real[k]);
        if (mode === 'interpolate') {
          const phaseL = Math.atan2(leftI[k], leftR[k]);
          const phaseR = Math.atan2(rightI[k], rightR[k]);
          const omega = PI2 * k / n;
          const expected = omega * (rightCenter - leftCenter);
          const error = Math.atan2(Math.sin(phaseR - phaseL - expected), Math.cos(phaseR - phaseL - expected));
          phase = phaseL + omega * (center - leftCenter) + error * alpha;
        }
        if (purpose === 'ambience') {
          magnitude = Math.min(leftMag, rightMag);
          const hash = Math.sin((frame + 1) * 127.1 + (k + 1) * 311.7 + channelIndex * 74.7) * 43758.5453;
          phase = (hash - Math.floor(hash)) * PI2;
        }
        const mix = strength * weight;
        real[k] += (magnitude * Math.cos(phase) - real[k]) * mix;
        imag[k] += (magnitude * Math.sin(phase) - imag[k]) * mix;
      }
    };
  });
}

function biquad(channel, sampleRate, type, frequency, q = Math.SQRT1_2, gainDb = 0) {
  const w = PI2 * clamp(frequency, 5, sampleRate * 0.48) / sampleRate;
  const cosine = Math.cos(w), sine = Math.sin(w);
  const alpha = sine / (2 * Math.max(0.1, q));
  const A = Math.pow(10, gainDb / 40);
  let b0, b1, b2, a0, a1, a2;
  if (type === 'highpass') {
    b0 = (1 + cosine) / 2; b1 = -(1 + cosine); b2 = b0;
    a0 = 1 + alpha; a1 = -2 * cosine; a2 = 1 - alpha;
  } else if (type === 'lowpass') {
    b0 = (1 - cosine) / 2; b1 = 1 - cosine; b2 = b0;
    a0 = 1 + alpha; a1 = -2 * cosine; a2 = 1 - alpha;
  } else if (type === 'notch') {
    b0 = 1; b1 = -2 * cosine; b2 = 1;
    a0 = 1 + alpha; a1 = b1; a2 = 1 - alpha;
  } else if (type === 'peak') {
    b0 = 1 + alpha * A; b1 = -2 * cosine; b2 = 1 - alpha * A;
    a0 = 1 + alpha / A; a1 = b1; a2 = 1 - alpha / A;
  } else if (type === 'lowshelf') {
    const beta = 2 * Math.sqrt(A) * sine / Math.SQRT2;
    b0 = A * ((A + 1) - (A - 1) * cosine + beta);
    b1 = 2 * A * ((A - 1) - (A + 1) * cosine);
    b2 = A * ((A + 1) - (A - 1) * cosine - beta);
    a0 = (A + 1) + (A - 1) * cosine + beta;
    a1 = -2 * ((A - 1) + (A + 1) * cosine);
    a2 = (A + 1) + (A - 1) * cosine - beta;
  } else if (type === 'highshelf') {
    const beta = 2 * Math.sqrt(A) * sine / Math.SQRT2;
    b0 = A * ((A + 1) + (A - 1) * cosine + beta);
    b1 = -2 * A * ((A - 1) + (A + 1) * cosine);
    b2 = A * ((A + 1) + (A - 1) * cosine - beta);
    a0 = (A + 1) - (A - 1) * cosine + beta;
    a1 = 2 * ((A - 1) - (A + 1) * cosine);
    a2 = (A + 1) - (A - 1) * cosine - beta;
  } else throw new Error(`Unknown filter type: ${type}`);
  b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
  const result = new Float32Array(channel.length);
  let z1 = 0, z2 = 0;
  for (let i = 0; i < channel.length; i++) {
    const x = Number.isFinite(channel[i]) ? channel[i] : 0;
    const y = b0 * x + z1;
    z1 = b1 * x - a1 * y + z2;
    z2 = b2 * x - a2 * y;
    result[i] = Number.isFinite(y) ? y : x;
  }
  return result;
}

function humRemoval(channels, sampleRate, params) {
  let fundamental = value(params, 'frequency', 50, 20, 2000);
  if (params.tracking && channels[0]?.length) {
    // Narrow, bounded Goertzel search around the requested mains frequency.
    const channel = channels[0];
    const count = Math.min(channel.length, sampleRate * 2);
    let best = -Infinity;
    const requestedFrequency = fundamental;
    for (let f = requestedFrequency - 1; f <= requestedFrequency + 1.001; f += 0.1) {
      let real = 0, imag = 0;
      for (let i = 0; i < count; i++) {
        const phase = PI2 * f * i / sampleRate;
        real += channel[i] * Math.cos(phase); imag -= channel[i] * Math.sin(phase);
      }
      const power = real * real + imag * imag;
      if (power > best) { best = power; fundamental = f; }
    }
  }
  const harmonics = Math.round(value(params, 'harmonics', 6, 1, 32));
  const q = value(params, 'q', 35, 1, 200);
  const dry = dbToGain(-value(params, 'reduction', 24, 0, 80));
  return channels.map(channel => {
    let result = Float32Array.from(channel);
    for (let h = 1; h <= harmonics && fundamental * h < sampleRate * 0.48; h++) result = biquad(result, sampleRate, 'notch', fundamental * h, q);
    for (let i = 0; i < result.length; i++) result[i] = result[i] * (1 - dry) + channel[i] * dry;
    return result;
  });
}

function clickRemoval(channel, sampleRate, params, mouth = false) {
  const result = Float32Array.from(channel);
  const sensitivity = value(params, 'sensitivity', mouth ? 70 : 65, 0, 100) / 100;
  const maxWidth = Math.max(1, Math.round(value(params, 'width', mouth ? 5 : 3, 0.02, 30) * sampleRate / 1000));
  const mix = value(params, 'strength', 100, 0, 100) / 100;
  const thresholdFactor = 10 - 7 * sensitivity;
  const events = [];
  const n = channel.length;
  const curvature = i => Math.abs(channel[i] - (channel[i - 1] + channel[i + 1]) / 2);
  for (let i = 4; i < n - 4; i++) {
    const noise = (curvature(i - 3) + curvature(i + 3)) / 2;
    const spike = curvature(i);
    if (spike > Math.max(0.00015, noise * thresholdFactor)) events.push(i);
  }
  for (let e = 0; e < events.length;) {
    let start = events[e], end = start;
    let next = e + 1;
    while (next < events.length && events[next] - end <= 2 && events[next] - start <= maxWidth) end = events[next++];
    if (end - start + 1 <= maxWidth) {
      const left = Math.max(0, start - 1), right = Math.min(n - 1, end + 1);
      for (let i = start; i <= end; i++) {
        const t = (i - left) / Math.max(1, right - left);
        const repaired = channel[left] * (1 - t) + channel[right] * t;
        result[i] += (repaired - result[i]) * mix;
      }
    }
    e = next;
  }
  return result;
}

function declip(channel, sampleRate, params) {
  const result = Float32Array.from(channel);
  const threshold = dbToGain(value(params, 'threshold', -1, -30, 12));
  const strength = value(params, 'strength', 100, 0, 100) / 100;
  const maxRun = Math.round(sampleRate * 0.04);
  for (let i = 1; i < channel.length - 1; i++) {
    if (Math.abs(channel[i]) < threshold * 0.999) continue;
    const start = i;
    const sign = Math.sign(channel[i]);
    while (i + 1 < channel.length && Math.abs(channel[i + 1]) >= threshold * 0.999 && Math.sign(channel[i + 1]) === sign) i++;
    const end = i;
    const left = start - 1, right = end + 1;
    if (left < 2 || right + 2 >= channel.length || end - start + 1 > maxRun) continue;
    const span = right - left;
    const slopeL = (channel[left] - channel[left - 2]) / 2;
    const slopeR = (channel[right + 2] - channel[right]) / 2;
    for (let j = start; j <= end; j++) {
      const t = (j - left) / span, t2 = t * t, t3 = t2 * t;
      const prediction = (2 * t3 - 3 * t2 + 1) * channel[left] + (t3 - 2 * t2 + t) * span * slopeL + (-2 * t3 + 3 * t2) * channel[right] + (t3 - t2) * span * slopeR;
      const reconstructed = sign * Math.max(Math.abs(channel[j]), Math.min(threshold * 4, sign * prediction));
      result[j] += (reconstructed - result[j]) * strength;
    }
  }
  return result;
}

function envelope(channel, sampleRate, timeMs = 10) {
  const result = new Float32Array(channel.length);
  const a = Math.exp(-1 / Math.max(1, sampleRate * timeMs / 1000));
  let power = 0;
  for (let i = 0; i < channel.length; i++) { power = a * power + (1 - a) * channel[i] * channel[i]; result[i] = Math.sqrt(power); }
  return result;
}

function dynamicBand(channel, sampleRate, params, kind) {
  const cutoff = value(params, kind === 'deess' ? 'frequency' : 'cutoff', kind === 'deess' ? 6000 : 150, 20, sampleRate * 0.45);
  const low = biquad(channel, sampleRate, 'lowpass', cutoff);
  const band = kind === 'deess' ? Float32Array.from(channel, (x, i) => x - low[i]) : low;
  const bandEnv = envelope(band, sampleRate, kind === 'deess' ? 6 : 12);
  const fullEnv = kind === 'plosive' ? envelope(channel, sampleRate, 12) : null;
  const floor = dbToGain(-value(params, 'reduction', kind === 'deess' ? 6 : 12, 0, 36));
  const threshold = dbToGain(value(params, 'threshold', -30, -90, 0));
  const sensitivity = value(params, 'sensitivity', 65, 0, 100) / 100;
  const attack = Math.exp(-1 / (sampleRate * 0.002));
  const release = Math.exp(-1 / (sampleRate * 0.05));
  const result = new Float32Array(channel.length);
  let gain = 1;
  for (let i = 0; i < channel.length; i++) {
    let desired;
    if (kind === 'deess') desired = Math.max(floor, Math.min(1, Math.pow(threshold / Math.max(EPS, bandEnv[i]), 0.75)));
    else {
      const ratio = bandEnv[i] / Math.max(EPS, fullEnv[i]);
      const amount = clamp((ratio - (0.9 - sensitivity * 0.5)) / 0.35, 0, 1) * clamp(fullEnv[i] / 0.015, 0, 1);
      desired = 1 - amount * (1 - floor);
    }
    const smooth = desired < gain ? attack : release;
    gain = smooth * gain + (1 - smooth) * desired;
    result[i] = channel[i] + band[i] * (gain - 1);
  }
  return result;
}

function suppressRustle(channel, sampleRate, params) {
  const highpassed = biquad(channel, sampleRate, 'highpass', 250);
  const band = biquad(highpassed, sampleRate, 'lowpass', Math.min(5000, sampleRate * 0.4));
  const fast = envelope(band, sampleRate, 4), slow = envelope(band, sampleRate, 100);
  const floor = dbToGain(-value(params, 'reduction', 8, 0, 30));
  const trigger = 4 - value(params, 'sensitivity', 60, 0, 100) / 100 * 2.5;
  const release = Math.exp(-1 / (sampleRate * 0.025));
  const result = new Float32Array(channel.length);
  let gain = 1;
  for (let i = 0; i < channel.length; i++) {
    const excess = clamp((fast[i] / Math.max(0.0003, slow[i]) - trigger) / 2, 0, 1);
    const target = 1 - (1 - floor) * excess;
    gain = target < gain ? target : gain * release + target * (1 - release);
    result[i] = channel[i] + band[i] * (gain - 1);
  }
  return result;
}

function spectralDereverb(channels, sampleRate, params, range) {
  const reduction = value(params, 'reduction', 40, 0, 100) / 100;
  const tail = value(params, 'tail', 250, 20, 3000) / 1000;
  const preserve = value(params, 'preserve', 70, 0, 100) / 100;
  return stftProcess(channels, sampleRate, params, ({ n, hop }) => {
    const bins = n / 2 + 1;
    const history = new Float64Array(bins);
    const decay = Math.exp(-hop / (sampleRate * tail));
    const maskAt = spectralMask(range, params, n, sampleRate);
    let previousEnergy = 0;
    return (real, imag, center) => {
      const mask = maskAt(center);
      let energy = 0;
      for (let k = 0; k < bins; k++) energy += real[k] * real[k] + imag[k] * imag[k];
      const onset = previousEnergy > EPS ? clamp((energy - previousEnergy) / (energy + EPS), 0, 1) : 1;
      previousEnergy = energy;
      for (let k = 0; k < bins; k++) {
        const power = real[k] * real[k] + imag[k] * imag[k];
        const reverberant = history[k] * decay;
        const tailFraction = clamp((reverberant - power) / Math.max(EPS, reverberant), 0, 1);
        let gain = 1 - reduction * tailFraction;
        gain += (1 - gain) * onset * preserve;
        history[k] = Math.max(power, reverberant);
        gain = 1 + (gain - 1) * (mask?.[k] ?? 0);
        real[k] *= gain; imag[k] *= gain;
      }
    };
  });
}

function maskProcessedAudio(original, processed, sampleRate, params, range) {
  return stftProcess(original, sampleRate, params, ({ n, window, channelIndex }) => {
    const wetReal = new Float64Array(n), wetImag = new Float64Array(n);
    const maskAt = spectralMask(range, params, n, sampleRate);
    return (real, imag, center) => {
      const mask = maskAt(center);
      if (!mask) return;
      readFrame(processed[channelIndex], center, window, wetReal, wetImag);
      for (let k = 0; k <= n / 2; k++) {
        real[k] += (wetReal[k] - real[k]) * mask[k];
        imag[k] += (wetImag[k] - imag[k]) * mask[k];
      }
    };
  });
}

function quietControl(channel, sampleRate, params, mode) {
  const threshold = dbToGain(value(params, 'threshold', mode === 'breath' ? -35 : -55, -120, 0));
  const floor = mode === 'breath' ? dbToGain(-value(params, 'reduction', 8, 0, 60)) : 0;
  const env = envelope(channel, sampleRate, 8);
  const transition = value(params, 'transition', 30, 1, 500);
  const attack = Math.exp(-1 / Math.max(1, value(params, 'attack', mode === 'breath' ? transition : 5, 0.1, 1000) * sampleRate / 1000));
  const release = Math.exp(-1 / Math.max(1, value(params, 'release', mode === 'breath' ? transition : 60, 0.1, 3000) * sampleRate / 1000));
  const holdSamples = Math.round(value(params, 'hold', mode === 'breath' ? 0 : 60, 0, 3000) * sampleRate / 1000);
  const result = new Float32Array(channel.length);
  let hold = 0, gain = 1;
  for (let i = 0; i < channel.length; i++) {
    if (env[i] >= threshold) hold = holdSamples;
    else hold = Math.max(0, hold - 1);
    const opening = hold > 0 ? 1 : clamp((env[i] / Math.max(EPS, threshold) - 0.5) * 2, 0, 1);
    const target = floor + (1 - floor) * opening;
    const a = target > gain ? attack : release;
    gain = a * gain + (1 - a) * target;
    result[i] = channel[i] * gain;
  }
  return result;
}

function eq(channel, sampleRate, params) {
  let result = Float32Array.from(channel);
  const q = value(params, 'q', 0.707, 0.15, 20);
  const bands = [
    ['lowshelf', value(params, 'lowFreq', 100, 20, sampleRate / 2), value(params, 'lowGain', 0, -24, 24)],
    ['peak', value(params, 'lowMidFreq', value(params, 'midFreq', 1000), 20, sampleRate / 2), value(params, 'lowMidGain', value(params, 'midGain', 0), -24, 24)],
    ['peak', value(params, 'highMidFreq', 3000, 20, sampleRate / 2), value(params, 'highMidGain', 0, -24, 24)],
    ['highshelf', value(params, 'highFreq', 8000, 20, sampleRate / 2), value(params, 'highGain', 0, -24, 24)],
  ];
  for (const [type, frequency, gain] of bands) if (Math.abs(gain) > 1e-8) result = biquad(result, sampleRate, type, frequency, q, gain);
  return result;
}

function reduceBleed(channels, sampleRate, params) {
  const reference = params.reference;
  if (!Array.isArray(reference) || !reference.length || !reference[0]?.length)
    throw new Error('Bleed reduction requires a time-aligned reference audio source.');
  const taps = Math.round(value(params, 'taps', 64, 8, 256));
  const adaptation = value(params, 'adaptation', 0.05, 0.001, 0.5);
  const amount = (1 - dbToGain(-value(params, 'reduction', 12, 0, 60))) * value(params, 'strength', 100, 0, 100) / 100;
  const offset = Math.round(value(params, 'offset', 0, -10000, 10000) * sampleRate / 1000);
  return channels.map((channel, ch) => {
    const ref = reference[Math.min(ch, reference.length - 1)];
    const result = new Float32Array(channel.length);
    const weights = new Float64Array(taps), delay = new Float64Array(taps);
    let cursor = 0;
    for (let i = 0; i < channel.length; i++) {
      const pos = i - offset;
      delay[cursor] = pos >= 0 && pos < ref.length && Number.isFinite(ref[pos]) ? ref[pos] : 0;
      let predicted = 0, power = 1e-7;
      for (let t = 0; t < taps; t++) {
        const x = delay[(cursor - t + taps) % taps];
        predicted += weights[t] * x; power += x * x;
      }
      const error = channel[i] - predicted;
      const mu = adaptation * error / power;
      for (let t = 0; t < taps; t++) weights[t] = clamp(weights[t] + mu * delay[(cursor - t + taps) % taps], -4, 4);
      result[i] = channel[i] - predicted * amount;
      cursor = (cursor + 1) % taps;
    }
    return result;
  });
}

const aliases = {
  spectralrepair: 'repair', ambiencerepair: 'ambience', harmonicreconstruction: 'harmonic',
  spectraldenoise: 'denoise', noisereduction: 'denoise', humremoval: 'hum', dehum: 'hum',
  clickremoval: 'click', declick: 'click', cracklereduction: 'crackle', decrackle: 'crackle',
  clippingrestoration: 'declip', windreduction: 'wind', dewind: 'wind', rustlereduction: 'rustle',
  bleedreduction: 'bleed', debleed: 'bleed', voicecleanup: 'voice', dialogueisolation: 'dialogue',
  isolatedialogue: 'dialogue', reverb: 'dereverb', reverbreduction: 'dereverb',
  mouthclickremoval: 'mouthclick', mouthdeclick: 'mouthclick', plosivereduction: 'plosive',
  deplosive: 'plosive', breathcontrol: 'breath', deesser: 'deess', parametriceq: 'eq',
  normalise: 'normalize', silencemanagement: 'silence', channeltools: 'channels', dcoffset: 'dc',
};

/** Return new, same-length PCM channels. Unsupported semantic AI is never simulated. */
export function processAudio(channels, sampleRate, moduleId, params = {}, selection = null) {
  const length = validateAudio(channels, sampleRate);
  const source = copyAudio(channels);
  if (!length || !source.length) return source;
  const range = selectionRange(selection, length, sampleRate);
  if (range.end <= range.start) return source;
  const key = String(moduleId ?? '').toLowerCase().replace(/[^a-z]/g, '');
  const id = aliases[key] ?? key;
  let processed;
  if (id === 'repair' || id === 'ambience' || id === 'harmonic') {
    if (id === 'ambience' && (!selection || range.end - range.start === length)) throw new Error('Select a time region with surrounding audio to repair ambience.');
    processed = spectralRepair(source, sampleRate, params, range, id);
  } else if (id === 'denoise') processed = denoise(source, sampleRate, params, range);
  else if (id === 'hum') processed = humRemoval(source, sampleRate, params);
  else if (id === 'click' || id === 'mouthclick') processed = source.map(c => clickRemoval(c, sampleRate, params, id === 'mouthclick'));
  else if (id === 'crackle') processed = source.map(c => clickRemoval(c, sampleRate, { ...params, width: 0.7, sensitivity: value(params, 'sensitivity', 85), strength: value(params, 'strength', 40) }));
  else if (id === 'declip') processed = source.map(c => declip(c, sampleRate, params));
  else if (id === 'wind') processed = source.map(c => {
    const filtered = biquad(c, sampleRate, 'highpass', value(params, 'cutoff', 100, 20, 1000));
    const amount = value(params, 'reduction', 80, 0, 100) / 100;
    return Float32Array.from(c, (x, i) => x + (filtered[i] - x) * amount);
  });
  else if (id === 'rustle') processed = source.map(c => suppressRustle(c, sampleRate, params));
  else if (id === 'bleed') processed = reduceBleed(source, sampleRate, params);
  else if (id === 'voice' || id === 'dialogue') {
    const focus = source.map(c => {
      const filtered = biquad(biquad(c, sampleRate, 'highpass', value(params, 'low', 80, 20, 500)), sampleRate, 'lowpass', value(params, 'high', 12000, 1000, sampleRate * 0.48));
      const preserve = value(params, 'preserve', 75, 0, 100) / 100;
      return Float32Array.from(c, (x, i) => filtered[i] * (1 - preserve * 0.5) + x * preserve * 0.5);
    });
    processed = denoise(focus, sampleRate, { ...params, reduction: value(params, 'reduction', 8, 0, 36), preserve: value(params, 'preserve', 75) }, selectionRange(null, length, sampleRate));
  } else if (id === 'dereverb') processed = spectralDereverb(source, sampleRate, params, range);
  else if (id === 'plosive' || id === 'deess') processed = source.map(c => dynamicBand(c, sampleRate, params, id));
  else if (id === 'breath' || id === 'silence') processed = source.map(c => quietControl(c, sampleRate, params, id));
  else if (id === 'eq') processed = source.map(c => eq(c, sampleRate, params));
  else if (id === 'gain') {
    const gain = dbToGain(value(params, 'gain', 0, -96, 36)) * (params.polarity ? -1 : 1);
    processed = source.map(c => Float32Array.from(c, x => x * gain));
  } else if (id === 'normalize' || id === 'loudness') {
    const peaks = source.map(c => { let peak = 0; for (let i = range.start; i < range.end; i++) peak = Math.max(peak, Math.abs(c[i])); return peak; });
    const linkedPeak = Math.max(...peaks);
    let multiplier;
    if (id === 'loudness') {
      let power = 0;
      for (const c of source) for (let i = range.start; i < range.end; i++) power += c[i] * c[i];
      const rms = Math.sqrt(power / Math.max(1, (range.end - range.start) * source.length));
      multiplier = rms > EPS ? Math.min(dbToGain(value(params, 'target', -20, -60, -3)) / rms, dbToGain(value(params, 'ceiling', -1, -24, 0)) / Math.max(EPS, linkedPeak), 1000) : 1;
    }
    processed = source.map((c, ch) => {
      const peak = params.linked === false ? peaks[ch] : linkedPeak;
      const gain = id === 'loudness' ? multiplier : (peak > EPS ? dbToGain(value(params, 'target', -1, -60, 0)) / peak : 1);
      return Float32Array.from(c, x => x * gain);
    });
  } else if (id === 'fade') {
    const fadeIn = Math.round(value(params, 'fadeIn', 20, 0, 120000) * sampleRate / 1000);
    const fadeOut = Math.round(value(params, 'fadeOut', 20, 0, 120000) * sampleRate / 1000);
    processed = source.map(c => Float32Array.from(c, (x, i) => {
      let gain = 1;
      if (fadeIn > 0) gain *= clamp((i - range.start) / fadeIn, 0, 1);
      if (fadeOut > 0) gain *= clamp((range.end - 1 - i) / fadeOut, 0, 1);
      if (params.curve !== 'linear') gain = Math.sin(gain * Math.PI / 2);
      return x * gain;
    }));
  } else if (id === 'channels') {
    const mode = params.mode ?? 'stereo';
    const sign = params.polarity ? -1 : 1;
    let mono;
    if (mode === 'mono') {
      mono = new Float32Array(length);
      for (const channel of source) for (let i = 0; i < length; i++) mono[i] += channel[i] / source.length;
    }
    processed = source.map((c, ch) => {
      let chosen = c;
      if (mode === 'mono') chosen = mono;
      else if (mode === 'left') chosen = source[0];
      else if (mode === 'right') chosen = source[Math.min(1, source.length - 1)];
      else if (mode === 'swap' && ch < 2) chosen = source[Math.min(1 - ch, source.length - 1)];
      return Float32Array.from(chosen, x => x * sign);
    });
  } else if (id === 'dc') processed = source.map(c => {
    let sum = 0; for (let i = range.start; i < range.end; i++) sum += c[i];
    const mean = sum / Math.max(1, range.end - range.start);
    return Float32Array.from(c, x => x - mean);
  });
  else throw new Error(`Audio processing is not implemented for module “${moduleId}”.`);
  const alreadySpectral = ['repair', 'ambience', 'harmonic', 'denoise', 'dereverb'].includes(id);
  const needsSpectralMask = range.low > 0 || range.high < sampleRate / 2 || range.regions || ['lasso', 'brush', 'eraser', 'harmonic'].includes(range.shape);
  if (!alreadySpectral && needsSpectralMask)
    processed = maskProcessedAudio(source, processed, sampleRate, params, range);
  // Full-band time-domain effects do not require an FFT just to feather edges.
  // Their effective crossfade is the larger of the module and selection widths.
  const defaultFeather = id === 'fade' ? 0 : 8;
  const blendParams = !alreadySpectral && !needsSpectralMask ? { ...params, feather: Math.max(value(params, 'feather', defaultFeather, 0, 1000), range.feather) } : params;
  return blendSelection(source, processed, range, sampleRate, blendParams, defaultFeather);
}

/**
 * Harmonic/percussive/residual separation using median-filtered STFT masks.
 * Both channels share masks to preserve stereo placement. The residual is
 * constructed from the input minus the two resynthesized components, making
 * the three results additive to floating-point precision. It is not a vocal,
 * drum, bass, guitar, or speaker identification model.
 */
export function separateComponents(channels, sampleRate, params = {}) {
  const length = validateAudio(channels, sampleRate);
  const source = copyAudio(channels);
  const empty = () => source.map(c => new Float32Array(c.length));
  const result = { tonal: empty(), transient: empty(), noise: empty() };
  if (!length || !source.length) return result;
  const n = fftSizeOf(params), bins = n / 2 + 1;
  const hop = n / 4, frames = Math.ceil((length + n / 2) / hop);
  const temporalSize = Math.round(value(params, 'temporalSize', 9, 3, 31)) | 1;
  const frequencySize = Math.round(value(params, 'frequencySize', 17, 3, 63)) | 1;
  const rt = (temporalSize - 1) / 2, rf = (frequencySize - 1) / 2;
  const margin = value(params, 'margin', 2, 1, 8);
  const window = hann(n), norm = new Float64Array(length);
  const cache = new Map();
  const timeScratch = new Float64Array(temporalSize), freqScratch = new Float64Array(frequencySize);
  const harmonicMask = new Float64Array(bins), transientMask = new Float64Array(bins);
  const tempR = new Float64Array(n), tempI = new Float64Array(n);
  function getFrame(index) {
    index = clamp(index, 0, frames - 1);
    if (cache.has(index)) return cache.get(index);
    const spectra = [];
    const magnitude = new Float64Array(bins);
    for (const channel of source) {
      const real = new Float64Array(n), imag = new Float64Array(n);
      readFrame(channel, index * hop, window, real, imag);
      for (let k = 0; k < bins; k++) magnitude[k] += (real[k] * real[k] + imag[k] * imag[k]) / source.length;
      spectra.push({ real, imag });
    }
    for (let k = 0; k < bins; k++) magnitude[k] = Math.sqrt(magnitude[k]);
    const frame = { spectra, magnitude };
    cache.set(index, frame);
    return frame;
  }
  for (let f = 0; f < frames; f++) {
    const neighbors = [];
    for (let t = -rt; t <= rt; t++) neighbors.push(getFrame(f + t));
    const center = getFrame(f);
    for (let k = 0; k < bins; k++) {
      for (let t = 0; t < temporalSize; t++) timeScratch[t] = neighbors[t].magnitude[k];
      for (let b = -rf; b <= rf; b++) freqScratch[b + rf] = center.magnitude[clamp(k + b, 0, bins - 1)];
      const h = square(percentile(timeScratch, temporalSize, 0.5));
      const p = square(percentile(freqScratch, frequencySize, 0.5));
      harmonicMask[k] = h / (h + margin * margin * p + EPS);
      transientMask[k] = p / (p + margin * margin * h + EPS);
    }
    const start = f * hop - n / 2;
    const first = Math.max(0, -start), last = Math.min(n, length - start);
    for (let j = first; j < last; j++) norm[start + j] += window[j] * window[j];
    for (let ch = 0; ch < source.length; ch++) {
      const spectrum = center.spectra[ch];
      for (const [mask, destination] of [[harmonicMask, result.tonal[ch]], [transientMask, result.transient[ch]]]) {
        for (let k = 0; k < bins; k++) { tempR[k] = spectrum.real[k] * mask[k]; tempI[k] = spectrum.imag[k] * mask[k]; }
        mirror(tempR, tempI); fft(tempR, tempI, true);
        for (let j = first; j < last; j++) destination[start + j] += tempR[j] * window[j];
      }
    }
    cache.delete(f - rt);
  }
  for (let ch = 0; ch < source.length; ch++) {
    for (let i = 0; i < length; i++) {
      if (norm[i] > EPS) { result.tonal[ch][i] /= norm[i]; result.transient[ch][i] /= norm[i]; }
      result.noise[ch][i] = source[ch][i] - result.tonal[ch][i] - result.transient[ch][i];
    }
  }
  return result;
}

/** Sample-peak and RMS measurements; deliberately not presented as LUFS/true peak. */
export function measureLevel(channels, sampleRate, selection = null) {
  const length = validateAudio(channels, sampleRate);
  const range = selectionRange(selection, length, sampleRate);
  let peak = 0, power = 0;
  for (const channel of channels) for (let i = range.start; i < range.end; i++) {
    const x = Number.isFinite(channel[i]) ? channel[i] : 0;
    peak = Math.max(peak, Math.abs(x)); power += x * x;
  }
  const rms = Math.sqrt(power / Math.max(1, (range.end - range.start) * channels.length));
  return { peak, rms, peakDb: peak > 0 ? 20 * Math.log10(peak) : -Infinity, rmsDb: rms > 0 ? 20 * Math.log10(rms) : -Infinity, unit: 'dBFS', frames: range.end - range.start };
}
