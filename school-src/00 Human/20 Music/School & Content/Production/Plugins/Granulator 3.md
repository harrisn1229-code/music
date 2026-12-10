---
type: plugin
title: "Granulator 3"
category: Instrument
vendor: "Max for Live"
tags: [plugin]
depth_linked: true
video_enriched: true
owned: true
owned_source: ableton-suite
owned_checked: 2026-07-27
---

# Granulator 3

**Category:** Instrument
**Vendor:** Max for Live

## What it is

Ableton's single-device granular sampler (free in the Live 12 Suite, Packs tab). Replaces the [[Granulator II]] / [[GranulatorInput II]] / [[GranulatorFollow II]] trio.

- Load a sample and it plays overlapping, looping or stacked grains from it.
- Built in: position, grain size, LFO and per-key modulation.
- No companion device needed for live-input capture or follow-modulation.

## What it's used for

- Granular synthesis on any sample: vocals, sound-design sessions, drum-kit textures.
- **Pads**, chorused / stereo-spread grain washes, glitchy stuttering slices, evolving ambient textures.

## FX chain notes

- Sits as the instrument source.
- Often followed by a multiband glue compressor and/or a reverb send to extend the texture.
- Resample to a new audio/MIDI track once you find a good variation.

## Techniques

### Grain modes and basics

