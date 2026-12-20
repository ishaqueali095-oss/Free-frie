import { useEffect, useRef, useState } from 'react';
import { Map as MapIcon, Pause, RotateCcw, SlidersHorizontal, Volume2, VolumeX } from 'lucide-react';
import type { HudDomRefs, StrikeZoneEngine } from '../game/engine';
import {
  clampBtnLayout,
  clonePreset,
  TOUCH_BTN_LABELS,
  type TouchBtnId,
  type TouchLayoutState,
} from '../game/settings';

interface GameHudProps {
  engineRef: React.MutableRefObject<StrikeZoneEngine | null>;
  bigMapOpen: boolean;
  muted: boolean;
  activeSlot: number;
  optic: number;
  inVeh: boolean;
  inPlane: boolean;
  inPara: boolean;
  mode: number;
  scoped: boolean;
  scopeLvl: number;
  isSniper: boolean;
  running: boolean;
  touchLayout: TouchLayoutState;
  editMode: boolean;
  onChangeLayout: (next: TouchLayoutState) => void;
  onSaveLayout: (next: TouchLayoutState) => void;
  onCancelEdit: () => void;
  onToggleMap: () => void;
  onPause: () => void;
  onToggleMute: () => void;
  onSwitchSlot: (slot: number) => void;
  onCycleOptic: () => void;
  onToggleScope: () => void;
  onToggleRun: () => void;
  onUseMed: () => void;
}

const PRESET_LABELS: { id: 'default' | 'thumbs' | 'claw3' | 'claw4'; label: string }[] = [
  { id: 'default', label: 'Default' },
  { id: 'thumbs', label: '2-Thumb' },
  { id: 'claw3', label: '3-Claw' },
  { id: 'claw4', label: '4-Claw' },
];

