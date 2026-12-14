#!/usr/bin/env python3
"""Optional, local Demucs music separation for Liberty Spectral Studio.

Demucs 4.0.1 / htdemucs_6s: https://github.com/facebookresearch/demucs (MIT).
The runtime opens a local model repository only. Downloads are confined to the
explicit installer probe, never a normal separation request.
"""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import importlib.metadata
import json
import math
import os
from pathlib import Path
import platform
import random
import shutil
import sys
import time

MODEL_NAME = "htdemucs_6s"
EXPECTED_SOURCES = {"vocals", "drums", "bass", "guitar", "piano", "other"}
QUALITY = {"fast": (1, 0.25), "balanced": (1, 0.5), "detailed": (2, 0.5)}
MAXIMUM_INPUT_SECONDS = 300


class ArgumentFailure(ValueError):
    pass


class Parser(argparse.ArgumentParser):
    def error(self, message: str) -> None:
        raise ArgumentFailure(message)


def build_parser() -> argparse.ArgumentParser:
    parser = Parser(description="Local six-stem music separation; no model download during processing.")
    parser.add_argument("--input", type=Path, help="Mono or stereo PCM/float WAV source")
    parser.add_argument("--output", type=Path, help="Directory for float WAV stems and result.json")
    parser.add_argument("--quality", choices=tuple(QUALITY), default="balanced")
    parser.add_argument("--engine-dir", type=Path, default=Path(__file__).resolve().parent)
    parser.add_argument("--probe", action="store_true", help="Check dependencies and load the configured model; does not run inference")
    parser.add_argument("--allow-download", action="store_true", help="Installer-only: permit the probe to fetch official model weights")
    parser.add_argument("--threads", type=int, default=min(4, os.cpu_count() or 1))
    return parser


def output_hint(argv: list[str]) -> Path | None:
    for index, value in enumerate(argv):
        if value == "--output" and index + 1 < len(argv):
            return Path(argv[index + 1])
        if value.startswith("--output="):
            return Path(value.split("=", 1)[1])
    return None


def write_manifest(directory: Path | None, payload: dict) -> None:
    if directory is not None:
        directory.mkdir(parents=True, exist_ok=True)
        temporary = directory / f".result-{os.getpid()}.tmp"
        temporary.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        temporary.replace(directory / "result.json")


def torch_version() -> str:
    return "2.2.2" if platform.system() == "Darwin" and platform.machine().lower() in {"x86_64", "amd64"} else "2.5.1"


def load_dependencies():
    if sys.version_info[:2] not in {(3, 11), (3, 12)}:
        raise RuntimeError("The stem engine requires Python 3.11 or 3.12. Run its installer with a supported interpreter.")
    expected = {"demucs": "4.0.1", "torch": torch_version(), "torchaudio": torch_version(),
                "numpy": "1.26.4", "scipy": "1.14.1"}
    versions = {}
    for name, wanted in expected.items():
        try:
            found = importlib.metadata.version(name)
        except importlib.metadata.PackageNotFoundError as error:
            raise RuntimeError(f"Missing {name}. Run install-stem-engine.py to install the supported engine.") from error
        if found.split("+", 1)[0] != wanted:
            raise RuntimeError(f"Unsupported {name} {found}; this engine expects {wanted}. Run install-stem-engine.py again.")
        versions[name] = found
    import numpy as np
    import torch
    import torchaudio  # Validate that the matching native extension can load.
    from scipy.io import wavfile
    from scipy.signal import resample_poly
    from demucs.apply import apply_model
    from demucs.pretrained import get_model, REMOTE_ROOT
    return np, torch, wavfile, resample_poly, apply_model, get_model, REMOTE_ROOT, versions


