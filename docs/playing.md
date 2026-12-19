# Playing Orrery

A **score** plays sections in sequence. Each **section** runs its parts together.
A **part** plays a repeating phrase through an instrument. A **passage** groups
consecutive visits so you can handle a stretch of music as one thing.

The examples open in [Orrery](https://orrery.cadence.fm/).

## Play by touch

Try [Lumen](https://orrery.cadence.fm/?lumen) in portrait. Tap **Play** or tap
the sky with two fingers to start and pause. The oscillator and envelope sit
above the notes and the two sends below. On a wide screen they sit to the sides.

- **Hold the center** until the action moons appear. Slide toward a moon
  and lift when it grows and lights up. You can release before the rim.
  Slide back to the center and lift to cancel. For separate taps, lift in
  the center without aiming, then tap a moon.
- **Tap a step** to hear its note or add one in a rest. Drag toward the rim
  to raise pitch, or toward the center to lower it. On the grid, drag vertically.
- **Hold a pitched dot** to magnify that voice. Slide up or down to tune it
  and left or right to play it softer or louder. Lift to keep the change.
  Hold a drum hit to focus its velocity. Holding the space beside a pitch
  opens the step wheel.
- **Hold a silent step** to focus it without adding a note. A quick tap
  still writes immediately. Use **Actions → Slice** to start a selection
  on a silent step. On sections and the score, hold and sweep across bars
  or visits. Lift and use **Actions → Pull out**, or keep dragging into open sky.
- **Spread two fingers around a note or drum hit** to bring it into focus.
  The dot nearest the midpoint gets focus. Pinch together to return to the phrase.
  Try it around the third of a chord.
- **Twist counterclockwise** to unroll any phrase and clockwise to curl it.
  This works in step focus too. The view follows your fingers and settles
  when you lift. To shift the music in time, use **More → Shift +1** or **Shift −1**.
- **On sections and the score**, twist to curl or unroll. Spread over a
  section or part to enter it. Pinch to move up a level.

## Travel through a score

Open **File → Afterglow** and hold F4 in the first chord. Bring two fingers
together to pull back through Voicings and Turning to the score. Keep both
fingers down and spread them to retrace the same path to F4. Lift at any
level to stay there.

Starting on the score, spread over a segment to open its section. Keep
spreading to reach a part, then a step. A passage or a group of parts
adds another level. Zoom follows where a part plays, including
when its notes come from somewhere else. Playback keeps its place.

On a keyboard, point at the destination and press **+** or **=** to move
inward. Press **−** to move out. At the center of a score, the default
is the playing section. Within a section, the last visited part is preferred.
- **Hold a nearby part** and lift to play from it, pin it or change its size.
  Hold a section to cue it. Tap **Actions** to open the same choices
  on the grid. The arrows below the music lead to more choices.

On phones, undo, redo, arrangement and source controls are along the bottom.
The **Source** button opens the text. Tap the text itself to type. Use **Done**
to dismiss it, or to restore the last valid definition if a draft is incomplete.

## Make a beat

1. Open [a blank sketch](https://orrery.cadence.fm/?blank). If you've already made a sketch,
   save it as JSON before using **File → New blank**.
2. Click the gold **Section** at twelve o'clock. You have two bars of silence.
3. Press **Q**, **P**, **1** in sequence to add a kick. Each key chooses a moon.
4. Type `a...a...a...a...` and press **Space**. Each period leaves a rest.
5. With the pointer over the kick, press **Tab** to pin it. Press **Q**, **P**, **8**
   to add an electric piano. Play a few notes against the beat.

Hold the center of a ring, right-click open sky or press **Q** to see what you can
do here. Use a moon’s key or the arrows and Enter. **Esc** goes up one level.
You can still grab a note or use the transport while the moons are visible.
**Q** closes the wheel. Use **[** and **]** to page through long lists.

## Shape a groove

Choose **File → Pocket** and press **Space**. The hi-hat plays a 16-step
pattern over a kick, clap and a 12-step woodblock phrase. Hold the first
hi-hat dot or point to it and press **V**.

- Drag the hit up for a stronger attack or down for a softer one. The height
  of each stem shows velocity. The other hits stay put as you edit.
- Tap or drag the right moon from *pp* to *ff*. The dial and the gold rim
  show the same velocity, from 1 to 127. **↑** and **↓** adjust by one,
  or by eight with **Shift**. A sweep is one undo.
- Scroll in open sky or use **[** and **]** to visit each step. On a rest,
  tap the hollow hit or turn the dial to place one. **Enter** or a key from
  **A–K** plays the current hit or fills a rest. **Erase** leaves a rest.
- Try **U** to straighten the phrase, then pinch out to the section and
  spread over the clap. The same controls work on all four rhythm parts.

Velocity edits keep a hit's tuning and duration. If a step contains several
simultaneous hits, its stem shows the strongest attack and the others change
in proportion. An edit to a borrowed step stays local to its part.

## Play an instrument you can edit

Open [Lumen](https://orrery.cadence.fm/?lumen) or choose **File → Lumen**.
Press **Space**. The part called Seed supplies the melody and the shape of the
oscillator. Drag a pitch outward and watch the wave in the upper left change.

- **Oscillator** · Turn the gold dots around the wave to move its brightness
  pattern forward or back without moving the notes.
- **Envelope** · Drag right for a longer decay, up for a slower attack.
- **Delay** and **Reverb** · Drag up to send more sound to either effect.
  The diagrams show the repeat levels and the room’s decay.

Click one of these circles to open its definition. The **Phrase** and
**Instrument** buttons move between the notes and their sound. In the
instrument, replace `[x .]` with `[. x]`. Listen for each strike a sixteenth
later while the pitch ring keeps turning. **Esc** cancels a drag. **Undo**
restores a completed gesture.

To make your own, open a pitched part and choose **Listen… → Define sound**
from its action wheel. You can also reach it from the Sound moon. Try changing
`sine` to `triangle`. Selecting a catalog sound replaces the custom definition.
Save JSON to keep the instrument with its phrase. When nearby parts occupy the
sky, open **Source → Instrument** to focus on the signal controls. On very short screens you can edit the values in the text.

See [instrument notation](spec/instruments.md) for the inputs and units.

## Play the source

Open [Crossings](https://orrery.cadence.fm/?crossings). Start playback with **Space**.
Press **backtick** or click **Source** to open the definition of Glass 1. From a
section or the score, choose a part in the panel. **Backtick** closes the panel again.

- Drag the first note outward. Its pitch changes in the text. Select a pitch in
  the text to locate its step on the ring. Press **U** with the canvas focused
  to try the same gesture on the grid.
- Change the first `C5` to a dot. Listen to what disappears from the answer.
  Choose **Reverse 2** under **Used by**. Its eight steps come from the start
  of Glass, including rests. **From** takes you back.
- Change a note on the Reverse ring. The new `set` is local to Reverse.
  Point to it and press **I** to inherit that step again.
- Shift-drag a few steps into empty sky. Open the new part under **Used by**
  to see its `cut`. **Undo** removes the extraction.

While typing, **⌘/Ctrl + Enter** toggles playback. A complete definition plays as
you edit. If it’s incomplete, the last valid music continues. **Esc** restores
that definition. Undo and redo work across text and gesture edits. Save JSON
to keep a copy of your changes to an example.

See [phrase notation](spec/phrases.md) for the writing conventions.

## Hear one voice move

Choose **File → Afterglow** and start playback. At twelve o’clock, hold the
second dot from the inside, F4. Slide up one rung to F♯4. Listen for the
change from D minor seventh to D dominant seventh. Try easing the third back
by sliding left. A quick drag before the close-up opens moves the whole chord.

From the orbit, the held step turns to twelve o’clock and the pitch lines
curve away on either side. From the grid, they stay straight. Press **U**
or tap **Unroll** or **Curl** to change the shape around the same note.
The left moon keeps showing the phrase and its playhead. On a trackpad,
try pinching over a note. If the browser doesn't send rotation, use **U**.

Drag the gold note vertically for pitch and horizontally for velocity.
Its rim shows the strength of the attack. Tap another note in the stack
to bring that voice to the center.

Scroll over empty sky to spin through the phrase. Down or right goes forward,
up or left goes back. The distance you scroll determines how far you travel,
including the momentum your device supplies. Once you start in open sky,
keep scrolling even when a note passes under the pointer. Pause before
starting a new scroll. **[** and **]** or the arrows beside the step number
move one step at a time. All three wrap at the seam.

A hollow center marks a step without an attack. Earlier notes may still be
ringing. Use **↑** and **↓** to choose a pitch, then tap the center or press
**Enter** to place it. You can also drag out a pitch and velocity, play a key
from **A–K**, or tap the interval moon. Erasing the last voice leaves the step
in focus. Moving through empty steps alone never writes into the phrase.

The right moon turns an octave into twelve positions. Its top marks the root.
The small ring marks the bass. Tap a lit degree to select it, or tap a dim
degree to add it. Try adding the minor third to E5 at step 23 to hear E5
and G5 together. **Add voice** suggests a free pitch. **Remove voice** takes
out the selected pitch. With a single pitch, **Erase** leaves a rest.

Compare step 1 with step 9. The same four degrees make the same shape,
but F4 is now in the bass. Tap a chord name with ↻ to try another reading,
such as F major sixth. This changes only the labels and diagram. When there
is no matching chord, the degrees show intervals above the bass.

Point at a note and press **V**, or use **←** and **→** to choose a step
before pressing **V**. In detail, **Tab** cycles through voices, **↑** and
**↓** move by semitones, and **←** and **→** adjust velocity by one.
Hold **Shift** for octaves or larger velocity changes. **Enter** auditions
the event. **Esc** cancels a drag. Tap the left moon or press **Esc** when
at rest to return to the original orbit or grid. Each drag is one undo.
Use the same gestures in the unrolled grid. An edit on a borrowed chord
makes the whole step local. Inherit the step again to follow its source.

## Shape a phrase

Time runs clockwise from the top. Click to place a note. Drag outward to raise
its pitch or increase the strength of a drum hit. Scroll over a note to change
velocity. Right-click to leave a rest. **Z** and **X** change octaves.

Press **U** to unroll the phrase. Time now runs left to right. The selection stays
with the music when you curl it back up.

Hold **Shift**, sweep across some steps and keep dragging into open sky. Or release,
grab the gold interval, and pull it out. **Slice** in the action wheel starts a sweep
without a modifier. A curled phrase can cross the downbeat. Include rests to preserve
the space between notes.

The child plays alongside its source. Drag the gold ends on the source to trim the
borrowed interval. Curl first for an interval that wraps. Click the child and change
one step. That step is now local. **Alt-click** it or point at it and press **I** to
inherit again. **More → Detach** keeps the current result and removes the links.

## Combine two ideas

Drag an interval toward another part. Pause over a choice to audition it. Hover over
a closed group to open it. **Combine** in the wheel also reaches parts in other sections.
With no selection it uses the whole cycle.

| Choice | What plays |
| --- | --- |
| Stack | Both inputs together, with up to eight distinct pitches per step |
| Weave | The first phrase, with the other filling its rests |
| Meet | Attacks from the first phrase where the other also strikes |
| Chain | The selected interval followed by the other phrase |
| Reverse | The interval in reverse order through the other instrument |

## Shape the score

Try these gestures in [Confluence](https://orrery.cadence.fm/).

- Pull **Flood** and **Riptide** out together. One passage now occupies their twelve bars.
  **Ungroup** promotes the visits one level.
- Enter **Whitewater**. Pull bars three and four into the sky. The playhead passes through
  **Before**, **Bars 3–4** and **After** in order. Open the middle ring to change its parts.
  Undo restores the unsplit section. Ungroup keeps the split.
- **Repeat linked** appends a new visit whose parts borrow the original notes. Move a
  visit earlier or later from **More**.

A bar cut leaves the source parts in **Before**, or in **After** if you took the beginning.
The other visits borrow their steps with the correct phase. Mixer settings and dynamics
are copied. For spans longer than eight bars, borrowed parts cycle at the source period
to stay within the 128-step limit.

**Arrange** shows the whole timeline. Click a region to enter it. Use **U** in the
focused editor to extract music on a straight grid. Score and section selections stop at
their boundaries.

## Find your way back

| Corner | What stays within reach |
| --- | --- |
| Upper left | Score. Gold marks the edit, mint marks playback. Click the center to return or a sector to enter a visit. |
| Upper right | The enclosing section or passage. Shift-click either upper rim to play from a bar without leaving the editor. |
| Lower left | A pinned part or the last part you left. Tab toggles a pin. The newest pin takes the corner. |
| Lower right | Sound, level, mute, solo and audition. The wave is a symbol. The arc shows the part level. |

**Space** plays or pauses. **Enter** cues the pointed section or your current one.
**L** loops the current passage or section. The loop and any solo stay in place
as you explore. Press **L** again to release the loop or tap the solo name to
hear the ensemble. Cue outside the loop to leave it. Shift-click a satellite to cue its
section. Drag a satellite to place it and scroll to resize it. **Esc** steps back.
Undo with **Cmd/Ctrl + Z**, redo with **Cmd/Ctrl + Shift + Z**.

## Follow a note

Open [Weave 6](https://orrery.cadence.fm/?trace). Point to step two and click to hold it.
The marimba note passes through a rest in Strings. Mint outlines mark which steps
depend on the held step, including rests. Open **Riptide** and enter **Sawgrass**.
Follow the highlighted rest to **Pulse**. [Why does a rest matter?](concepts.md#a-rest-can-have-consequences)

Escape returns to the held step and open branch. Arrow keys move the held step.
**Shift + T** toggles Trace. Open [Driftwood](https://orrery.cadence.fm/?deep) to explore
a longer chain. The branches group related parts by section, instrument family and
smaller sets. Opening or closing them leaves the score intact.

For smaller examples, try [Crossings](https://orrery.cadence.fm/?crossings) or open
[Tidelines](https://orrery.cadence.fm/?tidelines) for a larger arrangement.
