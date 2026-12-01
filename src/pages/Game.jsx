import React, { useEffect, useRef, useState } from 'react';
import { Heart, Sparkles, Trophy, Maximize2, Pause, Play, Volume2, VolumeX, RotateCcw, RotateCw } from 'lucide-react';
import { SparkIslandGame } from '@/game/SparkIslandGame';

const TECH = [
  { name: 'Jolt Physics', role: 'פיזיקה: הכדור, הארגזים והעצים' },
  { name: 'Recast & Detour', role: 'ניווט: יצורי הצל שמחפשים אותך' },
  { name: 'FastNoiseLite', role: 'יצירת אי חדש בכל שלב' },
  { name: 'meshoptimizer', role: 'הפיכת השטח למודל low-poly' },
  { name: 'three.js', role: 'גרפיקה, תאורה ואפקטים' },
];

function Joystick({ gameRef }) {
  const baseRef = useRef(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const pointer = useRef(null);

  const update = (e) => {
    const rect = baseRef.current.getBoundingClientRect();
    const r = rect.width / 2;
    let x = (e.clientX - rect.left - r) / r;
    let y = (e.clientY - rect.top - r) / r;
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    setKnob({ x, y });
    const g = gameRef.current;
    if (g) { g.input.joyX = x; g.input.joyY = -y; }
  };
  const end = () => {
    pointer.current = null;
    setKnob({ x: 0, y: 0 });
    const g = gameRef.current;
    if (g) { g.input.joyX = 0; g.input.joyY = 0; }
  };

  return (
    <div
      ref={baseRef}
      className="absolute bottom-6 left-6 w-32 h-32 rounded-full bg-white/15 border-2 border-white/40 backdrop-blur-sm touch-none select-none"
      onPointerDown={(e) => { pointer.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); update(e); }}
      onPointerMove={(e) => pointer.current === e.pointerId && update(e)}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <div
        className="absolute w-14 h-14 rounded-full bg-white/70 shadow-lg"
        style={{ left: `calc(50% - 28px + ${knob.x * 36}px)`, top: `calc(50% - 28px + ${knob.y * 36}px)` }}
      />
    </div>
  );
}