def load_model(engine: Path, allow_download: bool):
    cache = engine / "models" / "hub" / "checkpoints"
    if not allow_download and not (cache / f"{MODEL_NAME}.yaml").is_file():
        raise RuntimeError("The music separation model is not installed. Run install-stem-engine.py first.")
    os.environ["TORCH_HOME"] = str(engine / "models")
    np, torch, wavfile, resample_poly, apply_model, get_model, remote_root, versions = load_dependencies()
    if allow_download:
        # This is the only get_model call permitted to construct a RemoteRepo.
        model = get_model(MODEL_NAME)
        cache.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(remote_root / f"{MODEL_NAME}.yaml", cache / f"{MODEL_NAME}.yaml")
        del model
    # LocalRepo verifies the checksum encoded in the checkpoint filename.
    # It cannot fall back to the network when files are absent.
    model = get_model(MODEL_NAME, repo=cache)
    model.eval()
    model.to("cpu")
    if set(model.sources) != EXPECTED_SOURCES or model.audio_channels != 2 or model.samplerate != 44100:
        raise RuntimeError("The installed model does not match the supported six-stem configuration.")
    return model, (np, torch, wavfile, resample_poly, apply_model), versions, cache


def probe(engine: Path, allow_download: bool) -> dict:
    model, _, versions, cache = load_model(engine, allow_download)
    return {"ok": True, "model": MODEL_NAME, "engineVersion": 1,
            "sources": list(model.sources), "sampleRate": int(model.samplerate), "channels": int(model.audio_channels),
            "versions": versions, "cacheDirectory": str(cache), "validation": "model-load-only",
            "inferenceValidated": False, "checkedAt": datetime.now(timezone.utc).isoformat()}


