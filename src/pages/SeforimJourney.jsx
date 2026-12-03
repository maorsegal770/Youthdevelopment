import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Home, Maximize2, Pause, Play, Volume2, VolumeX, Star, Lock, RotateCcw, RotateCw, Languages } from 'lucide-react';
import { SeforimGame } from '@/game/seforim/SeforimGame';
import { UI, CHAPTERS, QUIZ, SHOP_BOOKS, SHOP_TIPS, INTRO_SCENES, INTRO_UI, TOASTS, CLUES, CLUE_UI, RHYTHM_UI, HEROES, POWERS, EXTRA_UI, STORE_UI, FUNNEL_UI, BONUS_UI, ABOUT_UI, READING_CORNER, toSpoken } from '@/game/seforim/content';
import { STORE, decodeCode, loadLicense, saveLicense } from '@/game/seforim/license';
import Joystick from '@/components/game/Joystick';
import { STYLE_UI } from '@/game/seforim/styles';
import alterRebbeCover from '@/game/seforim/images/alter-rebbe-maamarim-cover.jpg?url';
import { SEFER_PAGES, SEFER_FULL_URL } from '@/game/seforim/sefer-pages';
import { track } from '@/game/seforim/analytics';
import '@fontsource/frank-ruhl-libre/hebrew-900.css';
import '@fontsource/frank-ruhl-libre/latin-900.css';
import '@fontsource/suez-one/hebrew.css';
import '@fontsource/suez-one/latin.css';
import '@fontsource/amatic-sc/hebrew-700.css';
import '@fontsource/amatic-sc/latin-700.css';

// Test build (VITE_TEST_BUILD=1): every chapter open, no licence needed, separate saved progress.
const TEST_BUILD = import.meta.env.VITE_TEST_BUILD === '1';
const STORE_KEY = TEST_BUILD ? 'seforim-journey-test' : 'seforim-journey-v1';
// The game is free for everyone: no store, no licence codes; chapters open by playing.
const FREE_GAME = true;
const OBJECTIVE_LABELS = {
  books: { he: 'ספרים', en: 'Books' },
  crates: { he: 'ארגזים ברכבת', en: 'Crates on the train' },
  saved: { he: 'ארגזים שניצלו', en: 'Crates saved' },
  lost: { he: 'נפלו למים', en: 'Fell in the sea' },
  camera: { he: 'מצלמה נסתרת', en: 'Hidden camera' },
  returned: { he: 'ספרים שהוחזרו למדף', en: 'Books back on the shelf' },
  stars: { he: 'כוכבים', en: 'Stars' },
  voyage: { he: 'הדרך לאמריקה (%)', en: 'Way to America (%)' },
  hits: { he: 'פגיעות בקרחונים', en: 'Iceberg bumps' },
  door: { he: 'היכנסו ל-770', en: 'Go into 770' },
  bonus: { he: 'ספרי מגדל (בונוס)', en: 'Tower books (bonus)' },
  joinDance: { he: 'היכנסו למעגל הריקודים', en: 'Join the dancing circle' },
  days: { he: 'ימי שמחה', en: 'Days of joy' },
};

const DEFAULT_PROGRESS = { unlocked: 1, stars: {}, hero: 'boy', lang: 'he', quizDone: false, introSeen: false, voiceOn: true, played: false, cards: [], style: 'gold' };

// The game's art direction (chosen: golden sunset). Other styles stay available in styles.js.
const ART_STYLE = 'gold';

const powersFor = (stars) => Object.fromEntries(POWERS.map((p) => [p.id, !!stars[p.after]]));

// Recorded narration (ElevenLabs, voice "Bill"; see tools/make-narration.mjs). Bundled as separate files.
const NARRATION = import.meta.glob('../game/seforim/narration/*.mp3', { eager: true, query: '?url', import: 'default' });
const sayAudioUrl = (chapter, line, lang) => NARRATION[`../game/seforim/narration/say_${chapter}_${line + 1}_${lang}.mp3`] || '';
const introAudioUrl = (lang, i) => NARRATION[`../game/seforim/narration/intro_${lang}_${String(i + 1).padStart(2, '0')}.mp3`] || '';

function loadProgress() {
  try {
    const p = JSON.parse(localStorage.getItem(STORE_KEY));
    if (p && typeof p === 'object') return { ...DEFAULT_PROGRESS, ...p };
  } catch { /* ignore */ }
  return { ...DEFAULT_PROGRESS };
}

function saveProgress(p) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(p)); } catch { /* ignore */ }
}

function speak(text, lang, onEnd) {
  try {
    const synth = window.speechSynthesis;
    if (!synth) return false;
    const voices = synth.getVoices();
    if (voices.length && !voices.some((v) => v.lang?.toLowerCase().startsWith(lang === 'he' ? 'he' : 'en'))) return false;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang === 'he' ? 'he-IL' : 'en-US';
    u.rate = 0.9;
    if (onEnd) { u.onend = onEnd; u.onerror = onEnd; }
    synth.speak(u);
    return true;
  } catch { return false; }
}

function Stars({ n, size = 'w-6 h-6' }) {
  return (
    <div className="flex gap-1 justify-center" dir="ltr">
      {[0, 1, 2].map((i) => (
        <Star key={i} className={`${size} ${i < n ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`} />
      ))}
    </div>
  );
}

// Parchment cards with a gold rim – the golden-sunset UI. Deliberately the same in light and dark mode.
const Card = ({ children, wide = false }) => (
  <div className={`seforim-card w-full ${wide ? 'max-w-2xl' : 'max-w-md'} max-h-full overflow-y-auto rounded-3xl bg-gradient-to-b from-[#fffaf0]/97 to-[#f8ead2]/97 text-[#3a2414] border-2 border-[#e6c48a] backdrop-blur shadow-[0_20px_60px_rgba(60,20,10,0.45)] p-5 md:p-6 text-center space-y-4`}>
    {children}
  </div>
);

// All main buttons share the golden-hour gradient so the UI reads as one world.
// eslint-disable-next-line no-unused-vars
const BigButton = ({ children, onClick, color, disabled }) => (
  <button
    onClick={onClick}
    disabled={disabled}
    className="w-full rounded-2xl bg-gradient-to-b from-[#ffd98a] to-[#d9782b] text-[#3b1a05] font-extrabold text-xl py-3 border-2 border-[#fff0c8] shadow-[0_8px_24px_rgba(217,120,43,0.45)] hover:brightness-105 active:scale-[0.98] transition disabled:opacity-50"
  >
    {children}
  </button>
);

