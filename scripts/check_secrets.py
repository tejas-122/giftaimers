"""Conservative current-tree guard. Never prints matched credential values.
This complements provider secret scanning; it does not certify secret-free history.
"""
import re
import subprocess
from pathlib import Path
patterns = [
    rb"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----",
    rb"AKIA[0-9A-Z]{16}",
    rb"gh[pousr]_[A-Za-z0-9]{30,}",
    rb"mongodb(?:\+srv)?://[^\s/:]+:[^\s@]+@",
    rb"cloudinary://[0-9]+:[^\s@]+@",
]
failures = []
for name in subprocess.check_output(["git", "ls-files", "-z"]).decode().split("\0"):
    if not name:
        continue
    path = Path(name)
    if path.name.startswith(".env") and path.name != ".env.example":
        failures.append((name, "tracked environment file"))
    if not path.is_file() or path.suffix.lower() not in {".js", ".jsx", ".json", ".yml", ".yaml", ".env", ".example"}:
        continue
    if any(re.search(pattern, path.read_bytes()) for pattern in patterns):
        failures.append((name, "credential pattern; review privately"))
for name, reason in failures:
    print(f"FAIL {name}: {reason}")
if failures:
    raise SystemExit(1)
print("Current tracked files passed the credential-pattern guard.")
