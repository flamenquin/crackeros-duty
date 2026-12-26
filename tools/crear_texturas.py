#!/usr/bin/env python3
"""Genera las texturas realistas del juego (originales, sin costuras) en assets/tex/.
Uso: python3 tools/crear_texturas.py assets/tex [nombre…]
Por cada material salen dos WebP: <n>_c = color y <n>_n = relieve (R,G = pendiente · B = rugosidad)."""
import sys, os, zlib
import numpy as np
from PIL import Image
Q = 1024
V, U = np.mgrid[0:Q, 0:Q] / Q

def ruido(rng, a, b, exp=1.0, ex=1.0, ey=1.0):
    """ruido periódico 0..1 con frecuencias entre a y b ciclos por textura; ex/ey lo estiran"""
    f = np.fft.fftfreq(Q) * Q
    r = np.hypot(f[None, :] * ex, f[:, None] * ey)
    m = np.where((r >= a) & (r <= b), 1 / np.maximum(r, 1) ** exp, 0)
    n = np.fft.ifft2(np.fft.fft2(rng.standard_normal((Q, Q))) * m).real
    n = (n - n.mean()) / (n.std() + 1e-9)
    return np.clip(n * .2 + .5, 0, 1)

def celdas(rng, n, jit=1.0):
    """Worley periódico: distancia a la 1ª y 2ª semilla (en celdas) e identificador 0..1"""
    px = (rng.random((n, n)) - .5) * jit + .5; py = (rng.random((n, n)) - .5) * jit + .5; idt = rng.random((n, n))
    x, y = U * n, V * n; ix, iy = x.astype(int), y.astype(int)
    d1 = np.full((Q, Q), 9.); d2 = d1.copy(); c = np.zeros((Q, Q))
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            jx, jy = (ix + dx) % n, (iy + dy) % n
            d = np.hypot(ix + dx + px[jy, jx] - x, iy + dy + py[jy, jx] - y)
            m = d < d1
            d2 = np.where(m, d1, np.minimum(d2, d)); c = np.where(m, idt[jy, jx], c); d1 = np.where(m, d, d1)
    return d1, d2, c

def deforma(a, dx, dy):
    yi = ((V + dy) % 1 * Q).astype(int) % Q; xi = ((U + dx) % 1 * Q).astype(int) % Q
    return a[yi, xi]