// appMode: full-screen layout for the app builds (no page chrome around the game).
// fullAccess: skip the demo lock (the youth programme's own app).
export default function SeforimJourney({ appMode = false, fullAccess = false }) {
  const wrapRef = useRef(null);
  const mountRef = useRef(null);
  const gameRef = useRef(null);
  const [progress, setProgress] = useState(loadProgress);
  const [screen, setScreen] = useState('title');
  const [hud, setHud] = useState({ state: 'loading', objectives: [] });
  const [fact, setFact] = useState(null);
  const [toast, setToast] = useState(null);
  const [corner, setCorner] = useState(false); // the Alter Rebbe's reading corner card
  const [reader, setReader] = useState(false); // in-game sefer reader
  const [say, setSay] = useState(null);
  const [banner, setBanner] = useState(null);
  const bannerTimer = useRef(null);
  const [pops, setPops] = useState([]);
  const [hint, setHint] = useState(false);
  const [shareMsg, setShareMsg] = useState(null);
  const toastTimer = useRef(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [touch, setTouch] = useState(false);
  const [introIdx, setIntroIdx] = useState(-1);
  const [license, setLicense] = useState(() => (fullAccess || TEST_BUILD || FREE_GAME ? { type: 'full' } : loadLicense()));
  const licensed = !!license;
  const lang = progress.lang;
  const langRef = useRef(lang);
  langRef.current = lang;
  // anonymous statistics: one 'session' each time the game is opened (off until configured)
  useEffect(() => { track('session', { lang: langRef.current }); }, []);
  const voiceOn = progress.voiceOn ?? true;
  const t = UI[lang];
  const dir = lang === 'he' ? 'rtl' : 'ltr';

  const update = useCallback((patch) => {
    setProgress((p) => {
      const next = { ...p, ...patch };
      saveProgress(next);
      return next;
    });
  }, []);

  useEffect(() => {
    setTouch(window.matchMedia?.('(pointer: coarse)').matches ?? false);
    const game = new SeforimGame(mountRef.current, {
      onHud: setHud,
      onEvent: (e) => {
        if (e.type === 'fact' || e.type === 'clues') {
          if (e.type === 'fact' && e.inline) {
            // shown inside the rhythm game's between-rounds card; only the album records it
          } else if (e.type === 'fact' && !e.blocking) {
            // non-blocking: a strip at the bottom while the game keeps going
            setBanner({ ...e, id: Date.now() });
            clearTimeout(bannerTimer.current);
            bannerTimer.current = setTimeout(() => setBanner(null), 6000);
          } else {
            setFact(e);
          }
          const idx = e.type === 'clues' ? e.factIndex : e.index;
          const key = `${e.chapter}:${idx}`;
          setProgress((p) => {
            if ((p.cards || []).includes(key)) return p;
            const next = { ...p, cards: [...(p.cards || []), key] };
            saveProgress(next);
            return next;
          });
        }
        if (e.type === 'say') setSay(e.text ? e : null);
        if (e.type === 'pop') {
          const id = Date.now() + Math.random();
          setPops((ps) => [...ps.slice(-3), { ...e, id }]);
          setTimeout(() => setPops((ps) => ps.filter((x) => x.id !== id)), 1300);
        }
        if (e.type === 'complete') {
          setResult(e);
          track('chapter_done', { chapter: e.chapter, stars: e.stars, lang: langRef.current });
          // finishing a chapter completes its page in the album
          const ch = CHAPTERS.find((c) => c.id === e.chapter);
          setProgress((p) => {
            const keys = (ch?.facts || []).map((_, i) => `${e.chapter}:${i}`);
            const next = { ...p, cards: [...new Set([...(p.cards || []), ...keys])] };
            saveProgress(next);
            return next;
          });
        }
        if (e.type === 'corner') setCorner(true);
        if (e.type === 'toast') {
          setToast({ ...e, id: Date.now() });
          clearTimeout(toastTimer.current);
          toastTimer.current = setTimeout(() => setToast(null), 2600);
        }
      },
    });
    gameRef.current = game;
    if (import.meta.env.DEV) window.__seforimGame = game;
    const initial = loadProgress();
    game.setCharacter(initial.hero);
    game.powers = powersFor(initial.stars || {});
    game.styleName = ART_STYLE;
    // realistic people and library, tower books as a bonus: all chapters, every build
    game.bonusTowers = true;
    game.realLibrary = true;
    game.realPeople = true;
    game.init()
      .then(() => game.loadChapter('lubavitch', { lang: initial.lang }))
      .catch((e) => { console.error(e); setError(e?.code === 'webgl' ? 'webgl' : e?.message || String(e)); });
    return () => {
      window.speechSynthesis?.cancel();
      game.dispose();
      gameRef.current = null;
    };
  }, []);

  // character voices: play each speech-bubble line and hold the next bubble until it ends
  useEffect(() => {
    if (!say || !voiceOn || hud.muted || say.line === undefined) return undefined;
    const url = sayAudioUrl(say.chapter, say.line, lang);
    if (!url) return undefined;
    const a = new Audio(url);
    a.addEventListener('loadedmetadata', () => gameRef.current?.holdSpeech(a.duration), { once: true });
    a.play().catch(() => {});
    return () => { a.pause(); a.removeAttribute('src'); };
  }, [say, voiceOn, hud.muted, lang]);

  const playIntro = async () => {
    setScreen('intro');
    setIntroIdx(-1);
    try {
      await gameRef.current.loadChapter('intro', { lang });
      gameRef.current.startCinematic();
      setIntroIdx(0);
    } catch (e) {
      console.error(e);
      setError(e?.message || String(e));
    }
  };

  const endIntro = useCallback(() => {
    window.speechSynthesis?.cancel();
    setIntroIdx(-1);
    update({ introSeen: true });
    setScreen('map');
    gameRef.current?.loadChapter('lubavitch', { lang });
  }, [lang, update]);

  useEffect(() => {
    if (screen !== 'intro' || introIdx < 0) return undefined;
    const scene = INTRO_SCENES[introIdx];
    let cancelled = false;
    let started = false;
    let timerDone = false;
    let speechDone = true;
    let audio = null;
    const timers = [];
    const next = () => {
      if (cancelled) return;
      cancelled = true;
      if (introIdx + 1 < INTRO_SCENES.length) setIntroIdx(introIdx + 1);
      else endIntro();
    };
    const begin = (dur) => {
      if (cancelled || started) return;
      started = true;
      gameRef.current?.setIntroScene(introIdx, dur);
      timers.push(setTimeout(() => { timerDone = true; if (speechDone) next(); }, dur * 1000));
      timers.push(setTimeout(next, (dur + 8) * 1000)); // safety net if speech never reports its end
    };
    const useSpeech = () => {
      if (cancelled || started) return;
      speechDone = !speak(toSpoken(scene[lang], lang), lang, () => { speechDone = true; if (timerDone) next(); });
      begin(scene.dur);
    };
    if (!voiceOn) begin(scene.dur);
    else {
      audio = new Audio(introAudioUrl(lang, introIdx));
      audio.preload = 'auto';
      // warm up the next scene's recording while this one plays
      if (introIdx + 1 < INTRO_SCENES.length) {
        const nextAudio = new Audio(introAudioUrl(lang, introIdx + 1));
        nextAudio.preload = 'auto';
      }
      // the recording is preferred; fall back to the device voice only if it really cannot load
      timers.push(setTimeout(useSpeech, 5000));
      audio.addEventListener('loadedmetadata', () => {
        if (cancelled || started) return;
        audio.play().catch(() => {});
        begin(Math.max(scene.dur * 0.6, audio.duration + 0.8));
      }, { once: true });
      audio.addEventListener('error', useSpeech, { once: true });
    }
    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
      if (audio) { audio.pause(); audio.removeAttribute('src'); }
      window.speechSynthesis?.cancel();
    };
  }, [screen, introIdx, lang, voiceOn, endIntro]);

  const openChapter = async (index, { quizDone = progress.quizDone } = {}) => {
    const ch = CHAPTERS[index];
    setResult(null);
    setFact(null);
    setCorner(false);
    setReader(false);
    if (index > 0 && !licensed) { setScreen('store'); return; }
    if (ch.id === 'home') { setScreen('shop'); return; }
    if (ch.id === 'celebration' && !quizDone) { setScreen('quiz'); return; }
    setScreen('game');
    track('chapter_start', { chapter: ch.id, lang });
    try {
      await gameRef.current.loadChapter(ch.id, { lang });
    } catch (e) {
      console.error(e);
      setError(e?.message || String(e));
    }
  };

  // the niggun "Didan Notzach" on the title and map screens. Browsers allow sound only after the
  // first touch or key, so the first time it starts with that; later (back from a chapter) at once.
  useEffect(() => {
    if (screen !== 'title' && screen !== 'map') return undefined;
    const begin = () => {
      const g = gameRef.current;
      if (!g) return;
      g.sfx.unlock();
      g.music.play('intro');
    };
    if (gameRef.current?.sfx.ctx) { begin(); return undefined; }
    window.addEventListener('pointerdown', begin, { once: true });
    window.addEventListener('keydown', begin, { once: true });
    return () => {
      window.removeEventListener('pointerdown', begin);
      window.removeEventListener('keydown', begin);
    };
  }, [screen]);

  // the 30-second hook: one tap and you are walking towards a glowing book
  const quickPlay = () => {
    window.speechSynthesis?.cancel();
    gameRef.current?.sfx.unlock();
    update({ played: true });
    setScreen('game');
    setHint(true);
    setTimeout(() => setHint(false), 7000);
    const g = gameRef.current;
    if (g?.L?.id === 'lubavitch' && g.state === 'intro') { track('chapter_start', { chapter: 'lubavitch', lang }); g.start(); }
    else openChapter(0).then(() => gameRef.current?.start());
  };

  const share = async (stars) => {
    const ui = FUNNEL_UI[lang];
    const text = ui.shareText.replace('{stars}', '⭐'.repeat(stars || 1));
    const url = window.location.href.split('#')[0];
    try {
      if (navigator.share) {
        await navigator.share({ title: t.title, text, url });
        return;
      }
    } catch { /* fall back to copying */ }
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      setShareMsg(ui.shared);
    } catch {
      setShareMsg(`${text} ${url}`);
    }
  };

  const recordResult = () => {
    const idx = CHAPTERS.findIndex((c) => c.id === result.chapter);
    const stars = { ...progress.stars, [result.chapter]: Math.max(progress.stars[result.chapter] || 0, result.stars) };
    update({ stars, unlocked: Math.max(progress.unlocked, idx + 2) });
    if (gameRef.current) gameRef.current.powers = powersFor(stars);
    return idx;
  };

  const finishChapter = () => {
    const idx = recordResult();
    openChapter(idx + 1);
  };

  const dismissFact = () => {
    window.speechSynthesis?.cancel();
    setFact(null);
    gameRef.current?.start();
  };

  // iPhone Safari has no element fullscreen; home-screen web apps are full screen already.
  const canFullscreen = typeof document !== 'undefined' && !!document.fullscreenEnabled;
  const fullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else wrapRef.current?.requestFullscreen?.();
  };

  const chapterIndex = CHAPTERS.findIndex((c) => c.id === hud.chapter);
  const chapter = CHAPTERS[chapterIndex];
  const totalStars = Object.values(progress.stars).reduce((a, b) => a + b, 0);
  const inGame = screen === 'game';
  const st = hud.state;

  return (
    <div className={`seforim-ui ${appMode ? 'flex flex-col h-full' : 'space-y-3'}`} dir={dir}>
      <style>{`.seforim-ui .seforim-card h2, .seforim-ui .seforim-card h3 { font-family: "Frank Ruhl Libre", serif; font-weight: 900; color: #5a2a10; }
        .seforim-ui .seforim-card .text-muted-foreground { color: #7a5a40; }
        .seforim-ui .seforim-card .bg-muted { background: #f1dfbf; }`}</style>
      <div className={`items-center justify-between flex-wrap gap-2 ${appMode ? 'hidden' : 'flex'}`}>
        <div>
          <h1 className="text-2xl md:text-3xl font-bold flex items-center gap-2">
            <BookOpen className="w-7 h-7 text-amber-600" /> {t.title}
          </h1>
          {!appMode && <p className="text-muted-foreground text-sm">{t.subtitle}</p>}
        </div>
        <button
          onClick={() => update({ lang: lang === 'he' ? 'en' : 'he' })}
          className="flex items-center gap-1.5 rounded-xl border px-3 py-2 text-sm font-medium hover:bg-muted"
        >
          <Languages className="w-4 h-4" /> {t.lang}
        </button>
      </div>

      <div
        ref={wrapRef}
        className={`relative w-full overflow-hidden bg-slate-900 select-none ${appMode ? 'flex-1 min-h-0' : 'rounded-2xl shadow-xl'}`}
        style={appMode ? undefined : { height: 'max(500px, calc(100vh - 12rem))' }}
      >
        <div ref={mountRef} className="absolute inset-0" dir="ltr" />

        {TEST_BUILD && (
          <div className="absolute bottom-2 left-2 z-30 pointer-events-none rounded-full bg-fuchsia-600/90 text-white text-[11px] font-bold px-2.5 py-1 shadow" dir="rtl">
            🧪 {lang === 'he' ? 'גרסת בדיקות · כל הפרקים פתוחים' : 'Test build · all chapters open'}
          </div>
        )}

        {/* ---------------- HUD */}
        {inGame && (st === 'playing' || st === 'paused' || st === 'reading' || st === 'rhythm') && (
          <div className="absolute top-0 inset-x-0 p-3 flex items-start justify-between gap-2 pointer-events-none">
            <div className="rounded-2xl bg-[#2a1220]/60 border border-[#ffcf8a]/30 backdrop-blur px-4 py-2 text-[#fff3dc] space-y-1 max-w-[60%]">
              <div className="text-xs opacity-75">{chapter?.emoji} {t.chapter} {chapterIndex + 1}: {chapter?.title[lang]}</div>
              {hud.score > 0 && <div className="text-lg font-black text-amber-300 tabular-nums">⭐ <bdi>{hud.score.toLocaleString()}</bdi></div>}
              {hud.objectives.filter((o) => o.key !== 'lost' || o.have > 0).map((o) => (
                <div key={o.key} className="font-bold text-sm md:text-base flex items-center gap-2">
                  <span className={o.need && o.have >= o.need ? 'text-emerald-300' : ''}>
                    {o.need && o.have >= o.need ? '✅ ' : ''}{OBJECTIVE_LABELS[o.key][lang]}:
                  </span>
                  <span className="tabular-nums" dir="ltr">{o.need ? `${o.have}/${o.need}` : o.have}</span>
                  {o.icons && (
                    <span className="flex gap-0.5" dir="ltr">
                      {o.icons.map((k, i) => <span key={k} className={o.found?.[i] ? '' : 'opacity-35 grayscale'}>{CLUES[k].icon}</span>)}
                    </span>
                  )}
                  {o.next && <span className="rounded-md bg-amber-400 text-amber-950 px-1.5 text-xs">{lang === 'he' ? `הבא: ${o.next}'` : `next: Vol. ${'אבגד'.indexOf(o.next) + 1}`}</span>}
                </div>
              ))}
              {hud.carried > 0 && <div className="text-amber-300 text-sm font-bold">📚 {t.carrying}: {hud.carried}</div>}
              {hud.timeLeft !== null && hud.timeLeft !== undefined && (
                <div className={`text-sm font-bold tabular-nums ${hud.timeLeft <= 40 ? 'text-rose-300 animate-pulse' : 'text-sky-200'}`} dir="ltr">
                  🚂 {Math.floor(hud.timeLeft / 60)}:{String(hud.timeLeft % 60).padStart(2, '0')}
                </div>
              )}
            </div>
            <div className="flex gap-2 pointer-events-auto">
              {st === 'playing' && hud.chapter !== 'celebration' && (
                <button onClick={() => gameRef.current?.callDove()} className="rounded-xl bg-amber-400/90 px-2.5 py-1.5 text-2xl leading-none shadow-lg active:scale-95 transition" aria-label={FUNNEL_UI[lang].dove} title={FUNNEL_UI[lang].dove}>
                  🕊️
                </button>
              )}
              <button onClick={() => gameRef.current?.toggleMute()} className="rounded-xl bg-black/50 p-2.5 text-white" aria-label={t.sound}>
                {hud.muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
              </button>
              <button onClick={() => gameRef.current?.togglePause()} className="rounded-xl bg-black/50 p-2.5 text-white" aria-label={t.paused}>
                {st === 'paused' ? <Play className="w-5 h-5" /> : <Pause className="w-5 h-5" />}
              </button>
              {canFullscreen && (
                <button onClick={fullscreen} className="rounded-xl bg-black/50 p-2.5 text-white" aria-label="fullscreen">
                  <Maximize2 className="w-5 h-5" />
                </button>
              )}
            </div>
          </div>
        )}

        {inGame && st === 'playing' && touch && (
          <>
            <Joystick gameRef={gameRef} />
            <div className="absolute bottom-8 right-6 flex flex-col items-center gap-3" dir="ltr">
              <div className="flex gap-3">
                <button className="w-12 h-12 rounded-full bg-white/25 border border-white/50 text-white flex items-center justify-center touch-none" onPointerDown={() => gameRef.current?.rotateCamera(0.5)} aria-label="rotate left"><RotateCcw className="w-5 h-5" /></button>
                <button className="w-12 h-12 rounded-full bg-white/25 border border-white/50 text-white flex items-center justify-center touch-none" onPointerDown={() => gameRef.current?.rotateCamera(-0.5)} aria-label="rotate right"><RotateCw className="w-5 h-5" /></button>
              </div>
              <button className="w-20 h-20 rounded-full bg-amber-400/90 text-amber-950 font-bold shadow-lg active:scale-95 touch-none" onPointerDown={() => { if (gameRef.current) gameRef.current.input.jumpQueued = true; }}>
                {t.jump}
              </button>
            </div>
          </>
        )}

        {inGame && toast && TOASTS[toast.key] && (
          <div key={toast.id} className="absolute top-24 inset-x-0 flex justify-center pointer-events-none z-10">
            <div className="rounded-full bg-black/70 text-white px-5 py-2 text-base md:text-lg font-bold shadow-lg">
              {TOASTS[toast.key][lang].replace('{need}', toast.need ?? '').replace('{v}', toast.v ?? '').replace('{n}', toast.n ?? '')}
            </div>
          </div>
        )}

        {inGame && pops.map((p, i) => (
          <div key={p.id} className="absolute inset-x-0 top-[38%] flex justify-center pointer-events-none z-10" style={{ transform: `translateY(${-i * 8}px)` }}>
            <div className="text-4xl md:text-5xl font-black text-amber-300 drop-shadow-[0_3px_10px_rgba(0,0,0,0.7)] animate-in fade-in zoom-in-50 slide-in-from-bottom-6 duration-300" dir="ltr">
              {p.text}{p.combo > 1 && <span className="text-2xl text-pink-300 ms-2">x{p.combo} {FUNNEL_UI[lang].combo}!</span>}
            </div>
          </div>
        ))}

        {inGame && banner && st !== 'complete' && (
          <div key={banner.id} className="absolute inset-x-0 bottom-28 md:bottom-6 flex justify-center px-3 pointer-events-none z-10 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="max-w-xl rounded-2xl bg-[#fffaf0]/97 text-[#3a2414] shadow-2xl border-2 border-[#e6c48a] px-4 py-2.5 flex gap-3 items-start" dir={dir}>
              <span className="text-2xl">💡</span>
              <div>
                <div className="text-xs font-bold text-amber-700">{t.didYouKnow}</div>
                <div className="text-base md:text-lg font-semibold leading-snug">{CHAPTERS.find((c) => c.id === banner.chapter)?.facts[banner.index]?.[lang]}</div>
              </div>
            </div>
          </div>
        )}

        {inGame && hint && st === 'playing' && (
          <div className={`absolute pointer-events-none z-10 ${touch ? 'bottom-44 left-4' : 'bottom-6 inset-x-0 flex justify-center'}`}>
            <div className="rounded-full bg-black/70 text-white font-bold px-4 py-2 animate-pulse" dir={dir}>{touch ? FUNNEL_UI[lang].hintTouch : FUNNEL_UI[lang].hintKeys}</div>
          </div>
        )}

        {inGame && st === 'rhythm' && <RhythmLane gameRef={gameRef} lang={lang} />}
        {inGame && st === 'playing' && <DoveMarker gameRef={gameRef} touch={touch} />}
        {inGame && st === 'playing' && say && <SpeechBubble gameRef={gameRef} say={say} lang={lang} touch={touch} />}

        {reader && <SeferReader lang={lang} onClose={() => setReader(false)} />}

        {/* ---------------- overlays */}
        {(() => {
          let content = null;
          if (screen === 'intro' && !error) {
            return <IntroOverlay lang={lang} t={t} idx={introIdx} narration={voiceOn} onToggleNarration={() => update({ voiceOn: !voiceOn })} onSkip={endIntro} />;
          }
          if (error) {
            content = error === 'webgl' ? (
              <Card>
                <div className="text-4xl">🔒</div>
                <h2 className="text-xl font-bold">{t.webglTitle}</h2>
                <p className="text-sm">{t.webglText}</p>
                <ol className="text-sm text-start list-decimal ps-6 space-y-1">
                  {t.webglSteps.map((step) => <li key={step}>{step}</li>)}
                </ol>
                <p className="text-xs text-muted-foreground">{t.webglOther}</p>
                <BigButton onClick={() => window.location.reload()}>{t.retry}</BigButton>
              </Card>
            ) : (
              <Card><h2 className="text-xl font-bold">⚠️</h2><p className="text-sm break-words" dir="ltr">{error}</p></Card>
            );
          } else if (screen === 'title') {
            const fu = FUNNEL_UI[lang];
            const ready = !!hud.chapter;
            const sty = ART_STYLE;
            const ui = STYLE_UI[sty];
            return (
              <div className={`absolute inset-0 flex flex-col justify-between ${ui.overlay} animate-in fade-in duration-700`}>
                <div className="flex justify-between items-start p-3 gap-2" dir="ltr">
                  <span />
                  <button onClick={() => update({ lang: lang === 'he' ? 'en' : 'he' })} className={`rounded-full backdrop-blur text-sm font-semibold px-3 py-1.5 border flex items-center gap-1.5 ${sty === 'paint' ? 'bg-[#3b2a1a]/80 text-white border-[#3b2a1a]' : 'bg-white/20 text-white border-white/30'}`}>
                    <Languages className="w-4 h-4" /> {t.lang}
                  </button>
                </div>
                <div className="text-center px-4 space-y-2 -mt-2 mb-auto animate-in fade-in slide-in-from-top-6 duration-1000 delay-[1800ms] fill-mode-both">
                  <div className={`${ui.kicker} font-bold tracking-wide text-base md:text-lg drop-shadow`} style={{ fontFamily: ui.font }}>{lang === 'he' ? "ה' טבת" : 'Hey Teves'}</div>
                  <h2 className={`${sty === 'paint' ? 'text-7xl md:text-8xl' : 'text-5xl md:text-7xl'} font-black ${ui.title} leading-none`} style={{ fontFamily: ui.font }}>
                    {lang === 'he' ? 'מסע הספרים' : 'The Journey of the Books'}
                  </h2>
                  <p className={`${ui.sub || 'text-white/90'} text-base md:text-xl font-medium drop-shadow`}>{fu.tagline}</p>
                </div>
                <div className="flex flex-col items-center gap-3 p-6 pb-8">
                  <button
                    onClick={() => (progress.played && progress.stars.lubavitch ? setScreen('map') : quickPlay())}
                    disabled={!ready}
                    className={`group relative rounded-full bg-gradient-to-b ${ui.button} font-black text-2xl md:text-3xl px-12 py-4 hover:scale-105 active:scale-95 transition disabled:opacity-80`}
                    style={{ fontFamily: sty === 'classic' ? undefined : ui.font }}
                  >
                    {ready ? (
                      <span className="flex items-center gap-3"><Play className="w-7 h-7 fill-current" /> {progress.played && progress.stars.lubavitch ? fu.continue : fu.playNow}</span>
                    ) : (
                      <span className="flex items-center gap-3 text-xl"><span className="w-5 h-5 border-4 border-amber-900/30 border-t-amber-900 rounded-full animate-spin" /> {fu.loadingHook}</span>
                    )}
                    {ready && <span className="absolute -inset-1 rounded-full ring-4 ring-amber-200/50 animate-pulse pointer-events-none" />}
                  </button>
                  <div className={`flex gap-4 ${ui.links || 'text-white/90'} text-sm font-semibold`}>
                    <button onClick={playIntro} disabled={!ready} className="underline underline-offset-4">{fu.story}</button>
                    <button onClick={() => setScreen('map')} disabled={!ready} className="underline underline-offset-4">{fu.map}</button>
                  </div>
                </div>
              </div>
            );
          } else if (screen === 'map') {
            content = (
              <Card wide>
                <h2 className="text-2xl font-bold">🗺️ {t.map}</h2>
                <div className="flex items-center justify-center gap-1 text-amber-600 font-bold"><Star className="w-5 h-5 fill-amber-400 text-amber-400" /> {totalStars}</div>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  {CHAPTERS.map((c, i) => {
                    const locked = i + 1 > progress.unlocked && !TEST_BUILD;
                    const paid = i > 0 && !licensed;
                    return (
                      <button
                        key={c.id}
                        disabled={locked && !paid}
                        onClick={() => (paid ? setScreen('store') : openChapter(i))}
                        className={`relative rounded-2xl p-3 border-2 transition ${locked ? 'bg-muted/60 border-transparent opacity-60' : 'bg-gradient-to-b from-amber-50 to-orange-100 dark:from-slate-800 dark:to-slate-700 border-amber-300 hover:scale-[1.03]'}`}
                      >
                        <div className="text-xs text-muted-foreground">{t.chapter} {i + 1}</div>
                        <div className="text-4xl my-1">{locked ? '🔒' : c.emoji}</div>
                        <div className="font-bold">{c.title[lang]}</div>
                        {!locked && c.id !== 'home' && <Stars n={progress.stars[c.id] || 0} size="w-4 h-4" />}
                        {locked && <Lock className="w-4 h-4 absolute top-2 left-2 text-muted-foreground" />}
                        {paid && <div className="absolute -top-2 inset-x-0 mx-auto w-fit rounded-full bg-indigo-600 text-white text-[10px] font-bold px-2 py-0.5">{STORE_UI[lang].fullBadge}</div>}
                      </button>
                    );
                  })}
                </div>
                <div>
                  <p className="text-sm font-semibold mb-1">{t.chooseHero}</p>
                  <div className="flex flex-wrap justify-center gap-2">
                    {HEROES.map((h) => {
                      const locked = totalStars < h.stars && !TEST_BUILD;
                      return (
                        <button
                          key={h.id}
                          disabled={locked}
                          onClick={() => { update({ hero: h.id }); gameRef.current?.setCharacter(h.id); }}
                          className={`rounded-xl border-2 px-2 py-1 text-xs font-bold transition ${progress.hero === h.id ? 'border-amber-500 bg-amber-50 dark:bg-amber-950' : 'border-transparent bg-muted'} ${locked ? 'opacity-50' : ''}`}
                          title={locked ? EXTRA_UI[lang].needStars.replace('{n}', h.stars) : h.name[lang]}
                        >
                          <span className="text-xl me-1">{locked ? '🔒' : h.icon}</span>{h.name[lang]}
                        </button>
                      );
                    })}
                  </div>
                </div>
                {license && license.type !== 'full' && (
                  <p className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
                    ✅ {license.type === 'institution' ? STORE_UI[lang].licensedOrg.replace('{org}', license.org).replace('{d}', license.expires) : STORE_UI[lang].licensedFamily}
                  </p>
                )}
                {!licensed && (
                  <BigButton onClick={() => setScreen('store')} color="from-indigo-500 to-violet-600">{STORE_UI[lang].fullBadge}</BigButton>
                )}
                <div className="flex justify-center gap-4 flex-wrap">
                  <button className="text-sm font-semibold text-amber-700 dark:text-amber-400 underline" onClick={playIntro}>🎬 {INTRO_UI[lang].watchIntro}</button>
                  <button className="text-sm font-semibold text-indigo-700 dark:text-indigo-300 underline" onClick={() => setScreen('album')}>🃏 {EXTRA_UI[lang].album} ({(progress.cards || []).length})</button>
                  <button className="text-sm font-semibold text-slate-600 dark:text-slate-300 underline" onClick={() => setScreen('about')}>ℹ️ {ABOUT_UI[lang].title}</button>
                  <button className="text-xs text-muted-foreground underline" onClick={() => { update({ unlocked: 1, stars: {}, quizDone: false, cards: [] }); if (gameRef.current) gameRef.current.powers = {}; }}>{t.restart}</button>
                </div>
              </Card>
            );
          } else if (screen === 'store') {
            content = (
              <StoreScreen
                lang={lang}
                demoDone={!!progress.stars.lubavitch}
                onBack={() => setScreen('map')}
                onActivated={(lic) => { setLicense(lic); setScreen('map'); }}
              />
            );
          } else if (screen === 'about') {
            const ab = ABOUT_UI[lang];
            content = (
              <Card>
                <h2 className="text-2xl font-extrabold">{ab.title}</h2>
                <p className="text-sm">{ab.free}</p>
                <ul className="text-xs text-start space-y-1.5 text-muted-foreground" dir={dir}>
                  {ab.credits.map((c) => <li key={c}>• {c}</li>)}
                </ul>
                <BigButton onClick={() => setScreen('map')} color="from-emerald-400 to-teal-500">{t.backToMap}</BigButton>
              </Card>
            );
          } else if (screen === 'album') {
            content = <Album lang={lang} cards={progress.cards || []} stars={progress.stars} onBack={() => setScreen('map')} />;
          } else if (screen === 'quiz') {
            content = <Quiz lang={lang} t={t} onDone={() => { update({ quizDone: true }); openChapter(CHAPTERS.findIndex((c) => c.id === 'celebration'), { quizDone: true }); }} />;
          } else if (screen === 'shop') {
            content = <Shop lang={lang} t={t} coins={Math.max(3, totalStars)} onDone={() => setScreen('cert')} />;
          } else if (screen === 'cert') {
            content = (
              <Card>
                <div className="rounded-2xl border-4 border-double border-amber-500 p-5 space-y-3 bg-amber-50 dark:bg-slate-800">
                  <div className="text-5xl">🏅</div>
                  <h2 className="text-2xl font-extrabold text-amber-700 dark:text-amber-400">{t.certTitle}</h2>
                  <p>{t.certText}</p>
                  <div className="flex items-center justify-center gap-1 font-bold"><Star className="w-5 h-5 fill-amber-400 text-amber-400" /> {totalStars}</div>
                  <p className="text-sm text-muted-foreground">{lang === 'he' ? "ה' טבת – דידן נצח!" : 'Hey Teves – Didan Notzach!'}</p>
                </div>
                <BigButton onClick={() => setScreen('map')} color="from-emerald-400 to-teal-500">{t.backToMap}</BigButton>
              </Card>
            );
          } else if (inGame && (st === 'loading' || !chapter)) {
            content = (
              <Card>
                <div className="mx-auto w-12 h-12 border-4 border-amber-200 border-t-amber-500 rounded-full animate-spin" />
                <p className="font-bold">{t.loading}</p>
              </Card>
            );
          } else if (inGame && st === 'intro') {
            content = (
              <Card>
                <div className="text-5xl">{chapter.emoji}</div>
                <div className="text-sm text-muted-foreground">{t.chapter} {chapterIndex + 1}</div>
                <h2 className="text-3xl font-extrabold">{chapter.title[lang]}</h2>
                <p className="text-lg leading-relaxed">{chapter.story[lang]}</p>
                <div className="rounded-xl bg-amber-100 dark:bg-amber-950 text-amber-900 dark:text-amber-200 font-bold py-2">🎯 {(chapter.goalBonus || chapter.goal)[lang]}</div>
                <button onClick={() => speak(`${chapter.title[lang]}. ${chapter.story[lang]} ${chapter.goal[lang]}`, lang)} className="text-sm underline text-muted-foreground">🔊 {t.listen}</button>
                <BigButton onClick={() => gameRef.current?.start()}>{t.start}</BigButton>
                <button onClick={() => setScreen('map')} className="text-sm text-muted-foreground flex items-center gap-1 mx-auto"><Home className="w-4 h-4" /> {t.backToMap}</button>
              </Card>
            );
          } else if (inGame && st === 'reading' && corner) {
            const rc = READING_CORNER[lang];
            content = (
              <Card>
                <div className="text-4xl">📖</div>
                <h2 className="text-xl font-extrabold">{rc.title}</h2>
                <p className="text-sm leading-relaxed">{rc.intro}</p>
                {rc.books.map((b) => (
                  <div key={b.url} className="rounded-2xl bg-amber-50 dark:bg-amber-950 border border-amber-300 p-3 space-y-2">
                    <div className="flex gap-3 items-center text-start">
                      <img src={alterRebbeCover} alt={b.title} className="w-20 rounded shadow-md border border-amber-300 shrink-0" />
                      <div>
                        <div className="font-extrabold">{b.title}</div>
                        <div className="text-xs text-muted-foreground">{b.desc}</div>
                      </div>
                    </div>
                    <button onClick={() => setReader(true)} className="block w-full rounded-xl bg-gradient-to-b from-amber-400 to-orange-500 text-amber-950 font-extrabold py-2.5 shadow">{rc.read}</button>
                    <a href={b.url} target="_blank" rel="noopener noreferrer" className="block rounded-xl border-2 border-amber-400 text-amber-900 dark:text-amber-200 font-bold py-2">{rc.learn}</a>
                    <div className="text-[11px] text-muted-foreground">{rc.note}</div>
                  </div>
                ))}
                <div className="text-xs"><span className="font-bold">{rc.shelfLabel}</span> {rc.shelf.join(' · ')}</div>
                <BigButton onClick={() => { setCorner(false); setReader(false); gameRef.current?.start(); }} color="from-emerald-400 to-teal-500">{rc.back}</BigButton>
              </Card>
            );
          } else if (inGame && st === 'reading' && fact?.type === 'clues') {
            const ui = CLUE_UI[lang];
            const factText = CHAPTERS.find((c) => c.id === fact.chapter).facts[fact.factIndex][lang];
            content = (
              <Card>
                <h3 className="text-xl font-extrabold">{ui.title}</h3>
                <p className="font-semibold">{ui.text}</p>
                <div className="grid grid-cols-2 gap-2" dir="ltr">
                  {fact.clues.map((k) => (
                    <div key={k} className="rounded-xl bg-slate-900 text-white p-1.5 border-4 border-slate-700 shadow-inner">
                      <div className="text-3xl">{CLUES[k].icon}</div>
                      <div className="text-sm font-bold" dir={dir}>{CLUES[k][lang]}</div>
                      <div className="text-[10px] text-rose-400 font-mono">● REC</div>
                    </div>
                  ))}
                </div>
                <p className="text-sm">{ui.hint}</p>
                <p className="text-xs rounded-xl bg-amber-50 dark:bg-amber-950 p-2">💡 {factText}</p>
                <BigButton onClick={dismissFact} color="from-sky-400 to-indigo-500">{t.gotIt}</BigButton>
              </Card>
            );
          } else if (inGame && st === 'reading' && fact) {
            const text = CHAPTERS.find((c) => c.id === fact.chapter).facts[fact.index][lang];
            content = (
              <Card>
                <div className="text-4xl">💡</div>
                <h3 className="text-xl font-extrabold text-amber-600">{t.didYouKnow}</h3>
                <p className="text-xl leading-relaxed font-medium">{text}</p>
                <button onClick={() => speak(toSpoken(text, lang), lang)} className="rounded-xl bg-muted px-4 py-2 text-sm font-semibold">🔊 {t.listen}</button>
                <BigButton onClick={dismissFact} color="from-sky-400 to-indigo-500">{t.gotIt}</BigButton>
              </Card>
            );
          } else if (inGame && st === 'paused') {
            content = (
              <Card>
                <h2 className="text-2xl font-bold">{t.paused}</h2>
                <BigButton onClick={() => gameRef.current?.start()}>{t.resume}</BigButton>
                <button onClick={() => { gameRef.current?.releasePause(); setScreen('map'); }} className="text-sm text-muted-foreground flex items-center gap-1 mx-auto"><Home className="w-4 h-4" /> {t.backToMap}</button>
              </Card>
            );
          } else if (inGame && st === 'complete' && result) {
            content = (
              <Card>
                <div className="text-5xl">🎉</div>
                <h2 className="text-2xl font-extrabold">{t.complete}</h2>
                <Stars n={result.stars} size="w-10 h-10" />
                {POWERS.filter((p) => p.after === result.chapter && !progress.stars[result.chapter]).map((p) => (
                  <div key={p.id} className="rounded-2xl bg-gradient-to-l from-sky-100 to-indigo-100 dark:from-sky-950 dark:to-indigo-950 p-3">
                    <div className="text-xs font-bold text-indigo-600">{EXTRA_UI[lang].newPower}</div>
                    <div className="text-lg font-extrabold">{p.icon} {p.name[lang]}</div>
                    <div className="text-sm">{p.text[lang]}</div>
                  </div>
                ))}
                {result.chapter === 'ship' && (
                  <div className="space-y-1">
                    <p className="font-bold">{lang === 'he' ? `הצלתם ${result.saved} ארגזים!` : `You saved ${result.saved} crates!`}</p>
                    <p className="text-sm text-muted-foreground">{CHAPTERS[2].facts[2][lang]}</p>
                  </div>
                )}
                {result.bonus?.missedFacts?.length > 0 && (
                  <div className="rounded-2xl bg-amber-50 text-start p-3 space-y-1.5">
                    <div className="text-sm font-extrabold text-amber-800">💡 {BONUS_UI[lang].missedTitle}</div>
                    {result.bonus.missedFacts.map((i) => (
                      <p key={i} className="text-sm leading-snug">{CHAPTERS.find((c) => c.id === result.chapter).facts[i][lang]}</p>
                    ))}
                  </div>
                )}
                {result.bonus && result.bonus.need > 0 && result.bonus.have >= result.bonus.need && (
                  <p className="font-extrabold text-emerald-700">{BONUS_UI[lang].bonusDone}</p>
                )}
                {result.bonus?.canResume && (
                  <button onClick={() => gameRef.current?.resumeBonus()} className="w-full rounded-2xl border-2 border-amber-600 text-amber-800 font-bold text-lg py-2.5 hover:bg-amber-50">{BONUS_UI[lang].climb} ({result.bonus.have}/{result.bonus.need})</button>
                )}
                {hud.score > 0 && <p className="text-2xl font-black text-amber-600 tabular-nums">⭐ <bdi>{hud.score.toLocaleString()}</bdi></p>}
                <button onClick={() => share(result.stars)} className="w-full rounded-2xl border-2 border-indigo-500 text-indigo-700 dark:text-indigo-300 font-bold text-lg py-2.5 hover:bg-indigo-50 dark:hover:bg-indigo-950">📤 {FUNNEL_UI[lang].share}</button>
                {shareMsg && <p className="text-sm font-semibold text-emerald-600 break-words">{shareMsg}</p>}
                {result.chapter === 'lubavitch' && !progress.introSeen && (
                  <div className="rounded-2xl bg-amber-50 dark:bg-slate-800 p-3 space-y-1">
                    <div className="font-extrabold">{FUNNEL_UI[lang].teaserTitle}</div>
                    <div className="text-sm">{FUNNEL_UI[lang].teaserText}</div>
                    <button onClick={() => { recordResult(); playIntro(); }} className="text-sm font-bold text-amber-700 dark:text-amber-400 underline">🎬 {FUNNEL_UI[lang].watch}</button>
                  </div>
                )}
                <BigButton onClick={finishChapter} color="from-emerald-400 to-teal-500">{t.nextChapter} {lang === 'he' ? '←' : '→'}</BigButton>
                <button onClick={() => { recordResult(); setScreen('map'); }} className="text-sm text-muted-foreground flex items-center gap-1 mx-auto"><Home className="w-4 h-4" /> {t.backToMap}</button>
              </Card>
            );
          }
          if (!content) return null;
          const dim = screen !== 'game' || st !== 'reading';
          return (
            <div className={`absolute inset-0 flex items-center justify-center p-3 md:p-6 ${dim ? 'bg-gradient-to-b from-indigo-950/50 via-indigo-950/20 to-indigo-950/60' : 'bg-black/30'}`}>
              {content}
            </div>
          );
        })()}
      </div>
    </div>
  );
}

/**
 * In-game reader for the Alter Rebbe's sefer: one page at a time, full screen. Tap to zoom
 * (then scroll), swipe or arrows to turn pages (a Hebrew book: the next page is to the left),
 * Esc to close. The page you reached is remembered.
 */
function SeferReader({ lang, onClose }) {
  const rc = READING_CORNER[lang];
  const n = SEFER_PAGES.length;
  const [i, setI] = useState(() => {
    try { return Math.min(n - 1, Math.max(0, +localStorage.getItem('seforim-reader-page') || 0)); } catch { return 0; }
  });
  const [zoom, setZoom] = useState(false);
  const start = useRef(null);
  const go = (d) => { setZoom(false); setI((k) => Math.min(n - 1, Math.max(0, k + d))); };
  useEffect(() => {
    try { localStorage.setItem('seforim-reader-page', String(i)); } catch { /* private mode */ }
    if (SEFER_PAGES[i + 1]) { const im = new Image(); im.src = SEFER_PAGES[i + 1].src; }
  }, [i]);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft') go(1);
      else if (e.key === 'ArrowRight') go(-1);
      else return;
      e.stopPropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);
  const page = SEFER_PAGES[i];
  return (
    <div className="absolute inset-0 z-50 bg-[#2a1c12]/95 flex flex-col" dir="rtl">
      <div className="flex items-center gap-2 px-3 py-2 text-[#fff3dc]">
        <div className="flex-1 min-w-0">
          <div className="text-sm font-bold truncate">{rc.books[0].title}</div>
          <div className="text-xs opacity-80">{page.label[lang]} · <bdi dir="ltr">{i + 1} / {n}</bdi></div>
        </div>
        <a href={SEFER_FULL_URL} target="_blank" rel="noopener noreferrer" className="text-xs underline whitespace-nowrap">{rc.learn}</a>
        <button onClick={onClose} className="rounded-xl bg-white/15 px-3 py-1.5 text-sm font-bold">✕ {rc.close}</button>
      </div>
      <div
        className={`flex-1 min-h-0 ${zoom ? 'overflow-auto' : 'overflow-hidden flex items-center justify-center'} touch-pan-y`}
        onPointerDown={(e) => { start.current = { x: e.clientX, y: e.clientY, t: e.timeStamp }; }}
        onPointerUp={(e) => {
          const s0 = start.current; start.current = null;
          if (!s0) return;
          const dx = e.clientX - s0.x, dy = e.clientY - s0.y;
          if (!zoom && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) go(dx > 0 ? 1 : -1); // swipe right = next (Hebrew)
          else if (Math.abs(dx) < 8 && Math.abs(dy) < 8) setZoom((z) => !z);
        }}
      >
        <img
          key={page.src}
          src={page.src}
          alt={page.label[lang]}
          draggable={false}
          className={zoom ? 'max-w-none w-[220%] md:w-[160%] mx-auto select-none' : 'max-h-full max-w-full object-contain shadow-2xl select-none bg-white'}
        />
      </div>
      {i === n - 1 && (
        <a href={SEFER_FULL_URL} target="_blank" rel="noopener noreferrer" className="mx-auto mb-1 rounded-full bg-amber-400 text-amber-950 font-bold text-sm px-4 py-1.5">{rc.readerEnd} ↗</a>
      )}
      <div className="flex items-center justify-between gap-3 px-3 py-2 text-[#fff3dc]" dir="ltr">
        <button onClick={() => go(1)} disabled={i === n - 1} className="rounded-full bg-amber-400 text-amber-950 font-extrabold w-12 h-12 text-xl disabled:opacity-30" aria-label={rc.next}>←</button>
        <div className="text-[11px] opacity-75 text-center" dir="rtl">{rc.readerHint}</div>
        <button onClick={() => go(-1)} disabled={i === 0} className="rounded-full bg-amber-400 text-amber-950 font-extrabold w-12 h-12 text-xl disabled:opacity-30" aria-label={rc.prev}>→</button>
      </div>
    </div>
  );
}

