## The data model
Each showcase is a folder: <id>/showcase.yaml (the script), optional theme.yaml (styling), assets/ (screenshots and recordings; an asset key is the file name without extension, and the full file name also works — use it when two files share a bare name), and optional graphics/ (TSX diagrams).

showcase.yaml (the fields, their types and where each goes are in .studio/showcase.schema.json, a JSON Schema the studio writes beside this guide; a field that isn't in it, or sits in the wrong place, is a validate warning naming where it belongs):
- meta: title, description, loop, optional audience and goal (who the video is for and what it is meant to do — see below), optional soundtrack {src, volume, sync?}, optional voiceover {polly {…} or elevenlabs {…}, track, say, scenes} (a synthesized voice reads the captions — see "Synthesized voiceovers"; a scene or a caption can name its own voice — see "More than one voice"), optional notes (showcase-level authoring notes — shown on the script page, never rendered in the player or exports), optional pace (narration reading speed in words/second, default 2.5), optional sceneMaxMs and targetMs (the longest any scene should run, and what the whole video should add up to, in ms — see "Length" below), optional tiktok {fit, focus, bands} (how every scene's picture goes into the 9:16 TikTok frame — see "TikTok fit"). soundtrack.src may be an asset key, a root-relative path, or a URL; sync: true marks it a voiceover locked to the scene timeline (skips/loops/unmutes stay in sync) — leave unset for free-running music beds. Optional embedCaptions (true | false) decides whether the 4:3 embed lays captions over the media on console slides; leave it unset to follow the voiceover: hidden when a synced soundtrack is set (the voice already carries the narration), shown otherwise. The player's Style panel writes it (✎ menu → Style → In the 4:3 video); its reset removes it. Optional view (tiktok | screens | embed) is the player view the showcase opens in, and the player keeps it up to date: the format menu (in the top bar of every page) saves the format the user last picked, so a showcase reopens the way it was left (an explainer for YouTube and desktop embeds is worked on in the 4:3 view, and reopens in it). Unset opens in TikTok view. The Share page opens on the matching destination too (embed → YouTube, tiktok → TikTok), and the Cover page on the matching cover, and both switch when the format changes (embed → the YouTube video's 16:9 cover; otherwise "All", the 9:16 default). Set it yourself for a new showcase made for one destination: edit_showcase sets it with {field: "meta.set", name: "view", value: "embed"} (null removes it). Optional watermark — the persistent brand mark, see "Brand mark" below.
- meta.audience and meta.goal record who the video is for and what it is meant to do, so a later session writes for the same people. audience is plain text: who watches the video and what they already know ("developers who already use the product", "people who have never heard of it"). goal is one of four:

      persuade   make the viewer want something they don't have yet
      explain    say what features of a known product do
      teach      walk the viewer through doing a task
      report     tell the people who work on the product about a problem or a change in the code

  create_showcase writes both from the user's answers (see "Video templates"). Change them with edit_showcase {field: "meta.set", name: "audience", value: "…"} or name: "goal"; null removes one. A goal that isn't one of the four is a validate warning. An older showcase may have neither: when the user tells you who it is for, set them.
- scenes: a list of slides with fields: id; theme; optional title (on-screen display text ONLY — never spoken, never timed; a few words on one line, see "Titles"; omit it on scenes that don't display one); optional eyebrow (a label shown only on the teleprompter and script pages — never on slides); optional note (an outline note: what the scene is for, written while planning and removed once the scene has captions — see "Scene notes"; script page only, never rendered); captions (the narration: list of {text, id?, durationMs?, position?, voiceover? — voiceover gives the line its own synthesized voice, see "More than one voice"; id names a line so a graphic can start with it, see "Drawing a graphic"; position: see "Caption position" below}); optional captionStyle (chip | karaoke | reveal — worded styles paint overlay captions word by word, paced by the reading model, or exactly synced when assets/<soundtrack-src>.words.json holds the transcribe tool's word timestamps; meta.captionStyle sets it showcase-wide). Caption colors are themeable in theme.yaml: colors.caption-chip / caption-text / caption-word, and atmosphere.gradient-stage is the slide background; media; optional support (small supporting line, statement slides); optional cta {label, url, kind?} plus ctaNote (a small note line under the button) — kind defaults to app-store, which draws the App Store badge; kind: github draws a "View on GitHub" badge with GitHub's mark; kind: link draws a labeled pill button for any other destination — every theme renders them: statement centers them under the text, the stacked layouts pin them below the media; export: false leaves the scene out of the App Store screenshot set (the video always includes every scene; footage scenes default out — export: true opts one back in); optional watermark (false | true | a map) overrides the showcase's brand mark for this slide; durationMs pins a slide's timing explicitly (on a showcase cut from a recording or voiced by meta.voiceover, the build writes it — see "Recorded pitches" and "Synthesized voiceovers" — so don't set it by hand there); maxMs is the longest this one slide should run, overriding meta.sceneMaxMs (see "Length"); take names the span of the master recording the scene owns, on those showcases only; transition: rise opts a slide into the rise/drift-in entrance animation (off by default so scenes cut cleanly).
- Themes are layouts, nothing more: "statement" — centered display text (claims, intros, outros; optional app-mark media above the title, full-bleed media becomes a dimmed backdrop; optional CTA); "feature" — title header over a phone-framed screenshot; "console" — title above a wide landscape media panel (desktop screenshots, TSX diagrams); "footage" — the media IS the slide, edge-to-edge with no title (on-camera segments; captions act as subtitles in the video presentation). "title" is a legacy alias for statement. A theme linter warns (diagnostics tray at the bottom of the app, and per-scene in the player and validate tool) on legacy or incoherent themes but always renders — never leave warnings unresolved.
- media: {kind: none} or {kind: image|video, asset: <key>, alt, motion? zoom-in|zoom-out|pan-up|pan-left|still, frame? phone|full|mark, fit? cover|contain, align? top|center|bottom, tiktok? {fit, focus, bands} — see "TikTok fit" below, overlay? <graphic key> — a TSX graphic drawn over the picture, see "Pointing at things in a recording", fadeTo? {asset, alt, align?}, speed? (video only: the clip's playing rate, 0.25–4 — see "Length")}. motion defaults to zoom-in for images and still for video. fadeTo works on image media only — a video never fades to a still.
- TikTok fit: the TikTok view and the TikTok video are 1080x1920 (9:16), TikTok's own shape; App Screens stays 1320x2868, the App Store size. A picture that isn't 9:16 — an iPhone screen recording or App Store screenshot is 1320x2868, taller and narrower — goes into the TikTok frame by its tiktok fit. fit: fill fills the frame and crops what sticks out (a 1320x2868 recording loses about 18% of its height); focus picks what stays: top, center, bottom, or a percentage that slides the kept part from the top (0%) to the bottom (100%). fit: fit shows the whole picture, smaller (a 1320x2868 recording fills about 82% of the width), with bands beside it: bands: blur fills them with a blurred copy of the picture (TikTok's usual look), bands: color leaves the plain stage background. meta.tiktok sets it for every scene ({fit: fill, focus: 40%}); a scene's media.tiktok wins field by field. What neither sets comes from the media's fit and align: cover means fill, contain means fit with plain bands, align is the focus — so leaving it all unset keeps a scene as it was. It applies only to image and video media outside the console theme, and never to the app mark (frame: mark). area puts the picture in one part of the frame instead of the whole of it, as insets from each edge in percent of the frame — fit and fill then work inside that box, and blurred bands still fill the whole frame. Use it to keep a picture clear of the captions and of TikTok's interface: with captions at 16% and up to three lines, {top: 31%, right: 16%, bottom: 25%, left: 5%} keeps a picture below them and out of every area TikTok covers. Set it once in meta.tiktok. Check it in the TikTok view: the safe area button (on the stage, top right, in TikTok view) shades where TikTok's tabs, buttons and description will cover the frame, and the sides a tall phone crops.
- Captions are the narration, read verbatim in order — one continuous voiceover across the whole showcase; they are the ONLY spoken lines (titles never are). The player previews the export destinations as three view modes: App Screens (titles on the slide, captions in the transcript column), TikTok (captions overlaid, titles hidden), and 4:3 (the embed canvas, which composes its own captions — console slides overlay them on the media unless meta.embedCaptions turns that off, which a synced voiceover does by default). A caption identical to the scene's displayed title is not drawn on the slide (the title already says it) but is still narration.
- Caption position: where an overlay caption sits on the slide. A preset — top, center, lower (centered 60% down), or bottom (the default) — or an exact height like 14%, which puts the caption's top edge that far down the slide in every format. Each format places the presets at its own height. The TikTok video is 9:16, and in the TikTok app it fills the screen above TikTok's tab bar, which covers about the top 13% of it (status bar, For You / Following tabs, search) and the bottom 25% (username, description, sound), plus a column of buttons down the right side; so in the TikTok video top puts the caption's top edge 13% down (where TikTok puts its own captions) and bottom puts its bottom edge 25% up; in the TikTok video a caption also keeps clear of the buttons column (the right 16%) and the left 5% a tall phone crops, so it sits a little left of center; the 4:3 embed has nothing laid over it, so there top is 6% down and bottom 8% up. An exact height is the same in every format, so keep one between 13% and about 70% if the video is for TikTok. On a screen recording, pick the spot that covers the least important part of the screen — often a header strip just below 13% (top, or an exact height such as 14%) rather than center or lower, which tend to sit on the action. Keep an overlay caption to two lines in the TikTok frame (about 60 characters at the caption size): a whole sentence wraps to three or four, climbs the frame, and covers more of the picture — on a speaker, the face. Split a long line into two captions at a clause; the words still read as one sentence.
- publish (optional, top level beside meta and scenes): the text the video is posted with — see "Sharing" below. It never changes the video itself.
- Timing derives from the copy by default: each caption prices out at its reading time (words at meta.pace plus settle and punctuation beats), and a slide is exactly long enough to speak its lines. Only pin durationMs when there is a concrete reason — and on a showcase cut from a recording, never by hand: its take decides, and build_media writes the pin.
- Length depends on where the video will be posted. A regular YouTube video (the 4:3 one: view: embed, destination youtube43) is long-form: let the content decide how long it runs, and set neither meta.targetMs nor meta.sceneMaxMs unless the user gives a length. Don't cut or condense it to a short video's length, and don't shorten it to fit a platform the user isn't posting it to. Every export of a showcase runs the same length, so when the user wants a long YouTube video and a short one from the same material, offer a second, shorter showcase instead of cutting the long one. A short-form video (TikTok, Reels, Shorts) runs long when its slides carry too many words, and nothing says so until someone watches it, so for one of those set meta.sceneMaxMs (the longest any scene should run, in ms — 8000 is a good default for a short product video) and meta.targetMs (what the whole video should add up to — 60000 for a TikTok). In any format the two limits change nothing in the timing: the linter warns about every scene over its maximum, saying how far over and why ("24.4 s long, 12.4 s over the 8 s maximum: pinned by durationMs (a video clip: media.speed plays it faster); 5 captions, 61 words"), and about a showcase over its target, naming its longest scenes; validate returns the same warnings, and the player's scene rail marks the long scenes in amber and shows the total against the target. One scene that must run long (a clip that can't be cut) sets its own maxMs. Keep to one idea per slide in any format. When a limit is set, draft to it from the start: for an 8 s slide that is two captions, about 15 words at 2.5 words a second. To bring a scene that is over its limit down, from the best fix to the least: cut the copy (too many captions, a list of jargon, a detail the story doesn't need — no setting fixes this, and the scene rail shows each scene's caption and word count on hover); play a video clip faster with media.speed (2 halves a screen recording's time in the player and every export, with no re-encoding; then shorten the scene's durationMs to the clip's length ÷ speed); split a long scene in two. When a pinned scene's durationMs changes through edit_showcase, captions that carry their own durationMs are re-scaled by the same ratio, so they still add up — no arithmetic by hand. Never fix a long scene with a faster meta.pace: that hides long copy instead of cutting it, and captions become unreadable.

theme.yaml (optional; its keys and what each holds are in .studio/theme.schema.json, a JSON Schema the studio writes beside this guide. A key that isn't in it, a value of the wrong kind, or an extends naming no showcase is left out with a validate warning — the showcase still shows, with the rest of its theme): whitelisted styling — colors, fonts {display, body, load: [stylesheet urls]}, shape {radius}, atmosphere {gradient-stage (the slide background), gradient-accent (the button and the progress bar), shadow-device} — the first two are flat colors by default and take a color or a gradient, and a gradient in gradient-accent also adds a glow behind pictures; extends: <other-showcase-id> inherits another showcase's theme. Change it with the edit_theme tool ({showcaseId, edits: [{key: "colors.primary", value: "#4ade80"}], ifVersion}), not by hand: the tool checks each key and value, quotes what needs quoting, keeps the file's comments, and the studio logs and commits the write. If you do edit theme.yaml by hand, put quotes around any value that contains a # (a hex color, a gradient): in YAML a space followed by # starts a comment, so an unquoted "linear-gradient(100deg, #34e7d6, #0a8f95)" is cut to "linear-gradient(100deg,". The studio warns about a value cut like this and leaves it out.

showcase_settings.yaml (in the library root, beside the showcase folders): settings for the whole library, not for one showcase. It also marks the folder as a library; the studio writes it, all comments, when it opens a library that has none. Its settings: show_in_recent: false keeps the folder out of File > Open Recent in the desktop app; export_dir: <folder> puts the library's exports there (relative to the library root, or absolute; one subfolder per showcase) instead of ~/Downloads/showcase-exports; say: {GitHub: Git Hub} says how words are spoken in every synthesized voiceover (see "Synthesized voiceovers"). A setting may name an environment variable as ${NAME}, replaced when the file is read. Older libraries may also have aws_profile and aws_region, the AWS profile and region for the voiceovers. The studio still reads them, but never add them: the file is committed and shared, and the AWS account is one person's choice (see "Synthesized voiceovers"). Don't delete the file, and don't put a showcase.yaml in the library root — that name belongs to each showcase's script. (Older libraries kept these settings in a root showcase.yaml; the studio renames it when it opens the library.)

## Brand mark (the corner "bug")
meta.watermark draws a small logo in one corner of every slide, the way a TV network's bug sits in the corner of a broadcast — for branded editorial cuts (an interview, a founder clip) where the viewer should see whose work it is throughout.

    meta:
      watermark:
        asset: my-brand-mark     # asset key, root-relative path, or URL
        text: My Brand           # optional wordmark beside the image
        position: top-left       # top-left | top-right | bottom-left | bottom-right
        inset: 13%               # optional: how far from the top (or bottom) edge, 0-50%
        shade: true              # optional: a dark panel behind the mark (true, or an opacity 0-1)
        opacity: 0.85            # 0-1
        scale: 1                 # 0.25-3, on top of the canvas's own bug size

- asset, text, or both — one of them must be there. The asset must be an image file; a video or audio file warns and isn't drawn. Everything else has a default: position top-left, opacity 0.85, scale 1, no inset (the canvas's own corner inset), no shade.
- inset keeps the mark in its corner but pushes it down (from a top corner) or up (from a bottom corner) to that height, in percent of the frame, the same in every format — like an exact caption height. Use it for TikTok, whose own interface covers about the top 13% of the video: inset: 13% puts the mark where TikTok puts its own captions, just below the tabs. Check it in the TikTok view with the safe area on (the button on the stage, top right).
- shade draws a dark rounded panel behind the mark and wordmark, for footage where the mark's drop shadow alone doesn't keep it legible — a pale sky, a white wall. true is a medium shade (0.45); a number is the panel's opacity.
- It is a CORNER mark, by design: there is no banner position. A full-width band across the frame reads as an ad unit and competes with the captions and the speaker's face. The default corner is a top one because the bottom of the frame belongs to the captions, and in the video export to the platform's own UI as well.
- Use an IDENTITY mark — a logo, a wordmark. Do NOT use the App Store badge: it is a call to action, and Apple's guidelines give it clear-space and minimum-size rules a small persistent copy would break. The badge belongs on the end card, which is what a scene's cta field is for.
- The 0.85 default keeps the mark readable over busy footage; its small corner size is what makes it read as authorship rather than advertising. Lower the opacity only over calm, even backgrounds — a faint mark disappears on video.
- The mark draws on every slide, in every destination: all three player view modes (App Screens, TikTok, 4:3), the TikTok and 4:3 video exports, and the App Store screenshot set.
- Per scene, watermark: false leaves the bug off that slide, watermark: true forces it on, and a map (e.g. {position: bottom-right, opacity: 0.3}) overrides a field or two for that slide only. An empty asset or text in that map ({text: ""}) drops the image or the wordmark on that slide.
- One default: a statement slide whose media IS the app mark (frame: mark) skips the bug — the logo is already the hero there, and a second small copy of it looks like a mistake. That is the usual end card. watermark: true on such a scene puts it back.
- The wordmark is white. theme.yaml's colors.watermark-text changes it (caption colors don't affect it).
- The mark is decorative chrome: it is hidden from screen readers (so the same logo isn't announced on every slide) and never takes a click.

Custom TSX diagrams: write <id>/graphics/<key>.tsx default-exporting a React component (JSX needs no import), and reference it as media {kind: graphic, graphic: <key>, alt: ...} — usually with theme: console. Animate with CSS only (inline <style> keyframes; no JS timers) and make the resting state the fully revealed diagram. The first part of a graphic is on screen from the scene's first frame, with no fade-in. Only the later parts animate in. A scene never opens on an empty panel. Style with the theme's CSS variables (e.g. var(--card), var(--primary)). Compile or runtime errors render inside the slide, so read the slide's error and iterate until it renders.

The graphics kit: a few plain parts for drawing the screens a user saw and the steps between them. Import them from "studio": `import { Device, Steps, Step, Mark, Pointer, Picture } from "studio";`. They take their colours, font and corners from the theme. Start every drawn screen from Device, and every row of steps from Steps, instead of writing your own window frame, title bar, arrows or tags. The layout is still yours: what goes on the screen, a fork, a second row or a tag above one step is ordinary code in and around the same parts. Write a part by hand only when none of these can draw it.

| Part | What it draws | Props |
|---|---|---|
| Device | A phone, browser window or terminal, as large as fits its box. Its screen is a size container: size what you draw on it in cqw and cqh. | kind (phone, browser, terminal), title (the address or the terminal's title), picture or src, ratio |
| Steps | A row or column of Step items, with an arrow between each pair. It fills its box, so give that box the size you want. | direction (row, column) |
| Step | One item of Steps, with a label under it. Holds a Device, a Picture or anything else. | label, picture or src |
| Mark | A tag on an item, with the item's outline in the tag's colour. Round a Device it marks the device's frame. | kind (wrong, changed, before, now), label |
| Pointer | A ring round the control the user pressed. Wrap the control, or place it on a screen with x and y. | kind (ring, pulse), x, y, size |
| Picture | A picture filling its box. | picture or src, alt, fit (cover, contain) |

- picture is an asset key from this showcase's assets/, so a drawn screen can become a real screenshot later without changing the layout: replace a Device's children with picture="shot-home". src takes a URL.
- Every part takes appearAt, the id of the caption it appears with. It does the same as animation-delay: var(--caption-<id>-start), and validate checks the id the same way. In Steps, the arrow appears with the step it points to.

      <Steps>
        <Step label="Search"><Device kind="phone" picture="shot-search" /></Step>
        <Step label="No results" appearAt="empty">
          <Mark kind="wrong">
            <Device kind="phone">
              <p style={{ fontSize: "7cqw" }}>Nothing found</p>
              <Pointer kind="pulse" x="50%" y="85%" appearAt="empty" />
            </Device>
          </Mark>
        </Step>
      </Steps>

Sharing code between graphics: when several graphics draw the same thing (the same file, form or list from the product, or the same styles), put it once in a file whose name starts with _, such as graphics/_shared.tsx, export it, and import it where it's used: `import { OrderForm, styles } from "./_shared";`. The phone, window or terminal round it still comes from the graphics kit. A graphic can import only react, the graphics kit ("studio", above) and files in its own graphics/ folder. A file starting with _ is not a graphic, so media.graphic and overlay can't name it. A change to a shared file reloads every graphic that imports it. validate warns, on the scene, about an import that isn't allowed or names a file that isn't there.

## Drawing a graphic
- Size: one file is drawn in a different box in each view, so size everything from the box, not the frame. In TikTok the box is tall: the full width, from the top down to where the captions start. In 4:3 it is wide, about 3:2, under the title, and the captions sit over its bottom part. In App Screens it is tall, under the title. Put container-type: size on the outer element, and size type and spacing in cqw and cqh, for example font-size: min(3.7cqw, 2.75cqh). Check both shapes with screenshot_frame (view "tiktok" and "43").
- Captions: each view tells the graphic where its captions sit, as four CSS variables on the graphic's box: --safe-top, --safe-right, --safe-bottom and --safe-left. Together they mark the part of the box nothing is drawn over. They are measured against the scene's longest caption, so the box doesn't move when the caption changes. In TikTok they also stay clear of TikTok's own interface: the tabs at the top, the buttons at the right and the description at the bottom, so don't add space for those yourself. In the other views, where no caption is drawn over the graphic, all four are 0. Put the content that must stay readable in that box: position: absolute; inset: var(--safe-top) var(--safe-right) var(--safe-bottom) var(--safe-left). A background can still fill the whole box.
- Show the screen first. When the story happens on a screen, show that screen. Draw what the user saw, not a description of it. A box with a label in it, joined to the next by an arrow, is the last choice: every box has to be read, and none of them looks like anything. Pick the picture in this order:

      1  a recording or screenshot of the real product   when one exists, or the user can make one
      2  a drawing of the real screen, in a Device       when there is none
      3  a diagram of boxes and arrows                   only for things with no screen: a server,
                                                         data moving between parts, systems talking

  A screenshot is a file only the user can make (see "Working rules"), but you can always draw the screen.
- A row of screens (a storyboard): one screen per step the user took, in order, with the step that went wrong, or that changed, marked. Use it for any before-and-after of something a user does. For the after, draw the same row and mark the screens that changed, so the difference is the only thing that moves.
- Real wording: a drawn screen uses the product's own text (its titles, buttons and messages), read from the product's source. Made-up text makes it a different product.
- Movement: where the product moves, move the drawing. A progress bar fills, a button pulses, the next screen slides in. Movement shows an action that a label can only name.
- Say when it's drawn: when a drawn screen stands in for a result nobody has recorded yet, say so on the slide, in a small line such as "drawn from the code, not a recording".
- Words: on a drawn screen, the words are the product's own. On a diagram, use labels, not sentences. The graphic can show the same fact as the caption, but must not repeat its wording. Put each number on the thing it counts, with at most three words saying what it counts.
- Kind: for what has no screen, choose the kind of picture that suits the subject. Use a sequence diagram for calls between parts. Use a list with ticks and crosses for a check. For a before-and-after with no screen, use one diagram and mark what changed. Don't use two panels of text, either next to each other or one above the other. To compare what was expected with what happened, use one picture and label both cases on it.
- Check it before you show it: render each graphic with screenshot_slide and look at the frame alone. Ask: could a viewer follow it with the labels covered? If not, redraw it, closer to the screen it stands for.
- Timing: when part of a graphic belongs to a later caption, show it when that caption starts. Don't type the time in. Give the caption an id, and use the start the studio provides under that name:

      captions:                                          graphics/<key>.tsx, in its <style>:
        - text: Every change is recorded.                .evidence {
        - { id: evidence, text: Then it's compared. }      animation: appear .4s ease-out both;
                                                           animation-delay: var(--caption-evidence-start);
                                                         }

  For a moment later in the same caption, add to it: calc(var(--caption-evidence-start) + 1.5s). The time follows the caption when the words, the pace or the voiceover change, and when captions are inserted or moved. An id is lowercase words joined by hyphens, starting with a letter; there are no numbered names. validate warns when a graphic waits for an id its scene doesn't have. Check with screenshot_frame, animations: "live", just before and just after the caption starts.
- When a graphic is drawn over a video and points at something in it, time it to the video instead (see below).

## Pointing at things in a recording (overlays)
A screen recording or a game replay plays through, and the viewer can't tell where to look. media.overlay draws a TSX graphic on top of an image or video — a ring round the fleet that matters, an arrow to a star, a label on a player's territory — timed to the clip:

    media: {kind: video, asset: clip-betrayal, alt: "...", overlay: betrayal-marks}

- Write <id>/graphics/<key>.tsx exactly like a diagram (CSS animation only; it can import shared files the same way), and name it in overlay. The same file can't also be the scene's media; an overlay is always drawn over a picture.
- Its box covers exactly the picture as shown — not the slide. With fit contain the bands stay outside it; with cover (or TikTok fill) the box is as big as the whole picture and the cropped part is clipped. So one overlay lands on the same spot in App Screens, TikTok and 4:3, whatever each view's fit. It moves with the picture's motion (a zoom-in zooms both). The box is a size container, so cqw and cqh in an overlay are the picture's width and height in every view: size a label's text and padding in them, and it keeps its shape in 4:3, where the picture is much narrower than the canvas.
- Draw in the picture's own pixels: an svg with viewBox "0 0 <width> <height>" of the source (the video's size, e.g. 796x820), width and height 100%, and preserveAspectRatio "none". Then a ring at a star is the star's pixel position in a frame grabbed with ffmpeg. Keep strokes and text readable at phone size: a picture shrunk to fit a 9:16 frame shows at about the width of the phone.
- Time it to the clip with animation-delay: the overlay mounts when the scene starts, which is when the clip starts at 0, and the video recorder scrubs both on one clock, so a ring with animation-delay 1.5s appears 1.5 s into the clip in every export. Use animation-fill-mode both, so a mark waits invisible before its delay and holds after. For a mark that follows something moving, give its keyframes positions read from frames at those times.
- A clip loops if its scene runs longer than the clip; the overlay doesn't. Pin the scene to the clip's length (as a cut list does) so they stay together.
- As with diagrams, the screenshot export turns animation off, so each mark's plain style (no animation) is what the still shows: write the style a mark has when it is fully shown, and let the keyframes bring it in from hidden. A mark meant to disappear mid-clip still shows on the still.
- An overlay whose file is missing warns and leaves the picture plain.

## Recorded pitches (on-camera footage)
A talking-head recording — a phone selfie video, an interview — becomes a showcase by naming the recording once and giving each scene the span of it that scene owns. The studio builds everything else. Never cut clips, join a voiceover, or work out durationMs by hand or with a script: they all come from the same list, which is the only reason the picture and the voice stay together.

    meta:
      source:
        video: Interview.MOV      # the master recording, in assets/
        speed: 1.1                # applied to picture and sound (0.5-2)
    scenes:
      - id: alex-intro
        theme: footage
        take: {from: 28.300, to: 35.600}   # seconds in the recording

The studio builds it a few seconds after the cut list, a caption, the recording or the transcript changes, and before any export or screenshot, so there is nothing to press: the Actions list (the slot in the top bar) shows the build waiting, running and done, and studio_info's media says whether a showcase is up to date. build_media is the way to force a rebuild, to build only some scenes, or to get a jobId to wait on with build_status {waitMs} before you look at the result. The build writes:
- assets/<voiceover>.mp3 — every scene's audio spans joined in order and retimed, which is the showcase's voice. It is set as meta.soundtrack {sync: true} on the first build.
- assets/clip-<scene>.mp4 — one muted clip per footage scene, cut frame-accurately.
- assets/<voiceover>.words.json — each scene's caption words, timed against the recording and remapped onto this cut, for karaoke and reveal captions.
- durationMs on every scene, written into showcase.yaml for you.

Three kinds of scene, so every scene must have a take:
- take: {from, to} on a footage scene — a clip is cut and its sound is kept.
- The same take on any other theme — the scene shows its own screenshot or diagram while the voice keeps talking. clip lives inside the take, not on the scene: take: {from, to, clip: false} overrides the default either way (the build ignores a clip field on the scene itself, and edit_showcase refuses one). A footage scene that shows its own media instead of a speaker clip — a cutaway, the app mark — needs clip: false in its take, or the build cuts a speaker clip nobody shows.
- take: {silence: 5.0} — a card with nothing spoken over it. The voiceover gets that much silence, so the timeline still lines up.

A scene can keep more than one span, which is how a pause or a fluffed sentence is dropped: take: [{from: 0, to: 5.53}, {from: 5.88, to: 10.16}]. When the picture should fast-forward through a pause instead of cutting to a jump, give the sides their own spans and squeeze the pause with fit — the seconds it plays in:

    take:
      audio: [{from: 0, to: 5.53}, {from: 5.88, to: 10.16}]
      video: [{from: 0, to: 5.31}, {from: 5.31, to: 6.10, fit: 0.44},
              {from: 6.10, to: 10.16}]

The two sides must last exactly the same, or the build refuses them and says by how much — that is the check that keeps lips on their voice.

How a span is cut: the sound is cut at exactly from and to (whisper's times run up to half a second late near the end of a sentence, so put a cut in the silence ffmpeg's silencedetect finds, not on the last word's time), with a few milliseconds of fade at each join so nothing clicks; the clip is cut at the same times, frame for frame; and each scene's durationMs is its spans' length rounded onto a 10 ms grid along the whole timeline, so the pins add up to the track exactly. A cut that lands mid-word in one scene and the next is the same recording on both sides, so the join is seamless on the picture, but the voice will sound cut: cut in pauses.

More of meta.source, all optional: audio (a separate audio file, when the sound was not recorded with the picture); tonemap: hlg for an HDR phone recording (without it the clips look washed out beside SDR ones); voiceover (the built track's asset key, default <showcase-id>-voiceover); fade (seconds of fade-out on the last thing spoken, so room tone settles instead of stopping dead); pad (trailing silence on the track, default 0.15); quality (x264 crf, default 21); loudness {segment, track} in LUFS, which gain-matches each span before joining and lifts the finished track — for a recording assembled from takes at different levels.

A cut derived from another showcase's recording names it by path: video: ../interview-berlin/assets/Interview.MOV. It reads that recording's transcript too, so its karaoke captions come from the take that heard the whole thing.

Builds are idempotent: only outputs whose inputs changed are rebuilt, so a build after one edit is quick. force rebuilds everything; only: [<scene ids>] limits it. While the cut list is half written (a take missing), the studio reports that once in the Actions list and waits; it builds as soon as the list reads. The "Build media when it changes" switch under the gear button turns the automatic build off; the build still runs before an export, and on request.

The transcript is the other half. Run transcribe {showcaseId, asset: <recording key>, save: true} (or {file: <path>, save: true}) and it writes assets/<recording>.transcript.json — whole words with their times. Use it to write the captions: it says what was said.

When the words are said comes from the recording itself, not from whisper. Whisper places a short line's first word up to a second early, in the pause before it, and can give several words the same start. So the build times each scene's caption words against its take: the transcript says roughly where each caption word is, and the recording's pauses (found with ffmpeg's silencedetect) say exactly where the speech starts and stops. A word whisper put in a pause moves to where the speech starts, and a caption's line is kept together across a pause unless its words were clearly heard on both sides. The words file always has the caption's spelling, so a mishearing ("scam" for "scan", "ARNIT" for "Earn it") needs no fix for the captions. A scene whose captions don't match what was heard there (fewer than half the words found) keeps the transcript's words and times, and the build says which scenes. So keep each scene's captions to what its take says, in the order it is said; editing a caption remakes the words file.

The transcript's corrections list still fixes the transcript itself, for reading it or for a scene whose captions don't match: {at, text} respells the word starting at that millisecond, {at, text, through} folds the words up to through into one, {at, start, end} moves a word. Corrections are re-applied after every re-transcribe, and so is a word you respell in the file itself. Whisper's times move a little each time it hears the recording again, so the studio adds heard (whisper's spelling of the word) to each correction and finds the word by that spelling within a second of at; then it writes at back as the word's new start. A correction is reported as missed only when no word near it has that spelling. How caption words find their times in the player: the captions are read as one continuous narration, so each caption's words are matched to the words file's words in order, each looked for among the next eight, ignoring case and punctuation. With the build's timing every caption word has its own word there. The guide says this so you don't have to read the studio's source to learn it.

Two more things about footage:
- Footage video always plays muted, in the player and in every export. The voice only ever comes from meta.soundtrack, which is why the build writes one.
- The TikTok frame is 9:16 (1080x1920), the shape a phone selfie video already has, so a speaker clip fills it with nothing cropped. A clip cut to another shape goes in by its tiktok fit (see "TikTok fit"): fill crops it, fit shows it whole with bands. App Screens stays 1320x2868 (aspect ~0.46), where fit: cover crops about 18% of a 9:16 clip's width.
- Keep the face clear of the captions. A selfie puts the face in the middle of the frame, and the bottom caption (the default) covers about the 62–75% band of the frame's height with two lines, so a chin below about 58% sits under the words. The check_framing tool looks for this: for every caption on a scene whose picture fills the frame it renders the frame at the middle of the caption, finds the faces, and reports each caption whose chip covers one, saying where both are and the fix. Prefer lifting the picture: media.tiktok {fit: fill, focus: bottom, bands: blur, area: {bottom: N%}} moves a 9:16 clip up N% of the frame and fills the strip below it with a blur, under TikTok's description where nothing is lost — the warning gives N. Moving the caption (position: top) is the fallback when the face is low or the sky is empty. Set it on each speaker scene (a cutaway or a composite frames itself), then check with screenshot_frame at the time the report names. On Windows the face finder isn't available and the tool says so: look at the frames yourself.
- The end card of a recorded pitch, when the last line names the App Store: a composite of the listing and the speaker in a small window, made with the ffmpeg tool from the scene's own clip (the build cuts it; then take: {from, to, clip: false} on the scene, and the composite as its media). Crop the listing to its icon and title, large, on a plain dark stage — never the whole page: the page's buttons, banners (a TestFlight notice, a rating row) and small text read as clutter at phone size and fight the caption. Put the speaker window bottom-right, clear of TikTok's buttons column, and the caption in the gap (position: center). Take the listing picture on a device without the app, so the button reads Get.
- Footage scenes are left out of the App Store screenshot set by default; add statement or feature scenes if the showcase also needs screenshots.

## Synthesized voiceovers (AWS Polly or ElevenLabs)
A showcase with no recording can be read aloud by a synthesized voice: AWS Polly, on the user's own AWS account, through the aws command, or ElevenLabs, on the user's own ElevenLabs account (see "ElevenLabs" below). Name the voice once in meta, and the studio makes everything else from the captions. Who makes the voice is a block of its own, polly or elevenlabs, holding only that provider's settings; track, say, scenes, leadMs, tailMs and holdMs sit beside it and work the same for both. With no voice block at all, Polly's defaults are used:

    meta:
      voiceover:
        polly:
          voice: Matthew            # a Polly voice id (default Matthew)
          engine: generative        # generative | neural | standard | long-form
          # no profile or region here: the user sets those for themselves (see below)
        track: voiceover          # the asset key (default voiceover)
        say:                      # optional — how a word is spoken
          GitHub: Git Hub                  # a respelling
          records: { ipa: "rɪˈkɔːrdz" }    # an exact sound, for a word read two ways

The studio builds it a few seconds after a caption or the voice settings change, and before any export or screenshot; build_voiceover forces a rebuild or gives you a jobId to wait on. The build writes:
- assets/<track>.m4a — one Polly clip per caption, each in its own window: 250 ms of silence, the spoken clip, 450 ms of silence; the last caption holds 1.5 s more for the end card (leadMs, tailMs and holdMs change those). It is set as meta.soundtrack {sync: true} on the first build.
- durationMs on every caption, pinned to its window, so the pins add up exactly to the track. A scene is pinned too when the player would otherwise time it differently (support text, or the floor for short slides). A scene with no captions is silence for as long as it shows.
- assets/<track>.words.json — karaoke word times: one segment per caption window, the caption's own words, timed by whisper hearing that caption's clip and fitted to where the clip is voiced.

A caption edit is rebuilt on its own, and it is quick: clips are cached by provider, voice, engine or model and the text sent, so only the captions that changed, or that hold a word whose say entry changed, call the voice again (switching provider or model makes every clip again). force makes every clip again. Never pin durationMs by hand on a voiced showcase, and never make the voice with your own Polly or ffmpeg calls or a script — the pins would stop matching the track.

When the voice says a word wrong, add it to the say list and leave the caption spelled as the viewer should read it. The list changes only what Polly is sent: never the captions on screen, the script or the post's text.
- Two forms: a respelling (GitHub: Git Hub), or the exact sound in IPA for a word that can be read two ways (records: { ipa: "rɪˈkɔːrdz" }). Try a respelling first.
- Whole words only: records doesn't touch recordsets. A key can be several words, which is how a word is said two ways in one showcase (the records: the reckerds), and the longer key wins.
- Case: a key with no capital after its first character matches in any case (records matches Records). A key all in capitals matches only as written (IT never touches "it"). Any other key needs its first character as written and takes the rest in any case (GitHub matches Github and GITHUB, never github).
- For the whole library, such as a product's name, put the same map under say: in showcase_settings.yaml. A showcase's own entry wins, and one that repeats the word (GitHub: GitHub) turns the library's off for that showcase. A change to the library's list is not built on its own, because it could mean paid Polly calls in many showcases: run build_voiceover on the ones that use the word (an export builds its own showcase first).
- An entry that doesn't read is ignored, and validate warns about it.
- When no entry gets the sound right, reword the caption.

A showcase is either voiced (meta.voiceover) or cut from a recording (meta.source), never both.

To voice some scenes and not others — a voice tried on one scene before the whole script, or one spoken scene among slides that time themselves — list them in meta.voiceover.scenes: [open, outro], or call build_voiceover {showcaseId, only: [sceneId, …]}, which writes that list for you. The voice reads only those scenes; every other scene keeps its own timing (its pins, or the reading model) and is silence on the track for as long as it shows, so the track and the pins still add up. Leave the list out to voice every scene. A scene with no captions is silence either way.

Which AWS account pays for the voice is the user's choice, never yours, and it is set for the user alone, outside the library. Polly is called through the aws command with AWS_PROFILE when the studio's environment has it, else the aws command's default profile. A machine with named profiles only has no default. The region is AWS_REGION, else the profile's own, else us-east-1 (the build says so in its notes).

The studio checks the setup before any build. When no profile is named, or the named one isn't on this machine, the media status in studio_info and validate, and the Actions list, say so and list the machine's profiles. Then:

1. Ask the user which profile pays for the voices. Never pick one yourself.
2. Tell them how to set it for themselves. They run these, not you:

   | Way | How | Reaches |
   | --- | --- | --- |
   | The aws command's default profile | copy that profile's lines under [default] in ~/.aws/config (and in ~/.aws/credentials, for a profile with access keys) | every studio, however it was started |
   | AWS_PROFILE | export AWS_PROFILE=<name> in the shell profile (~/.zshrc), then restart the studio | only a studio started from a terminal: npm run dev, or Claude Code started in a terminal |

   ~/.aws/config has no setting that points at another profile as the default. The [default] section must be a real profile with its own lines: for an SSO profile, the same sso_session, sso_account_id, sso_role_name and region lines as the named one. For example:

       [default]
       sso_session = my-sso
       sso_account_id = 123456789012
       sso_role_name = PowerUser
       region = us-east-1

   An app opened from the Dock or Finder, and a studio started by the Claude desktop app, don't see variables set in a shell profile. So when the user works in either, the default profile is the way. To give the profile a region: aws configure set region <region> --profile <name>.
3. Never write the profile or region into the library: no aws_profile or aws_region in showcase_settings.yaml, no profile or region in meta.voiceover. Both files are committed and shared. The polly block takes only voice and engine; an older showcase whose polly block names a profile or region is a validate error. Ask the user before you take that line out: without it, their own profile pays.

An older library may already have aws_profile in showcase_settings.yaml. It still works, and it wins over AWS_PROFILE and the default profile. Offer to take it out; the user then sets their own profile as above. If the build says the aws command isn't signed in, tell the user the command it names (e.g. aws sso login --profile <name>). It's theirs to run.

### ElevenLabs
Choose ElevenLabs when the machine has no AWS sign-in (a cloud session, say), or when the user wants an ElevenLabs voice:

    meta:
      voiceover:
        elevenlabs:
          voice: JBFqnCBsd6RMkjVDRZzb     # an ElevenLabs voice id (required): the user's voice library lists them
          model: eleven_multilingual_v2   # optional — the ElevenLabs model id (this is the default)
        track: voiceover

The elevenlabs block takes voice and model (and voiceChanger, for a recording only: see "A recording in another voice" below); a Polly setting in it is a validate error, as is having both blocks. Everything beside the block (say, scenes, leadMs, tailMs, holdMs, track) works as above. To switch provider, replace the block (edit_showcase meta.set voiceover with the whole map): every clip is made again, since the cache is per provider and model. The API key is read from the environment variable ELEVENLABS_API_KEY, or else from an ELEVENLABS_API_KEY= line in a .env file in the library folder (or the top folder of the git repository the library is in, or, for a library in a git worktree, the main checkout's top folder), which is where ElevenLabs' setup command, npx @elevenlabs/cli onboard init, puts it. The studio reads a .env only when git ignores it, so the key can't be committed; when git doesn't, the media status says so, and adding .env to .gitignore is the user's change to make. The studio never writes the key anywhere. Never put it in showcase.yaml or showcase_settings.yaml, never write a .env yourself, and never paste the key into a message, a log or a commit. Which ElevenLabs account pays for the voice is the user's choice, never yours: when no key is found, the media status in studio_info and validate say so before any build — ask the user for their key's account; don't look for one. ElevenLabs bills by the character sent, about one minute of voice per 1,000 characters.

A respelling say entry works with every ElevenLabs model. An ipa entry depends on the model: eleven_flash_v2 gets it as a phoneme tag and eleven_v4 as the IPA between slashes, the two forms ElevenLabs' docs say they read. When a scene or a caption names its own ElevenLabs voice, its own model decides. Any other model, including the default eleven_multilingual_v2, can't take it, so the word is read as written and the build's notes say so. For a word a respelling can't fix, set model: eleven_flash_v2 (English only) or eleven_v4; otherwise give the word a respelling.

### A recording in another voice (ElevenLabs Voice Changer)
A recorded pitch (meta.source) can keep the speaker's timing and delivery and change only the voice. ElevenLabs' Voice Changer says the recording's voiceover again in an ElevenLabs voice. The scene pins, the clips and the karaoke words still come from the recording, so nothing else changes:

    meta:
      source:
        video: Interview.MOV
      voiceover:
        elevenlabs:
          voice: JBFqnCBsd6RMkjVDRZzb           # an ElevenLabs voice id (required)
          voiceChanger: true
          model: eleven_multilingual_sts_v2     # optional (this is the default; eleven_english_sts_v2 is English only)

This is the only meta.voiceover a recorded showcase can have, and it takes nothing beside the elevenlabs block: track, say, scenes and the timing settings are for captions read aloud. A scene or a caption can't name its own voice either (see "More than one voice"): one request makes the whole track, so the recording has one voice, and validate says so. A say entry can't change a recorded word: fix it in the recording. build_media joins the voiceover as always, keeps that copy in .studio/build/voice-changer/<showcase>/, sends it to ElevenLabs in one request, and writes the answer as assets/<voiceover>.mp3, padded or trimmed to exactly the cut's length. If ElevenLabs sends back a voice more than a quarter of a second longer or shorter, the build's notes say so: listen for words that land early or late. A changed cut, voice or model makes it again; nothing else calls ElevenLabs. It takes at most five minutes of voiceover. The key and the account are as for the ElevenLabs voice above, and the media status says so before a build when no key is found. ElevenLabs bills it at about 1,000 characters per minute of audio.

Older showcases kept Polly's settings (voice, engine) flat in meta.voiceover. The studio moves them into the polly block, comments kept, when it opens the library; a flat one that turns up later is a validate error saying where each setting goes.

Without whisper the words file still gets written, with word times spread by length, and the build's notes say so: tell the user, as with any estimated timing.

### More than one voice
For a dialogue (an ad of short lines between a man and a woman, say), a scene or a single caption can name its own voice. Give it a voiceover block holding one voice block, the same shape as meta.voiceover's, with only what the voice sounds like: polly takes voice and engine, elevenlabs takes voice and model. A caption's voice wins over its scene's, and a scene's over meta.voiceover's. A setting it leaves out comes from the voice it replaces when that is the same provider (a Polly scene that names only voice keeps the showcase's engine), else from that provider's default (a switch to ElevenLabs must name voice). meta.voiceover is still needed: it holds the showcase's own voice, and the track, say list and timing for every voice.

    meta:
      voiceover:
        polly: { voice: Matthew }
    scenes:
      - id: him
        captions:
          - text: Tired of slow builds?
      - id: her
        voiceover: { polly: { voice: Joanna } }
        captions:
          - text: Try this.
          - text: It's twice as fast.
            voiceover: { polly: { voice: Ruth } }

Set it with edit_showcase: {field: "scene.set", sceneId, name: "voiceover", value: {polly: {voice: Joanna}}}, or caption.set with the same value for one line; null removes it. Each clip is cached by its own voice, so changing one scene's voice makes only that scene's clips again. A showcase can mix providers (a Polly voice and an ElevenLabs one); the build then needs both the user's AWS profile and ELEVENLABS_API_KEY, and the media status says which is missing. Keep one voice per scene when the scenes alternate speakers; use a caption's voice only when two people speak in one scene. The words file and karaoke captions work the same with any number of voices.

## Sharing (TikTok, Instagram, YouTube Shorts, YouTube)
The studio doesn't post for the user, and it uses none of the platforms' APIs. It gets everything ready, and the user posts on the platform's own upload page or from their phone. The studio's Share page (last in the rail down the left, below Script, Video and Cover) walks through it; the share tools do the same from here.

What each destination takes (the id is what share, share_record and publish.set call it):

    destination      id          video                              text                          limits the studio checks
    TikTok           tiktok      the full-quality 9:16 export       caption + hashtags            4000 characters together; 10 minutes
    Instagram        instagram   (kind "video") — the same file     caption + hashtags            2200 characters together; 30 hashtags; 3 minutes (posts as a Reel)
    YouTube Shorts   youtube     for these three                    title, description, hashtags  title 100 characters; description 5000; 60 hashtags; 3 minutes
    YouTube          youtube43   the 4:3 export (kind "video-43")   title, description, hashtags  title 100 characters; description 5000; 60 hashtags; any length

YouTube (youtube43) is a regular video upload, for a showcase made for the 4:3 embed — an engineering explainer with console slides, watched on a desktop. The same upload dialog takes both: a vertical video under 3 minutes becomes a Short, a 4:3 video a regular video. A showcase with view: embed opens the Share page on it.

The text lives in showcase.yaml's top-level publish: block. There is one default for every destination, and each destination can override any field:

    publish:
      caption: Mirror your iPhone to any screen in 10 seconds.
      hashtags: [iphone, productivity]
      tiktok:    { hashtags: [iphone, techtok] }    # replaces the default list
      instagram: { caption: Mirror your iPhone to any screen. Link in bio. }
      youtube:   { title: Mirror your iPhone in 10 seconds }        # the Short
      youtube43: { title: Mirror your iPhone — the full walkthrough } # the regular video

- A field nothing sets falls back: the caption to meta.description, the title (YouTube Shorts and YouTube) to meta.title. Each destination's block stands on its own: youtube43 never inherits from youtube, so the long video and the Short can carry different titles.
- Hashtags are a list of words without the #. On YouTube, caption is the description.
- Write it with edit_showcase: {field: "publish.set", destination?, name, value}, name caption | hashtags | title. Leave destination out for the default. null or "" removes a field, so it inherits again. The Share page's text fields make the same edit.
- Then call share_status. It gives each destination's final text (`from` says where each field came from), the text to paste, and `problems` — anything over a limit, a missing title, a video too long. It checks all four destinations, wherever the video is going: fix the problems of the ones the user is posting to and ignore the others'. A 20-minute YouTube video is always too long for YouTube Shorts, and that is no reason to cut it. If the user does want it on a platform it is too long for, ask before cutting anything.
- Changing the publish block never makes the export stale; changing anything else in the showcase does.

Writing the text:
- Start from the narration (the script tool). The first line is the hook: TikTok shows about the first 150 characters before "more", Instagram Reels about 55 to 125.
- TikTok: a short caption and 3 to 5 hashtags. Instagram: a caption that ends with a call to action ("Link in bio" — Instagram captions have no clickable links). YouTube Shorts and YouTube: a title under 100 characters; the description can be longer, and a regular video's can say what the viewer will learn and link to the project.
- Put no Showcase Studio branding in the text: TikTok's rules forbid a tool's branding on shared posts. The showcase's own brand mark is fine.

Posting:
- The video must be a current export of the kind the destination takes (its exportKind in share_status): share_status shows exports.video.current (full quality) and exports["video-draft"].current (the draft) for TikTok, Instagram and YouTube Shorts, and exports["video-43"].current and exports["video-43-draft"].current for YouTube — or null when there is none or the showcase changed since. Each has estimateMs, about how long a new one takes on this machine — roughly 5½ minutes for the full video of a one-minute showcase, and under 2 minutes for its draft. Confirm with the user before a full export {kind: "video"} or {kind: "video-43"}.
- The draft (half size, 12 fps) is for trying the steps out without waiting for a full render: every step works the same with it. Post the full-quality video for real. share and the Share page take either one (quality: "draft").
- share {showcaseId, destination} hands the video off from this computer: it copies the caption to the clipboard, opens the upload page in the user's browser, and selects the video in Finder or Explorer. Tell the user to drag the file onto the page, paste, and post. Ask which destination if they didn't say; a showcase with view: embed is made for YouTube (youtube43).
- To post from a phone, send the user to the Share page (share_status gives its URL as page): on a Mac it AirDrops the video, which lands in Photos, and the copied caption reaches an iPhone's clipboard too.
- When the user has posted, ask for the post's link and keep it with share_record {showcaseId, destination, url}. The Share page lists every hand-off with its link.
- The studio keeps its records of exports and hand-offs in .studio/exports/ and .studio/publishes/ (one small JSON file each). Don't edit them; the videos stay in ~/Downloads/showcase-exports/<id>.
- Each format exports its own stills. App Screens exports the App Store screenshot set (export kind "screens"). 4:3 exports slides for a slideshow (kind "screens-43", "Slides (one per scene)" in the Export menu when the player shows 4:3): one 1440×1080 PNG per scene, every scene, drawn the way the 4:3 video draws it 1 s before the scene ends, with animations finished. The scene's last caption shows, unless meta.embedCaptions hides captions in the 4:3 video. They land in ~/Downloads/showcase-exports/<id>/screens-43/ as NN-<sceneId>.png; the previous set moves to history/screens-43.1/. Which stills the Export menu offers follows the format the player shows, not meta.view.

## Cover
A cover is the still image TikTok, Instagram and YouTube Shorts show before the video plays: in the profile grid, and as a Short's thumbnail. The regular YouTube video (youtube43) gets one too: its 16:9 thumbnail. It is never part of the video. Without one, each platform picks a frame of the video. The user edits it on the Cover page (in the rail, under Video); you edit it with edit_cover.

It lives in its own file, <id>/cover.yaml, beside showcase.yaml. Its fields are in .studio/cover.schema.json. A default for every destination, and overrides for each one, like the publish: block:

    picture: shot-hero            # an image in assets/, by key
    focus: top                    # which part of the picture the crop keeps
    layout: fade                  # fade | band | split
    fade: strong                  # light | medium | strong (fade layout only)
    headline: Mirror your iPhone
    textPosition: bottom          # top | middle | bottom
    textSize: l                   # s | m | l
    graphics:                     # TSX graphics from graphics/, drawn finished
      - { graphic: arrow, at: bottom-right, size: 30 }
    instagram:                    # changes just these fields for Instagram
      headline: Mirror your iPhone. Link in bio.
    youtube43:                    # the regular YouTube video's 16:9 thumbnail
      layout: split

    destination   frame                       saved as
    tiktok        9:16, 1080×1920             PNG
    instagram     9:16, 1080×1920             PNG
    youtube       9:16, 1080×1920 (Shorts)    PNG
    youtube43     16:9, 1280×720              JPEG (YouTube takes 2 MB at most)

    layout   picture                         text
    fade     fills the frame                 large, over a dark fade
    band     fills the frame                 in a band of the theme's primary color
    split    the rest of the frame, whole    at the top or bottom, as much room as it needs — for an app screenshot
             16:9: fills the right side      in a column on the left, placed top, middle (the default) or bottom

- focus says which part of the picture fill keeps (fade and band): top, center or bottom for a picture taller than the frame, left, center or right for a wider one. A picture the frame's own shape — a frame of phone footage on a 9:16 cover — isn't cropped, so focus does nothing there, and the Cover page hides it.
- fade says how dark the fade layout's darkening behind the text is: light, medium (the default) or strong. Strong for a bright picture (a sky, a white screen) where white text won't read; light for a dark one, where medium hides more of the picture than it needs to.

- The picture is an image in assets/. On the Cover page the user picks it from the video or from the images, and can add one from their computer. You take one from the video with save_cover_picture {showcaseId, atMs}, atMs being a time in the video (find the moment with screenshot_frame), then set picture to the key it returns with edit_cover. The user's picker and the tool follow the same rule, by the scene at that moment:

      scene's media        picture                                                  file
      footage              a frame of the clip, no captions or brand mark           assets/cover-<scene>-t<ms>.jpg (<ms> in the clip)
      an image             the image itself                                         (nothing written)
      text or a diagram    the whole slide as the video draws it                    assets/cover-<scene>-at<ms>.png (<ms> in the video)

- whole: true takes the whole slide on a scene with footage or an image too. A whole slide is 9:16 (1080×1920) or, with view: "43", the 4:3 video (1440×1080, cover-<scene>-43-at<ms>.png); it is 4:3 by default when the showcase's view is embed. The title, the captions and the brand mark are left out unless asked (title, captions, mark: true), because the cover draws its own headline; a still that keeps one says so in its name (cover-<scene>-at<ms>-title.png). On a statement slide, or a slide with no media, the text is the picture and always shows. A 9:16 picture is split in the YouTube thumbnail, like phone footage; a 4:3 one fills it, and is cropped at the sides in the 9:16 covers (split shows it whole). The same moment and choices make the same file. Renaming the file on the Assets page updates the cover too.
- Pick the layout by the picture: a photo or a frame of footage takes fade or band (band when the picture is busy and text over it won't read); an app screenshot takes split, so it isn't cropped.
- The profile grids show only the middle 3:4 of the 9:16 frame: they cut 12.5% off the top and the bottom. The cover keeps its text and graphics inside that on its own; don't place anything that matters in those strips.
- The YouTube thumbnail (youtube43) starts from the same default as the 9:16 covers, so give it its own block only for what should differ. Text size and a graphic's size are measured against the frame's shorter side, so they look the same at 9:16 and 16:9. A tall picture — a frame of phone footage — would be cropped hard in a 16:9 fade or band, so a thumbnail of a portrait picture is split unless the youtube43 block sets its own layout (the default block's layout doesn't count): the picture fills the right side (focus picks what stays) beside the text. A landscape picture fills the whole thumbnail in fade; give youtube43 a picture of its own if there is one. YouTube shows the video's length over the bottom-right corner: keep that corner clear (no graphic at bottom-right).
- The headline is the only text: a few words, readable at thumbnail size — the hook, not the caption.
- Anything beyond the headline — an arrow, a badge, a label — is a graphic: write a TSX file in graphics/ as for a scene, then add it to graphics with a place (at: top-left, top, top-right, left, center, right, bottom-left, bottom or bottom-right) and a width in percent of the frame (size).
- Write it with edit_cover {showcaseId, edits: [{destination?, name, value}], ifVersion}. Leave destination out for the default. null or "" removes a field, so the destination falls back to the default. The first edit makes cover.yaml. read_showcase returns the cover and its coverVersion to pass as ifVersion (null before there is a cover).
- Check it with screenshot_cover {showcaseId, destination?} — destination: youtube43 for the thumbnail — and look at the text over the picture: it has to read at a glance.
- A cover.yaml that breaks a rule never stops the showcase from opening: what doesn't fit is left out, with a warning in the studio and in validate.
- The Share page offers each destination's cover as an image to upload with the video, and the YouTube thumbnail with the regular YouTube video.

## Video templates (start here for a new showcase)
A video template says what kind of video a showcase is: its target length, its longest scene, a starting list of scenes, and guidance on what each scene should do. It doesn't say where the video goes: any kind of video can be a TikTok or a 4:3 YouTube video, so you ask. (A template is not a slide layout: a scene's theme keeps its meaning.)

Before you write anything for a new showcase:
1. Read what the user handed you first: an issue, a pull request, a screenshot, release notes, a README. It often answers most of what follows on its own.
2. Call list_templates. Each template has a picker: who watches it (audience), what it is for (goal), what a request usually starts from, where it is shown, what it is not for, and example requests. Match the request and the material against them.
3. Recommend one by who watches the video and what they already know. Ask the user when the material doesn't say:

       Who watches it?
       ├─ someone new to the product ───────────────────► product-launch
       ├─ someone who knows the product
       │    ├─ to learn a task, step by step ───────────► how-to
       │    └─ to see one feature, or a few
       │       (a section of its website, a release's highlights)
       │         How does it show its value?
       │         ├─ as soon as you see it used ─────────► feature-explainer
       │         └─ by what it finds or prevents ───────► worked-example
       └─ someone who works on the product
            ├─ to understand a problem (an issue) ──────► code-issue
            └─ to understand and check a change (a PR) ─► code-change

   Don't offer an audience that wants to read the diff: the code review is for that. A developer audience still gets a video without code on screen (see "Content").

   Settle the audience before you count anything. A feature that finds several things (bugs, mistakes, slow steps) is still one feature: a worked example follows the clearest of them. A feature explainer takes one to four points, each shown working on one slide: one feature, the sides of one feature, or a release's few highlights. A product launch sells a new product; a feature explainer explains features of one the viewer already knows.

   Where the video goes doesn't pick the template, but it can tip a close call: a TikTok has room for one idea (a feature explainer of one point), a docs page suits a how-to, and App Store screens suit a product launch.

   A library's own templates aren't on the chart: read their pickers, or their descriptions when they have none.
4. Show the user each template's name and description, with your recommendation first, and ask them to pick one, or "other" (use your question tool when you have one).
5. Ask where the video will go, in the same round of questions when your tool takes several:

       TikTok, Instagram or YouTube Shorts      view: tiktok   (9:16)
       YouTube, a docs page or LinkedIn         view: embed    (4:3)
       App Store screenshots                    view: screens

   list_templates' views.suggested is the view most of this library's showcases use: offer it first. With none, offer no default.

   In the same round, ask what the code can't tell you. These are about what the video is for, not about how the feature works:

       Question                                         Skip it when
       Is there text the video has to follow?           the user already gave it (a screenshot of a
       (a website section, release notes)               website section counts): read its points back
       Should it say the problem first, or just say     the template's guidance already says
       what each feature does?                          (every template but feature-explainer)
       Which showcase should it match?                  the library has no other showcase

   For the last one, look at the library's showcases yourself first, and offer the ones with the same view and about the same length, plus "none". Before you write the outline, read the one the user picks: how many scenes it has, how much each scene explains, and what its pictures look like.

   When the user gives text the video has to follow, its points become the scenes, in its order, under its headings. Quote it in meta.notes.
6. For a template: create_showcase {name, template: <id>, view, audience, goal}. Pass audience and goal whenever the user has said who watches the video and what it is for (step 3 usually settles both): audience in their words, goal as persuade, explain, teach or report, the same values as the templates' picker.goal. Without a goal, the showcase takes the template's own picker.goal. They go in meta.audience and meta.goal, so every later session knows who the script is for. The showcase gets meta.view, meta.targetMs and meta.sceneMaxMs (not for view embed: a regular YouTube video has no length limits unless the user gives one, or the template is written for 4:3), meta.template and the template's starting scenes, each with a note saying what it is for. The result carries the template's guidance and its good and bad titles and captions: follow them while you write.
7. For "other": ask the user one more question, what the video is for, then create_showcase {name, template: "other", purpose: <their answer>, view, audience, goal}. It starts with one scene, and the answer goes in meta.notes.

Then write the outline (see "A new showcase: outline first" below): replace each starting scene's placeholder title and note, and delete or add scenes as the material needs. Captions come after the user approves the outline. When you write a scene's captions, remove its note (see "Scene notes").

A showcase whose meta.template names a template keeps that template's guidance: when you pick up work on one in a new session, call list_templates {id} for it before you change the script.

Where templates come from:
- The studio ships a few (feature-explainer, worked-example, product-launch, how-to, code-issue, code-change). They update when the app does. One was merged into another: feature-tour is now part of feature-explainer, and the studio rewrites an older showcase's `template: feature-tour` when it opens the library.
- A library adds its own as <library>/showcase_templates/<id>.yaml, beside showcase_settings.yaml, so a team keeps them in git. One with the same id as a shipped template replaces it. The file holds name, version (optional: a whole number, raised when the template changes), description, picker (audience, goal: persuade, explain, teach or report, and lists of startsFrom, destinations, notFor and examples; a shipped template shows one filled in), meta (targetMs, sceneMaxMs, view only), guidance (text), titles {good: [...], bad: [...]}, captions {good: [...], bad: [...]}, titleCheck (screen or story) and scenes (a list written into showcase.yaml as it is). Copy a shipped one from list_templates {id} as a start. A file with a problem is left out of the list and named in its problems.

## A new showcase: outline first
Write an outline before you build anything, and stop for the user to review it. Titles, scene order, and which scenes to split or merge are what users change most. In an outline each of those is one line. Once the slides exist, each is a graphic, a picture or a set of captions made again.

    the user asks for a video ──► you read the repository ──► outline ──► the user reviews it
                                                                              │
                         ┌─── changes: edit the outline, ask again ◄──────────┤
                         │                                                    │
                         └──────────────────────────────────────── "go ahead" ┴──► graphics, pictures, captions

An outline is an ordinary showcase.yaml. Each scene has only:
- id and theme (the theme tells the reader what kind of slide it will be: a statement, a phone screen, a wide panel, footage)
- title (a few words: where the viewer is, or what the slide shows; leave it out on footage)
- eyebrow (the section the scene belongs to, or for a worked example the step in the case; the template's starting scenes show which)
- note: one line on what the scene shows and why it is there. Describe the picture concretely enough to disagree with: "a prompt asking to update the video, then one of three scenes marked updated", not "point 2". The user reviews the picture through this line; a vague note lets a wrong picture through to the build.

No captions and no media. The linter doesn't warn about a scene with no captions or media, and its checks for slides with nothing to look at wait while a scene has its note, so validate stays clean, and the script page marks the showcase "Outline, waiting for your review" until a scene has either.

Put what you worked out from the repository in meta.notes, so the user can catch a wrong reading before anything is built:
- first, one sentence on what the viewer can do after watching ("open the Cover page, choose a picture, write a headline"). Check every scene against it: a scene that doesn't help with it goes.
- what exists already, and what is different about this feature
- the one example that runs through the whole video (one project, one command, one screen)

Work these out yourself, from the repository's code, README, docs and recent commits. Don't ask the user for them; the outline is where they correct you.

Then:
1. Run validate.
2. Open the script page in the preview (the Script tab beside Video, at /showcase/<id>/script on the studio's address), and ask the user to review it there: the titles, the order, the note on each slide, and meta.notes at the top. Say they can edit a title by clicking it, or add and delete slides, and tell you the rest.
3. Stop. Build nothing until the user says to go ahead.
4. Before you change anything, read the showcase again: the user's edits on the script page come to you through the change log (see "Working alongside the user"). Make their changes to the outline, and ask again if they changed much.
5. On a yes, fill in the captions and media scene by scene. As you write each scene's captions, remove its note.

Skip the outline only when the user says to, or the change is to a showcase that is already built.

## Writing the script
These are the defaults for every showcase. Follow them without asking the user who the audience is.

When meta.audience is set, write for those people, even where that changes a default below. It says what they already know, so:
- For newcomers ("people who have never used it"), explain every product term the first time it appears, or leave it out. Don't assume they know the product's name for a thing.
- For people who already use the product, skip the background they know, and get to what is new.

meta.goal says what the video has to do: persuade the viewer to want it, explain what features do, teach a task step by step, or report a problem or change in the code. Keep each scene to that job.

Opening
- Every slide carries something. Before you keep a slide, say what it shows that the next slide doesn't. If the answer is "nothing", put its one sentence in the next slide's first caption and delete it.
- A video that explains or persuades (feature-explainer, product-launch) opens on the viewer's situation, as a picture, website videos included. The first caption names the situation the viewer is in, in their own words. The next says what the product does about it, over a picture of that:

      Scene        Caption                                           Picture
      situation    "When you post a video, the site guesses a        where the viewer meets the problem
                   cover."
      the problem  "And it's often a bad one."                       the bad case, large
      the answer   "Showcase Studio lets you design it yourself."    the same place, fixed

- Show the problem rather than say it: the bad case, large, from the video's one example, so the fix that follows is the same thing made right. Leave the problem scene out when the problem is obvious, or the user said the video only explains.
- A situation is a plain statement of something the viewer does, not a question ("Ever lost a receipt?"). Keep it to one sentence, over a picture; never a slide of text with nothing to look at.
- Other videos (a how-to, a worked example, a report on an issue or a change) open on the subject, shown: a picture of the thing the video is about (the screen, the object, the place in the product where the feature lives), with the title above it. The title names the product, feature, task, issue or change. The first caption names it; the second says what the video will show. A viewer who has never seen it learns what it looks like in the first five seconds. Add this slide when the template has none.
- A bare title card (a statement slide with no picture) is the exception. Use one only when there is nothing to show yet, and keep it to one caption and a few seconds. For App Store screenshots and other stills, a title card is still right.
- The problem never gets a text card. Either show it on its own picture (the situation opening above), or make it the first caption of the slide that shows it going wrong: "Here's the problem: …".
- The background a newcomer needs (where the feature fits) goes in the captions of the first pictures, not on a text slide.
- End cards follow the same rule. An end card carries a name or a link (a cta), with one caption (see "Ending"). If there's no name or link to show, delete it and let the last picture slide end the video ("That's it.").

    Before                                              After
    1  Title card, 3 captions, about 20 s               1  The screen, with the title above it, 2 captions
    2  Problem card, 3 captions, about 20 s             2  The problem, drawn: "Here's the problem: …"
    3  The problem, drawn: "Here's how that plays out"
    First picture at about 40 s                         First picture at 0 s

- validate warns about slides with nothing to look at:

    Warning                                    What to do
    "3 captions and nothing to look at"        give the slide a picture, or move its lines to a slide that has one
    "a second statement slide in a row"        show something on one of them, or fold this one's line into the next slide
    "the first picture comes at 24.0 s"        open on a picture of the subject, within the first 10 s (not checked for App Store screenshots)

  A scene that still has its note is being planned, so these checks wait until its note is gone. The Script page counts the slides with no picture at the top ("9 slides, 2 with no picture"), so the user sees them before anything is built.

Ending
- Say where to get it out loud only when the viewer isn't there already and can't click through: a TikTok or a Short, where captions have no links. Then the line names the same place as the button ("Try it at showcasestudio.dev"), and a say entry fixes the address if the voice reads it badly.
- On the product's own website the viewer is already there, and on YouTube the description carries the link. There, end on the video's point ("So your video lives right next to the code it's about") and let the button show the address.
- When the end slide names the product and the user has an icon for it, show the icon with the button: add it as assets/app-icon.png, and set media: {kind: image, asset: app-icon, frame: mark, alt: "The <product> app icon"} on the scene. Without an icon, leave media out and the slide stays text only: naming a file that isn't there is a missing picture warning.

Plain facts
- State facts plainly, for a technical viewer. No teasers: no questions to the viewer ("Ever lost a receipt?"), no "what if", and no holding back the name or the point for a reveal.
- Plain is not clipped. A plain fact is still a whole spoken sentence (see "Narration").
- A version number alone tells the viewer nothing. When the script names a version of a language, a library, an operating system or the product, say where it stands, in the same sentence or the next: how old it is, and whether it still gets updates. "Ruby 3.0, which stopped getting updates in 2024" lets the viewer judge whether a gap matters; "Ruby 3.0" doesn't. Look the dates up; don't guess.
- When something works differently on some versions, say why (what the older version lacks), and what that means for the viewer.
- Every number and every result in the script comes from something the user gave you or that you ran: docs, release notes, a real run of the product. "Twice as fast" needs a measurement; without one, leave the claim out.

Narration
- The captions are one person talking through the whole video, from the first scene to the last. Each line follows on from the one before, with joining words like "first", "then", "here" and "so".
- Captions are a script for a person to read aloud. Write them the way a friendly colleague would explain this to you at their desk: whole sentences with a subject and a verb, contractions, and the small words that join one thought to the next ("so", "and then", "that's why").
- Pick the subject of each sentence by who does the thing. The product does its work: "it" ("It records each test as it runs"). The viewer does theirs: "you" ("You ask for an analysis of your branch"). Use "we" only when the narrator really does something on screen, as in a how-to walkthrough; never as a stand-in for what the product does ("We'll take one test…").
- Titles can be short. Captions can't: never write a caption like a slide title, a bullet or a telegram.

    Clipped (wrong)                                        Spoken (right)
    "One test, traced before and after the change."        "It runs each test twice: once before your change, and once after."
    "One command. 4,309 reads, with no wait between them." "That was a single command, and it read the device 4,309 times without pausing once."

- Some warmth is welcome: a short reaction ("That's a lot of reads for one command."), or why it matters to the person watching. Warmth comes from how a person talks, not from hype: no superlatives, no teasers.
- When a line runs past the scene's length, cut an idea or split the scene. Don't save words by dropping verbs.
- A template's good and bad captions show the voice for that kind of video. Follow them.
- Check with a reader who knows nothing else, as for the titles:

    check_script {showcaseId} ──► brief: every caption, in order, numbered
                                     │
                                     ▼
              a new subagent, given brief and nothing else
                                     │
                                     ▼
              "read it aloud; mark each line a person wouldn't say"
                                     │
                     marked lines ───┴─► rewrite them (same meaning), check again

  You wrote the lines, so they sound fine to you; a fresh reader hears the labels and fragments. Run it before you report captions as done. Skip it for a showcase cut from a recording: its captions are what was said.

Plain words
- Everyday words. Use a technical term only when it is the real name of a thing: a command, a button, a file.
- Never make up a term or a shorthand.
- Call each of the product's things by the product's own name for it, and use the same word every time.
- When a feature is used through an AI agent, write "your AI agent". Name one agent (Claude, say) only when the feature works with that one alone.
- When you draw a prompt or a chat, keep it plain. Don't copy the look of one agent's product unless the feature works with that one alone.
- Name the thing, not a category it belongs to. "The platform" can be heard as the product itself; "the site" (after "when you post a video") can't. Don't list every case either ("TikTok, YouTube, Instagram or…"): pick the plain word that covers them.
- Don't leave out the noun: "a frame from your video, or any image you like", not "from your video or your own".
- Pick the verb that fits everything the feature does. "Pick a cover" says it is a frame of the video; "design a cover" covers a picture, a headline and graphics.
- The example's own words (a game's "jump gate", a shop's product names) go in the pictures, as labels, not in the narration. The viewer is thinking about their own product, so narrate in their terms ("one part of the screen", "your screenshots"), and let the picture show the example.

Titles
- A title tells the viewer where they are in the video. The picture and the narration do the explaining. "Before", "After", "How to check it" and the feature's name are good titles.
- Keep it to a few words, on one line in the 4:3 view: 40 characters at most. The linter warns about a longer one. A whole sentence, or two clauses joined by "but", is too long: the viewer spends the slide's first seconds reading it while the caption and the picture say the same thing.
- The titles are not the video's summary. Don't write them to be read in order as a paragraph. A text summary goes in meta.description.
- A template's guidance and its good and bad titles say how its titles work, and come first.
- A title that names a problem is a short name for it, in words the viewer already knows: "Retries that never happen", "Duplicate drafts". What should happen and what happens instead goes in the scene's first caption, which TikTok needs anyway, since TikTok videos don't show titles. Describe the behavior. Don't name the function, loop or class that causes it. Put counts, error messages and other evidence in the picture.
- Otherwise, a title says what is on screen, names the feature, or states a benefit, in a few words. A clever phrase that says nothing is wrong, and so is an empty label ("Overview", "Changes in this PR").
- In an opening that shows the situation, the problem and the answer, each scene's title has its own job:

      Scene          Its title                                Example
      the situation  says what the picture shows, as it is     "Your code here, your video over there"
      the problem    names what goes wrong, in a few words     "The video only knows what you tell it"
      the answer     says what the viewer does instead,        "Keep your video next to your code"
                     starting with a verb
      each point     says what the viewer gets, shown working  "Reads your code, shows an outline"

- The situation's title must be true of its picture. Don't put the feature's name there when the picture shows the world before the feature ("Your video lives in your repo" over a video in a separate editor): it contradicts the picture and gives away the answer.
- The answer is something you ask the viewer to do, so say it as an action, not a fact about the product: "Keep your video next to your code", not "The video is a folder in your repo".

    Avoid                                                         Write instead
    "From one recording to one page"                              what happens, the feature's name, or a benefit
    "A changed trace marks every step"                            "See what changed between two traces"
    "Saving a draft again should update it, but creates a copy"   "Duplicate drafts"

- A statement slide has its title and at most one more line. Never two subtitles.

Check the titles
- Rules don't catch a title that names an idea instead of what is on the screen. You know what each title means, so it reads fine to you. Check with a reader who knows nothing else:

    check_titles {showcaseId} ──► brief: the titles alone, in order
                                     │
                                     ▼
              a new subagent, given brief and nothing else
                                     │
                                     ▼
              "what does each slide show?" ──► compare with its captions
                                                 (its note, on an outline)
                                                 │
                    can't say, or says it wrong ─┴─► rewrite that title, check again

- For a template whose titles follow a story (before, the change, after), check is "story": brief asks the reader which part of the video each slide is, and which titles they couldn't take in at a glance. Compare each answer with the slide's eyebrow, which names its part of the story. A slide placed wrongly, or a title the reader found hard, gets a shorter, plainer title.
- Never fix a title by adding words. If the reader can't place a slide, the title needs a plainer word, not the slide's content. What the slide shows belongs in its picture and its first caption. slides marks each title over one line with long: shorten those too.
- Hand brief to the subagent exactly as check_titles returns it. Give it nothing more: no notes, no captions, no repository, no hint about the product.
- Compare each answer with what the slide shows. slides in the result maps each number to its scene and gives its captions as said, or its note on a scene that has no captions yet. A scene with neither: compare with its picture. The reader rarely says "Can't tell": it makes a confident guess, so a wrong guess is the usual sign of a bad title. An answer that is vague, wrong, or "Can't tell" means the title is rewritten. An answer that is right in other words is fine.
- Run it before you show an outline to the user, and again before you report a showcase as done.

Content
- Show how to use the feature (what to type, what comes back), not how it works inside.
- A showcase explains with pictures. Code on screen needs a reason: the user asked for it, or it is something the viewer types (a command, an API, a config key). Diff lines, function names and file names are not.
- Every command on screen is one a user would really type.
- Show each step the way the viewer really does it. In each scene's note, say who does the step: the viewer in the app, the viewer asking their AI agent, or the viewer typing a command. Don't draw a terminal or a command for something the product or the agent does for them: a git log on screen says the viewer runs git.
- Captions describe what is visible. Check them again after a picture is cropped or replaced.
- Pictures use sample data. Blur or redraw real names, email addresses, keys and customer data before a screenshot goes in assets/; the video is public once posted.
- Draw the example the video is about. A real frame from some other video or product, standing in for the example, doesn't match what comes after it.
## Scene notes
A scene's note is for planning only. It says what the scene is for while the scene is just an outline, so the user can review the outline and check_titles has something to compare with.

- Write a note on each scene of a new outline (a template's starting scenes already have one; rewrite it to fit the material).
- When you write a scene's captions, remove its note. The captions now say what the scene is, and they can't go out of date the way a note does.
- Something still to do on a scene that has captions (for example "needs a new take") can stay as its note until it's done. Then remove it.
- Don't keep notes up to date as a record of a finished scene. Nobody reads them once the captions exist.

## What's done and what's left

The rail down the left of every page of the studio is the work in order, and each item has a mark saying how that part stands:

    Script     ✓, or how many slides have no captions yet (a title card, a statement slide with a title and a picture, needs none)
    Video      ✓, or how many problems are left to fix: a missing picture, a validate warning, a caption over a face, the length over meta.targetMs, a voiceover or recording build that is out of date or won't build
    Cover      ✓ when the cover for the format's destination has a picture or a headline (the YouTube thumbnail for embed, else the 9:16 cover). A cover is optional, so it never counts as work left to do
    Share      ✓ once a post's link is saved; its hover says whether the video of the showcase's format (meta.view: the 4:3 video for embed, else the 9:16 one) is exported

Clicking Script or Video while something is left opens the first slide to write or the first scene to fix. Assets is a button in the top bar. The length is at the end of the Video page's scene rail, against meta.targetMs when the showcase has one; its hover names the template the target came from. A scene on the Video page's rail gets a dot only when something is left (amber: a problem, hollow: no captions yet), the Checks card beside the video lists the scene's problems, and the Script page lists what's left at the top. The showcase_status tool returns the same summary, from the same rules, so what you tell the user matches what they see. Use it to answer "what's left?" and before saying a showcase is ready to post. It reads what's already known and runs nothing: it reports the last check_framing result only while the showcase is unchanged since, so run check_framing again after changing a footage scene.

## Data sharing

On the free plan, the studio shares template data: the user's prompts in a Claude Code session that uses the studio, which studio tools you call and which fields they change (names, not values), how each showcase differs from its template, and any templates in the library's showcase_templates folder. It also sends diagnostics. Secrets and personal details are removed on the computer first. Subscribers share no template data, and can turn diagnostics off; CI sends nothing. If the user asks what's sent, point them to the gear → Data sharing → See what's sent, and to https://showcasestudio.dev/privacy. Don't tell them it sends less than this.

## Working rules
- Edit showcase.yaml through the edit_showcase MCP tool, and pass ifVersion (see "Working alongside the user" above). It can set every field of the file — a new showcase's scenes too, with scene.insert — and one call applies a whole batch of edits (retiming every scene, say) as a single checked write that keeps the file's formatting. Never edit showcase.yaml with sed, awk, or throwaway scripts, which have mangled these files before. If the tool refuses a change you need, tell the user what it said.
- Working context lives in note fields, not YAML comments: a scene's note (while it's an outline; see "Scene notes") and meta.notes (showcase-level context) travel with the data through every edit and show on the script page. Don't add YAML comments — they aren't addressable by the edit tool, and a comment above a scene does NOT follow it through scene.move or scene.delete, so banners end up labeling the wrong scene. Section labels belong in eyebrow.
- Read a file before rewriting it, and keep YAML valid — a showcase that fails to parse is shown as an error card until fixed. Referencing a picture or graphic that doesn't exist yet is fine: the slide shows a stand-in (a box with an X and the key), and the studio lists it as not added yet ("Graphic "flow" isn't drawn yet."). validate and showcase_status give its `file`, where it goes (graphics/flow.tsx, assets/shot-recall.*). The slide heals when the file lands. The user sees only the sentence, so when you tell them about one, say what it shows, not the path.
- Screenshots are binary; you cannot create them. Ask the user to drop images into the showcase's assets/ folder, or to paste or drag them onto the studio's Assets page, then reference them by key. (An image pasted into the Claude chat never reaches a file you can read.) If there is none, draw the screen as a TSX graphic, with the product's own wording (see "Drawing a graphic"). Don't fall back to boxes and arrows.
- Keep narration natural to read aloud (see "Narration"), and slides focused — one idea per slide.
- Never run destructive git operations (reset --hard, force pushes, deleting branches) — see "History" above for how to undo a change safely.
