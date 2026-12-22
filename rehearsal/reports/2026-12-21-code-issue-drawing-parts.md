# Rehearsal "drawing-parts": code-issue after two fixes

Run on 2026-12-21 through the plugin against the packaged app, signed but
not notarized, built from `3bdb8a2` plus uncommitted fixes for the two
findings in `2026-12-21-code-issue-main-3bdb8a2.md`:

1. The guide says to start every drawn screen from the ready-made parts
   (`Device`, `Steps`, `Mark`, imported from "studio") and explains them
   before shared files. The code-issue and code-change templates name them.
2. In the TikTok view, the `--safe-*` values also leave out TikTok's tabs
   at the top and its description at the bottom.

Same brief and raw file.

|                   | main-3bdb8a2                            | drawing-parts                           |
| ----------------- | --------------------------------------- | --------------------------------------- |
| Turns             | 68                                      | 53                                      |
| Wall time         | 10 min 24 s                             | 5 min 26 s                              |
| Cost              | $8.17                                   | $5.27                                   |
| Studio tool calls | 39                                      | 31                                      |
| Draft exports     | 2                                       | 0                                       |
| Result            | 7 scenes, 60 s, 7 graphics, no warnings | 5 scenes, 60 s, 5 graphics, no warnings |
| Outside check     | 8 TikTok and 16 live 4:3 frames         | 5 TikTok and 10 live 4:3 frames         |

One run each, and this one made fewer scenes and no exports, so the lower
time and cost can't be put down to the fixes.

## Rubric

Every row grade.py checks is yes.

| Looked at by hand |                                                                                                                 |
| ----------------- | --------------------------------------------------------------------------------------------------------------- |
| words             | yes: labels are short, and numbers sit on what they count                                                       |
| kind              | yes: the file, with "what happens" and "what should happen" marked beside it                                    |
| titles            | yes: the longest is 20 characters                                                                               |
| opening           | yes: the terminal running the import                                                                            |
| screens           | yes: a terminal and the file's last lines                                                                       |
| code              | yes: no source code. The cause slide names `readRows` and its file                                              |
| timing            | yes: every timed part is missing just before its caption and there just after, in all 5 cases                   |
| clear             | yes: nothing is under a caption or TikTok's controls, and the session added no space of its own for the top bar |
| kit               | yes: `Device` for the terminals, `Steps` for the cause, `Mark` for the tags                                     |

## Findings

1. **A step's arrow pointed sideways in a column.** When a `Step` in a
   column has `appearAt`, the fade-in ended on `transform: none` and undid
   the arrow's turn. The session noticed, dropped `appearAt` and timed the
   step by hand. Fixed after this run in `graphics-kit.css`, and checked on
   a scratch slide before and after. The fix is not in the app this run used.
2. **Live screenshots came back empty after a caption edit.** In one
   `screenshot_frame` call with `animations: live`, right after two caption
   edits, 7 of 10 frames had no drawing in the panel. The same call was
   right the second time. A drawing is fetched and compiled when its slide
   first comes up, and the capture didn't wait for it. It happens
   without an edit too. Video exports use the same code: with each
   drawing slowed by 200 ms, 7 of the 24 frames checked after three cuts
   were empty. The first run's 4:3 draft has no such frames. Fixed after
   this run in `server/exporter.mjs` and `graphics-runtime.tsx`: the
   capture waits for the drawing, and the same 24 frames are all right.
   Checked from source, not in the packaged app. The v1.1.0 report's one
   empty frame looks like the same thing.
3. **`Steps` can't change direction with the shape of its box.** To get a
   row in 4:3 and a column in TikTok, the session drew the same steps twice
   and hid one. A direction that follows the box would avoid that.
