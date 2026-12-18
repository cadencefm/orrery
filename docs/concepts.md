# Reading the score

> Eliminate the distinction between the representation of music and the means of manipulating it.

Listen to a bass line and a melody together. A third rhythm can appear in the places
where both land on the same beat. In Orrery, you can pick up a phrase, bring it
near another and choose **Meet** to play those coincidences. Change the source and
the new rhythm follows.

Orrery draws on Strudel’s way of building a family of patterns from a small expression,
the precise timing of a tracker and the patchable relationships of modular synthesis.
One hand can point, sweep or pull while the other plays notes or changes the gesture.

## Layers and sequences

A small vocabulary can describe a surprising amount of music.

```text
layer(
    seq(A, B),
    seq(C),
    seq(D, E, F)
)
```

Read down for what happens together. Read across for what happens in succession.
A chord layers notes. An arpeggio puts them in sequence. A section layers parts.
Each letter might open into another arrangement of layers and sequences.

In Orrery, sections play in order, passages group visits, and the parts of a
section begin together. A phrase can borrow an interval from another phrase,
combine it with a second one and become the source of further variations.

## The shape of time

The ends of a phrase meet on a circle. A straight line makes distances in time easy
to compare. A graph reveals what depends on what. Each shape makes a different
musical decision easier.

Open Duet in Whitewater and unroll it. Follow one note through the bend. Its distance
from the center becomes its height on the piano roll. Its place around the rim becomes
its distance from the left edge. Try selecting a few steps with Shift-drag in one shape.
Press **U** and pull the selection out of the other.

A cycle has a period. A particular use of it has a start and a span. A sound it
starts can outlive both. Two cycles of twelve and sixteen steps share a downbeat
every forty-eight steps if they keep turning. A section that restarts them sooner
changes the rhythm. Equal angles mean equal times only when rings share a clock.

Use **More → Shift +1** on one of the inputs to a Meet. Listen to which
attacks disappear and which new ones line up. Undo the shift to compare.

## Giving an interval a name

A fragment can live inside a phrase until the musician picks it up. That gesture
gives it an identity. What happens to time depends on what the musician takes.

- **Extracting** two bars gives existing time a name. The playhead enters the child
  and returns to the parent. The rest of the song stays where it was.
- **Layering** a four-step fragment over its sixteen-step source adds a voice to
  the same span. Its fourth trip around can answer the end of the parent phrase.
- **Inserting** another visit adds time. Everything after the insertion moves.

Try [shaping the score](playing.md#shape-the-score) while the transport runs.

## A thing, its uses and what happened

One chorus can have three places in a song. A four-step figure might sound eight
times during one of those visits. The **definition** is the figure. A **use** puts it
in a musical context. An **occurrence** is one particular turn or strike. These are
three different answers to the question “Which note am I changing?”

Take the last two steps of a phrase and the first three of its next turn. The resulting
five-step idea has its own downbeat. Change a note in the child. The source keeps its
pitch, and the untouched steps in the child still follow it. Inherit reveals what the
source plays *now*. In Orrery a local override covers the whole step and repeats with
the pattern. Editing step three changes it on every turn of that child.

Follow a ribbon upstream to change a shared source. To check which parts could
change, open **Trace** and hold a step before you edit.

## A rest can have consequences

Try [following a note](playing.md#follow-a-note) in Confluence.
Step two of Weave 6 is C5. In Sawgrass the corresponding step is four. It's silent.
Follow that silence into Pulse and step five is G2.

Sawgrass uses **Meet**. Glass has no attack at the corresponding step, so the piano
note can't pass. Pulse uses **Weave**. That gap lets the bass supply G2.
Changing the pitch of the piano alone leaves the G2 intact. Adding a Glass attack
opens the way for the piano and displaces the bass.

The mint trace follows this dependency through the rest. A highlighted step can
affect another part even if that step makes no sound.

## Keep a place in the music

Hold a step in Weave 6. Shift-click the Whitewater sector on the score moon.
Listen as the playhead travels through Whitewater while the gold arc stays
on Shallows. The moon lets you compare two places in the song without losing
the note you were studying.

To keep a part nearby as you move, point at it and press **Tab**. It stays in the
lower-left corner. Click its miniature to return.
