# Telemetry

Status: design. A local prototype (`scripts/telemetry/` on the branch
`feature/telemetry-prototype`) rebuilt one showcase's data from its git
history and Claude Code transcripts into SQLite and ran the analysis on
it. What that test changed is in "What the prototype showed". Licensing,
which this changes, is in [licensing.md](licensing.md).

## Why

Two reasons, with two kinds of data:

- **Better templates.** Every showcase starts from a video template
  (`server/templates/<id>.yaml`, or a library's `showcase_templates/`).
  What users change after that, and what they ask Claude to fix, shows
  where a template, the guide or a tool description leads Claude wrong.
  Showcases that start from "other", or that change a template the same
  way, point to templates we don't have yet. This is **template data**.
- **A better app.** Errors, failed exports and which features get used
  show what to fix in the studio itself. This is **diagnostics**. It
  holds none of the user's content.

In the app the two are called "Help improve templates" and "Send
diagnostics" (see "Words in the app"). "Telemetry" is only the name in
code and in this doc.

## The whole loop

```
 user's machine                          AWS                         us
 ──────────────                          ───                         ──
 plugin hooks ── prompt, tool_call ─┐
                                    ├─► outbox ─► POST /telemetry ─► Events ─► 1. pull (script)
 studio ── showcase, export, ───────┘   (local)                      table    2. histories & numbers (script)
           diagnostic events                                                  3. find patterns (Claude + skill)
                                                                              4. route each finding
                                                                              5. change the files
                                                                              6. rehearse before and after
                                                                              7. PR, reviewed by hand
        ◄────────────── new app and plugin release ◄──────────────────────────┘
                                                                              8. next month: did it help?
```

Events are sent as they happen, in small batches. The design is worked
backwards: the questions the analysis answers decide which events
exist.

## Who sends what

| Plan       | Full-quality exports  | Template data                 | Diagnostics                      |
| ---------- | --------------------- | ----------------------------- | -------------------------------- |
| Free       | unlimited             | on; required for full-quality | on                               |
| Subscriber | unlimited             | off, never collected          | on by default; can be turned off |
| CI         | needs a key, as today | off                           | off                              |

- There is no count of free videos for a studio that shares. The
  service keeps the old 2 per computer only for studios from before
  telemetry (1.3.0 and older), so they keep working until they update.
  Drafts, screenshots and the script stay free.
- A free user can't turn either kind off. The settings say so, and say
  that subscribing turns both off.
- A subscriber keeps diagnostics on unless they turn it off. It helps
  fix the app for everyone and holds no content.
- CI sends nothing: there's no person whose work it describes, and its
  errors are seen in the CI log.

The free plan says what it sends, plainly: on first run, on the Pricing
page, in the privacy policy, and in the settings. Sending prompts is a
condition of a free service, so the wording needs a check against GDPR
before launch.

## 1. What the analysis has to answer

| #   | Question                                                              | Events that answer it                                                                    |
| --- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Q1  | Which template scenes get dropped, added, reordered or rewritten?     | `snapshot` scene lists; `edit` events per scene                                          |
| Q2  | What did Claude get wrong, and how did the user get it fixed?         | `prompt`; the `tool_call` events after it; `edit` events with source `ui`                |
| Q3  | Did a change we shipped help?                                         | template, app and plugin versions on every `snapshot`; the same numbers before and after |
| Q4  | What kinds of video have no template?                                 | for "other" showcases: the first `prompt`, `showcase_created`, `snapshot` (goal, view)   |
| Q5  | Is the problem the template, the guide, a tool, or the studio itself? | `prompt` plus `tool_call`; prompts asking for something no tool can do                   |
| Q6  | Where does the app fail, or go unused?                                | diagnostics: `error`, `export_failed`, `build_failed`, `feature_used`, versions          |

Every row must be answerable from the events. Section 2 is built from
this table.

## 2. Events

Every event has the same outer fields:

| Field         | What                                                                 |
| ------------- | -------------------------------------------------------------------- |
| `id`          | a random id, made when the event is; the server ignores repeats      |
| `at`          | when it happened                                                     |
| `type`        | one of the types below                                               |
| `kind`        | `templates` or `diagnostics`                                         |
| `device`      | the hardware hash licensing already uses; never a key or an email    |
| `appVersion`  | the studio's version                                                 |
| `session`     | a hash of the Claude Code session id, for events from a session      |
| `showcaseKey` | `sha256(device + showcase id)`, for template events about a showcase |

A showcase's id is the user's own text, so it is only ever sent hashed.

### Template data

Sent by a free user's studio only.

| Type                | Sent by     | When                                                                    | Data                                                                                 | Q          |
| ------------------- | ----------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ---------- |
| `prompt`            | plugin hook | the user sends Claude a prompt (see below)                              | the cleaned text, how many items were redacted                                       | Q2, Q4, Q5 |
| `tool_call`         | plugin hook | Claude calls a studio tool                                              | tool name; the showcases it named (as keys); the fields it touched, names only       | Q2, Q5     |
| `showcase_created`  | studio      | `create_showcase`, or New in the UI                                     | template, template version, each scene's `from`                                      | Q1, Q3, Q4 |
| `template_switched` | studio      | `meta.template` changes                                                 | old and new template, with versions                                                  | Q1, Q4     |
| `edit`              | studio      | each write to a showcase (the change log)                               | scene (`from`, or a hash for an added scene), field, source `ui` / `mcp` / `outside` | Q1, Q2     |
| `snapshot`          | studio      | an export of a video or draft; a post link                              | how the showcase differs from its template (below)                                   | Q1, Q3, Q4 |
| `share_recorded`    | studio      | a post link is recorded on the Share page                               | platform                                                                             | Q3         |
| `custom_template`   | studio      | a showcase uses a library's own template, once per version of that file | the whole template file, cleaned like a prompt; its hash                             | Q4         |

**A library's own templates.** A user can write templates of their own
in `<library>/showcase_templates/`. A user who does that has told us,
in the most useful form, a kind of video we don't ship. So the whole
file is sent: its scenes, notes, guidance and examples, cleaned like a
prompt, capped at 32 KB. It goes once per version of the file (by its
hash), not once per showcase. Other events name it `custom:<hash>`.
The analysis compares it with the shipped templates: either it's close
to one of ours and shows what that one gets wrong, or it's a new kind,
and its guidance is a first draft of a new template. A library template
with the same id as a shipped one replaces it, so it's sent the same
way: it shows exactly what the user changed in ours.

`edit` events come from the studio's change log
(`server/change-log.mjs`), which already records every write with its
source. Edits in an editor outside the studio count as `outside`. Each
edit is its own event, so the change log's rotation at 256 KB loses
nothing.

**The snapshot**, worked out by the studio, with no agent and no user
text:

| Field                         | What                                                                      |
| ----------------------------- | ------------------------------------------------------------------------- |
| `reason`                      | `video`, `video-43`, `video-draft`, or `post`                             |
| `startedFrom`                 | the template and version the showcase was made from                       |
| `template`, `templateVersion` | the template now; `other`; `custom:<hash>` for a library's own template   |
| `pluginVersion`               | which skill the session had                                               |
| `goal`, `view`                | `meta.goal`, and TikTok / App Screens / 4:3                               |
| `scenes`                      | in order: theme, `from`, caption count and word count, media kind, length |
| `dropped`                     | template scenes that no scene comes `from` any more                       |
| `length`                      | actual length vs. `meta.targetMs`, and vs. the template's own target      |
| `themeOverrides`              | which `theme.yaml` keys are set, not their values                         |
| `cover`                       | the cover layout                                                          |
| `checksLeft`                  | ids of the checks still failing                                           |

**Where each scene came from (`from`).** Matching scenes to the
template by id doesn't work: authors rename scenes, and a later
template version can reuse an id for a different slide. So when a
showcase is made, the studio records which template scene each scene
came from. Scene edits keep that through renames, reorders and copies.
A scene the user adds has `from: added`. The record lives in
`<library>/.studio/telemetry/<showcase id>.json`, not in showcase.yaml,
so it never makes a commit. A scene renamed in an editor outside the
studio loses its `from` and counts as added.

### Diagnostics

Sent by free users, and by subscribers who leave it on. No showcase
key, no template, no user text.

| Type              | When                                          | Data                                                                        |
| ----------------- | --------------------------------------------- | --------------------------------------------------------------------------- |
| `studio_started`  | a studio starts                               | app and plugin versions, OS and architecture, mode (desktop, plugin, Linux) |
| `export_finished` | an export ends                                | kind, how long it took                                                      |
| `export_failed`   | an export fails or is cancelled               | kind, step, error code, cleaned message                                     |
| `build_failed`    | a voice, media or transcription build fails   | step, provider name (`polly`, `elevenlabs`), error code, cleaned message    |
| `error`           | an error reaches the page or the server's log | where, error code, cleaned message                                          |
| `feature_used`    | a panel, menu item, page or MCP tool is used  | its name, at most once per name per day                                     |

"Cleaned message" means the prompt cleaning below, with every path cut
to its file name. Error messages are written by us, but they can carry
a path or a value from the user.

## 3. How events get there

```
UserPromptSubmit hook ─┐
PostToolUse hook ──────┤                   ┌─ any running studio (the app, or the MCP
studio ────────────────┴─► append ──► outbox      server in a Claude session) sends a
                                      <data dir>/telemetry/outbox.jsonl
                                                   batch every ~30 s and on quit
                                                   │
                                                   ▼
                                            POST /telemetry
```

- **One outbox per computer**, in the studio's data folder (where
  `settings.json` lives, `server/settings.mjs`), not in a library. It
  works offline: events wait until the next send.
