import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeWav, decodeWav, decodeAudio, toBase64, fromBase64, resample, mixLayers } from '../web/audio.mjs';

const samples = values => Float32Array.from(values);
const maxError = (a, b) => a.reduce((max, value, i) => Math.max(max, Math.abs(value - b[i])), 0);
function tone(frequency, amplitude, sampleRate, duration = 0.3) {
  return Float32Array.from({ length: Math.round(sampleRate * duration) }, (_, i) => amplitude * Math.sin(2 * Math.PI * frequency * i / sampleRate));
}
function amplitude(signal, frequency, sampleRate, start = 0, end = signal.length) {
  let real = 0, imag = 0;
  for (let i = start; i < end; i++) {
    real += signal[i] * Math.cos(2 * Math.PI * frequency * i / sampleRate);
    imag += signal[i] * Math.sin(2 * Math.PI * frequency * i / sampleRate);
  }
  return 2 * Math.hypot(real, imag) / (end - start);
}
function layer(channels, extra = {}) {
  return { channels, gain: 0, pan: 0, mute: false, solo: false, polarity: false, ...extra };
}
function withChunk(buffer, tag, body) {
  const padding = body.length & 1;
  const addition = 8 + body.length + padding;
  const result = new ArrayBuffer(buffer.byteLength + addition);
  const bytes = new Uint8Array(result), source = new Uint8Array(buffer), view = new DataView(result);
  bytes.set(source.subarray(0, 12));
  for (let i = 0; i < 4; i++) bytes[12 + i] = tag.charCodeAt(i);
  view.setUint32(16, body.length, true);
  bytes.set(body, 20);
  bytes.set(source.subarray(12), 12 + addition);
  view.setUint32(4, result.byteLength - 8, true);
  return result;
}
function float64Wav(values, sampleRate = 48000) {
  const header = encodeWav([new Float32Array(0)], sampleRate, 32);
  const result = new ArrayBuffer(44 + values.length * 8);
  new Uint8Array(result).set(new Uint8Array(header));
  const view = new DataView(result);
  view.setUint32(4, result.byteLength - 8, true);
  view.setUint32(28, sampleRate * 8, true);
  view.setUint16(32, 8, true);
  view.setUint16(34, 64, true);
  view.setUint32(40, values.length * 8, true);
  values.forEach((value, i) => view.setFloat64(44 + i * 8, value, true));
  return result;
}

test('PCM16 and PCM24 WAV round-trips preserve interleaved stereo within quantization error', () => {
  const input = [samples([0, 0.25, -0.5, 0.999, -1, 0.123456, -0.98765]), samples([0.75, -0.125, 0, -0.7, 0.5, 0.33333, -0.1])];
  const before = input.map(c => c.slice());
  for (const bits of [16, 24]) {
    const encoded = encodeWav(input, 44100, bits);
    const decoded = decodeWav(encoded);
    assert.equal(decoded.channels.length, 2);
    assert.equal(decoded.sampleRate, 44100);
    assert.equal(decoded.bitDepth, bits);
    assert.equal(decoded.duration, input[0].length / 44100);
    for (let ch = 0; ch < input.length; ch++) assert.ok(maxError(decoded.channels[ch], input[ch]) <= 2 ** (-bits) + 6e-8);
    assert.deepEqual(input, before, 'Encoding must not modify source PCM');
  }
});

test('odd-length mono 24-bit WAV pads RIFF without adding an audio frame', () => {
  const input = samples([-0.875, 0.5, -0.125]);
  const encoded = encodeWav([input], 48000, 24), view = new DataView(encoded);
  assert.equal(view.getUint32(40, true), 9, 'Data size excludes its alignment padding');
  assert.equal(encoded.byteLength, 54);
  assert.equal(view.getUint32(4, true), encoded.byteLength - 8);
  assert.equal(view.getUint8(encoded.byteLength - 1), 0);
  assert.deepEqual(decodeWav(encoded).channels[0], input);
});

test('float32 WAV preserves headroom while integer exports saturate without wrapping', () => {
  const input = samples([1.5, -2.25, 0.125, -0.5, 0]);
  const floating = decodeWav(encodeWav([input], 96000, 32));
  assert.deepEqual(floating.channels[0], input);
  assert.equal(new DataView(encodeWav([input], 96000, 32)).getUint16(20, true), 3);
  for (const bits of [16, 24]) {
    const output = decodeWav(encodeWav([input], 48000, bits)).channels[0];
    const step = 2 ** (1 - bits);
    assert.ok(Math.abs(output[0] - (1 - step)) < 1e-7);
    assert.equal(output[1], -1);
    assert.equal(output[2], 0.125);
  }
});

