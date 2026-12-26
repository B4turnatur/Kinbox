"""Erzeugt den Startton von Kinbox (startton.mp3): alles gerechnet, keine fremden Aufnahmen. Zwei-Ton-Motiv „Kin–box“: A4 -> D5.

python branding/startton.py startton.wav                (braucht numpy und scipy)
ffmpeg -i startton.wav -c:a libmp3lame -b:a 128k extension/lib/startton.mp3   danach nach server/static/ kopieren
Zeiten (Schlag 1,62 s, Name 2,02 s) stehen auch in intro.js.
"""
import sys, wave
import numpy as np
from scipy.signal import fftconvolve, butter, sosfilt
SR = 48000
N = dict(C=-9, D=-7, E=-5, F=-4, G=-2, A=0, B=2)
def hz(n):                                    # "F#4" -> Hertz
    o = int(n[-1]); s = N[n[0]] + (1 if '#' in n else 0)
    return 440 * 2 ** ((s + 12 * (o - 4)) / 12)

class Mix:
    def __init__(self, sec, seed=7):
        self.n = int(sec * SR); self.dry = np.zeros((self.n, 2)); self.send = np.zeros((self.n, 2)); self.r = np.random.default_rng(seed)
    def add(self, x, t, pan=0., vol=1., wet=.4):
        i = int(t * SR); x = x[:max(0, self.n - i)] * vol
        g = np.array([np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)])
        s = x[:, None] * g if x.ndim == 1 else x
        self.dry[i:i + len(x)] += s; self.send[i:i + len(x)] += s * wet

    def pad(self, notes, t, length, rise, fall, vol, cut0, cut1, wet=.6):
        """warmer Streicher-Teppich: mehrere leicht verstimmte Stimmen, Filter öffnet sich"""
        n = int(length * SR); x = np.arange(n) / SR; out = np.zeros((n, 2))
        env = np.clip(x / rise, 0, 1) ** 1.8 * np.clip((length - x) / fall, 0, 1) ** 1.5
        cut = cut0 * (cut1 / cut0) ** np.clip(x / rise, 0, 1)
        for note in notes:
            f = hz(note)
            for v in range(4):
                d = f * 2 ** ((self.r.uniform(-7, 7)) / 1200); ph0 = self.r.uniform(0, 6.28); vib = .0009 * np.sin(2 * np.pi * self.r.uniform(3.5, 5) * x + ph0)
                ph = 2 * np.pi * d * (x + np.cumsum(vib) / SR); s = np.zeros(n)
                for h in range(1, 11):
                    if h * d > 7000: break
                    s += np.sin(h * ph + self.r.uniform(0, 6.28)) / h / (1 + (h * d / cut) ** 2.2)
                p = self.r.uniform(-.8, .8)
                out += (s * env)[:, None] * [np.sqrt((1 - p) / 2), np.sqrt((1 + p) / 2)]
        self.add(out / (len(notes) * 2.2), t, vol=vol, wet=wet)

    def felt(self, note, t, vol, pan=0., bright=1., wet=.55):
        """weiches Filz-Klavier"""
        f = hz(note); n = int(3.2 * SR); x = np.arange(n) / SR; s = np.zeros(n)
        for h in range(1, 10):
            fh = h * f * np.sqrt(1 + .00035 * h * h)
            if fh > 9000: break
            tau = 1.25 * (220 / f) ** .35 / h ** .75
            s += h ** (-1.3 / bright) * np.exp(-x / tau) * (np.sin(2 * np.pi * fh * x) + .5 * np.sin(2 * np.pi * fh * 1.0007 * x + 1))
        s *= 1 - np.exp(-x / .0035)
        k = self.r.standard_normal(int(.05 * SR)) * np.exp(-np.arange(int(.05 * SR)) / SR / .009)
        s[:len(k)] += .12 * sosfilt(butter(2, 900, 'low', fs=SR, output='sos'), k)
        s *= np.clip((3.2 - x) / .4, 0, 1)
        self.add(s, t, pan, vol, wet)

    def glass(self, note, t, vol, pan=0.):
        """feiner Glanz obendrauf"""
        f = hz(note); n = int(3 * SR); x = np.arange(n) / SR
        s = sum(a * np.exp(-x / d) * np.sin(2 * np.pi * f * m * x) for m, a, d in ((1, 1, .9), (2.003, .35, .55), (3.01, .12, .3), (5.4, .04, .12)))
        self.add(s * (1 - np.exp(-x / .012)), t, pan, vol, .9)

    def boom(self, t, vol, deep='D1', len_=1.5):
        """tiefer, weicher Schlag: Grundton mit etwas Obertönen, damit man ihn auch auf kleinen Lautsprechern hört"""
        n = int(3.4 * SR); x = np.arange(n) / SR; f0 = hz(deep)
        def low(f, tau, drop): return np.sin(2 * np.pi * (f * x + f * drop * .05 * (1 - np.exp(-x / .05)))) * np.exp(-x / tau)
        s = .55 * low(f0, len_, .9) + 1.0 * low(2 * f0, len_ * .62, .8) + .28 * low(3 * f0, len_ * .4, .5) + .16 * low(4 * f0, len_ * .33, .3)
        s = np.tanh(1.5 * s) / 1.3 * (1 - np.exp(-x / .004)) * np.clip((3.4 - x) / .5, 0, 1)
        m = int(.5 * SR); y = np.arange(m) / SR
        skin = sosfilt(butter(2, [60, 420], 'band', fs=SR, output='sos'), self.r.standard_normal(m)) * np.exp(-y / .07)
        s[:m] += .9 * skin
        self.add(s, t, 0, vol, .32)

    def rise(self, t0, t1, vol, lo=300, hi=5200):
        """Luftzug, der auf den Schlag zuläuft"""
        n = int((t1 - t0) * SR); x = np.linspace(0, 1, n); out = np.zeros((n, 2)); blk = 960
        for c in range(2):
            w = self.r.standard_normal(n + blk); acc = np.zeros(n + 2 * blk); win = np.hanning(2 * blk)
            for i in range(0, n - blk, blk):
                S = np.fft.rfft(w[i:i + 2 * blk][:2 * blk] if i + 2 * blk <= len(w) else np.pad(w[i:], (0, i + 2 * blk - len(w)))); fr = np.fft.rfftfreq(2 * blk, 1 / SR)
                fc = lo * (hi / lo) ** (i / n); S *= np.exp(-(np.log2(np.maximum(fr, 1) / fc) / .9) ** 2)
                acc[i:i + 2 * blk] += np.fft.irfft(S) * win
            out[:, c] = acc[:n]
        out /= np.abs(out).max(); self.add(out * (x ** 3)[:, None] * np.clip((1 - x) / .02, 0, 1)[:, None], t0, vol=vol, wet=.35)

    def master(self, path, level=-15.5, room=.95, fade=.8):
        n = int(3.2 * SR); x = np.arange(n) / SR; wet = np.zeros_like(self.dry)
        for c in range(2):                    # Saal: abklingendes Rauschen, hohe Töne verklingen früher
            ir = np.zeros(n)
            for lo, hi, tau in ((90, 500, room), (500, 2000, room * .8), (2000, 6500, room * .45)):
                ir += sosfilt(butter(2, [lo, hi], 'band', fs=SR, output='sos'), self.r.standard_normal(n)) * np.exp(-x / tau)
            ir *= np.clip(x / .012, 0, 1); ir = np.concatenate([np.zeros(int(.018 * SR)), ir]); ir /= np.sqrt((ir ** 2).sum())
            wet[:, c] = fftconvolve(self.send[:, c], ir)[:self.n]
        y = self.dry + .8 * wet
        y = sosfilt(butter(2, 26, 'high', fs=SR, output='sos'), y, axis=0)
        k = int(.4 * SR); p = np.convolve((y ** 2).mean(1), np.ones(k) / k, 'same').max()
        y *= 10 ** (level / 20) / np.sqrt(p)
        y = np.tanh(y * 1.05) / 1.05                                       # Spitzen weich abfangen
        t = np.arange(self.n) / SR; y *= np.clip((self.n / SR - t) / fade, 0, 1)[:, None] ** 1.4
        y *= min(1, .89 / np.abs(y).max())
        w = wave.open(path, 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((y * 32767 + self.r.uniform(-.5, .5, y.shape)).astype('<i2').tobytes()); w.close()

def landing(m, H, gap, size):
    """Schlag + Schlussakkord D-Dur mit None (offen, warm) und das Motiv: Logo A4, Name D5"""
    m.boom(H, 1.18 * size)
    m.pad(['D3', 'A3', 'D4', 'F#4', 'E4'], H - .03, 3.6, .09, 3.1, .3 * size, 2100, 2100)
    for note, p in (('D3', -.25), ('A3', .2), ('F#4', -.1)): m.felt(note, H, .16, p)
    m.felt('A4', H, .2, -.12, 1.1); m.glass('A5', H + .01, .035, -.3)
    m.felt('D5', H + gap, .23, .12, 1.1); m.glass('D6', H + gap + .01, .045, .3); m.glass('A6', H + gap + .09, .014, -.4)

def mittel(path):
    m = Mix(5.4); H = 1.62
    m.pad(['B2', 'F#3', 'D4', 'A4'], 0, 1.15, .8, .4, .19, 450, 1900)
    m.pad(['G2', 'D3', 'B3', 'F#4'], .75, H - .75 + .12, H - .75, .14, .31, 700, 4600)
    for note, t, v, p in (('F#4', .05, .13, -.45), ('D4', .45, .14, .4), ('A4', .78, .17, -.3), ('B3', 1.04, .18, .3), ('F#4', 1.24, .21, -.2), ('G4', 1.38, .22, .2), ('B4', 1.5, .22, -.1)): m.felt(note, t, v * .62, p)
    m.rise(.5, H, .15); landing(m, H, .4, 1.05); m.master(path)

if __name__ == '__main__': mittel(sys.argv[1])