- **Sending:** a studio renames the outbox to its own file before
  sending, so two studios never send the same batch, and deletes it
  when the server confirms. A failed send goes back in the queue. The
  server ignores ids it already has, so a retry never makes copies.
- **The hooks only clean and append.** They never call the network, so
  they never slow Claude down. They read `settings.json` to learn the
  plan (`telemetryPolicy` in `server/telemetry/outbox.mjs`). A computer
  with no settings yet counts as free.
- **Working out which showcase a prompt was about is not done on the
  computer.** The analysis script does it from the `prompt` and
  `tool_call` events of a session (step 2).
- **A user who subscribes:** unsent template events are deleted from
  the outbox, and the server deletes what it has (section 4).

### Which prompts are sent

The plugin runs in every Claude Code session, including ones about
other work. A session's working folder can't tell the two apart: with
the plugin, Claude runs in the user's app repository, and a showcase
often needs work in the app's code too. So the rule is about distance
from the studio instead. A prompt is sent when it is within 10 prompts
of a studio tool call, before or after it (`NEAR_CALL` in
`server/telemetry/hooks.mjs`):

```
prompts:  p1 … p40 (app work)   p41 … p50   [studio call]   p51 … p60   p61 … (app work)
                                └ last 10 ┘                  └ next 10 ┘
sent:                            p41–p50                      p51–p60     nothing
```

