# Renders the original soundtrack. python3 music.py <song|all>
import numpy as np, sys, subprocess
from scipy.signal import lfilter, butter, sosfilt, fftconvolve
SR = 44100; rng = np.random.default_rng(7)
f_ = lambda m: 440 * 2 ** ((m - 69) / 12)
def bp(x, lo, hi, o=2): return sosfilt(butter(o, [lo, hi], 'band', fs=SR, output='sos'), x)
def lp(x, f, o=2): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)
def peak(x, f, g, q=1):
    A = 10 ** (g / 40); w = 2 * np.pi * f / SR; a = np.sin(w) / (2 * q); c = np.cos(w); b = np.array([1 + a * A, -2 * c, 1 - a * A]); d = np.array([1 + a / A, -2 * c, 1 - a / A]); return lfilter(b / d[0], d / d[0], x)
T = lambda d: np.arange(int(d * SR)) / SR
def noise(n): return rng.standard_normal(n)
# ---- strings ----
cache = {}
def pluck(m, dur, mute=0, bright=1., seed=0):
    k = (round(m, 2), round(dur, 3), mute, bright, seed)
    if k in cache: return cache[k]
    f = f_(m); n = int((dur + .05) * SR); P = SR / f - .5; N = int(P); fr = P - N; r = np.random.default_rng(int(m * 100) + seed * 977); ex = np.zeros(n); b = r.uniform(-1, 1, N + 1); b = lp(b, min(9000, 2600 + 5200 * bright) if not mute else 1900, 1); pp = max(1, int(N * .13)); b = b - .75 * np.concatenate([np.zeros(pp), b[:-pp]]); ex[:min(n, len(b))] = b[:n]
    g = 10 ** (-3 * (N / SR) / (.24 if mute else 5.5)); a = np.zeros(N + 3); a[0] = 1; s = .5 if not mute else .5; a[N] = -g * s * (1 - fr); a[N + 1] = -g * (s * (1 - fr) + s * fr); a[N + 2] = -g * s * fr; y = lfilter([1], a, ex); e = np.ones(n); rl = int(.03 * SR); e[-rl:] = np.linspace(1, 0, rl); y = y * e; y /= np.abs(y).max() + 1e-6; cache[k] = y; return y
def add(buf, t, x, g=1.):
    i = int(t * SR); L = len(buf)
    if i >= L: i %= L
    n = len(x); m = min(n, L - i); buf[i:i + m] += x[:m] * g
    if n > m: q = min(n - m, L); buf[:q] += x[m:m + q] * g      # wrap tails, so the loop has no seam
def amp(x, gain=22, bite=1.):
    x = hp(x, 95, 1); x = peak(x, 780, 5, .8); x = np.tanh(x * gain * .35 + .12) - np.tanh(.12); x = hp(x, 60, 1); x = np.tanh(x * 4.2); x = peak(x, 115, 4, 1); x = peak(x, 430, -5, .9); x = peak(x, 1650, 3.5 * bite, .9); x = peak(x, 3300, 4 * bite, 1.3); x = lp(x, 4800, 4); return hp(x, 78, 2)
def fx_verb(x, sec=1.4, damp=5200, seed=1):
    r = np.random.default_rng(seed); n = int(sec * SR); out = []
    for c in range(2): ir = r.standard_normal(n) * np.exp(-6.2 * np.arange(n) / n); ir = lp(hp(ir, 220), damp, 1); ir /= np.sqrt((ir ** 2).sum()); y = fftconvolve(x, ir); w = y[:len(x)].copy(); w[:len(y) - len(x)] += y[len(x):]; out.append(w)
    return np.array(out)
def delay(x, t, fb=.36, n=5):
    d = int(t * SR); y = np.zeros((2, len(x)))
    for i in range(1, n): y[i % 2] += np.roll(lp(x, 4200, 1), d * i) * fb ** (i - 1) * .7
    return y
