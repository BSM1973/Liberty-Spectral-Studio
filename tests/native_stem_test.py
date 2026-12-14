"""Dependency-free CLI failure-path tests. These do not assert neural inference."""
from pathlib import Path
import json
import subprocess
import sys
import tempfile
import unittest
import wave

HELPER = Path(__file__).resolve().parents[1] / "scripts" / "stem_engine.py"
INSTALLER = HELPER.with_name("install-stem-engine.py")


class StemInterfaceTests(unittest.TestCase):
    def run_helper(self, root, *arguments):
        output = root / "output"
        result = subprocess.run([sys.executable, "-S", str(HELPER), "--output", str(output), *arguments],
                                capture_output=True, text=True, timeout=15)
        payload = json.loads((output / "result.json").read_text())
        self.assertNotEqual(result.returncode, 0)
        self.assertFalse(payload["ok"])
        self.assertIn("error", payload)
        self.assertNotIn("stems", payload)
        self.assertEqual(list(output.glob("*.wav")), [])
        return payload

    def test_missing_arguments_write_error_manifest(self):
        with tempfile.TemporaryDirectory() as directory:
            payload = self.run_helper(Path(directory))
            self.assertIn("--input", payload["error"])

    def test_invalid_quality_writes_error_manifest(self):
        with tempfile.TemporaryDirectory() as directory:
            payload = self.run_helper(Path(directory), "--quality", "imaginary")
            self.assertIn("invalid choice", payload["error"])

    def test_missing_input_is_not_a_success(self):
        with tempfile.TemporaryDirectory() as directory:
            payload = self.run_helper(Path(directory), "--input", str(Path(directory) / "missing.wav"))
            self.assertIn("does not exist", payload["error"])

    def test_runtime_cannot_enable_downloads(self):
        with tempfile.TemporaryDirectory() as directory:
            payload = self.run_helper(Path(directory), "--allow-download")
            self.assertIn("installer", payload["error"])

    def test_missing_model_stops_before_import_or_network(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / "source.wav"
            with wave.open(str(source), "wb") as writer:
                writer.setparams((1, 2, 44100, 44100, "NONE", "not compressed"))
                writer.writeframes(b"\0\0" * 44100)
            payload = self.run_helper(root, "--input", str(source), "--engine-dir", str(root / "absent-engine"))
            self.assertIn("not installed", payload["error"])

    def test_installer_help_does_not_install_anything(self):
        result = subprocess.run([sys.executable, "-S", str(INSTALLER), "--help"], capture_output=True, text=True, timeout=15)
        self.assertEqual(result.returncode, 0)
        self.assertIn("--destination", result.stdout)


if __name__ == "__main__":
    unittest.main()
