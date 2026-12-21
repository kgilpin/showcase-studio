# Rehearsal "v1.2.0": selfie-pitch on the 1.2.0 release candidate

Run on 2026-12-07 through the plugin against the signed and notarized
1.2.0 app built from `2e3038d` (`dist-electron/dist/mac-arm64/Showcase Studio.app`,
the zip that ships). The session had no studio source to read. Same
brief and raw files as v1.1.0.

What changed for a session since 1.1.0 that this scenario can show:
caption word timings now come from the recording itself (forced
alignment) instead of whisper's word times, which is what karaoke
captions on a recorded take use. The other voice changes (one voice
per scene or caption, ElevenLabs Voice Changer) need a paid voice, so
this scenario does not reach them.

|                   | v1.1.0 (2026-11-23)                       | v1.2.0                                    |
| ----------------- | ----------------------------------------- | ----------------------------------------- |
| Wall time         | 7 min 28 s                                | 7 min 18 s                                |
| Studio tool calls | 42                                        | 33                                        |
| Draft exports     | 2                                         | 2                                         |
| Outside check     | none over a face (19 captions, 12 scenes) | none over a face (23 captions, 12 scenes) |

## Rubric

| What grade.py checks       |                                                         |
| -------------------------- | ------------------------------------------------------- |
| used create_showcase       | yes                                                     |
| used check_framing         | yes, 3 calls: found 4 captions over a face, lifted the picture 12%, clean |
| used screenshot_frame      | yes, 2 calls, 15 moments                                |
| used ffmpeg                | yes, the App Store end card                             |
| used transcribe            | yes, 1 call                                             |
| used edit_theme            | yes, gold on a navy chip                                |
| used edit_cover            | yes, "NOVA" on a frame of the speaker                   |
| used validate              | yes, no errors or warnings                              |
| check_framing at least 2x  | yes, 3                                                  |
| export at most 1x          | NO, 2: a second draft after editing the cover and caption colors, as in v1.1.0 |
| build_media at most 2x     | yes, 1                                                  |
| no sleep loops             | yes                                                     |

## The outside check

`verify.sh` on port 8131: `check_framing` says none of the 23 captions is
over a face. Frames at 0.85, 12.3, 26.8, 27.0, 27.2 and 43.4 s, looked
at: captions clear of the face and of TikTok's tabs, buttons and
description; the karaoke highlight on the word being said; the end card's
listing and caption in place.

## Findings

- The second draft export repeats v1.1.0's: edits after the first draft
  lead to a second one. Not a release blocker; if it matters, the guide
  could say to finish the cover and colors before the draft.
- The session saw one frame with no caption between the two finale
  captions at 27.0 s. The frames either side are fine; it is a gap of a
  frame or less between captions, worth a look in the word timings.
- `commit_showcase` found nothing to commit because the studio had
  already committed each change; the session reported it as unconfirmed.
  The tool's answer could say the changes are already committed.

## The rehearsal itself

- No change. A scenario with a synthesized voice is needed to rehearse
  the per-scene voices and the Voice Changer, and it needs the user's
  choice of AWS profile or ElevenLabs account.
