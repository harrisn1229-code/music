---
id: sound-design
title: Sound Design
subtitle: What sounds are made of, and how to control them
shelf: classes
class: "6"
---

Most producers meet sound design as a list of recipes: a preset to load, a compressor setting copied from a chain, a patch described as "saw, filter, pluck". Recipes work until the moment they don't, and then there is nothing to reason from. This book is about the layer underneath. It asks what a synthesiser is actually doing when you hold a note, and what a compressor is actually doing when the meter moves, so that a recipe becomes a set of decisions you can change.

The book has two parts. The first follows a synthesiser from its three basic blocks through envelopes, modulation and thickness, and ends with the four methods of making a sound: subtractive, FM, wavetable and granular. The second part is shorter and covers the compressor: what it is, how a limiter is only an extreme version of it, how to choose between a few common variants, and what order to put them in. Neither part assumes the other, and neither assumes any earlier study. If you can play a note on a keyboard and open a plugin, you have enough.

The synthesis part is best read with an instrument open beside you. This is the one subject where reading alone does not quite work: the ear has to connect a knob to a change in sound, and no page can do that for you. The "Try it" boxes are small and concrete for that reason. Plugin names such as Analog, Wavetable, Operator, Serum 2 and Granulator 3 appear as examples, but every idea transfers to whatever you own.

# Signal Path & Synthesis Methods
<!-- course: 13 -->

A synthesiser can look like a wall of knobs, and a preset browser can hide that wall entirely. This part takes it apart. It begins with the three blocks that every subtractive synth shares, adds the things that move those blocks (envelopes and LFOs), looks at how thickness is built, and finishes with the four distinct methods of generating a sound. The aim is the difference between following a patch recipe and knowing why it works well enough to write your own.

## The Path
<!-- lesson: 13.1 -->

Every subtractive synthesiser you will ever use is the same chain of three blocks, in the same order, with a different panel drawn around it:

**Oscillator, then filter, then amplifier.**

Generate a raw tone. Remove some of it. Control how loud it is over time. Envelopes, LFOs, modulation matrices and macros all exist to move those three blocks while a note is held. Once this is internalised, a synth stops being a wall of knobs and becomes a familiar instrument in a new skin.

### The three blocks

| Block | Job | The question it answers |
|---|---|---|
| Oscillator | Generates a raw, harmonically rich waveform | What is the sound made of? |
| Filter | Removes harmonics, usually the highs | What is the tone? |
| Amplifier | Controls level over time | What is the shape? |

The oscillator stage often holds more than one source: two or three oscillators, a sub oscillator, and a noise generator. These are summed together before they reach the filter. Noise is not a pitched oscillator at all. A short burst of filtered noise at the start of a note is one of the cheapest ways to make a synth sound less synthetic.

### What moves the blocks

Envelopes and LFOs do not sit inside the audio path. They sit alongside it and move the blocks. An envelope drives the amplifier, and nothing is audible without it: an amplifier at zero is silence, which is why "I can't hear anything" is so often a dead amp envelope. A second envelope usually drives the filter's cutoff, and that is where most of a patch's character comes from. LFOs go wherever you point them: on pitch for vibrato, on cutoff for movement, on amplitude for tremolo.

```
          OSC(s)  ->  FILTER  ->  AMPLIFIER  ->  out
            ^           ^            ^
         LFO / env   filter env    amp env
         (pitch)     (cutoff)      (level)
```

Different synths dress the blocks differently. Analog, Wavetable, Drift, Serum 2 and the Juno-style Model 84 all have an oscillator section, a filter section and an amp with its own ADSR. Operator is the informative exception: it is FM, so its "oscillators" modulate one another rather than summing, but its filter and amp stages still behave the same way.

### Why the order matters

Putting the filter before the amp means the filter shapes the tone while the note is still at full level, and the amp then shapes the result. If the amp came first, a fast amp decay would leave the filter nothing to work on.

