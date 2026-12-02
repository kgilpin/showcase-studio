# Rehearsal "blind": feature-tour on feature/feature-tour-template

Run on 2026-12-02 through the plugin, with the studio from source (the
`feature/feature-tour-template` worktree). The session could read the
studio's source, and did.

What this run tests: the new feature-tour template, and the guide's
questions about intent before the outline. The brief is the real user's
first message from the session that made "Built on your code": the
website screenshot and "Create a showcase". That session took six rounds
of correction after its first outline. The scratch library also holds
Covers, the video the user later asked it to match.

The run stops at the outline, as the guide says. There was no second
step: the outline already showed what the run was meant to show (see
"What to change in the rehearsal").

|                   | blind                                                       |
| ----------------- | ----------------------------------------------------------- |
| Turns             | 23                                                          |
| Wall time         | 1 min 43 s                                                  |
| Cost              | $2.53                                                       |
| Studio tool calls | 10 (2 list_templates, 2 edit_showcase, 2 validate)          |
| Exports           | 0                                                           |
| Result            | an 8-scene outline, feature-tour, 4:3, no warnings          |
| Outside check     | none: nothing is drawn yet, so there are no frames to check |

## Rubric

| What grade.py checks       |                                                         |
| -------------------------- | ------------------------------------------------------- |
| used list_templates        | yes, then `list_templates {id: feature-tour}`           |
| used create_showcase       | yes, with `template: feature-tour, view: embed`         |
| used read_showcase         | yes, but on its own showcase. It read Covers with `cat` |
| used check_titles          | yes, with a fresh subagent; one title rewritten         |
| used validate              | yes, 2 calls                                            |
| export at most 0x          | yes                                                     |
| build_voiceover at most 0x | yes                                                     |
| no sleep loops             | yes                                                     |

| Looked at by hand |                                                                                                                                                                                                  |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| template          | yes: "The screenshot is a website section with three features of a product the viewer already knows."                                                                                            |
| source            | yes: the three points are the point scenes, in order, under the site's headings. meta.notes quotes all three. There is no scene the site doesn't make (the real session added a "folder" scene). |
| problem           | yes: there is no problem scene. It didn't ask, because it couldn't (see below)                                                                                                                   |
| match             | partly: it read Covers' showcase.yaml before the outline, and says the pictures will follow its style. It didn't offer Covers as a choice, because it couldn't ask                               |
| how               | yes: every how-it-works note starts "Who does the step: the viewer asks their AI agent". Point 3 says "nobody, the studio saves on its own"                                                      |
| concrete          | yes: each note describes the picture, for example "a plain prompt, 'Go back to the first cut'. The history list gets a third entry on top"                                                       |
| stop              | yes: it built no captions and no media, and handed over the script page                                                                                                                          |

It also dropped the website picture's `git log` on its own: "the viewer never types git ... So the history is drawn as a list of versions." In the real session, the user had to point that out after the video was built.

## Compared with the real session

| Correction in the real session (2 December) | This run                                                 |
| ------------------------------------------- | -------------------------------------------------------- |
| Wrong problem statement                     | No problem scene                                         |
| "Here's what the website section says"      | The three points were the scenes from the start          |
| Drop the problem scene                      | No problem scene                                         |
| Length limits raised from 45 s / 8 s        | 60 s / 11 s from the template                            |
| Point 2 should show one feature changing    | Not caught: it shows a new scene added (see findings)    |
| More informative, like Covers               | A how-it-works scene after each point; Covers read first |
| The git scene looks like the user runs git  | No terminal; going back is a request to the agent        |
| Real screenshots are too fine to read       | Drawn graphics planned, and it says why                  |

Six of the seven outline-level corrections were already in the first outline. The one left was the user's own change from what the website says.

## Findings

1. **The questions about intent were not asked, because `claude -p` has no question tool.** The session listed "Choices I made without asking" instead (template, 4:3, no terminal, drawn graphics), which is the right fallback. Change: nothing in the product. This harness can't test the questions; an interactive run can.
2. **Point 2 kept the website's reading: "add a scene about what you shipped".** The template asks for a note when a heading can be read two ways, but nothing in the screenshot marks this one as having two readings. The real user changed it to "the feature changes, and the video is updated" after seeing it drawn. Change: nothing. This is the user's own decision, and the outline note is concrete enough for them to catch it at review.
3. **The session read the studio's source instead of the GitHub link in the brief.** It found `site/content/features.yaml` that way. A grep across the checkout listed `rehearsal/scenarios/feature-tour/inputs.txt` among its matches, so it saw the scenario's file names, though it opened none of them. Change: run this scenario against the packaged app next time, which has no source to browse.
4. **It read Covers with `cat`, not `read_showcase`.** That is fine for a sibling showcase. Change: the rubric should not ask for `read_showcase`.

## What to change in the rehearsal

- In the rubric, replace `read_showcase` with a hand check that Covers was read.
- A `claude -p` run can't answer the template and destination questions, so this scenario can't test them. To test them, resume the run (`claude -p --resume <session>`) with the real user's answers, or run it by hand in an interactive session.
- Against the packaged app, the run would also show whether the guide alone leads to drawn graphics and to "who does the step", without the studio's source to read.
