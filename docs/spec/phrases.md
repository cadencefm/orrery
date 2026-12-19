# Phrase bindings

Each part has one musical expression. A binding name identifies the material
in other expressions. The part name shown on the ring is an independent label.
The project supplies the instrument, mix, tempo, section length and visit order.

```
glass  = [C4 . G4 Bb4 . Eb5 C5 . | F4 . A4 C5 . D5 . Bb4]
mirror = glass | cut 0 8 | reverse
bass   = [C2 . . G2 . . C3 . | F2 . . C2 . . Bb2 .]
meet   = bass | cut 0 16 | mask glass
```

The example shows four parts together. The source lens edits one binding at
a time. Names begin with a lowercase ASCII letter, followed by letters, digits
or underscores. A part can use an earlier definition in the project's node
order. All names in that scope are unique. A name like `p12` belongs to the
part with that ID. Changing a binding name keeps existing links to the same
part. Moving a section changes playback order without changing scope.

## Cells

Each cell occupies a sixteenth, or 240 ticks at 960 PPQ. A pitch strikes at
the start. A dot means absence. Inside brackets, a vertical bar groups cells
visually. A line comment begins with `//`. Patterns have 1 to 128 cells.

```
keys = [(D4 F4 A4)@0.6:3 . A4 .] | rotate 1
```

The chord has three pitches, velocity 0.6 and a gate lasting three cells.
Pitches cover MIDI 0–127, with C4 at 60. Use `#` or `b` for accidentals.
Chords hold up to eight pitches. Optional velocity `@` is greater than zero
and at most 1, default 0.76. Optional gate `:` is greater than zero and at
most 64 cells, default 1.4. A gate can reach beyond the cell that started it.
A ringing tail does not fill a rest for the purposes of a mask.

Within a chord, a pitch can specify its own velocity. In
`(D4 F4@0.4 A4 C5)@0.7:6`, F4 plays at 0.4, the other three pitches play
at 0.7, and all four share the same gate. Accents scale each velocity.
Transposition preserves the written order, including when voices cross.
A stack retains the louder shared velocity and explicit per-pitch velocities.
For a shared pitch with two explicit velocities, the first input wins.

## Borrowing

A bare name follows the source cycle. A derived phrase reads the audible
ordering of its inputs before mixer mute and level. Operations run in the
following order. Each stage is optional.

1. `cut start count` takes a fixed number of cells from a zero-based position,
   wrapping at the seam. Start ranges from 0 to 127. Count ranges from 1 to 128.
2. Choose one operation. `reverse` reverses the selected cells including rests.
   `mask b` keeps a pitch when b is present. `prefer b` fills gaps from b.
   `stack b` combines simultaneous pitches. These operations cycle b from its
   first step. `chain b` appends one cycle of b. With no explicit cut these
   operations take the current length of the first input.
3. `transpose n` shifts the result by up to 36 semitones in either direction.
4. Each `set index cell` replaces one inherited cell before rotation. A dot
   explicitly silences that cell. Removing the set restores inheritance.
5. `rotate n` moves the whole phrase right by n cells, wrapping in both
   directions. A negative value moves left. A literal pattern takes only this stage.

Project JSON stores a source-backed part's definition in `source`. Its resolved
notes, input edges, cycle length, shift and phase are derived at load. Parts
without authored text use the editor's structured fields. The lens can display
those as bindings and accepts textual edits to them.