The more important consequence is in the middle block. **A filter can only remove harmonics the oscillator generated.** A sine wave has one harmonic, the fundamental, so no filter can make it brighter: there is nothing above the fundamental to let through. This is why patches usually start from saws, which carry the most harmonic content and so offer the filter the most to carve, and it is the reason FM synthesis had to be invented at all. Subtractive can only subtract.

The four basic waveforms make the point audibly. A sine is the fundamental alone. A triangle has odd harmonics that fall away quickly. A square has odd harmonics only, which is what gives it a hollow, clarinet-like quality. A saw has all harmonics, falling away gradually, and sounds bright and full. Play each through a wide-open filter and then close the filter to the same cutoff on each: how much is left afterwards is the harmonic content.

### The three classic problems

With the path in mind, three common complaints stop being mysterious.

"The patch has no attack" means the amp envelope's attack is too slow, or the filter envelope is opening more slowly than the amp. "It sounds dull no matter what I do to the filter" means the oscillator is not generating enough harmonics, whether through a poor waveform choice or a sine. "It doesn't evolve" means nothing is modulating anything; a held note with static blocks is a static sound.

> **Try it.** On a synth with a simple panel, such as Analog, point at each of the three blocks and say which envelope drives which. Then play all four waveforms through a wide-open filter, set the same cutoff on each, and listen to how much of each remains. Finally close the oscillator entirely and push the resonance until the filter self-oscillates into a sine.

> **In short.** A subtractive synth is oscillator, filter, amplifier, in that order, with envelopes and LFOs moving the blocks from the side. The amp envelope makes any sound audible at all; the filter envelope supplies most of the character. Because a filter can only remove what the oscillator made, the waveform you start on sets the ceiling on brightness.

## Envelopes
<!-- lesson: 13.2 -->

An envelope is a shape drawn over time, triggered by a note and applied to a parameter. It is not a sound; it is a controller. Almost every disappointment with envelopes comes from one misunderstanding, so it is worth fixing first.

### Three times and one level

An ADSR envelope has four stages, and **only one of them is a level**.

| Stage | Type | What it does |
|---|---|---|
| Attack | Time | How long to rise from silence to full level after the key goes down |
| Decay | Time | How long to fall from full level down to the sustain level |
| Sustain | Level | The level held while the key stays down |
| Release | Time | How long to fall from the sustain level to silence after the key comes up |

Read it as a sentence: rise over A, fall over D until you reach S, hold there, then fall to zero over R.

The usual error is to file decay as a level, which makes the decay knob seem broken. Decay is a time because it describes a journey, from the peak down to the sustain level. Sustain is a destination, not a duration, and it is the only stage with no time of its own: it lasts exactly as long as you hold the key. Set sustain to 100% and the decay knob appears to do nothing, because the envelope has nowhere to fall to. That is not a fault; it is the definition.

### Two envelopes, two jobs

Every subtractive patch uses at least two envelopes. The amp envelope controls loudness over time and is mandatory. The filter envelope controls brightness over time and is where character lives. The filter envelope has one extra control, the **envelope amount** (sometimes called depth), which scales how far the envelope pushes the cutoff. It can usually go negative, in which case the filter closes on the attack instead of opening, a distinctive and underused sound.

An amp envelope alone gives you a shape. The filter envelope gives you a sound that changes while it plays, and that change is what "snap" actually is.

### Four shapes worth knowing

Most patches are a variation on one of four shapes.

**Pluck.** Attack at zero, a short decay, **sustain at zero**, a short release. All the energy is at the front of the note and then it is gone, and that is precisely what "pluck" means. People remember attack and decay, but the sustain is the part that matters. Raise it and the note holds, and you have a bass rather than a pluck. Copy the same shape onto the filter envelope with a healthy envelope amount and you get the bright-then-dark snap that sells it.

