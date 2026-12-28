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
  - Back, play and Forward sit beside the scrubber. Back and Forward
    move one caption at a time, and so do the left and right arrow keys.
    While paused, the picture shows everything that appears with the
    caption, and play starts from the caption's start.
  - The ✎ menu holds Change picture…, Picture fit and Style. Picture
    fit and Style open over the stage.
  - The panel beside the video says "Scene 5 of 12" and shows the
    title when it differs from the caption.
- **Script.** "Slide N" only: no theme names, scene ids, effect
  settings or YAML path. Notes show on slides with no captions yet.
- **Share.** Step 1 is the export control. The video's state is one
  sentence.
- CLAUDE.md has a table of where each kind of control goes.

Left over: in a narrow pane in 4:3 view, the stage may cut off the
scene label. (Script thumbnails no longer show the file name: it's on
hover. Fixed in Phase II.)

## Phase II: Show what's done

This phase builds the status that Phases IV and V read. Branch
`feature/ui-phase-2`, on top of Phase I.

```
the loaded showcase ── contentFacts ─┐
  (page, or the renderer for MCP)    ├─ showcaseStatus ─→ rail marks, dots,
the studio's files ── server facts ──┘   (status-rules.mjs)  Checks card, Script page,
  (server/showcase-status.mjs)                                 showcase_status tool
```

- **One status summary.** The rules are one shared file,
  `src/content/status-rules.mjs`, because half the facts (captions,
  warnings, length) are worked out by the page's loader and half (the
  build, export records, post links, the last framing check) by the
  studio server. The page and the `showcase_status` MCP tool both feed
  it, so Claude sees exactly what the user sees.
- **The status is on the places rail.** A first version had a
  readiness line under the top bar that listed the steps again. Now the
  rail itself is the steps, in order, each with a mark:

  ```
  Script     2      slides with no captions yet (a title card needs none)
  Video      1      problems to fix (a voice build that's out of date counts here)
  Cover      ✓      the cover for the format's destination
  ─────
  Share      ○      exported and posted
  ```

  Clicking Script or Video while something is left opens the first
  slide to write or scene to fix. Assets moved to a button in the top
  bar: it's where pictures are kept, not a step. The length moved to
  the end of the Video page's scene rail; its hover names the template
  the target came from. The library opens a showcase on the page it
  was last on, or on Script while slides are left to write. Reviewed
  joins the rail in Phase IV, with the review notes it counts.

- **The same top bar on every page.** The format menu and Export no
  longer disappear off the Video page. A format picked on Cover or
  Share moves that page to the format's destination. Off the Video
  page, Export's "This frame as PNG" is greyed out.
- **Share's step 1 is two cards again**, Full quality and Draft, each
  with its own state and button. Full is picked unless you pick the
  draft; the page never switches on its own.

- **Status dots on the scene rail**, only on a scene with something left, and a Checks card beside the
  video. A missing picture's check opens the picture picker; a scene
  with no captions opens the Script page at that slide.
- **The Script page** lists what's left at the top, and shows each
  problem on its slide.

Not done yet:

- The title check (`check_titles`) isn't in the summary: Claude runs it
  and nothing saves its result.
- The 4:3 view has no side column, so no Checks card; its strip still
  lists the scene's warnings.
- No voiceover on the rail. A Voiceover item was tried and taken out:
  the studio has no way yet to add a voice, or to keep a voice
  recorded by hand in step with the captions. For now you ask Claude.
  Both need the studio to know which captions a voice was made from;
  that's where a later Voiceover page would start.
- Cover's mark only says whether the format's cover is made; nothing checks how it looks.

## Phase III: Three places

- Phase II already reordered the rail (Script, Video, Cover, Share) and moved Assets to the top bar. What's left: Cover and Share
  become one **Publish** place (the `PLACES` list in
  `ShowcaseFrame.tsx`).
- Cover becomes a step in Publish: a preview, a few layouts, and the
  full editor behind "More cover settings…". The `/cover` route stays,
  for the full editor and the still capture.
- Assets, now a top-bar button, may become a drawer, opened from Script and from the picture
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
  build, checks, draft export. Progress shows in the rail's marks.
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
