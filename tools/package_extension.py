"""Build store-ready zips of the browser extension.

    python tools/package_extension.py        → dist/localcai-extractor-<ver>-chrome.zip
                                               dist/localcai-extractor-<ver>-firefox.zip

Chrome gets a manifest without Firefox-only keys (avoids "unrecognized key" warnings);
Firefox keeps browser_specific_settings (add-on id + data_collection_permissions).
"""
import json
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
EXT = ROOT / "localcai" / "extension"
DIST = ROOT / "dist"
SKIP = {"README.md", ".DS_Store"}
AUTO_ONLY = {"src/autobackup.js", "src/background.js"}  # the auto-backup build only, never in the store build


def manifest_for(target: str) -> dict:
    manifest = json.loads((EXT / "manifest.json").read_text("utf-8"))
    if target in ("chrome", "auto-chrome"):
        manifest.pop("browser_specific_settings", None)
    if target == "auto-chrome":
        # personal build: saves backups on its own, so it needs downloads + storage and a background worker
        manifest["name"] += " (auto backup)"
        manifest["permissions"] = ["downloads", "storage"]
        manifest["background"] = {"service_worker": "src/background.js"}
        manifest["content_scripts"][1]["js"].append("src/autobackup.js")
    return manifest


def files_for(target: str):
    for f in sorted(EXT.rglob("*")):
        rel = f.relative_to(EXT).as_posix()
        if f.is_file() and rel != "manifest.json" and f.name not in SKIP and (target == "auto-chrome" or rel not in AUTO_ONLY):
            yield f, rel


def build(target: str) -> Path:
    manifest = manifest_for(target)
    out = DIST / f"localcai-extractor-{manifest['version']}-{target}.zip"
    DIST.mkdir(exist_ok=True)
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("manifest.json", json.dumps(manifest, indent=2, ensure_ascii=False) + "\n")
        for f, rel in files_for(target):
            z.write(f, rel)
    return out


def build_folder(target: str, dest: Path) -> Path:
    """The same build as an unpacked folder (for chrome://extensions → Load unpacked)."""
    import shutil
    if dest.exists():
        shutil.rmtree(dest)
    dest.mkdir(parents=True)
    (dest / "manifest.json").write_text(json.dumps(manifest_for(target), indent=2, ensure_ascii=False) + "\n", "utf-8")
    for f, rel in files_for(target):
        (dest / rel).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy(f, dest / rel)
    return dest


if __name__ == "__main__":
    import shutil
    import sys
    if "--auto" in sys.argv:  # personal auto-backup build: python tools/package_extension.py --auto
        p = build("auto-chrome")
        print(f"{p.relative_to(ROOT)}  ({p.stat().st_size / 1024:.0f} KB)")
        print(build_folder("auto-chrome", DIST / "extractor-auto-chrome").relative_to(ROOT))
        sys.exit()
    for t in ("chrome", "firefox"):
        p = build(t)
        print(f"{p.relative_to(ROOT)}  ({p.stat().st_size / 1024:.0f} KB)")
        if "--publish" in sys.argv:  # also refresh the copies linked from the README
            (ROOT / "downloads").mkdir(exist_ok=True)
            for old in (ROOT / "downloads").glob(f"localcai-extractor-*-{t}.zip"):
                old.unlink()
            shutil.copy(p, ROOT / "downloads" / p.name)