export function GameHud({
  engineRef,
  bigMapOpen,
  muted,
  activeSlot,
  optic,
  inVeh,
  inPlane,
  inPara,
  mode,
  scoped,
  scopeLvl,
  isSniper,
  running,
  touchLayout,
  editMode,
  onChangeLayout,
  onSaveLayout,
  onCancelEdit,
  onToggleMap,
  onPause,
  onToggleMute,
  onSwitchSlot,
  onCycleOptic,
  onToggleScope,
  onToggleRun,
  onUseMed,
}: GameHudProps) {
  const [selectedBtn, setSelectedBtn] = useState<TouchBtnId>('fire');
  const [joyVis, setJoyVis] = useState<{ active: boolean; ox: number; oy: number; kx: number; ky: number }>({
    active: false, ox: 0, oy: 0, kx: 0, ky: 0,
  });

  const refs = useRef<HudDomRefs>({
    radar: null, bigMapC: null, sCT: null, sT: null, sTm: null, alive: null,
    zoneH: null, bombH: null, prompt: null, healBar: null, healWrap: null, healText: null,
    feed: null, xh: null, xt: null, xb: null, xl: null, xr: null, hm: null,
    dmg: null, kn: null, banner: null, sub: null, hp: null, hpVal: null,
    hpBar: null, arVal: null, arBar: null, medVal: null, vehWrap: null,
    vehVal: null, ammoWrap: null, wn: null,
    ammoCur: null, ammoRes: null, hurt: null, zoneV: null,
    flash: null, scope: null, scope1: null, scope2: null, scope4: null,
    scoreBox: null, opticLabel: null, bAct: null, compass: null,
    distSafe: null, pingEl: null,
  });

  useEffect(() => {
    const id = setInterval(() => {
      if (engineRef.current) {
        engineRef.current.hud = refs.current;
        clearInterval(id);
      }
    }, 30);
    return () => clearInterval(id);
  }, [engineRef]);

  const setRef = <K extends keyof HudDomRefs>(key: K) => (el: HudDomRefs[K]) => {
    refs.current[key] = el;
    if (engineRef.current) engineRef.current.hud[key] = el;
  };

  // Touch joystick / look state
  const joyOrigin = useRef<{ x: number; y: number; id: number } | null>(null);
  const lookPos = useRef<{ x: number; y: number; id: number } | null>(null);
  const dragState = useRef<{ id: TouchBtnId; pid: number; startX: number; startY: number; ox: number; oy: number } | null>(null);

  const btnStyle = (id: TouchBtnId, baseW: number, baseH: number, extra?: React.CSSProperties): React.CSSProperties => {
    const cfg = touchLayout.btns[id];
    const scale = cfg.s / 100;
    return {
      left: `${cfg.x}%`,
      top: `${cfg.y}%`,
      width: Math.round(baseW * scale),
      height: Math.round(baseH * scale),
      fontSize: Math.round(Math.max(10, Math.min(18, 12 * scale))),
      opacity: editMode ? 0.96 : touchLayout.opacity,
      ...extra,
    };
  };

  const beginDrag = (id: TouchBtnId) => (e: React.PointerEvent<HTMLElement>) => {
    if (!editMode) return;
    e.preventDefault();
    e.stopPropagation();
    setSelectedBtn(id);
    const cfg = touchLayout.btns[id];
    dragState.current = {
      id,
      pid: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      ox: cfg.x,
      oy: cfg.y,
    };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };

  const moveDrag = (e: React.PointerEvent<HTMLElement>) => {
    if (!editMode || !dragState.current || dragState.current.pid !== e.pointerId) return;
    e.preventDefault();
    const d = dragState.current;
    const dxPct = ((e.clientX - d.startX) / Math.max(1, window.innerWidth)) * 100;
    const dyPct = ((e.clientY - d.startY) / Math.max(1, window.innerHeight)) * 100;
    const nextBtn = clampBtnLayout({ ...touchLayout.btns[d.id], x: d.ox + dxPct, y: d.oy + dyPct });
    onChangeLayout({
      ...touchLayout,
      preset: 'custom',
      btns: { ...touchLayout.btns, [d.id]: nextBtn },
    });
  };

  const endDrag = (e: React.PointerEvent<HTMLElement>) => {
    if (dragState.current && dragState.current.pid === e.pointerId) {
      dragState.current = null;
    }
  };

  const scopeLabel = scoped
    ? isSniper
      ? scopeLvl >= 2 ? '8x' : '4x'
      : `${scopeLvl}x`
    : 'SCOPE';

  const selCfg = touchLayout.btns[selectedBtn];

  return (
    <>
      {/* Vignettes & Scope overlays */}
      <div
        className="fixed inset-0 pointer-events-none"
        style={{ background: 'radial-gradient(ellipse at center, transparent 60%, rgba(0,0,0,0.4) 100%)' }}
      />
      <div
        ref={setRef('hurt')}
        className="fixed inset-0 pointer-events-none opacity-0"
        style={{ background: 'radial-gradient(ellipse at center, transparent 35%, rgba(200,0,0,0.75) 100%)' }}
      />
      <div
        ref={setRef('zoneV')}
        className="fixed inset-0 pointer-events-none opacity-0"
        style={{ background: 'radial-gradient(ellipse at center, transparent 38%, rgba(14,116,255,0.58) 100%)' }}
      />
      <div ref={setRef('flash')} className="fixed inset-0 pointer-events-none bg-white opacity-0" />

      <div id="scope" ref={setRef('scope')}><div className="ring" /><i /></div>
      <div id="scope1" ref={setRef('scope1')}><div className="ring" /></div>
      <div id="scope2" ref={setRef('scope2')}><div className="ring" /></div>
      <div id="scope4" ref={setRef('scope4')}><div className="ring"><b /></div></div>

      {/* Main Mobile HUD overlay */}
      <div className="fixed inset-0 z-10 pointer-events-none">
        {!editMode && (
          <>
            {/* Top-left compact minimap radar */}
            <button
              type="button"
              onClick={onToggleMap}
              aria-label="Toggle tactical map"
              className="absolute left-3 top-2.5 pointer-events-auto rounded-full border-2 border-white/35 bg-black/50 overflow-hidden cursor-pointer"
              style={{ width: 'min(20vh, 118px)', height: 'min(20vh, 118px)' }}
            >
              <canvas ref={setRef('radar')} width={140} height={140} className="w-full h-full block" />
            </button>

            {/* Top-center compact compass & status strip */}
            <div className="absolute left-1/2 top-2 -translate-x-1/2 flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl bg-black/40 border border-white/10">
              <div className="flex items-center gap-2 text-[10px] font-mono-num font-bold tracking-widest text-stone-100 hud-text-shadow">
                <span ref={setRef('compass')}>N · 0°</span>
                <span ref={setRef('pingEl')} className="text-emerald-300" />
              </div>
              <div
                ref={setRef('scoreBox')}
                className="hidden items-stretch font-display font-bold hud-text-shadow"
                style={{ gap: 2 }}
              >
                <div ref={setRef('sCT')} className="px-2.5 py-0.5 bg-black/60 text-sky-400 border-b-2 border-sky-400 text-base font-mono-num">0</div>
                <div ref={setRef('sTm')} className="px-3 py-0.5 bg-black/60 text-white text-sm font-mono-num flex items-center">1:30</div>
                <div ref={setRef('sT')} className="px-2.5 py-0.5 bg-black/60 text-amber-400 border-b-2 border-amber-400 text-base font-mono-num">0</div>
              </div>
              <div ref={setRef('alive')} className="text-[11px] font-display font-bold tracking-widest text-white hud-text-shadow whitespace-nowrap" />
              <div ref={setRef('zoneH')} className="text-[10px] font-display font-bold tracking-wider text-sky-300 hud-text-shadow whitespace-nowrap" />
              <div ref={setRef('distSafe')} className="text-[10px] font-display font-bold tracking-wider text-amber-300 hud-text-shadow whitespace-nowrap" />
              <div ref={setRef('bombH')} className="text-xs font-display font-bold tracking-wider text-amber-400 hud-text-shadow whitespace-nowrap" />
            </div>

            {/* Top-right utility buttons (44px min mobile hit target) */}
            <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5 pointer-events-auto">
              <button
                type="button"
                tabIndex={-1}
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                onClick={(e) => { e.currentTarget.blur(); onToggleMute(); }}
                className="w-10 h-10 flex items-center justify-center rounded-lg border border-white/25 bg-black/50 active:bg-white/20 text-white cursor-pointer"
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                tabIndex={-1}
                aria-label="Open full map"
                onClick={(e) => { e.currentTarget.blur(); onToggleMap(); }}
                className="w-10 h-10 flex items-center justify-center rounded-lg border border-white/25 bg-black/50 active:bg-white/20 text-white cursor-pointer"
              >
                <MapIcon className="w-4 h-4" />
              </button>
              <button
                type="button"
                tabIndex={-1}
                aria-label="Pause game"
                onClick={(e) => { e.currentTarget.blur(); onPause(); }}
                className="w-10 h-10 flex items-center justify-center rounded-lg border border-white/25 bg-black/50 active:bg-white/20 text-white cursor-pointer"
              >
                <Pause className="w-4 h-4" />
              </button>
            </div>

            {/* Killfeed */}
            <div
              ref={setRef('feed')}
              className="absolute right-2.5 top-14 flex flex-col items-end gap-1 text-[11px] font-medium hud-text-shadow [&_div]:bg-black/55 [&_div]:px-2 [&_div]:py-0.5 [&_div]:rounded"
            />

            {/* Center crosshair, hitmarker, damage arcs */}
            <div id="xh" ref={setRef('xh')} className="fixed left-1/2 top-1/2 w-0 h-0 pointer-events-none">
              <i id="xt" ref={setRef('xt')} />
              <i id="xb" ref={setRef('xb')} />
              <i id="xl" ref={setRef('xl')} />
              <i id="xr" ref={setRef('xr')} />
              <i id="xdot" />
            </div>
            <div id="hm" ref={setRef('hm')} className="fixed left-1/2 top-1/2 w-7 h-7 -ml-3.5 -mt-3.5 opacity-0 pointer-events-none" />
            <div id="dmg" ref={setRef('dmg')} className="fixed inset-0 pointer-events-none">
              <i /><i /><i /><i />
            </div>

            {/* Kill popups & center banners */}
            <div ref={setRef('kn')} className="absolute left-1/2 top-[28%] -translate-x-1/2 flex flex-col items-center gap-1 pointer-events-none" />
            <div
              ref={setRef('banner')}
              className="absolute left-0 right-0 top-[20%] text-center font-display font-bold text-2xl md:text-4xl tracking-widest hud-text-shadow opacity-0 transition-opacity duration-200"
            />
            <div
              ref={setRef('sub')}
              className="absolute left-0 right-0 top-[calc(20%+2.5rem)] text-center text-xs md:text-sm font-medium text-stone-100 hud-text-shadow"
            />

            {/* Heal progress bar & context prompt */}
            <div
              ref={setRef('healWrap')}
              className="hidden flex-col gap-1 absolute left-1/2 bottom-36 w-48 -translate-x-1/2 bg-black/75 border border-emerald-400/50 rounded-lg px-2.5 py-1.5 backdrop-blur-sm"
            >
              <div className="flex items-center justify-between text-[10px] font-display font-bold tracking-wider text-emerald-300">
                <span className="flex items-center gap-1.5">
                  <span className="inline-block w-2.5 h-2.5 rounded-sm bg-emerald-400 relative">
                    <span className="absolute inset-x-0.5 top-[4px] h-[2px] bg-black/80" />
                    <span className="absolute inset-y-0.5 left-[4px] w-[2px] bg-black/80" />
                  </span>
                  HEALING
                </span>
                <span ref={setRef('healText')} className="font-mono-num text-white/90">2.4s</span>
              </div>
              <div className="w-full h-1.5 bg-white/15 rounded-full overflow-hidden">
                <div ref={setRef('healBar')} className="h-full bg-emerald-400 w-0 transition-none" />
              </div>
            </div>
            <div
              ref={setRef('prompt')}
              className="absolute left-0 right-0 bottom-28 text-center font-display font-bold text-sm tracking-wider text-amber-300 hud-text-shadow"
            />

            {/* Slim bottom-center vitals & active weapon */}
            <div className="absolute left-1/2 bottom-16 -translate-x-1/2 flex items-center gap-2 whitespace-nowrap">
              <div
                ref={setRef('hp')}
                className="bg-black/60 border border-white/15 px-2.5 py-1 rounded-md text-white hud-text-shadow [&.low]:text-red-400"
              >
                <div className="flex items-baseline gap-1.5">
                  <span className="text-[9px] font-semibold opacity-75">HP</span>
                  <span ref={setRef('hpVal')} className="font-display font-bold text-base font-mono-num leading-none">100</span>
                </div>
                <div className="mt-1 w-14 h-1 bg-white/15 rounded-full overflow-hidden">
                  <div ref={setRef('hpBar')} className="h-full bg-emerald-400 w-full transition-[width] duration-150" />
                </div>
              </div>
              <div className="bg-black/60 border border-white/15 px-2.5 py-1 rounded-md text-sky-300 hud-text-shadow">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-[9px] font-semibold opacity-75">AR</span>
                  <span ref={setRef('arVal')} className="font-display font-bold text-base font-mono-num leading-none">100</span>
                </div>
                <div className="mt-1 w-12 h-1 bg-white/15 rounded-full overflow-hidden">
                  <div ref={setRef('arBar')} className="h-full bg-sky-400 w-full transition-[width] duration-150" />
                </div>
              </div>
              <div
                ref={setRef('vehWrap')}
                className="hidden items-baseline gap-1 bg-black/60 border border-amber-400/40 px-2.5 py-1.5 rounded-md text-amber-300 hud-text-shadow"
              >
                <span ref={setRef('vehVal')} className="font-display font-bold text-sm font-mono-num leading-none">0</span>
              </div>
              <div
                ref={setRef('ammoWrap')}
                className="bg-black/60 border border-white/15 px-2.5 py-1 rounded-md text-white hud-text-shadow [&.low]:text-amber-400 [&.rl]:text-stone-400 flex items-baseline gap-1.5"
              >
                <span ref={setRef('wn')} className="text-[9px] font-semibold opacity-80">AK-47</span>
                <span ref={setRef('ammoCur')} className="font-display font-bold text-base font-mono-num leading-none">30</span>
                <span ref={setRef('ammoRes')} className="text-[10px] opacity-75 font-mono-num">/ 90</span>
              </div>
            </div>
          </>
        )}

        {/* Always-on Mobile Touch Control Layer (also serves as live drag-and-drop Editor) */}
        <div
          id="touch"
          className={`fixed inset-0 ${editMode ? 'pointer-events-auto bg-black/55 z-40' : 'pointer-events-none z-20'}`}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          {!editMode && (
            <>
              {/* Left half dynamic movement joystick zone */}
              <div
                className="absolute left-0 top-1/4 bottom-0 w-1/2 pointer-events-auto touch-none"
                onTouchStart={(e) => {
                  if (e.target !== e.currentTarget) return;
                  const t = e.changedTouches[0];
                  joyOrigin.current = { x: t.clientX, y: t.clientY, id: t.identifier };
                  setJoyVis({ active: true, ox: t.clientX, oy: t.clientY, kx: 0, ky: 0 });
                }}
                onTouchMove={(e) => {
                  if (!joyOrigin.current) return;
                  const t = Array.from(e.changedTouches).find((c) => c.identifier === joyOrigin.current!.id);
                  if (!t) return;
                  const rawX = t.clientX - joyOrigin.current.x;
                  const rawY = t.clientY - joyOrigin.current.y;
                  const dist = Math.hypot(rawX, rawY);
                  const maxR = 48;
                  const clamped = dist > maxR ? maxR / dist : 1;
                  setJoyVis({ active: true, ox: joyOrigin.current.x, oy: joyOrigin.current.y, kx: rawX * clamped, ky: rawY * clamped });
                  engineRef.current?.setTouchMove((rawX * clamped) / maxR, (rawY * clamped) / maxR);
                }}
                onTouchEnd={() => {
                  joyOrigin.current = null;
                  setJoyVis((v) => ({ ...v, active: false, kx: 0, ky: 0 }));
                  engineRef.current?.setTouchMove(0, 0);
                }}
                onTouchCancel={() => {
                  joyOrigin.current = null;
                  setJoyVis((v) => ({ ...v, active: false, kx: 0, ky: 0 }));
                  engineRef.current?.setTouchMove(0, 0);
                }}
              />
              {/* Right half look / aim zone */}
              <div
                className="absolute right-0 top-1/4 bottom-0 w-1/2 pointer-events-auto touch-none"
                onTouchStart={(e) => {
                  if (e.target !== e.currentTarget) return;
                  const t = e.changedTouches[0];
                  lookPos.current = { x: t.clientX, y: t.clientY, id: t.identifier };
                }}
                onTouchMove={(e) => {
                  if (!lookPos.current) return;
                  const t = Array.from(e.changedTouches).find((c) => c.identifier === lookPos.current!.id);
                  if (!t) return;
                  engineRef.current?.addTouchLook(t.clientX - lookPos.current.x, t.clientY - lookPos.current.y);
                  lookPos.current.x = t.clientX;
                  lookPos.current.y = t.clientY;
                }}
                onTouchEnd={() => { lookPos.current = null; }}
                onTouchCancel={() => { lookPos.current = null; }}
              />
              {/* Visual floating joystick knob */}
              {joyVis.active && (
                <div
                  className="pointer-events-none fixed rounded-full border-2 border-white/40 bg-white/10"
                  style={{ width: 96, height: 96, left: joyVis.ox - 48, top: joyVis.oy - 48 }}
                >
                  <div
                    className="absolute left-1/2 top-1/2 w-10 h-10 rounded-full bg-amber-400/80 border border-white"
                    style={{ transform: `translate(calc(-50% + ${joyVis.kx}px), calc(-50% + ${joyVis.ky}px))` }}
                  />
                </div>
              )}
            </>
          )}

          {/* Primary Fire (Right) */}
          <button
            type="button"
            data-testid="btn-fire"
            className={`tbtn z-20 bg-red-600/45 border-red-300/85 ${editMode && selectedBtn === 'fire' ? 'esel' : ''}`}
            style={btnStyle('fire', 72, 72)}
            onPointerDown={editMode ? beginDrag('fire') : (e) => { e.preventDefault(); e.stopPropagation(); engineRef.current?.setTouchFire(true); }}
            onPointerUp={editMode ? endDrag : (e) => { e.preventDefault(); e.stopPropagation(); engineRef.current?.setTouchFire(false); }}
            onPointerCancel={editMode ? endDrag : () => engineRef.current?.setTouchFire(false)}
            onPointerLeave={editMode ? undefined : () => engineRef.current?.setTouchFire(false)}
          >
            FIRE
          </button>

          {/* Secondary Fire (Left claw) */}
          <button
            type="button"
            className={`tbtn z-20 bg-red-600/35 border-red-300/70 ${editMode && selectedBtn === 'fireL' ? 'esel' : ''}`}
            style={btnStyle('fireL', 54, 54)}
            onPointerDown={editMode ? beginDrag('fireL') : (e) => { e.preventDefault(); e.stopPropagation(); engineRef.current?.setTouchFire(true); }}
            onPointerUp={editMode ? endDrag : (e) => { e.preventDefault(); e.stopPropagation(); engineRef.current?.setTouchFire(false); }}
            onPointerCancel={editMode ? endDrag : () => engineRef.current?.setTouchFire(false)}
            onPointerLeave={editMode ? undefined : () => engineRef.current?.setTouchFire(false)}
          >
            FIRE
          </button>

          {/* Scope button */}
          <button
            type="button"
            data-testid="btn-scope"
            className={`tbtn z-20 ${scoped ? 'on' : 'border-sky-300/75 text-sky-100'} ${editMode && selectedBtn === 'scope' ? 'esel' : ''}`}
            style={btnStyle('scope', 56, 56)}
            onPointerDown={editMode ? beginDrag('scope') : (e) => { e.preventDefault(); e.stopPropagation(); onToggleScope(); }}
          >
            {scopeLabel}
          </button>

          {/* Optic switcher (1x / 2x / 4x) */}
          <button
            type="button"
            data-testid="btn-optic"
            className={`tbtn z-20 sq border-sky-400/70 text-sky-200 ${editMode && selectedBtn === 'optic' ? 'esel' : ''}`}
            style={btnStyle('optic', 44, 34)}
            onPointerDown={editMode ? beginDrag('optic') : (e) => { e.preventDefault(); e.stopPropagation(); onCycleOptic(); }}
          >
            <span ref={setRef('opticLabel')}>{optic}x</span>
          </button>

          {/* Jump / Drop / Chute / Brake */}
          <button
            type="button"
            data-testid="btn-jump"
            className={`tbtn z-20 ${editMode && selectedBtn === 'jump' ? 'esel' : ''}`}
            style={btnStyle('jump', 54, 54)}
            onPointerDown={editMode ? beginDrag('jump') : (e) => {
              e.preventDefault();
              e.stopPropagation();
              if (inVeh) engineRef.current?.setTouchBrake(true);
              else engineRef.current?.triggerJump();
            }}
            onPointerUp={editMode ? endDrag : () => { if (inVeh) engineRef.current?.setTouchBrake(false); }}
            onPointerCancel={editMode ? endDrag : () => engineRef.current?.setTouchBrake(false)}
          >
            {inPlane ? 'DROP' : inPara ? 'CHUTE' : inVeh ? 'BRAKE' : 'JUMP'}
          </button>

          {/* Crouch */}
          <button
            type="button"
            className={`tbtn z-20 ${editMode && selectedBtn === 'crouch' ? 'esel' : ''}`}
            style={btnStyle('crouch', 48, 48)}
            onPointerDown={editMode ? beginDrag('crouch') : (e) => { e.preventDefault(); e.stopPropagation(); engineRef.current?.toggleCrouch(); }}
          >
            CRCH
          </button>

          {/* Reload */}
          <button
            type="button"
            className={`tbtn z-20 ${editMode && selectedBtn === 'reload' ? 'esel' : ''}`}
            style={btnStyle('reload', 48, 48)}
            onPointerDown={editMode ? beginDrag('reload') : (e) => { e.preventDefault(); e.stopPropagation(); engineRef.current?.startReload(); }}
          >
            RLD
          </button>

          {/* Sprint / Run */}
          <button
            type="button"
            data-testid="btn-run"
            className={`tbtn z-20 ${running ? 'run-on' : 'border-emerald-400/75 text-emerald-200'} ${editMode && selectedBtn === 'run' ? 'esel' : ''}`}
            style={btnStyle('run', 54, 54)}
            onPointerDown={editMode ? beginDrag('run') : (e) => { e.preventDefault(); e.stopPropagation(); onToggleRun(); }}
          >
            {running ? 'RUN ON' : 'RUN'}
          </button>

          {/* Medkit */}
          <button
            type="button"
            className={`tbtn z-20 sq border-emerald-400/65 text-emerald-200 ${editMode && selectedBtn === 'med' ? 'esel' : ''}`}
            style={btnStyle('med', 52, 40)}
            onPointerDown={editMode ? beginDrag('med') : (e) => { e.preventDefault(); e.stopPropagation(); onUseMed(); }}
          >
            <span className="text-[9px] leading-none">MED</span>
            <span ref={setRef('medVal')} className="text-xs font-mono-num leading-none">2</span>
          </button>

          {/* Context Action button (Open airdrop, loot, drive/exit vehicle, plant/defuse C4) */}
          <button
            ref={setRef('bAct')}
            type="button"
            className={`tbtn z-20 ${editMode ? 'flex' : 'hidden'} bg-amber-500/80 border-amber-200 text-stone-950 ${editMode && selectedBtn === 'act' ? 'esel' : ''}`}
            style={btnStyle('act', 64, 50)}
            onPointerDown={editMode ? beginDrag('act') : (e) => { e.preventDefault(); e.stopPropagation(); engineRef.current?.triggerAct(); }}
          >
            {mode === 1 ? (inVeh ? 'EXIT' : 'USE') : 'C4'}
          </button>

          {/* Weapon Slots strip (1, 2, 3, 4) */}
          <div
            className={`tbtn z-20 sq row bg-black/55 border-white/25 ${editMode && selectedBtn === 'slots' ? 'esel' : ''}`}
            style={btnStyle('slots', 186, 38)}
            onPointerDown={editMode ? beginDrag('slots') : undefined}
          >
            {[1, 2, 3, 4].map((slot) => (
              <button
                key={slot}
                type="button"
                className={`flex-1 h-7 flex items-center justify-center rounded font-mono-num text-xs font-bold border transition-colors ${
                  activeSlot === slot
                    ? 'bg-amber-500 text-stone-950 border-amber-300'
                    : 'bg-black/45 text-stone-200 border-white/20'
                }`}
                onPointerDown={editMode ? undefined : (e) => { e.preventDefault(); e.stopPropagation(); onSwitchSlot(slot); }}
              >
                {slot}
              </button>
            ))}
          </div>

          {/* Floating HUD Layout Editor Toolbar */}
          {editMode && (
            <div className="absolute left-1/2 top-1.5 -translate-x-1/2 z-50 w-[min(94vw,540px)] rounded-xl border border-amber-400/50 bg-stone-950/95 px-3 py-2 shadow-2xl pointer-events-auto">
              <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-300">
                  <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Drag any button · <strong className="text-white">{TOUCH_BTN_LABELS[selectedBtn]}</strong></span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onChangeLayout(clonePreset('default'))}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded border border-white/20 text-stone-200 hover:bg-white/10 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" aria-hidden="true" />
                    Reset
                  </button>
                  <button
                    type="button"
                    onClick={onCancelEdit}
                    className="px-2.5 py-1 text-xs font-semibold rounded border border-white/20 text-stone-300 hover:bg-white/10 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    data-testid="btn-save-hud"
                    onClick={() => onSaveLayout(touchLayout)}
                    className="px-3.5 py-1 text-xs font-bold rounded bg-amber-500 text-stone-950 cursor-pointer"
                  >
                    Save
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-center text-xs">
                <label className="text-stone-300 font-semibold">
                  Size ({selCfg.s}%)
                  <input
                    type="range"
                    min={60}
                    max={160}
                    step={2}
                    value={selCfg.s}
                    onChange={(e) =>
                      onChangeLayout({
                        ...touchLayout,
                        preset: 'custom',
                        btns: {
                          ...touchLayout.btns,
                          [selectedBtn]: clampBtnLayout({ ...selCfg, s: Number(e.target.value) }),
                        },
                      })
                    }
                    className="w-full mt-1 accent-amber-500"
                  />
                </label>
                <label className="text-stone-300 font-semibold">
                  Opacity ({Math.round(touchLayout.opacity * 100)}%)
                  <input
                    type="range"
                    min={0.25}
                    max={1}
                    step={0.05}
                    value={touchLayout.opacity}
                    onChange={(e) =>
                      onChangeLayout({ ...touchLayout, opacity: Number(e.target.value) })
                    }
                    className="w-full mt-1 accent-amber-500"
                  />
                </label>
                <div className="col-span-2 flex flex-wrap gap-1 justify-end">
                  {PRESET_LABELS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onChangeLayout(clonePreset(p.id))}
                      className={`px-2.5 py-1.5 text-[11px] font-semibold rounded border cursor-pointer ${
                        touchLayout.preset === p.id
                          ? 'bg-amber-500 text-stone-950 border-amber-300'
                          : 'bg-black/50 text-stone-200 border-white/20'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Full-screen tactical map */}
      {bigMapOpen && (
        <button
          type="button"
          onClick={onToggleMap}
          aria-label="Close tactical map"
          className="fixed inset-0 z-30 flex flex-col items-center justify-center bg-black/85 cursor-pointer"
        >
          <canvas
            ref={setRef('bigMapC')}
            width={600}
            height={600}
            className="border-2 border-white/40 rounded-lg bg-stone-900"
            style={{ width: 'min(80vh, 80vw)', height: 'min(80vh, 80vw)' }}
          />
          <span className="mt-3 text-sm text-stone-300">Tap anywhere to close</span>
        </button>
      )}
    </>
  );
}
