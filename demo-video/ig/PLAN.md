# Instagram launch film, two versions (overnight run)

User brief (2026-11-29, will not be back before morning):
- YC-demo quality, for prospective clients on Instagram. Iterate until it is genuinely good.
- Two versions: MOBILE (1080x1920, phone UI, Reels safe zones) and DESKTOP (1920x1080, web UI).
- Voice: ElevenLabs v3, Chris (iP95p4xoKVk53GoZ742B). Script must NOT sound AI-written.
- Fix: cadence/spacing (was badly off), click sound (obnoxious: remove), the
  "Banned / Reported to police" beat (boring: make it the strongest beat).
- Keep: cursor, captions style, name strips. No camera zoom. No progress rail.
- Claims: swaps are NOT free (2% Trade_Fee). Hold = "like a hotel does at check-in".
  Ban: "we put together a police evidence pack with their ID and what happened".
  Never "escrow" for trades. "can cover you", never "will pay you".

## Why the old cut felt off
Each scene had its own TTS take, sentences were split across takes (wrong
intonation on every fragment) and scenes stretched when actions ran long, leaving
dead air mid-sentence.

## New pipeline (VO first, picture cut to the voice)
1. One full-script v3 take per attempt (3 attempts), word timestamps from
   /with-timestamps. Pick by STT accuracy and pace; splice paragraphs if needed.
2. Re-time pauses inside the VO from the alignment (sentence ends ~0.4 s,
   paragraph gaps ~0.6 s), never slower speech.
3. Shot boundaries = word timestamps. Shots recorded with demo-video's
   record.mjs (frames + events), desktop 1280x720@2x and phone 390x780@2x.
4. Own compositor: HTML page rendered frame by frame in Chromium (renderAt(t)),
   piped to ffmpeg. Device frames, captions, callouts from recorded element boxes,
   motion graphics (hook DM, return-then-refund flow, ban/evidence-pack sequence,
   end card).
5. Audio: VO + ElevenLabs music (composition plan timed to the edit) + few SFX
   (whoosh on chapter cuts, lock tone on holds, impact on BANNED). No clicks, no typing.
6. Checks: STT on VO, loudness -14 LUFS / -1 dBTP, contact sheets reviewed by eye,
   Reels safe zones.

## Files
- ig/script.json          paragraphs + shot anchors (source of truth for words)
- ig/vo/                  takes, alignment, chosen track, timeline.json
- ig/rec/                 recorder plans and recordings per format
- ig/comp/                compositor (comp.html, render.mjs, timeline builder)
- ig/out/                 noditto-mobile.mp4, noditto-desktop.mp4, covers

## Status (2026-11-29, end of the overnight run)
Done. Deliverables in `ig/out/`:
- `noditto-mobile.mp4` 1080x1920, 94.97 s, H.264 + AAC 256k, -14 LUFS / -1.4 dBTP
- `noditto-desktop.mp4` 1920x1080, same audio
- covers: `noditto-*-cover.jpg` ("Sent A$1,200. Got nothing.") and `-cover-alt.jpg` (BANNED)
- `share-copy.txt` (Instagram caption, desktop blurb, words to keep out)

How the pieces fit:
- `vo/vo.wav` + `vo/timeline.json`: one v3 take per paragraph picked from three, pauses re-timed.
- `shots.cjs` anchors every shot, callout and cue to a word; `comp/cues.cjs` the motion
  and sound cues; `comp/build.cjs <fmt>` writes the timeline; `comp/render.cjs <fmt> video`
  renders frame by frame; `audio/mix.py <fmt>` mixes; ffmpeg muxes (see the bottom of this file).
- Music is `audio/music2.mp3` (exactly 120 bpm, downbeats at 0.012 + 2n s), cut to the
  picture in `mix.py`: dark intro under the hook, silence for "Got nothing.", the groove on
  the logo, a low-pass sweep under "And scammers?", the crash phrase restarting on the
  BANNED stamp, a same-beat jump at the close so its stop lands just after "dot app".
