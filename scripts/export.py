"""Create a portable, single-root Agent Skills archive from the distribution files."""
from pathlib import Path
import argparse
import json
import re
import zipfile

NAME = "huangyang-stock-research"
CONTENTS = (
    "SKILL.md", "LICENSE", "agents/openai.yaml",
    "references/method.md", "references/operations.md",
    "assets/bank-demo.json",
    "scripts/collect.py", "scripts/render.cjs", "scripts/operations.cjs", "scripts/export.py",
)


def export_skill(root, dest):
    if dest.suffix.lower() != ".zip":
        raise ValueError("Choose a .zip destination")
    files = {}
    for rel in CONTENTS:
        path = root / rel
        if path.is_symlink() or not path.resolve().is_relative_to(root):
            raise ValueError("Expected a regular file inside the skill: " + rel)
        data = path.read_bytes()
        content = data.decode("utf-8-sig")
        if not content.strip():
            raise ValueError("Empty file: " + rel)
        if rel == "SKILL.md":
            head = content.split("---", 2)
            if len(head) != 3 or head[0] or not re.search(r"^name: " + NAME + r"\s*$", head[1], re.M) or not re.search(r"^description: \S", head[1], re.M):
                raise ValueError("Check SKILL.md frontmatter")
        if rel.endswith(".json"):
            obj = json.loads(content)
            if obj.get("demo") is not True or obj.get("code") != "DEMO.BANK":
                raise ValueError("Only the synthetic example belongs in this export")
        files[NAME + "/" + rel] = data
    with zipfile.ZipFile(dest, "x") as out:
        for entry, data in files.items():
            info = zipfile.ZipInfo(entry, (2026, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            out.writestr(info, data, compress_type=zipfile.ZIP_DEFLATED)
    with zipfile.ZipFile(dest) as z:
        if z.testzip() or z.namelist() != list(files) or any(z.read(k) != v for k, v in files.items()):
            raise ValueError("Verification failed")
    print(f"{dest}  ({len(files)} files verified)")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", nargs="?", type=Path, default=Path(NAME + "-v1.1.0.zip"),
                        help="unused file name in an existing folder")
    args = parser.parse_args()
    export_skill(Path(__file__).resolve().parents[1], args.output.resolve())