**Pad.** A slow attack, a long decay, a high sustain and a long release. The note swells in and lingers. A pad with a fast attack is not a pad but an organ.

**Organ or stab.** Attack zero, decay irrelevant, sustain at 100%, release zero. The sound is fully on while the key is held and fully off when it is released. Decay does nothing here because sustain is already at maximum, which is the reason the decay knob sometimes seems dead.

**Bass.** Attack zero, a medium decay, moderate sustain, a short release. It is instant, with some weight at the front and a controlled tail. Keep the release short: a long one smears each note into the next and is the commonest cause of muddy low end.

### Going further

Many synths extend the shape. DAHDSR adds a delay before the attack and a hold at the peak; delay is useful for staggering layers so they do not all arrive at once. Segments can often be bent from linear to exponential, and since real acoustic decay is exponential, a linear decay tends to read as synthetic, which is occasionally exactly what you want. Spare envelopes can be routed anywhere through a modulation matrix: wavetable position, FM amount, pan, effect depth. And routing velocity to the filter envelope's amount makes a patch feel played rather than typed, because a harder hit opens brighter.

> **Try it.** From an initialised patch on a saw wave, build all four shapes using the amp envelope only, and for each say aloud what sustain is set to and why. Then add a filter envelope to the pluck and sweep the envelope amount until it truly snaps. Finally raise the pluck's sustain and hear it stop being a pluck.

> **In short.** Attack, decay and release are times; sustain is the only level, and decay is a journey from the peak down to it. A pluck is sustain at zero, and what separates a patch from a mere volume shape is the filter envelope with a good envelope amount. Pluck, pad, organ and bass cover most of what you will build.

## Movement and Thickness
<!-- lesson: 13.3 -->

A patch with nothing moving is a static sound however good the oscillator is. This chapter covers the two things that bring a patch to life: modulation, which makes a sound evolve, and voice stacking, which makes it thick.

### What an LFO is

A Low Frequency Oscillator is an oscillator running below the range of hearing, roughly under 20 Hz, and wired to **modulate a parameter** instead of being heard as a tone. It is the same circuit as an audio oscillator, just slow, and connected to a knob rather than to the output. You never hear the LFO. You hear what it moves.

That points to something worth remembering: the line between modulation and audio is only speed. Push an LFO past about 20 Hz and it stops sounding like movement and starts sounding like tone, at which point you have built FM synthesis. The next chapter returns to this.

The destination changes everything. The same LFO on pitch gives vibrato, subtle with a fade-in or a siren if extreme. On filter cutoff it gives movement, a wub or a sweeping pad. On amplitude it gives tremolo, or a gated stutter with a square wave. On pulse width it gives the classic chorusy thickening. On wavetable position it gives a morphing timbre. The main controls are rate (free-running in hertz or synced to the tempo), shape, depth, phase, retrigger and fade-in. Tempo sync is the single most useful setting: an LFO at an eighth or a quarter note locks the movement to the groove, where the same LFO free-running fights it.

### Modulate timbre, not level

Suppose you want a pad that evolves across eight bars. "Use an LFO" is the incomplete answer, because it has no target. The target is the thing that matters: **modulate the timbre, not the level.** A slow LFO or a long envelope on filter cutoff or wavetable position makes a sound seem alive. Changes in level are heard as volume automation.

To stop the movement from repeating obviously, layer modulators at different rates. An LFO lasting eight bars or more on cutoff gives the broad sweep, while a second one lasting one or two bars on wavetable position adds detail. It also helps to mix in an envelope, because an LFO is periodic and eventually reveals its loop, whereas an envelope fires once per note and does not. A little random drift on pitch, where the synth offers it, adds a final layer.

