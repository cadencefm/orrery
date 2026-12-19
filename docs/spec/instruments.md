# Instrument bindings

A pitched part may carry an `instrument` expression alongside its [phrase](phrases.md).
The instrument reads the resolved pitches of this part through the local name
`phrase`. The project stores the expression. Wavetables, attack times and gesture
positions are computed from it. A new slice takes a copy of its parent's
instrument when it borrows the parent's sound. Its contour reads the slice.

## Lumen

```
shape = phrase | contour
light = shape | rotate 0
beat = [x .]

prism(pitch, strike) = {
  pure = pitch | sine
  reed = pitch | wave shape
  tone = blend(pure, reed, light)
  tone | gain (strike | envelope 7ms 920ms)
}

phrase | stretch 2 | prism beat
  | delay 0.32 | reverb 0.18
```

A program has bindings, one two-input instrument definition and an output.
Declare a name before using it. The definition can see the enclosing bindings.
Its parameters and local names are private. Names in scope must be distinct.
A pipe feeds its left operand to the first argument. Calls also work, as in
`envelope(strike, 7ms, 920ms)`. The parser accepts line comments beginning with
`//`. The program is limited to 4096 UTF-16 code units.

## Clocks and pitch

A clock has 1–128 sixteenths. An `x` strikes and a dot skips. The clock wraps
independently of the pitches. The default pitch duration is one sixteenth.
`stretch` holds each pitch for a whole number of sixteenths, up to 16.
For elapsed sixteenth t including the visit's entry offset, the two addresses are

```
pitch index  = floor(t / stretch) mod phrase length
strike index = t mod clock length
```

Each strike samples the pitch, velocity and blend at the pitch index.
A rest supplies no attack. A chord starts one voice per pitch. A voice keeps
its oscillator and envelope for the note's lifetime, even across source edits.
The instrument's attack and decay set articulation independently of phrase gates.

## Signal operations

- `contour` scales the first pitch of each chord between the lowest and
  highest occupied pitches, using semitone distances. Rests give zero.
  A constant pitch gives one half.
- `rotate` moves the control by an integer number of pitch positions.
  Positive amounts move right. The oscillator ring edits this amount.
- `sine` and `triangle` take a pitch. `transpose` moves it by semitones.
- `wave` takes pitch and contour. The contour supplies one repeated period.
  The table omits DC, includes up to 24 harmonics, and is normalized to the
  RMS of a sine. A flat table falls back to a sine. At each strike the player
  selects a table whose harmonics stay below 48% of the sample rate.
- `blend` mixes a sine and a table at the same pitch. A scalar or contour
  chooses the mix from zero (sine) to one (table). The gains compensate for
  correlation between the waves, with bounded compensation near cancellation.
- `envelope` takes a strike, an attack and a decay. Each time must be from
  1 ms to 2 s, written with `ms` or `s`. Apply the result with `gain`.

## Returns

`delay` and `reverb` are independent sends from the instrument output.
Amounts range from zero to one. Omitting a send gives zero. Delay feeds a
stereo echo at three sixteenths with 44% feedback. Reverb feeds four damped
comb filters with a nominal 1.6 s decay. Both returns are shared across parts.
The diagrams show the settings and scheduled strikes of the focused part.
The worklet and WAV worker render the same compiled signals.
