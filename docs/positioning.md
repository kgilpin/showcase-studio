# Positioning against online product-video services

How Showcase Studio compares to the subscription services that make
product videos in the cloud, with ngram as the main example. Written
2026-12-13. Competitor prices come from ngram's own pricing page on that
date; check it again before quoting a number in public.

## The short version

**Get more out of the Claude subscription you already pay for, instead of
paying AI fees to every vendor you use.**

That is the core of it. ngram and services like it run their own AI:
they write the script, generate the voice, make the avatar. They pass that
cost on as credits, charged by the second of video. Every tool like this
is one more AI bill on top of the Claude subscription the buyer already
has.

Showcase Studio doesn't resell AI. The thinking (the script, the scenes,
the graphics, the edits) is done by the user's own Claude Code, on the
subscription they already pay for. That is why the studio can be free.

There are two plans, and they make the same videos:

- **Free:** unlimited full-quality videos on the user's own computers. In
  return it sends us their prompts, template changes, templates they
  write, and diagnostics (docs/telemetry.md).
- **$9.50 a month:** the same, with prompts and template data kept
  private, and full-quality videos in CI.

Lead with $0, with nothing attached to the price. Don't set it against
privacy ("or $9.50 to keep your prompts private"): that raises a worry
where the reader is only comparing prices.

Present the sharing as what it is, a feature: the templates learn from
what people ask for, so every video starts further along. Talk about
good ideas being built in, not "fixes", which makes the product sound
broken. Explain
it in one place, "Templates that learn" on the Features page, with why
it's shared. Every item there is a feature; how the data is cleaned, kept
and listed is for the Privacy page. The comparison
pages give the benefit and link there. Other pages link or say nothing: a mention of
prompts with no explanation beside it only raises a worry. The Privacy
page, the Pricing page's Data sharing row, and the FAQ's "Does my code or
video leave my computer?" still have to say what is sent.

Don't say the app learns "by itself": we read the patterns and change
the templates.

```
ngram and similar                         Showcase Studio
─────────────────                         ───────────────
Claude subscription  $                    Claude subscription  $  (already paid)
+ ngram AI credits   $$  per second       + Showcase Studio    $0, or $9.50 flat
+ next tool's AI     $$                     (no AI fees: Claude does that part)
+ next tool's AI     $$
```

Everything else follows from that. Because the work happens in Claude
Code, it happens in the repo, so Claude can read the code and the video
lives beside it. It is made for short vertical videos (TikTok, Reels,
Shorts) and App Store screenshots.

```
            ngram and similar                     Showcase Studio
            ─────────────────                     ───────────────
Who         marketing, sales, CS teams            developers and technical product people
Starts from a URL, recording or doc               the code repo
Made in     their web app (cloud)                 Claude Code, on your computer
Lives in    their account                         showcases/ in your git repo
Updating    one video at a time, in their editor  Claude, across every video in showcases/
Voice       AI voices and avatars                 you (teleprompter), Polly or ElevenLabs
Shape       16:9 demo first                       9:16 short first, plus 4:3
AI          theirs, billed to you as credits      your Claude subscription
Pays        credits per second of video           free, unlimited; $9.50/month optional
```

## One-line position

> Showcase Studio makes product videos with the Claude subscription you
> already have. No second AI bill, no credits, no per-second meter. The
> studio is free, and its templates get better as people use them.

## Prices side by side

| Plan              | Price / month | What you get                                                             |
| ----------------- | ------------- | ------------------------------------------------------------------------ |
| ngram Free        | $0            | 1 video a month, up to 60 s, 720p, watermark, **no download**            |
| ngram Basic       | $29           | 300 s of video a month, **720p**                                         |
| ngram Premium     | $59           | 1,000 s a month (about 16 minutes), 1080p, 1 custom voice and avatar     |
| ngram Ultimate    | $299          | 5,000 s a month, 4K, up to 5 seats                                       |
| Showcase Free     | $0            | Unlimited full-quality exports, no watermark; the templates learn from it |
| Showcase Studio   | $9.50         | The same exports (1080×1920 and 1440×1080), prompts kept private, and CI |

ngram's annual billing is 20% less. Extra ngram credits cost $10–$40 per
1,000 (100 seconds of video).

