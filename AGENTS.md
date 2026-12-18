# Working on Orrery

Read [CONTRIBUTING.md](CONTRIBUTING.md) and the relevant guide before changing behavior.
Check the owning issue and related follow-ups. Work from one musical task and trace it from
the gesture to the owner of the state or calculation.

- Keep editor navigation, score edits and transport commands distinct. Check what happens
  when a gesture is cancelled, undone or repeated while the transport runs.
- Prefer a single owner and a narrow interface. Choose a plausible next caller and show
  which behavior test catches a mistaken use. Test public behavior with synthetic scores
  or the examples in this repository.
- Keep the deployable site in `web/`. Keep development dependencies, test recordings,
  local sketches, credentials and generated reports out of that directory.
- Run `npm run check` before handoff. For a visible or audible change, also try the musical
  task while playing. Report what was exercised, which results were deterministic, and
  what still needs listening or interaction review.
- Use the [follow-up workflow](CONTRIBUTING.md#tracking-work) for actionable deferrals.
  Link the issue in the handoff. If access is unavailable, report the evidence and the
  proposed issue text so the finding can be recovered.