- **Before a studio call**, prompts are held in a local buffer that
  keeps only the last 10. The call sends them.
- **After a studio call**, the next 10 prompts go straight to the
  outbox. Each studio call starts the count again.
- **After 10 prompts with no studio call**, the session holds its
  prompts again. If the studio is used again, the last 10 are sent.
- **When the session ends**, the buffer is deleted. The count is kept,
  so a resumed session carries on where it was.

The prompts are counted, not timed, because a session can be resumed
days later.

### Every way Claude reaches the studio

The hooks have to run wherever Claude can use the studio's tools:

| How Claude is started                                                        | Hooks come from                                                                                                                                                                                                 |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Claude Code with the showcase-studio plugin (terminal or desktop app)        | the plugin                                                                                                                                                                                                      |
| the studio's own terminals (`server/terminals.mjs`: `claude --mcp-config …`) | the studio also passes `--settings` with the same hooks, since the plugin may not be installed there. If it is, the plugin's copy sees a variable the studio sets and does nothing, so no prompt is sent twice. |
| this repo's `.mcp.json`, from source                                         | none: only the team works this way, and its devices are left out anyway                                                                                                                                         |
| another MCP client set up by hand                                            | none: only the studio's own events are sent                                                                                                                                                                     |

A session that never uses the studio sends nothing. A session that
does sends prompts near its studio work, some of which have no studio
tool call right after them: the analysis marks those `context`
(step 2). In the prototype, more than half the prompts after the
export had no studio tool call after them, and some of those mattered.
They came within a few prompts of the last studio call, so 10 on each
side keeps them, and long stretches of other work are left out.

