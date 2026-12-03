# Chunkly for Chrome

Select a word or phrase on any page and add it to your [Chunkly](https://chunkly.online) module. Fill with AI writes the definition, translation, example and exercises for you.

> Early version. Not in the Chrome Web Store yet: install it from GitHub as shown below.

## Install

1. Download `chunkly-extension-<version>.zip` from [Releases](../../releases) and unzip it.
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the unzipped folder.
4. Sign in at [chunkly.online](https://chunkly.online) in the same Chrome profile.

To update, download the new zip, replace the folder and press the reload icon on the extension card.

## What it sends

Only after you press the button: the selected phrase and the sentence around it, to the Chunkly API, using your existing Chunkly sign-in. Nothing else from the page, no tracking.

## Develop

```sh
npm ci
npm run build:dev   # dist/ for a local API on localhost:8080
npm run build       # dist/ for api.chunkly.online
```

Load `dist/` with **Load unpacked**. See [AGENTS.md](./AGENTS.md) for how it works.

## License

MIT
