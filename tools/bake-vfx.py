"""特效工廠的原料：用流體模擬算出兩張貼圖，存進 src/vfx/。平常不必跑，要換素材才跑（需要 numpy scipy numba pillow，約十分鐘）。
用法：python3 tools/bake-vfx.py [flow|blast]

flow.webp   可以無縫接續的紋理：R 被亂流拉長的細絲、G 雲團、B 分岔的亮脈
blast.webp  一次噴發的連續畫面，8×8 格：前四列從側面看（下緣是地面）、後四列從正上方看，各 32 格
            R 熱、G 濃度、B 太陽從右上方照到多少。真正的顏色由 plasma.frag 決定，所以同一份可以燒成任何顏色"""
import sys, time
from pathlib import Path
import numpy as np
import scipy.fft as sf
from scipy.ndimage import gaussian_filter, zoom
from numba import njit, prange
from PIL import Image

OUT = Path(__file__).resolve().parent.parent / 'src' / 'vfx'
rng = np.random.default_rng(7)
norm = lambda a, lo=1, hi=99: np.clip((a - np.percentile(a, lo)) / (np.percentile(a, hi) - np.percentile(a, lo)), 0, 1)


# ───────── 平面、上下左右都接得起來的亂流 ─────────
@njit(parallel=True, fastmath=True, cache=True)
def adv2(q, u, v, dt):
    n, m = q.shape
    o = np.empty_like(q)
    for i in prange(n):
        for j in range(m):
            y, x = i - dt * v[i, j], j - dt * u[i, j]
            a, b = int(np.floor(y)), int(np.floor(x))
            f, g = y - a, x - b
            # 三次內插：線條才不會越流越糊
            wy = (f * (-0.5 + f * (1 - 0.5 * f)), 1 + f * f * (-2.5 + 1.5 * f), f * (0.5 + f * (2 - 1.5 * f)), f * f * (-0.5 + 0.5 * f))
            wx = (g * (-0.5 + g * (1 - 0.5 * g)), 1 + g * g * (-2.5 + 1.5 * g), g * (0.5 + g * (2 - 1.5 * g)), g * g * (-0.5 + 0.5 * g))
            s = 0.0
            for k in range(4):
                for l in range(4):
                    s += wy[k] * wx[l] * q[(a - 1 + k) % n, (b - 1 + l) % m]
            o[i, j] = s
    return o


def flow(n=1024):
    ky, kx = np.meshgrid(np.fft.fftfreq(n) * n, np.fft.rfftfreq(n) * n, indexing='ij')
    k = np.hypot(kx, ky)
    k[0, 0] = 1

    def spec(p, lo=1, hi=400, ax=1.0, ay=1.0):
        q = np.hypot(kx * ax, ky * ay)
        q[0, 0] = 1
        a = np.where((q >= lo) & (q < hi), q ** -p, 0) * np.exp(2j * np.pi * rng.random(k.shape))
        f = sf.irfft2(a, s=(n, n))
        return (f / f.std()).astype(np.float32)

    w = sf.rfft2(spec(1.2, 3, 24))
    dye, vein = spec(1.1, 3, 40), spec(1.3, 2, 14)
    for i in range(230):
        psi = w / (k * k)
        u, v = (sf.irfft2(1j * 2 * np.pi * ky * psi, s=(n, n)), sf.irfft2(-1j * 2 * np.pi * kx * psi, s=(n, n)))
        s = 2.2 / max(np.abs(u).max(), np.abs(v).max())
        u, v = (u * s).astype(np.float32), (v * s).astype(np.float32)
        # 橫向再帶一點剪切，細絲才會順著流向拉長；用正弦才接得起來
        u += 1.5 * np.sin(np.arange(n) / n * 2 * np.pi * 3)[:, None].astype(np.float32)
        w = sf.rfft2(adv2(sf.irfft2(w, s=(n, n)).astype(np.float32), u, v, 1.0)) * np.exp(-(k / 300) ** 4)
        dye = adv2(dye, u, v, 1.0) + 0.012 * spec(1.0, 8, 60)
        if i < 60:
            vein = adv2(vein, u, v, 1.0)
    fine = dye - gaussian_filter(dye, 14, mode='wrap')
    R = norm(gaussian_filter(fine, 0.6, mode='wrap'), 3, 99.5) ** 1.15
    G = norm(spec(1.75, 2, 300) + 0.35 * dye / dye.std(), 1, 99)
    B = norm(np.exp(-np.abs(vein / vein.std() + 0.12 * spec(1.5, 6, 200)) * 13), 1, 99.8)
    return np.stack([R, G, B], -1)


