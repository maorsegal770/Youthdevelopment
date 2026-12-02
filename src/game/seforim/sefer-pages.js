// Pages of "Maamarei Admur HaZaken HaKetzarim" (Kehot, 5741) for the in-game reader:
// the title page, the foreword and the first maamarim (pages א–טז). Rendered from the
// HebrewBooks PDF (ID 33086) the user supplied; the full sefer is linked, not bundled.
const URLS = import.meta.glob('./sefer/*.jpg', { eager: true, query: '?url', import: 'default' });

const HEB = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט', 'י', 'יא', 'יב', 'יג', 'יד', 'טו', 'טז'];
const pdfPage = (n) => URLS[`./sefer/33086-${String(n).padStart(3, '0')}.jpg`];

export const SEFER_PAGES = [
  { src: pdfPage(1), label: { he: 'שער', en: 'Title page' } },
  { src: pdfPage(4), label: { he: 'פתח דבר', en: 'Foreword' } },
  { src: pdfPage(5), label: { he: 'פתח דבר', en: 'Foreword' } },
  ...HEB.map((h, i) => ({ src: pdfPage(25 + i), label: { he: `עמוד ${h}`, en: `Page ${i + 1}` } })),
].filter((p) => p.src);

export const SEFER_FULL_URL = 'https://hebrewbooks.org/33086';