# ---- drums ----
def kick(h=1): t = T(.42); p = 2 * np.pi * np.cumsum(47 + 190 * np.exp(-t * 48) + 40 * np.exp(-t * 12)) / SR; x = np.sin(p) * np.exp(-t * 9.5); x = np.tanh(x * 2.6) * .8; c = hp(noise(len(t)), 2500) * np.exp(-t * 330) * .55 + np.sin(2 * np.pi * 3400 * t) * np.exp(-t * 500) * .4; return (x + c) * h
def snare(h=1): t = T(.38); b = np.sin(2 * np.pi * np.cumsum(188 + 95 * np.exp(-t * 60)) / SR) * np.exp(-t * 21) + .5 * np.sin(2 * np.pi * 331 * t) * np.exp(-t * 30); n = bp(noise(len(t)), 900, 9000, 1) * (np.exp(-t * 17) * .75 + np.exp(-t * 90) * .8); return np.tanh((b * .9 + n * .75) * 2.0) * .62 * h
def hat(op=0, h=1): t = T(.5 if op else .09); m = sum(np.sign(np.sin(2 * np.pi * f * t + i)) for i, f in enumerate([2050, 3210, 3730, 4790, 5390, 6420])) / 6; return hp(m * .7 + noise(len(t)) * .5, 7200, 3) * np.exp(-t * (8 if op else 62)) * .42 * h
def crash(h=1): t = T(2.6); m = sum(np.sin(2 * np.pi * f * t + i * 2) for i, f in enumerate([2130, 3170, 4310, 5230, 6890, 8110, 9730])) / 7; return hp(noise(len(t)) * .8 + m * .6, 3000, 2) * np.exp(-t * 2.3) * .42 * h
def tom(f, h=1): t = T(.5); return np.tanh(np.sin(2 * np.pi * np.cumsum(f + f * .9 * np.exp(-t * 28)) / SR) * np.exp(-t * 7.5) * 1.8 + hp(noise(len(t)), 1500) * np.exp(-t * 150) * .3) * .7 * h
def clap(h=1): t = T(.25); e = sum(np.exp(-np.clip(t - d, 0, 9) * 160) * (t >= d) for d in (0, .011, .023)) * .5 + np.exp(-t * 24) * .5; return bp(noise(len(t)), 900, 5200, 1) * e * .9 * h
def bell(m, d=1.8): t = T(d); f = f_(m); return sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t * k) for r, a, k in [(1, 1, 2.6), (2.01, .5, 3.6), (2.76, .45, 5), (5.4, .25, 9), (8.9, .1, 16)]) * .4
def sleigh(h=1): t = T(.16); return sum(np.sin(2 * np.pi * f * t + i) for i, f in enumerate([5230, 6120, 7010, 8230, 9160])) / 5 * np.exp(-t * 30) * h * .5 + hp(noise(len(t)), 7000) * np.exp(-t * 40) * .12 * h
# ---- lead voices ----
def vib(m, d, slide=0, rate=5.6, depth=.22): t = T(d); return f_(m + depth * np.clip((t - .16) * 5, 0, 1) * np.sin(2 * np.pi * rate * t) - slide * np.exp(-t * 26))
def saw(ph): x = (ph / (2 * np.pi)) % 1; return 2 * x - 1
def voice(kind, m, d):
    t = T(d); n = len(t); env = np.minimum(1, t * 160) * np.minimum(1, (d - t) * 45).clip(0)
    if kind == 'gtr': ph = 2 * np.pi * np.cumsum(vib(m, d, 1.6)) / SR; return (saw(ph) * .55 + saw(ph * 1.003) * .45) * env * (.55 + .45 * np.exp(-t * 2.2))
    if kind == 'organ': f = vib(m, d, 0, 6.4, .12); ph = 2 * np.pi * np.cumsum(f) / SR; return np.tanh(sum(a * np.sin(ph * r) for r, a in [(.5, .6), (1, .8), (1.5, .4), (2, .6), (3, .3), (4, .35)]) * .9) * env * .55
    if kind == 'synth': ph = 2 * np.pi * np.cumsum(vib(m, d, .6)) / SR; x = sum(saw(ph * q) for q in (.994, 1, 1.007)) / 3 + .4 * np.sign(np.sin(ph * .5)); return lp(x, 3600) * env * .7
    if kind == 'brass': ph = 2 * np.pi * np.cumsum(vib(m, d, .5)) / SR; x = saw(ph) + saw(ph * 1.004); return lp(x, 2600) * np.minimum(1, t * 34) * env * .5
    if kind == 'surf': st = .062; x = np.zeros(n + 8000); i = 0
    while i * st < d - .02: p = pluck(m, .12, 0, 1, i % 3); add2(x, i * st, p, .8 + .2 * (i % 2 == 0)); i += 1
    return x[:n] * np.minimum(1, (d - t) * 40)
