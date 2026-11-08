import subprocess
import sys
import unittest
from pathlib import Path


class FixtureGeneratorSetupTest(unittest.TestCase):
    def test_missing_pokerkit_explains_how_to_install_it(self) -> None:
        script = Path(__file__).with_name("generate_pokerkit_fixtures.py")
        result = subprocess.run(
            [sys.executable, "-S", str(script)],
            text=True,
            capture_output=True,
            check=False,
        )
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("python3 -m pip install -r scripts/requirements-fixtures.txt", result.stderr)
        self.assertNotIn("Traceback", result.stderr)


if __name__ == "__main__":
    unittest.main()