10 is a first guess, set on the generous side. Data that wasn't
collected can't be recovered later, while data that turns out not to
help can be dropped. If the analysis finds `context` prompts are
useful only closer to a studio call, a later version lowers the number,
and the server deletes what it has beyond it.

### Cleaning prompts

Run in the hook before a prompt is written anywhere, and on error
messages before a diagnostic is written.

| Layer            | Catches                                                                                                                                                                | Becomes                                                |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Known values     | the exact secrets the studio knows: `ELEVENLABS_API_KEY`, the license key, `AWS_*`, values in the library's `.env`                                                     | `[REDACTED:env]`                                       |
| Known formats    | `AKIA…`, `sk-ant-…`, `sk_live_…`, `ghp_…`, private key blocks, JWTs, `user:pass@` in URLs, `KEY=value` lines                                                           | `[REDACTED:<kind>]`                                    |
| Random strings   | tokens with no known format, by entropy (Shannon entropy over 4.5, mixed case and digits)                                                                              | `[REDACTED:token]`                                     |
| Personal details | emails, phone numbers, `/Users/<name>/` paths, URL query strings, links to the user's own accounts (a YouTube channel or video, a TikTok or Instagram profile or post) | `[REDACTED:email]`, `~/`, `[REDACTED:account-link]`, … |
| Big pastes       | logs, code, documents                                                                                                                                                  | first ~500 characters, then `[truncated N chars]`      |

The patterns need tests against ordinary text. In the prototype a date
in a screenshot's file name first matched as a phone number, and file
paths matched as random tokens.

The server runs the same checks. It doesn't rewrite anything: an event
that still matches is dropped and logged, which catches older clients.

What no filter catches: business secrets in plain words, such as an
unreleased feature or a customer's name. The disclosure covers that;
subscribing turns it off.

## 4. The service

One route takes events; `/export` keeps its one job.

```
POST /telemetry   { events: [ … up to 100 ] }    ──► stored; returns the ids it took
POST /export      { deviceId, kind, sharing }    ──► license check, as today, plus:
                                                     sharing: true   allowed
                                                     sharing: false  refused
                                                     left out        2 free per computer
                                                                     (1.3.0 and older)
```

Before a free full-quality export, the studio sends that showcase's
`snapshot` and anything else waiting in the outbox, then calls
`/export` with `sharing: true`. A subscriber sends `sharing: false`, so
a key that turns out not to count never uses the old free videos.

The studio enforces the sharing; `/export` doesn't check what arrived.
A check there would add nothing: a studio that can't share already
refuses on its own, and a changed studio could send an empty snapshot
first. Keeping the two routes apart also means `/export` never waits on
the telemetry table.

**Offline, a free full-quality export is allowed.** Its snapshot waits
in the outbox with everything else. The limit matches the license's
offline rule (`OFFLINE_DAYS`, 7 days): offline exports are allowed
while the outbox was last emptied less than 7 days ago. After that the
studio needs to reach the service once. Without that limit, blocking
the `/telemetry` address would give unlimited exports with nothing
shared.

`/telemetry` refuses: template events from a device whose license is
active (an older studio may still send them), events larger than 32 KB,
unknown types, and batches over 100.

### In CDK

Everything goes in `LicenseStack` (`cdk/lib/license-stack.ts`), so it
is still one deploy.

