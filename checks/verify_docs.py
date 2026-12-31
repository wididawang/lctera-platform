"""Validate the current project index and replay the three published checkers."""
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
STAGES = ("verify_p0_002.py", "verify_p0_003.py", "verify_p1_001.py")
INDEX = "P0-002_规划索引.md"
PACK = "LCTERA-P0-002_规划交付包.zip"


def check_readme():
    text = (ROOT / "README.md").read_text("utf8")
    if not text.startswith("# LCTERA 冷却塔技术平台\n") or len(re.findall("^# ", text, re.M)) != 1:
        raise ValueError("README heading")
    required = {INDEX, "AGENTS.md", "HANDOFF.md", "总进度索引.md", "prototype/",
                "docs/planning/", "checks/", "backend/", "web/"}
    links = re.findall(r"\]\(([^)]+)\)", text)
    for link in links:
        if link.startswith("https://"):
            continue
        target = (ROOT / link).resolve()
        if not target.is_relative_to(ROOT) or not (target.is_dir() if link.endswith("/") else target.is_file()):
            raise ValueError(f"README link missing or outside project: {link}")
        required.discard(link)
    if required:
        raise ValueError(f"README missing entries: {sorted(required)}")
    print(f"README PASS links={len(links)}", flush=True)


def stage_files(folder, script):
    # Original hashes cover both script bytes and root-relative names. Rebuild
    # their layout without replacing the working README or copying user data.
    def copy(source, name=None):
        src = ROOT / source
        if src.resolve() != src or not src.is_file():
            raise ValueError(f"missing or redirected file: {source}")
        dst = folder / (name or source)
        dst.parent.mkdir(exist_ok=True, parents=True)
        shutil.copyfile(src, dst)

    stage = STAGES.index(script)
    for entry in STAGES[:stage+1]:
        copy("checks/history/" + entry, "checks/" + entry)
    pattern = "*.md" if stage == 0 else "**/*.md"
    for path in (ROOT / "docs/planning").glob(pattern):
        copy(path.relative_to(ROOT))
    # Even --planning checks relative links back to the historical README.
    copy(INDEX, "README.md")
    if stage > 0 or "--planning" not in sys.argv:
        copy("LCTERA-P0-002_执行报告.md")
    if stage == 0:
        for name in ("LCTERA-P0-001_规划交付包.zip", "LCTERA-P0-001_执行报告.pdf"):
            if (ROOT / name).exists():
                copy(name)
    if stage >= 1:
        copy("00_P0-003_审阅与验证.md")
    if stage == 2:
        for name in ("总进度索引.md", ".gitignore", "config/dev.example.json", "config/test.example.json",
                     "tests/local_probe.py", "tests/check_page.cjs", "tests/probe.html"):
            copy(name)


def check_stage(script):
    if script not in STAGES:
        raise ValueError("unknown stage")
    with tempfile.TemporaryDirectory(prefix="lctera-doc-") as tmp:
        folder = Path(tmp).resolve()
        stage_files(folder, script)
        pack = script == STAGES[0] and "--pack" in sys.argv[1:]
        archive = ROOT / PACK
        if pack and archive.exists():
            shutil.copyfile(archive, folder / PACK)
        # Keep cwd unchanged so optional --sample / --archive paths still work.
        result = subprocess.run([sys.executable, "-I", "-B", "-X", "utf8",
                                 str(folder / "checks" / script), *sys.argv[1:]])
        if result.returncode:
            raise SystemExit(result.returncode)
        if pack and not archive.exists():
            with archive.open("xb") as output:
                output.write((folder / PACK).read_bytes())


if __name__ == "__main__":
    if len(sys.argv) != 1:
        raise SystemExit("For stage-specific options, run the individual check.")
    check_readme()
    for entry in STAGES:
        check_stage(entry)
