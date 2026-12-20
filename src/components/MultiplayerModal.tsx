import { useEffect, useState } from 'react';
import { Check, Copy, Link2, RefreshCw, Users, Zap } from 'lucide-react';
import type { RoomSnapshot } from '../game/net';

interface MultiplayerModalProps {
  playerName: string;
  mode: number;
  room: RoomSnapshot;
  initialJoinCode?: string;
  onNameChange: (name: string) => void;
  onQuickMatch: (name: string, mode: number) => void;
  onCreate: (name: string, mode: number, coop: boolean, isPublic: boolean) => void;
  onJoin: (name: string, code: string) => void;
  onRefreshRooms: () => void;
  onSetConfig: (mode: number, coop: boolean, isPublic?: boolean) => void;
  onStart: () => void;
  onClose: () => void;
}

export function MultiplayerModal({
  playerName,
  mode,
  room,
  initialJoinCode = '',
  onNameChange,
  onQuickMatch,
  onCreate,
  onJoin,
  onRefreshRooms,
  onSetConfig,
  onStart,
  onClose,
}: MultiplayerModalProps) {
  const [joinCode, setJoinCode] = useState(initialJoinCode);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    onRefreshRooms();
  }, []);

  useEffect(() => {
    if (initialJoinCode) setJoinCode(initialJoinCode.toUpperCase());
  }, [initialJoinCode]);

  const handleCopyCode = () => {
    if (!room.code) return;
    navigator.clipboard?.writeText(room.code).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleCopyLink = () => {
    if (!room.code) return;
    const url = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(room.code)}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      style={{ background: 'rgba(6, 10, 16, 0.9)' }}
    >
      <div className="w-full max-w-lg max-h-[95vh] overflow-y-auto rounded-2xl border border-white/20 bg-stone-950 px-4 py-3.5 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between mb-2.5">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-sky-400" aria-hidden="true" />
            <div>
              <h2 className="font-display font-bold text-lg tracking-wider text-white leading-none">
                ONLINE MULTIPLAYER
              </h2>
              <p className="text-[11px] text-stone-400 mt-0.5 font-mono-num">
                {room.connected ? `Connected${room.pingMs !== null ? ` · ${room.pingMs}ms` : ''}` : 'Connecting...'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] px-3.5 text-xs font-semibold rounded-lg border border-white/20 text-stone-300 active:bg-white/10 cursor-pointer"
          >
            Back
          </button>
        </div>

        {/* Player callsign */}
        <div className="flex items-center gap-2.5 mb-2.5">
          <label htmlFor="mp-name" className="text-xs font-semibold text-stone-300 whitespace-nowrap">
            Callsign
          </label>
          <input
            id="mp-name"
            type="text"
            maxLength={12}
            value={playerName}
            onChange={(e) => onNameChange(e.target.value)}
            placeholder="Soldier"
            className="flex-1 min-h-[36px] px-3 text-sm text-white bg-black/60 border border-white/25 rounded-lg focus:outline-none focus:border-sky-400"
          />
        </div>

        {/* Primary online actions */}
        {!room.code && (
          <>
            <div className="grid grid-cols-2 gap-2.5 mb-3">
              <button
                type="button"
                data-testid="btn-quick-match"
                onClick={() => onQuickMatch(playerName || 'Soldier', mode)}
                className="font-display font-bold tracking-wider min-h-[48px] inline-flex items-center justify-center gap-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 text-sm cursor-pointer"
              >
                <Zap className="w-4 h-4" aria-hidden="true" />
                QUICK MATCH
              </button>
              <button
                type="button"
                data-testid="btn-create-room"
                onClick={() => onCreate(playerName || 'Soldier', mode, true, true)}
                className="font-display font-bold tracking-wider min-h-[48px] rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-sm cursor-pointer"
              >
                CREATE ROOM
              </button>
            </div>

            <div className="flex gap-2 mb-4">
              <input
                type="text"
                maxLength={6}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="Enter 4-digit code"
                aria-label="Room code"
                className="flex-1 min-h-[44px] px-3 text-sm font-mono-num uppercase text-white bg-black/60 border border-white/25 rounded-lg focus:outline-none focus:border-amber-400"
              />
              <button
                type="button"
                onClick={() => onJoin(playerName || 'Soldier', joinCode)}
                className="font-display font-bold tracking-wider min-h-[44px] px-5 rounded-lg bg-stone-800 border border-white/25 text-white text-sm cursor-pointer"
              >
                JOIN
              </button>
            </div>

            {/* Live Open Rooms list */}
            <div className="rounded-xl border border-white/15 bg-black/45 p-3.5">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-stone-300">Open Online Rooms</span>
                <button
                  type="button"
                  onClick={onRefreshRooms}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-300 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  Refresh
                </button>
              </div>
              {room.error && <p className="text-xs font-semibold text-red-400 mb-2">{room.error}</p>}
              {room.publicRooms.length === 0 ? (
                <p className="text-xs text-stone-400 py-2">No open lobbies yet. Tap Quick Match or Create Room to host.</p>
              ) : (
                <div className="space-y-1.5">
                  {room.publicRooms.map((r) => (
                    <div
                      key={r.code}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white/5 border border-white/10"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">{r.hostName}</div>
                        <div className="text-[11px] text-stone-400 font-mono-num">
                          #{r.code} · {r.mode === 1 ? 'BR' : 'Bomb'} · {r.count}/{r.max}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onJoin(playerName || 'Soldier', r.code)}
                        className="min-h-[36px] px-3.5 text-xs font-bold rounded-md bg-amber-500 text-stone-950 cursor-pointer shrink-0"
                      >
                        Join
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {/* Active Room Lobby */}
        {room.code && (
          <div className="rounded-xl border border-sky-400/35 bg-black/50 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div>
                <div className="text-[11px] text-sky-300 font-semibold leading-none">{room.status}</div>
                <div className="font-display font-bold text-2xl tracking-widest text-white font-mono-num leading-tight">{room.code}</div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 text-xs font-semibold rounded-lg bg-white/10 text-white cursor-pointer"
                >
                  {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>Code</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 text-xs font-semibold rounded-lg bg-sky-600/40 border border-sky-400/40 text-sky-100 cursor-pointer"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Link2 className="w-3.5 h-3.5" />}
                  <span>Invite Link</span>
                </button>
              </div>
            </div>

            {room.error && <p className="text-xs font-semibold text-red-400 mb-1.5">{room.error}</p>}

            <div className="flex flex-wrap gap-1.5 mb-2.5">
              {room.players.map((p) => (
                <div key={p.id} className="px-2.5 py-1 rounded-md bg-white/10 text-xs font-semibold text-white">
                  {p.name}{p.isHost ? ' · Host' : ''}
                </div>
              ))}
            </div>

            {room.isHost ? (
              <div className="space-y-2.5 pt-2.5 border-t border-white/10">
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => onSetConfig(1, room.coop, room.isPublic)}
                      className={`flex-1 min-h-[36px] text-xs font-semibold rounded-md border cursor-pointer ${
                        room.mode === 1 ? 'bg-amber-500 text-stone-950 border-amber-300' : 'bg-black/40 text-stone-300 border-white/20'
                      }`}
                    >
                      BR
                    </button>
                    <button
                      type="button"
                      onClick={() => onSetConfig(0, room.coop, room.isPublic)}
                      className={`flex-1 min-h-[36px] text-xs font-semibold rounded-md border cursor-pointer ${
                        room.mode === 0 ? 'bg-amber-500 text-stone-950 border-amber-300' : 'bg-black/40 text-stone-300 border-white/20'
                      }`}
                    >
                      Bomb
                    </button>
                  </div>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => onSetConfig(room.mode, true, room.isPublic)}
                      className={`flex-1 min-h-[36px] text-xs font-semibold rounded-md border cursor-pointer ${
                        room.coop ? 'bg-sky-600 text-white border-sky-400' : 'bg-black/40 text-stone-300 border-white/20'
                      }`}
                    >
                      Squad
                    </button>
                    <button
                      type="button"
                      onClick={() => onSetConfig(room.mode, false, room.isPublic)}
                      className={`flex-1 min-h-[36px] text-xs font-semibold rounded-md border cursor-pointer ${
                        !room.coop ? 'bg-amber-500 text-stone-950 border-amber-300' : 'bg-black/40 text-stone-300 border-white/20'
                      }`}
                    >
                      Versus
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="btn-start-mp"
                  onClick={onStart}
                  className="w-full font-display font-bold tracking-wider min-h-[42px] rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 text-sm cursor-pointer"
                >
                  START ONLINE MATCH
                </button>
              </div>
            ) : (
              <p className="text-xs text-stone-300 pt-2 border-t border-white/10">
                Waiting for host to start the match...
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
