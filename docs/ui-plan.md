# The studio's UI, phase by phase

The Video screen used to show about twenty controls at once, and the
studio didn't say what was done or what to do next. This plan fixes
that in five phases. Each phase ships on its own and leaves the studio
better than before. The order follows what each phase needs.

```
Phase I      Phase II        Phase III       Phase IV              Phase V
Declutter →  Show status  →  Three places →  Agent at the center → One-prompt start
(UI only)    (needs a new    (moves pages)   (needs Phase II's     (needs all
             server summary)                  status)               of the above)
```

## Two ways Claude runs

Every idea has to work in both:

- **Inside the studio**: the studio's own agent.
- **Beside it**: Claude Code drives the studio through the plugin's MCP
  tools, and the studio is a browser window or Claude Code's preview.

The page can't send a message into Claude Code. So anything that talks
to the agent either goes through a file or an MCP tool both kinds of
agent can read, or shows the sentence to type.

| Idea                                          | Inside the studio | Beside it, in Claude Code                                                  |
| --------------------------------------------- | ----------------- | -------------------------------------------------------------------------- |
| Readiness line, scene status, checks (II)     | ✓                 | ✓ the page shows it; Claude reads the same status through an MCP tool      |
| Three places, Cover in Publish (III)          | ✓                 | ✓                                                                          |
| Review notes (IV)                             | ✓                 | ✓ notes are saved in the showcase folder; Claude reads them when asked     |
| Agent docked beside the video (IV)            | ✓                 | ✗ Claude Code is the agent column                                          |
| Next-step buttons that message the agent (IV) | ✓                 | Partly: the page shows the sentence to type, with a copy button            |
| Start screen with "Make it" (V)               | ✓                 | ✗ the prompt is typed in Claude Code; the page shows template and progress |

## Phase I: Declutter

UI only. No new data, no new routes, nothing on the server changes
except where a setting is saved. PR #97.

What shipped:

```
Top bar  title                      [TikTok ▾] [Export ▾]  ⟲  ⚙
Stage    the slide                               [⌗] safe area (TikTok view)
Row      ⏮ ▶ ⏭  0:00.0 ━━●━━━━━━ 0:03.5  ♪  [✎ ▾]
Rail     3.5s 3.5s 4.5s …
```

- **Video.** No bar of buttons at the bottom; the stage gets the room.
  - The format menu (TikTok, App Screens, 4:3) and Export are in the
    top bar. The format picked is saved as `meta.view`.
  - Previous, play and next sit beside the scrubber.
  - The ✎ menu holds Change picture…, Picture fit and Style. Picture
    fit and Style open over the stage.
  - The panel beside the video says "Scene 5 of 12" and shows the
    title when it differs from the caption.
- **Script.** "Slide N" only: no theme names, scene ids, effect
  settings or YAML path. Notes show on slides with no captions yet.
- **Share.** Step 1 is the export control. The video's state is one
  sentence.
- CLAUDE.md has a table of where each kind of control goes.

Left over: Script thumbnails still show the file name. In a narrow
pane in 4:3 view, the stage may cut off the scene label.

## Phase II: Show what's done

This phase builds the status that Phases IV and V read.

- **One status summary on the server.** For each showcase it combines
  the build status, export records, `validate`, and the framing and
  title checks: the overall steps, plus each scene's checks. The page
  shows it, and an MCP tool returns the same thing, so Claude sees
  exactly what the user sees.
- **A readiness line**: Script, Media, Built, Reviewed, Posted. The
  video's total length against the template's target goes in it too.
  The top bar now holds the format and Export menus, so the line fits
  beside them or gets a thin strip of its own under the bar.
- **Status dots on the scene rail**, and a Checks card beside the
  video with a button to fix each problem.
- **Problems shown on the Script page**, on the slide they belong to.

## Phase III: Three places

- The places rail becomes **Script → Video → Publish** (the `PLACES`
  list in `ShowcaseFrame.tsx`).
- Cover becomes a step in Publish: a preview, a few layouts, and the
  full editor behind "More cover settings…". The `/cover` route stays,
  for the full editor and the still capture.
- Assets becomes a drawer, opened from Script and from the picture
  picker.
- A template label beside the title opens that template's guidance.
- "Share prompter" and "Play script" move into one "Record narration"
  button.

## Phase IV: The agent at the center

- **A next-step card**: one suggestion, worked out from Phase II's
  status, with buttons that send the answer to the agent. Beside
  Claude Code, the card shows the sentence to type instead.
- **Review mode**: Good or Note on each scene. Notes are saved in the
  showcase folder and read through a new MCP tool, so either kind of
  agent can act on them. The Reviewed step counts them.
- Inside the studio only: the agent opens docked beside the video.

This is the first phase with new plumbing between the page and the
agent, which is why it comes after the status work.

## Phase V: One-prompt start

- A Start screen: a prompt, attached files, and the suggested template.
- "Make it" runs the template from start to finish: script, pictures,
  build, checks, draft export. Progress shows in the readiness line.
- Three proposed covers to pick from in Publish.
- A rehearsal (the `rehearsal` skill) to measure how often one prompt
  gives a usable first cut.

## Why this order

- I and III only move or hide things, so they're quick to build and
  review.
- II comes before IV and V because the next-step card, the review
  count and the one-prompt run all read the same status. Building it
  once means the page and the agent can't disagree.
- V is last because it's only as good as the checks and the review
  behind it.
