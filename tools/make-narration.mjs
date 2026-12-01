// Generate the intro narration with ElevenLabs (voice "Bill", model eleven_v4).
//   node tools/make-narration.mjs            -> src/game/seforim/narration/intro_<lang>_<NN>.mp3
// Needs network access to api.elevenlabs.io with an API key (header xi-api-key).
import fs from 'node:fs';
import { INTRO_SCENES, toSpoken } from '../src/game/seforim/content.js';

const VOICE = 'pqHfZKP75CvOlQylNhV4'; // Bill – wise, mature, balanced
const MODEL = 'eleven_v4';
const KEY = process.env.ELEVENLABS_API_KEY || 'proxy-injected';
const OUT = new URL('../src/game/seforim/narration/', import.meta.url);
const only = process.argv.slice(2);

for (const lang of ['he', 'en']) {
  for (let i = 0; i < INTRO_SCENES.length; i++) {
    const name = `intro_${lang}_${String(i + 1).padStart(2, '0')}.mp3`;
    if (only.length && !only.includes(name)) continue;
    const text = toSpoken(INTRO_SCENES[i][lang], lang);
    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE}?output_format=mp3_44100_96`, {
      method: 'POST',
      headers: { 'xi-api-key': KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, model_id: MODEL, language_code: lang, voice_settings: { stability: 0.5, similarity_boost: 0.75, style: 0.25 } }),
    });
    if (!res.ok) throw new Error(`${name}: ${res.status} ${await res.text()}`);
    fs.writeFileSync(new URL(name, OUT), Buffer.from(await res.arrayBuffer()));
    console.log('wrote', name, text.length, 'chars');
  }
}