# ───────── 立體的噴發 ─────────
@njit(parallel=True, fastmath=True, cache=True)
def adv3(qs, V, dt, damp):
    c, nz, ny, nx = qs.shape
    o = np.empty_like(qs)
    for z in prange(nz):
        for y in range(ny):
            for x in range(nx):
                a = min(max(z - dt * V[2, z, y, x], 0.0), nz - 1.001)
                b = min(max(y - dt * V[1, z, y, x], 0.0), ny - 1.001)
                d = min(max(x - dt * V[0, z, y, x], 0.0), nx - 1.001)
                i, j, k = int(a), int(b), int(d)
                f, g, h = a - i, b - j, d - k
                for m in range(c):
                    q = qs[m]
                    p = (q[i, j, k] * (1 - h) + q[i, j, k + 1] * h) * (1 - g) + (q[i, j + 1, k] * (1 - h) + q[i, j + 1, k + 1] * h) * g
                    r = (q[i + 1, j, k] * (1 - h) + q[i + 1, j, k + 1] * h) * (1 - g) + (q[i + 1, j + 1, k] * (1 - h) + q[i + 1, j + 1, k + 1] * h) * g
                    o[m, z, y, x] = (p * (1 - f) + r * f) * damp[m]
    return o


@njit(parallel=True, fastmath=True, cache=True)
def curlup(V, eps, dt):
    """渦度加強：把模擬會抹掉的小漩渦補回去"""
    _, nz, ny, nx = V.shape
    W = np.zeros((3, nz, ny, nx), np.float32)
    M = np.zeros((nz, ny, nx), np.float32)
    for z in prange(1, nz - 1):
        for y in range(1, ny - 1):
            for x in range(1, nx - 1):
                W[0, z, y, x] = 0.5 * (V[2, z, y + 1, x] - V[2, z, y - 1, x] - V[1, z + 1, y, x] + V[1, z - 1, y, x])
                W[1, z, y, x] = 0.5 * (V[0, z + 1, y, x] - V[0, z - 1, y, x] - V[2, z, y, x + 1] + V[2, z, y, x - 1])
                W[2, z, y, x] = 0.5 * (V[1, z, y, x + 1] - V[1, z, y, x - 1] - V[0, z, y + 1, x] + V[0, z, y - 1, x])
                M[z, y, x] = np.sqrt(W[0, z, y, x] ** 2 + W[1, z, y, x] ** 2 + W[2, z, y, x] ** 2)
    for z in prange(2, nz - 2):
        for y in range(2, ny - 2):
            for x in range(2, nx - 2):
                a, b, c = M[z, y, x + 1] - M[z, y, x - 1], M[z, y + 1, x] - M[z, y - 1, x], M[z + 1, y, x] - M[z - 1, y, x]
                l = eps * dt / (np.sqrt(a * a + b * b + c * c) + 1e-5)
                V[0, z, y, x] += l * (b * W[2, z, y, x] - c * W[1, z, y, x])
                V[1, z, y, x] += l * (c * W[0, z, y, x] - a * W[2, z, y, x])
                V[2, z, y, x] += l * (a * W[1, z, y, x] - b * W[0, z, y, x])


