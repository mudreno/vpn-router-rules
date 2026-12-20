"""Check common credential formats without printing matches."""
import re
import subprocess
from pathlib import Path

pattern = re.compile(rb'-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----|gh[pousr]_[a-zA-Z0-9]{24,}|github_pat_[a-zA-Z0-9_]{30,}|AKIA[A-Z0-9]{16}|(?:password|mihomoSecret)\s*[:=]\s*[\x22\x27][^\x22\x27\n]{12,}[\x22\x27]', re.I)
assert pattern.search(b'ghp_' + b'x' * 30)
names = subprocess.check_output(['git', 'ls-files', '-z']).split(b'\0')
for name in filter(None, names):
    path = Path(name.decode())
    if path.is_symlink() or pattern.search(path.read_bytes()):
        raise SystemExit(f'Review file before publishing: {path}')