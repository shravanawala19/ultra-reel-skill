---
name: ultra-reel
description: >-
  Creates high-retention, editorial-grade 9:16 Instagram Reels (1080×1920, 30 fps)
  modeled after the RouteMap v1 style: continuous GSAP camera world, Bricolage Grotesque
  + JetBrains Mono typography, floating boxless headlines in the top safe zone, dramatic
  fog/spotlight tension shifts, a real iPhone device mockup beat, custom 120 BPM Node.js
  electronic score + SFX, neural Edge-TTS voiceover, and 4-worker Puppeteer MP4 rendering.
  Use whenever the user asks for an "ultra-reel", a viral product/app Reel, or a video
  in the RouteMap v1 style.
---

# Ultra-Reel — Editorial High-Retention App Reel Engine

Produces **1080×1920 (9:16), 30 fps** Instagram Reels with a matte editorial dark aesthetic, continuous camera movement, and tight 7-beat storytelling.

---

## 1. Visual & Typographic DNA (Never Deviate)

- **Canvas:** `1080×1920`, `overflow: hidden`, `background: #141517`.
- **Fonts:**
  - Display & Headlines: `'Bricolage Grotesque'` (`500`, `600`, `700`, `800`)
  - Timers, distances, tabular stats: `'JetBrains Mono'` (`500`, `700`) with `font-variant-numeric: tabular-nums`
- **Palette:**
  - Background: `#141517` · Surfaces: `#1C1D20`, `#25272C`
  - Primary Text: `#F4F4F2` · Muted Text: `#9A9DA6`
  - Single Lead Accent: `#FF5E2B` (or the product's single primary brand hue)
  - Semantic only: `#0A84FF` (info/roads), `#30D158` (live/success), `#FF453A` (danger/alert)
  - **No neon glows, no multi-hue gradients, no sci-fi grid overlays.**
- **Captions / Headlines:**
  - Sit in the **top safe zone** (`top: 300px; left: 72px; right: 72px; text-align: center;`), avoiding the top 14% (`269px`) and bottom 20% (`384px`) Reels UI overlays.
  - **No dark pill box behind headlines.** Render clean `76px` (`font-weight: 600`, `letter-spacing: -2px`, `line-height: 1.06`) text directly over the scene, with **at most one `#FF5E2B` accent phrase** per headline and optional `36px` `#9A9DA6` subtitle (`text-shadow: 0 8px 24px rgba(0,0,0,0.7)`).

---

## 2. The 7-Beat Storyline Formula (~29 s, 120 BPM)

Every Ultra-Reel follows this exact emotional & pacing arc:

| Beat | Time | Purpose | Visual & Camera |
|---|---|---|---|
| **1. Hook** | `0.0–2.0 s` | Immediate contradiction or big number | Tight zoom on the pain/problem; bold 4–6 word headline |
| **2. Proof Race** | `2.0–6.0 s` | Quantify the gap immediately | Camera pulls back; live comparison HUD (`Old Way` vs `Product`) + savings badge (`31 min saved`) |
| **3. Tension** | `6.0–10.0 s` | Show why people fail without the product | `#fog-layer` radial spotlight closes in; music drops to kick/bass only; floating doubt bubble |
| **4. Product Reveal** | `10.0–16.0 s` | Show the real app solving it | Real iPhone device frame (with Dynamic Island) slides up in center, showing live interactive product UI |
| **5. Superpower** | `16.0–21.0 s` | Stress-test / edge-case proof | `#offline-dim` or stress state; compact notification/banner showing it still works |
| **6. Social / Share** | `21.0–25.0 s` | Multiplayer / DM shareability trigger | Live friend/collaborator marker + status toast (`Accepted` / `Live`) |
| **7. CTA + Loop** | `25.0–29.0 s` | Memorable 2-line tagline + seamless loop | Camera returns smoothly to frame-0 coordinates; crisp white pill CTA (`Comment <KEY>` + short URL) |

---

## 3. Production Workflow

### Step 1: Plan First (Wait for Approval if Requested)
Write a concise beat table (time, VO line, visual, SFX) and confirm voice/length before rendering.

### Step 2: Generate Background Music, SFX & Neural Voiceover
1. **Background Music + Beat-Synced SFX (`templates/make_audio.mjs`):**
   - Run `node templates/make_audio.mjs` to synthesize a **120 BPM** (`0.5 s`/beat) stereo groove (`audio.wav`, 44.1 kHz 16-bit PCM) in D minor / F major (`D2 73.42 Hz`, `Bb1 58.27 Hz`, `C2 65.41 Hz`):
     - Punchy kick drum (`46 + 115*exp(-dt*28)` Hz), crisp off-beat hi-hats, and sub-bass pulse.
     - **Beat 3 tension drop (`6.0–10.0 s`)**: strips hi-hats and halves kick/bass energy while `#fog-layer` closes in.
     - **Beat-synced SFX**: filtered-noise whooshes on transitions, stereo-panned UI chimes on taps/pins, and a warm Dm7 chord swell (`D4, F4, A4, C5`) on Beat 7 (`25.2 s`), with a `0.05 s` fade-in and `0.2 s` fade-out for a seamless loop.
2. **Voiceover Narration + Sidechain Ducking (`templates/make_voiceover.py`):**
   - Uses `edge-tts` (`en-US-AndrewNeural` at `rate="+10%"`, or override via `VO_VOICE` / `VO_RATE` / `VO_SCRIPT_JSON`).
   - Measures each clip's exact duration with `ffprobe`; if a line exceeds its beat window (`max_dur`), applies `atempo` (up to `1.35x`) so narration never bleeds across cuts.
   - Delays each line to its beat timestamp (`adelay`), applies broadcast polish (`highpass=f=90`, `acompressor=threshold=-18dB:ratio=3:attack=5:release=60`, `volume=1.35`), and outputs `voiceover.wav`.
   - Mixes `audio.wav` (`volume=0.58`) with `voiceover.wav` using `ffmpeg` **`sidechaincompress`** (`threshold=0.03:ratio=5:attack=15:release=220`) + `alimiter=limit=0.95` → `audio_with_vo.wav` so the music ducks cleanly under every spoken word.

### Step 3: Build `index.html` (Continuous GSAP World)
- One `#world` container transformed by GSAP (`x`, `y`, `scale`) on a `DURATION = 29.0` paused timeline (`tl`).
- Expose `window.OPENER = { ready: true, DURATION, tl, seek(t) }` so the frame exporter can deterministically seek every frame (`?clean=1` pauses autoplay).
- Use `power3.out` / `power2.inOut` easing — never bounce overshoot or layout-property transitions.

### Step 4: Render & Visual QA (`templates/render.mjs`)
1. Run 4 parallel `puppeteer-core` headless Chrome workers to capture `870` frames (`1080×1920`, `30 fps`) + 9 beat snapshots (`contact_sheet.png`).
2. Inspect `contact_sheet.png` with `read_file` to verify safe zones, typography, and contrast across every beat.
3. Encode with `ffmpeg` (`libx264 -preset medium -crf 17 -pix_fmt yuv420p -c:a aac -b:a 192k -movflags +faststart`), delete temporary frames, and deliver the final `.mp4` + IG caption/hashtags.
