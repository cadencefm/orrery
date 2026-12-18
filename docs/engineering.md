# Engineering scope for Orrery

Preserve the musician's ability to hold a note, follow a relationship, and return to the same
place while the song plays. Keep the static site independently runnable. Change one boundary
at a time, with the behavior that justifies the change in the same pull request.

## First three changes

### 1. Give each project its own history and recovery state

**Reproduction.** Start in a blank sketch, create a kick, load Confluence from File, and undo.
The previous sketch returns. In [app.js](../web/app.js), `replace` uses `edit`, so the previous
document enters the same undo history as a note change. Autosave also follows the original
page query, even after switching projects.

Give a document session ownership of score data, undo, redo and the save destination.
Parse and validate a replacement before changing the active session. Decide what to save
or discard before replacing edited work. Keep project replacement separate from the operation
that commits an edit. Give a drag a preview, a cancellation path and one undo entry.

**Proof.** Exercise New, example loading, JSON import, malformed input, cancelled replacement,
quota failure and reload in the browser. Successful replacement starts fresh history.
A failed or cancelled replacement keeps the old score, position, edits and recovery copy.
Dragging a note through several pitches undoes in one step.

### 2. Separate listening, navigation and musical edits before adding Follow

[Navigation](../web/app.js) currently changes the view, solo and loop state and calls
`publish`. [The player](../web/audio.js) then sends the whole compiled song to the
worklet. A new follow policy that calls this path could change what the musician hears.

Keep playback position, the held musical address and the object being edited distinct.
Start by letting the section moon follow playback while a held note stays put. Derive
the display from those inputs. Make cue, loop and solo changes explicit. For automatic
part selection, first try a unique linked continuation. Treat a gap or several equally
plausible continuations as a musical decision. Never move the active drag target.

**Proof.** Hold step two in Weave 6, cue Whitewater, follow a branch and return.
Compare playback with and without navigation. Observe the player boundary to verify
that moving focus alone sends no new song, seek or mix change. Check an edit that
straddles a section boundary.

### 3. Share musical coordinates across drawing and gestures

[Projection](../web/bend.js) and [interval selection](../web/sequences.js) already give
us a common vocabulary. The editor also computes snap positions, selection extents
and trim limits during pointer input. [Drawing](../web/art.js) makes related decisions
about the rims, cells, endpoints and links. Let one layout describe what can be picked up.
Give the pointer and radial menus the same edit operations.

**Proof.** Start a selection on the ring, unroll it, then pull it from the grid.
Try the reverse path, a downbeat crossing, uneven section lengths and a cancelled trim.
Compare selected musical addresses and resulting events. Review motion separately at
narrow and wide window sizes with playback running.

## Before expanding sounds and song size

- **Score and instrument definitions.** [score.js](../web/score.js) includes the
  Tidelines example, instrument definitions and a second event compiler.
  [garden.js](../web/garden.js) compiles the editable score. Move the example to
  authored score data and separate shared instrument definitions from song data.
  Preserve event timing and dynamics. Give each instrument a stable identity and family
  so adding a sound cannot change existing projects, pitch ranges or grouping by index.
- **Audio messages and export.** Keep [one rendering engine](../web/engine.js) for the
  worklet and [export](../web/render.js). Measure full-song messages during a drag,
  the per-hit messages the editor currently ignores, and voice turnover in a dense
  passage. Measure preview onset at 44.1, 48 and 96 kHz. Preview currently rounds via
  48 kHz even when the device runs at another rate. Test the longest supported export
  against a memory budget before allocating the entire WAV. Keep audible quality
  targets distinct from same-render checks.

## Repository and CI

Use the fast Node suite and muted Chromium checks on pull requests. Keep publishing
credentials out of project code and limit deployment to the tested files in `web/`.
Before enabling required checks, confirm the job name on a real pull request. Protect
main against deletion and force pushes, keep dependency updates reviewable, and choose
a review policy that works for a solo maintainer.

Add a WebKit run for storage, gesture and audio differences, with a real Safari and
device pass before a release. Keep release listening and motion checks alongside
automation. A moving clock and a non-silent WAV alone cannot establish sound quality.