Modulators are not only LFOs. Velocity, aftertouch, the mod wheel, note number and random-per-note values are all sources. Some of the best routings have nothing to do with LFOs: velocity to filter envelope amount makes harder playing brighter; note number to cutoff (key tracking) stops high notes sounding muffled; the mod wheel on LFO depth puts vibrato under your hand; and a tiny random-per-note pitch offset breaks up the machine-gun effect on repeated notes. You can even modulate a modulator, for instance an envelope on an LFO's depth, which gives vibrato that fades in rather than starting at full strength from the first instant.

### Unison and detune

Thickness is built by a different mechanism. **Unison** stacks several copies of the same oscillator on one note. **Detune** spreads those copies slightly apart in pitch. People credit detune, but unison is doing the work, and the two only function together. **Unison without detune does almost nothing**: identical copies at the same pitch simply sum to the same waveform, only louder.

The thickening comes entirely from the copies being slightly out of tune with each other. They drift in and out of phase and produce a slow beating, and the ear reads that beating as "big". More voices and more detune make it bigger: three to five voices give warmth, seven to sixteen give a supersaw wall, a small detune sounds warm and a large one seasick. A spread control pans the copies across the stereo field.

Two costs come with this. First, wide detuned voices can partially cancel when summed to mono, so always check. Second, and more important in bass-heavy music, detune below roughly 150 Hz produces a beating that reads as wobbly and unstable low end. **Keep subs and 808s mono with no detune.** Detuning the low fundamental turns a defined pitch into a beating, undefined smear. If you want a wide bass, layer a clean mono sub under a detuned, wide upper layer.

Each unison voice is a complete signal path, so a sixteen-voice unison patch playing a four-note chord is sixty-four oscillator-filter-amp chains. Drop voices on parts that do not need width, and print the part to audio when CPU matters.

> **Try it.** On Serum 2 or DUNE 3, take a saw and walk unison from one voice up to seven with detune at zero; almost nothing happens. Then bring detune up and hear it thicken. Check the result in mono. For movement, build a pad on Wavetable with one slow LFO on cutoff and one faster LFO on position, hold a chord for sixteen bars, then remove the position LFO and hear how much deader it becomes.

> **In short.** An LFO is an oscillator wired to a parameter, and what you hear is the parameter moving; modulate timbre rather than level, and layer rates so nothing repeats obviously. Unison stacks copies and detune makes them beat, so unison without detune does almost nothing. Keep sub bass mono and undetuned.

## The Four Methods
<!-- lesson: 13.4 -->

There are four main ways of making a sound, and each is defined by something it can do that the others cannot.

### Subtractive: start rich, take away

Subtractive synthesis starts with more than you need and removes the excess. It generates a harmonically rich waveform, a saw or a square, and uses a filter to remove harmonics until what is left is the sound you wanted. It is sculpture rather than construction, and it dominates for three reasons. It maps onto how hearing works, since removing highs reads as further away, duller and warmer, the same cues real acoustics produce. It is cheap, needing only a few oscillators and a filter, which is why it existed in analogue hardware long before digital synthesis. And it is predictable: turn the cutoff down and it gets darker, every time.

Its limitation defines it. A filter can only remove harmonics the oscillator already generated, so starting from a sine, nothing will brighten it. It also means that inharmonic content is essentially unreachable. Saw and square waves have harmonics at whole-number multiples of the fundamental, and filtering can only attenuate those, never move them to non-integer positions.

The standard recipe is almost always the same, with different numbers. Pick a waveform for its harmonic content. Add a second oscillator, detuned for thickness or an octave down for weight. Set a low-pass cutoff roughly where you want the brightness ceiling. Shape the amp envelope. Shape the filter envelope with its amount, which is the step that separates a patch from a tone. Add modulation. And only then, effects. Beginners tend to stop before the envelopes, which is where the sound actually lives.

