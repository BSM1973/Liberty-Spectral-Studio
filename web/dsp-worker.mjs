import { analyze, processAudio, separateComponents, learnNoiseProfile, measureLevel } from './dsp.mjs';

function transferableBuffers(value, buffers = new Set()) {
  if (ArrayBuffer.isView(value)) buffers.add(value.buffer);
  else if (value instanceof ArrayBuffer) buffers.add(value);
  else if (Array.isArray(value)) for (const item of value) transferableBuffers(item, buffers);
  else if (value && typeof value === 'object') for (const item of Object.values(value)) transferableBuffers(item, buffers);
  return buffers;
}

self.onmessage = event => {
  const { id, type, channels, sampleRate, moduleId, params, selection, options } = event.data ?? {};
  try {
    let result;
    switch (type) {
      case 'analyze': result = analyze(channels, sampleRate, options); break;
      case 'process': result = processAudio(channels, sampleRate, moduleId, params, selection); break;
      case 'separate': result = separateComponents(channels, sampleRate, params); break;
      case 'learn': result = learnNoiseProfile(channels, sampleRate, selection, options); break;
      case 'measure': result = measureLevel(channels, sampleRate, selection); break;
      default: throw new Error(`Unknown DSP worker operation: ${type}`);
    }
    self.postMessage({ id, result }, [...transferableBuffers(result)]);
  } catch (error) {
    self.postMessage({ id, error: error instanceof Error ? error.message : String(error) });
  }
};
