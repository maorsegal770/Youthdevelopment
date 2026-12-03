# Web app (PWA) – "מסע הספרים" for iPhone and Android

An installable web app: open the link in Safari (iPhone) or Chrome (Android), then
**Share → Add to Home Screen**. It gets its own icon, opens full screen and works offline
after the first visit. No Base44 login and no App Store needed.

## Build

```bash
npx vite build --config pwa/vite.config.mjs   # -> pwa/dist
```

## Publish (free)

Any static host over HTTPS works. The simplest: open https://app.netlify.com/drop and drag
the `pwa/dist` folder (or the zip's contents) onto the page. Netlify gives a link such as
`https://<name>.netlify.app` to share with families.

## Updating

Bump `VERSION` in `web/public/sw.js` with every release, otherwise phones keep the cached
old version. Recorded intro narration goes in `web/public/intro/` as `intro_he_01.mp3` …
`intro_en_08.mp3`.