test('WAV I/O replaces non-finite values and float64 overflow with silence', () => {
  const input = samples([NaN, Infinity, -Infinity, 0.25]);
  for (const bits of [16, 24, 32]) assert.deepEqual(decodeWav(encodeWav([input], 48000, bits)).channels[0], samples([0, 0, 0, 0.25]));
  assert.ok(Number.isNaN(input[0]));
  assert.equal(input[1], Infinity);
  const rawFloat = encodeWav([samples([0, 0, 0])], 48000, 32);
  const rawView = new DataView(rawFloat);
  rawView.setFloat32(44, NaN, true); rawView.setFloat32(48, Infinity, true); rawView.setFloat32(52, -Infinity, true);
  assert.deepEqual(decodeWav(rawFloat).channels[0], samples([0, 0, 0]));
  const wider = decodeWav(float64Wav([0.25, 1.5, NaN, Infinity, -Infinity, 1e300, -1e300]));
  assert.deepEqual(wider.channels[0], samples([0.25, 1.5, 0, 0, 0, 0, 0]));
});

test('WAV decoder handles odd ancillary chunks and bounded typed-array input views', () => {
  const input = [samples([0.125, -0.375, 0.5])];
  const wav = withChunk(encodeWav(input, 48000, 24), 'JUNK', Uint8Array.of(17, 18, 19));
  const container = new Uint8Array(wav.byteLength + 18).fill(255);
  container.set(new Uint8Array(wav), 7);
  const decoded = decodeWav(container.subarray(7, 7 + wav.byteLength));
  assert.deepEqual(decoded.channels, input);
  assert.equal(decoded.duration, 3 / 48000);
});

test('malformed WAV chunks and incomplete PCM frames are rejected', () => {
  assert.throws(() => decodeWav(new ArrayBuffer(20)), /RIFF WAV/);
  const original = encodeWav([samples([0.2, 0.3]), samples([-0.2, -0.3])], 48000, 16);
  const oversized = original.slice(0); new DataView(oversized).setUint32(40, 1000000, true);
  assert.throws(() => decodeWav(oversized), /[Tt]runcated/);
  const shortFormat = original.slice(0); new DataView(shortFormat).setUint32(16, 8, true);
  assert.throws(() => decodeWav(shortFormat), /format chunk/);
  const invalidAlign = original.slice(0); new DataView(invalidAlign).setUint16(32, 3, true);
  assert.throws(() => decodeWav(invalidAlign), /Unsupported WAV/);
  const unknownCodec = original.slice(0); new DataView(unknownCodec).setUint16(20, 6, true);
  assert.throws(() => decodeWav(unknownCodec), /Unsupported WAV/);
  const missingData = original.slice(0); new Uint8Array(missingData).set([74, 85, 78, 75], 36);
  assert.throws(() => decodeWav(missingData), /missing/);
  const partialFrame = original.slice(0); new DataView(partialFrame).setUint32(40, 7, true);
  assert.throws(() => decodeWav(partialFrame), /frame|align|[Tt]runcated|[Ii]nvalid/);
  assert.throws(() => encodeWav([samples([0]), samples([0, 1])], 48000), /lengths/);
  assert.throws(() => encodeWav([], 48000), /channel/);
});

test('WAV decode fallback and base64 conversion preserve audio bytes', async () => {
  const wav = encodeWav([samples([0.1, -0.2, 0.3])], 44100, 32);
  assert.deepEqual(new Uint8Array(fromBase64(toBase64(wav))), new Uint8Array(wav));
  const decoded = await decodeAudio(wav);
  assert.equal(decoded.sampleRate, 44100);
  assert.deepEqual(decoded.channels[0], samples([0.1, -0.2, 0.3]));
  let called = false;
  const fallback = await decodeAudio(new ArrayBuffer(4), {
    decodeAudioData: async input => {
      assert.ok(input instanceof ArrayBuffer);
      called = true;
      return { numberOfChannels: 1, sampleRate: 32000, duration: 2 / 32000, getChannelData: () => samples([0.25, -0.25]) };
    },
  });
  assert.equal(called, true);
  assert.equal(fallback.sampleRate, 32000);
  assert.deepEqual(fallback.channels[0], samples([0.25, -0.25]));
});