def add2(b, t, x, g): i = int(t * SR); m = min(len(x), len(b) - i); b[i:i + m] += x[:m] * g if m > 0 else 0
def parse(s): return s.split()
def riff_events(s):  # tokens on 16ths: 5 open chord, 5. palm mute, - hold, _ rest
    ev = []
    for i, k in enumerate(parse(s)):
        if k == '_': ev.append(None)
        elif k == '-':
            j = i - 1
            while j >= 0 and not isinstance(ev[j], list): j -= 1
            if j >= 0: ev[j][3] += 1
            ev.append('-')
        else: ev.append([i, int(k.rstrip('.!')), '.' in k, 1])
    return [e for e in ev if isinstance(e, list)], len(parse(s))
SONGS = {}
def song(name, **k): SONGS[name] = k
D4 = dict
# riffs are semitones above the root. leads: "note:len" in sixteenths, r rests
song('title', bpm=100, root=26, swing=0, lead='gtr',
  A='0 - 0. 0. 3 - 0. 5 - - 0. 0. 6 5 3 - 0 - 0. 0. 3 - 0. 5 - - 8 - 7 - 3 -', B='0 - - - - - 0. 0. 8 - - - - - 7. 7. 3 - - - - - 3. 3. 10 - - - 7 - 5 -',
  L='12:6 15:2 19:4 17:2 15:2 20:6 19:2 15:4 14:4 15:6 17:2 19:4 22:4 24:8 22:4 19:4', K='x..xx...x.x.x...', K2='x.....xxx.....x.', form='iAABBASBB')
song('yard', bpm=138, root=26, swing=0, lead='synth',
  A='0. 0. 0. 3 - 0. 0. 0. 0. 6 - 5 - 0. 3 - 0. 0. 0. 3 - 0. 0. 0. 10 - 8 - 6 - 5 -', B='0 - - - 0. 0. 0. 0. 3 - - - 3. 3. 3. 3. 8 - - - 8. 8. 8. 8. 7 - - - 6 - 5 -',
  L='24:3 27:3 24:2 22:4 19:4 r:2 19:2 22:2 24:2 27:6 24:2 20:3 24:3 27:2 31:8 30:4 29:4 27:8', K='x.xx..x.x.xx..x.', K2='x...x.x.x...x.xx', form='iAABBSAABB', clang=1)
song('square', bpm=152, root=28, swing=0, lead='gtr',
  A='0. 0. 0 - 0. 0. 3 - 0. 0. 2 - 0. 0. -1 - 0. 0. 0 - 0. 0. 3 - 7 - 8 - 7 - 3 2', B='0 - - - - - - - 8 - - - - - - - 5 - - - - - - - 7 - - - 7 - 11 -',
  L='24:4 27:4 31:6 30:2 32:6 31:2 27:8 29:4 32:4 36:6 34:2 35:8 31:4 23:4', K='x.x.x.x.x.x.x.x.', K2='xxxxxxxxxxxxxxxx', form='iAABBSABBB', bells='24 31 27 31 36 31 27 31 24 32 27 32 35 31 26 31', sleigh=1)
song('quarry', bpm=112, root=28, swing=.28, lead='gtr',
  A='0 - - 0. 3 - 0. 5 - 0. 6 5 3 - 0 - 0 - - 0. 3 - 0. 5 - - 10 - 12 - 10 -', B='5 - - 5. 5 - 3 - 5 - - - 8 - 6 - 0 - - 0. 0 - 3 - 0 - - - 10 - 8 -',
  L='24:3 27:1 29:4 30:1 29:3 27:4 24:8 22:3 24:5 29:3 31:1 34:4 36:6 34:2 31:4 29:4 27:8', K='x..x..x.x.x.....', K2='x..x..x.x.x...x.', form='iAABBASBB', clapx=1)
song('marsh', bpm=104, root=31, swing=.32, lead='organ',
  A='0 - 0. _ _ 0. 3 - _ 0. 5 - 6 5 3 - 0 - 0. _ _ 0. 10 - 12 - _ 10 - 7 5 3', B='5 - - 5. _ 5. 8 - 5 - - - 3 - 5 - 0 - - 0. _ 0. 3 - 7 - - 5 - 3 -1 -',
  L='12:2 15:2 17:3 18:1 17:4 15:4 r:2 12:2 15:2 17:2 19:4 22:4 24:6 22:2 19:2 17:2 15:4 17:3 15:1 12:12', K='x.....x.x..x....', K2='x..x..x.x..x..x.', form='iAABBASBB', clapx=1, funk=1)
