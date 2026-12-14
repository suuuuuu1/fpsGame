"""Bundle the single-file game for the download link in the title screen."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

root = Path(__file__).resolve().parents[1]
html = (root / "index.html").read_bytes()
archive = root / "Skybreak.zip"
member = ZipInfo("Skybreak.html")
member.create_system = 3
member.external_attr = 0o100644 << 16
with ZipFile(archive, "w", compression=ZIP_DEFLATED) as bundle:
    bundle.writestr(member, html, compress_type=ZIP_DEFLATED)
with ZipFile(archive) as bundle:
    if bundle.read(member.filename) != html:
        raise ValueError("Archive verification failed")