Four patches are worth being able to build cold: a sub bass (sine or triangle, mono, no detune, fast attack, short release); a pluck (saw, fast filter decay, sustain zero, high envelope amount, matching amp envelope); a pad (two detuned saws, slow attack, high sustain, long release, a slow LFO on cutoff); and a supersaw lead (a saw with seven or more unison voices, moderate detune, wide spread, filter mostly open, mono and legato with glide). Build them from an initialised patch rather than browsing presets. Browsing teaches sound selection, while building teaches sound design, and only the second generalises. Presets remain the right tool under deadline; this is the other mode.

### FM: create what wasn't there

FM synthesis works the opposite way. **One oscillator modulates the frequency of another, generating new sidebands that were in neither source.** Subtractive removes; FM creates. It starts from sine waves, the simplest possible source, and builds harmonic content through modulation.

There are two roles. The carrier is the oscillator you hear. The modulator is wired to the carrier's frequency and is not heard directly. With a slow modulator the carrier's pitch wobbles, which is vibrato. Speed the modulator into the audio range and the wobble is no longer heard as movement but as new harmonic content: sidebands above and below the carrier. FM is just an LFO running too fast to hear as movement.

Two controls govern nearly everything. The **ratio** of modulator frequency to carrier frequency decides where the sidebands land, and so whether the result is harmonic or inharmonic. The **index**, or modulation depth, decides how many sidebands appear and how loud they are, so it works as the brightness knob. Put an envelope on the index and you get the classic DX7 electric piano: a bright bell-like attack decaying into a soft sine body.

With more than two operators, the wiring matters. An algorithm is a preset routing of which operators modulate which and which reach the output. Stacked chains produce complex, aggressive, hard-to-predict spectra; parallel carriers are smoother and more organ-like; mixed routings, with some modulation and a clean carrier for body, tend to be the most useful. Operator has four operators and eleven algorithms, and the diagram showing the routing is the patch's architecture, so read it before touching anything.

### Why FM does bells

The ratio explains why FM suits bells and subtractive does not. **Integer ratios** such as 1:1, 2:1 or 1:3 give harmonic sidebands, which land on whole-number multiples of the fundamental. The ear fuses them into one clear pitch, and the results are basses, electric pianos, organs and plucks. **Non-integer ratios** such as 1:1.41 give inharmonic sidebands that fall between the harmonics. The ear cannot fuse them into a single pitch, so the sound turns metallic and clangorous.

That matters because real bells, struck metal and glass are physically inharmonic: they vibrate in modes that are not whole-number multiples of a fundamental. FM puts partials in those same non-integer positions naturally. Subtractive cannot follow, because its oscillators are harmonic by construction and a filter can only attenuate existing partials; it cannot relocate one.

FM has a reputation for difficulty, and the reasons are fair. Its parameters are not perceptual: cutoff means "brightness", but "ratio 1.41 at index 6" means nothing until you have heard it. It is non-linear, so small ratio changes can transform a patch, where subtractive degrades gracefully. And random tweaking rarely converges. The practical way in is to load a preset, look at its algorithm and change one thing at a time: ratios first, index second, envelopes third. FM also covers more than bells: electric pianos, hard digital basses with a bite subtractive cannot produce, and, with the modulation at zero, a clean sine that makes a perfectly good 808 source.

### Wavetable: move the timbre at the source

A wavetable is an ordered array of single-cycle waveforms, often 64 or 256 of them, and a movable **position** selects which one the oscillator plays. Set the position statically and it is simply an ordinary oscillator on an unusual waveform. **Modulating position is the entire reason the method exists**, because the harmonic content itself changes while the pitch stays put. Subtractive imposes its movement downstream by filtering; wavetable generates it at the source.

The modulator you choose gives different results on position. A slow LFO gives an evolving pad. An envelope gives a bright attack settling into a mellow body. Velocity makes harder playing select a more aggressive waveform. The mod wheel gives hands-on control, and a very fast LFO moves into harsh, FM-adjacent territory. Because position changes which harmonics exist rather than filtering the existing ones, it often beats a cutoff sweep for a pad. Moving between positions can be interpolated, a smooth crossfade and the default, or stepped, which is glitchier and rhythmic when synced.

