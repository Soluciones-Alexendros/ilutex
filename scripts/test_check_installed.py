"""El ejecutable que selecciona PATH también forma parte de la instalación."""
import os
from pathlib import Path
import subprocess
import tempfile
import unittest


ROOT = Path(__file__).resolve().parents[1]


class TestCliEnPath(unittest.TestCase):
    def test_rechaza_version_incorrecta_y_comando_fallido(self):
        actual = subprocess.check_output(
            [ROOT / "target/release/ilutex", "--version"], text=True,
        ).split()[-1]
        with tempfile.TemporaryDirectory() as directory:
            cli = Path(directory) / "ilutex"
            env = dict(os.environ, PATH=directory + os.pathsep + os.environ["PATH"])
            for version, status in [("0.0.0", 0), (actual, 1)]:
                with self.subTest(version=version, status=status):
                    cli.write_text(f"#!/bin/sh\necho 'ilutex {version}'\nexit {status}\n")
                    cli.chmod(0o755)
                    result = subprocess.run(
                        ["bash", ROOT / "scripts/check-installed.sh"],
                        env=env, capture_output=True, text=True, check=False,
                    )
                    self.assertEqual(result.returncode, 1)
                    self.assertIn(f"drift: PATH {cli} =", result.stderr)


if __name__ == "__main__":
    unittest.main()
