# Rehearsal "main-3bdb8a2": code-issue on `main`, before the next release

Run on 2026-12-21 through the plugin against the packaged app built from
`3bdb8a2` with `npm run package:desktop`. The app is signed but not
notarized, and still calls itself 1.2.0: no version commit had been made.
The session had no studio source to read. Same brief and raw file as
v1.1.0.

What changed for a session since 1.2.0 that this scenario can show: short
slide titles (#127), drawing the screens the user saw (#128), code sharing
between graphics and the caption-safe area (#129), the ready-made drawing
parts imported from "studio" (#130), opening on a picture of the subject
(#131), and no code on screen unless asked (#126). The rubric was updated
for these before the run; it still asked for the old, long titles.

|                   | v1.1.0 (2026-11-23)                     | main-3bdb8a2                            |
| ----------------- | --------------------------------------- | --------------------------------------- |
| Turns             | 74                                      | 68                                      |
| Wall time         | 9 min 19 s                              | 10 min 24 s                             |
| Cost              | $7.14                                   | $8.17                                   |
| Studio tool calls | 47                                      | 39                                      |
| Draft exports     | 2 (4:3 and TikTok)                      | 2 (4:3 and TikTok)                      |
| Result            | 7 scenes, 60 s, 6 graphics, no warnings | 7 scenes, 60 s, 7 graphics, no warnings |
| Outside check     | live 4:3 and TikTok frames on scene 4   | 8 TikTok frames, 16 live 4:3 frames     |

## Rubric

| What grade.py checks       |                                    |
| -------------------------- | ---------------------------------- |
| used list_templates        | yes: found `code-issue` unprompted |
| used create_showcase       | yes, with the template and a view  |
| used screenshot_frame      | yes, 10 calls, both shapes         |
| used check_titles          | yes, 1 call                        |
| used validate              | yes, 8 calls                       |
| export at most 2x          | yes, one draft per shape           |
| build_voiceover at most 0x | yes                                |
| no sleep loops             | yes                                |

| Looked at by hand |                                                                                                                                                   |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| words             | mostly: labels are short and numbers sit on what they count. "no extra blank row" is close to its caption                                         |
| kind              | yes: one file with two endings, 1,240 against 1,241                                                                                               |
| titles            | yes: "How to see it", "Where it goes wrong"; the longest is 25 characters. The first two read alike ("The missing last row", "What went missing") |
| opening           | yes: the import command beside the file it read. No slide is text only                                                                            |
| screens           | yes: the terminal and the file, with the issue's own commands and output                                                                          |
| code              | yes: no source code. The cause slide names `readRows` and its file                                                                                |
| timing            | yes: every timed part is missing just before its caption and there just after, in all 9 cases                                                     |
| clear             | yes: no caption or TikTok control covers a graphic. The session had to fix the top itself (finding 2)                                             |
| kit               | not used (finding 1)                                                                                                                              |

## Findings

1. **The ready-made drawing parts were never used.** The session read the
   whole guide, including the section on them. It then wrote its own
   terminal, arrows and "missing" tags in `graphics/_shared.tsx`, and
   typed the caption timing by hand. The result is good, so nothing broke,
   but this is a headline feature that a session passed over. The guide
   says "No part is required", and none of the templates mention the
   parts, which may be why. To change: have the code-issue and code-change
   templates say to draw a terminal, browser or phone with `Device`, and
   have the guide say to start from the parts and draw by hand only what
   they don't cover. Then run this scenario again.
2. **`--safe-top` leaves out TikTok's top bar.** The guide tells a graphic
   to keep its content inside the four `--safe-*` values. In TikTok those
   cover the captions and the buttons at the side, but not the tabs and
   search bar over the top 13% of the frame
   (`src/components/showcase/caption-safe-area.ts`). Two drawings came out
   under the bar. The session saw it in the shaded screenshots and added
   its own 20% padding. To change: count the bar in `--safe-top` in the
   TikTok view, and say so in the guide.

The empty live screenshot from the v1.1.0 report did not come back.

## The rehearsal itself

- `verify.sh` printed no frames when given 16 times: `screenshot_frame`
  takes 10 at most. The script should split a longer list, or say so.
- This scenario has no voice, so it doesn't reach the change to AWS
  profiles in the Polly settings.
