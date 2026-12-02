import { apiFetch } from '../utils/api';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Pause, Play, RotateCcw } from 'lucide-react';
import type { DrawCmd, GameFrameResult } from '../types/compiler';
import { formatMicroseconds } from '../utils/veloLanguage';

interface GamePreviewProps {
  sourceCode: string;
  compileRunId: number;
  isGame: boolean;
  hasCanvas: boolean;
  staticWidth?: number;
  staticHeight?: number;
  staticCommands?: DrawCmd[];
  projectFiles?: Record<string, string>;
  entryFile?: string;
}

type SpeedOption = { id: 'slow' | 'normal' | 'fast'; label: string; ms: number };

const SPEEDS: SpeedOption[] = [
  { id: 'slow', label: 'Slow', ms: 210 },
  { id: 'normal', label: 'Normal', ms: 145 },
  { id: 'fast', label: 'Fast', ms: 90 },
];

function paintDrawCommands(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  commands: DrawCmd[],
) {
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#0B0F17';
  ctx.fillRect(0, 0, width, height);

  for (const cmd of commands) {
    const color = `rgb(${cmd.r}, ${cmd.g}, ${cmd.bl})`;
    if (cmd.kind === 'clear') {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, width, height);
    } else if (cmd.kind === 'rect') {
      ctx.fillStyle = color;
      ctx.fillRect(cmd.a, cmd.b, cmd.c, cmd.d);
    } else if (cmd.kind === 'circle') {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(cmd.a, cmd.b, Math.max(1, cmd.c), 0, Math.PI * 2);
      ctx.fill();
    } else if (cmd.kind === 'line') {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cmd.a + 0.5, cmd.b + 0.5);
      ctx.lineTo(cmd.c + 0.5, cmd.d + 0.5);
      ctx.stroke();
    } else if (cmd.kind === 'text') {
      ctx.fillStyle = color;
      ctx.font = `600 ${Math.max(10, cmd.c)}px "JetBrains Mono", monospace`;
      ctx.fillText(cmd.text, cmd.a, cmd.b);
    }
  }
}

