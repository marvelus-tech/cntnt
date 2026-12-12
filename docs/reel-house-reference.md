# Reel house reference (canonical)

Product vision: [project-context.md](./project-context.md). Summary spec: [soshl-house-style-reel-spec.md](./soshl-house-style-reel-spec.md). Types: `@cntnt/edit-recipe` (`HouseReelProject`).

## 1. Product goal

Turn a creator's own phone footage, screen recordings, screenshots and separately recorded voice takes into a polished 9:16 reel with:

- a cleaned, loudness matched voice track assembled from several takes recorded in different rooms, times and microphones,
- filler words, stammers and dead air removed, and phrases reordered only if the creator asks,
- a visual hook at the open, B-roll and screenshot "cards" matched to what is being said,
- editorial kinetic text overlays timed word by word,
- optional whoosh sound effects at cuts,
- a branded end card with logo, brand name and @handle,
- drafts delivered for approval, never published automatically.

Draft then approve is a hard rule. The app renders drafts and hands them to the creator. Nothing is posted anywhere.

Creator constraints to respect:
- Use only footage the creator shot themselves. Do not add stock footage unless the creator asks for it. (In the reference, stock sky clips were sourced as hook options and then dropped in favour of the creator's own sky clip.)
- Do not invent claims or words. On screen text uses the creator's own words from the voice track.

## 2. User flow (recommendation for the app UI; the reference was run by an editor agent through scripts)

1. **Upload**: clips, screenshots, screen recordings, one or more voice takes (main take plus a separate outro or pickup), and a brand kit (logo, display name, @handle, colours, fonts).
2. **Ingest**: probe every file (codec, size, rotation metadata, fps, duration), extract audio to 48 kHz mono WAV.
3. **Transcribe**: word level timestamps per voice take.
4. **Analyse audio**: loudness, peak and noise floor per take; find quiet stretches for noise profiling.
5. **Propose a cut list**: phrases kept, fillers and repeats dropped, dead air removed, ending replaced by the chosen outro take. Show it as an editable table with source and output times.
6. **Propose a storyboard**: hook clip, shot per line (B-roll, screen recording card, screenshot card), text overlays with per word timing, end card. Show a contact sheet of candidate shots.
7. **Preview**: low resolution draft render plus contact sheet, cut list and audio report.
8. **Revise**: creator edits lines, swap the hook clip, change end card hold, toggle whooshes, fix a word. Re-render only the changed section where possible.
9. **Approve and export**: master, chat size copy, small copy.

## 3. Reference output (verify against these numbers)

| Property | Reference value |
|---|---|
| Frame | 1080x1920, 30 fps, H.264 High, yuv420p |
| Frames | 2048 |
| Duration | 68.27 s |
| Audio | AAC 256 kbps, 48 kHz, mono voice duplicated to stereo |
| Master | about 297 MB, video about 34.5 Mbps (libx264 crf 15) |
| Loudness, delivered mp4 | -14.1 LUFS integrated, LRA 2.3 LU, true peak -4.0 dBFS |
| Loudness, master WAV | -14.1 LUFS integrated, LRA 2.3 LU, true peak -1.0 dBTP |
| Chat copy | crf 23, maxrate 9M, about 75 MB |
| Small copy | 2200 kbps video, AAC 128k, about 20 MB |

## 4. Tech stack actually used

- **ffmpeg 7.1** (decode, scale, crop, fps, colour grade, encode, concat, mux, audio filters `highpass`, `arnndn`, `afftdn`, `acompressor`, `loudnorm`, `alimiter`, `ebur128`).
- **Python 3** with **numpy**, **scipy** (signal filters, FIR matching EQ, convolution), **soundfile**, **pyloudnorm** (loudness metering), **Pillow** (all text, cards, logo, compositing, grain).
- **faster-whisper 1.2.1**, model `medium.en`, `compute_type="int8"`, with word timestamps.
- **RNNoise** via ffmpeg `arnndn` with two model files, `bd.rnnn` and `sh.rnnn` (rnnoise model file version 1). Where these models came from is not specified.
- **Bash** glue script for section re-renders and exports.
- **Not used**: HyperFrames, Remotion, HTML/CSS/JS rendering, a browser or headless Chrome, music. The visuals were drawn frame by frame in Pillow and piped as raw RGB into ffmpeg. (Recommendation: an HTML render path such as HyperFrames is fine for a web app if it reproduces the same look pixel for pixel, but it was not the reference method.)

Suggested app architecture (recommendation): a job queue with workers for ingest, transcription, audio processing and rendering; JSON documents for the brand kit, cut list (EDL), storyboard and caption plan; a render worker that runs the Python frame renderer or ports it; storage for sources, intermediates and exports.

## 5. Source handling

- Phone B-roll: HEVC, stored 1920x1080 with display matrix rotation -90, so it plays as 1080x1920 portrait. Most 30 fps, one at 29.97. ffmpeg applies rotation automatically on decode; keep that and verify the portrait result.
- Other phone clips in the first draft were H.264, also 1920x1080 with -90 rotation.
- Screen recording: HEVC, 1206x2622, 120 fps.
- Screenshots: PNG stills of a results page (job listings), used as zoomable cards.
- Voice: phone or app recordings as .m4a. Main take 88.8 s, separate outro take 9.28 s.
- Decoding a video source in the renderer: `ffmpeg -ss <start> -t <dur> -i <clip> -vf "<scale/crop>,setpts=PTS/<speed>,fps=30,<grade>" -f rawvideo -pix_fmt rgb24 -`, read frame by frame.
  - Normal clips: `scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920`.
  - Screen recording: `scale=1080:-2,crop=1080:1920:0:110`, then placed inside a card.
- B-roll default grade: `eq=contrast=1.08:saturation=1.10:gamma=0.97`.

## 6. Transcription

- First pass: faster-whisper `medium.en`, word timestamps, `vad_filter=False` on a 16 kHz array.
- Second pass used for the final edit: 16 kHz WAV input, `vad_filter=True`, `vad_parameters=dict(min_silence_duration_ms=150, speech_pad_ms=120, threshold=0.3)`, `condition_on_previous_text=False`, and an `initial_prompt` listing filler words and domain names from the script so they are spelled correctly.
- Gap pass: gaps longer than 0.3 s between words were checked for hidden fillers or laughs by transcribing each gap alone, slowed to one third speed and peak normalised to 0.7, with `initial_prompt="Um, uh, hmm. Uh, like, um, yeah. Ha ha. Oh."`, `no_speech_threshold=0.9`, `temperature=0`.
- **Key finding to build in**: Whisper word timestamps were off by up to 0.4 s. So cut points came from **energy detection**, not Whisper. Whisper is used for caption timing and for labelling regions only.
- Energy regions (`regions.py`): 20 ms RMS window, 10 ms hop, in dB. Frames above a threshold are speech. Regions separated by less than `mingap` are merged. Regions shorter than 0.06 s are dropped. Each region is printed with the Whisper words whose start falls inside it. Threshold values were passed by hand; the chosen values are not specified.
- Gap listing (`gaps.py`): 20 ms RMS, noise floor = 10th percentile; inside each gap longer than 0.3 s, list frames louder than noise floor + 9 dB, to spot breaths, fillers or laughs.
- A few Whisper words were hand corrected for display text and timing (for example a word start moved by 0.05 to 0.3 s). The app should let the creator correct word text and timing.

## 7. Cut methodology

### 7.1 Phrase EDL
The edit is a list of phrases. Each phrase: `id`, `src` (main or outro), source start `s`, source end `e`, `gap_after` (seconds of pause left after it), display `text`, Whisper word index range, `kind` (hook, line, laugh, outro). Output time of each phrase is the running sum of (e - s) + gap_after.

Reference EDL (source seconds):

| id | src | s | e | gap_after | kind |
|---|---|---|---|---|---|
| p01 | main | 1.80 | 2.55 | 0.16 | hook |
| p02 | main | 2.93 | 4.10 | 0.38 | hook |
| p03 | main | 4.50 | 6.40 | 0.42 | hook |
| p04 | main | 7.28 | 10.48 | 0.38 | line |
| p05 | main | 11.33 | 13.64 | 0.14 | line |
| p06 | main | 14.18 | 20.97 | 0.30 | line |
| p07 | main | 22.02 | 23.85 | 0.40 | line |
| p08 | main | 26.22 | 28.57 | 0.12 | line |
| p09 | main | 29.08 | 32.18 | 0.30 | line |
| p10 | main | 32.72 | 36.02 | 0.30 | line |
| p11 | main | 36.80 | 37.74 | 0.38 | line |
| p12 | main | 39.45 | 44.62 | 0.40 | line |
| p13 | main | 46.82 | 49.98 | 0.22 | line |
| p14 | main | 50.98 | 52.30 | 0.10 | laugh |
| p15 | main | 52.88 | 55.96 | 0.40 | line |
| p16 | main | 59.15 | 62.46 | 0.16 | line |
| p17 | main | 62.85 | 65.03 | 0.14 | line |
| p18 | main | 65.58 | 67.24 | 0.36 | line |
| p19 | main | 69.45 | 71.37 | 0.36 | line |
| p20 | main | 73.15 | 76.47 | 0.30 | line |
| p21 | main | 76.77 | 78.90 | 0.46 | line |
| p22 | outro | 1.78 | 5.10 | 0.10 | outro |
| p23 | outro | 5.40 | 6.46 | 0.50 | outro |
| p24 | outro | 7.12 | 8.12 | 0.00 | outro |

Lead-in and tail padding on every phrase: `LEAD=0.08` s before, `TAIL=0.12` s after. The whole voice starts with a 0.12 s offset (`OFF=0.12`) and ends with a 1.1 s hold (`END_HOLD=1.1`) for the end card.

### 7.2 What was cut
- The old ending in the main take (from 79.8 s: the old "like and follow" plus dead air) was replaced by the separately recorded outro take.
- About 15 s of dead air in the middle of the main take.
- Fillers: an "uh" (around 3.9 s source), an "um" (around 37.5 s source), and an "mm-hmm" (around 71 s source), plus breaths.
- Long mid sentence pauses were squeezed. Final gaps between phrases are 0.1 to 0.5 s, with room tone under them.
- The laugh was kept as its own phrase.
- **Reordering**: the creator allowed chopping and rearranging, but in this reel no lines were moved; the new take already ran in order. The app should support reordering phrases (the EDL order is just a list) but must not reorder automatically without review.

### 7.3 Filler and pause rules from the reusable first pass script (`vo_pipeline.py`)
This script was written to clean a new take automatically. Its rules:
- Filler set: um, uh, uhh, uhm, er, erm, ah, ahh, eh, huh, mm, mmm, uh-huh, mm-mm.
- Keep reactions: mm-hmm, mmhmm, mhm, mhmm, and bare hmm or hm.
- Stammer: an immediately repeated word is dropped, except "and", "or", "to", "the", "a", "i".
- Phrases split where the gap between words is over 0.35 s. Each phrase range starts 0.04 s before its first word and ends 0.06 s after its last word.
- Gap left between phrases: 0.22 s if the raw gap was over 0.55 s, otherwise clamp the raw gap to 0.12 to 0.35 s; at least 0.26 s after a phrase ending in "?" or ".".
- Its docstring says: do not auto reorder lines until the take has been reviewed.
- Its own audio polish is lighter than the final chain (section 8.8). The final reel used the hand built EDL above plus the staged chain in section 8.

## 8. Audio pipeline, step by step (final v2 chain)

Work at 48 kHz, mono, float32 WAV.

### 8.1 Stage 1: gain, high pass, denoise (`stage1.py`)
Per take settings in the reference: main gain +8 dB, quiet stretch 0.15 to 1.30 s; outro gain +10 dB, quiet stretch 0.05 to 0.60 s. The gain brought quiet recordings up before denoise. How the gain was chosen is not specified.

Main take filter string:
```
volume=8dB,highpass=f=80:poles=2,highpass=f=80:poles=2,arnndn=m=models/bd.rnnn:mix=0.8,asendcmd=c='0.15 afftdn sn start;1.30 afftdn sn stop',afftdn=nr=6:nf=-55:tn=0:ad=0.5:gs=8
```
Outro take filter string (noisier room, heavier denoise):
```
volume=10dB,highpass=f=80:poles=2,highpass=f=80:poles=2,arnndn=m=models/bd.rnnn:mix=1.0,arnndn=m=models/sh.rnnn:mix=0.5,asendcmd=c='0.05 afftdn sn start;0.60 afftdn sn stop',afftdn=nr=8:nf=-55:tn=0:ad=0.5:gs=8
```
- The 80 Hz high pass is applied twice, 2 poles each.
- `asendcmd` tells `afftdn` to sample its noise profile only during that take's own quiet stretch.
- Result: noise floor dropped from about -61 dBFS (main) and -59 dBFS (outro) to -76.9 and -78.1 dBFS on the raw scale.

### 8.2 Stage 2: tone match between takes (`stage2.py`, `dsp.py`)
- Measure each take's long term average spectrum (LTAS) on speech frames only. Speech mask: 20 ms RMS every 10 ms, speech if more than 20 dB above the 8th percentile floor.
- LTAS in third octave bands: 100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000 Hz. FFT 4096, Hann window, 50 percent hop.
- Apply EQ curves as linear phase FIR filters: `scipy.signal.firwin2`, 4097 taps, convolved and delay compensated.
- **Main take**: a room cut centred at 300 Hz, depth -2.5 dB, width 0.8 octave (Gaussian in log frequency), plus a gentle air roll off of -2 dB at 6300 Hz and -6 dB from 8000 Hz up, so the main take does not sit much brighter than the band limited outro.
- **Outro take**: a lighter 300 Hz room cut, depth -1.5 dB, width 0.8 octave. Then EQ match it to the main take's speech spectrum over 125 Hz to 6.3 kHz (bands index 1 to 17), both spectra normalised by their mean in that range. Three iterations: correction = clip(-deviation, -4, 6) dB, limited to -4 to 4 dB at and above 6300 Hz and -3 to 2 dB at and above 8000 Hz, smoothed in log frequency (Gaussian sigma 0.7) and scaled by 0.9.
- Result: RMS band error between outro and main went from 3.9 dB to 1.0 dB.

### 8.3 Stage 3: de-ess and compression (`stage3.py`, `dsp.py`)
- De-ess runs after the EQ match. Split band de-esser in scipy: sibilance band 5000 to 9500 Hz (4th order Butterworth, zero phase), reference band 150 to 3500 Hz (2nd order), 4 ms envelopes. Frames count as voiced if the reference envelope is more than 14 dB above the noise floor. Threshold = 88th percentile of the sibilance to reference ratio on voiced frames. Gain reduction capped at 6 dB, spread with a 12 ms minimum filter and smoothed with a 60 Hz low pass.
- Level each take to -20 LUFS (pyloudnorm) before and after compression.
- Compression: `acompressor=threshold=0.1:ratio=1.8:attack=12:release=180:knee=6:makeup=1` (gentle, 1.8:1).

### 8.4 Stage 4: per phrase levelling, room tone bed, assembly (`stage4.py`)
- Measure each phrase's integrated loudness if it is at least 0.45 s and not the laugh. Target = median of those values. Phrase gain = clip(0.7 x (target - phrase loudness), -3, +3) dB. Laugh and very short phrases get 0 dB.
- **Room tone bed** for the whole timeline: take the main take's own quiet stretches after processing (0.15 to 1.30, 23.95 to 26.0, 68.9 to 69.4 s), average their magnitude spectrum (2048 FFT, smoothed over 17 bins), and resynthesise noise by overlap add with random phases (seed 11). Scale the bed to the louder of the two takes' residual noise floors plus 0.5 dB. Bed starts at 30 percent and fades in over 0.15 s, fades out over the last 0.5 s.
- Place each phrase (with its 0.08 s lead and 0.12 s tail) on the bed at its output time. Fades are raised cosine: lead fades in, tail fades out. Phrases overlap the bed by addition, so there is never digital silence; gaps sit at about -53 dBFS in the master.

### 8.5 Stage 5: whoosh sound effects (`stage5.py`)
- Self made whoosh, licence clean: 0.34 s of white noise (seed 7) through a one pole low pass whose coefficient sweeps from 0.015 to 0.30 with (i/n)^0.7, shaped by sin(pi x)^2, normalised.
- Placed starting 0.20 s before each of 14 cut times, peak at -23 dBFS.
- Cut times with whooshes: 4.90, 8.48, 14.00, 18.02, 20.25, 26.12, 29.72, 36.55, 41.41, 44.89, 52.70, 54.98, 58.55, 61.15.
- The creator may want whooshes removed, so make them a toggle (recommendation).

### 8.6 Master
- Two pass loudnorm: measure with `loudnorm=I=-14:TP=-1.0:LRA=11:print_format=json`, then apply `loudnorm=I=-14:TP=-1.0:LRA=11:measured_I=...:measured_TP=...:measured_LRA=...:measured_thresh=...:offset=...:linear=true,alimiter=limit=0.891:attack=3:release=60:level=disabled`, output 48 kHz float WAV.
- Check with `ebur128=peak=true`.

### 8.7 No music
The reference has voice, room tone and whooshes only.

### 8.8 Lighter chain in the first pass script (for comparison)
`highpass=f=80,lowpass=f=15000,afftdn=nf=-30:nr=12:tn=1,equalizer=f=250:t=q:w=1:g=-2,equalizer=f=3500:t=q:w=1.2:g=2.5,acompressor=threshold=-22dB:ratio=3:attack=8:release=120:makeup=4`, then `loudnorm=I=-14:TP=-1.5:LRA=9`. Use the staged chain in 8.1 to 8.6 for the real output.

## 9. Visual edit methodology

### 9.1 Hook
- Open on a visual hook: the creator's own sky clip, under the first spoken lines ("AI isn't gonna take your job. Someone with AI will.").
- Hook runs 0.00 to 4.90 s (the end of the third hook phrase).
- Hook source in 0.25 to 5.15 s, stretched to the hook length when `speed` is null. Slow push in zoom 1.00 to 1.10, focus at x 0.5, y 0.30 (upper part of frame, the sky). Stronger grade: `eq=contrast=1.14:saturation=1.12:gamma=0.92:brightness=-0.03,colorbalance=rs=0.03:bs=-0.02`. Top scrim 0.5.
- Hook candidates were compared on a contact sheet; the creator picked the clip.

### 9.2 Matching shots to lines
Shot list of the reference (output seconds):

| Out time | Shot | Why |
|---|---|---|
| 0.00 to 4.90 | Sky clip, slow push in | Visual hook under the opening line |
| 4.90 to 8.48 | B-roll: walk with umbrella | Casual walking shot under "might as well be me" |
| 8.48 to 14.00 | Screen recording card, 0.6x speed | "So I asked my bot..." shows the chat |
| 14.00 to 18.02 | B-roll: field | Walking footage under the family gathering lines |
| 18.02 to 20.25 | B-roll: tube man | Playful gag shot |
| 20.25 to 23.72 | B-roll: building sign | Walking footage |
| 23.72 to 24.62 | Phone clip of a laptop showing a job site ("Indeed") | Visual pun on the word "Indeed" |
| 24.62 to 26.12 | Phone clip of a laptop showing another job site ("Monster") | Visual pun on "monsters under the hood" |
| 26.12 to 29.72 | Screen recording card scrolling the list, 1.9x speed | "did not disappoint" reveals results |
| 29.72 to 36.55 | Screenshot card, highlight on a listing phrase, pan down | Listing text matches "inner child" and "wages" |
| 36.55 to 41.41 | Screenshot card, highlights on listing and weight text | Matches the chickens line |
| 41.41 to 44.89 | Screenshot card, highlights on a zoo listing | Matches the zoo line |
| 44.89 to 52.70 | Screenshot card, highlights on food tester, paid, snack, allergens | Matches the snacks lines |
| 52.70 to 54.98 | B-roll: looking up at a Santa on a house | Funny reaction shot under the censored exclamation |
| 54.98 to 58.55 | Screenshot card, highlight on the job title | Matches "Chief ... Officer" |
| 58.55 to 61.15 | Screenshot card, highlights on pay and a pay section heading | Matches "get that bag" |
| 61.15 to 64.55 | B-roll: walking up to a street library | Outro |
| 64.55 to 67.40 | B-roll: swing | Outro |
| 67.40 to 68.27 | End card | Brand lockup |

Rules visible in this list:
- Screen content the voice refers to (the bot chat, the results) is shown when it is mentioned.
- Words with a literal visual match (a brand or object named in the line) get a shot of that thing, used as a pun or gag.
- Listing screenshots are zoomed to the exact phrase being talked about, and a marker highlight wipes across that phrase as it is spoken.
- Reaction beats and the outro use the creator's walking B-roll.
- A repeated phone shot from the first draft was dropped and replaced with varied B-roll.
- Clips showing an unidentified person were held back until the creator confirmed who it was.
- Exact reasoning for each pairing beyond the above is not specified; the editor chose by judgment. (Recommendation: let a language model propose pairings from clip descriptions and the transcript, then let the creator swap.)

### 9.3 Motion
- B-roll: slow push in from about 1.04 or 1.05 to 1.12 to 1.16 over the shot, eased with smoothstep (x*x*(3-2*x)). On top, a punch in at the cut: zoom x (1 + 0.10 x (1 - ease(t/0.2))) for the first 0.2 s, where ease is 1-(1-x)^3.
- Screenshot cards: source crop width animates from w0 to w1 (for example 1000 to 700, a push in), optional vertical pan, plus a snap on entry: crop width x (1 + 0.16 x (1 - ease(t/0.22))) and the card slides up from 40 px over 0.25 s.
- Marker highlight: an accent colour rounded rectangle (radius 10, padded 6 px left and 12 px wide) drawn on a white layer and multiplied onto the screenshot, so text stays readable. It wipes left to right over 0.30 s, eased, one box after another for multi line phrases.

### 9.4 Cards for screenshots and screen recordings
- Card rectangle (40, 860) to (1040, 1500), 1000x640, corner radius 38.
- Background colour (20, 22, 17). Drop shadow: black rounded rectangle offset +10/+30 px, alpha 150, Gaussian blur 30.

### 9.5 Finishing
- Vignette: radial falloff 1 - 0.35 x clip(r - 0.45, 0, 1)^1.5, with r normalised by (W x 0.75, H x 0.7).
- Top scrim behind text: gradient (1 - (y - 150)/span)^1.2, full strength above y 150. Amounts used: 0.42, 0.5, 0.62, 0.72; span 1000 (1100 for 0.72).
- Film grain: Gaussian noise, sigma 3.0, generated at half resolution and doubled (2x2 blocks), seeded per start frame, added to every frame.

## 10. Style system (example preset; swap in the new owner's brand kit)

### 10.1 Type and colour
- Main type: **Inter Black** (variable font, weight 900, optical size 32), uppercase for emphasis words.
- Contrast type: **Instrument Serif Italic**, lowercase, used for connecting words ("someone", "will.", "might as well").
- Text colour cream **#EFEAD8** (239, 234, 216).
- Accent lime **(200, 245, 90)**, used on the key word of each caption and for marker highlights.
- Ink **(16, 17, 14)** for optional caption boxes.
- Tracking: -0.03 x size for Inter, -0.01 x size for the serif.
- Legibility shadow on every token: two black shadows from the glyph alpha, blur 22 at 72 percent opacity plus blur 6 at 55 percent.

### 10.2 Caption layout
- Left aligned at x = 84. Top y = 250 on most shots, 300 on some B-roll, 330 to 400 on the hook, reaction beats and outro.
- Stacked lines, 2 to 4 lines per caption. Line height = (ascender + descender) x 0.86. Space width x 0.85 between tokens.
- Size contrast is the editorial device: small serif connectors next to large heavy words. Sizes range from about 95 to 260 px; punch words like "ME.", "DAMN.", "BAG.", "FREE," go to 230 to 260 px.
- Mixed case pattern per caption: serif lowercase for lead ins, Inter Black caps for content words, accent on the punch word.
- Optional box: rounded rectangle behind each token, ink at alpha 235, radius 14, padding 22 px horizontal. Used over busy B-roll and screen content.

### 10.3 Caption timing and animation
- Each token has its own appear time, set to when the word is spoken (from Whisper word times on the output timeline, hand adjusted). Tokens appear one by one.
- Appear animation 0.16 s: fade in, scale from 1.12 down to 1.0, rise 18 px, eased with 1-(1-x)^3.
- Caption exit: fade over the last 0.08 s of the caption.
- The first caption is on screen from frame 1 (its first tokens have appear time -0.3).
- Captions are authored per phrase, not auto generated full sentences; text is the creator's words.

### 10.4 Censoring
A swear word is censored on screen only ("SH*T."); the audio is unchanged.

### 10.5 End card
- Background (16, 18, 14).
- Centred vertical lockup around y 970: logo (400 px), 64 px gap, brand display name in Inter Black 128 cream, 22 px gap, @handle in Instrument Serif Italic 76 accent.
- Pop in per element: logo at -0.20 s relative (already settling on the first frame), name at 0.02 s, handle at 0.14 s; 0.16 to 0.20 s each, same scale and rise as captions.
- Reference hold was 67.40 to 68.27 s, under 1 s. Make hold length configurable (recommendation), since it may be too short to read the handle.
- The reference logo was redrawn as vector shapes in Pillow from the creator's profile image; the app should accept an uploaded logo PNG instead (recommendation).

## 11. Data model

### 11.1 Hook config (`hook.json`, as used)
```json
{
  "clip": "src/broll/HOOK_CLIP.mov",
  "in": 0.25,
  "out": 5.15,
  "speed": null,
  "zoom": [1.0, 1.10],
  "focus_x": 0.5,
  "focus_y": 0.30,
  "grade": {"contrast": 1.14, "saturation": 1.12, "gamma": 0.92, "brightness": -0.03},
  "top_scrim": 0.5,
  "hook_end": 4.90
}
```
Times are source seconds of the clip; the clip is auto rotated to portrait; `speed: null` means in to out is stretched to the voice hook length.

### 11.2 Proposed project schema (recommendation, shaped after the reference files)
```json
{
  "brand": {"name": "{{BRAND_NAME}}", "handle": "{{HANDLE}}", "logo": "{{LOGO_FILE}}",
            "text_color": "#EFEAD8", "accent": "#C8F55A", "ink": "#10110E",
            "font_main": "Inter Black", "font_contrast": "Instrument Serif Italic"},
  "sources": {"voice": [{"id": "main", "file": "...", "gain_db": 8, "quiet": [0.15, 1.30]},
                        {"id": "outro", "file": "...", "gain_db": 10, "quiet": [0.05, 0.60]}],
              "clips": [{"id": "C1", "file": "...", "kind": "broll"}],
              "stills": [{"id": "S1", "file": "...", "boxes": {"phrase_a": [[x0, y0, x1, y1]]}}]},
  "phrases": [{"id": "p01", "src": "main", "s": 1.80, "e": 2.55, "gap_after": 0.16,
               "text": "...", "words": [0, 1], "kind": "hook"}],
  "shots": [{"t0": 0.0, "t1": 4.9, "type": "hook"},
            {"t0": 4.9, "t1": 8.48, "type": "vid", "clip": "C2", "ss": 1.0, "z0": 1.05, "z1": 1.16, "scr": 0.62},
            {"t0": 8.48, "t1": 14.0, "type": "sr", "ss": 0.0, "speed": 0.6, "fy": 440},
            {"t0": 29.72, "t1": 36.55, "type": "card", "still": "S1", "focus": [603, 700], "w0": 1000, "w1": 700,
             "hl": [["phrase_a", 33.29]], "pan": [700, 1196]}],
  "captions": [{"t0": 0.0, "t1": 2.55, "y": 330, "box": false,
                "lines": [[{"text": "AI", "at": -0.3, "kind": "B", "size": 140, "color": "cream"}]]}],
  "sfx": {"whoosh": true, "cuts": [4.90, 8.48]},
  "end_card": {"start": 67.40, "hold": 0.87}
}
```
The reference stored phrases in a Python list (`edl_v2.py`), the assembled timeline with output times and per phrase gains in `timeline_v2.json`, shots and captions inside the renderer, and named highlight rectangles per screenshot in `boxes.py`.

## 12. Render and re-render

- Renderer draws each frame: decode shot, motion, grade already applied in ffmpeg, vignette, scrim, grain, captions, end card; writes RGB24 to ffmpeg stdin.
- Segment encode: `libx264 -preset medium -crf 15 -pix_fmt yuv420p -profile:v high`.
- Sections: hook (frames 0 to hook end), the rest split into 6 parallel chunks, and the end card.
- Full build: render hook, render rest chunks, concat with the concat demuxer and `-c copy`, then mux with the master voice: `-map 0:v -map 1:a -c:v copy -c:a aac -b:a 256k -ac 2 -shortest -movflags +faststart`.
- **Hook only**: `./make_v2.sh hook` re-renders the hook segment from `hook.json`, re-concats all segments, re-muxes.
- **End card only**: `./make_v2.sh end` renders the end segment, trims the existing video to the end card start frame (`trim=end_frame=N`), concats, re-muxes.
- Exports: chat copy `libx264 -preset slow -crf 23 -maxrate 9M -bufsize 18M -c:a copy`; small copy `-b:v 2200k -maxrate 2200k -bufsize 4400k -c:a aac -b:a 128k`.
- Contact sheet: render single frames at chosen times through the same renderer, scale each to 270x480, tile 8 per row.

## 13. Quality checks

- ffprobe: 1080x1920, 30 fps, expected frame count (2048 in the reference), duration matches the timeline.
- Loudness: `ebur128=peak=true` on master WAV and each export. Target -14 LUFS integrated, true peak at or below -1 dBTP on the WAV.
- 3 s window loudness spread: reference p10 -14.9, p90 -13.3 LUFS.
- Gap floor: measure RMS in gaps between phrases; expect low room tone, no digital silence (about -53 dBFS in the reference master).
- Take match: RMS third octave deviation between takes over 125 Hz to 6.3 kHz after EQ match (reference 1.0 dB).
- Noise floor per take before and after denoise.
- Contact sheet review of captions, highlights, card framing, hook and end card.
- Listening check: the reference audio was checked numerically and by spectrogram only, not by ear. (Recommendation: add a listening pass.)
- Judgment flags to surface to the creator: leftover faint filler after a word, kept laughs, censoring, whooshes on or off, end card hold length.

## 14. Deliverables per draft

- Master MP4, chat size MP4, small MP4.
- End card still (PNG).
- Contact sheet PNG.
- Cut list (markdown): transcript as used with source and output times, lines moved, cuts made, shot list, how to re-render sections.
- Audio report (markdown): per take raw loudness, peak, noise floor, after denoise, final loudness, chain summary, caveats.

## 15. Acceptance criteria

1. Upload of rotated phone HEVC clips, screenshots, a screen recording and two voice takes produces a 1080x1920 30 fps MP4.
2. Voice takes from different rooms and mics end up matched in tone (band error near 1 dB) and level.
3. Fillers, stammers and dead air are removed; laughs and reactions can be kept; no line is reordered without creator approval.
4. Cut points follow energy detection, with Whisper used for words and caption timing.
5. Gaps carry room tone; final loudness is -14 LUFS integrated, within about 0.5 LU, and WAV true peak is at or below -1 dBTP.
6. The reel opens on the chosen hook clip under the first line, with the hook swappable through a hook config and a hook only re-render.
7. Shots follow the voice: screen content when mentioned, pun or gag shots on matching words, screenshot cards zoomed and highlighted on the phrase being said.
8. Captions use the preset style (heavy sans plus italic serif, cream text, accent punch word), appear word by word in sync, and stay legible over footage.
9. End card shows logo, brand name and @handle from the brand kit, and can be re-rendered alone with a configurable hold.
10. Whooshes are optional and, when on, sit quietly under cuts.
11. Each draft ships with contact sheet, cut list and audio report, and nothing is published automatically.
12. Only the creator's own footage is used unless they ask for stock.

## 16. Not specified in the reference

- How the per take input gain (+8 dB, +10 dB) was chosen.
- The exact energy thresholds used for cut points.
- Where the RNNoise model files came from.
- The app's UI, accounts, storage and hosting (the reference was scripts run by an editor agent).
- Any automatic shot selection model; shot choice was by editorial judgment.
