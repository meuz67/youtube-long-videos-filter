# YouTube Long Videos Filter

Chrome Manifest V3 extension that hides YouTube video cards shorter than the configured duration, including cards with unknown durations. Ads are left visible. It can also keep playback at or below 1× speed.

## Build

```sh
npm install
npm run build
```

TypeScript sources are in `src/`. The build writes the JavaScript files Chrome runs into `content/` and `popup/`.

## Install in Chrome

Open `chrome://extensions`, enable Developer mode, select **Load unpacked**, and choose this folder. Refresh YouTube tabs that were already open.