def blast(n=176, frames=32, cell=192):
    nz, u = n, n / 160  # u：所有長度與速度的單位，換解析度時長相差不多
    z, y, x = np.meshgrid(np.arange(nz), np.arange(n) - n / 2 + 0.5, np.arange(n) - n / 2 + 0.5, indexing='ij')
    z, y, x = (a.astype(np.float32) for a in (z, y, x))
    r = np.sqrt(x * x + y * y)
    kz, ky, kx = np.meshgrid(sf.fftfreq(nz) * 2 * np.pi, sf.fftfreq(n) * 2 * np.pi, sf.rfftfreq(n) * 2 * np.pi, indexing='ij')
    kz, ky, kx = (a.astype(np.float32) for a in (kz, ky, kx))
    k2 = kx * kx + ky * ky + kz * kz
    k2[0, 0, 0] = 1
    noise = lambda s: (lambda a: (a / a.std()).astype(np.float32))(gaussian_filter(rng.standard_normal((nz, n, n)).astype(np.float32), s * u, mode='wrap'))
    lump, grit = noise(4) + 0.7 * noise(2), noise(1.3)
    V, Q = np.zeros((3, nz, n, n), np.float32), np.zeros((2, nz, n, n), np.float32)  # Q：熱、煙
    # 往四面八方炸開的碎塊噴流：方向、粗細、力道、噴多久都不同，才不會像一朵蘑菇
    jets, J = [], 22
    for i in range(J):
        a, e = (i + rng.uniform(-0.35, 0.35)) * 2.39996, ((i + 0.5) / J) ** 0.7 * 1.36
        d = np.float32([np.cos(a) * np.sin(e), np.sin(a) * np.sin(e), np.cos(e)])
        l = x * d[0] + y * d[1] + z * d[2]
        w = rng.uniform(1.5, 3.4) * u
        m = np.exp(-(np.maximum(r * r + z * z - l * l, 0)) / (w * w)) * np.exp(-(((l - 6 * u) / (6 * u)) ** 2)) * (l > 0)
        jets.append((d, m.astype(np.float32), rng.uniform(9, 19) * (1.2 - 0.42 * e) * u, rng.uniform(0.03, 0.12)))
    edge = np.clip((n / 2 - 2 - np.maximum(abs(x), abs(y))) / (10 * u), 0, 1) * np.clip((nz - 2 - z) / (10 * u), 0, 1)
    # 開頭變化快，格子排密一點；後面煙慢慢散，隔久一點才記一格
    total = 120
    keep = {int(round(3 + (total - 4) * (f / (frames - 1)) ** 1.55)) for f in range(frames)}
    while len(keep) < frames:
        keep.add(max(keep) - len(keep) if max(keep) - len(keep) not in keep else min(set(range(3, total)) - keep))
    out = []
    for i in range(total):
        t = i / total
        g = np.exp(-((t / 0.075) ** 2))
        src = g * np.exp(-((r / (6 * u)) ** 2) - (z / (6 * u)) ** 2) * np.clip(1 + 0.6 * lump, 0, 3)
        skirt = g * np.exp(-((r / (11 * u)) ** 2) - (z / (3 * u)) ** 2) * np.clip(1 + 0.7 * lump, 0, 3)
        heat, soot = src * 1.5, src * 0.8 + skirt * 0.8
        for d, m, v, T in jets:
            k = np.exp(-((t / T) ** 2)) * m * np.clip(0.75 + 0.8 * grit, 0, 2.5)
            heat += k * 1.1
            soot += k * 0.9
            f = np.minimum(k, 1)
            for c in range(3):
                V[c] += f * (d[c] * v - V[c]) * 0.8
        Q[0] = np.maximum(Q[0], np.clip(heat, 0, 1.6))
        Q[1] = np.maximum(Q[1], np.clip(soot, 0, 1.3))
        V[0] += skirt * 2.2 * u * x / (r + 2)
        V[1] += skirt * 2.2 * u * y / (r + 2)
        V += 0.35 * u * np.exp(-((t / 0.35) ** 2)) * np.stack([np.roll(lump, 31, 0), np.roll(lump, 57, 1), np.roll(lump, 23, 2)]) * np.minimum(Q[1], 0.5)
        curlup(V, 0.55 * u, 1.0)
        F = [sf.rfftn(c, workers=4) for c in V]
        div = (kx * F[0] + ky * F[1] + kz * F[2]) / k2 * (1 - 0.45 * g)  # 剛炸開時留一點膨脹
        V = np.stack([sf.irfftn(f - k * div, s=(nz, n, n), workers=4) for f, k in zip(F, (kx, ky, kz))]).astype(np.float32)
        V[2] = np.where(z < 1, 0, V[2])
        for c in range(2):
            V[c] -= (V[c] * Q[1]).sum() / max(Q[1].sum(), 1)  # 不要整團歪向一邊
        V *= np.minimum(1, 18 * u / np.maximum(np.sqrt((V * V).sum(0)), 1e-3)) * edge
        V = adv3(V, V, 1.0, np.float32([0.982] * 3))
        # 來回各走一次，把內插抹掉的細節補回來
        one = np.float32([1, 1])
        a = adv3(Q, V, 1.0, one)
        Q = np.maximum(a + np.clip(0.5 * (Q - adv3(a, -V, 1.0, one)), -0.35 * a, 0.35 * a), 0)
        Q[0] *= 0.962
        Q[1] = np.maximum(Q[1] * 0.982 - 0.0016, 0)
        Q *= edge
        if i in keep and len(out) < frames:
            out.append([view(Q, a, cell) for a in 'st'])
            print(f'{len(out)}/{frames}', flush=True)
    A = np.zeros((cell * 8, cell * 8, 3), np.float32)
    for v in range(2):
        for f in range(frames):
            j, i = divmod(f, 8)
            A[(v * 4 + j) * cell:(v * 4 + j + 1) * cell, i * cell:(i + 1) * cell] = out[f][v]
    return A


