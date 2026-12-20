import { useState } from 'react';
import { SlidersHorizontal, Smartphone, Users } from 'lucide-react';
import { xpProgress } from '../game/math';
import type { GameSettings } from '../game/settings';
import { PRIMARIES, SIDEARMS, WEAPONS } from '../game/weapons';

interface TitleScreenProps {
  settings: GameSettings;
  xp: number;
  onUpdate: (patch: Partial<GameSettings>) => void;
  onStartSolo: () => void;
  onOpenMp: () => void;
  onOpenControls: () => void;
}

export function TitleScreen({
  settings,
  xp,
  onUpdate,
  onStartSolo,
  onOpenMp,
  onOpenControls,
}: TitleScreenProps) {
  const [showLoadout, setShowLoadout] = useState(false);
  const { level, pct } = xpProgress(xp);

  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-7 pointer-events-none"
      style={{
        background:
          'linear-gradient(105deg, rgba(8,12,18,0.86) 0%, rgba(8,12,18,0.58) 45%, rgba(8,12,18,0.18) 78%, rgba(8,12,18,0.34) 100%)',
      }}
    >
      {/* Clean top bar */}
      <div className="flex items-center justify-between gap-3">
        <div className="text-xs font-medium tracking-wider text-stone-300 font-mono-num hud-text-shadow">
          Lv {level} · {xp} XP · {pct}%
        </div>
        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            type="button"
            data-testid="btn-customize-controls"
            onClick={onOpenControls}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 text-xs font-semibold text-amber-200 bg-black/55 active:bg-black/80 border border-amber-400/35 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Controls</span>
          </button>
          <button
            type="button"
            onClick={() => setShowLoadout((v) => !v)}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 text-xs font-semibold text-stone-100 bg-black/55 active:bg-black/80 border border-white/20 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{showLoadout ? 'Close' : 'Setup'}</span>
          </button>
        </div>
      </div>

      {/* Main focal area */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-5 my-auto">
        <div className="max-w-md w-full pointer-events-auto">
          <svg
            viewBox="0 0 420 64"
            className="w-full max-w-[330px] sm:max-w-[370px] h-auto"
            role="img"
            aria-label="Strike Zone"
          >
            <g fill="none" stroke="#f59e0b" strokeWidth="3">
              <circle cx="34" cy="34" r="24" strokeOpacity="0.95" />
              <line x1="34" y1="2" x2="34" y2="16" />
              <line x1="34" y1="52" x2="34" y2="66" />
              <line x1="2" y1="34" x2="16" y2="34" />
              <line x1="52" y1="34" x2="66" y2="34" />
              <circle cx="34" cy="34" r="3.5" fill="#f59e0b" stroke="none" />
            </g>
            <text
              x="80"
              y="47"
              fill="#f8f5ef"
              fontFamily="'Chakra Petch', system-ui, sans-serif"
              fontWeight="700"
              fontSize="48"
              letterSpacing="3"
            >
              STRIKE ZONE
            </text>
            <line x1="80" y1="59" x2="392" y2="59" stroke="#f59e0b" strokeWidth="2.5" strokeOpacity="0.88" />
          </svg>
          <p className="mt-1.5 ml-0.5 text-xs font-medium tracking-[0.18em] text-stone-200 hud-text-shadow">
            MOBILE BATTLE ROYALE · BOMB DEFUSAL
          </p>

          {/* Mode switch */}
          <div className="mt-5 mb-4 inline-flex bg-black/60 border border-white/20 rounded-lg p-1">
            <button
              type="button"
              onClick={() => onUpdate({ mode: 1 })}
              className={`min-h-[40px] px-4 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                settings.mode === 1
                  ? 'bg-amber-500 text-stone-950'
                  : 'text-stone-200 hover:text-white'
              }`}
            >
              Battle Royale · 30P
            </button>
            <button
              type="button"
              onClick={() => onUpdate({ mode: 0 })}
              className={`min-h-[40px] px-4 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                settings.mode === 0
                  ? 'bg-amber-500 text-stone-950'
                  : 'text-stone-200 hover:text-white'
              }`}
            >
              Bomb Defusal
            </button>
          </div>

          {/* Primary actions */}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              data-start="true"
              onClick={onStartSolo}
              className="font-display font-bold text-lg tracking-wider min-h-[48px] px-8 rounded-lg bg-amber-500 hover:bg-amber-400 active:scale-[0.98] text-stone-950 transition-all shadow-lg cursor-pointer whitespace-nowrap shrink-0"
            >
              PLAY SOLO
            </button>
            <button
              type="button"
              data-testid="btn-online-mp"
              onClick={onOpenMp}
              className="font-display font-bold text-base tracking-wider inline-flex items-center gap-2 min-h-[48px] px-5 rounded-lg bg-sky-600 hover:bg-sky-500 active:scale-[0.98] text-white transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <Users className="w-4 h-4" aria-hidden="true" />
              <span>ONLINE</span>
            </button>
          </div>
        </div>

        {/* Clean collapsible setup drawer */}
        {showLoadout && (
          <div
            className="pointer-events-auto w-full max-w-md max-h-[65vh] overflow-y-auto rounded-2xl border border-white/20 p-4 sm:p-5 text-sm"
            style={{ background: 'rgba(10, 14, 20, 0.94)' }}
          >
            <div className="space-y-4">
              <div>
                <label htmlFor="player-name" className="block text-xs font-semibold text-stone-300 mb-1.5">
                  Callsign
                </label>
                <input
                  id="player-name"
                  type="text"
                  maxLength={12}
                  value={settings.name}
                  onChange={(e) => onUpdate({ name: e.target.value })}
                  placeholder="Soldier"
                  className="w-full min-h-[44px] px-3 text-sm text-white bg-black/60 border border-white/25 rounded-lg focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="block text-xs font-semibold text-stone-300 mb-1.5">Difficulty</span>
                  <div className="grid grid-cols-2 gap-1">
                    {['Easy', 'Norm', 'Hard', 'Elite'].map((lbl, idx) => (
                      <button
                        key={lbl}
                        type="button"
                        onClick={() => onUpdate({ diff: idx })}
                        className={`min-h-[36px] text-xs font-semibold rounded-md border cursor-pointer ${
                          settings.diff === idx
                            ? 'bg-amber-500 text-stone-950 border-amber-400'
                            : 'bg-black/40 text-stone-200 border-white/20'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <span className="block text-xs font-semibold text-stone-300 mb-1.5">Graphics</span>
                  <div className="grid grid-cols-2 gap-1">
                    {['Low', 'Med', 'High', 'Max'].map((lbl, idx) => (
                      <button
                        key={lbl}
                        type="button"
                        onClick={() => onUpdate({ gfx: idx })}
                        className={`min-h-[36px] text-xs font-semibold rounded-md border cursor-pointer ${
                          settings.gfx === idx
                            ? 'bg-amber-500 text-stone-950 border-amber-400'
                            : 'bg-black/40 text-stone-200 border-white/20'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {settings.mode === 0 && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className="block text-xs font-semibold text-stone-300 mb-1.5">Squad Size</span>
                    <div className="flex gap-1">
                      {[3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => onUpdate({ squad: n })}
                          className={`flex-1 min-h-[36px] text-xs font-semibold rounded-md border cursor-pointer ${
                            settings.squad === n
                              ? 'bg-amber-500 text-stone-950 border-amber-400'
                              : 'bg-black/40 text-stone-200 border-white/20'
                          }`}
                        >
                          {n}v{n}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <span className="block text-xs font-semibold text-stone-300 mb-1.5">Side</span>
                    <div className="flex gap-1">
                      {(['CT', 'T'] as const).map((lbl, idx) => (
                        <button
                          key={lbl}
                          type="button"
                          onClick={() => onUpdate({ side: idx })}
                          className={`flex-1 min-h-[36px] text-xs font-semibold rounded-md border cursor-pointer ${
                            settings.side === idx
                              ? 'bg-amber-500 text-stone-950 border-amber-400'
                              : 'bg-black/40 text-stone-200 border-white/20'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <label className="block text-xs font-semibold text-stone-300">
                  Sensitivity ({settings.sens.toFixed(1)})
                  <input
                    type="range"
                    min={1}
                    max={10}
                    step={0.1}
                    value={settings.sens}
                    onChange={(e) => onUpdate({ sens: Number(e.target.value) })}
                    className="w-full mt-1.5 accent-amber-500"
                  />
                </label>
                <label className="block text-xs font-semibold text-stone-300">
                  Recoil Assist ({settings.assist})
                  <input
                    type="range"
                    min={0}
                    max={10}
                    step={1}
                    value={settings.assist}
                    onChange={(e) => onUpdate({ assist: Number(e.target.value) })}
                    className="w-full mt-1.5 accent-amber-500"
                  />
                </label>
              </div>

              <div>
                <span className="block text-xs font-semibold text-stone-300 mb-1.5">
                  Primary (Bomb Defusal)
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {PRIMARIES.map((wk) => (
                    <button
                      key={wk}
                      type="button"
                      onClick={() => onUpdate({ primary: wk })}
                      className={`min-h-[38px] px-2 text-center text-xs font-bold rounded-md border cursor-pointer ${
                        settings.primary === wk
                          ? 'bg-amber-500/25 border-amber-400 text-white'
                          : 'bg-black/40 border-white/15 text-stone-300'
                      }`}
                    >
                      {WEAPONS[wk].name}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-xs font-semibold text-stone-300 mb-1.5">Sidearm</span>
                <div className="flex gap-2">
                  {SIDEARMS.map((wk) => (
                    <button
                      key={wk}
                      type="button"
                      onClick={() => onUpdate({ secondary: wk })}
                      className={`flex-1 min-h-[38px] text-xs font-bold rounded-md border cursor-pointer ${
                        settings.secondary === wk
                          ? 'bg-amber-500/25 border-amber-400 text-white'
                          : 'bg-black/40 border-white/15 text-stone-300'
                      }`}
                    >
                      {WEAPONS[wk].name}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Subtle footer spacer with zero desktop hints */}
      <div className="text-[11px] text-stone-400 hud-text-shadow">
        Touch controls · Customize layout anytime in Controls or Pause
      </div>
    </div>
  );
}
