#!/usr/bin/env python3
"""Install the optional local music separation engine in an isolated environment."""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import platform
import shutil
import struct
import subprocess
import sys
import venv


def default_destination() -> Path:
    if sys.platform == "darwin":
        base = Path.home() / "Library"
    elif sys.platform == "win32":
        base = Path(os.environ.get("APPDATA", Path.home() / "AppData" / "Roaming"))
    else:
        base = Path(os.environ.get("XDG_CONFIG_HOME", Path.home() / ".config"))
    return base / "LibertyMusicSoftware" / "SpectralStudio" / "stem-engine"


def run(command: list[str], **kwargs) -> subprocess.CompletedProcess:
    return subprocess.run(command, check=True, **kwargs)


def install(destination: Path) -> None:
    if sys.version_info[:2] not in {(3, 11), (3, 12)} or struct.calcsize("P") != 8:
        raise RuntimeError("Use a 64-bit Python 3.11 or 3.12 interpreter to run this installer.")
    source_helper = Path(__file__).resolve().with_name("stem_engine.py")
    if not source_helper.is_file():
        raise FileNotFoundError("Keep stem_engine.py next to install-stem-engine.py.")
    destination = destination.expanduser().resolve()
    destination.mkdir(parents=True, exist_ok=True)
    ready = destination / "ready.json"
    ready.unlink(missing_ok=True)
    environment = destination / "venv"
    print(f"Installing the local stem engine in {destination}", flush=True)
    print("The installer downloads Python packages and the official Demucs model. Audio stays local.", flush=True)
    venv.EnvBuilder(with_pip=True).create(environment)
    python = environment / ("Scripts/python.exe" if sys.platform == "win32" else "bin/python")
    run([str(python), "-m", "pip", "install", "--upgrade", "pip", "setuptools", "wheel"])

    # PyTorch's last macOS Intel wheel pair is kept separate from Apple Silicon.
    intel_mac = sys.platform == "darwin" and platform.machine().lower() in {"x86_64", "amd64"}
    tensor_version = "2.2.2" if intel_mac else "2.5.1"
    constraints = destination / "constraints.txt"
    constraints.write_text(f"torch=={tensor_version}\ntorchaudio=={tensor_version}\n"
                           "demucs==4.0.1\nnumpy==1.26.4\nscipy==1.14.1\n", encoding="utf-8")
    tensor_command = [str(python), "-m", "pip", "install", f"torch=={tensor_version}", f"torchaudio=={tensor_version}"]
    if sys.platform != "darwin":
        tensor_command += ["--index-url", "https://download.pytorch.org/whl/cpu"]
    run(tensor_command)
    run([str(python), "-m", "pip", "install", "--constraint", str(constraints),
         "demucs==4.0.1", "numpy==1.26.4", "scipy==1.14.1"])
    run([str(python), "-m", "pip", "check"])
    helper = destination / "stem_engine.py"
    if source_helper != helper:
        shutil.copy2(source_helper, helper)
    installed = run([str(python), "-m", "pip", "freeze"], capture_output=True, text=True)
    (destination / "installed-versions.txt").write_text(installed.stdout, encoding="utf-8")
    print("Downloading and validating the model. This check loads the model; it does not claim an inference test.", flush=True)
    run([str(python), str(helper), "--probe", "--allow-download", "--engine-dir", str(destination), "--output", str(destination)])
    result = json.loads((destination / "result.json").read_text(encoding="utf-8"))
    if not result.get("ok") or result.get("model") != "htdemucs_6s" or len(result.get("sources", [])) != 6:
        raise RuntimeError("The model check did not validate the expected six-stem engine.")
    result["installedAt"] = datetime.now(timezone.utc).isoformat()
    temporary = destination / ".ready.tmp"
    temporary.write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    temporary.replace(ready)
    print("Installation validated. Reopen Liberty Spectral Studio or refresh its native engine status.", flush=True)


def main() -> int:
    parser = argparse.ArgumentParser(description="Install optional six-stem music separation for Liberty Spectral Studio.")
    parser.add_argument("--destination", type=Path, default=default_destination(), help="Override the normal per-user engine directory")
    args = parser.parse_args()
    try:
        install(args.destination)
        return 0
    except (Exception, KeyboardInterrupt) as error:
        print(f"Stem-engine installation did not complete: {error}", file=sys.stderr)
        print("No ready marker is created until dependencies and model loading both succeed.", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
