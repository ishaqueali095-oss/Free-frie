import { useState } from 'react';
import type { EndMatchSummary } from '../game/engine';
import type { GameSettings } from '../game/settings';
import { PRIMARIES, SIDEARMS, WEAPONS } from '../game/weapons';

export function PauseModal({
  onResume,
  onCustomizeControls,
  onRestart,
  onQuit,
}: {
  onResume: () => void;
  onCustomizeControls: () => void;
  onRestart: () => void;
  onQuit: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ background: 'rgba(6, 10, 16, 0.8)' }}
    >
      <div className="w-full max-w-xs sm:max-w-sm rounded-2xl border border-white/20 bg-stone-950 p-6 text-center shadow-2xl">
        <h2 className="font-display font-bold text-3xl tracking-widest text-white mb-5">
          PAUSED
        </h2>
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="font-display font-bold tracking-wider min-h-[48px] rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 text-base cursor-pointer"
          >
            RESUME
          </button>
          <button
            type="button"
            onClick={onCustomizeControls}
            className="font-display font-bold tracking-wider min-h-[44px] rounded-lg bg-sky-600/30 border border-sky-400/50 text-sky-100 text-sm cursor-pointer"
          >
            CUSTOMIZE BUTTONS
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="font-display font-bold tracking-wider min-h-[44px] rounded-lg bg-stone-800 hover:bg-stone-700 text-white text-sm cursor-pointer"
          >
            RESTART MATCH
          </button>
          <button
            type="button"
            onClick={onQuit}
            className="font-display font-bold tracking-wider min-h-[44px] rounded-lg border border-white/20 text-stone-200 text-sm cursor-pointer"
          >
            QUIT TO MENU
          </button>
        </div>
      </div>
    </div>
  );
}

export function GameOverModal({
  summary,
  onPlayAgain,
  onMenu,
}: {
  summary: EndMatchSummary;
  onPlayAgain: () => void;
  onMenu: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ background: 'rgba(6, 10, 16, 0.85)' }}
    >
      <div className="w-full max-w-md rounded-2xl border border-white/20 bg-stone-950 p-6 text-center shadow-2xl">
        <h2
          className={`font-display font-bold text-3xl sm:text-4xl tracking-wider mb-1 ${
            summary.won ? 'text-amber-400' : 'text-red-400'
          }`}
        >
          {summary.title}
        </h2>
        <p className="text-sm text-stone-300 mb-5">{summary.subtitle}</p>

        <div className="grid grid-cols-3 gap-2.5 mb-5">
          <div className="rounded-lg bg-black/50 border border-white/10 py-3">
            <div className="text-[10px] font-semibold tracking-wider text-stone-400">
              {summary.mode === 1 ? 'RANK' : 'SCORE'}
            </div>
            <div className="font-display font-bold text-2xl text-white font-mono-num">
              {summary.mode === 1
                ? `#${summary.placement ?? 1}`
                : `${summary.scoreCT ?? 0}-${summary.scoreT ?? 0}`}
            </div>
          </div>
          <div className="rounded-lg bg-black/50 border border-white/10 py-3">
            <div className="text-[10px] font-semibold tracking-wider text-stone-400">KILLS</div>
            <div className="font-display font-bold text-2xl text-white font-mono-num">
              {summary.kills}
            </div>
          </div>
          <div className="rounded-lg bg-black/50 border border-white/10 py-3">
            <div className="text-[10px] font-semibold tracking-wider text-stone-400">XP</div>
            <div className="font-display font-bold text-2xl text-emerald-400 font-mono-num">
              +{summary.xpEarned}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={onPlayAgain}
            className="font-display font-bold tracking-wider min-h-[48px] rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 text-base cursor-pointer"
          >
            PLAY AGAIN
          </button>
          <button
            type="button"
            onClick={onMenu}
            className="font-display font-bold tracking-wider min-h-[44px] rounded-lg border border-white/20 text-stone-200 text-sm cursor-pointer"
          >
            MENU
          </button>
        </div>
      </div>
    </div>
  );
}

export function BuyModal({
  settings,
  onApply,
  onClose,
}: {
  settings: GameSettings;
  onApply: (primary: string, primary2: string, secondary: string) => void;
  onClose: () => void;
}) {
  const [p1, setP1] = useState(settings.primary);
  const [p2, setP2] = useState(settings.primary2);
  const [sec, setSec] = useState(settings.secondary);

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ background: 'rgba(6, 10, 16, 0.86)' }}
    >
      <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border border-white/20 bg-stone-950 p-5 shadow-2xl">
        <h2 className="font-display font-bold text-2xl tracking-wider text-white mb-4">
          LOADOUT
        </h2>
        <div className="space-y-4">
          <div>
            <div className="text-xs font-semibold text-stone-300 mb-1.5">Primary 1</div>
            <div className="grid grid-cols-3 gap-2">
              {PRIMARIES.map((wk) => (
                <button
                  key={wk}
                  type="button"
                  onClick={() => setP1(wk)}
                  className={`min-h-[40px] rounded-md border text-xs font-bold cursor-pointer ${
                    p1 === wk ? 'bg-amber-500/25 border-amber-400 text-white' : 'bg-black/40 border-white/15 text-stone-300'
                  }`}
                >
                  {WEAPONS[wk].name}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="text-xs font-semibold text-stone-300 mb-1.5">Primary 2</div>
            <div className="grid grid-cols-3 gap-2">
              {PRIMARIES.map((wk) => (
                <button
                  key={wk}
                  type="button"
                  onClick={() => setP2(wk)}
                  className={`min-h-[40px] rounded-md border text-xs font-bold cursor-pointer ${
                    p2 === wk ? 'bg-amber-500/25 border-amber-400 text-white' : 'bg-black/40 border-white/15 text-stone-300'
                  }`}
                >
                  {WEAPONS[wk].name}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="text-xs font-semibold text-stone-300 mb-1.5">Sidearm</div>
            <div className="flex gap-2">
              {SIDEARMS.map((wk) => (
                <button
                  key={wk}
                  type="button"
                  onClick={() => setSec(wk)}
                  className={`flex-1 min-h-[40px] rounded-md border text-xs font-bold cursor-pointer ${
                    sec === wk ? 'bg-amber-500/25 border-amber-400 text-white' : 'bg-black/40 border-white/15 text-stone-300'
                  }`}
                >
                  {WEAPONS[wk].name}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="flex justify-end gap-2 mt-5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-4 text-xs font-semibold rounded-lg border border-white/20 text-stone-300 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => { onApply(p1, p2, sec); onClose(); }}
            className="min-h-[42px] px-6 font-display font-bold tracking-wider rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 text-sm cursor-pointer"
          >
            EQUIP
          </button>
        </div>
      </div>
    </div>
  );
}