export function GamePreview({
  sourceCode,
  compileRunId,
  isGame,
  hasCanvas,
  staticWidth = 400,
  staticHeight = 400,
  staticCommands = [],
  projectFiles,
  entryFile,
}: GamePreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const queuedKeyRef = useRef<string>('');
  const tickInFlightRef = useRef<boolean>(false);

  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [speedMs, setSpeedMs] = useState<number>(145);
  const [frameInfo, setFrameInfo] = useState<{
    width: number;
    height: number;
    execUs: number;
    vmSteps: number;
    error?: string;
    commands: DrawCmd[];
  }>({
    width: staticWidth,
    height: staticHeight,
    execUs: 0,
    vmSteps: 0,
    commands: staticCommands,
  });

  // Render static canvas programs (when there is no update() loop)
  useEffect(() => {
    if (!isGame && hasCanvas && canvasRef.current) {
      paintDrawCommands(canvasRef.current, staticWidth, staticHeight, staticCommands);
      setFrameInfo({
        width: staticWidth,
        height: staticHeight,
        execUs: 0,
        vmSteps: 0,
        commands: staticCommands,
      });
    }
  }, [isGame, hasCanvas, staticWidth, staticHeight, staticCommands]);

  const stopSession = useCallback(async (sid: string | null) => {
    if (!sid) return;
    try {
      await apiFetch('/api/game/stop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: sid }),
      });
    } catch {
      // ignore cleanup error
    }
  }, []);

  // Boot a live C++20 VM --game-loop session whenever a game is loaded or re-compiled
  useEffect(() => {
    if (!isGame) {
      const prev = sessionIdRef.current;
      sessionIdRef.current = null;
      if (prev) void stopSession(prev);
      return;
    }

    let cancelled = false;
    const prevSid = sessionIdRef.current;
    sessionIdRef.current = null;
    if (prevSid) void stopSession(prevSid);

    queuedKeyRef.current = '';
    setIsPlaying(true);

    (async () => {
      try {
        const res = await apiFetch('/api/game/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            code: sourceCode,
            files: projectFiles,
            entryFile,
          }),
        });
        const data = (await res.json()) as GameFrameResult & { error?: string };
        if (cancelled) {
          if (data.sessionId) void stopSession(data.sessionId);
          return;
        }
        if (!res.ok || !data.ok || !data.sessionId) {
          setFrameInfo((prev) => ({
            ...prev,
            error: data.error || data.diagnostics?.[0]?.message || 'Unable to start game VM',
          }));
          return;
        }
        sessionIdRef.current = data.sessionId;
        setFrameInfo({
          width: data.width,
          height: data.height,
          execUs: data.execUs,
          vmSteps: data.vmSteps,
          error: undefined,
          commands: data.commands,
        });
        if (canvasRef.current) {
          paintDrawCommands(canvasRef.current, data.width, data.height, data.commands);
        }
      } catch (err) {
        if (!cancelled) {
          setFrameInfo((prev) => ({
            ...prev,
            error: err instanceof Error ? err.message : 'Network error starting game loop',
          }));
        }
      }
    })();

    return () => {
      cancelled = true;
      const activeSid = sessionIdRef.current;
      sessionIdRef.current = null;
      if (activeSid) void stopSession(activeSid);
    };
  }, [isGame, sourceCode, compileRunId, stopSession]);

  const sendTick = useCallback(async (explicitKey?: string) => {
    const sid = sessionIdRef.current;
    if (!sid || tickInFlightRef.current) return;
    const keyToSend = explicitKey !== undefined ? explicitKey : queuedKeyRef.current;
    if (explicitKey === undefined) queuedKeyRef.current = '';

    tickInFlightRef.current = true;
    try {
      const res = await apiFetch('/api/game/tick', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: sid, key: keyToSend }),
      });
      const data = (await res.json()) as GameFrameResult;
      if (sessionIdRef.current !== sid) return;
      if (!res.ok || !data.ok) {
        setFrameInfo((prev) => ({ ...prev, error: data.error || 'Game tick failed' }));
        setIsPlaying(false);
        return;
      }
      setFrameInfo({
        width: data.width,
        height: data.height,
        execUs: data.execUs,
        vmSteps: data.vmSteps,
        error: undefined,
        commands: data.commands,
      });
      if (canvasRef.current) {
        paintDrawCommands(canvasRef.current, data.width, data.height, data.commands);
      }
    } catch {
      // Ignore transient abort during unmount/restart
    } finally {
      tickInFlightRef.current = false;
    }
  }, []);

  // Periodic game tick timer when playing
  useEffect(() => {
    if (!isGame || !isPlaying) return;
    const id = window.setInterval(() => {
      void sendTick();
    }, speedMs);
    return () => window.clearInterval(id);
  }, [isGame, isPlaying, speedMs, sendTick]);

  const handleRestart = useCallback(async () => {
    const sid = sessionIdRef.current;
    queuedKeyRef.current = '';
    if (!sid) return;
    try {
      const res = await apiFetch('/api/game/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: sid }),
      });
      const data = (await res.json()) as GameFrameResult;
      if (res.ok && data.ok) {
        setIsPlaying(true);
        setFrameInfo({
          width: data.width,
          height: data.height,
          execUs: data.execUs,
          vmSteps: data.vmSteps,
          error: undefined,
          commands: data.commands,
        });
        if (canvasRef.current) {
          paintDrawCommands(canvasRef.current, data.width, data.height, data.commands);
        }
      }
    } catch {
      // ignore
    }
  }, []);

  const handleSteerInput = useCallback(
    (key: string) => {
      if (key === 'r' || key === 'R') {
        void handleRestart();
        return;
      }
      queuedKeyRef.current = key;
      if (!isPlaying) {
        setIsPlaying(true);
      }
    },
    [handleRestart, isPlaying],
  );

  // Keyboard navigation while focus is NOT inside code editor textarea/input
  useEffect(() => {
    if (!isGame) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT') return;

      const gameKeys = [
        'ArrowUp',
        'ArrowDown',
        'ArrowLeft',
        'ArrowRight',
        'w',
        'a',
        's',
        'd',
        'W',
        'A',
        'S',
        'D',
        'r',
        'R',
        ' ',
        'Enter',
      ];
      if (!gameKeys.includes(e.key)) return;
      e.preventDefault();
      if (e.key === ' ') {
        queuedKeyRef.current = ' ';
        void sendTick(' ');
      } else {
        handleSteerInput(e.key);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isGame, handleSteerInput, sendTick]);

  if (!isGame && !hasCanvas) {
    return (
      <div className="border border-slate-800 rounded-md bg-[#0B0F17] p-6 text-center space-y-2">
        <div className="text-sm font-semibold text-slate-200">No 2D Canvas Output</div>
        <p className="text-xs text-slate-400 max-w-sm mx-auto leading-relaxed">
          Use <code className="font-mono text-emerald-400">canvas_init(w, h)</code> and{' '}
          <code className="font-mono text-emerald-400">draw_rect</code>, or define{' '}
          <code className="font-mono text-amber-400">fn start()</code>,{' '}
          <code className="font-mono text-amber-400">fn update(key: str)</code>, and{' '}
          <code className="font-mono text-amber-400">fn draw()</code> to run an interactive game preview.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {isGame && (
        <div className="flex flex-wrap items-center justify-between gap-3 border border-slate-800 rounded-md bg-[#0E131D] px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-[#0B0F17] text-xs font-semibold transition-colors whitespace-nowrap"
            >
              {isPlaying ? (
                <>
                  <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Resume</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => void handleRestart()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Restart</span>
            </button>
          </div>

          <div role="group" aria-label="Tick speed" className="inline-flex items-center p-0.5 rounded bg-[#0B0F17] border border-slate-800">
            {SPEEDS.map((sp) => {
              const active = speedMs === sp.ms;
              return (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => setSpeedMs(sp.ms)}
                  aria-pressed={active}
                  className={`px-2.5 py-1 text-xs rounded transition-colors whitespace-nowrap ${
                    active ? 'bg-slate-800 text-amber-400 font-medium' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {sp.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {frameInfo.error && (
        <div role="alert" className="p-3 rounded-md border border-red-500/35 bg-red-950/25 text-xs text-red-200">
          {frameInfo.error}
        </div>
      )}

      <div className="flex flex-col items-center gap-4 border border-slate-800 rounded-md bg-[#0B0F17] p-4">
        <canvas
          ref={canvasRef}
          data-testid="game-canvas"
          tabIndex={0}
          aria-label="Velo 2D game preview canvas"
          width={frameInfo.width}
          height={frameInfo.height}
          onClick={(e) => e.currentTarget.focus()}
          className="max-w-full h-auto rounded border border-slate-800 bg-[#0B0F17] focus:outline-none focus:ring-2 focus:ring-amber-500"
        />

        {isGame && (
          <div className="w-full flex flex-col sm:flex-row items-center justify-between gap-4 pt-1 border-t border-slate-800/70">
            <div className="text-xs text-slate-400 space-y-1 text-center sm:text-left">
              <div>Click canvas or use Arrow keys / WASD · Press R to restart</div>
              <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                C++ VM tick {formatMicroseconds(frameInfo.execUs)} · {frameInfo.vmSteps.toLocaleString()} steps
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1.5 w-32 shrink-0" role="group" aria-label="Directional controls">
              <div />
              <button
                type="button"
                aria-label="Move Up"
                onClick={() => handleSteerInput('ArrowUp')}
                className="h-9 flex items-center justify-center rounded border border-slate-700 bg-[#0E131D] hover:bg-slate-800 text-slate-200 transition-colors"
              >
                <ArrowUp className="w-4 h-4" aria-hidden="true" />
              </button>
              <div />
              <button
                type="button"
                aria-label="Move Left"
                onClick={() => handleSteerInput('ArrowLeft')}
                className="h-9 flex items-center justify-center rounded border border-slate-700 bg-[#0E131D] hover:bg-slate-800 text-slate-200 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Move Down"
                onClick={() => handleSteerInput('ArrowDown')}
                className="h-9 flex items-center justify-center rounded border border-slate-700 bg-[#0E131D] hover:bg-slate-800 text-slate-200 transition-colors"
              >
                <ArrowDown className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Move Right"
                onClick={() => handleSteerInput('ArrowRight')}
                className="h-9 flex items-center justify-center rounded border border-slate-700 bg-[#0E131D] hover:bg-slate-800 text-slate-200 transition-colors"
              >
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
