// Generate voices with ElevenLabs (model eleven_v4):
//   node tools/make-narration.mjs            -> intro narration (voice "Bill"): intro_<lang>_<NN>.mp3
//   node tools/make-narration.mjs chars      -> quest-giver lines: say_<chapter>_<N>_<lang>.mp3
// Files go to src/game/seforim/narration/.
// Needs network access to api.elevenlabs.io with an API key (header xi-api-key).
import fs from 'node:fs';
import { INTRO_SCENES, DIALOGUE, toSpoken } from '../src/game/seforim/content.js';

const VOICE = 'pqHfZKP75CvOlQylNhV4'; // Bill – wise, mature, balanced
const MODEL = 'eleven_v4';
const KEY = process.env.ELEVENLABS_API_KEY || 'proxy-injected';
const OUT = new URL('../src/game/seforim/narration/', import.meta.url);
const only = process.argv.slice(2);

// one voice per quest giver, all different from the narrator
const CHARACTER_VOICES = {
  lubavitch: 'CwhRBWXzGAHq8TQ4Fs17', // Roger – the townsman
  otwock: 'iP95p4xoKVk53GoZ742B', // Chris – the conductor
  ship: 'IKne3meq5aSn9XLyUdCD', // Charlie – the captain
  770: 'onwK4e9ZLuTAKqWW03F9', // Daniel – the librarian
  celebration: 'TX3LPaxmHKxFdv7VOQHJ', // Liam – the joyful chassid
};

async function tts(voice, text, lang, name, style = 0.25) {
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_96`, {
    method: 'POST',
    headers: { 'xi-api-key': KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, model_id: MODEL, language_code: lang, voice_settings: { stability: 0.5, similarity_boost: 0.75, style } }),
  });
  if (!res.ok) throw new Error(`${name}: ${res.status} ${await res.text()}`);
  fs.writeFileSync(new URL(name, OUT), Buffer.from(await res.arrayBuffer()));
  console.log('wrote', name, text.length, 'chars');
}

if (only[0] === 'chars') {
  for (const [chapter, d] of Object.entries(DIALOGUE)) {
    for (const lang of ['he', 'en']) {
      for (let i = 0; i < d.lines.length; i++) {
        const name = `say_${chapter}_${i + 1}_${lang}.mp3`;
        if (only.length > 1 && !only.includes(name)) continue; // node tools/make-narration.mjs chars <file> …
        await tts(CHARACTER_VOICES[chapter], toSpoken(d.lines[i][lang], lang), lang, name, 0.45);
      }
    }
  }
} else {
  for (const lang of ['he', 'en']) {
    for (let i = 0; i < INTRO_SCENES.length; i++) {
      const name = `intro_${lang}_${String(i + 1).padStart(2, '0')}.mp3`;
      if (only.length && !only.includes(name)) continue;
      await tts(VOICE, toSpoken(INTRO_SCENES[i][lang], lang), lang, name);
    }
  }
}
