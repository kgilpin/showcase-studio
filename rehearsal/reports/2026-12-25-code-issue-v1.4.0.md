# Rehearsal "v1.4.0": code-issue on the release build

Run on 2026-12-25 through the plugin against the packaged app, signed and
notarized, built from `39da59d` (Version 1.4.0; plugin 0.8.0).

| Turns | Wall time  | Cost  | Exports        | Result                                  |
| ----- | ---------- | ----- | -------------- | --------------------------------------- |
| 63    | 8 min 52 s | $5.07 | 1 (`video-43`) | 7 scenes, 60 s, 7 graphics, no warnings |

Every row grade.py checks is yes.

Looked at by hand, in 12 frames of the exported video, one every 5 s:
every drawing is there, timed parts appear with their captions, nothing
is under a caption, titles are short, and no source code is shown. The
session used `Device`, `Steps`, `Mark` and `Pointer`.

## Data sharing

This computer has a subscription, so the run itself shared no prompts.
The new hooks were checked apart from it, with the same app on an empty
free-plan profile and the dev service: a prompt was held until a studio
tool call, then both went to the outbox, were sent when the app started,
and were confirmed by the service.

## Findings

- In the side-by-side scenes, the import command runs right up to the
  terminal's edge. Nothing is cut off.

Not checked: `verify.sh` was not run, and no TikTok frames were looked at
from outside the session. Voices were not part of this scenario.