def separate(args: argparse.Namespace) -> dict:
    if args.input is None or args.output is None:
        raise ArgumentFailure("A separation requires --input and --output.")
    source = args.input.resolve()
    if not source.is_file():
        raise FileNotFoundError(f"The input audio file does not exist: {source}")
    if source.suffix.lower() not in {".wav", ".wave"}:
        raise ValueError("The stem engine accepts WAV input. Import other formats through the editor first.")
    if source.stat().st_size > 256 * 1024 * 1024:
        raise ValueError("The input exceeds 256 MiB. Separate a shorter selection.")
    if not 1 <= args.threads <= 16:
        raise ArgumentFailure("--threads must be between 1 and 16.")
    started = time.monotonic()
    model, modules, versions, _ = load_model(args.engine_dir.resolve(), False)
    np, torch, wavfile, resample_poly, apply_model = modules
    sample_rate, raw = wavfile.read(source)
    if not 8000 <= sample_rate <= 384000:
        raise ValueError("Unsupported input sample rate.")
    if raw.ndim == 1:
        raw = raw[:, None]
    if raw.ndim != 2 or raw.shape[1] not in {1, 2} or raw.shape[0] < 2:
        raise ValueError("Import a non-empty mono or stereo file.")
    if raw.shape[0] / sample_rate > MAXIMUM_INPUT_SECONDS:
        raise ValueError(f"Separate a selection of at most {MAXIMUM_INPUT_SECONDS} seconds in this build.")
    source_frames, source_channels = raw.shape
    if raw.dtype == np.uint8:
        audio = (raw.astype(np.float32) - 128.0) / 128.0
    elif np.issubdtype(raw.dtype, np.signedinteger):
        audio = raw.astype(np.float32) / float(2 ** (np.iinfo(raw.dtype).bits - 1))
    elif np.issubdtype(raw.dtype, np.floating):
        audio = raw.astype(np.float32)
    else:
        raise ValueError("Unsupported WAV sample encoding.")
    audio = np.nan_to_num(audio, nan=0.0, posinf=0.0, neginf=0.0)
    if audio.shape[1] == 1:
        audio = np.repeat(audio, 2, axis=1)
    model_rate = int(model.samplerate)
    if sample_rate != model_rate:
        divisor = math.gcd(int(sample_rate), model_rate)
        audio = resample_poly(audio, model_rate // divisor, int(sample_rate) // divisor, axis=0).astype(np.float32)
    target_frames = max(1, round(source_frames * model_rate / sample_rate))
    if audio.shape[0] < target_frames:
        audio = np.pad(audio, ((0, target_frames - audio.shape[0]), (0, 0)))
    audio = np.ascontiguousarray(audio[:target_frames].T, dtype=np.float32)
    mixture = torch.from_numpy(audio.copy())
    reference = mixture.mean(dim=0)
    mean = reference.mean()
    deviation = reference.std(unbiased=False)
    # Anti-phase stereo content must not be mistaken for silence merely because
    # it cancels in the mono reference used by the original normalisation.
    if float(deviation) <= 1e-8:
        deviation = mixture.std(unbiased=False)
    sources = list(model.sources)
    torch.set_num_threads(args.threads)
    torch.manual_seed(0)
    random.seed(0)
    shifts, overlap = QUALITY[args.quality]
    inference_performed = float(mixture.std(dim=-1, unbiased=False).max()) > 1e-8 and float(deviation) > 1e-8
    if not inference_performed:
        estimates = torch.zeros((len(sources), 2, target_frames), dtype=torch.float32)
        estimates[sources.index("other")] = mixture
    else:
        normalised = (mixture - mean) / deviation
        with torch.inference_mode():
            estimates = apply_model(model, normalised[None], shifts=shifts, split=True,
                                    overlap=overlap, progress=False, device="cpu", num_workers=0)[0]
        estimates = estimates[..., :target_frames] * deviation + mean
        # Keep the original gain relationship. No peak normalisation or clipping
        # of individual stems is performed. Spread the reconstruction residual,
        # then put the last float-rounding residual in the broad 'other' stem.
        estimates += (mixture - estimates.sum(dim=0))[None] / len(sources)
        estimates[sources.index("other")] += mixture - estimates.sum(dim=0)
    if not torch.isfinite(estimates).all():
        raise RuntimeError("The model produced non-finite output; no stems were exported.")
    output = args.output.resolve()
    output.mkdir(parents=True, exist_ok=True)
    stems = []
    for index, name in enumerate(sources):
        filename = f"{name}.wav"
        samples = np.ascontiguousarray(estimates[index].cpu().numpy().T, dtype=np.float32)
        wavfile.write(output / filename, model_rate, samples)
        stems.append({"name": name, "file": filename})
    reconstruction_error = float((estimates.sum(dim=0) - mixture).abs().max())
    return {"ok": True, "model": MODEL_NAME, "sampleRate": model_rate, "frames": target_frames,
            "duration": target_frames / model_rate, "channels": 2, "stems": stems,
            "sourceSampleRate": int(sample_rate), "sourceFrames": int(source_frames), "sourceChannels": int(source_channels),
            "quality": args.quality, "shifts": shifts, "overlap": overlap,
            "normalisation": "shared input scale; no per-stem normalisation",
            "mixtureConsistency": True, "maxReconstructionError": reconstruction_error,
            "inferencePerformed": inference_performed, "elapsedSeconds": time.monotonic() - started,
            "versions": versions, "experimentalSources": ["piano", "guitar"]}


def main(argv: list[str] | None = None) -> int:
    argv = list(sys.argv[1:] if argv is None else argv)
    destination = output_hint(argv)
    try:
        args = build_parser().parse_args(argv)
        destination = args.output
        if args.allow_download and not args.probe:
            raise ArgumentFailure("--allow-download is available only with the explicit installer --probe.")
        if args.probe and args.input is not None:
            raise ArgumentFailure("Use --probe for installation checks or --input for separation, not both.")
        payload = probe(args.engine_dir.resolve(), args.allow_download) if args.probe else separate(args)
        write_manifest(destination, payload)
        print(json.dumps(payload, ensure_ascii=False))
        return 0
    except (Exception, KeyboardInterrupt) as error:
        payload = {"ok": False, "model": MODEL_NAME, "error": str(error) or "Separation cancelled.",
                   "errorType": type(error).__name__}
        try:
            write_manifest(destination, payload)
        except OSError as write_error:
            print(f"Cannot write result.json: {write_error}", file=sys.stderr)
        print(json.dumps(payload, ensure_ascii=False), file=sys.stderr)
        return 2 if isinstance(error, ArgumentFailure) else 1


if __name__ == "__main__":
    raise SystemExit(main())