test('sample-rate conversion preserves duration and wanted audio while rejecting aliases', () => {
  for (const [from, to, wanted, rejected] of [[48000, 16000, 1000, 11000], [192000, 8000, 1200, 6600]]) {
    const clean = tone(wanted, 0.3, from);
    const high = tone(rejected, 0.3, from);
    const input = Float32Array.from(clean, (x, i) => x + high[i]);
    const before = input.slice();
    const output = resample([input], from, to)[0];
    assert.equal(output.length, Math.round(input.length * to / from));
    const start = Math.round(to * 0.05), end = Math.round(to * 0.25);
    const alias = Math.abs(rejected - Math.round(rejected / to) * to);
    assert.ok(Math.abs(amplitude(output, wanted, to, start, end) - 0.3) < 0.0015);
    assert.ok(amplitude(output, alias, to, start, end) < 0.0005, `Aliased tone was not rejected for ${from}→${to}`);
    assert.deepEqual(input, before);
  }
});

test('resampling identity returns independent arrays and invalid input is rejected', () => {
  const input = [samples([0.125, -0.25, 0.5])];
  const copy = resample(input, 48000, 48000);
  assert.deepEqual(copy, input);
  assert.notEqual(copy[0].buffer, input[0].buffer);
  assert.throws(() => resample([], 48000, 44100), /Invalid source/);
  assert.throws(() => resample([samples([1]), samples([1, 2])], 48000, 44100), /Invalid source/);
  assert.throws(() => resample(input, 0, 44100), /Invalid source/);
  assert.throws(() => resample(input, 48000, NaN), /Invalid sample rate/);
  assert.throws(() => resample(input, 48000, 1000), /Invalid sample rate/);
  const silence = resample([new Float32Array(0)], 48000, 44100);
  assert.equal(silence[0].length, 0);
});

test('layer mixing applies gain and polarity while preserving input and extending to the longest layer', () => {
  const first = layer([samples([0.1, 0.2, 0.3]), samples([0.3, 0.4, 0.5])]);
  const second = layer([samples([0.2, -0.1])], { gain: 20 * Math.log10(2) });
  const before = first.channels.map(c => c.slice());
  const mixed = mixLayers([first, second]);
  assert.ok(maxError(mixed[0], samples([0.5, 0, 0.3])) < 1e-6);
  assert.ok(maxError(mixed[1], samples([0.7, 0.2, 0.5])) < 1e-6);
  assert.deepEqual(first.channels, before);
  const cancelled = mixLayers([first, { ...first, polarity: true }]);
  assert.ok(cancelled.every(c => c.every(x => x === 0)));
});

test('mute and solo affect audible layers independently of visibility', () => {
  const quiet = layer([samples([0.1, 0.2])], { visible: false });
  const loud = layer([samples([0.7, 0.8])], { solo: true });
  const muted = layer([samples([0.9, 0.9])], { mute: true, solo: true });
  assert.deepEqual(mixLayers([quiet, loud, muted])[0], loud.channels[0]);
  assert.ok(maxError(mixLayers([quiet, loud, muted], { ignoreSolo: true })[0], samples([0.8, 1])) < 1e-6);
  assert.deepEqual(mixLayers([quiet, muted])[0], quiet.channels[0], 'A muted solo must not silence an audible layer');
  assert.ok(mixLayers([{ ...quiet, mute: true }])[0].every(x => x === 0));
});

test('mono panning creates stereo and hard balance keeps the opposite channel silent', () => {
  const mono = layer([samples([0.2, 0.4])]);
  const centered = mixLayers([{ channels: mono.channels }]);
  assert.equal(centered.length, 1, 'Omitted pan must mean a centered mono layer');
  const right = mixLayers([{ ...mono, pan: 100 }]);
  assert.equal(right.length, 2);
  assert.ok(right[0].every(x => x === 0));
  assert.deepEqual(right[1], mono.channels[0]);
  const left = mixLayers([{ ...mono, pan: -100 }]);
  assert.deepEqual(left[0], mono.channels[0]);
  assert.ok(left[1].every(x => x === 0));
  const stereo = layer([samples([0.2, 0.4]), samples([0.5, 0.8])], { pan: 100 });
  const balanced = mixLayers([stereo]);
  assert.ok(balanced[0].every(x => x === 0));
  assert.deepEqual(balanced[1], stereo.channels[1]);
  assert.throws(() => mixLayers([layer([samples([0]), samples([0]), samples([0])])]), /mono and stereo/);
});
