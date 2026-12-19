# Musical expressions · working draft

At the start of [Across the seam](../../examples/scores/across-the-seam.json),
the pitch is C4, the gate is high, and there is no trigger. Play the ring just
once and all three statements still hold. A value can already be present when
we enter a piece of music.

The examples are finite JSON expressions. Run `npm run scores` to list their
spans and triggers, or inspect that first instant with

```sh
npm run scores -- --tick 0 examples/scores/across-the-seam.json
```

The [reference reader](../../music/score.ts) runs locally. The browser's Open
JSON command still expects an Orrery project.

## Two questions about time

A quarter note is **960 ticks**. An eighth takes 480 and a triplet eighth takes
320. One tick is the smallest authored unit. An expression E occupies a positive
integer **extent** D(E) in its parent. Its local clock begins at zero.

At any integer tick t, evaluation answers two questions independently.

- **State** S(E, t) gives the values present at t. Each held contribution covers
  a half-open span [from, to), including the first tick and excluding the end.
- **Events** T(E, t) gives the triggers occurring exactly at t. A trigger has
  a position and no duration. Its atom still occupies time in a sequence.

Both answers retain the layers that contributed them. Flat projections keep
multiplicity and traversal order. Outside the local domain both collections are
empty. Every projected span and occurrence satisfies

```text
0 ≤ from < to ≤ D(E)
0 ≤ at < D(E)
```

## Atoms

A score contains one expression. Each form lists all permitted fields.
Here d is a positive integer, v a value and [] an empty result.
The table describes ticks inside [0, d).

| JSON | S(E, t) | T(E, t) |
| --- | --- | --- |
| `{"extent": d, "value": v}` | [v] | [] |
| `{"extent": d, "trigger": true}` | [] | One impulse at t = 0, otherwise [] |
| `{"rest": d}` | [] | [] |

A value is a finite number, a Boolean, or a note object such as
`{"note": 67, "velocity": 0.8}`. Pitch uses the MIDI scale from 0 through
127, including fractional pitches. Middle C is 60. Optional velocity lies in
[0, 1] and stays unspecified when omitted. Scalars have no implied units.

A low gate supplies `false`. A held zero supplies `0`. A rest contributes
nothing. A held pitch supplies no attack, and a trigger supplies no pitch.
An instrument decides how to realize those contributions together.

## Operators

Let Q stand for either S or T. Each operator applies the same time mapping
to both. A and B are arbitrary expressions. Sequences and layers take nonempty
arrays. A repeat count n is a positive integer. A rotation δ is a signed integer.

| Form | Extent | Q at t inside the parent |
| --- | --- | --- |
| `{"sequence": [A, B]}` | D(A) + D(B) | Q(A, t) before D(A), then Q(B, t − D(A)) |
| `{"layer": [A, B]}` | max(D(A), D(B)) | Tuple [Q(A, t), Q(B, t)] |
| `{"layer": {"x": A, "y": B}}` | max(D(A), D(B)) | Record with fields x = Q(A, t), y = Q(B, t) |
| `{"repeat": n, "of": A}` | n × D(A) | Q(A, t mod D(A)) on turn floor(t / D(A)) |
| `{"rotate": δ, "of": A}` | D(A) | Q(A, (t − δ) mod D(A)) |

For more children, sequence offsets each child by the sum of preceding
extents. Layer starts every child at zero. A shorter layer contributes nothing
after its end. Only repeat introduces another traversal. Its **period** includes rests.

Modulo returns a nonnegative remainder. Positive rotation moves material later.
A whole turn preserves the performance. Two turns of the same extent add modulo
that extent. Opposite turns restore both the values and the impulses.

## Names preserve relationships

A layer may be a nonempty array or a nonempty object with nonblank field names.
Each child can itself be either shape. Names address siblings. They have no
built-in musical meaning. For example, a clock called `strike` can drive one
pitch while a different clock drives another.