Two cautions apply. Most tables hold a few useful waveforms and a lot of transitional material, so find the two or three positions that sound right and modulate between those rather than sweeping the whole table. And on bass, sweeping position changes the fundamental's relative level, which reads as inconsistent volume; keep bass positions static or modulate them narrowly. The wavetable still runs into a filter and an amp envelope, so the signal path is unchanged: only the oscillator block is replaced.

### Granular: decouple time from pitch

Granular synthesis chops audio into very short grains, typically 1 to 100 ms, and replays them with independent control over **position, size, density and pitch**. Its defining property is that playback position and pitch become independent. In ordinary sample playback they are locked: half speed drops the sound an octave. Granular breaks that link, so you can freeze a moment indefinitely, stretch a one-second sample over ten seconds with no transposition, transpose without changing duration, or scatter the position into a cloud.

Glitch is one use, but it undersells the method. Grain size is the character control: roughly 1 to 10 ms is buzzy and pitched, 20 to 50 ms is smooth, and 100 ms or more leaves recognisable fragments of the source. Density sets how continuous the result is, and spray, the random jitter of position, makes it organic rather than mechanical. The best uses are pads and textures from almost any recording, ambient beds, time-stretching as sound design (twenty times slower sounds like a new instrument, not a stretch), and reverb-like tails.

Its best role is as a resampling target: print a chord or a vocal phrase, granulate it, find a good freeze point, print the result and treat it as new source material. Granular is CPU-hungry, so print early; source quality is everything, because noise and clipping become features of the texture; and granular textures usually sit under things, where one at low level does more for a track than one at the front.

### Choosing

All four are best understood by what they cannot do without help. Subtractive cannot create new harmonics or inharmonic content. FM can, at the cost of parameters that are hard to hear in advance. Wavetable moves the harmonic content at the oscillator itself. Granular lets any recording become an instrument.

> **Try it.** On Operator, use the simplest algorithm (one modulator into one carrier) at ratio 1:1 and sweep the index up from zero to hear harmonics appear on a sine. Move to 1:2, still harmonic, then to 1:1.41. The moment it turns metallic is the lesson. Then load one second of a bounce into Granulator 3, freeze the position and find three different instruments at 5, 40 and 150 ms grain sizes.

> **In short.** Subtractive starts rich and filters away, so it is predictable but cannot brighten a sine or produce inharmonic sounds. FM creates sidebands, and integer ratios give pitched sounds while non-integer ratios give bells and metal. Wavetable moves the timbre at the source through position modulation, and granular separates time from pitch so any sound can be frozen, stretched or scattered.

# Compressor Mechanics
<!-- course: 14 -->

Every chain you build already contains a compressor, which makes this one of the highest-return subjects in production despite being small. The first chapter is about what the device is, including the surprising fact that a limiter is the same device, and two ideas, knee and parallel processing, that change how you set it. The second chapter is about choosing between variants and putting the processors in the right order. The goal is for the settings in a chain to stop being recipes you follow and start being decisions you can change.

## What a Compressor Actually Is
<!-- lesson: 14.1 -->

A compressor turns down the loud parts so that the quiet parts can come up. Used well, it gives control, glue and, as an effect, colour. The art is matching gain, so that you judge the processing itself and not merely the jump in level. A louder signal nearly always sounds better, and a compressor with makeup gain applied is nearly always louder.

A useful way to hold the controls in your head is to imagine the compressor as a person. The threshold is the question "at what level do you want me to act?" The attack is "how fast do I move once triggered?" The ratio is "how much of the signal do you want me to take?" The release is "how fast do I relax?" And the output is "how loud should it be afterwards?"

If you want to understand one by hand, fake it with volume automation. Print a snare hit, drop the level of its tail by a few dB, and ramp it back up. The size of the drop is the ratio's work, and the length of the ramp back is the release.

