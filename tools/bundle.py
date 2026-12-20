"""Build the owner-downloadable source archive from an explicit set of assets."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import base64
import json
import re
import sys

root = Path(__file__).resolve().parents[1]
target = root / 'dist' / 'Halapid-source.zip'
files = [Path('README.md'), Path('tools/bundle.py'), Path('tests/model.cjs')]
assets = """
index.html app.js civic-board.js design.css data.js models.js atlas.js focus.js places.js studio.js trends.js
icons.js terrain.js boundaries.js snapshot.js lapid.css places.css style.css
mark.svg relief.png regions.png coast.jpg surface.jpg NotoSansHebrew-Regular.ttf NotoSansHebrew-Bold.ttf NotoSerifHebrew-Bold.ttf
inter.woff2 licenses.txt examples/series.json examples/guide.json examples/layout.json
""".split()
files.extend(Path('dist', name) for name in assets)
for path in files:
    if not (root/path).is_file() or (root/path).is_symlink():
        sys.exit(f'Missing project file: {path}')

def data_uri(name, kind):
    content = base64.b64encode((root / 'dist' / name).read_bytes()).decode('ascii')
    return f'data:{kind};base64,{content}'

def make_offline_page():
    """No local HTTP server or installation is required for the preview copy."""
    source = root / 'dist'
    page = (source/'index.html').read_text(encoding='utf-8')
    page = re.sub(r'<link rel="preload"[^>]*>\n?', '', page)
    page = page.replace('mark.svg', data_uri('mark.svg', 'image/svg+xml'))
    page = page.replace('download="Halapid-source.zip" href="Halapid-source.zip"',
                        'href="README.md" target="_blank" rel="noopener"')
    page = page.replace('הורדת קוד המקור', 'מדריך לקוד המקור')
    def embedded_css(match):
        css = (source/match[1]).read_text(encoding='utf-8')
        css = re.sub(r'url\(([^)]+\.woff2)\)', lambda m: 'url('+data_uri(m[1], 'font/woff2')+')', css)
        css = re.sub(r'url\(([^)]+\.ttf)\)', lambda m: 'url('+data_uri(m[1], 'font/ttf')+')', css)
        return '<style>'+css+'</style>'
    page = re.sub(r'<link rel="stylesheet" href="([^"]+)">', embedded_css, page)
    scripts = re.findall(r'<script defer src="([^"]+)"></script>', page)
    page = re.sub(r'<script defer src="[^"]+"></script>\n?', '', page)
    textures = {name: data_uri(name, 'image/jpeg' if name.endswith('.jpg') else 'image/png')
                for name in ('surface.jpg','coast.jpg','regions.png','relief.png')}
    embedded = ['<script>const localTextures='+json.dumps(textures)+'</script>']
    for name in scripts:
        code = (source/name).read_text(encoding='utf-8')
        if name=='terrain.js':
            assert 'img.src=url' in code
            code=code.replace('img.src=url','img.src=localTextures[url]')
        code=code.replace('href="licenses.txt"','href="dist/licenses.txt"')
        code=code.replace('href="examples/','href="dist/examples/')
        assert '</script' not in code.lower()
        embedded.append('<script>\n'+code+'\n</script>')
    return page.replace('</body>', '\n'.join(embedded)+'\n</body>').encode('utf-8')

offline = make_offline_page()
(root / 'Halapid.html').write_bytes(offline)
with ZipFile(target,'w',compression=ZIP_DEFLATED,compresslevel=8) as out:
    out.writestr('Halapid/Halapid.html',offline)
    for path in files:
        out.write(root/path, 'Halapid/'+path.as_posix())
with ZipFile(target) as archive:
    assert archive.testzip() is None
    assert archive.read('Halapid/Halapid.html') == offline
    for path in files:
        assert archive.read('Halapid/'+path.as_posix()) == (root/path).read_bytes()
print(f'OK · {len(files)+1} files · {target.name} · {target.stat().st_size:,} bytes')
