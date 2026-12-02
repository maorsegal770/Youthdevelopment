// Anonymous play statistics for the dashboard: how many people play, where they play and
// how far they get. Nothing personal is sent: a random id made on this device, the platform,
// the language, the version and the chapter. Off in the test build and in local development;
// the game never waits for it and never breaks if the network or the service is down.
// Supabase project "journey-of-the-books". The anon key is public by design: it can only add
// rows (row level security) and read the aggregated numbers, never the raw rows.
const URL = import.meta.env.VITE_SEFORIM_STATS_URL || 'https://lvoifydlotwmtdhzgajz.supabase.co';
const KEY = import.meta.env.VITE_SEFORIM_STATS_KEY
  || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imx2b2lmeWRsb3R3bXRkaHpnYWp6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYyMTY0NzYsImV4cCI6MjExMTc5MjQ3Nn0.eh8otOfi5-9gPMkpFOIc22t6kKtJ07oDMv-NI4Zm_1Q';
const VERSION = import.meta.env.VITE_SEFORIM_VERSION || '3.7';
const ON = !!(URL && KEY) && import.meta.env.VITE_TEST_BUILD !== '1' && !import.meta.env.DEV;

function deviceId() {
  try {
    let id = localStorage.getItem('seforim-device');
    if (!id) {
      id = (crypto.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);
      localStorage.setItem('seforim-device', id);
    }
    return id;
  } catch {
    return 'no-storage';
  }
}

function platform() {
  const ua = navigator.userAgent || '';
  if (location.hostname === 'appassets.androidplatform.net') return 'android-app';
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone;
  if (/iPhone|iPad|iPod/.test(ua)) return standalone ? 'ios-app' : 'ios-web';
  if (/Android/.test(ua)) return standalone ? 'android-pwa' : 'android-web';
  return 'desktop-web';
}

/** Records one event: 'session' (game opened), 'chapter_start', 'chapter_done'. */
export function track(event, { chapter = null, stars = null, lang = null } = {}) {
  if (!ON) return;
  const row = { device: deviceId(), platform: platform(), version: VERSION, event, chapter, stars, lang };
  try {
    fetch(`${URL}/rest/v1/plays`, {
      method: 'POST',
      keepalive: true,
      headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify(row),
    }).catch(() => {});
  } catch {
    /* statistics must never affect the game */
  }
}