export default function Game() {
  const wrapRef = useRef(null);
  const mountRef = useRef(null);
  const gameRef = useRef(null);
  const [hud, setHud] = useState({ state: 'loading', level: 1, score: 0, best: 0, lives: 3, collected: 0, total: 0 });
  const [error, setError] = useState(null);
  const [touch, setTouch] = useState(false);

  useEffect(() => {
    setTouch(window.matchMedia?.('(pointer: coarse)').matches ?? false);
    const game = new SparkIslandGame(mountRef.current, { onHud: setHud });
    gameRef.current = game;
    if (import.meta.env.DEV) window.__sparkGame = game;
    game.init().catch((e) => {
      console.error(e);
      setError(e?.message || String(e));
    });
    return () => {
      game.dispose();
      gameRef.current = null;
    };
  }, []);

  const start = () => gameRef.current?.start();
  const fullscreen = () => {
    const el = wrapRef.current;
    if (document.fullscreenElement) document.exitFullscreen();
    else el?.requestFullscreen?.();
  };

  const { state } = hud;
  const showOverlay = state !== 'playing';

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold flex items-center gap-2">
            <Sparkles className="w-7 h-7 text-amber-500" /> אי הניצוצות
          </h1>
          <p className="text-muted-foreground text-sm">אספו את כל הניצוצות על האי ואל תתנו ליצורי הצל לתפוס אתכם.</p>
        </div>
      </div>

      <div
        ref={wrapRef}
        className="relative w-full overflow-hidden rounded-2xl bg-slate-900 shadow-xl select-none"
        style={{ height: 'max(460px, calc(100vh - 13rem))' }}
        dir="rtl"
      >
        <div ref={mountRef} className="absolute inset-0" dir="ltr" />

        {/* HUD */}
        {(state === 'playing' || state === 'paused') && (
          <div className="absolute top-0 inset-x-0 p-3 flex items-start justify-between gap-2 pointer-events-none">
            <div className="flex gap-2 flex-wrap">
              <div className="rounded-xl bg-black/45 backdrop-blur px-3 py-2 text-white">
                <div className="text-[11px] opacity-70">שלב</div>
                <div className="text-xl font-bold leading-none">{hud.level}</div>
              </div>
              <div className="rounded-xl bg-black/45 backdrop-blur px-3 py-2 text-white">
                <div className="text-[11px] opacity-70">ניקוד</div>
                <div className="text-xl font-bold leading-none tabular-nums">{hud.score.toLocaleString()}</div>
              </div>
              <div className="rounded-xl bg-black/45 backdrop-blur px-3 py-2 text-amber-300">
                <div className="text-[11px] opacity-70 text-white">ניצוצות</div>
                <div className="text-xl font-bold leading-none tabular-nums flex items-center gap-1">
                  <Sparkles className="w-4 h-4" /> {hud.collected}/{hud.total}
                </div>
              </div>
              {hud.combo > 1 && (
                <div className="rounded-xl bg-amber-400 text-amber-950 px-3 py-2 font-bold self-center animate-pulse">
                  רצף x{hud.combo}
                </div>
              )}
            </div>
            <div className="flex items-center gap-2 pointer-events-auto">
              <div className="flex gap-0.5 rounded-xl bg-black/45 backdrop-blur px-3 py-2.5">
                {[0, 1, 2].map((i) => (
                  <Heart key={i} className={`w-5 h-5 ${i < hud.lives ? 'fill-rose-500 text-rose-500' : 'text-white/30'}`} />
                ))}
              </div>
              <button onClick={() => gameRef.current?.toggleMute()} className="rounded-xl bg-black/45 backdrop-blur p-2.5 text-white hover:bg-black/60" aria-label="השתקה">
                {hud.muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
              </button>
              <button onClick={() => gameRef.current?.togglePause()} className="rounded-xl bg-black/45 backdrop-blur p-2.5 text-white hover:bg-black/60" aria-label="השהיה">
                {state === 'paused' ? <Play className="w-5 h-5" /> : <Pause className="w-5 h-5" />}
              </button>
              <button onClick={fullscreen} className="rounded-xl bg-black/45 backdrop-blur p-2.5 text-white hover:bg-black/60" aria-label="מסך מלא">
                <Maximize2 className="w-5 h-5" />
              </button>
            </div>
          </div>
        )}

        {state === 'playing' && hud.message && (
          <div className="absolute top-24 inset-x-0 flex justify-center pointer-events-none">
            <div className="rounded-full bg-black/60 text-white px-5 py-2 text-lg font-bold">{hud.message}</div>
          </div>
        )}

        {state === 'playing' && touch && (
          <>
            <Joystick gameRef={gameRef} />
            <div className="absolute bottom-8 right-6 flex flex-col items-center gap-3">
              <div className="flex gap-3">
                <button className="w-12 h-12 rounded-full bg-white/20 border border-white/40 text-white flex items-center justify-center touch-none"
                  onPointerDown={() => gameRef.current?.rotateCamera(0.5)} aria-label="סיבוב מצלמה">
                  <RotateCcw className="w-5 h-5" />
                </button>
                <button className="w-12 h-12 rounded-full bg-white/20 border border-white/40 text-white flex items-center justify-center touch-none"
                  onPointerDown={() => gameRef.current?.rotateCamera(-0.5)} aria-label="סיבוב מצלמה">
                  <RotateCw className="w-5 h-5" />
                </button>
              </div>
              <button
                className="w-20 h-20 rounded-full bg-amber-400/90 text-amber-950 font-bold text-lg shadow-lg active:scale-95 touch-none"
                onPointerDown={() => { if (gameRef.current) gameRef.current.input.jumpQueued = true; }}
              >
                קפיצה
              </button>
            </div>
          </>
        )}

        {/* Menus */}
        {showOverlay && (
          <div className="absolute inset-0 flex items-center justify-center p-4 bg-gradient-to-b from-indigo-950/40 via-transparent to-indigo-950/60">
            <div className="w-full max-w-md rounded-3xl bg-white/90 dark:bg-slate-900/90 backdrop-blur-md shadow-2xl p-6 text-center space-y-4">
              {error ? (
                <>
                  <h2 className="text-2xl font-bold">אופס, משהו השתבש</h2>
                  <p className="text-sm text-muted-foreground break-words" dir="ltr">{error}</p>
                </>
              ) : state === 'loading' ? (
                <>
                  <div className="mx-auto w-12 h-12 border-4 border-amber-200 border-t-amber-500 rounded-full animate-spin" />
                  <h2 className="text-xl font-bold">בונים אי חדש…</h2>
                  <p className="text-sm text-muted-foreground">מייצרים שטח, פיזיקה ומפת ניווט</p>
                </>
              ) : state === 'ready' ? (
                <>
                  <div className="text-5xl">✨🏝️</div>
                  <h2 className="text-3xl font-extrabold bg-gradient-to-l from-amber-500 to-pink-500 bg-clip-text text-transparent">אי הניצוצות</h2>
                  <p className="text-sm text-muted-foreground">
                    גלגלו את כדור האור על האי, אספו את כל הניצוצות הזהובים והתחמקו מיצורי הצל.
                    כל שלב מייצר אי חדש ויותר יצורים!
                  </p>
                  <div className="grid grid-cols-2 gap-2 text-sm text-right">
                    <div className="rounded-xl bg-muted p-2"><b>WASD / חיצים</b><br />תנועה</div>
                    <div className="rounded-xl bg-muted p-2"><b>רווח</b><br />קפיצה</div>
                    <div className="rounded-xl bg-muted p-2"><b>גרירת עכבר / Q E</b><br />סיבוב מצלמה</div>
                    <div className="rounded-xl bg-muted p-2"><b>Shift</b><br />ריצה מהירה</div>
                  </div>
                  <button onClick={start} className="w-full rounded-2xl bg-gradient-to-l from-amber-400 to-pink-500 text-white font-bold text-xl py-3 shadow-lg hover:brightness-110 active:scale-[0.98] transition">
                    שחקו!
                  </button>
                  {hud.best > 0 && <p className="text-xs text-muted-foreground flex items-center justify-center gap-1"><Trophy className="w-3.5 h-3.5" /> שיא: {hud.best.toLocaleString()}</p>}
                  <details className="text-right text-xs text-muted-foreground">
                    <summary className="cursor-pointer">ממה המשחק בנוי?</summary>
                    <ul className="mt-2 space-y-1">
                      {TECH.map((t) => <li key={t.name}><b dir="ltr">{t.name}</b>: {t.role}</li>)}
                    </ul>
                  </details>
                </>
              ) : state === 'paused' ? (
                <>
                  <h2 className="text-2xl font-bold">הפסקה</h2>
                  <button onClick={start} className="w-full rounded-2xl bg-primary text-primary-foreground font-bold text-lg py-3">המשך</button>
                </>
              ) : state === 'levelComplete' ? (
                <>
                  <div className="text-5xl">🎉</div>
                  <h2 className="text-2xl font-bold">שלב {hud.level} הושלם!</h2>
                  <p className="text-muted-foreground">{hud.message}</p>
                  <p className="text-3xl font-extrabold tabular-nums">{hud.score.toLocaleString()}</p>
                  <button onClick={start} className="w-full rounded-2xl bg-gradient-to-l from-emerald-400 to-teal-500 text-white font-bold text-xl py-3 shadow-lg hover:brightness-110">
                    לאי הבא ←
                  </button>
                </>
              ) : state === 'gameOver' ? (
                <>
                  <div className="text-5xl">💫</div>
                  <h2 className="text-2xl font-bold">המשחק נגמר</h2>
                  <p className="text-muted-foreground">הגעתם לשלב {hud.level}</p>
                  <p className="text-3xl font-extrabold tabular-nums">{hud.score.toLocaleString()}</p>
                  <p className="text-sm flex items-center justify-center gap-1"><Trophy className="w-4 h-4 text-amber-500" /> שיא: {hud.best.toLocaleString()}</p>
                  <button onClick={start} className="w-full rounded-2xl bg-gradient-to-l from-amber-400 to-pink-500 text-white font-bold text-xl py-3 shadow-lg hover:brightness-110">
                    שחקו שוב
                  </button>
                </>
              ) : null}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