// When the dove leads from outside the picture, a dove badge at the screen edge shows which
// way to turn. Positioned every frame without React state, like the speech bubble.
function DoveMarker({ gameRef, touch }) {
  const ref = useRef(null);
  const arrowRef = useRef(null);
  useEffect(() => {
    let raf;
    const tick = () => {
      const el = ref.current;
      const parent = el?.parentElement;
      const a = gameRef.current?.guideAnchor;
      if (el && parent) {
        const W = parent.clientWidth, H = parent.clientHeight;
        let show = false;
        if (a) {
          let { x, y } = a;
          if (a.behind) { x = 1 - x; y = 1 - y; } // behind the camera: the projection is mirrored
          const off = a.behind || x < 0.03 || x > 0.97 || y < 0.05 || y > 0.95;
          if (off) {
            show = true;
            // from the screen centre towards the dove, clamped to a frame inside the screen
            const top = Math.min(120, H * 0.2), bottom = touch ? 170 : 40, m = 34;
            const cx = W / 2, cy = H / 2;
            let dx = x * W - cx, dy = y * H - cy;
            if (a.behind && Math.abs(dy) < 1) dy = 1;
            const kx = dx ? (dx > 0 ? (W - m - cx) / dx : (m - cx) / dx) : Infinity;
            const ky = dy ? (dy > 0 ? (H - bottom - cy) / dy : (top - cy) / dy) : Infinity;
            const k = Math.min(kx, ky);
            const px = cx + dx * k, py = cy + dy * k;
            el.style.transform = `translate(${Math.round(px - 26)}px, ${Math.round(py - 26)}px)`;
            if (arrowRef.current) arrowRef.current.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
          }
        }
        el.style.opacity = show ? '1' : '0';
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [gameRef, touch]);
  return (
    <div ref={ref} className="absolute left-0 top-0 w-[52px] h-[52px] pointer-events-none z-20 opacity-0 transition-opacity" dir="ltr">
      <div ref={arrowRef} className="absolute inset-0">
        <div className="absolute right-[-10px] top-1/2 -translate-y-1/2 w-0 h-0 border-y-[9px] border-y-transparent border-l-[12px] border-l-amber-400" />
      </div>
      <div className="absolute inset-0 rounded-full bg-amber-400/95 shadow-lg flex items-center justify-center text-2xl animate-pulse">🕊️</div>
    </div>
  );
}

function SpeechBubble({ gameRef, say, lang, touch }) {
  const boxRef = useRef(null);
  const tailRef = useRef(null);
  // Positioned every frame without React state: above the speaker's head, but always kept
  // whole inside the screen (below the HUD, above the touch controls), the tail still
  // pointing at the speaker. With the speaker off-screen it rests at the bottom centre.
  useEffect(() => {
    let raf;
    const tick = () => {
      const box = boxRef.current;
      const parent = box?.parentElement;
      if (box && parent) {
        const W = parent.clientWidth, H = parent.clientHeight;
        const w = box.offsetWidth, h = box.offsetHeight;
        const top0 = Math.min(110, H * 0.18); // the HUD
        const bottom0 = touch ? 150 : 24; // joystick / jump buttons
        const m = 12;
        const pos = gameRef.current?.bubbleAnchor;
        let x, y, tail = null;
        if (pos && pos.x > -0.1 && pos.x < 1.1 && pos.y > -0.2 && pos.y < 1.05) {
          const ax = pos.x * W, ay = pos.y * H;
          x = Math.min(Math.max(ax - w / 2, m), W - w - m);
          y = Math.min(Math.max(ay - h - 14, top0), H - h - bottom0);
          tail = Math.min(Math.max(ax - x, 18), w - 18);
        } else {
          x = (W - w) / 2;
          y = H - h - bottom0;
        }
        box.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
        box.style.opacity = '1';
        if (tailRef.current) {
          tailRef.current.style.display = tail === null ? 'none' : 'block';
          if (tail !== null) tailRef.current.style.left = `${tail}px`;
        }
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [gameRef, touch]);
  return (
    <div ref={boxRef} className="absolute left-0 top-0 pointer-events-none z-20 max-w-[min(22rem,86%)] opacity-0" dir={lang === 'he' ? 'rtl' : 'ltr'}>
      <div key={say.text[lang]} className="relative rounded-2xl bg-[#fffaf0] text-[#3a2414] px-4 py-2.5 shadow-xl border-2 border-[#e6c48a] animate-in fade-in zoom-in-95">
        <div className="text-[11px] font-bold text-amber-700">{say.name[lang]}</div>
        <div className="text-base font-semibold leading-snug">{say.text[lang]}</div>
        <div ref={tailRef} className="absolute -bottom-2 w-4 h-4 bg-[#fffaf0] border-b-2 border-r-2 border-[#e6c48a] rotate-45 -translate-x-1/2" />
      </div>
    </div>
  );
}

const LEAD = 2.4; // seconds a note is visible before it reaches the line

function RhythmLane({ gameRef, lang }) {
  const ui = RHYTHM_UI[lang];
  const [view, setView] = useState(null);
  useEffect(() => {
    let raf;
    const tick = () => {
      setView(gameRef.current?.getRhythmView() || null);
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [gameRef]);
  if (!view) return null;
  const dir = lang === 'he' ? 'rtl' : 'ltr';
  const showJudge = view.judge && view.now - view.judgeAt < 0.6;
  const leadIn = view.start - view.now; // seconds until the first note of this round
  const countdown = leadIn > 0 ? Math.ceil(Math.min(3, leadIn)) : 0;
  // a note sitting in the yellow circle right now: light the circle up
  const due = view.notes.some((n) => !n.result && Math.abs(n.t - view.now) < 0.14);
  return (
    <>
      {leadIn > 0.2 && (
        <div className="absolute inset-x-0 top-2 md:top-20 flex justify-center px-3 pointer-events-none" dir={dir}>
          <div className="max-w-md w-full rounded-3xl bg-[#2a1220]/85 border-2 border-[#ffcf8a]/60 backdrop-blur text-[#fff3dc] px-4 py-2.5 md:py-4 shadow-2xl flex items-center gap-3">
            <div className="flex-1 text-center space-y-1">
              {view.round === 0 ? (
                <>
                  <div className="text-xl md:text-2xl font-black text-amber-300">{ui.howTitle}</div>
                  <ol className="text-sm md:text-lg leading-snug space-y-0.5 text-start">
                    {ui.how.map((line, i) => <li key={i}><span className="text-amber-300 font-black">{i + 1}.</span> {line}</li>)}
                  </ol>
                </>
              ) : (
                <>
                  {view.last && <div className="text-base md:text-xl font-black text-amber-300">🎉 {ui.roundDone(view.round, view.last.hits, view.last.total)}</div>}
                  {view.fact != null && (
                    <div className="text-sm md:text-lg leading-snug rounded-2xl bg-white/10 px-3 py-1.5">💡 {CHAPTERS.find((c) => c.id === 'celebration').facts[view.fact]?.[lang]}</div>
                  )}
                </>
              )}
            </div>
            <div className="shrink-0 text-center">
              <div className="text-[10px] md:text-xs opacity-80 max-w-16 leading-tight">{view.round === 0 ? ui.startsIn : ui.nextIn}</div>
              <div key={countdown} className="text-5xl md:text-6xl font-black text-white drop-shadow animate-in zoom-in-50 duration-300">{countdown}</div>
            </div>
          </div>
        </div>
      )}
    <div className="absolute inset-x-0 bottom-0 p-3 flex items-end justify-center gap-3 pointer-events-none" dir="ltr">
     <div className="flex-1 max-w-2xl flex flex-col items-center gap-1">
      <div className="text-white font-extrabold text-base md:text-lg drop-shadow" dir={dir}>
        {ui.day} <bdi dir="ltr">{Math.min(7, view.round + 1)}</bdi> {ui.of} 7
      </div>
      <div className="relative w-full h-20 rounded-2xl bg-black/55 backdrop-blur overflow-hidden border border-white/20">
        <div className="absolute top-0 bottom-0 w-1.5 bg-amber-300 shadow-[0_0_16px_rgba(252,211,77,0.9)]" style={{ left: '18%' }} />
        <div className={`absolute top-1/2 -translate-y-1/2 w-14 h-14 rounded-full border-4 transition-all duration-75 ${due ? 'border-amber-200 bg-amber-300/40 scale-125 shadow-[0_0_24px_rgba(252,211,77,1)]' : 'border-amber-300/70'}`} style={{ left: 'calc(18% - 1.75rem + 3px)' }} />
        {view.notes.map((n, i) => {
          const x = 18 + ((n.t - view.now) / LEAD) * 80;
          if (x < -10 || x > 105) return null;
          const color = n.result === 'perfect' ? 'bg-yellow-300' : n.result === 'good' ? 'bg-pink-400' : n.result === 'miss' ? 'bg-slate-500/60' : 'bg-white';
          return (
            <div key={i} className={`absolute top-1/2 -translate-y-1/2 w-10 h-10 rounded-full ${color} shadow-lg flex items-center justify-center text-lg`} style={{ left: `calc(${x}% - 1.25rem)` }}>
              {n.result ? '' : '📖'}
            </div>
          );
        })}
        {showJudge && (
          <div className="absolute inset-0 flex items-center justify-center text-2xl font-extrabold text-white drop-shadow" dir={lang === 'he' ? 'rtl' : 'ltr'}>
            <span className="rounded-full bg-black/70 px-4 py-1">{ui[view.judge]}</span>
          </div>
        )}
      </div>
      <div className="text-white text-xs md:text-sm font-semibold drop-shadow" dir={dir}>{ui.help}</div>
     </div>
      <button
        onPointerDown={(e) => { e.preventDefault(); gameRef.current?.rhythmHit(e.timeStamp); }}
        className={`pointer-events-auto touch-none shrink-0 w-24 h-24 md:w-28 md:h-28 rounded-full bg-gradient-to-b from-pink-400 to-rose-600 text-white text-2xl font-extrabold shadow-2xl active:scale-95 border-4 transition-transform duration-75 ${due ? 'border-amber-200 scale-110' : 'border-white/70'}`}
      >
        {ui.tap}
      </button>
    </div>
    </>
  );
}

function IntroOverlay({ lang, t, idx, narration, onToggleNarration, onSkip }) {
  const ui = INTRO_UI[lang];
  const scene = INTRO_SCENES[idx];
  return (
    <div className="absolute inset-0 pointer-events-none">
      <div className="absolute top-3 inset-x-3 flex justify-between gap-2 pointer-events-auto" dir="ltr">
        <button onClick={onToggleNarration} className="rounded-xl bg-black/55 text-white px-3 py-2 text-sm flex items-center gap-1.5">
          {narration ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />} {ui.narration}
        </button>
        <button onClick={onSkip} className="rounded-xl bg-white/90 text-slate-900 font-bold px-4 py-2 text-sm shadow">{ui.skip}</button>
      </div>
      {!scene && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="rounded-2xl bg-black/60 text-white px-6 py-4 flex items-center gap-3">
            <div className="w-6 h-6 border-4 border-white/30 border-t-white rounded-full animate-spin" /> {t.loading}
          </div>
        </div>
      )}
      {scene?.title && (
        <div className="absolute top-[18%] inset-x-0 text-center">
          <span className="inline-block text-5xl md:text-7xl font-extrabold text-amber-300 drop-shadow-[0_4px_12px_rgba(0,0,0,0.6)] animate-pulse">{scene.title[lang]}</span>
        </div>
      )}
      {scene && (
        <div className="absolute bottom-4 inset-x-3 flex justify-center">
          <p key={idx} className="max-w-3xl rounded-2xl bg-black/65 backdrop-blur text-white text-lg md:text-2xl leading-relaxed font-medium px-5 py-3 text-center shadow-lg">
            {scene[lang]}
          </p>
        </div>
      )}
      {scene && (
        <div className="absolute bottom-1 inset-x-0 flex justify-center gap-1" dir="ltr">
          {INTRO_SCENES.map((_, k) => <span key={k} className={`h-1 w-6 rounded-full ${k <= idx ? 'bg-amber-400' : 'bg-white/30'}`} />)}
        </div>
      )}
    </div>
  );
}

function StoreScreen({ lang, demoDone, onBack, onActivated }) {
  const ui = STORE_UI[lang];
  const [code, setCode] = useState('');
  const [org, setOrg] = useState('');
  const [msg, setMsg] = useState(null);
  const decoded = code.replace(/[^0-9a-z]/gi, '').length >= 13 ? decodeCode(code) : null;
  const needsOrg = decoded?.ok && decoded.type === 'institution';
  const activate = () => {
    const d = decodeCode(code);
    if (!d.ok) {
      const key = { format: 'errFormat', invalid: 'errInvalid', expired: 'errExpired' }[d.reason];
      setMsg({ bad: true, text: ui[key].replace('{d}', d.expires || '') });
      return;
    }
    if (d.type === 'institution' && !org.trim()) {
      setMsg({ bad: true, text: ui.errOrg });
      return;
    }
    const clean = code.trim().toUpperCase();
    saveLicense(clean, org.trim());
    setMsg({ bad: false, text: ui.ok });
    setTimeout(() => onActivated({ ...d, code: clean, org: org.trim() }), 1200);
  };
  const Offer = ({ title, note, price, per, url }) => (
    <div className="rounded-2xl border-2 border-indigo-200 dark:border-indigo-800 p-3 flex flex-col gap-1.5">
      <div className="font-extrabold text-lg">{title}</div>
      <div className="text-3xl font-black text-indigo-600 dark:text-indigo-300"><bdi>₪{price}</bdi> {per && <span className="text-sm font-semibold">{per}</span>}</div>
      <div className="text-xs text-muted-foreground">{note}</div>
      {url ? (
        <a href={url} target="_blank" rel="noopener noreferrer" className="mt-1 rounded-xl bg-indigo-600 text-white font-bold py-2 hover:bg-indigo-700">{ui.buy}</a>
      ) : null}
    </div>
  );
  return (
    <Card wide>
      <div className="text-4xl">💎</div>
      <h2 className="text-2xl font-extrabold">{demoDone ? ui.demoDone : ui.full}</h2>
      <p className="text-sm">{ui.pitch}</p>
      <div className="grid sm:grid-cols-2 gap-3">
        <Offer title={ui.family} note={ui.familyNote} price={STORE.priceFamily} url={STORE.buyUrlFamily} />
        <Offer title={ui.institution} note={ui.institutionNote} price={STORE.priceInstitution} per={ui.perYear} url={STORE.buyUrlInstitution} />
      </div>
      {(!STORE.buyUrlFamily || !STORE.buyUrlInstitution) && (
        <p className="text-sm font-semibold">{STORE.contact ? <>{ui.contact} <span className="select-all" dir="ltr">{STORE.contact}</span></> : ui.noContact}</p>
      )}
      <div className="rounded-2xl bg-muted p-3 space-y-2">
        <div className="font-bold">{ui.haveCode}</div>
        <input
          id="license-code"
          value={code}
          onChange={(e) => { setCode(e.target.value); setMsg(null); }}
          placeholder={ui.codePlaceholder}
          dir="ltr"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          className="w-full rounded-xl border px-3 py-2 text-center font-mono text-lg tracking-widest uppercase bg-background"
        />
        {needsOrg && (
          <input
            id="license-org"
            value={org}
            onChange={(e) => { setOrg(e.target.value); setMsg(null); }}
            placeholder={ui.orgPlaceholder}
            className="w-full rounded-xl border px-3 py-2 text-center bg-background"
          />
        )}
        <button onClick={activate} className="w-full rounded-xl bg-emerald-600 text-white font-bold py-2.5 hover:bg-emerald-700">{ui.activate}</button>
        {msg && <p className={`text-sm font-semibold ${msg.bad ? 'text-rose-600' : 'text-emerald-600'}`}>{msg.text}</p>}
      </div>
      <button onClick={onBack} className="text-sm text-muted-foreground underline">{ui.back}</button>
    </Card>
  );
}

function Album({ lang, cards, stars, onBack }) {
  const ui = EXTRA_UI[lang];
  const total = CHAPTERS.reduce((n, c) => n + c.facts.length, 0);
  return (
    <Card wide>
      <h2 className="text-2xl font-bold">🃏 {ui.album}</h2>
      <p className="font-semibold">{ui.cards}: <bdi>{cards.length}/{total}</bdi></p>
      <div className="space-y-3 text-start">
        {CHAPTERS.filter((c) => c.facts.length).map((c) => (
          <div key={c.id}>
            <div className="font-bold mb-1">{c.emoji} {c.title[lang]}</div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {c.facts.map((f, i) => {
                const have = cards.includes(`${c.id}:${i}`);
                return (
                  <div key={i} className={`rounded-xl p-2 text-xs leading-snug border-2 min-h-[4.5rem] ${have ? 'bg-amber-50 dark:bg-slate-800 border-amber-300' : 'bg-muted border-transparent text-muted-foreground flex items-center justify-center text-2xl'}`}>
                    {have ? f[lang] : '❔'}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <div className="rounded-2xl bg-muted p-3 text-start">
        <div className="font-bold mb-1">{ui.powers}</div>
        {POWERS.map((p) => (
          <div key={p.id} className={stars[p.after] ? '' : 'opacity-50'}>
            {stars[p.after] ? p.icon : '🔒'} <b>{p.name[lang]}</b> – {p.text[lang]}
          </div>
        ))}
      </div>
      <BigButton onClick={onBack} color="from-sky-400 to-indigo-500">{ui.back}</BigButton>
    </Card>
  );
}

function Quiz({ lang, t, onDone }) {
  const [i, setI] = useState(0);
  const [feedback, setFeedback] = useState(null);
  const q = QUIZ[i];
  const choose = (k) => {
    if (k === q.answer) {
      setFeedback('right');
      setTimeout(() => {
        setFeedback(null);
        if (i + 1 < QUIZ.length) setI(i + 1);
        else onDone();
      }, 900);
    } else setFeedback('wrong');
  };
  return (
    <Card>
      <div className="text-4xl">⚖️</div>
      <h2 className="text-xl font-extrabold">{t.quizTitle}</h2>
      <div className="flex gap-1 justify-center">
        {QUIZ.map((_, k) => <div key={k} className={`h-2 w-8 rounded-full ${k < i ? 'bg-emerald-500' : k === i ? 'bg-amber-500' : 'bg-muted'}`} />)}
      </div>
      <p className="text-sm text-muted-foreground">{t.question} {i + 1}/{QUIZ.length}</p>
      <p className="text-xl font-bold">{q.q[lang]}</p>
      <div className="grid gap-2">
        {q.options.map((o, k) => (
          <button key={k} onClick={() => choose(k)} className="rounded-2xl border-2 border-muted bg-muted/40 hover:border-amber-400 py-3 px-4 text-lg font-semibold transition">
            {o[lang]}
          </button>
        ))}
      </div>
      <div className="h-7 font-bold">
        {feedback === 'right' && <span className="text-emerald-600">{t.quizRight}</span>}
        {feedback === 'wrong' && <span className="text-orange-600">{t.quizWrong}</span>}
      </div>
    </Card>
  );
}

function Shop({ lang, t, coins, onDone }) {
  const [step, setStep] = useState(0);
  const [left, setLeft] = useState(coins + 1);
  const [shelf, setShelf] = useState([]);
  const buy = (b) => {
    if (left < b.price) return;
    setLeft(left - b.price);
    setShelf([...shelf, b]);
  };
  return (
    <Card wide>
      <div className="text-4xl">📚</div>
      <h2 className="text-2xl font-extrabold">{t.shopTitle}</h2>
      {step === 0 ? (
        <>
          <p className="text-lg">{t.shopIntro}</p>
          <div className="text-5xl" dir="ltr">💵💵</div>
          <p className="font-bold">{t.tzedakahStep}</p>
          <div className="text-6xl">🫙</div>
          <BigButton onClick={() => setStep(1)} color="from-emerald-400 to-green-600">{t.putTzedakah}</BigButton>
        </>
      ) : (
        <>
          <p>{t.buyStep}</p>
          <div className="font-bold text-amber-600">🪙 {t.coins}: <span dir="ltr">{left}</span></div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            {SHOP_BOOKS.map((b) => (
              <button
                key={b.id}
                onClick={() => buy(b)}
                disabled={left < b.price}
                className="rounded-xl p-2 border bg-white dark:bg-slate-800 hover:scale-[1.03] transition disabled:opacity-40"
              >
                <div className="mx-auto w-10 h-14 rounded-sm shadow-md border-l-4 border-amber-300" style={{ background: b.color }} />
                <div className="font-bold text-sm mt-1">{b.name[lang]}</div>
                <div className="text-xs text-muted-foreground" dir="ltr">🪙 {b.price}</div>
              </button>
            ))}
          </div>
          <div>
            <div className="text-sm font-bold mb-1">{t.myShelf}</div>
            <div className="min-h-[70px] rounded-xl bg-amber-900/90 p-2 flex items-end gap-1 overflow-x-auto border-b-8 border-amber-950">
              {shelf.map((b, k) => (
                <div key={k} title={b.name[lang]} className="w-7 h-14 rounded-sm shadow flex items-center justify-center text-[9px] text-white font-bold [writing-mode:vertical-rl]" style={{ background: b.color }}>
                  {b.name[lang]}
                </div>
              ))}
            </div>
          </div>
          <p className="text-sm text-muted-foreground">💡 {SHOP_TIPS[shelf.length % SHOP_TIPS.length][lang]}</p>
          <BigButton onClick={onDone} disabled={shelf.length === 0} color="from-amber-400 to-rose-500">{t.finish}</BigButton>
        </>
      )}
    </Card>
  );
}