Showcase Studio needs a Claude Code subscription. That isn't a catch to
hide in a footnote. It's the reason the price is what it is: the buyer
already pays for the AI, so we don't charge for it again. Say it up
front. The FAQ already says it runs on the user's Claude Code
subscription with no API key.

What the numbers mean for the buyer:

- **1080p for $0.** ngram's 1080p starts at $59. Ours is on the free plan,
  and keeping your prompts private is $9.50, less than a sixth of ngram's
  price.
- **No meter.** A 30-second TikTok redone five times is 150 seconds of
  ngram credits. In Showcase Studio, drafts are free and full exports are
  unlimited. Redoing a video costs nothing, which matters because short
  videos get redone a lot. Redoing a whole library is the same: ten
  45-second videos is 450 seconds, more than ngram Basic's whole month.
- **The free tier is real.** ngram's free plan can't download the file,
  and it stamps a watermark. Ours exports any number of finished
  videos, with no watermark.

## Where we win

1. **No second AI bill.** The script, the scenes, the graphics and every
   revision come from the user's own Claude Code. We don't mark up AI
   and pass it on as credits. A buyer who adds five AI tools this way
   pays for AI once.

2. **It starts from the code, as well as the web page.** Give Claude a
   web address and it follows the page's points, like ngram does. But
   Claude also reads the repo, so it knows what each feature does, what
   it's called and where it is. A service that only gets the web address
   sees only the marketing page.

3. **The video changes when the app changes.** A showcase is a YAML
   script and an `assets/` folder in git. When the settings screen
   changes, Claude retakes that one scene. A video in a cloud editor goes
   stale, and someone has to remember to redo it.

4. **It's where the team already works.** No new account, no new
   editor, no upload. "Make a TikTok for this feature" in the same chat
   that built the feature.

5. **Your face and voice, not an avatar.** The teleprompter (on the
   computer or a phone) records the founder reading the script, and the
   studio cuts it in with synced captions. For indie apps, a real person
   reads as more trustworthy than an AI presenter.

6. **Made for short vertical video and the App Store.** 9:16 at
   1080×1920 is the main shape, with a TikTok safe-area guide, covers per
   platform and post text for TikTok, Instagram and YouTube. App Store
   screenshots come from the same scenes. ngram leads with 16:9 demos.

7. **Your files stay on the computer.** Code, recordings and videos stay
   on disk. The shared teleprompter publishes the script's lines to a
   link that expires after 30 days. Don't say "nothing leaves the
   computer": the free plan sends prompts, template changes, templates
   the user writes, and diagnostics. Subscribers send only diagnostics,
   and can turn them off. Cloud services need your recordings, and often
   your product URL or docs, on their servers.

8. **It runs in CI.** Drafts and screenshots are free in CI; a CI
   subscription makes full videos. A video can be rebuilt on every
   release.

9. **Every video keeps up with what you learn.** Point 3 is about the app
   changing. The same holds when your idea of a good video changes. When
   you learn a better way to open a video (show the viewer's problem
   first, say), Claude applies it to each video in `showcases/`. It
   writes a new opening that fits each video, not one template pasted
   everywhere, and each change is a commit you can review or undo.

   ```
   What changed            Other tools                     Showcase Studio
   ────────────            ───────────                     ───────────────
   your app                redo the video by hand          Claude retakes the scene
   how you make videos     redo every video by hand        Claude applies it to each
                           (or only template settings)     video; you review each one
   ```

   Template tools (Remotion, Creatomate, Shotstack) can re-render a batch,
   but only for what the template exposes as a setting. Synthesia and
   HeyGen apply a brand kit to new videos; existing ones are changed one
   at a time (checked 2026-12-13).

   Say it honestly: Claude does the work, and you still review each
   video. Don't say "automatically" or "all at once". This matters most
   to people with many videos (a video per feature, or videos rebuilt
   every release), less to someone with two.