```json
{
  "layer": {
    "left": { "layer": {
      "pitch": { "extent": 960, "value": { "note": 50 } },
      "strike": { "extent": 960, "trigger": true }
    }},
    "right": { "layer": {
      "pitch": { "extent": 960, "value": { "note": 69 } },
      "strike": { "sequence": [{ "rest": 480 }, { "extent": 480, "trigger": true }] }
    }}
  }
}
```

At tick zero both pitches are present. Only the left clock fires. At 480 the
right clock fires. Exchange the clocks and all the pitch states and aggregate
trigger times stay the same. Sampling within each hand gives a different duet.
Try the [two-bar version](../../examples/scores/duet.json), a [single phrase](../../examples/scores/phrase.json)
and [two clocks with a shared melody](../../examples/scores/clock.json).

A layer keeps a place for each child, even when a child rests or has ended.
A sequence presents only its current child's shape. Repeat and rotation preserve
the shape at the translated local tick. A record's meaning depends on field
names, independent of property order. The flat projection visits fields in
JavaScript object enumeration order. Use a tuple when order carries meaning.

## References to named material

A named layer field is both a use in its parent and a definition another expression
can borrow. Write an absolute, case-sensitive path from the root.

```json
{
  "sequence": [
    { "layer": { "call": { "extent": 480, "value": { "note": 62 } } } },
    { "ref": "call" }
  ]
}
```

The two D4s share one authored pitch. The reference plays the entire named
expression from its own local zero, at the time of the use. It inherits operations
inside the target. The target's enclosing offset, rotation and repetition stay
with the original use.

Only named fields contribute segments. For example, `whitewater.current.undercurrent`
can cross an anonymous sequence or a repeat without addressing a slot or turn.
Use `{"ref": ["whitewater", "current", "under.current"]}` for a field whose
literal name contains a dot. A shorthand segment cannot be empty. A reference
may point forward. Names introduced under an alias are not copied into a second
namespace.

Two anonymous sequence elements may each contain a field called `bass`. A
reference to that ambiguous path is an error. Name the enclosing passages to
distinguish them. Unknown targets and cycles are also errors. Names are part of
the address, so a rename must update uses. A reference changes neither the
target's structure nor the duration of any other use.

## Order and presence

| Expression | Extent | Meaning |
| --- | --- | --- |
| `{"ref": "call"}` | D(call) | Evaluate the named expression on this clock |
| `{"reverse": A}` | D(A) | Read the immediate children of a sequence in reverse order |
| `{"whenPresent": P, "take": A, "otherwise": B}` | max(D(P), D(A), D(B)) | Take A where P supplies state and B elsewhere |

Reverse accepts a sequence, including a reference to one. For children A, B and C
the result is the sequence C, B, A. Each keeps its duration and internal direction.
A trigger still lands at the beginning of its own slot. Reversing twice restores
the order.

For either state or triggers, the choice at tick t is Q(A, t) if S(P, t)
contains at least one value, and Q(B, t) otherwise. Omit `otherwise` for silence.
All inputs advance together. Switching into a held value midway through its span
does not replay an earlier trigger. Both zero and false count as present. An
impulse alone supplies no held state. The condition contributes no output itself.

### Crossings

In [Crossings](../../examples/scores/crossings.json), two sections each repeat
one bar twice. In each bar the `pulse` layer supplies a sixteenth-note clock,
velocity and gate duration for all the parts in `voices`. Each clock impulse
samples every available pitch. This is a [listening convention](../../tools/attacks.ts)
for this example. The algebra treats those names like any others.

- Glass names its first half `call`. Reverse plays that sequence backwards twice.
- Meet takes the bass only where Glass supplies pitch.
- Weave takes Strings where present, falling back to the opening's Reverse.
  The second section also borrows the opening's pulse.

Inspect the second sixteenth of the answer.

```sh
npm run scores -- --tick 7920 --trace examples/scores/crossings.json
```

Strings leaves space. Weave gets C5 through Reverse from the seventh step of
`opening.voices.glass.call`. Change that C5 to `{"rest": 240}`. The bass still
plays at tick 1440, but Meet loses its attack. The gap also travels backwards
through the reversed phrase into the answer. The length of the song stays fixed.