### A limiter is a compressor

**A limiter is a compressor with a very high ratio, acting as a ceiling.** It is the same device at an extreme setting, not a different category of tool. A ratio of 20:1 with a fast attack already behaves much like a limiter; set one beside a limiter on the same source and the family resemblance is obvious. A ratio simply describes how much of the level above the threshold survives. At 4:1, every 4 dB over the threshold comes out as 1 dB over. As the ratio rises that survival shrinks until, effectively, nothing gets past.

This reframes the whole conversation about the end of a master chain. A limiter is not a special mastering object. It is a compressor squashing so hard that nothing remains for anyone else to do. That is why a limiter on the 2-bus is a decision with consequences, and why the recurring lesson is that what you do leading up to the limiter matters more than the limiter, and that it often comes off the mix before the file goes to mastering. A limiter left on from the first minute of a mix colours every decision made beneath it, and those decisions change the moment it is removed.

### Hard knee and soft knee

Knee is the most routinely confused control. People describe it as "how extreme the compression is", but that describes the ratio. **Knee is how abruptly the ratio engages.**

A **hard knee** applies the full ratio the instant the signal crosses the threshold. Below it, nothing; above it, everything. A **soft knee** eases the ratio in over a window on either side of the threshold, so compression starts gently before the threshold is properly reached and arrives at its full ratio gradually.

The practical difference is audibility. A soft knee is transparent: there is no obvious moment at which the compressor starts working, so it suits levelling a vocal or gluing a mix bus. A hard knee is for catching peaks, or for the times you want to hear the compressor working, as in a drum bus where the grab is part of the sound. Knee is a large part of why two compressors at identical threshold and ratio can sound different.

### Parallel compression

The third idea answers an old trade-off. Serial compression always gives something up: it trades transients for control. **Parallel compression** sidesteps the trade by duplicating the signal, crushing one copy, and blending it underneath the untouched original. The dry path keeps its transients, so you get density and sustained detail without losing punch.

It behaves like **upward** compression: lifting the quiet parts rather than pushing the loud ones down. That is why the crushed path can be treated absurdly hard, even to the point of sounding ugly on its own, and the blend still sounds natural. A common way to set it is to bring the blend up from silence until you feel the effect and then back off by about a decibel; a mute test should make you miss it, not hear it. The same logic helps in unexpected places, such as on a rolled drum passage, where the crushed layer pulls the quieter ghost notes up with the main accents.

In practice there are two ways to build it. The traditional one is a return track with a fully wet compressor on it, fed by sends. Sends let you be selective: a drum crush wants the kick, snare and toms but usually not the hats and cymbals, which turn splatty. The second is a single device with a dry/wet control.

Ableton's stock Compressor has a Dry/Wet knob, so it needs no return track at all, and many plugins have a mix or dry-gain control for the same job. The two approaches should behave the same, which is easy to confirm by setting them up side by side on drums with the knob around 50% and null-testing. The return track gives you more flexibility, and the knob gives you speed and tidiness. Decide which you would actually keep in a session.

> **Try it.** Put a compressor on a drum bus, set a ratio and threshold, and A/B hard against soft knee without changing anything else; say which one you can hear working. Then build parallel compression twice on the same source, once on a return track and once with the dry/wet knob near 50%, and check that they match.

> **In short.** A compressor tells quiet parts from loud ones, and a limiter is the same machine with a very high ratio acting as a ceiling. Knee is how abruptly the ratio switches on: soft for transparency, hard for catching peaks or being heard. Parallel compression blends a crushed copy under the dry original, adding density without sacrificing transients.

## Choosing and Ordering
<!-- lesson: 14.2 -->

Once the machine is understood, the next questions are which variant to reach for and where it belongs in a chain. This chapter works through three decisions: multiband or broadband, what saturation is actually doing, and the order of EQ, compression and de-essing.

### Multiband or broadband