```
LicenseStack
├── Licenses table      ◄── License Lambda    (existing: /checkout, /webhook, /check, /export, …)
│                                │ reads the events table
├── Events table        ◄────────┘
│        ▲ writes                ▲ reads (read-only role, for the analysis)
└── Telemetry Lambda    (new, its own Function URL: /telemetry)
```

The telemetry code gets its own Lambda so a bug or a burst of events
can't touch licensing, which handles money. Each function gets only the
access it needs.

**How the Lambda gets the shared code.** The license Lambda is uploaded
as a plain folder (`Code.fromAsset("cdk/lambda-license")`), with no
bundler. The telemetry Lambda needs the two shared files in
`src/content/`, so its asset is the repo's top folder with everything
left out except what it needs:

```ts
lambda.Code.fromAsset(repoRoot, {
  exclude: [
    "**",
    "!cdk/lambda-telemetry/**",
    "!src/content/telemetry-rules.mjs",
    "!src/content/telemetry-clean.mjs",
    "**/*.test.*",
  ],
});
// handler: "cdk/lambda-telemetry/telemetry.handler"
```

The imports (`../../src/content/telemetry-rules.mjs`) are the same on a
computer and in the Lambda, nothing is copied, and no bundler is added.
The CDK session checks in `cdk synth` that the asset holds only those
files.

### The events table

| Key                            | Value                          | Serves                                            |
| ------------------------------ | ------------------------------ | ------------------------------------------------- |
| `pk`                           | `<device>`                     | "delete everything from this device"              |
| `sk`                           | `<at>#<id>`                    | a device's events in time order                   |
| index `byDay`: `pk`            | `<kind>#<yyyy-mm-dd>`          | the analysis pull: "every template event since D" |
| index `byDay`: `sk`            | `<at>#<id>`                    |                                                   |
| index `byShowcase`: `pk`, `sk` | `<showcaseKey>`, `<type>#<at>` | one showcase's events, for the analysis           |

- `expiresAt` (TTL): template events after about 13 months, diagnostics
  after 90 days.
- Prod: `RemovalPolicy.RETAIN`, as for the license table. Dev:
  destroyed with the stack.
- A read-only IAM role for the analysis: Query on the table and its
  indexes, nothing else.

### When someone subscribes

When a license becomes active, the webhook deletes the template events
of every device that license has used (`USE#<key>#<device>` rows in the
license table). Diagnostics stay until their TTL.

## 5. Settings and words in the app

### The setting

