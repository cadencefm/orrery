# Developing Orrery

Orrery is a static site. The browser runs the modules in `web/`, including TypeScript emitted into `web/compiled/` by `npm run build`.
Node and npm provide the development server, checks and browser tests.

## Start a session

Use the Node version in [`.nvmrc`](.nvmrc). With the nvm plugin for Fish, run
`nvm use (cat .nvmrc)` if the version is already installed. Then run these commands
from the repository root.

```sh
npm ci
npm run dev
```

Open [localhost:8001](http://localhost:8001/). The server binds to loopback and serves
only `web/`. Reload when you're ready to hear a change. Automatic reloads would
interrupt playback and discard unsaved work in an example. The development, test and transcription
scripts compile `language/` before starting. Run `npm run build` after editing TypeScript
while the server is already running. Generated modules stay out of Git.

To exercise the site under a project path, run
`npm run dev -- --port 8080 --base /orrery/` and open
[localhost:8080/orrery/](http://localhost:8080/orrery/). Ports have separate browser storage.
Keep asset, worklet and worker URLs relative. Serve JavaScript modules with a JavaScript
MIME type and use HTTPS outside localhost.

## Work on the musical vocabulary

Keep timing and binding studies in [examples/scores](examples/scores/) as JSON. Describe the
musical behavior in [the specification](docs/spec/music.md) and exercise it through
the public reader. Include a case where an edit or a change of temporal context
makes the distinction audible or observable.

The local reader, score command and their tests use strict TypeScript. Node runs
erasable types directly. Use explicit `.ts` imports and validate external data
before treating it as a musical expression. The [live phrase language](docs/spec/phrases.md)
uses the same TypeScript toolchain. Its bindings compile to the editor’s phrase graph.
The independent tick reader in `music/` can check the resulting performance.

Start with [handwritten Crossings](examples/scores/crossings.json) for an example
of reuse. Run `npm run scores -- --tick 7920 --trace examples/scores/crossings.json`
to follow a pitch through two references. Compare it with the generated
`generated/scores/crossings.json`, which writes out the derived parts.

### Try the music from the editor

Run `npm run transcribe` to generate local JSON studies of Crossings, Confluence
and Tidelines in `generated/scores/`. The files are regenerated on every run.
Keep hand-written examples in `examples/scores/`. Compare the two readings
of Glass at the last bass attack of the first bar.

```sh
npm run scores -- --tick 3360 generated/scores/crossings.json
npm run scores -- --tick 3360 generated/scores/crossings-hold.json
```

The first keeps a pitch for one sixteenth and writes a single rest for the
remaining gap. The second holds it through the gap until the next pitch or
the end of that phrase. A strike advances straight to the next strike. Each
reading uses the same gate durations, so a held pitch can remain available
to another clock after the original sound ends.

[The adapter](tools/live-scores.mjs) reads resolved parts. [The transcription](tools/transcription.ts)
keeps section and part names, repeated cycles, rotations, chords and dynamics.
It writes a final partial turn as a literal prefix. Linked transformations and
local edits are already resolved. The browser still supplies tempo, instruments
and mix for listening. These expressions cannot restore an editable project.

The report separates stored expressions from visits counted through repeats.
It compares attack positions, pitches, effective velocities and rounded gate
lengths with the browser schedule as a diagnostic. Try changing a pairing
or a rest to find what the performance alone cannot tell you.

## Check a change

Install Chromium once with `npx playwright install chromium --only-shell`. On a fresh
Linux machine, `npx playwright install --with-deps chromium --only-shell` installs
system libraries as well. Rerun the browser install after upgrading Playwright.

| Command | Use |
| --- | --- |
| `npm run build` | Compile the browser language modules. |
| `npm run scores` | Inspect the JSON examples in the [musical expression draft](docs/spec/music.md). |
| `npm run typecheck` | Check strict TypeScript without emitting JavaScript. |
| `npm test` | Run the Node tests for composition, timing, navigation and audio. |
| `npm run test:watch` | Rerun affected tests while editing. |
| `npm run test:browser` | Drive the editor in headless Chromium with muted output. |
| `npm run format` | Format files and organize imports with Biome. Review the diff. |
| `npm run lint` | Check formatting, imports and lint without writing files. |
| `npm run check` | Run the same checks as CI. |

Playwright starts its own server on port 4173 under `/orrery/`. Each test gets
fresh browser storage. A failed run leaves diagnostics in `test-results/`.
Inspect a trace with `npx playwright show-trace <path-to-trace.zip>`.

[CI](.github/workflows/check.yml) checks pull requests and pushes to main. It can also
run manually. Only a push to `main` that passes verification publishes to GitHub Pages.
The verification job builds and packages `web/` and a separate deployment job receives the Pages
permissions. Both pull requests and manual runs stop after verification.

The Pages source is GitHub Actions. Configure the custom domain in Pages settings.
DNS belongs to the domain owner. The workflow needs no cloud credentials.

## Find the owner

| To change | Start here |
| --- | --- |
| Source editing | [phrase.ts](language/phrase.ts) parses a binding. [document.ts](language/document.ts) resolves its inputs and patches the source. [lens.ts](language/lens.ts) owns the editing surface. |
| The draft expression algebra | [expression.ts](music/expression.ts) owns the JSON vocabulary. [score.ts](music/score.ts) projects values and triggers. |
| The meaning of a phrase, local edit or transformation | [garden.js](web/garden.js) resolves inputs and compiles timed events. [sequences.js](web/sequences.js) owns passage structure and selection intervals. |
| What stays visible as you travel | [branches.js](web/branches.js) groups related parts. [moons.js](web/moons.js) places the corners and maps a click back to song time. |
| Finger gestures | [touch.ts](language/touch.ts) distinguishes taps, holds, drags and pairs of contacts before the canvas commits an edit. [navigation.ts](language/navigation.ts) interprets scale and rotation from contacts and trackpads. [Touch tests](e2e/touch.spec.mjs) send simultaneous contacts through Chromium. |
| How a gesture maps to music | [bend.js](web/bend.js) projects time and pitch into screen coordinates and back. [art.js](web/art.js) draws the score. |
| Rhythm parts | [rhythm.ts](language/rhythm.ts) maps drum velocities to the ring and dial. Try [Pocket](web/Pocket.json) at `/?rhythm`. |
| Editing a voice | [voicing.ts](language/voicing.ts) relates written pitches to degrees, register and dynamics. [closeup.ts](language/closeup.ts) handles magnified edits. Try [Afterglow](web/Voicings.json) at `/?voicing`. |
| Undo and save points | [session.ts](language/session.ts) tracks revisions for the active document. |
| Interaction and commands | [app.js](web/app.js) coordinates the session. [orbit-menu.js](web/orbit-menu.js) presents the choices. |
| Instrument bindings | [instrument.ts](language/instrument.ts) resolves the signal expressions. [sound.ts](language/sound.ts) supplies the shared oscillator and envelope math. [signals.ts](language/signals.ts) draws the controls and maps gestures to source tokens. |
| Sound | [audio.js](web/audio.js) connects the browser to the worklet. [engine.js](web/engine.js) renders both live playback and [WAV export](web/render.js). |
| Example music | [Crossings.json](web/Crossings.json) seeds [Confluence](web/confluence.js). [score.js](web/score.js) holds the instrument definitions and Tidelines. |

## Tracking work

Look through [issues](https://github.com/cadencefm/orrery/issues) and
[milestones](https://github.com/cadencefm/orrery/milestones) before extending a subsystem.
Search closed issues too. Reopen a recurrence or link its predecessor. Add evidence to the
owning issue when it changes the next decision.

Capture an actionable deferral with the `follow-up` label, an area and a kind. Include a
reproduction or source permalink, the musical or operational consequence and a concrete
way to verify the outcome. Group findings that share an owner and an acceptance check.
Split changes that can ship independently. Use a milestone for an agreed outcome and leave
other work in [unplanned follow-ups](https://github.com/cadencefm/orrery/issues?q=is%3Aopen+is%3Aissue+label%3Afollow-up+no%3Amilestone).

Open a pull request against `main`. Link partial work with `Refs` and completed work with
`Closes`. Include any intermittent failure and its rerun result. Before merging, verify
that every deferred consequence has an owner and an open issue.

## Writing for musicians and contributors

Start with what the musician can make, then show the gesture. Explain the mechanism
when it helps someone decide what to play or edit. Try the steps from the stated starting
point. Keep usage guides and settled specifications in `docs/`, contributor conventions
here, and instructions for coding agents in [AGENTS.md](AGENTS.md). Track proposals,
assessments and unfinished work in GitHub issues.

## Designing an interaction

Aim for production-grade sound and feel. Let the musical shape suggest the gesture.
A ring, its unrolled grid and the links to other parts should agree about what a
musician can pick up and what will change.

Protect the quietness of the editor. Show the immediate contents of the thing in hand.
Let a connection reveal its extent on approach. Keep compatible actions near their
target, with familiar positions and colors. Leave room for the next idea.

## Before sending a change

- Start with a musical task. State what should be visible or audible, including what should
  stay unchanged. Try it while the transport runs. For a gesture, check the ring and grid.
- Make the next change easier. Put a rule where the relevant state lives, keep drawing and
  playback on the same musical definition, and test behavior through the caller's interface.
  Add a browser test for interactions that a model test cannot reach.
- A matching render can establish that an edit preserved sound. For a deliberate sound
  change, describe the target, listen in context and explain the differences. A non-silent
  WAV alone says little about musical quality.
- Update [the playing guide](docs/playing.md) when gestures change. Keep open design
  questions in the relevant issue and make the guide usable on its own.
- In the pull request, include the task, the result, the checks run and any remaining
  uncertainty. Include a short recording when the timing of an interaction matters.