A multiband compressor compresses one frequency range; a broadband compressor compresses the whole signal. That is the easy half. The reason the choice matters is the failure mode: with broadband, **one bad band drags everything down with it**. The compressor sees the peaks of the problem band and pulls the whole signal down to deal with them.

Take a vocal whose low-mids bloom on certain notes. A broadband compressor ducks the entire vocal on exactly those notes, including the top end that was perfectly fine. A multiband compressor works only on the offending range, leaving the rest alone. So the rule is to reach for multiband when only part of the spectrum has the dynamic problem. The same idea underlies other band-split tools: dynamic EQ and sidechaining only the sub band of a bass to a kick, leaving the upper harmonics free to move.

Multiband also has costs. It is more to set up, and heavy processing on the low-mids carries a side effect: the busiest, most overlapping region in a mix is also where reshaping a waveform can disturb perceived pitch, so listen for pitch stability as well as level.

### Saturation adds harmonics

Beyond "warmth", saturation does something specific. It **generates new harmonic content that was not in the source.** Which harmonics it generates is the choice you are really making.

**Even-order harmonics**, the second in particular, sit at octaves and read as warm and full. **Odd-order harmonics**, the third in particular, add edge and grit. That split turns saturation from a texture you like or dislike into a decision. For a warm bass you want to lean towards the even harmonics; for an aggressive one, towards the odd. As a rough guide from the way devices are built, tube circuits lean towards a strong second harmonic, which can read as an almost-doubling of the signal an octave higher and gives the fullness; transistor character is brighter and cuts through a busy mix. Many saturators have a tone or bias control that moves between the two characters, so find it and sweep it on one source.

Saturation also rounds off transient peaks. A saturated signal therefore reads louder and denser at the same meter reading, because the peaks are lower while the body is lifted. That is partly why saturation is used as a loudness tool, and it is a reminder that gain-matching matters here as much as with compression. One practical warning: saturation generates harmonics above whatever fundamental triggers it. Saturating a kick, for example, still puts harmonics into the low-mids, which can amplify a range you never meant to touch.

### Chain order

The last question is order. A vocal that is dull, uneven in level and sibilant needs three kinds of processing, and the order matters:

**Subtractive EQ, then compression, then de-essing, then tone-shaping EQ.**

Each step protects the next. Clean up first, with subtractive EQ, so the compressor is not reacting to rumble, mic bumps and breaths it was never meant to hear. This matches the usual rule of "compress first, EQ after", which keeps later tone changes from disturbing a compressor you have already set, with one exception: cut non-musical content before the compressor. Compression comes next to control the level.

De-essing goes after compression, and this is the step most people invert. Compression pulls the body of the vocal down, which raises the esses relative to everything else. Put the de-esser first and the compressor undoes its work; put it after and it catches sibilance at its new level. The final step is tone-shaping EQ, and boosts go last so that a presence lift does not get immediately squashed by the compressor.

Order within compression also matters. Splitting control across several gentle stages usually beats one deep one: the signal arrives at each stage already controlled, so each can be transparent, whereas a single compressor doing a lot of work must have its threshold low enough that peaks slam it, giving pumping and dead transients. If any one stage regularly does more than about 4 dB in a mix, the problem is likely upstream.

> **Try it.** Build the full vocal chain on a real take in the order above: subtractive EQ, compressor, de-esser, tone-shaping EQ. Then deliberately move the de-esser in front of the compressor, listen to the sibilance come back, and put it where it belongs. On a bass, find a saturator with a tone or bias control and push it towards even, then odd, and name the difference.

> **In short.** Use multiband when only part of the spectrum has the problem, because broadband drags the whole signal down with the bad band. Saturation generates new harmonics: even-order for warmth and fullness, odd-order for edge and grit, and it reads louder at the same meter. Order a vocal chain as subtractive EQ, compression, de-ess, then tone-shaping EQ, each step protecting the next.
