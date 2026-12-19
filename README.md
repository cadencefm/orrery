# Orrery

Orrery is a musical score you can play and reshape in the browser. Write a melody around
a ring. Unroll it into a piano roll. Pull a few notes into their own orbit and hear them
repeat against the original. The two phrases stay connected as you edit.

## Play

Open [Confluence](https://orrery.cadence.fm/) and press **Space**.
Click **Whitewater**, open **Harmony**, then choose **Duet**. Press **U** to straighten the
melody. Press it again to watch the ends meet.

To start from silence, open [a blank sketch](https://orrery.cadence.fm/?blank). Choose the gold
**Section** to begin with time, or pick a sound to begin with a part. Hold the center of a
ring and slide toward an action moon, or press **Q**.

**File → Save JSON** keeps an editable copy. **Export WAV** renders stereo audio.
Blank sketches autosave to one slot in this browser. Open **?blank** to recover it.
Examples and imported files use explicit JSON saves. Each project has its own undo history.
Save a copy before opening another score or changing hosts.

- [Playing Orrery](docs/playing.md) covers note entry, linked phrases, trace and navigation.
- [Reading the score](docs/concepts.md) explains how layers, cycles and borrowed intervals fit together.
- [Contributing](CONTRIBUTING.md) describes the code, tests and development workflow.

## Run locally

Use Node.js and npm. The project pins a development version in `.nvmrc`.
From the repository root, run

```sh
npm ci
npm run dev
```

Open [localhost:8001](http://localhost:8001/). Save your sketch and refresh to pick up edits.
Use HTTP on localhost or HTTPS so the browser can start the audio worklet.

## Check a change

```sh
npm test
npx playwright install chromium --only-shell
npm run check
```

The first command runs the musical model and engine tests. Install the headless browser once
and again when Playwright changes. The full check includes formatting, lint, unit tests and
a browser session served under `/orrery/`.

## Static hosting

Run `npm run build` after installing the development dependencies, then serve the **contents of [web/](web/)**. The built site needs no bundler, server-side application, CDN or package installation on the host. The editor, audio worklet,
export worker and example songs use relative URLs so the same files work at a domain root
or under a project path. Include [LICENSE](LICENSE) with distributed copies.
The Pages workflow serves it as `LICENSE.txt`.

## License

[MIT](LICENSE) · Copyright (c) 2026 Cadence contributors
