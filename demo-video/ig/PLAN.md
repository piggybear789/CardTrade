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

## v3 (pacing pass)
Same voice-over and timeline (126.308 s); picture only. Feedback on v2: weak intro and gold animation, scam profile not explained, private deal too fast, too many cuts.
- Cuts: 25 boundaries (24 phone) down to 19. Buy 5 beats to 3, refs 2 to 1, dispute 2 to 1, deal 4 to 2 plus the DM scene. Shortest still hold is about 2.6 s (was 0.4 s). Beat crossfade 0.4 s to 0.7 s. The logo scene now runs through "A marketplace just for cards" with that line on screen.
- Intro: "Rare cards now outweigh gold, per gram" headline over a balance. The gold bar sits on the left pan, the slab card drops onto the right pan on "more" and the beam swings with a damped spring.
- Scam profile: red "WHAT A SCAM LOOKS LIKE" tag, numbered red flags that appear on the VO words (vouches, family photos, then it vanishes), then the profile greys out with an "ACCOUNT DELETED" stamp and "You paid. Nothing arrives."
- Private deal: numbered rail (1 Chat, 2 Price, 3 Link) replaces the chapter chip, longer holds, rings stay up for the whole phrase.
- Stills for the Remotion project: copy `capture/<fmt>/*.png` (not manifest.json) to `remotion/public/stills/<fmt>/` before rendering (that folder is git-ignored). Review frames are in `out/v3-stills/`; `remotion/stills.sh` renders more.
- Private deal voice: new eleven_v4 takes came out at the same pace even at speed 0.7, and v4 reads `<break>` tags aloud as nothing, so take1 is kept. `vo/retime.py` (run after `assemble.py`) opens four pauses in true silence: after "Instagram?" and "link." to 0.8 s, after "deal," and "price," to 0.55 s (+1.70 s, film now 128.0 s). Copy `vo/timeline.json` to `remotion/src/data/` after it.
- Rendered: `out/noditto-desktop.mp4` and `noditto-mobile.mp4` are v3 (128.0 s, H.264 + AAC 256k, mix -14.02 LUFS / -1.5 dBFS from `audio/mix2.py`).
- On a glibc 2.34 host (Amazon Linux 2023) the compositor binary fails only on `hypot@GLIBC_2.35`. Copy `node_modules/@remotion/compositor-linux-x64-gnu` elsewhere, rewrite that version need to `GLIBC_2.2.5` in the copy's `remotion` binary, and pass `--binaries-directory=<copy>`. Remotion's ffmpeg is too stripped for `mix2.py` and the mux, so use a full static ffmpeg there. Mux with `-t <video duration>` and stdin closed (`</dev/null`).
- Emoji in the profile mock need an emoji font (Noto Color Emoji); point `FONTCONFIG_FILE` at a config that adds it if the system has none.

## v4 (hook context, focus without rings)
Feedback on v3: say that the scam profile is what buying on Instagram looks like today; drop the photo tiles and just build the profile; replace the purple focus rectangles with something clearer.
- Hook line now: "Right now, if you buy a card on Instagram, you're trusting a profile like this. Tons of vouches. Random family photos. You pay. Then they disappear." Recorded alone with `vo/make-para.mjs hook hook1 3001` (eleven_v4, Mike, previous/next paragraph as context; 3 takes, all transcribed exactly, hook1 chosen for pitch 137 Hz against 133/138 around it).
- The full-script takes are not in git, so `vo/splice_hook.py` swaps the hook in the assembled `vo.wav` (same cut and BEATS as `assemble.py`, loudness matched) and shifts everything after it (+3.62 s). Film is now 131.6 s. Order after a hook change: `splice_hook.py`, then copy `vo/timeline.json` to `remotion/src/data/`. `retime.py` was already applied and must not run twice.
- Music: the intro must reach the groove on the logo; with a hook over 16 s, `mix2.py` starts on whole repeats of the intro's first 2 bars so the bar phase holds.
- Picture: an Instagram-coloured "BUYING A CARD ON INSTAGRAM TODAY" tag on "Right now"; the profile card, avatar, name and stats, then bio build on "Instagram", "you're" and "profile"; highlight circles pop on "Tons of vouches" (Vouches, Vouches 2, Legit) and "Random family photos" (Family, Dog), each set in focus while the rest of the profile dims. No photo grid. Flags: vouches, family photos, "You pay up front", then "Then they disappear" with ACCOUNT DELETED.
- Focus on app stills (`ui.tsx` Overlays): the screen dims to 62% around the box, the box is lifted (same still cropped, 2.5% larger, drop shadow), and a white label sits centred on the box. No coloured rings.

## v5 (the story told inside Instagram)
Feedback on v4: no numbered flag boxes, tell it on the profile itself; add a tongue-in-cheek "sometimes, the card you buy is fake"; focus areas a little wider.
- Hook ends: "You pay. Sometimes, the card you buy is fake. Other times, they just disappear." Take `vo/hook5` (seed 3005, pitch 136 Hz), spliced with `splice_hook.py`; film 136.3 s.
- One Instagram panel (600 x 640, scaled 1.12 desk / 1.4 phone) changes screen with the voice: profile builds (card, name, stats, bio, Follow/Message, highlights) -> Vouches highlight opens as a story of vouch screenshots and a "100% LEGIT" sticker -> swipes to the Family story -> DM: "Still got the Charizard?", "$1,200, bank transfer only", "Transfer sent A$1,200" -> "Delivered", the slab, FAKE stamp -> "Sorry, this page isn't available." with a shake on "disappear".
- Focus margin 34 px desk / 22 px phone (was 10), dim 55%, lift 1.5%.
