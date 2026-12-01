// Licence codes for the full game ("גרסה מלאה").
//
// Code format: SEF-XXXXX-XXXXX (Crockford base32, 50 bits):
//   1 bit  type     0 = family (no expiry), 1 = institution (expires)
//   17 bit serial   0..131071
//   7 bit  expiry   months after Jan 2026 (institution: last valid month; family: 0)
//   25 bit check    keyed hash of the fields above
//
// This is offline protection: the check runs in the browser, so a determined person who
// reads the code could forge codes. It stops casual sharing of "any code". Strong
// protection needs a server (e.g. a Netlify Function) that issues codes after payment.
//
// Generate codes with:  node tools/seforim-codes.mjs family 50
//                       node tools/seforim-codes.mjs institution 20 2027-08

// ---- store settings: edit these before selling ------------------------------------------
export const STORE = {
  priceFamily: 25, // ₪, one-time
  priceInstitution: 490, // ₪, per year
  // Payment page links (e.g. a Grow/Meshulam, Cardcom, PayPal or Stripe payment link).
  // Leave empty to show the contact line instead of a "buy" button.
  buyUrlFamily: '',
  buyUrlInstitution: '',
  // Shown to buyers when there is no payment link yet, e.g. 'WhatsApp 050-0000000'.
  contact: '',
};

const KEY = 'chabad-seforim-journey/5747';
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // Crockford base32
const STORAGE = 'seforim-license-v1';
const EPOCH_YEAR = 2026;

// cyrb53: small, fast 53-bit string hash (public domain)
function cyrb53(str, seed = 0) {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

const check = (type, serial, expiry) => cyrb53(`${KEY}|${type}|${serial}|${expiry}`) % 33554432; // 25 bits
// the 25 field bits are XOR-scrambled with a mask derived from the check, so codes look random
const mask = (chk) => cyrb53(`${KEY}#${chk}`, 7) % 33554432;

export function encodeCode(type, serial, expiry = 0) {
  const chk = check(type, serial, expiry);
  const fields = ((type << 24) | (serial << 7) | expiry) ^ mask(chk);
  let v = (BigInt(fields) << 25n) | BigInt(chk);
  let s = '';
  for (let i = 0; i < 10; i++) {
    s = ALPHABET[Number(v & 31n)] + s;
    v >>= 5n;
  }
  return `SEF-${s.slice(0, 5)}-${s.slice(5)}`;
}

export const monthIndex = (year, month) => (year - EPOCH_YEAR) * 12 + (month - 1);
export const monthLabel = (idx) => `${String((idx % 12) + 1).padStart(2, '0')}/${EPOCH_YEAR + Math.floor(idx / 12)}`;

/** Returns { ok, type: 'family'|'institution', serial, expires } or { ok:false, reason }. */
export function decodeCode(raw, now = new Date()) {
  const clean = String(raw || '').toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/^SEF/, '')
    .replace(/O/g, '0').replace(/[IL]/g, '1');
  if (clean.length !== 10) return { ok: false, reason: 'format' };
  let v = 0n;
  for (const ch of clean) {
    const d = ALPHABET.indexOf(ch);
    if (d < 0) return { ok: false, reason: 'format' };
    v = (v << 5n) | BigInt(d);
  }
  const chk = Number(v & 0x1ffffffn);
  const fields = Number(v >> 25n) ^ mask(chk);
  const expiry = fields & 0x7f;
  const serial = (fields >> 7) & 0x1ffff;
  const type = (fields >> 24) & 1;
  if (check(type, serial, expiry) !== chk) return { ok: false, reason: 'invalid' };
  if (type === 1) {
    const nowIdx = monthIndex(now.getFullYear(), now.getMonth() + 1);
    if (nowIdx > expiry) return { ok: false, reason: 'expired', expires: monthLabel(expiry) };
    return { ok: true, type: 'institution', serial, expires: monthLabel(expiry), expiryIdx: expiry };
  }
  return { ok: true, type: 'family', serial };
}

export function loadLicense() {
  try {
    const l = JSON.parse(localStorage.getItem(STORAGE));
    if (!l?.code) return null;
    const d = decodeCode(l.code);
    return d.ok ? { ...d, code: l.code, org: l.org || '' } : null;
  } catch {
    return null;
  }
}

export function saveLicense(code, org = '') {
  try { localStorage.setItem(STORAGE, JSON.stringify({ code, org })); } catch { /* storage unavailable */ }
}

export function clearLicense() {
  try { localStorage.removeItem(STORAGE); } catch { /* storage unavailable */ }
}