def suave(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mezcla(a, b, t): t = t[..., None]; return a * (1 - t) + b * t
def rgb(*c): return np.ones((Q, Q, 3)) * np.array(c) / 255
def grietas(rng, n, w, tam):
    """red de grietas finas e irregulares, solo en algunas zonas"""
    _, _, c = celdas(rng, n); wx = (ruido(rng, 2, 40, 1.4) - .5) * tam; wy = (ruido(rng, 2, 40, 1.4) - .5) * tam
    c = deforma(c, wx, wy); e = (np.abs(c - np.roll(c, w, 0)) + np.abs(c - np.roll(c, w, 1))) > 1e-6
    e = e.astype(float); e = (e + np.roll(e, 1, 0) + np.roll(e, 1, 1) + np.roll(e, -1, 0) + np.roll(e, -1, 1)) / 5
    return e

def asfalto(r):
    d1, d2, c = celdas(r, 150); big = ruido(r, 1, 6, 1); med = ruido(r, 6, 40, 1); fin = ruido(r, 100, 500, 0)
    ar = suave(.62, .2, d1)
    g = .22 + .13 * (c - .35) * ar + (fin - .5) * .12 + (big - .5) * .10 + (med - .5) * .07
    g = np.where((c > .93) & (d1 < .42), g + .16, g)
    gr = grietas(r, 4, 2, .12) * suave(.42, .62, ruido(r, 1, 5, 1))
    man = suave(.68, .82, ruido(r, 2, 9, 1.2)); g = g * (1 - .6 * gr) * (1 - .28 * man)
    col = g[..., None] * np.array([1.0, 1.0, 1.03]); col = mezcla(col, rgb(116, 104, 86), suave(.62, .8, med) * .18)
    return col, ar * .5 + fin * .3 - gr * 1.6 + big * .3, .92 - .3 * man - .1 * ar * c, 5

def acera(r):
    n = 4; x, y = U * n, V * n; ix, iy = x.astype(int), y.astype(int); idt = r.random((n, n))[iy, ix]
    wob = (ruido(r, 4, 60, 1) - .5) * .05
    e = np.minimum(np.minimum(x % 1, 1 - x % 1), np.minimum(y % 1, 1 - y % 1)) + wob
    jun = suave(.03, .012, e); bis = suave(.012, .055, e)
    big = ruido(r, 1, 8, 1); med = ruido(r, 8, 60, .8); fin = ruido(r, 120, 500, 0); d1, _, c = celdas(r, 110)
    por = ((c > .82) & (d1 < .3)).astype(float)
    g = .60 + (idt - .5) * .10 + (big - .5) * .16 + (med - .5) * .12 + (fin - .5) * .11 - por * .12
    gr = grietas(r, 3, 2, .1) * (idt > .62); g *= 1 - .5 * gr
    col = g[..., None] * np.array([1.0, .975, .93]); suc = suave(.55, .8, ruido(r, 3, 30, 1.1)) * .35 + suave(.12, .0, e) * .3
    col = mezcla(col, rgb(82, 76, 66), suc); col = mezcla(col, rgb(52, 50, 42), jun * .9)
    ver = jun * suave(.52, .66, ruido(r, 2, 14, 1)); col = mezcla(col, rgb(70, 84, 42), ver * .75)
    return col, bis * 2.2 + (idt - .5) * .5 + med * .5 + fin * .25 - por * .7 - gr * 1.1, .86 + .1 * jun - .06 * big, 5

def hormigon(r):
    big = ruido(r, 1, 7, 1.1); med = ruido(r, 7, 60, 1); fin = ruido(r, 120, 500, 0); cho = ruido(r, 2, 90, 1, 1, 12)
    d1, _, c = celdas(r, 70); por = ((c > .84) & (d1 < .28 * c)).astype(float)
    ta = np.minimum(V * 2 % 1, 1 - V * 2 % 1); jv = np.minimum(U % 1, 1 - U % 1)
    jun = np.maximum(suave(.008, .003, ta), suave(.004, .0015, jv))
    ag = np.zeros((Q, Q))
    for cx in (.25, .75):
        for cy in (.125, .375, .625, .875): ag = np.maximum(ag, suave(.016, .012, np.hypot(U - cx, V - cy)))
    g = .57 + (big - .5) * .2 + (med - .5) * .12 + (fin - .5) * .06 - por * .16 - ag * .2 - jun * .22
    gr = grietas(r, 2, 2, .16) * suave(.45, .6, big); g *= 1 - .45 * gr
    col = g[..., None] * np.array([1.0, .985, .95]); col = mezcla(col, rgb(70, 66, 58), suave(.56, .85, cho) * .24)
    return col, med * .5 + fin * .15 - por * 1.3 - ag * 2 - jun * 2 - gr, .84 + .1 * (med - .5) - .05 * big, 4

def ladrillo(r):
    nx, ny = 8, 24; y = V * ny; iy = y.astype(int); x = U * nx + (iy % 2) * .5; ix = x.astype(int) % nx
    idt = r.random((ny, nx))[iy, ix]; id2 = r.random((ny, nx))[iy, ix]
    wob = (ruido(r, 10, 120, .9) - .5) * .028
    ex = np.minimum(x % 1, 1 - x % 1) * 3 * .98; ey = np.minimum(y % 1, 1 - y % 1)
    e = np.minimum(ex, ey) + wob * 3; lad = suave(.055, .125, e)
    big = ruido(r, 1, 8, 1); med = ruido(r, 10, 80, .8); fin = ruido(r, 150, 500, 0)
    base = mezcla(rgb(150, 74, 54), rgb(112, 50, 40), idt); base = mezcla(base, rgb(172, 104, 74), suave(.8, .95, id2)); base = mezcla(base, rgb(74, 48, 44), suave(.1, .02, id2) * .8)
    base *= (.82 + med * .28 + (fin - .5) * .22 + (big - .5) * .15)[..., None]
    mor = rgb(158, 150, 136) * (.76 + med * .3 + (fin - .5) * .22)[..., None]
    col = mezcla(mor, base, lad); sal = suave(.62, .85, ruido(r, 2, 16, 1)); col = mezcla(col, rgb(196, 188, 176), sal * .2)
    col = mezcla(col, rgb(48, 42, 38), suave(.58, .85, ruido(r, 1, 60, 1, 1, 9)) * .4)
    return col, lad * (1.7 + idt * .5) + med * .6 + fin * .3, .9 - .08 * lad, 4.5

def revoco(r):
    big = ruido(r, 1, 6, 1); med = ruido(r, 8, 60, .7); gra = ruido(r, 60, 260, .2); fin = ruido(r, 200, 500, 0); cho = ruido(r, 2, 80, 1, 1, 14)
    des = suave(.845, .857, ruido(r, 2, 40, 1.25))
    g = .82 + (big - .5) * .14 + (med - .5) * .08 + (gra - .5) * .1 + (fin - .5) * .05
    col = g[..., None] * np.array([1.0, .985, .95]); col = mezcla(col, rgb(120, 110, 94), suave(.56, .9, cho) * .36)
    col = mezcla(col, rgb(138, 126, 110) * (.75 + gra * .5)[..., None], des)
    gr = grietas(r, 3, 2, .14) * suave(.48, .6, ruido(r, 1, 6, 1)); col *= (1 - .42 * gr)[..., None]
    return col, gra * .9 + med * .5 - des * 1.8 - gr * .9, .93 - .04 * big, 3.5

def yeso(r):
    """pared interior pintada, limpia"""
    big = ruido(r, 1, 6, 1); med = ruido(r, 8, 60, .7); gra = ruido(r, 60, 260, .2); fin = ruido(r, 200, 500, 0); gr = grietas(r, 1, 2, .1) * suave(.58, .7, ruido(r, 1, 6, 1))
    g = (.84 + (big - .5) * .08 + (med - .5) * .05 + (gra - .5) * .05 + (fin - .5) * .03) * (1 - .22 * gr); return g[..., None] * np.array([1., .985, .955]), gra * .7 + med * .5 - gr * .5, .9 - .04 * big, 2.5

def tejado(r):
    ny, nx = 8, 10; y = V * ny; iy = y.astype(int); fy = y % 1; x = U * nx + (iy % 2) * .5; ix = x.astype(int) % nx; fx = x % 1
    idt = r.random((ny, nx))[iy, ix]; med = ruido(r, 8, 70, .8); fin = ruido(r, 120, 500, 0); big = ruido(r, 1, 7, 1)
    cur = np.sin(np.pi * fx) ** .6; lab = suave(.0, .1, fy) * suave(1, .97, fy)
    g = (.62 + .22 * (idt - .5) + .2 * (med - .5) + .12 * (fin - .5)) * (.55 + .45 * cur) * (.55 + .45 * lab)
    col = g[..., None] * np.array([1.0, .97, .93]); col = mezcla(col, rgb(84, 92, 58), suave(.6, .8, ruido(r, 2, 30, 1)) * .45)
    return col, cur * 3.2 + fy * 2.2 + med * .3 + fin * .2, .9 - .05 * big, 5

def madera(r):
    n = 6; y = V * n; iy = y.astype(int); fy = y % 1; idt = r.random(n)[iy]; off = r.random(n)[iy]
    vet = ruido(r, 4, 420, .6, 14, 1)
    vet = deforma(vet, off, (ruido(r, 1, 6, 1.4) - .5) * .02); med = ruido(r, 4, 40, 1, 4, 1); fin = ruido(r, 150, 500, 0, 5, 1)
    jun = suave(.035, .012, np.minimum(fy, 1 - fy)); tope = suave(.0035, .0015, np.abs((U + off) % 1 - .5))
    nud = np.zeros((Q, Q))
    for _ in range(9):
        cx, cy, s = r.random(), (r.integers(n) + .3 + .4 * r.random()) / n, .010 + .012 * r.random()
        dx = (U - cx + .5) % 1 - .5; dy = (V - cy + .5) % 1 - .5; d = np.hypot(dx / 1.8, dy); nud = np.maximum(nud, suave(s, s * .4, d) + .35 * suave(s * 2.4, s, d))
    g = .56 + (idt - .5) * .2 + (vet - .5) * .42 + (med - .5) * .15 + (fin - .5) * .12
    col = g[..., None] * np.array([1.0, .78, .55]); col *= (1 - .55 * np.clip(nud, 0, 1))[..., None]
    col = mezcla(col, rgb(116, 108, 98) * (.6 + vet * .7)[..., None], suave(.5, .8, ruido(r, 1, 10, 1)) * .45); col *= (1 - .75 * np.maximum(jun, tope))[..., None]
    return col, vet * 1.3 - np.maximum(jun, tope) * 3 + (idt - .5) * .6 - nud * .4, .82 + .1 * (vet - .5), 3.5

def parque(r):
    n = 10; y = V * n; iy = y.astype(int); fy = y % 1; k = 2; off = r.random(n)[iy]; x = (U + off) % 1 * k; ix = x.astype(int); fx = x % 1
    idt = r.random((n, k))[iy, ix]; vet = deforma(ruido(r, 4, 420, .6, 16, 1), idt, idt * .3); fin = ruido(r, 150, 500, 0, 6, 1); big = ruido(r, 1, 8, 1)
    jun = np.maximum(suave(.035, .012, np.minimum(fy, 1 - fy)), suave(.006, .002, np.minimum(fx, 1 - fx)))
    g = .55 + (idt - .5) * .2 + (vet - .5) * .3 + (fin - .5) * .06; col = g[..., None] * np.array([1.0, .72, .46]); col = mezcla(col, rgb(96, 78, 60), suave(.55, .8, big) * .35)
    col *= (1 - .7 * jun)[..., None]
    return col, vet * .5 - jun * 2.4, .52 + .2 * (big - .5) + .3 * jun, 2.5

def metal(r):
    """chapa pintada en gris claro (se tiñe en el juego) con arañazos, desconchones y óxido"""
    big = ruido(r, 1, 7, 1); med = ruido(r, 8, 70, .8); fin = ruido(r, 150, 500, 0); base = ruido(r, 2, 60, 1.15); cho = ruido(r, 2, 80, 1, 1, 14)
    ox = suave(.86, .89, base + (fin - .5) * .05); hal = suave(.74, .88, base); ara = np.zeros((Q, Q))
    for _ in range(70):
        x0, y0, a, L = r.random(), r.random(), r.normal(0, .5), .03 + .12 * r.random(); t = np.linspace(0, L, int(L * Q * 1.5))
        ara[((y0 + t * np.sin(a)) % 1 * Q).astype(int) % Q, ((x0 + t * np.cos(a)) % 1 * Q).astype(int) % Q] = r.random()
    g = .74 + (big - .5) * .14 + (med - .5) * .06 + (fin - .5) * .04 + ara * .16; col = np.repeat(g[..., None], 3, 2)
    col = mezcla(col, rgb(112, 74, 46), hal * .35); col = mezcla(col, rgb(96, 74, 58), suave(.6, .9, cho) * .25)
    col = mezcla(col, mezcla(rgb(120, 62, 30), rgb(66, 36, 24), med) * (.7 + fin * .6)[..., None], ox)
    return col, -ox * 1.2 + ox * fin * 2 + med * .25 - ara * .4, .48 + .42 * ox + .15 * hal + .1 * (big - .5), 2.5

def lona(r):
    """saco terrero / tejido"""
    n = 96; h1 = np.abs(np.sin(U * n * np.pi)); h2 = np.abs(np.sin(V * n * np.pi))
    chk = ((U * n).astype(int) + (V * n).astype(int)) % 2; te = np.where(chk == 1, h1, h2)
    big = ruido(r, 1, 8, 1); med = ruido(r, 6, 60, .9); fin = ruido(r, 150, 500, 0)
    g = .56 + (te - .5) * .16 + (big - .5) * .16 + (med - .5) * .2 + (fin - .5) * .08
    col = g[..., None] * np.array([1.0, .9, .7]); col = mezcla(col, rgb(92, 78, 54), suave(.55, .85, big) * .4)
    return col, te * .4 + med * 2.2, .96 + 0 * g, 5

def cesped(r):
    """césped visto desde arriba: miles de briznas dibujadas"""
    from PIL import ImageDraw
    S = Q * 2; im = Image.new('RGB', (S, S), (38, 46, 22)); hm = Image.new('L', (S, S), 20); d, dh = ImageDraw.Draw(im), ImageDraw.Draw(hm); N = 34000
    big = ruido(r, 1, 6, 1); sec = ruido(r, 2, 14, 1)
    for i in range(N):
        x, y, a, L = r.random() * S, r.random() * S, r.random() * 6.283, 18 + 34 * r.random(); t = i / N; b = big[int(y / 2) % Q, int(x / 2) % Q]; s = sec[int(y / 2) % Q, int(x / 2) % Q]
        k = (.45 + .6 * t) * (.8 + .4 * b) * (.85 + .3 * r.random()); c0 = np.array([92, 116, 46]) if r.random() > suave(.5, .85, s) * .7 + .06 else np.array([158, 142, 84]); c = tuple(int(v) for v in np.clip(c0 * k, 0, 255)); h = int(40 + 200 * t)
        x2, y2 = x + np.cos(a) * L, y + np.sin(a) * L
        for ox in ((0,) if L < x < S - L else (0, S, -S)):
            for oy in ((0,) if L < y < S - L else (0, S, -S)): d.line((x + ox, y + oy, x2 + ox, y2 + oy), c, 4); dh.line((x + ox, y + oy, x2 + ox, y2 + oy), h, 4)
    col = np.asarray(im.resize((Q, Q), Image.LANCZOS)) / 255.; h = np.asarray(hm.resize((Q, Q), Image.LANCZOS)) / 255.
    return col, h * 1.6, .95 + 0 * h, 3.5

def tierra(r):
    d1, d2, c = celdas(r, 60); e1, _, c2 = celdas(r, 140); big = ruido(r, 1, 7, 1); med = ruido(r, 7, 60, 1); fin = ruido(r, 100, 500, 0)
    pie = suave(.36, .2, d1) * (c > .72); pi2 = suave(.4, .2, e1) * (c2 > .7)
    g = .42 + (big - .5) * .18 + (med - .5) * .22 + (fin - .5) * .2; col = g[..., None] * np.array([1.0, .84, .64]); pc = rgb(112, 101, 86) * (.55 + .6 * c)[..., None]
    col = mezcla(col, pc, np.maximum(pie * .9, pi2 * .5)); return col, pie * 1.6 + pi2 * .8 + med * 1.4 + fin * .5, .96 + 0 * g, 5

def fachada(r):
    """un módulo de 3×3,2 m de bloque lejano: revoco, ventana hundida, alféizar y cortinas (se repite 2×2 con variaciones)"""
    c0, h0, ro, _ = revoco(np.random.default_rng(77)); col = c0 * 1.0; h = h0 * .35; rug = ro.copy(); med = ruido(r, 4, 60, 1)
    for j in range(2):
        for i in range(2):
            x = U * 2 - i; y = V * 2 - j; de = (x >= 0) & (x < 1) & (y >= 0) & (y < 1); w = de & (x > .24) & (x < .76) & (y > .2) & (y < .74)
            mar = w & ~((x > .275) & (x < .725) & (y > .235) & (y < .705)); par = w & ((np.abs(x - .5) < .014) | (np.abs(y - .37) < .010)); vid = w & ~mar & ~par
            cor = vid & ((x < .275 + .12 * r.random() + .04) | (x > .725 - .12 * r.random() - .04)); per = vid & (y < .235 + .4 * r.random() * (r.random() < .6))
            cie = .10 + .16 * suave(.7, .2, y) + .08 * (med - .5); col = np.where(vid[..., None], cie[..., None] * np.array([.85, 1., 1.15]), col)
            col = np.where(cor[..., None], (.42 + .1 * np.sin(x * 190))[..., None] * np.array([1, .95, .85]) * .8, col); col = np.where(per[..., None], (.5 + .06 * np.sign(np.sin(y * 260)))[..., None] * np.array([1, .97, .9]) * .8, col)
            col = np.where((mar | par)[..., None], np.array([.78, .77, .74]) * (.85 + .2 * med)[..., None], col); som = w & (y < .2 + .028); col = np.where(som[..., None], col * .45, col)
            alf = de & (x > .215) & (x < .785) & (y > .74) & (y < .772); col = np.where(alf[..., None], np.array([.66, .64, .6]) * (.85 + .25 * med)[..., None], col)
            cho = de & (y > .772) & (x > .22) & (x < .78); col = col * (1 - .22 * cho * suave(.99, .772, y) * ruido(r, 20, 200, .3, 1, 20) * 1.6)[..., None]
            h = np.where(vid, -1.6, h); h = np.where(mar | par, -.9, h); h = np.where(alf, 1.6, h); rug = np.where(vid & ~cor & ~per, .12, rug)
    return col, h * 1.6, rug, 3

def _hojas(r, n, tam, pal, fondo, secas=0):
    """capas de hojas dibujadas de abajo arriba; devuelve color y altura"""
    from PIL import ImageDraw
    S = Q * 2; im = Image.new('RGB', (S, S), fondo); hm = Image.new('L', (S, S), 10); d, dh = ImageDraw.Draw(im), ImageDraw.Draw(hm)
    for i in range(n):
        x, y, a, L = r.random() * S, r.random() * S, r.random() * 6.283, tam * (.7 + .6 * r.random()); t = i / n; c, sn = np.cos(a), np.sin(a); w = L * (.26 + .12 * r.random())
        pt = [(-.5, 0), (-.25, .7), (.05, 1), (.3, .7), (.5, 0), (.3, -.7), (.05, -1), (-.25, -.7)]
        k = (.42 + .65 * t) * (.8 + .4 * r.random()); col = np.array(pal[r.integers(len(pal))]); c1 = tuple(int(v) for v in np.clip(col * k, 0, 255)); c2 = tuple(int(v) for v in np.clip(col * k * 1.25, 0, 255)); h = int(25 + 215 * t)
        for ox in ((0,) if L < x < S - L else (0, S, -S)):
            for oy in ((0,) if L < y < S - L else (0, S, -S)):
                P = [(x + ox + u * L * c - v * w * .5 * sn, y + oy + u * L * sn + v * w * .5 * c) for u, v in pt]
                d.polygon(P, c1); d.polygon(P[:5], c2); d.line((P[0], P[4]), tuple(int(v * .7) for v in c1), 2); dh.polygon(P, h); dh.polygon(P[:5], min(255, h + 14))
    f = lambda q: np.asarray(q.resize((Q, Q), Image.LANCZOS)) / 255.
    return f(im), f(hm)

def hojas(r):
    """follaje en tono neutro (se tiñe en el juego)"""
    col, h = _hojas(r, 9000, 92, [(196, 206, 176), (178, 196, 156), (210, 212, 190), (168, 182, 150)], (52, 58, 44)); big = ruido(r, 1, 6, 1)
    return col * (.85 + .3 * big)[..., None], h * 3, .8 + 0 * h, 4

def hojarasca(r):
    c0, h0, _, _ = tierra(np.random.default_rng(5)); col, h = _hojas(r, 5200, 62, [(136, 92, 48), (112, 72, 38), (152, 116, 62), (92, 62, 38), (110, 104, 58)], (0, 0, 0))
    big = ruido(r, 1, 7, 1); med = ruido(r, 4, 40, 1); m = suave(.36, .52, big * .6 + med * .4) * (h > .06); out = mezcla(c0 * .8, col, m)
    mus = suave(.6, .74, ruido(r, 2, 14, 1)) * .55; out = mezcla(out, rgb(74, 92, 40) * (.6 + med * .8)[..., None], mus)
    return out, h * 2.2 * m + h0 * .4 * (1 - m), .95 + 0 * h, 4

def nieve(r):
    big = ruido(r, 1, 6, 1.5); med = ruido(r, 5, 40, 1.3); fin = ruido(r, 100, 500, 0); d1, _, c = celdas(r, 180); bri = (c > .975) & (d1 < .16)
    g = .9 + (big - .5) * .09 + (med - .5) * .07 + (fin - .5) * .035; col = g[..., None] * np.array([.955, .98, 1.0]); col = np.where(bri[..., None], 1., col)
    return col, big * 3 + med * 3 + fin * .22, .82 - .5 * bri, 4

def arena(r):
    wx = (ruido(r, 1, 7, 1.5) - .5) * .16; ond = .5 + .5 * np.sin((V * 22 + (wx + (ruido(r, 2, 12, 1.4) - .5) * .06) * 22) * 2 * np.pi); ond = ond ** 1.5
    big = ruido(r, 1, 6, 1); med = ruido(r, 8, 60, .9); fin = ruido(r, 140, 500, 0); d1, _, c = celdas(r, 70); pie = suave(.3, .2, d1) * (c > .95); fz = suave(.35, .6, big)
    g = .72 + (ond - .5) * .10 * fz + (big - .5) * .10 + (med - .5) * .07 + (fin - .5) * .16; col = g[..., None] * np.array([1.0, .86, .64]); col = mezcla(col, rgb(120, 98, 74), pie * .8)
    return col, ond * 2.6 * fz + med * .8 + fin * .35 + pie * 1.6, .93 + 0 * g, 4

def luna(r):
    h = np.zeros((Q, Q)); big = ruido(r, 1, 7, 1); med = ruido(r, 6, 60, 1); fin = ruido(r, 100, 500, 0); al = np.zeros((Q, Q))
    for _ in range(120):
        cx, cy, R = r.random(), r.random(), .006 + .055 * r.random() ** 4; d = np.hypot((U - cx + .5) % 1 - .5, (V - cy + .5) % 1 - .5) / R
        h += np.where(d < 1, (d * d - 1) * .9 + .5 * suave(.7, 1, d), .5 * suave(1.7, 1, d)) * min(1, R * 38); al = np.maximum(al, suave(2.2, 1, d) * .35 * (R > .02))
    d1, _, c = celdas(r, 90); pie = suave(.36, .2, d1) * (c > .86)
    g = .52 + (big - .5) * .16 + (med - .5) * .14 + (fin - .5) * .16 + al * .12 + h * .05; col = g[..., None] * np.array([1., .99, .97]); col = mezcla(col, rgb(168, 166, 162) * (.6 + .5 * c)[..., None], pie)
    return col, h * 5 + med * 1.4 + fin * .5 + pie * 1.7, .97 + 0 * g, 4

def roca(r):
    """roca en tono neutro (se tiñe en el juego): estratos, fracturas y líquenes"""
    wx = (ruido(r, 1, 16, 1.4) - .5) * .22; wy = (ruido(r, 1, 16, 1.4) - .5) * .22; d1, d2, c = celdas(r, 6); a = deforma(d2 - d1, wx, wy); c = deforma(c, wx, wy); e1, e2, k2 = celdas(r, 17); b = deforma(e2 - e1, wx * .6, wy * .6); k2 = deforma(k2, wx * .6, wy * .6)
    fr = suave(.07, .0, a); f2 = suave(.09, .0, b) * .5; big = ruido(r, 1, 7, 1); med = ruido(r, 8, 70, .9); fin = ruido(r, 120, 500, 0); est = ruido(r, 2, 60, 1, 1, .16)
    g = .70 + (c - .5) * .10 + (k2 - .5) * .08 + (big - .5) * .14 + (med - .5) * .22 + (fin - .5) * .14 + (est - .5) * .16 - fr * .28 - f2 * .22; col = g[..., None] * np.array([1., .985, .955])
    col = mezcla(col, rgb(196, 194, 160), suave(.68, .8, ruido(r, 3, 40, 1)) * .35); return col, c * 1.8 + k2 * 1.2 + med * 2.2 + est * 1.4 + fin * .4 - fr * 2.6 - f2 * 1.6, .92 - .06 * big, 5

def corteza(r):
    wx = (ruido(r, 1, 14, 1.4) - .5) * .07; b = deforma(ruido(r, 4, 60, .8, 1, 7), wx, 0 * wx); med = ruido(r, 8, 90, .8); fin = ruido(r, 140, 500, 0); sur = suave(.5, .34, b); tr = suave(.6, .75, ruido(r, 6, 50, .8, 5, 1)) * .5
    g = .74 + (b - .5) * .5 + (med - .5) * .2 + (fin - .5) * .14 - sur * .3 - tr * .16; col = g[..., None] * np.array([1., .93, .85]); col = mezcla(col, rgb(150, 164, 112), suave(.66, .8, ruido(r, 2, 18, 1)) * .4)
    return col, b * 5 - sur * 2 - tr * 1.4 + med * 1.4 + fin * .3, .95 + 0 * g, 4

def piedra(r):
    """sillería: hiladas de altura distinta y bloques de largo irregular"""
    hs = np.array([.15, .19, .13, .2, .16, .17]); ys = np.concatenate([[0], np.cumsum(hs)]); ys /= ys[-1]; e = np.ones((Q, Q)); idt = np.zeros((Q, Q)); wob = (ruido(r, 6, 80, 1) - .5) * .012
    for i in range(6):
        f = (V >= ys[i]) & (V < ys[i + 1]); xs = np.sort((np.arange(4) + .5 * r.random(4)) / 4 + r.random()) % 1; xs = np.sort(xs); dx = np.min([np.abs((U - q + .5) % 1 - .5) for q in xs], 0); ix = np.searchsorted(xs, U) % 4; v = r.random(4)
        e = np.where(f, np.minimum(np.minimum(V - ys[i], ys[i + 1] - V), dx), e); idt = np.where(f, v[ix], idt)
    e = e + wob; blo = suave(.004, .013, e); red = suave(.004, .034, e); big = ruido(r, 1, 7, 1); med = ruido(r, 7, 70, .9); fin = ruido(r, 120, 500, 0)
    g = .60 + (idt - .5) * .17 + (big - .5) * .14 + (med - .5) * .24 + (fin - .5) * .12; col = g[..., None] * np.array([1., .965, .9]); col = mezcla(rgb(112, 106, 94) * (.7 + med * .5)[..., None], col, blo)
    col = mezcla(col, rgb(86, 98, 56), suave(.6, .78, ruido(r, 2, 20, 1)) * .4 * (1.3 - blo)); col = mezcla(col, rgb(74, 70, 62), suave(.56, .85, ruido(r, 2, 80, 1, 1, 12)) * .35)
    return col, red * 4 + idt * .8 + med * 2 + fin * .35, .92 - .04 * big, 4.5

def marmol(r):
    n = 4; ix, iy = (U * n).astype(int), (V * n).astype(int); osc = (ix + iy) % 2; off = r.random((n, n)); o = off[iy, ix]; ven = deforma(ruido(r, 1, 40, 1.25), o, o * .7); v = suave(.035, .0, np.abs(ven - .5)); v2 = suave(.016, .0, np.abs(deforma(ven, o * .3 + .2, o) - .47)); big = deforma(ruido(r, 1, 8, 1.2), o, o)
    e = np.minimum(np.minimum(U * n % 1, 1 - U * n % 1), np.minimum(V * n % 1, 1 - V * n % 1)); jun = suave(.012, .005, e); cl = (.86 + (big - .5) * .12 - v * .2 - v2 * .12)[..., None] * np.array([1., .975, .93]); osb = (.26 + (big - .5) * .12 + v * .22 + v2 * .2)[..., None] * np.array([1., .97, .93])
    col = np.where(osc[..., None] == 1, osb, cl) * (1 - .5 * jun)[..., None]; return col, -jun * 1.6 + big * .15, .16 + .5 * jun + .1 * big, 2

def chapa(r):
    """chapa grecada de contenedor en tono neutro (se tiñe en el juego)"""
    p = U * 8 % 1; rib = np.clip(np.abs(p - .5) * 5 - .75, 0, 1); ori = suave(0, .5, rib) * suave(1, .5, rib); big = ruido(r, 1, 7, 1); med = ruido(r, 8, 70, .8); fin = ruido(r, 150, 500, 0); base = ruido(r, 2, 60, 1.15); cho = ruido(r, 2, 80, 1, 1, 12)
    ox = suave(.87, .9, base + ori * .04 + (fin - .5) * .05); hal = suave(.75, .89, base); g = .76 + (rib - .5) * .13 + (big - .5) * .14 + (med - .5) * .07 + (fin - .5) * .04; col = np.repeat(g[..., None], 3, 2)
    col = mezcla(col, rgb(120, 84, 58), np.maximum(hal * .35, suave(.6, .9, cho) * .5)); col = mezcla(col, mezcla(rgb(118, 62, 32), rgb(68, 38, 26), med) * (.7 + fin * .6)[..., None], ox)
    return col, rib * 7 - ox * .8 + ox * fin * 1.6 + med * .3, .5 + .4 * ox + .1 * hal + .1 * (big - .5), 2.2

def losa(r):
    """solera de hormigón: juntas, manchas redondas y fisuras, sin chorretones"""
    big = ruido(r, 1, 7, 1.1); med = ruido(r, 7, 60, 1); fin = ruido(r, 120, 500, 0); man = suave(.62, .78, ruido(r, 2, 24, 1.2)); d1, _, c = celdas(r, 80); por = ((c > .88) & (d1 < .24 * c)).astype(float)
    e = np.minimum(np.minimum(U * 2 % 1, 1 - U * 2 % 1), np.minimum(V * 2 % 1, 1 - V * 2 % 1)); jun = suave(.009, .004, e); gr = grietas(r, 3, 3, .2) * suave(.45, .6, big)
    g = (.56 + (big - .5) * .2 + (med - .5) * .13 + (fin - .5) * .08 - por * .14) * (1 - .4 * gr) * (1 - .5 * jun); col = g[..., None] * np.array([1., .985, .95]); col = mezcla(col, col * .62, man * .6)
    return col, med * .5 + fin * .2 - por - jun * 2.2 - gr, .82 - .22 * man + .08 * (med - .5), 3.5

def alu(r):
    """chapa blanca limpia: paneles con juntas finas y remaches (aviones, estación espacial)"""
    big = ruido(r, 1, 6, 1); med = ruido(r, 8, 80, .8); fin = ruido(r, 150, 500, 0); x, y = U * 2, V * 2; e = np.minimum(np.minimum(x % 1, 1 - x % 1), np.minimum(y % 1, 1 - y % 1)) / 2; jun = suave(.0035, .0015, e)
    px, py = np.abs(U * 32 % 1 - .5), np.abs(V * 32 % 1 - .5); rem = suave(.17, .1, np.hypot(px, py)) * (e > .008) * (e < .026); v = r.random((2, 2))[(V * 2).astype(int) % 2, (U * 2).astype(int) % 2]
    suc = suave(.58, .85, ruido(r, 2, 60, 1, 1, 10)) * .16; g = .80 + (v - .5) * .07 + (big - .5) * .07 + (med - .5) * .04 + (fin - .5) * .02 - jun * .42 - suc - rem * .06; col = g[..., None] * np.array([.985, .995, 1.])
    return col, rem * 1.6 - jun * 2 + big * .3, .4 + .12 * (big - .5) + suc, 2.2

T = dict(asfalto=asfalto, acera=acera, hormigon=hormigon, ladrillo=ladrillo, revoco=revoco, tejado=tejado, madera=madera, parque=parque, metal=metal, lona=lona, cesped=cesped, tierra=tierra, fachada=fachada,
         hojas=hojas, hojarasca=hojarasca, nieve=nieve, arena=arena, luna=luna, roca=roca, corteza=corteza, piedra=piedra, marmol=marmol, chapa=chapa, losa=losa, alu=alu, yeso=yeso)

# ---------- detalle de soldados y armas: seis capas neutras de 512² en una tira (tela, cordura, metal, polímero, piel/cuero, madera) ----------
def d_tela(r):
    a = np.sin(U * 128 * 2 * np.pi); b = np.sin(V * 128 * 2 * np.pi); tr = np.where(((U * 128).astype(int) + (V * 128).astype(int)) % 2 == 0, np.abs(a), np.abs(b)); rip = np.maximum(suave(.93, 1, np.cos(U * 16 * 2 * np.pi)), suave(.93, 1, np.cos(V * 16 * 2 * np.pi)))
    wx = (ruido(r, 1, 9, 1.2) - .5) * .3; ar = 1 - np.abs(deforma(ruido(r, 2, 9, 1, .5, 1.3), wx, wx.T) - .5) * 2; ar = suave(.55, 1, ar); big = ruido(r, 1, 6, 1); med = ruido(r, 6, 50, 1); man = suave(.6, .8, ruido(r, 2, 26, 1.2))
    return .52 + (tr - .6) * .09 + rip * .04 + (ar - .4) * .16 + (big - .5) * .22 + (med - .5) * .14 - man * .14, tr * .5 + rip * .5 + ar * 7 + med * 1.6, .93 - .08 * man, 2.6
def d_cordura(r):
    n = 64; h1 = np.abs(np.sin(U * n * np.pi)); h2 = np.abs(np.sin(V * n * np.pi)); t = np.where(((U * n).astype(int) + (V * n).astype(int)) % 2 == 0, h1 ** .5, h2 ** .5); big = ruido(r, 1, 7, 1); med = ruido(r, 8, 60, .9); des = suave(.6, .85, ruido(r, 3, 40, 1)); pol = ruido(r, 60, 400, .3)
    return .46 + (t - .7) * .24 + (big - .5) * .2 + (med - .5) * .14 + des * .16 + (pol - .5) * .1, t * 1.7 + med * 1.2, .88 - .1 * des, 3
def d_metal(r):
    big = ruido(r, 1, 7, 1); med = ruido(r, 8, 70, .8); fin = ruido(r, 60, 500, .2, 1, .14); hue = suave(.52, .75, ruido(r, 2, 14, 1.2)); ara = np.zeros((Q, Q))
    for i in range(190):
        x0, y0, a, L = r.random(), r.random(), r.normal(0, .35 if i % 3 else 1.2), .02 + .16 * r.random() ** 2; t = np.linspace(0, L, int(L * Q * 1.5)); c = .4 + .6 * r.random()
        for o in (0, 1): ara[((y0 + t * np.sin(a)) * Q + o * (i % 4 == 0)).astype(int) % Q, ((x0 + t * np.cos(a)) * Q).astype(int) % Q] = c
    return .47 + (big - .5) * .16 + (med - .5) * .08 + (fin - .5) * .1 + ara * .34, fin * .35 - ara * .9 + med * .3, .62 + (big - .5) * .3 + (fin - .5) * .16 - .22 * hue + ara * .1, 2
def d_poli(r):
    d1, d2, c = celdas(r, 150); gr = suave(.75, .15, d1); big = ruido(r, 1, 7, 1); med = ruido(r, 8, 60, 1); ara = suave(.72, .8, ruido(r, 4, 160, .7, 1.6, .25)); bri = suave(.55, .75, ruido(r, 2, 12, 1.2))
    return .48 + (gr - .5) * .1 + (big - .5) * .14 + (med - .5) * .08 + ara * .14, gr * 1.1 * (1 - .5 * bri) - ara * .4, .84 - .24 * bri + .06 * ara, 2.6
def d_piel(r):
    d1, d2, c = celdas(r, 70); e = suave(.0, .22, d2 - d1); big = ruido(r, 1, 7, 1); med = ruido(r, 7, 60, 1); fin = ruido(r, 120, 500, 0); pl = 1 - np.abs(ruido(r, 2, 14, 1, 1, .4) - .5) * 2; pl = suave(.8, 1, pl)
    return .5 + (e - .8) * .12 + (big - .5) * .2 + (med - .5) * .16 + (fin - .5) * .05 - pl * .07, e * 1.1 + med * 1.2 - pl * 1.4, .74 + (med - .5) * .2 - .1 * e, 2.4
def d_madera(r):
    wy = (ruido(r, 1, 8, 1.4, 1, .5) - .5) * .12; ve = deforma(ruido(r, 3, 60, .7, 1, .06), 0 * wy, wy); fin = ruido(r, 40, 500, .3, 1, .05); ani = .5 + .5 * np.sin((V + wy * 1.6) * 14 * 2 * np.pi); big = ruido(r, 1, 6, 1); por = suave(.68, .8, fin)
    return .5 + (ve - .5) * .42 + (ani - .5) * .16 + (fin - .5) * .16 + (big - .5) * .12 - por * .14, ve * 1.1 - por * 1.3 + fin * .4, .62 + .2 * por + (big - .5) * .14, 2.2

def detalle(out):
    q = Q // 2; med = lambda a: a.reshape(q, 2, q, 2).mean((1, 3)); L, N = [], []
    for f in (d_tela, d_cordura, d_metal, d_poli, d_piel, d_madera):
        g, h, ro, k = f(np.random.default_rng(zlib.crc32(f.__name__.encode()))); g, h, ro = med(g), med(h), med(ro); g = g - g.mean() + .5
        dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k * .25; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k * .25; l = np.sqrt(dx * dx + dy * dy + 1)
        L.append(g); N.append(np.stack([-dx / l * .5 + .5, -dy / l * .5 + .5, ro], -1))   # sin voltear: G es la pendiente hacia abajo de la imagen
    for s, a in (('c', np.concatenate(L)), ('n', np.concatenate(N))):
        p = f'{out}/detalle_{s}.webp'; Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(p, quality=82, method=5); print(p, os.path.getsize(p) // 1024, 'KB', flush=True)

def main():
    out = sys.argv[1] if len(sys.argv) > 1 else 'assets/tex'; os.makedirs(out, exist_ok=True); tot = 0
    if len(sys.argv) < 3 or 'detalle' in sys.argv[2:]: detalle(out)
    for n in [a for a in sys.argv[2:] if a != 'detalle'] if len(sys.argv) > 2 else T:
        col, h, ro, k = T[n](np.random.default_rng(zlib.crc32(n.encode())))
        # el hueco se oscurece un poco (oclusión) a partir de la propia altura
        F = np.fft.fft2(h); f = np.fft.fftfreq(Q) * Q; bl = np.fft.ifft2(F * np.exp(-(f[None, :] ** 2 + f[:, None] ** 2) / (2 * 40 ** 2))).real
        col = col * np.clip(1 + (h - bl) * .10, .6, 1.15)[..., None]
        dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k * .25; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k * .25
        l = np.sqrt(dx * dx + dy * dy + 1); nm = np.stack([-dx / l * .5 + .5, dy / l * .5 + .5, np.clip(ro, 0, 1)], -1)
        for s, a, q in (('c', col, 80), ('n', nm, 78)):
            p = f'{out}/{n}_{s}.webp'; Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(p, quality=q, method=5); tot += os.path.getsize(p)
        print(n, *(os.path.getsize(f'{out}/{n}_{s}.webp') // 1024 for s in 'cn'), 'KB', flush=True)
    print('total', tot // 1024, 'KB')
if __name__ == '__main__': main()