song('garden', bpm=176, root=28, swing=0, lead='surf',
  A='0 - 0. 0. 0 - 0. 0. 8 - 8. 8. 8 - 8. 8. 5 - 5. 5. 5 - 5. 5. 7 - 7. 7. 7 - 10 11', B='0 - - 0 - - 0 - 3 - - 3 - - 3 - 10 - - 10 - - 10 - 7 - - 7 - - 8 -',
  L='24:4 26:4 27:4 31:4 32:8 31:4 27:4 29:4 27:4 26:4 24:4 23:8 26:4 23:4', K='x.....x.x.x.....', K2='x...x...x...x...', form='iAABBASABB', ride=1)
song('pier', bpm=126, root=29, swing=0, lead='synth',
  A='0. _ 0. 0. _ 0. 0. _ 0 - 1 - _ 0. 0. _ 0. _ 0. 0. _ 0. 0. _ 6 - 5 - 3 - 1 -', B='0 - - - - - 1 - 3 - - - - - 1 - 8 - - - - - 7 - 6 - - - 5 - 3 -',
  L='r:4 12:2 13:2 19:6 18:2 r:2 15:2 13:2 12:2 7:8 r:4 12:2 13:2 20:6 19:2 24:4 22:4 18:4 13:4', K='x..x..x..xx...x.', K2='x...x...x...x...', form='iAABBSABB', break_=1, acid=1)
song('boss', bpm=186, root=25, swing=0, lead='gtr',
  A='0. 0. 0. 0. 1 - 0. 0. 0. 0. 6 - 5 - 1 - 0. 0. 0. 0. 1 - 0. 0. 8 - 7 - 6 - 4 -', B='0 - - - 0. 0. 0. 0. 6 - - - 6. 6. 6. 6. 1 - - - 1. 1. 1. 1. 8 - 7 - 6 - 5 -',
  L='24:2 25:2 28:2 29:2 31:8 30:4 28:4 25:4 24:4 36:4 34:2 32:2 31:4 29:4 28:4 25:4 24:8', K='x.x.x.x.x.x.x.x.', K2='xxxxxxxxxxxxxxxx', form='iAABBSAABB', choir=1)
