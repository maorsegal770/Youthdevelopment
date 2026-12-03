// Generate licence codes for "מסע הספרים".
//   node tools/seforim-codes.mjs family 50                  -> 50 family codes (no expiry)
//   node tools/seforim-codes.mjs institution 20 2027-08     -> 20 institution codes valid through Aug 2027
//   add --start 100 to continue serial numbers from a previous batch
// Prints CSV (serial,type,valid_until,code). Keep the output private; do not commit it.
import { encodeCode, decodeCode, monthIndex } from '../src/game/seforim/license.js';

const [type = 'family', countArg = '10', until] = process.argv.slice(2);
const startIdx = process.argv.indexOf('--start');
const start = startIdx > 0 ? Number(process.argv[startIdx + 1]) : 1;
const count = Number(countArg);
if (!['family', 'institution'].includes(type) || !(count > 0)) {
  console.error('usage: node tools/seforim-codes.mjs family|institution COUNT [YYYY-MM] [--start N]');
  process.exit(1);
}
let expiry = 0;
if (type === 'institution') {
  const m = /^(\d{4})-(\d{2})$/.exec(until || '');
  if (!m) { console.error('institution codes need an end month, e.g. 2027-08'); process.exit(1); }
  expiry = monthIndex(Number(m[1]), Number(m[2]));
  if (expiry < 0 || expiry > 127) { console.error('end month must be between 2026-01 and 2036-08'); process.exit(1); }
}
const t = type === 'institution' ? 1 : 0;
console.log('serial,type,valid_until,code');
for (let i = 0; i < count; i++) {
  const serial = start + i;
  const code = encodeCode(t, serial, expiry);
  const d = decodeCode(code, new Date(2026, 0, 1));
  if (!d.ok || d.serial !== serial) throw new Error('self-check failed for ' + code);
  console.log(`${serial},${type},${type === 'institution' ? until : 'unlimited'},${code}`);
}
