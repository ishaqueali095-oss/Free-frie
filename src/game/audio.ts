import { clamp } from './math';
import { WEAPONS } from './weapons';

export interface ListenerRef {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export const Aud = {
  ctx: null as AudioContext | null,
  out: null as GainNode | null,
  nbuf: null as AudioBuffer | null,
  busy: 0,
  engT: 0,
  muted: false,

  init(): void {
    if (this.ctx) return;
    try {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 6;
      this.out = this.ctx.createGain();
      this.out.gain.value = this.muted ? 0 : 0.78;
      this.out.connect(comp);
      comp.connect(this.ctx.destination);
      const n = (this.ctx.sampleRate * 1.2) | 0;
      this.nbuf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
      const d = this.nbuf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    } catch {
      this.ctx = null;
    }
  },

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.out && this.ctx) {
      this.out.gain.setValueAtTime(m ? 0 : 0.78, this.ctx.currentTime);
    }
  },

  resume(): void {
    if (this.ctx && this.ctx.state !== 'running') {
      this.ctx.resume().catch(() => {});
    }
  },

  dest(pan: number): AudioNode {
    const c = this.ctx!;
    if (c.createStereoPanner && pan) {
      const p = c.createStereoPanner();
      p.pan.value = clamp(pan, -1, 1);
      p.connect(this.out!);
      return p;
    }
    return this.out!;
  },

  noise(
    dur: number,
    lp: number,
    hp: number,
    vol: number,
    pan = 0,
    delay = 0,
    lpEnd?: number,
  ): void {
    const c = this.ctx;
    if (!c || !this.nbuf || this.muted || this.busy > 26) return;
    this.busy++;
    const t = c.currentTime + delay;
    const s = c.createBufferSource();
    s.buffer = this.nbuf;
    s.loop = true;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(Math.max(80, lp), t);
    f.frequency.exponentialRampToValueAtTime(Math.max(60, lpEnd || lp * 0.35), t + dur);
    const h = c.createBiquadFilter();
    h.type = 'highpass';
    h.frequency.value = hp;
    const g = c.createGain();
    g.gain.setValueAtTime(Math.max(0.001, vol), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f);
    f.connect(h);
    h.connect(g);
    g.connect(this.dest(pan));
    s.start(t, Math.random());
    s.stop(t + dur + 0.05);
    s.onended = () => {
      this.busy = Math.max(0, this.busy - 1);
    };
  },

  tone(
    f0: number,
    f1: number,
    dur: number,
    vol: number,
    type: OscillatorType = 'sine',
    pan = 0,
    delay = 0,
  ): void {
    const c = this.ctx;
    if (!c || this.muted || this.busy > 26) return;
    this.busy++;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, f0), t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(Math.max(0.001, vol), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(this.dest(pan));
    o.start(t);
    o.stop(t + dur + 0.05);
    o.onended = () => {
      this.busy = Math.max(0, this.busy - 1);
    };
  },

  gun(k: string, vol = 1, pan = 0, far = 0): void {
    const w = WEAPONS[k] || WEAPONS.ak;
    const a = w.snd || { d: 0.2, lp: 2800, hp: 80, th: 120 };
    const v = vol * (1 - far * 0.5);
    const jitter = 0.94 + Math.random() * 0.12;
    this.noise(a.d, a.lp * (1 - far * 0.6) * jitter, a.hp, 0.85 * v, pan);
    this.tone(a.th * jitter, a.th * 0.3, a.d * 0.9, 0.72 * v, 'sine', pan);
    if (a.sn) this.noise(a.d * 0.5, 5000, 1500, 0.45 * v, pan, 0.02);
  },

  step(vol: number, pan: number): void {
    this.noise(0.07, 900, 120, 0.25 * vol, pan, 0, 300);
  },

  reload(k: string): void {
    const w = WEAPONS[k] || WEAPONS.ak;
    const T = w.reload;
    this.noise(0.05, 3500, 900, 0.45, 0, 0.15);
    this.tone(500, 300, 0.06, 0.26, 'square', 0, 0.18);
    this.noise(0.06, 3000, 800, 0.45, 0, T * 0.55);
    this.tone(700, 500, 0.05, 0.26, 'square', 0, T * 0.57);
    this.noise(0.08, 2500, 600, 0.55, 0, T * 0.9);
    this.tone(300, 200, 0.08, 0.3, 'square', 0, T * 0.92);
  },

  kill(head: boolean): void {
    this.tone(700, 1400, 0.14, 0.36, 'square');
    this.tone(1400, 2200, 0.2, 0.28, 'triangle', 0, 0.08);
    if (head) this.tone(2600, 3200, 0.15, 0.22, 'sine', 0, 0.16);
  },

  hit(head: boolean): void {
    if (head) {
      this.tone(1800, 1200, 0.12, 0.32, 'triangle');
      this.tone(2600, 2000, 0.1, 0.18, 'sine');
    } else {
      this.tone(1100, 800, 0.06, 0.26, 'triangle');
    }
  },

  hurt(): void {
    this.tone(140, 70, 0.18, 0.55, 'sawtooth');
    this.noise(0.12, 900, 100, 0.42);
  },

  empty(): void {
    this.tone(900, 700, 0.03, 0.22, 'square');
  },

  swap(): void {
    this.noise(0.05, 2500, 700, 0.35);
    this.tone(400, 250, 0.05, 0.18, 'square', 0, 0.05);
  },

  knife(): void {
    this.noise(0.18, 5000, 1500, 0.3, 0, 0, 1200);
  },

  impact(vol: number, pan: number): void {
    this.noise(0.08, 2500, 300, 0.22 * vol, pan, 0, 500);
  },

  round(win: boolean): void {
    const f = win ? [523, 659, 784, 1047] : [392, 330, 262, 196];
    f.forEach((x, i) => this.tone(x, x, 0.22, 0.26, 'triangle', 0, i * 0.12));
  },

  medi(): void {
    // Soft tactical fabric brush as weapon lowers for medkit
    this.noise(0.18, 1800, 420, 0.22, 0, 0, 620);
    this.tone(240, 160, 0.12, 0.14, 'triangle', 0, 0.03);
  },

  medOpen(): void {
    // Crisp plastic/metal latch click & hinged lid pop open
    this.tone(1100, 520, 0.045, 0.24, 'square');
    this.noise(0.06, 3600, 1100, 0.28, 0, 0.01);
    this.tone(360, 480, 0.09, 0.14, 'triangle', 0, 0.05);
  },

  medWrap(): void {
    // Sterile cloth gauze bandage unroll & wrap swish
    this.noise(0.24, 2400, 720, 0.20, 0, 0, 1100);
    this.noise(0.14, 3000, 1200, 0.12, 0, 0.14, 900);
  },

  medClose(): void {
    // Twin latch snap closing case
    this.tone(440, 260, 0.055, 0.20, 'square');
    this.noise(0.05, 3200, 900, 0.25, 0, 0.01);
    this.tone(860, 420, 0.04, 0.16, 'square', 0, 0.06);
  },

  medi2(): void {
    [660, 880, 1320].forEach((f, i) => this.tone(f, f, 0.18, 0.26, 'triangle', 0, i * 0.09));
  },

  streak(n: number): void {
    const lv = clamp(n, 1, 7);
    const root = [392, 440, 494, 554, 622, 698, 784][lv - 1];
    const sc = [0, 4, 7, 12, 16, 19, 24];
    this.noise(0.35, 900, 40, 0.6, 0, 0, 120);
    this.tone(root / 4, root / 8, 0.45, 0.65, 'sine');
    for (let i = 0; i <= Math.min(lv, 5); i++) {
      const f = root * Math.pow(2, sc[i] / 12);
      this.tone(f, f * 1.01, 0.2 + 0.03 * i, 0.22, 'square', 0, 0.05 + i * 0.07);
      this.tone(f * 2, f * 2, 0.18, 0.1, 'triangle', 0, 0.05 + i * 0.07);
    }
  },

  engine(spd: number): void {
    const f = 48 + Math.min(spd, 35) * 3.4;
    this.tone(f, f * 1.02, 0.09, 0.14, 'sawtooth');
    this.noise(0.09, 280 + spd * 25, 40, 0.08);
  },

  chute(): void {
    this.noise(0.45, 1600, 180, 0.5, 0, 0, 400);
    this.tone(240, 120, 0.3, 0.2, 'sine');
  },

  bombBeep(urgent: boolean, vol = 1, pan = 0): void {
    const f = urgent ? 2600 : 2000;
    this.tone(f, f, 0.07, 0.4 * vol, 'square', pan);
  },

  plantS(): void {
    this.tone(900, 900, 0.1, 0.35, 'square');
    this.tone(1200, 1200, 0.1, 0.35, 'square', 0, 0.14);
    this.tone(600, 1800, 0.3, 0.25, 'sawtooth', 0, 0.3);
  },

  defuseS(): void {
    [800, 1000, 1300, 1700, 2200].forEach((f, i) =>
      this.tone(f, f, 0.14, 0.3, 'triangle', 0, i * 0.1),
    );
  },

  boom(): void {
    this.noise(1.2, 1400, 30, 1.2, 0, 0, 70);
    this.tone(100, 28, 1.1, 1.1, 'sine');
    this.noise(0.5, 5000, 500, 0.5, 0, 0.05, 800);
  },

  at(
    fn: (vol: number, pan: number, far: number) => void,
    x: number,
    y: number,
    z: number,
    ref: ListenerRef,
  ): void {
    const dx = x - ref.x;
    const dz = z - ref.z;
    const d = Math.hypot(dx, dz, y - ref.y);
    const vol = clamp(1.15 / (1 + d * 0.055), 0, 1);
    if (vol < 0.03) return;
    const pan = d < 0.5 ? 0 : (dx * Math.cos(ref.yaw) - dz * Math.sin(ref.yaw)) / d;
    fn(vol, pan * 0.9, clamp(d / 110, 0, 1));
  },
};
