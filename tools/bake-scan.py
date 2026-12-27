#!/usr/bin/env python3
"""把 CC0 掃描材質壓成地面用的一張圖：python3 tools/bake-scan.py 下載資料夾
下載資料夾裡放 代號_diff、_nor_gl、_disp、_rough、_ao（1K jpg）。輸出 src/scan/名稱.webp，由上到下三格：
顏色（除以平均，只留相對的深淺與色偏，實際顏色由星球決定）、坡度 xy 與高低、粗糙度。大片的明暗先攤平，重複貼才看不出來。
出處寫在 src/scan/CREDITS.txt。"""
import sys, pathlib
import numpy as np
from PIL import Image

SRC, OUT = pathlib.Path(sys.argv[1]), pathlib.Path(__file__).resolve().parent.parent / 'src' / 'scan'
SETS = {'grass': ('aerial_grass_rock', .55), 'cliff': ('cliff_side', .8)}


def load(name, mode):
    return np.asarray(Image.open(SRC / f'{name}_1k.jpg').convert(mode), np.float32) / 255


def blur(a, s):
    f = np.exp(-2 * (np.pi * s) ** 2 * (np.fft.fftfreq(a.shape[0])[:, None] ** 2 + np.fft.rfftfreq(a.shape[1])[None] ** 2))
    return np.stack([np.fft.irfft2(np.fft.rfft2(a[..., i]) * f, a.shape[:2]) for i in range(a.shape[2])], -1)


for out, (name, flat) in SETS.items():
    c = load(name + '_diff', 'RGB') ** 2.2
    m = c.mean((0, 1))
    c = c / (m * (1 - flat) + np.maximum(blur(c, 90), 1e-3) * flat)
    c /= c.mean((0, 1))
    c = c.mean(-1, keepdims=True) * .55 + c * .45  # 色偏留一點就好，太重會和星球的顏色打架
    ao = load(name + '_ao', 'L')[..., None]
    c *= .35 + .65 * ao / ao.mean()
    n = load(name + '_nor_gl', 'RGB') * 2 - 1
    s = np.clip(np.stack([-n[..., 0], n[..., 1]], -1) / np.maximum(n[..., 2:], .3), -1, 1) * .5 + .5
    h = load(name + '_disp', 'L')[..., None]
    h = (h - blur(h, 90)) + .5
    lo, hi = np.percentile(h, (1, 99))
    h = np.clip((h - lo) / (hi - lo), 0, 1)
    r = np.repeat(load(name + '_rough', 'L')[..., None], 3, -1)
    im = np.concatenate([np.sqrt(np.clip(c / 3, 0, 1)), np.concatenate([s, h], -1), r], 0)
    p = OUT / f'{out}.webp'
    Image.fromarray((im * 255 + .5).astype(np.uint8)).save(p, quality=82, method=6)
    print(p.name, p.stat().st_size // 1024, 'KB', '平均粗糙', round(float(r.mean()), 2), '平均色', (m ** (1 / 2.2)).round(2))
