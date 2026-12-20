export interface GameSettings {
  mode: number; // 1 = Battle Royale, 0 = Bomb Defusal
  diff: number; // 0..3
  squad: number; // 3, 4, 5
  gfx: number; // 0..3
  sens: number; // 1..10
  assist: number; // 0..10
  aimassist: number; // 0 or 1
  invy: number; // 0 or 1
  primary: string;
  primary2: string;
  secondary: string;
  side: number; // 0 = CT, 1 = T
  name: string;
}

export const DEFAULT_SETTINGS: GameSettings = {
  mode: 1,
  diff: 1,
  squad: 4,
  gfx: 3,
  sens: 5,
  assist: 4,
  aimassist: 1,
  invy: 0,
  primary: 'ak',
  primary2: 'smg',
  secondary: 'usp',
  side: 0,
  name: 'Soldier',
};

export const SETTINGS_KEY = 'szSettings';
export const XP_KEY = 'szXP';
export const TOUCH_LAYOUT_KEY = 'szTouchLayoutV2';

export function loadSettings(): GameSettings {
  const s = { ...DEFAULT_SETTINGS };
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<GameSettings>;
      for (const k of Object.keys(s) as (keyof GameSettings)[]) {
        if (k in parsed && parsed[k] !== undefined) {
          (s as Record<string, unknown>)[k] = parsed[k];
        }
      }
    }
  } catch {
    // ignore storage errors
  }
  return s;
}

export function saveSettings(s: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    // ignore storage errors
  }
}

export function loadXP(): number {
  try {
    return Number(localStorage.getItem(XP_KEY)) || 0;
  } catch {
    return 0;
  }
}

export function saveXP(xp: number): void {
  try {
    localStorage.setItem(XP_KEY, String(Math.max(0, Math.floor(xp))));
  } catch {
    // ignore storage errors
  }
}

export type TouchBtnId =
  | 'fire'
  | 'fireL'
  | 'scope'
  | 'optic'
  | 'jump'
  | 'crouch'
  | 'reload'
  | 'run'
  | 'med'
  | 'act'
  | 'slots';

export interface TouchBtnLayout {
  x: number; // viewport % (0..100) center X
  y: number; // viewport % (0..100) center Y
  s: number; // scale % (60..160)
}

export interface TouchLayoutState {
  opacity: number; // 0.25..1
  preset: 'default' | 'thumbs' | 'claw3' | 'claw4' | 'custom';
  btns: Record<TouchBtnId, TouchBtnLayout>;
}

export const TOUCH_BTN_LABELS: Record<TouchBtnId, string> = {
  fire: 'Fire',
  fireL: 'Fire L',
  scope: 'Scope',
  optic: 'Optic',
  jump: 'Jump',
  crouch: 'Crouch',
  reload: 'Reload',
  run: 'Run',
  med: 'Medkit',
  act: 'Use / Exit',
  slots: 'Weapons',
};

export const TOUCH_PRESETS: Record<Exclude<TouchLayoutState['preset'], 'custom'>, Record<TouchBtnId, TouchBtnLayout>> = {
  default: {
    fire: { x: 89, y: 71, s: 108 },
    fireL: { x: 10, y: 40, s: 90 },
    scope: { x: 89, y: 47, s: 100 },
    optic: { x: 79, y: 45, s: 92 },
    jump: { x: 77, y: 78, s: 96 },
    crouch: { x: 77, y: 61, s: 88 },
    reload: { x: 70, y: 69, s: 82 },
    run: { x: 10, y: 58, s: 94 },
    med: { x: 10, y: 75, s: 88 },
    act: { x: 50, y: 68, s: 102 },
    slots: { x: 50, y: 92, s: 94 },
  },
  thumbs: {
    fire: { x: 90, y: 74, s: 112 },
    fireL: { x: 10, y: 42, s: 82 },
    scope: { x: 88, y: 52, s: 102 },
    optic: { x: 78, y: 51, s: 92 },
    jump: { x: 78, y: 78, s: 98 },
    crouch: { x: 71, y: 63, s: 86 },
    reload: { x: 69, y: 73, s: 82 },
    run: { x: 10, y: 61, s: 92 },
    med: { x: 10, y: 77, s: 88 },
    act: { x: 50, y: 70, s: 100 },
    slots: { x: 50, y: 92, s: 92 },
  },
  claw3: {
    fire: { x: 11, y: 31, s: 110 },
    fireL: { x: 89, y: 72, s: 92 },
    scope: { x: 88, y: 46, s: 104 },
    optic: { x: 78, y: 45, s: 92 },
    jump: { x: 80, y: 76, s: 98 },
    crouch: { x: 78, y: 60, s: 92 },
    reload: { x: 71, y: 69, s: 84 },
    run: { x: 10, y: 54, s: 96 },
    med: { x: 10, y: 71, s: 90 },
    act: { x: 50, y: 69, s: 102 },
    slots: { x: 50, y: 92, s: 94 },
  },
  claw4: {
    fire: { x: 10, y: 30, s: 108 },
    fireL: { x: 90, y: 72, s: 88 },
    scope: { x: 89, y: 29, s: 106 },
    optic: { x: 81, y: 40, s: 92 },
    jump: { x: 81, y: 58, s: 96 },
    crouch: { x: 89, y: 50, s: 90 },
    reload: { x: 72, y: 70, s: 86 },
    run: { x: 10, y: 53, s: 96 },
    med: { x: 10, y: 71, s: 90 },
    act: { x: 50, y: 69, s: 100 },
    slots: { x: 50, y: 92, s: 94 },
  },
};

export function clampBtnLayout(b: TouchBtnLayout): TouchBtnLayout {
  return {
    x: Math.max(4, Math.min(96, Math.round(b.x * 10) / 10)),
    y: Math.max(8, Math.min(95, Math.round(b.y * 10) / 10)),
    s: Math.max(60, Math.min(160, Math.round(b.s))),
  };
}

export function clonePreset(preset: Exclude<TouchLayoutState['preset'], 'custom'>): TouchLayoutState {
  const src = TOUCH_PRESETS[preset];
  const btns = {} as Record<TouchBtnId, TouchBtnLayout>;
  for (const k of Object.keys(src) as TouchBtnId[]) {
    btns[k] = { ...src[k] };
  }
  return { opacity: 0.9, preset, btns };
}

export function loadTouchLayout(): TouchLayoutState {
  const base = clonePreset('default');
  try {
    const raw = localStorage.getItem(TOUCH_LAYOUT_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<TouchLayoutState>;
      if (typeof p.opacity === 'number') {
        base.opacity = Math.max(0.25, Math.min(1, p.opacity));
      }
      if (p.preset) base.preset = p.preset;
      if (p.btns && typeof p.btns === 'object') {
        for (const k of Object.keys(base.btns) as TouchBtnId[]) {
          const item = p.btns[k];
          if (item && typeof item.x === 'number' && typeof item.y === 'number' && typeof item.s === 'number') {
            base.btns[k] = clampBtnLayout(item);
          }
        }
      }
    }
  } catch {
    // ignore
  }
  return base;
}

export function saveTouchLayout(l: TouchLayoutState): void {
  try {
    localStorage.setItem(TOUCH_LAYOUT_KEY, JSON.stringify(l));
  } catch {
    // ignore
  }
}
