import json
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

root = Path(__file__).resolve().parent
out = root / 'dist'
out.mkdir(exist_ok=True)
apps = ('chrome', 'firefox')
v, = {json.loads((root / a / 'manifest.json').read_text(encoding='utf8'))['version'] for a in apps}
base = f'vpn-router-rules-{v}'

def files(a):
    for p in sorted((root / a).rglob('*')):
        name = p.relative_to(root / a)
        if p.is_file() and p.suffix != '.zip' and not any(x.startswith('.') for x in name.parts):
            yield p, name.as_posix()

for a in apps:
    target = out / f'vpn-router-rules-{a}-{v}.zip'
    with ZipFile(target, 'w', ZIP_DEFLATED) as z:
        for legal in ('LICENSE', 'NOTICE'):
            z.write(root / legal, legal)
        for p, name in files(a):
            z.write(p, name)
    if a == 'firefox':
        firefox = target
with ZipFile(out / f'{base}-kit.zip', 'w', ZIP_DEFLATED) as z:
    for legal in ('LICENSE', 'NOTICE'):
        z.write(root / legal, f'{base}/{legal}')
        z.write(root / legal, f'{base}/chrome/{legal}')
    z.write(root / 'ИНСТРУКЦИЯ.md', f'{base}/ИНСТРУКЦИЯ.md')
    z.write(firefox, f'{base}/firefox/{firefox.name}')
    for a in ('chrome', 'router'):
        for p, name in files(a):
            z.write(p, f'{base}/{a}/{name}')
