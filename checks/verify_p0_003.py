"""Run the unmodified historical check against the preserved planning index."""
from pathlib import Path
import runpy

if __name__ == "__main__":
    runpy.run_path(str(Path(__file__).with_name("verify_docs.py")))["check_stage"](Path(__file__).name)
