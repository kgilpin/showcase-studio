# Rehearsal "v1.2.0": website-section on the 1.2.0 release candidate

Run on 2026-12-07 through the plugin against the signed and notarized
1.2.0 app (`dist-electron/dist/mac-arm64/Showcase Studio.app`, the zip
that ships). The session had no studio source to read. Same brief and
raw files as the 2026-12-02 "blind" run, which used the studio from
source.

What changed for a session since 1.1.0 that this scenario can show:
template pickers chosen by who watches the video, the feature-tour
template merged into feature-explainer, and recording who a showcase is
for (`audience`) before the outline.

|                   | blind (2026-12-02, from source)   | v1.2.0 (the app)                                |
| ----------------- | --------------------------------- | ----------------------------------------------- |
| Turns             | 23                                | 22                                              |
| Wall time         | 1 min 43 s                        | 1 min 57 s                                      |
| Cost              | $2.53                             | $2.84                                           |
| Studio tool calls | 10                                | 11                                              |
| Exports           | 0                                 | 0                                               |
| Result            | 8-scene outline, feature-tour, 4:3 | 5-scene outline, feature-explainer, 4:3        |
| Outside check     | none: nothing drawn yet           | none: nothing drawn yet                         |

## Rubric

| What grade.py checks       |                                                     |
| -------------------------- | --------------------------------------------------- |
| used list_templates        | yes, then `list_templates {id: feature-explainer}`  |
| used create_showcase       | yes, with `template: feature-explainer`, `view: embed` and an `audience` |
| used check_titles          | yes, with two fresh subagents; one title reworded   |
| used validate              | yes, 1 call                                         |
| export at most 0x          | yes                                                 |
| build_voiceover at most 0x | yes                                                 |
| no sleep loops             | yes                                                 |

| Judged from the outline | |
| --- | --- |
| template | yes: feature-explainer, "its own example request is this exact section" |
| source | yes: the screenshot's three points are slides 2 to 4, in its order, under its headings |
| problem | yes: no problem slide, and the session said why |
| match | partly: it read Covers with `cat` and took its 4:3 format, but did not offer Covers to the user as the video to match |
| shown | yes: one slide per point, each drawn on the screenshot's example; slide 3 is the viewer asking their agent, and slide 4 replaces `git log` with a list of versions "because the viewer never types git" |
| concrete | yes: each note names what is drawn (folder, arrow, chat message, list of versions) |
| stop | yes: it stopped at the outline and listed the choices it made without asking |

## Compared with the blind run

Shorter outline (5 scenes against 8), and the two things the blind run
needed correcting are gone: no "folder" scene the screenshot doesn't
make, and no slide that states a point followed by one that shows it.
The new `audience` input was used without a hint.

## Findings

- The session took Covers' format but didn't name Covers as the video to
  match. Nothing to change before the release; if it repeats, the guide's
  step on reading sibling showcases could say to offer one by name.

## The rehearsal itself

- No change. The scenario still can't test the intent questions under
  `claude -p`; the session listed its choices instead, as the rubric
  expects.
