// Art directions for the game. Each style overrides the lighting/sky/fog palette of the outdoor
// skies, the colour grade (post-processing) and the ambient particles, and has a UI theme.
// 'classic' keeps the original look.

export const STYLES = {
  classic: { name: { he: 'קלאסי', en: 'Classic' } },

  // Golden hour: low warm sun, violet shadows, golden dust in the air.
  gold: {
    name: { he: 'שקיעה זהובה', en: 'Golden sunset' },
    sky: {
      top: 0x2c2a6e, mid: 0xc76b6a, bottom: 0xffb36b, fog: 0xf2a46e,
      sun: 3.4, sunColor: 0xffa95c, sunDir: [-0.85, 0.16, 0.5],
      hemi: 0.7, hemiSky: 0xffb47a, hemiGround: 0x4a2c5e, env: 0.2, exposure: 1.0,
      fogNear: 22, fogFar: 120,
    },
    // per-chapter variants of the same golden hour
    skies: {
      snow: {
        top: 0x2a2f6e, mid: 0xb87a8f, bottom: 0xffc49a, fog: 0xe9c0a8,
        sun: 2.4, sunColor: 0xffb27a, sunDir: [-0.85, 0.18, 0.5],
        hemi: 0.7, hemiSky: 0xffc9a0, hemiGround: 0x5a4a8a, env: 0.12, exposure: 0.85,
        fogNear: 55, fogFar: 210,
      },
      sea: {
        top: 0x23306e, mid: 0xd07a6a, bottom: 0xffc27a, fog: 0xf0b48a,
        sun: 3.0, sunColor: 0xffa860, sunDir: [0.75, 0.2, 0.62],
        hemi: 0.8, hemiSky: 0xffc89a, hemiGround: 0x3a3a6e, env: 0.2, exposure: 1.0,
        fogNear: 40, fogFar: 200, water: 0x5a5a9a,
      },
      evening: {
        top: 0x1a1640, mid: 0x7a3f6e, bottom: 0xff9a5a, fog: 0x6e3f5a,
        sun: 1.2, sunColor: 0xff9a5a, sunDir: [-0.8, 0.1, 0.55],
        hemi: 0.6, hemiSky: 0xd88aa0, hemiGround: 0x2a1a3a, env: 0.12, exposure: 1.0,
        fogNear: 25, fogFar: 140, stars: 0.6,
      },
      // inside the library (realistic test look): lamplight from above, warm shadowy depth
      library: {
        top: 0x1a100a, mid: 0x2a1a10, bottom: 0x3a2414, fog: 0x24160d,
        sun: 1.8, sunColor: 0xffd7a0, sunDir: [0.25, 1, 0.35],
        hemi: 0.65, hemiSky: 0xffd2a0, hemiGround: 0x3a2414, env: 0.5, exposure: 1.05,
        fogNear: 16, fogFar: 55,
      },
    },
    grade: { saturation: 1.18, vignette: 0.45, tint: [1.12, 0.97, 0.82], outline: 0, posterize: 0, paper: 0 },
    bloom: { strength: 0.75, threshold: 0.82, radius: 0.55 },
    windows: 1.4,
    particles: 'dust',
  },

  // Magic blue night: deep blue, stars, glowing windows and books like lanterns, fireflies.
  night: {
    name: { he: 'לילה כחול', en: 'Blue night' },
    sky: {
      top: 0x02041a, mid: 0x0d1a4a, bottom: 0x2a3f86, fog: 0x101c46,
      sun: 0.9, sunColor: 0x9db8ff, sunDir: [0.35, 0.55, -0.6],
      hemi: 0.3, hemiSky: 0x3a54b8, hemiGround: 0x05050f, env: 0.06, exposure: 0.85,
      fogNear: 20, fogFar: 120, stars: 1,
    },
    grade: { saturation: 1.1, vignette: 0.55, tint: [0.78, 0.88, 1.18], outline: 0, posterize: 0, paper: 0 },
    bloom: { strength: 1.05, threshold: 0.6, radius: 0.6 },
    windows: 4.5,
    particles: 'fireflies',
  },

  // Watercolour storybook: soft pastels, ink outlines, paper grain.
  paint: {
    name: { he: 'צבעי מים', en: 'Watercolour' },
    sky: {
      top: 0x9cc7e6, mid: 0xcfe4ef, bottom: 0xfbf1dc, fog: 0xf6ecd8,
      sun: 2.0, sunColor: 0xfff4e0, sunDir: [-0.4, 0.6, 0.6],
      hemi: 1.25, hemiSky: 0xfff8ec, hemiGround: 0xc9b89a, env: 0.35, exposure: 1.05,
      fogNear: 45, fogFar: 170,
    },
    grade: { saturation: 1.02, vignette: 0.2, tint: [1.04, 1.0, 0.94], outline: 1, posterize: 6, paper: 1 },
    bloom: { strength: 0.25, threshold: 0.95, radius: 0.4 },
    windows: 0.8,
    particles: 'petals',
  },
};

export const STYLE_UI = {
  classic: {
    font: 'inherit',
    title: 'text-white',
    kicker: 'text-amber-200/90',
    button: 'from-amber-300 to-orange-500 text-amber-950 shadow-[0_10px_40px_rgba(251,191,36,0.55)]',
    overlay: 'bg-[linear-gradient(to_bottom,rgba(10,6,30,0.82)_0%,rgba(10,6,30,0.35)_30%,transparent_48%,transparent_62%,rgba(10,6,30,0.8)_100%)]',
  },
  gold: {
    font: '"Frank Ruhl Libre", serif',
    title: 'text-[#fff3d6] drop-shadow-[0_4px_0_rgba(120,50,10,0.55)]',
    kicker: 'text-[#ffd79a]',
    button: 'from-[#ffe7a8] to-[#e8902e] text-[#4a2207] shadow-[0_10px_40px_rgba(255,170,80,0.6)] border-2 border-[#fff1c9]',
    overlay: 'bg-[linear-gradient(to_bottom,rgba(40,18,40,0.75)_0%,rgba(80,30,40,0.25)_32%,transparent_50%,transparent_62%,rgba(40,14,20,0.8)_100%)]',
  },
  night: {
    font: '"Suez One", serif',
    title: 'text-[#e8f0ff] drop-shadow-[0_0_28px_rgba(120,170,255,0.75)]',
    kicker: 'text-[#ffd76a] drop-shadow-[0_0_10px_rgba(255,200,80,0.8)]',
    button: 'from-[#ffe27a] to-[#f59e0b] text-[#2a1600] shadow-[0_0_50px_rgba(255,200,80,0.7)]',
    overlay: 'bg-[linear-gradient(to_bottom,rgba(2,4,20,0.7)_0%,transparent_40%,transparent_60%,rgba(2,4,20,0.85)_100%)]',
  },
  paint: {
    font: '"Amatic SC", cursive',
    title: 'text-[#3b2a1a] [text-shadow:0_0_2px_#fff,0_0_2px_#fff,0_3px_0_#f2b38a] tracking-wide',
    kicker: 'text-[#8a4b2a]',
    button: 'from-[#fbe3b8] to-[#f2b38a] text-[#3b2a1a] shadow-[4px_6px_0_rgba(59,42,26,0.85)] border-[3px] border-[#3b2a1a]',
    overlay: 'bg-[linear-gradient(to_bottom,rgba(251,241,220,0.85)_0%,rgba(251,241,220,0.25)_30%,transparent_50%,transparent_65%,rgba(251,241,220,0.75)_100%)]',
    sub: 'text-[#3b2a1a]',
    links: 'text-[#3b2a1a]',
  },
};