- Ban beat rebuilt as four focal moments: profile, BANNED + FOR GOOD slams with shake,
  flash and shockwave; the pack's title typed as it is named, rows landing on "ID" and
  "everything that happened", READY FOR POLICE; then everything recedes and a new seller
  account is refused ("ID matches a banned account. Blocked.").
- Mobile layout respects Reels safe zones: chip at y 206, device 280-1372, captions centred
  at 1442 and under ~820 px wide, nothing important right of x 950 below y 1050.
- Checks: Whisper on the finished film matches the script (every paragraph 0.89-1.00; the
  0.89 is "NoDitto" heard as "no ditto"); contact sheets of both finished films reviewed.

Wording decisions: the stamp says READY FOR POLICE, not "handed to police", because staff
send the pack in reply to a police report or request (product.md). Callouts say "a hold, not
a charge" and "Their hold can cover you".

Rebuild after an edit:
```
cd comp; node build.cjs desk; node build.cjs phone
node render.cjs desk video; node render.cjs phone video
cd ../audio; uv run --with numpy --with scipy --with pyloudnorm python mix.py desk   (and phone)
cd ..; ffmpeg -i comp/out/desk_video.mp4 -i audio/out/desk_mix.wav -map 0:v -map 1:a -c:v copy -af apad -c:a aac -b:a 256k -ar 48000 -shortest -movflags +faststart out/noditto-desktop.mp4
```

## v2 (2026-11-29): Remotion rebuild
Script `script.json` (v3 edit), voice Mike (Voice Library `zfc8CJQpe8Kqyl0vvCzo`), eleven_v4, stability 0.35, take 1, no time-stretch; cuts only in measured silence (`vo/assemble.py`).
Picture: `capture/capture.cjs <fmt>` drives the sandbox app to each state and saves a still only once the page has stopped changing (no live recording, so no flicker); `remotion/` animates everything over the stills (`npx remotion studio src/index.ts` to preview, `npx remotion render build desk|phone`). Audio `audio/mix2.py`. Mux as before into `out/noditto-desktop.mp4` / `noditto-mobile.mp4` (2:06).
The older `comp/` HTML compositor and Chris voice-over are superseded.

## v2.1 (2026-11-29): hook rebuilt, private deals slowed down (2:11)
Feedback on v2: weak intro, poor gold animation, the scammer profile wasn't explained (are we buying from them?), private deals cut too fast to follow.
- Voice: same take. `vo/pad.py` opens silent pauses after named words (hook +2.0 s, private deals +3.0 s) and shifts `timeline.json`; it refuses to run twice (restore from git to change the pads).
- Hook (`remotion/src/hook.tsx`): frame 0 is the graded Charizard full size. It drops onto a balance against a gold bar and outweighs it, then gets snatched off the scale on "thieves". The seller's Instagram has that card as its newest post ("FOR SALE · A$1,200", tagged "Selling the card you want"). A DM follows: you ask, they say bank transfer, you send A$1,200. Then the profile is gone, the chat says "Instagram user", and the card reads "Sent A$1,200. Got nothing."
- Private deals: one idea per screen, about 2.5 s each. Beat crossfades are 0.55 s (were 0.4). The DM card is bigger on desktop.
- Emoji are Twemoji SVGs (`public/assets/twemoji`, CC-BY 4.0), because headless Chrome on Linux renders colour-font emoji as blank.
- Music: `mix2.py` repeats one intro bar (4.012-6.012) so the longer hook still lands the groove on the logo. New SFX for the scale, the snatch and the DM.
- Rendering on a machine with glibc older than 2.35: render a JPEG sequence (`npx remotion render src/index.ts desk <dir> --sequence --image-format=jpeg --jpeg-quality=95`), then encode it with ffmpeg (`-framerate 30 -i <dir>/element-%04d.jpeg -i audio/out/film_mix.wav -c:v libx264 -preset slow -crf 20 -pix_fmt yuv420p -c:a aac -b:a 256k -movflags +faststart`).
- `out/noditto-*-cover.jpg` are unchanged from v2.
