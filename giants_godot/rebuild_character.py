"""Reconstitute the generated giant scene after cloning the GitHub repository.
The downloadable Godot ZIP already contains the complete GLB."""
from pathlib import Path
import gzip
import hashlib
import io

root = Path(__file__).resolve().parent
glb = root / "character_assets" / "PrehistoricGiant.glb"
transport = root / ".character-parts"
if not transport.is_dir() and glb.is_file():
    raise SystemExit(0)
parts = sorted(transport.glob("piece-*.bin"))
if not parts:
    raise SystemExit("The GitHub source is missing the character parts.")
data = gzip.GzipFile(fileobj=io.BytesIO(b"".join(p.read_bytes() for p in parts))).read()
if hashlib.sha256(data).hexdigest() != (transport / "sha256.txt").read_text().strip():
    raise SystemExit("The character model failed its SHA-256 check.")
glb.parent.mkdir(parents=True, exist_ok=True)
glb.write_bytes(data)
print("Restored verified Godot model:", len(data), "bytes")
