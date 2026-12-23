#!/usr/bin/env python3
"""把字體裁切成只含遊戲用到的字，內嵌成 src/vendor/fonts.css。
需要：pip install fonttools brotli，以及兩個原始字體檔（皆為 SIL OFL 授權，可內嵌與裁切）：
  google/fonts 的 ofl/notosanstc、ofl/sofiasansextracondensed
用法：python3 tools/bundle-fonts.py <放字體的資料夾>（檔名 sans.ttf、num.ttf）
介面新增了沒用過的字時，build.mjs 會提醒重跑。"""
import base64, io, pathlib, sys
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
root = pathlib.Path(__file__).resolve().parent.parent; src = pathlib.Path(sys.argv[1])
text = ''.join(p.read_text('utf8') for p in [*sorted((root/'src/js').glob('*.js')), root/'src/index.html'])
import re
text = re.sub(r'/\*[\s\S]*?\*/|// .*', '', text)  # 註解裡的字不會出現在畫面上，與 build.mjs 的檢查一致
chars = {c for c in text if ord(c) >= 0x20} | {chr(c) for c in range(0x20, 0x7f)}
out = ['/* 由 tools/bundle-fonts.py 產生，請勿手動修改。字體授權：SIL Open Font License 1.1（見 OFL.txt） */']
def add(file, family, wght, keep):
    f = TTFont(src/file); f = instantiateVariableFont(f, {'wght': wght}); o = Options(); o.layout_features = ['kern', 'palt', 'tnum', 'lnum']; o.hinting = False; o.desubroutinize = True; o.name_IDs = [0, 1, 2, 13, 14]
    s = Subsetter(o); s.populate(unicodes=[ord(c) for c in keep]); s.subset(f); f.flavor = 'woff2'; b = io.BytesIO(); f.save(b)
    out.append(f"@font-face{{font-family:'{family}';font-display:block;src:url(data:font/woff2;base64,{base64.b64encode(b.getvalue()).decode()}) format('woff2')}}"); print(family, len(b.getvalue())//1024, 'KB')
add('sans.ttf', 'WK Head', 900, chars); add('sans.ttf', 'WK Sans', 500, chars); add('num.ttf', 'WK Num', 700, {c for c in chars if ord(c) < 0x80} | set('×％—−／'))
out.append('/*chars:' + ''.join(sorted(c for c in chars if ord(c) > 0x7f)).replace('*/', '') + '*/')
(root/'src/vendor/fonts.css').write_text('\n'.join(out) + '\n', 'utf8')
