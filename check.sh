set -eu
if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then python3 tests/secrets.py; fi
for f in chrome/*.js chrome/lib/*.js firefox/*.js firefox/lib/*.js; do node --check "$f"; done
for f in router/*.sh; do sh -n "$f"; done
node tests/settings.cjs
python3 build.py
for f in dist/*.zip; do python3 -m zipfile -t "$f"; done