def render(name):
    S = SONGS[name]; global rng; rng = np.random.default_rng(sum(map(ord, name))); st = 60 / S['bpm'] / 4; form = S['form']; secs = {'i': 2, 'A': 4, 'B': 4, 'S': 4}; bars = sum(secs[c] for c in form); n = int(round(bars * 16 * st * SR)); Z = lambda: np.zeros(n); sw = S['swing']; root = S['root']
    gl, gr, bs, ld, kk, sn, hh, oh, tm, pad, syn = [Z() for _ in range(11)]; at = lambda b, i: (b * 16 + i + (sw if i % 2 else 0)) * st
    kicks = [];
    def K(t, v=1): add(kk, t, kick(v)); kicks.append(t)
    b = 0; seen = {}
    for si, c in enumerate(form):
        L = secs[c]; seen[c] = seen.get(c, 0) + 1; last_ = seen[c] == form.count(c); nxt = form[(si + 1) % len(form)]
        ev, rl = riff_events(S['B'] if c == 'B' else S['A'])
        for bar in range(0, L, 2):
            for (i, s, m, ln) in ev:
                t = at(b + bar, i); d = min(ln * st * .98, 2.4)
                if c == 'S' and bar == 0: # breakdown: half the riff, wide open, bass and drums do the talking
                    if i not in (0, 16): continue
                    m, d = False, st * 14
                if c == 'i' and i >= 16 and False: continue
                quiet = c == 'i' and bar == 0
                notes = [0, 7] if m else [0, 7, 12]
                for buf, sd, jit in ((gl, 1, .0), (gr, 2, .006)):
                    if quiet and buf is gr: continue
                    for q in notes: add(buf, t + jit * rng.random() + (.004 * (q > 0)), pluck(root + 12 + s + q + (sd - 1.5) * .06, d if not m else min(d + .05, .22), int(m), 1, sd), (.62 if m else .5) * rng.uniform(.9, 1.05))
                bd = d if not m else st * .8; x = pluck(root + s, bd, 0, .8, 5) * .8; tt = T(bd + .05); x = x[:len(tt)] + .55 * np.sin(2 * np.pi * f_(root + s) * tt[:len(x)]) * np.minimum(1, (bd + .05 - tt[:len(x)]) * 40); add(bs, t, x, 0 if quiet else 1)
        for bb in range(L):
            B_ = b + bb; fill = bb == L - 1 and c != 'i'; pat = S['K2'] if c == 'B' else S['K']
            if c == 'i' and bb == 0:
                for i in (0, 4, 8, 12): add(hh, at(B_, i), hat(0, 1.2))
                continue
            for i in range(16):
                t = at(B_, i); hv = [1, .45, .75, .5][i % 4]
                if S.get('break_') and c != 'B':
                    if 'x..x..x...x.....'[i] == 'x': K(t, 1)
                    if '....x..x.x..x..x'[i] == 'x': add(sn, t, snare(1 if i in (4, 12) else .45))
                else:
                    if not (fill and i >= 8) and pat[i] == 'x' and not (c == 'S' and bb < 2 and i % 8): K(t, 1 if i % 4 == 0 else .82)
                    bk = (8,) if c == 'S' and bb < 2 else (4, 12)
                    if i in bk and not (fill and i >= 8): add(sn, t, snare(1)); S.get('clapx') and add(sn, t, clap(.7))
                    elif not fill and i in (7, 10, 15) and rng.random() < .35 and c != 'B': add(sn, t, snare(.2))
                if fill and i >= 8:
                    if S['bpm'] > 140 or i % 2 == 0 or i > 12: (add(sn, t, snare(.55 + .05 * (i - 8))) if i < 11 else add(tm, t, tom([190, 150, 118, 92, 74][min(4, i - 11)], 1)))
                    if i in (8, 12): K(t)
                elif c == 'B' or S.get('ride'):
                    if i % 4 == 0 or (i % 2 == 0 and S['bpm'] < 130): add(oh, t, hat(1, .55 * hv + .25))
                    elif S.get('ride') and i % 2 == 0: add(hh, t, hat(0, .8))
                elif i % 2 == 0 or S.get('funk') or S['bpm'] < 120 and i % 4 == 3: add(hh, t, hat(0, hv * rng.uniform(.8, 1.1)))
                if S.get('sleigh') and i % 2 == 0: add(syn, t, sleigh(.7 if i % 4 == 0 else .4), .5)
                if S.get('clang') and c in 'AS' and i in (3, 11): tt = T(.3); add(syn, t, sum(np.sin(2 * np.pi * f * tt) for f in (517, 1163, 1879, 2741)) * np.exp(-tt * 16) * .16)
                if S.get('acid'): s = [0, 0, 12, 0, 1, 0, 0, 13, 0, 12, 0, 0, 10, 0, 7, 1][i]; d = st * .9; tt = T(d); ph = 2 * np.pi * f_(root + 12 + s) * tt; cut = 500 + 1900 * (.5 + .5 * np.sin((B_ * 16 + i) * .11)); x = np.tanh(peak(lp(saw(ph), cut), cut, 15, 3) * 1.6) * np.minimum(1, (d - tt) * 90) * np.exp(-tt * 3); add(syn, t, x, .30)
            if bb == 0: add(oh, at(B_, 0), crash(1)); 
            elif c == 'B' and bb % 2 == 0: add(oh, at(B_, 0), crash(.6))
        if S.get('bells') and c in 'iAS':
            q = [int(v) for v in S['bells'].split()]
            for bb in range(L):
                for i in range(0, 16, 2): add(syn, at(b + bb, i), bell(root + 24 + q[(i // 2 + 8 * (bb % 2)) % 16] , 1.4), .26)
        if S.get('choir') and c in 'BS':
            for bb in range(0, L):
                d = 16 * st; tt = T(d); r0 = [0, 6, 1, 8][bb % 4]; x = sum(saw(2 * np.pi * f_(root + 24 + r0 + q) * (1 + o) * tt) for q in (0, 3, 7, 12) for o in (-.004, .004)); x = bp(x, 380, 1500, 1) + .5 * bp(x, 2300, 2900, 1); add(pad, at(b + bb, 0), x * np.minimum(1, tt * 5) * np.minimum(1, (d - tt) * 6), .07)
        if c == 'B' or c == 'S' and L >= 4 or (c == 'A' and seen[c] > 1 and S['lead'] in ('organ', 'surf')):
            i = 0; off = 0; reps = L // 4 if sum(int(x.split(':')[1]) for x in S['L'].split()) > 32 else L // 2
            for r_ in range(reps):
                up = 12 if (c == 'B' and seen['B'] == form.count('B') and S['lead'] == 'gtr') else 0
                for tok in S['L'].split():
                    p, d = tok.split(':'); d = int(d)
                    if p != 'r' and not (c == 'S' and i < 32): 
                        x = voice(S['lead'], root + 12 + int(p) + up * 0, d * st * .97); add(ld, at(b + i // 16, i % 16), x, .8)
                        if S['lead'] == 'gtr' and seen.get('B', 0) > 1: add(ld, at(b + i // 16, i % 16), voice('gtr', root + 12 + int(p) + (3 if int(p) % 12 in (0, 7, 5, 2) else 4), d * st * .97), .45)
                    i += d
        b += L
    # ---- mix ----
    A = lambda x, g=1: np.array([x, x]) * g
    duck = np.ones(n)
    for t in kicks: i = int(t * SR) % n; m = min(int(.13 * SR), n - i); duck[i:i + m] = np.minimum(duck[i:i + m], 1 - .42 * np.exp(-np.arange(m) / (.045 * SR)))
    aL, aR = amp(gl, 24), amp(gr, 20, .85); G = np.array([aL * .95 + aR * .16, aR * .95 + aL * .16]) * .30
    if name in ('garden',): G *= .8
    B = np.tanh(bs * 1.5); B = lp(B, 210) * 1.0 + np.tanh(hp(bs, 180) * 5) * .16; B = lp(B, 3200) * .56
    if S['lead'] == 'gtr': l = amp(ld, 9, .7) * .34
    elif S['lead'] == 'surf': l = peak(np.tanh(ld * 1.7), 2600, 5) * .55
    else: l = np.tanh(ld * 1.5) * .36
    l = hp(l, 240); LD = A(l) + delay(l, st * 3) * .8 + fx_verb(l, 1.9 if S['lead'] == 'surf' else 1.3) * (.5 if S['lead'] == 'surf' else .22)
    drums = np.array([kk * .95 + sn * .74 + hh * .55 + oh * .62 + tm * .85, kk * .95 + sn * .74 + hh * .78 + oh * .5 + tm * .7]); room = fx_verb(sn * .8 + tm * .7 + kk * .08, .55, 6500, 3) * .30; drums = np.tanh((drums + room) * 1.25) * .9
    sy = A(syn * .55) + fx_verb(syn, 1.6, 7000, 9) * .22 + A(pad) + fx_verb(pad, 2.2, 4000, 8) * .5
    mix = drums + (G + A(B) + LD + sy) * duck
    # glue: slow bus compressor, then a soft ceiling
    e = lp(np.abs(mix).max(0), 12, 1).clip(1e-4); gain = np.minimum(1, (.42 / e) ** .45); mix = mix * gain; mix = np.array([hp(c_, 32) for c_ in mix]); mix = np.array([peak(peak(c_, 62, 2), 9000, 3, .7) for c_ in mix]); mix = np.tanh(mix * 1.55 / (np.percentile(np.abs(mix), 99.7) + 1e-6) * .9); mix *= .89 / np.abs(mix).max()
    out = np.concatenate([mix, mix[:, :int(.3 * SR)]], 1).T; raw = (out * 32767).astype('<i2').tobytes()
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '112k', f'music/{name}.mp3'], input=raw, check=True)
    sp = np.abs(np.fft.rfft(mix.mean(0))) ** 2; fq = np.fft.rfftfreq(n, 1 / SR); tot = sp.sum(); band = lambda a, b_: round(10 * np.log10(sp[(fq >= a) & (fq < b_)].sum() / tot), 1)
    rm = [round(20 * np.log10(np.sqrt((mix[:, int(i * n / 12):int((i + 1) * n / 12)] ** 2).mean()) + 1e-9), 1) for i in range(12)]
    print(name, 'dur', round(n / SR, 4), 'bands<120,500,2k,6k,20k', [band(*q) for q in ((20, 120), (120, 500), (500, 2000), (2000, 6000), (6000, 20000))], 'rms', rm, flush=True)
if __name__ == '__main__':
    for s in (SONGS if sys.argv[1] == 'all' else sys.argv[1].split(',')): render(s)
