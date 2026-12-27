# YouTube Long Videos Filter

A Chrome Manifest V3 extension that filters YouTube recommendations by duration and language, can cap playback at 1×, hides the Shorts navigation entry, and redirects TikTok pages to a local blocked page.

## Features

- Hide YouTube videos shorter than a chosen duration. Unknown durations are hidden while duration filtering is enabled.
- Filter video cards to English or Ukrainian. The default is **Any language**. When language filtering is active, unknown-language videos are hidden by default; the popup can allow them.
- Keep playback at or below 1×, hide the Shorts navigation entry, and enable or disable TikTok blocking.
- Store preferences locally with `chrome.storage.local`. No external APIs or transcript downloads are used.

Language detection uses visible card titles and descriptions, plus subtitle language metadata when it is already present in the card DOM. It combines script and common-word signals, uses confidence thresholds, treats balanced multilingual text as unknown, and caches results by YouTube video ID. Detection is heuristic and can misclassify videos; short titles and proper names often remain unknown.

## Build

Install Node.js, then run:

```sh
npm install
npm run build
```

TypeScript sources are in `src/`. The build emits the JavaScript files Chrome loads into `content/`, `popup/`, and `background/`.

## Install in Chrome

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Choose **Load unpacked** and select the project folder containing `manifest.json`.
3. Open YouTube and refresh any YouTube tabs that were already open.

## Configure

Open the extension popup to set the duration threshold, playback-speed limit, TikTok blocker, and video language. Selecting **Any language** disables language filtering. **Show videos when language is unknown** only affects English or Ukrainian filtering. Setting changes are saved locally and applied to open YouTube pages without reloading them.

## Run language checks

```sh
npm run test:language
```
