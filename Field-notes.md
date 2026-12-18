# Orrery field notes

> Eliminate the distinction between the representation of music and the means of manipulating it.

Listen to a bass line and a melody for long enough and a third rhythm starts to suggest itself.
It's the places where they land together. If I can see those meetings, can I pick them up?
Can I give them to a rimshot? If I move the bass, will the rimshot move with it?

A good picture of the music suggests something to try. The instrument should let the hand
go straight to the interesting thing.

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

This is a way to think about music. Orrery implements a particular version of it.
Sections play in order, passages group visits, and the parts of a section begin together.
A phrase can borrow an interval from another phrase, combine it with a second one,
and become the source of further variations.

What if a slow texture could cross several section boundaries while verses and choruses
took turns on another ring? The same vocabulary gives us a way to ask that question.

## The shape of time

The ends of a phrase meet on a circle. A straight line makes distances in time easy
to compare. A graph reveals what depends on what. Each shape makes a different
musical decision easier.

Open Duet in Whitewater and unroll it. Follow one note through the bend. Its distance
from the center becomes its height on the piano roll. Its place around the rim becomes
its distance from the left edge. The hand should be able to start selecting music in
one shape and finish the gesture in the other.

A cycle has a period. A particular use of it has a start and a span. A sound it
starts can outlive both. Two cycles of twelve and sixteen steps share a downbeat
every forty-eight steps if they keep turning. A section that restarts them sooner
changes the rhythm. Equal angles mean equal times only when rings share a clock.

A useful test for a picture of coincidence is to rotate one phrase and take the
attacks it shares with another. The result should reflect the rotation you can see
and hear. Getting the right answer for the original phrases would still make the
instrument feel broken.

## Giving an interval a name

A fragment can live inside a phrase until the musician picks it up. That gesture
gives it an identity. What happens to time depends on what the musician takes.

- **Extracting** two bars gives existing time a name. The playhead enters the child
  and returns to the parent. The rest of the song stays where it was.
- **Layering** a four-step fragment over its sixteen-step source adds a voice to
  the same span. Its fourth trip around can answer the end of the parent phrase.
- **Inserting** another visit adds time. Everything after the insertion moves.

These differences should be visible before the hand lets go.

## A thing, its uses and what happened

One chorus can have three places in a song. A four-step figure might sound eight
times during one of those visits. The **definition** is the figure. A **use** puts it
in a musical context. An **occurrence** is one particular turn or strike. These are
three different answers to the question “Which note am I changing?”

Take the last two steps of a phrase and the first three of its next turn. The resulting
five-step idea has its own downbeat. Change a note in the child. The source keeps its
pitch, and the untouched steps in the child still follow it. Inherit reveals what the
source plays *now*. In Orrery a local override covers the whole step and repeats with
the pattern. Changing just the third performance of that step is a different ambition.

A musician should be able to tell which changes will travel before making an edit.
The path into an object can help. Entering through a particular visit suggests local
intent. Following the ribbon back to a source suggests a shared edit.

## A rest can have consequences

Try [following a note](docs/playing.md#follow-a-note) in Confluence.
Step two of Weave 6 is C5. In Sawgrass the corresponding step is four. It's silent.
Follow that silence into Pulse and step five is G2.

Sawgrass uses **Meet**. Glass has no attack at the corresponding step, so the piano
note can't pass. Pulse uses **Weave**. That gap lets the bass supply G2.
Changing the pitch of the piano alone leaves the G2 intact. Adding a Glass attack
opens the way for the piano and displaces the bass.

A connection can matter even when it carries silence. A trace should help a musician
understand why the note sounded, why it didn't, and where to reach to change that.

## A place to leave things

Show the immediate contents of the thing in hand. A score can show a whole section
as a single span. A section can show its layers. A phrase can show its notes.
A miniature only needs enough detail to recognize the thing and find it again.

Keep the location of an edit independent of the playhead. I might be studying an
entrance in the second verse while listening to the bridge. The score moon can keep
both places in sight. When I come back, my hand remembers where the phrase was.

Quietness matters. Let a connection reveal its extent as the pointer approaches.
Bring compatible actions near their target. Keep their colors and positions familiar.
Leave enough empty space to imagine putting something there.

## Questions worth playing through

- If a melody passes from piano to violin, should following it take me to the
  violin? What if I wanted to stay with the pianist? What should stay visible
  during the eight bars when the melody disappears?
- Can I set aside an unfinished idea, hear it on its own, then decide where it
  belongs? How should that feel different from detaching a part that already plays?
- When a source grows, should a borrowed fragment follow its endpoints, its
  original duration, or the notes I first picked up?

Try one small test while the music plays. Keep the score in sight, enter a phrase,
change a note, compare two uses and come back. Notice where the hand hesitates.
Notice whether the music suggests something you hadn't planned.
