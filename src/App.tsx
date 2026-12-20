import { useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { BuyModal, GameOverModal, PauseModal } from './components/GameModals';
import { MultiplayerModal } from './components/MultiplayerModal';
import { TitleScreen } from './components/TitleScreen';
import {
  StrikeZoneEngine,
  type EndMatchSummary,
  type UiScreenState,
} from './game/engine';
import type { RoomSnapshot } from './game/net';
import {
  loadSettings,
  loadTouchLayout,
  loadXP,
  saveTouchLayout,
  type GameSettings,
  type TouchLayoutState,
} from './game/settings';

const INITIAL_ROOM: RoomSnapshot = {
  connected: false,
  myId: '',
  code: '',
  mode: 1,
  coop: true,
  isPublic: true,
  isHost: false,
  started: false,
  players: [],
  publicRooms: [],
  pingMs: null,
  status: 'Create a room or tap Quick Match.',
  error: '',
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<StrikeZoneEngine | null>(null);

  const [uiState, setUiState] = useState<UiScreenState>('title');
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [xp, setXp] = useState<number>(() => loadXP());
  const [summary, setSummary] = useState<EndMatchSummary | null>(null);
  const [mpOpen, setMpOpen] = useState(false);
  const [inviteCode, setInviteCode] = useState('');
  const [room, setRoom] = useState<RoomSnapshot>(INITIAL_ROOM);
  const [bigMapOpen, setBigMapOpen] = useState(false);
  const [buyOpen, setBuyOpen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [touchLayout, setTouchLayout] = useState<TouchLayoutState>(() => loadTouchLayout());
  const [draftLayout, setDraftLayout] = useState<TouchLayoutState | null>(null);
  const [hudEditOpen, setHudEditOpen] = useState(false);

  const [slotInfo, setSlotInfo] = useState({
    slot: 1,
    optic: 1,
    inVeh: false,
    inPlane: false,
    inPara: false,
    mode: 1,
    scoped: false,
    scopeLvl: 0,
    isSniper: false,
    running: false,
  });
  const [webglError, setWebglError] = useState<string | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let engine: StrikeZoneEngine | null = null;
    try {
      engine = new StrikeZoneEngine(canvas, {
        onScreenChange: (state, sum) => {
          setUiState(state);
          if (sum) setSummary(sum);
          if (state === 'playing') setMpOpen(false);
        },
        onSettingsChange: (s, nextXp) => {
          setSettings({ ...s });
          setXp(nextXp);
        },
        onRoomChange: (snap) => setRoom(snap),
        onBigMapChange: (open) => setBigMapOpen(open),
        onBuyChange: (open) => setBuyOpen(open),
        onActiveSlotChange: (
          slot, optic, _has, inVeh, inPlane, mode, scoped, running, inPara, scopeLvl, isSniper,
        ) => {
          setSlotInfo({ slot, optic, inVeh, inPlane, mode, scoped, running, inPara, scopeLvl, isSniper });
        },
        onMutedChange: (m) => setMuted(m),
      });
      engineRef.current = engine;

      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') {
        engine.startSoloMatch();
      }
      const roomParam = params.get('room');
      if (roomParam) {
        setInviteCode(roomParam.toUpperCase());
        setMpOpen(true);
      }
    } catch (err) {
      setWebglError(err instanceof Error ? err.message : 'Unable to initialize WebGL2.');
    }

    const onLost = (e: Event) => {
      e.preventDefault();
      setWebglError('WebGL2 context lost. Reload the page to continue.');
    };
    canvas.addEventListener('webglcontextlost', onLost);

    return () => {
      canvas.removeEventListener('webglcontextlost', onLost);
      engine?.dispose();
      engineRef.current = null;
    };
  }, []);

  const openHudEditor = () => {
    setDraftLayout(JSON.parse(JSON.stringify(touchLayout)) as TouchLayoutState);
    setHudEditOpen(true);
  };

  const handleSaveLayout = (next: TouchLayoutState) => {
    setTouchLayout(next);
    saveTouchLayout(next);
    setDraftLayout(null);
    setHudEditOpen(false);
  };

  const handleCancelEdit = () => {
    setDraftLayout(null);
    setHudEditOpen(false);
  };

  if (webglError) {
    return (
      <div className="fixed inset-0 flex flex-col items-center justify-center bg-stone-950 text-stone-100 p-6 text-center">
        <h1 className="font-display font-bold text-3xl text-amber-400 mb-2">STRIKE ZONE</h1>
        <p className="text-sm text-stone-300 max-w-md">{webglError}</p>
      </div>
    );
  }

  const activeLayout = hudEditOpen && draftLayout ? draftLayout : touchLayout;

  return (
    <div className="relative w-full h-full overflow-hidden bg-stone-950">
      <canvas
        ref={canvasRef}
        tabIndex={0}
        data-testid="game-canvas"
        className="fixed inset-0 w-full h-full block outline-none"
      />

      {(uiState !== 'title' || hudEditOpen) && (
        <GameHud
          engineRef={engineRef}
          bigMapOpen={bigMapOpen}
          muted={muted}
          activeSlot={slotInfo.slot}
          optic={slotInfo.optic}
          inVeh={slotInfo.inVeh}
          inPlane={slotInfo.inPlane}
          inPara={slotInfo.inPara}
          mode={slotInfo.mode}
          scoped={slotInfo.scoped}
          scopeLvl={slotInfo.scopeLvl}
          isSniper={slotInfo.isSniper}
          running={slotInfo.running}
          touchLayout={activeLayout}
          editMode={hudEditOpen}
          onChangeLayout={setDraftLayout}
          onSaveLayout={handleSaveLayout}
          onCancelEdit={handleCancelEdit}
          onToggleMap={() => engineRef.current?.toggleBigMap()}
          onPause={() => engineRef.current?.pause()}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onSwitchSlot={(slot) => engineRef.current?.switchSlot(slot)}
          onCycleOptic={() => engineRef.current?.cycleOptic()}
          onToggleScope={() => engineRef.current?.toggleScope()}
          onToggleRun={() => engineRef.current?.toggleRun()}
          onUseMed={() => engineRef.current?.useMed()}
        />
      )}

      {uiState === 'title' && !mpOpen && !hudEditOpen && (
        <TitleScreen
          settings={settings}
          xp={xp}
          onUpdate={(patch) => engineRef.current?.updateSettings(patch)}
          onStartSolo={() => engineRef.current?.startSoloMatch()}
          onOpenMp={() => setMpOpen(true)}
          onOpenControls={openHudEditor}
        />
      )}

      {mpOpen && (
        <MultiplayerModal
          playerName={settings.name}
          mode={settings.mode}
          room={room}
          initialJoinCode={inviteCode}
          onNameChange={(name) => engineRef.current?.updateSettings({ name })}
          onQuickMatch={(name, mode) => {
            engineRef.current?.net.quickMatch(name, mode, true).catch(() => {});
          }}
          onCreate={(name, mode, coop, isPublic) => {
            engineRef.current?.net.createRoom(name, mode, coop, isPublic).catch(() => {});
          }}
          onJoin={(name, code) => {
            engineRef.current?.net.joinRoom(name, code).catch(() => {});
          }}
          onRefreshRooms={() => {
            engineRef.current?.net.refreshRooms().catch(() => {});
          }}
          onSetConfig={(mode, coop, isPublic) => engineRef.current?.net.setConfig(mode, coop, isPublic)}
          onStart={() => engineRef.current?.net.startMatch()}
          onClose={() => {
            engineRef.current?.net.leaveRoom();
            setMpOpen(false);
          }}
        />
      )}

      {buyOpen && !hudEditOpen && (
        <BuyModal
          settings={settings}
          onApply={(p1, p2, sec) => engineRef.current?.applyLoadout(p1, p2, sec)}
          onClose={() => engineRef.current?.toggleBuy()}
        />
      )}

      {uiState === 'paused' && !hudEditOpen && (
        <PauseModal
          onResume={() => engineRef.current?.resume()}
          onCustomizeControls={openHudEditor}
          onRestart={() => engineRef.current?.restartMatch()}
          onQuit={() => engineRef.current?.quitToMenu()}
        />
      )}

      {uiState === 'gameover' && summary && !hudEditOpen && (
        <GameOverModal
          summary={summary}
          onPlayAgain={() => engineRef.current?.restartMatch()}
          onMenu={() => engineRef.current?.quitToMenu()}
        />
      )}
    </div>
  );
}