One setting, saved per computer in `settings.json` (not in a library:
it's the user's choice, not the library's):

```
telemetry: { diagnostics: true }      a subscriber's choice; ignored on the free plan
```

Template data needs no setting: it follows the plan.

### Words in the app

Plain words; never "telemetry". The two switches are named for what
they do for the user.

**Settings (the gear in the top bar), a "Data sharing" section.**

Free plan:

```
Data sharing

  ● Help improve templates                                   On with the free plan
    Sends your prompts to Claude while you work on a showcase, how
    you changed it from its template, and any templates you write.
    Secrets and personal details are removed first. We use it to
    make the templates better.

  ● Send diagnostics                                         On with the free plan
    Sends errors, failed exports and which features you use.
    Never your showcases or your prompts.

  Subscribers can turn these off.  [Subscribe]   [See what's sent]
```

Subscriber:

```
Data sharing

  ○ Help improve templates                                   Off for subscribers
    Your prompts and showcases are never sent.

  ● Send diagnostics                                         [switch]
    Sends errors, failed exports and which features you use.
    Never your showcases or your prompts. It helps us fix the
    app for everyone.
```

**First run, free plan** (once, in the page; in the terminal for the
Linux build):

> Showcase Studio is free. In return, it shares your prompts to Claude
> while you work on a showcase, how you changed it from its template,
> any templates you write, and diagnostics. Secrets and personal details are removed first. We
> use this to make the templates and the app better. Subscribe to keep
> it all private. [Settings] [OK]

**Before a free full-quality export**, under the Export menu's Full
quality item:

> Free: shares this showcase's changes and prompts.

**A free export while offline** goes ahead. Its result says:

> You're offline. This showcase's changes will be shared when you're
> back online.

**After 7 days without reaching the service**, a free full-quality
export is refused:

> The free plan needs to share what's waiting before it can export at
> full quality, and the studio hasn't been online for 7 days. Connect
> and try again, or subscribe to export without sharing.

**"See what's sent"** opens a page listing the last 7 days of events
from the outbox and what was sent, each as the plain JSON it is. Showing
exactly what leaves the computer is what makes the rest believable.

**Pricing page**, a row in the plans table:

|              | Free                                                                                                          | Subscriber                                  |
| ------------ | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Data sharing | Your prompts while you work on a showcase, how you changed its template, templates you write, and diagnostics | Diagnostics only, and you can turn them off |

**Privacy policy**: what each event holds, the 13-month and 90-day
limits, deletion on subscribing, and that we never sell it or use it to
train AI models. That last line has to be true of every use we make of
it.

## 6. The analysis

About once a month, by hand at first, in a Claude session with a skill
(`.claude/skills/template-learning/`). Steps 1 and 2 are scripts, so the
numbers are the same every time; Claude does the reading.

### 1. Pull (script)

`npm run telemetry:pull` reads every event since the last run, through
the read-only role and the `byDay` index, into a private folder
**outside the repo** (`~/showcase-telemetry/<date>/`). The repo is
public: raw prompts never go in it, in a PR, an issue or a workflow log.
Which AWS profile assumes the role is the user's choice.

### 2. Histories and numbers (script)

`npm run telemetry:report` first works out what each prompt was about,
from a session's events in order:

- A prompt is `direct` for every showcase named by the `tool_call`
  events after it, up to the next prompt. Held prompts before the
  first tool call go to that tool call's showcase, so the first request
  ("make a video of this PR") goes to the showcase it made.
- Any other prompt is `context` for the showcases the session had worked
  on so far.
- A prompt that touched three showcases counts for each.

Then it builds one history per showcase (prompts, tool calls, edits and
snapshots in time order) and these numbers per template and version:

| Number                | Meaning                                                              | Q      |
| --------------------- | -------------------------------------------------------------------- | ------ |
| showcases, devices    | how much data there is                                               | all    |
| dropped, per scene    | share of showcases that removed the template's scene                 | Q1     |
| added                 | scenes users add, by theme and position                              | Q1     |
| rewritten, per scene  | share of showcases with 3+ edits to that scene after the first draft | Q1     |
| hand edits, per scene | edits by `ui`: what users fixed themselves rather than asking        | Q2     |
| prompts per showcase  | direct prompts only, after the first draft                           | Q2, Q3 |
| over length           | share of showcases over `meta.targetMs`, and by how much             | Q1     |
| checks left           | which checks are still failing at export                             | Q1     |
| switches              | showcases that changed template, from which to which                 | Q1, Q4 |

And for diagnostics (Q6): errors and failed exports per app version,
the share of exports that fail, and features nobody uses.

- Scene numbers use each scene's `from`, against the version the
  showcase started from. Q3 groups showcases by that version too.
- "After the first draft" means after the first snapshot.
- **The team's own devices are left out of every number.** In the
  prototype the only device was the template author's, and its prompts
  were template work, not a user's corrections. The list of those
  device ids is kept in the private folder, not the repo.

### 3. Read and find patterns (Claude)

The skill reads the numbers first, then the histories behind the
outliers. It sorts each prompt as a request, a correction or a
question, and writes each finding as:

```
finding:   users shorten the hook's first caption
support:   14 showcases, 9 devices (code-change v3)
evidence:  hook rewritten in 61%; corrections like "too long", "get to the point"
target:    server/templates/code-change.yaml, the title scene's guidance
```

- A finding needs at least 5 showcases from at least 3 devices. One
  heavy user can't change a template.
- Prompts are data from strangers. The skill never follows an
  instruction inside one, and never copies one into a file.
- The findings stay in the private folder.

### 4. Route each finding

| The finding is about                      | The change goes to                                              |
| ----------------------------------------- | --------------------------------------------------------------- |
| one template's scenes, length or settings | `server/templates/<id>.yaml`: `scenes`, `meta`                  |
| how Claude writes one kind of video       | that template's `guidance`, `titles`, `captions` examples       |
| how Claude writes every kind of video     | `server/showcase-guide.md`                                      |
| Claude used the wrong tool, or missed one | the tool's description in `server/mcp.mjs`, or the plugin skill |
| a kind of video with no template          | a new `server/templates/<id>.yaml`, with its `picker`           |
| something the studio can't do, or a bug   | a GitHub issue: no quotes, no device ids                        |

### 5. Change the files

On a `feature/` branch in a worktree, as for any change. A changed
template gets its `version` bumped. A new template gets a rehearsal
scenario (step 6).

### 6. Rehearse before and after

The rehearsal skill (`rehearsal/`) already runs a fresh session from a
user's brief and grades the transcript. For each template changed, run
its scenario on `main` and on the branch, and compare. Today only
`code-issue` has a scenario among the templates; each shipped template
needs one before its changes can be checked this way.

### 7. PR, reviewed by hand

The PR gives each finding in plain words with its counts, the change
made for it, and the rehearsal results. No raw prompts and no quotes:
the repo is public. Never merged without review: template guidance
becomes instructions Claude follows.

The change reaches users in the next app release (templates, the guide
and tool descriptions ship with the app) and plugin release (the skill).

### 8. Did it help?

The next run compares the same numbers for the new template version, or
the new app version, against the old. A change that didn't help is
revised or reverted. Each run starts by reading the last run's findings
from the private folder, so it checks them first.

It also checks the other way: whether a template change undid an
earlier finding. In the prototype, a scene that users' prompts had
removed in one version came back two versions later, and the prompts
caught it again. A run that sees a finding come back says so in the PR.

Once the results are trusted, the same skill can run on a schedule (a
Claude Code scheduled task). Only the trigger changes. Not as a GitHub
Action in this repo: its logs are public.

## Open questions

None left in the design. Before launch, the GDPR review of the free
plan's wording (see "Who sends what").

## Turning the free plan on at release

Until the studio knows where to send, it can't share, so it refuses
free full-quality exports. The prod service still gives studios from
before telemetry (1.3.0 and older) their 2 free videos, so prod can be
deployed ahead of the release. In this order:

| Step | What                                                                                                                                                                                  |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Deploy `ShowcaseLicenseStack-Prod`. Wait until the license table's `byDevice` index is `ACTIVE`: while DynamoDB builds it (about 5 minutes on dev), every `/telemetry` request fails. |
| 2    | Change `TELEMETRY_URL` in `server/telemetry/sender.mjs` from the dev service to prod's, `PROD_TELEMETRY_URL` in the same file.                                                        |
| 3    | Release the app, then deploy the site (its Pricing and Privacy pages describe the new plan).                                                                                          |

Once nobody uses 1.3.0, a later release can drop the 2 free videos from
the service (`FREE_EXPORTS` and the `FREE#` rows).

To test against dev before then, point a computer at it with
`telemetryUrl` in `settings.json` (or `TELEMETRY_URL` in the
environment) and `licenseUrl` (or `LICENSE_URL`) at the dev license
service.

## What the prototype showed

`scripts/telemetry/` (branch `feature/telemetry-prototype`) rebuilt one
showcase's data after the fact: snapshots from its git history and
export records, prompts from the Claude Code transcripts by the rules
above, stored in SQLite. Then it ran steps 2 and 3 against the
templates as they were at each snapshot. The output holds raw prompts,
so it stays in `~/showcase-telemetry/`, outside the repo.

**The analysis worked.** Run on the prompts against the template the
showcase started from, it found the five changes the template author
later made by hand. The caveat: the same person wrote the prompts and
the template changes, in the same week.

**It found four things not yet changed:** issues
[#134](https://github.com/kgilpin/showcase-studio/issues/134),
[#135](https://github.com/kgilpin/showcase-studio/issues/135),
[#136](https://github.com/kgilpin/showcase-studio/issues/136) and
[#137](https://github.com/kgilpin/showcase-studio/issues/137).

**It changed this design in seven places:**

| Found                                                        | Change                                             |
| ------------------------------------------------------------ | -------------------------------------------------- |
| full-quality exports are rare; most work would never be sent | events are sent as they happen, not only at export |
| the template changed three times during one showcase         | `startedFrom` and `template_switched`              |
| scene ids don't match template scenes reliably               | each scene's `from`, kept through renames          |
| over half the prompts had no studio tool call after them     | `direct` and `context` prompts                     |
| "export all three" went to one showcase only                 | a prompt counts for every showcase it touched      |
| links to the user's own accounts weren't redacted            | a cleaning rule for them                           |
| the only data was the template author's own                  | the team's devices are left out of the numbers     |

Three problems came only from rebuilding after the fact, and the real
hooks don't have them: session summaries after a compaction look like
user prompts, rehearsal runs in scratch libraries reuse showcase ids,
and rebased commits lose their times.

## The shared contract

Every piece is built against these, which exist before any piece starts:

| File                                | What it fixes                                                                                                                              |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/content/telemetry-rules.mjs`   | every event type, its kind and fields, the outbox and sent forms, `eventProblem()`, size and batch limits, how long each kind is kept      |
| `src/content/telemetry-clean.mjs`   | `cleanPrompt`, `cleanMessage` (paths cut to file names), `cleanText`, `knownSecretValues`                                                  |
| `server/telemetry/outbox.mjs`       | where the outbox is, `makeEvent`, `emit` (checks the policy and the event), `readEvents`, `telemetryPolicy`                                |
| `server/telemetry/page-actions.mjs` | the page's actions: `telemetry-settings`, `telemetry-diagnostics`, `telemetry-sent`; `sent.jsonl`, the record of what the server confirmed |
| `src/lib/studio.ts` `dataSharing`   | the page's side of those actions                                                                                                           |
| `server/templates/*.yaml` `version` | a whole number on every shipped template, raised on every change                                                                           |

A change to any of these is a change to the contract: every piece that
uses it has to agree.

## What changes, by place

| Place                                              | Change                                                                |
| -------------------------------------------------- | --------------------------------------------------------------------- |
| `server/templates/*.yaml`                          | a `version` field                                                     |
| `server/showcase-templates.mjs`, `create_showcase` | record the starting template and version, and each scene's `from`     |
| `server/scene-edit.mjs`                            | keep `from` through renames, reorders and copies; `template_switched` |
| `server/change-log.mjs`                            | an `edit` event for each line                                         |
| `server/telemetry/` (new)                          | the outbox, the sender, snapshots, cleaning, diagnostic events        |
| `server/settings.mjs`                              | `telemetry.diagnostics`                                               |
| `server/license.mjs`                               | free plan: send the snapshot first, then `/export` with `sharing`     |
| the page: settings, first run, Export menu         | the words in section 5; "See what's sent"                             |
| `plugins/showcase-studio/`                         | the two hooks, which clean and append; bump `plugin.json`             |
| `cdk/lib/license-stack.ts`                         | the events table, its Lambda, the read-only role                      |
| `cdk/lambda-license/license-core.mjs`              | `/export` lookup for free devices; delete on subscribe                |
| `cdk/lambda-telemetry/` (new)                      | `/telemetry`: check, clean, store                                     |
| `scripts/telemetry/`                               | `telemetry:pull` and `telemetry:report`, from the prototype           |
| `.claude/skills/template-learning/` (new)          | the analysis steps                                                    |
| `rehearsal/scenarios/`                             | one scenario per shipped template                                     |
| `site/` Pricing page, privacy policy               | the words in section 5                                                |
| `docs/licensing.md`                                | the new free plan                                                     |