def view(Q, a, cell):
    """把立體的煙從一個方向疊成平面。s 側面、t 正上方"""
    # 太陽從右上方來：沿著光走過多少煙，就暗多少
    q, K = Q[1], 0.055 * 160 / Q.shape[-1]
    if a == 's':
        L = 0.5 * np.cumsum(q[:, :, ::-1], 2)[:, :, ::-1] + 0.5 * np.cumsum(q[::-1], 0)[::-1]
        q, h, L = (np.moveaxis(b, 1, 0)[:, ::-1] for b in (q, Q[0], L))
    else:
        L = 0.7 * np.cumsum(q[:, :, ::-1], 2)[:, :, ::-1] + 0.3 * np.cumsum(q[::-1], 0)[::-1]
        q, h, L = (b[::-1] for b in (q, Q[0], L))
    T = np.exp(-K * (np.cumsum(q, 0) - q))
    w = T * q * K
    D = 1 - np.exp(-K * q.sum(0))
    H = (T * h * np.sqrt(np.clip(h, 0, 2))).sum(0) * K * 1.5
    S = (w * np.exp(-0.6 * K * L)).sum(0) / np.maximum(w.sum(0), 1e-3)
    im = np.stack([1 - np.exp(-1.1 * H), D, S], -1)
    # 邊緣一定要歸零，否則看得到方框
    e = np.linspace(-1, 1, im.shape[0])
    f = np.clip((1 - np.abs(e)) / 0.08, 0, 1)
    k = f[None] * (np.where(e < 0, f, 1) if a == 's' else f)[:, None]
    im[..., :2] *= k[..., None]
    return np.clip(zoom(im, (cell / im.shape[0], cell / im.shape[1], 1), order=3), 0, 1)


if __name__ == '__main__':
    OUT.mkdir(exist_ok=True)
    for name, make, q in (('flow', flow, 82), ('blast', blast, 84)):
        if sys.argv[1:] and name not in sys.argv[1:]:
            continue
        t = time.time()
        im = Image.fromarray((make(*map(int, sys.argv[2:3])) * 255 + 0.5).astype(np.uint8))
        im.save(OUT / f'{name}.webp', quality=q, method=6, use_sharp_yuv=True)
        print(name, im.size, f'{(OUT / f"{name}.webp").stat().st_size // 1024} KB，{time.time() - t:.0f} 秒')