## Crossing the seam

In Across the seam, a 960-tick phrase turns by −240 ticks. Tick zero now reads
source tick 240. The source pitch C4 occupies [0, 360). Its image is the union
of [720, 960) and [0, 120). Its authored trigger at 0 moves to 720.

| Output ticks | Pitch | Gate | Triggers in that interval |
| --- | --- | --- | --- |
| [0, 120) | C4 | High | None |
| [120, 240) | G4 | High | 120 |
| [240, 720) | Absent | Low | None |
| [720, 960) | C4 | High | 720 |

The two C4 spans have the same source and turn. Cutting the display at tick
zero introduces no impulse. The total time occupied by C4 is still 360 ticks.
Every turn of a repeated phrase has the same initial state, including the first.

### Rising edges require context

For a single Boolean gate G defined throughout its extent, take the previous
value at entry to be b. A rising edge occurs when G(t) is high and the preceding
value is low. At zero use b, and elsewhere use G(t − 1).

With b = false the gate above rises at 0 and 720. With circular continuation
b = G(959) = true it rises only at 720. Neither answer gives the written triggers
at 120 and 720. An edge detector needs a boundary rule. The score reader
reports the authored state and impulses without choosing one for the instrument.

## Phase and placement

To place A of extent d in a lane of length P ≥ d, append P − d ticks of
silence, then rotate the lane. Omit zero-length rests.

```text
rotate(o, sequence(A, rest(P − d)))
    ≡ sequence(rest(o), A, rest(P − d − o))     when 0 ≤ o ≤ P − d
```

Here ≡ compares the extent and contributions at every tick within their
respective lanes, ignoring source addresses and empty padding. The bound keeps the entire placement inside the lane.
Beyond it, material can cross the seam. To change the phrase's internal phase
as well, rotate A *before* padding. A source tick t then lands at
`(o + ((t + δ) mod d)) mod P`.

In [Pickup](../../examples/scores/pickup.json), the verse lasts 3,840 ticks.
The chorus contains three 160-tick pitches and a 3,840-tick body. Append 3,360
ticks of silence to fill a 7,680-tick lane and turn that lane forward by 3,360.
The pickup begins at 3,360 and the chorus downbeat lands at 3,840.

[Legato](../../examples/scores/legato.json) places G4 on [12, 504) and A4 on
[468, 960). Two layers overlap for 36 ticks. In [Three against two](../../examples/scores/three-against-two.json),
three 40-tick pulses share a beat with two 240-tick holds of zero. All five
are held values. Even a very short pulse has duration.

## Typed reference model

[The parser](../../music/expression.ts) validates unknown JSON and preserves
the authored expression tree. [The evaluator](../../music/score.ts) prepares
local time mappings. The whole performance and a single-tick query use the
same traversal. Neither requires materializing a value for every tick.

- `readScore(text)` returns the typed `expression`, `extent`, held `spans` and
  instantaneous `triggers`. Spans sort by start and triggers by time. Ties keep
  written order.
- `score.at(t)` returns the current `state` and the `triggers` at that tick.
  A span boundary by itself never appears in the trigger list. The returned frame
  also has a `kind`. A `leaf` holds the local contribution or is empty. A `tuple`
  has `items` and a `record` has `fields`. Each child is another frame. Aggregate
  state and triggers are available at every level. Select a child by name or
  index before binding its contributions.
- `source` is the structural path to the authored atom. `via` lists the
  reference sites traversed from the use toward that atom. `turns` lists zero-based
  repeat indices from outermost to innermost. Together they identify a single
  occurrence. Adjacent pieces rejoin only within that occurrence. Paths describe
  this tree and can change after a structural edit.

The reader checks safe integer ticks and counts. It permits 64 levels below the
root and 16,384 expressions counting repeated children and reference expansions.
Each projection is limited to 16,384 spans and triggers in total. See the
[time laws](../../test/music.test.ts) and [reference examples](../../test/references.test.ts).
