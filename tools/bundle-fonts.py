#!/usr/bin/env python3
"""把字體裁切成只含遊戲用到的字，寫成 src/fonts/ 的三個 woff2 與 fonts.css。
需要：pip install fonttools brotli
用法：python3 tools/bundle-fonts.py [放字體的資料夾]
  不給資料夾時，第一次會從 google/fonts 下載兩個原始字體（皆為 SIL OFL 授權，可內嵌與裁切）到 .cache/fonts，之後重用。
  自備的話檔名是 sans.ttf（Noto Sans TC）與 num.ttf（Sofia Sans Extra Condensed）。
介面新增了沒用過的字時，build.mjs 會提醒重跑。"""
import io, pathlib, sys, urllib.request
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
root = pathlib.Path(__file__).resolve().parent.parent; src = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else root/'.cache/fonts'
if len(sys.argv) < 2:
    src.mkdir(parents=True, exist_ok=True)
    for name, path in {'sans.ttf': 'notosanstc/NotoSansTC%5Bwght%5D.ttf', 'num.ttf': 'sofiasansextracondensed/SofiaSansExtraCondensed%5Bwght%5D.ttf'}.items():
        if not (src/name).exists():
            print('下載', name); data = urllib.request.urlopen('https://raw.githubusercontent.com/google/fonts/main/ofl/' + path).read(); (src/name).write_bytes(data)
text = ''.join(p.read_text('utf8') for p in [*(f for d in ('data', 'sim', 'js') for f in sorted((root/'src'/d).glob('*.ts'))), root/'src/index.html'])
import re
text = re.sub(r'/\*[\s\S]*?\*/|// .*', '', text)  # 註解裡的字不會出現在畫面上，與 build.mjs 的檢查一致
chars = {c for c in text if ord(c) >= 0x20} | {chr(c) for c in range(0x20, 0x7f)}
out = ['/* 由 tools/bundle-fonts.py 產生，請勿手動修改。字體授權：SIL Open Font License 1.1（見 OFL.txt） */']
def add(file, family, wght, keep, name):
    f = TTFont(src/file); f = instantiateVariableFont(f, {'wght': wght}); o = Options(); o.layout_features = ['kern', 'palt', 'tnum', 'lnum']; o.hinting = False; o.desubroutinize = True; o.name_IDs = [0, 1, 2, 13, 14]
    s = Subsetter(o); s.populate(unicodes=[ord(c) for c in keep]); s.subset(f); f.flavor = 'woff2'; b = io.BytesIO(); f.save(b)
    (root/'src/fonts'/f'{name}.woff2').write_bytes(b.getvalue()); out.append(f"@font-face{{font-family:'{family}';font-display:block;src:url(./{name}.woff2) format('woff2')}}"); print(family, len(b.getvalue())//1024, 'KB')
add('sans.ttf', 'WK Head', 900, chars, 'head'); add('sans.ttf', 'WK Sans', 500, chars, 'sans'); add('num.ttf', 'WK Num', 700, {c for c in chars if ord(c) < 0x80} | set('×％—−／'), 'num')
out.append('/*chars:' + ''.join(sorted(c for c in chars if ord(c) > 0x7f)).replace('*/', '') + '*/')
(root/'src/fonts/fonts.css').write_text('\n'.join(out) + '\n', 'utf8', newline='\n')