10. **It's made for specific kinds of video, and it learns.** A general
    video tool has to suit every video. Ours has a template for each job:
    a launch, a feature explainer, a how-to, a worked example, a code
    change, a code issue. When the same request shows up across many
    showcases, it goes into the template, and everyone's next video starts
    with it. Every
    comparison page says this (`learns` in `site/content/compare.yaml`).
    Say it about us. Don't say another tool can't: we haven't checked.

    It has already happened, from our own videos (all in 1.3.0):

    | What we noticed or asked | What the templates do now | Issue |
    | --- | --- | --- |
    | "Why does it sit on the first two slides for so long?" | open on a picture, not a title card | #131 |
    | Titles were long sentences | titles are a few words | #127 |
    | Drawings were boxes and arrows | draw the screens the user saw | #128 |
    | A video of a change showed raw code | draw the approach; code only when asked | #126 |

    Say these came from us, not from users' data, until some do.

## Where they win (don't fight here)

Be straight about these. Claiming parity would be checked and lost.

| ngram has                                       | Our answer                                               |
| ----------------------------------------------- | -------------------------------------------------------- |
| AI avatars, lip-synced translation              | We don't. We use your own face and voice, or a voice from Polly or ElevenLabs (a cloned voice included). |
| Many languages from one video                   | Not built in.                                            |
| Team seats, brand kits, hosting, per-viewer links | One person's tool. Files on disk, posted by you.         |
| Course and LMS (SCORM) export                   | Out of scope.                                            |
| No Claude Code needed; anyone can use it        | We need Claude Code. That's the point: you already pay for it. |
| Long 16:9 sales and onboarding demos            | We do 4:3, but short vertical video is the focus.        |

ngram also lists a Claude integration and an MCP server. So "works with
Claude" is not, on its own, a difference. The difference is **where the
work happens**: their MCP sends the job to their cloud and their credit
meter; ours runs a studio on your computer, inside your repo, with no
meter.

## Who to aim at, and who to let go

```
Aim at                                    Let go
──────                                    ──────
People who already pay for Claude         Marketing teams without developers
  and are tired of paying AI fees
  to every other tool too
Indie developers and small teams          Sales teams sending personal demos
  who ship with Claude Code
Technical product managers and founders
  who work in Claude Code
App makers who post on TikTok,            Training and onboarding teams (LMS)
  Reels, Shorts and the App Store         Teams that need many languages
Founders who'll be on camera              Anyone who wants an AI presenter
Teams that want videos rebuilt
  on every release
```

## Suggested messages

For the site, comparison posts, and replies when someone asks "why not
ngram?":

- "You already pay for Claude. Use it to make your videos, instead of
  paying another AI bill."
- "Online video tools charge by the second. Showcase Studio is free,
  with no limit."
- "Good ideas get built in, so your next video starts with them."
- "Your video lives in your repo, so it changes when your app does."
- "Learn a better way to open a video. Every video gets one."
- "It reads your code, not your landing page."
- "Your face and your voice, not an avatar."
- "Made for TikTok, Reels and Shorts, plus App Store screenshots from
  the same scenes."

## What to do with this

- **Pricing page** (`site/content/pricing.yaml`): add a question such as
  "Why is it cheaper than online video services?" Answer: they run their
  own AI and charge for it by the second; Showcase Studio uses the
  Claude subscription you already have, so redoing a video, or every
  video, costs nothing extra. Added 2026-12-21. The CLAUDE.md rule puts
  subscription questions there, not in the FAQ.
- **Home page and Features page**: the last home row ("Keep every video
  up to date") and the "Keeps up with your app" item now cover both kinds
  of change, the app's and your own ideas' (2026-12-21). The proof is the
  Features videos' new openings, on `feature/covers-demo-practices`; the
  Custom graphics and animations video still needs one.
- **A comparison page** ("Showcase Studio vs. cloud demo-video tools"):
  search traffic for "ngram alternative" and "product demo video maker"
  is real, and ngram's own blog ranks for those words. A new route needs
  an entry in `site/vite.config.ts`'s `pages` list and `sitemap.xml`.
  Name competitors only with prices checked on the day.
- **Don't** add avatar, translation or team features to compete. They
  would pull the product toward marketing teams, away from developers
  and technical product people.

## Sources

- ngram pricing: https://www.ngram.com/pricing (read 2026-12-13)
- ngram product demo page: https://www.ngram.com/use-cases/product-demo-video
- Other tools in this space, for context (prices from comparison blogs,
  not checked): Arcade, Supademo, Tella, Guidde, Screen Studio.
