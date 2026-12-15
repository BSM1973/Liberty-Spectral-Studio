# Architecture — 0.1.3

## Native application icon

`assets/app-icon.svg` adapts the existing Liberty waveform emblem into an
application icon. The 1024-pixel and 256-pixel RGBA PNG inputs are supplied
to JUCE's native icon generation. The macOS application receives an ICNS
resource referenced by its Info.plist; the Windows executable embeds the
ICO images as native PE resources. The qualified application bundles and
executable carry those icons through the Release Center packaging stage.

## UI and offline engine

The native editor embeds the actual files in `web/` through a generated resource provider. It does not navigate to a hosted web application. There are no CDN assets or production JavaScript framework dependencies. A browser preview uses the same source files.

`app.mjs` owns session state and immutable PCM revisions. `ui.mjs` renders the panels and controls. `spectral-view.mjs` draws coordinates, waveform envelopes, cached spectral textures, and interactive selection geometry. `dsp.mjs` is independent of the DOM and implements radix-2 FFT, normalized overlap-add, shaped masks, classical restoration processors and HPSS.

`processor.mjs` runs CPU work in a self-contained Blob worker, including when a native custom resource origin is used. A restricted runtime may fall back to the same DSP on the UI thread; in that case, the ongoing synchronous calculation cannot be interrupted until it returns. Worker cancellation terminates the worker and rejects pending jobs.

## Audio routing

The browser preview uses Web Audio for local audition. The native bridge sends rendered and original float WAVs to a C++ clip player; its output reaches the AU/VST3 output bus. The native input passes through when preview playback is stopped. Capture records the incoming host stream into a bounded preallocated buffer.

The audio callback performs no file I/O, model inference, JavaScript execution or heap allocation. Transport snapshots, playback flags and capture counters coordinate the message and audio threads. Expensive decoding and rendering take place away from the callback. A file/hardware sample-rate mismatch is supported by the native player's interpolation; exported sample-rate conversion uses a windowed-sinc offline resampler.

## State and limits

UI preferences and user presets use local storage in the web view. PCM is retained in memory and explicit `.lss` project files; no audio is uploaded. The undo history holds immutable buffer references and is bounded to twelve states and an approximate 256 MiB budget, retaining at least two states. A single stereo source may use up to 256 MiB; working copies, FFT intermediates and history require additional memory.

DAW state stores native parameters, interface metadata, the loaded preview mix and its original reference. The v2 state container remains compatible with v1. A complete multi-layer project is restored from `.lss`; a rendered host-state mix cannot recreate all pre-render layers.

The bypass switches the already loaded original and processed signals using a short crossfade while retaining the same transport clock, selected region and loop. No clip upload or playback restart is performed when toggling. The browser uses synchronized Web Audio sources; the native callback reads the two immutable buffers under the existing lifetime guard.

## Separation

HPSS uses temporal/frequency median estimates and additive masks. The residual is named **Residual**, not an inferred semantic noise class. Classical voice filtering does not identify a speaker. Separation runs in the existing DSP worker and creates local audio layers. No external separation engine, model installer, or subprocess adapter is distributed.

## Standalone window

The native bridge exposes `standalone` and `fullscreen` in its initial state and transport snapshots. The header button and View menu command are shown only when the native host reports the Standalone capability. `toggleFullscreen` toggles the native application window; `setFullscreen` accepts an explicit boolean for exit through Escape. AU/VST3 hosts do not expose these controls, and the web preview does not use browser fullscreen as a substitute.

The interface uses the native response and subsequent transport snapshots to follow window state, including changes made through operating-system controls. F11 and Control-Command-F request a toggle. Escape closes an open menu or dialog before it can request exit from fullscreen. The operation does not reload the interface or modify the audio session.

## Validation boundaries

Signal regressions and browser workflow checks establish algorithmic behavior and interactive operation. C++ tests establish clip playback, selection loops, seeking and sample-rate interpolation. GitHub Actions compiles the AU/VST3/Standalone targets. These gates do not replace listening tests, stress tests on long recordings, native capture and web-view checks, DAW compatibility tests or platform signing/notarization.