- **Three grain modes**
  - **Classic** — overlaps grains, consistent sustained sound.
  - **Loop** — no overlap; the Reverse chance-of-reverse-playback option lives here.
  - **Cloud** — stacks simultaneous grain instances (density knob), most sustained and pad-like.
  — dnksaus, [granulate EVERYTHING](https://www.youtube.com/watch?v=ZVLM1XMT6Z0)
- **Tune the sample to play as a pad**
  - Default: every key transposes the sample.
  - Find the sample's real pitch with a tuner and pitch it to match for a static pad.
  - **Glide** — turn on Mono, turn up the Glide knob for portamento between held notes.
  → [[Sound Palette]] — dnksaus, [granulate EVERYTHING](https://www.youtube.com/watch?v=ZVLM1XMT6Z0)
- **Tempo-sync grain size (millisecond hack)**
  - Grain size has no sync option.
  - Highlight a note value (e.g. a quarter note) in the arrangement and read its duration in ms (bottom-left of screen).
  - Type that number into Grain Size to lock the grain rate to the grid.
  — dnksaus, [granulate EVERYTHING](https://www.youtube.com/watch?v=ZVLM1XMT6Z0)
- **Shape knob = grain envelope character**
  - Default **50%**; reshapes each grain's amplitude curve.
  - Classic mode: lower = pointy downward-ramp grain, higher = upward-ramp grain.
  - **Negative Shape modulation** turns a plucky shape back toward regular over the note's length.
  - Pair it with grain-size modulation (small → normal) for a natural pluck-to-sustain transition.
  — dnksaus, [granulate EVERYTHING](https://www.youtube.com/watch?v=ZVLM1XMT6Z0)

### Variation, Key and modulation

- **Variation knob + orange parameters**
  - Turning up **Variation** shows (in orange) which parameters randomize per grain.
  - **Position** — varies by default.
  - **Grain size** — add variance for texture.
  - **TR (transposition)** — variance gives a built-in chorus (Cloud mode only).
  - **Volume** — variance gives dynamic movement.
  - **Spread** — different pitch in right and left ear, for an icy widened cloud.
  → [[Randomized Rack Design]], [[Width and Stereo]] — dnksaus, [granulate EVERYTHING](https://www.youtube.com/watch?v=ZVLM1XMT6Z0)
- **Key modulation on Transpose, Filter Frequency, Position**
  - Click a knob while the dynamic modulation bar is active to show its **Key** amount.
  - At 100% the parameter changes on every note (default for Transpose).
  - Set Key to 0 on Transpose and Filter Frequency for a fixed pitch/tone across the keyboard.
  - **Position with Key up is the standout trick** — each key jumps to a different point in the sample instead of transposing. Like an ethereal, non-transient-locked [[Simpler]] Slice mode. Great vocal-chop source.
  - No exact formula for how far Key moves Position; set by ear.
  - With Glide on, it glides between slices, not pitches; grain size controls how fast the perceived position changes.
  — dnksaus, [granulate EVERYTHING](https://www.youtube.com/watch?v=ZVLM1XMT6Z0)
- **Note pitch-bend still transposes with Key off**
  - Key = 0 stops per-note transposition, but the MPE tab's Note pitch-bend lane still bends pitch and can be automated (e.g. a scripted octave-down swoop).
  - Bending transposition also changes grain size: 76.1 ms at 0 semitones, half that at +12.
  — dnksaus, [granulate EVERYTHING](https://www.youtube.com/watch?v=ZVLM1XMT6Z0)
- **Scan + LFO for glitch texture**
  - **Scan** auto-scrubs the read position (1× = natural rate; ~0.25× for a slow crawl).
  - Run the built-in **LFO** on grain size and/or position at the same time for a glitchy, evolving texture.
  - The LFO can differ **per ear**, so drift is independent in each channel (extra width).
  → [[LFO]], [[Width and Stereo]] — dnksaus, [granulate EVERYTHING](https://www.youtube.com/watch?v=ZVLM1XMT6Z0)
- **Now MPE-capable** — accepts MPE expression data directly, beyond the Key-amount tricks above.
- **Instant-wildness randomization recipe**
  - LFO in **Random** mode, Rate turned down a little.
  - **Stereo** up (different per ear).
  - **Variation** maxed, LFO amount maxed.
  - Second, independent source for the Scan + LFO recipe above.
  → [[Randomized Rack Design]] — dnksaus, [Live 12 has more features than you think...](https://www.youtube.com/watch?v=TwkIhzIqho8)

### Workflows

- **Vocal-chop filler with an Operator sub**
  1. Take a vocal one-shot from a sample pack (e.g. a jungle/breaks pack).
  2. Run it through Granulator 3.
  3. Layer an [[Operator]] sub underneath.
  4. Crunch the pair with [[Multiband Dynamics]].
  - Result: a small background texture that reads like it's finishing a phrase ("complete the sentence") without competing with the lead.
  → [[Operator]], [[Multiband Dynamics]] — dnksaus, [How to Sound Design G JONES Style](https://www.youtube.com/watch?v=d6d7VA0jAW0)
- **Live-tweaked texture pass from a consolidated foley file**
  1. Drag foley one-shots onto a dashed grid so they play back-to-back.
  2. Consolidate into one file and drop it into Granulator 3, with multiband compression after it.
  3. Record a fresh audio track while turning **Variation** up, mapping a **random LFO** that differs per ear (stereo), and adjusting **Spread** live.
  - Captures an evolving performance instead of one static setting; same Variation and per-ear-LFO mechanics as above.
  → [[Ambient Texture and Field Recording]] — dnksaus, [Texturing Your Tracks in Ableton](https://www.youtube.com/watch?v=9Bab-gq4E00)
- **Live-resample a drum kit into itself**
  - Turn on the **I/O** section to resample live input from another playing track (source = drum-kit track, "post effects" off). Trick credited to Nicholas Théo's channel.
  - Pair with an [[LFO]] in **Square** mode (skewed shape) set to capture every 2 bars, so it keeps re-grabbing fresh material hands-off.
  - Feeds a live-generative texture layer.
  → [[Randomized Rack Design]] — dnksaus, [granulate EVERYTHING](https://www.youtube.com/watch?v=ZVLM1XMT6Z0)
- **Drum-pattern variety, then granulate**
  1. Drag a batch of drum clips from the [[Sample Browser and Clips Workflow|Clips tab]] into Session View (Decap stock kits work well).
  2. Select them all and open Follow Action (Shift+Tab).
  3. Set **Unlink**, quarter-note length, next clip **Any** (random), **Legato on** (switches keep playback position).
  4. Feed the shuffling result into a fresh Granulator for texture.
  → [[Randomized Rack Design]] — dnksaus, [granulate EVERYTHING](https://www.youtube.com/watch?v=ZVLM1XMT6Z0)

### Glue and related devices

- **Glue preference: Multiband Dynamics over OTT** — dnksaus reaches for the [[Multiband Dynamics]] multiband-compression preset first ("a nice glue"); gentler when [[OTT]]'s extreme up/down character is too much. → [[Multiband Dynamics]] — dnksaus, [granulate EVERYTHING](https://www.youtube.com/watch?v=ZVLM1XMT6Z0)
- **Granular Mirror Maze (free Max for Live, unowned)**
  - Post-processing granular-flavoured delay, not a sampler; demoed on [[Wavetable]].
  - Randomizes delay time via a Max Delay control; a **Scrub** knob sets how fast.
  - Parallel to Granulator 3's grain-size knob, but applied to an already-playing signal.
  - Worth testing against Granulator 3 after a delay send.
  → [[Plugin Wishlist]] — dnksaus, [10 Devices You Should Know About (Max For Live)](https://www.youtube.com/watch?v=B0i_S4jbhso)

## See also


- Plugins: [[Granulator II]] · [[GranulatorInput II]] · [[GranulatorFollow II]] (the older 3-device version this replaces) · [[LFO]] · [[Simpler]] · [[Multiband Dynamics]] · [[OTT]]
- Techniques: [[Randomized Rack Design]] · [[Ambient Texture and Field Recording]] · [[Sampling and Sound Selection]]
- Palette: [[TEXTURE Slot]] · [[Sound Palette]]
