set -eu
for f in chrome/*.js chrome/lib/*.js firefox/*.js firefox/lib/*.js; do node --check "$f"; done
for f in router/*.sh; do sh -n "$f"; done
python3 build.py
for f in dist/*.zip; do python3 -m zipfile -t "$f"; done