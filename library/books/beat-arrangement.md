---
id: beat-arrangement
title: Beat & Arrangement
subtitle: The beat, the line over it, the song around it
shelf: classes
class: "5"
---

This book follows the order in which a track actually gets built. First comes the beat: the drum sounds themselves, the way a quantised grid is made to feel like a person played it, and the way a short loop is given a shape of its own. Then comes the bass line, which is written around the finished groove and has to share a very small piece of the frequency range with the kick. Last comes the song around both: why a loop that delighted you at noon feels worthless by one o'clock, how to decide what leaves and when it returns, and how to join one section to the next without a stuck-on riser.

Nothing here assumes theory. The bass chapters ask you to hear a root note under a chord, and that is an ear skill you may be building in parallel, but no chord vocabulary is needed beyond naming the chords in a simple progression. The second part assumes the first: you write the bass after the drum groove is done, so the groove has to exist. The third part assumes both, because arranging a song means arranging a finished loop.

The three parts are really one idea at three scales. A drum loop is built in tiers, with a few obvious changes between each. A bass line gets a new rhythm, register and shape for every section. A whole song schedules its absences and keeps one thread running through its joins. When you notice the same habit returning, that is deliberate. Where the examples use a DAW, they lean on Ableton Live, because that is where they were worked out, but the reasoning carries to any sequencer.

Read a chapter at a sitting, and try the short exercise at the end of it before moving on. They are small on purpose.

# Drum Programming & Beat Construction
<!-- course: 10 -->

Drums are the first thing most producers touch and the last thing they learn to hear. This part treats drum production as two linked crafts: making the sounds, and arranging them so a machine's grid reads as something a person played and a short loop reads as something with a shape. The recurring lesson is that the cure for a flat beat is almost never a bigger processing chain. It is a better choice upstream, made earlier, with a clearer idea of what each hit is for.

## The Sounds
<!-- lesson: 10.1 -->

### The habit to unlearn

Picture a kick drum that simply does not hit. You add a compressor. It improves a little, so you add an EQ, then another compressor, then a second EQ to undo what the first did. Twenty minutes later the kick has a long chain of devices on it and still does not hit. This is the most expensive habit in drum production: chasing an upstream problem with downstream tools.

The fix is almost always upstream. Pull the sample out, audition a different one, and drop the processing back to nearly nothing. A chain can fix a sample that is close but not quite right. It cannot rescue one that is wrong. For programmed drums, selection is the recording step. A recording engineer who hears a bad snare does not reach for plugins; they move the microphone or change the snare. Choosing the sample is the same decision.

The same logic applies further down the line. Suppose you high-pass a kick to clear room for the bass, and doing so guts its punch. The instinct is to keep EQing it thinner and hope. The better move is to find a kick with more high-end character of its own and cut that one instead.

> **Try it.** Take a beat whose kick feels weak. Bypass every device on that channel, then audition six replacement kicks before you touch a single parameter. Note how often one of the six simply works with nothing on it.

### Building a kick instead of choosing one

Sometimes no sample will do, usually because none of them is in your key (more on that shortly). Then you synthesise the kick, and a synthesised kick has four parts, each a separate decision that a fixed sample would have made for you.

| Part | What it is | A starting point |
|---|---|---|
| Body (tone) | The pitched sine or triangle fundamental, tuned to the song's root | Amp decay of roughly 200 to 450 ms |
| Pitch envelope | The downward "pew" at the start of the hit, which the ear reads as punch | Start 12 to 36 semitones above the note, falling to zero over 15 to 40 ms |
| Click (beater) | The attack transient | A short noise or high-frequency layer, under 10 ms, or a click sample |
| Saturation | Added harmonics so the kick is audible on small speakers | Light; a saturator, tape or similar |

These are general starting points, to be tuned by ear. The pitch envelope deserves a word. A real kick drum's skin is struck hard and relaxes toward its resting pitch, so the pitch falls quickly after the hit. Imitating that fall gives the synthesised sound the same physical snap. The depth of the fall and its speed are the two knobs that move a kick between a soft thump and a sharp punch.

One more control matters: a **Hold stage of about 30 to 50 ms** placed before the Decay. With a plain decay curve, the level starts falling the instant the note starts, which eats into the body. A hold keeps the body at full level briefly, so that the decay only shapes the tail afterwards.

The value of knowing the four parts is diagnostic. Once you can say "the click is too long" or "the body is not tuned", a vague complaint that the kick is weak becomes a specific repair. If you build a kick from a plain sine using only these four stages and then compare it against a sample you like, you can name which of the four differs.

> **Try it.** In Operator (or any simple synth), build a kick from a sine wave using only the four stages above. Tune it to the root of a track in progress, then A/B it against the sample you were using, and say which stage accounts for the difference.

### Snares have anatomy too

A synthesised snare is built the same way, from layers with different jobs. The body is a fixed-frequency oscillator, in the region of 160 to 250 Hz, set to retrigger on every hit with a single voice, with short sustain and decay. The punch comes from a pitch envelope on that oscillator, set so the hit reads as percussive rather than as a pitch sweep.

The tail is a noise oscillator with a short reverb, equalised so that it does not crowd the body: take out its low end and trim its harmonics so the body still punches through. A second, brighter noise layer under 10 ms can add a click, sometimes placed just before the main hit for tension. Texture layers can sit under or over the whole thing, as long as their decay is capped so they do not ring on. A narrow EQ peak around 200 Hz adds a resonant ring; the narrower the peak, the more it rings.

You do not need all of that for every snare. The point is the same as with the kick: each layer exists to do one job, and when a snare is wrong you can name which job is failing.

### Tuning the kick to the song

This is the decision that ties drums to harmony, and most people never make it. A kick is a pitched sound, and a kick on the wrong note fights the song. Tuned to the root, it reinforces the key. In the track Latch, the kick hits F every bar, which establishes an F minor that the rest of the track otherwise avoids stating. The kick is doing harmonic work.

Very low keys cause a problem. In a key whose root sits very low, the root note is unusable as a kick. A kick tuned to C at the bottom of the range flaps the speaker cone and disappears on anything smaller than a club system. The remedy is to tune the kick to the **fifth above the root** and let it bend: the fifth is consonant with the root, so it still supports the key, and it sits high enough to be heard.

A related case is the knock kick that lives around 100 Hz with nothing at 50. It leaves the whole low end to the sub or the 808, so in that case you need a separate sub layer. Whether you need one at all is often decided by where the kick's tuning sits.

Two small practical points sit beside this. If a kick is sub-only, it vanishes on phones, so a layer an octave up, covering roughly 100 to 200 Hz, restores warmth. And when two kicks are layered, a short punchy sub kick and another with a hat or click baked in, nudge the punchy one a hair ahead so its transient leads.

> **Try it.** Take a track in C minor. Tune the kick to C, then to G, and listen to each on headphones and on a phone speaker. Note which register disappears where.

### Selecting sounds by feeling

Sound selection also has a method. Disclosure-style production is not built from scratch synthesis; it is built by auditioning and re-pitching a pile of samples until a mood assembles, and choosing sounds for the feeling they give rather than for what they literally are. An isolated drum break is the most flexible kind of sample to build on, because a pure drum beat carries no key or tonality and so does not constrain the harmony of the track you put it in.

That is why a few old breaks have been reused across wildly different genres and keys. And a raw sound, however it was obtained, is only a starting point. It can be processed until it is quite unrecognisable, but the transformation happens after selection, not instead of it.

> **In short.** If a drum does not hit, change the sample before you change the chain; a chain only fixes a near miss. A synthetic kick has four stages (body, pitch envelope, click, saturation), with a hold before the decay, and naming the failing stage turns a vague complaint into a repair. Tune the kick to the song's root, or to the fifth above it when the root is too low to be usable.

## Making a Grid Read as a Performance
<!-- lesson: 10.2 -->

### Why the obvious button fails

A perfectly quantised part reads as robotic, and every DAW offers a one-click remedy: a humanise function that nudges timing and velocity slightly off the grid. On drums it does not work, and the reason is worth understanding because it generalises.

An algorithmic humanise scatters timing randomly within a threshold. A few hits happen to land well, but the whole beat reads as badly played. A real drummer's deviations are not random. They are informed by feel, by the groove being played and by years of experience. The offsets are structural, and a random generator has no knowledge of structure.

So the method is different. Either play the part in by hand and adjust afterwards, or quantise first and nudge by hand. This explains an apparent oddity covered later in this chapter: random velocity works while random timing does not.

> **Try it.** Take a quantised two-bar beat. Make a copy and run auto-humanise on it, then hand-nudge the other. Listen to both blind and describe the difference in a single sentence.

### Pocket: where a part sits against the grid

Before the rule itself, a word on what the nudging is for. Pocket is where a part sits relative to the grid, consistently and on purpose. It is not the same as tightness. A part can be perfectly consistent and sit 15 ms behind the beat, which is a deep pocket. A part that is randomly early and late is not in a pocket at all; it is just loose.

There are three positions. Sitting behind the beat, or laying back, feels relaxed and heavy, and belongs to hip hop, soul and reggae. Sitting on the grid feels machine-tight and neutral, and belongs to house, techno and most trap 808s. Sitting ahead feels urgent and driving, as in punk or drum and bass energy sections. The amounts are small. Roughly 5 to 30 ms is the whole usable range; past about 40 ms the ear stops hearing feel and starts hearing a mistake.

The key move is that not everything shifts together. A groove where every element is equally late just sounds slow. Pocket comes from elements disagreeing. Kick and snare on the grid with the hats slightly late gives a laid-back groove that is still anchored. Kick on the grid with the snare slightly late gives the classic lazy backbeat. The bass slightly behind the kick adds weight. And a related rule from Kenny Beats: the main sound of a beat, whether sample, synth or MIDI, should sit a touch behind the kick and 808 when they land together, never ahead of them. The same offset reads as cohesive behind and as clashing in front.

Two technical points support this. Partial quantise strength, around 50 to 75 percent, pulls a sloppy performance toward the grid while keeping the direction of its feel; full quantise deletes the performance, and none keeps the mistakes. And a groove template stores the timing and velocity offsets of one piece of material so they can be applied to another, which is often the real fix when a beat will not sit.

### The rule: anchors stay put, secondaries go late

What works is a rule about **metric role**. The hits that hold the groove together are the **anchors**: the primary kick and the primary snare. They stay exactly on the grid at full, static velocity. Softening or shifting them throws away the dependable strength the groove needs from its main hits.

The variation goes to the **secondary hits**: ghost snares, offbeat claps, secondary kicks. These are shifted deliberately **late and never early**, and by a *different* amount each time. If the lateness is uniform, it reads as a setting on a machine rather than a human choice.

The rule follows role, not instrument. A hi-hat that is marking a strong beat alone, with nothing else sounding there, stays exactly on the grid, because it has inherited the anchoring job that a kick or snare would otherwise do.

Late-only is a stylistic law, and the reason is the genre. Loose and late is what hip-hop swing sounds like; loose and early is a mistake. A named lo-fi practice, sometimes called slugging the hats, puts every off-eighth hat slightly behind the beat for exactly this reason.

> **Try it.** On a lo-fi beat, nudge only the off-eighth hats late, by small and varying amounts, and leave kick and snare untouched. Then nudge them early and hear it fail.

### Ghost notes are a second pass

A ghost note is a small, quiet, often very short hit placed around the main notes. Write them after the main pattern is finished: kick, snare and the basic hat, complete. Then make a distinct second pass hunting for the gaps where nothing is hitting, and put very quiet secondary snare or hat hits there. Writing them at the same time as the main pattern produces clutter, because you cannot see the gaps until the anchors exist.

They are not decoration. They are the mechanism behind the push and pull of a groove. The ear leans toward an expected strong beat, receives a syncopated ghost instead, and that displaced anticipation is the pleasurable tension of the groove. Knowing this tells you where to put them: at points of maximum expectation, not spread evenly. A secondary ghost snare works almost like an extra hat, and a quiet ghost layer on the hat itself combines with the main hat into one perceived top-end texture.

Note length matters here too. Tail or release length on a sample changes feel as well as loudness, so set it hit by hit rather than leaving every hit at the default.

> **Try it.** Finish a plain kick, snare and hat pattern. In a second pass only, add very low velocity ghost snares in the gaps. Then count how many you deleted again.

### Velocity range, not velocity value

Velocity is the one place where randomisation honestly models a player, because velocity variation really is close to random while timing variation is structural. In Ableton you can drag a velocity range above a note rather than a single value. Each hit then plays at a random velocity within that band on every pass of the loop, so no two passes are identical.

The band must be narrow. Too wide reads as inconsistent playing rather than natural playing. This narrow-band constraint is the whole difference between the two kinds of randomness. Velocity range pays off even more on multi-sampled, round-robin kits, where a wider band also swaps the articulation rather than only changing volume.

There is a cheaper version that needs no randomisation: alternate hat velocity high, low, high, low. That alone makes an otherwise perfectly gridded pattern read as less robotic. Matching velocity to the strong and weak hierarchy, quieter on the "e" and the "a" and louder on the beat, does most of the work before any timing offset is applied.

> **Try it.** Set a narrow velocity range on a hi-hat line, loop it eight times, and listen for any pass that sounds wrong. Widen the range until one does; that is your ceiling.

One honest caveat closes the chapter. Microtiming is the last 5 percent of a beat, not the first. A boring pattern is not fixed by nudging it late. Get the pattern and sounds right, and reach for pocket when the beat is nearly there and feels stiff.

> **In short.** One-click humanise fails on drums because random scatter is not informed the way a drummer's timing is. Keep anchor hits (primary kick and snare, and a lone hat on a strong beat) exactly on the grid at static velocity, and push secondary hits late, never early, by varying amounts. Write ghost notes as a second pass, since they create the groove's push and pull, and randomise velocity within a narrow range.

## Loop Form and Energy Tiers
<!-- lesson: 10.3 -->

### A four-bar loop that sounds like one

The commonest failure at loop scale is a four-bar loop that reads as one bar. It is a single bar repeated with tiny variations, so the ear registers the length of the repeat and not the bar count. The loop feels shorter than it is.

The fix is to structure the loop **A-B-A-C**. On the A bars, play a simple kick pattern. On the B bar, play a syncopated one. Pair each with the **inverse** hi-hat treatment: strong-beat hats under the busy kick, syncopated hats under the simple one. The two elements then keep trading places, one anchoring while the other plays around it, so the pattern does not register as repetition until the whole cycle has completed. You get real bars for free.

This is the loop-scale version of a principle that returns at song scale: give the material real length.

> **Try it.** Take a one-bar loop you like and expand it to four bars as A-B-A-C with inverse hat treatments. Notice how long it takes to bore you compared with before.

### The three-changes method

Loop-itis, the disease of looping one clip until it dies, has a concrete cure at clip level. Build energy-tiered drum clips: Intro, A, B and Outro. The method is as follows.

Write the **sparsest** Intro that still works. Duplicate it to make A, and make exactly **three changes**. Each change is either an existing element made more active or a new element added. Each must be immediately obvious and present through the whole loop, not tucked into one bar. Then duplicate A for B and make three more.

A swap counts as a change: a jingle bell replaced by a ride, or toms transposed up into a new voice. There is also a limit. Past a point, thin out rather than stack: delete the closed hats sitting under a new open hat, for example. Crashes at the start of a section and tom fills at the end are transitional, so they do not count towards the three.

The practical payoff is that starting a song with four energy-tiered clips already built gives you four jumping-off points instead of one basket to overfill. Keep a note of what the three changes were each time; it forces honesty about whether they were real.

> **Try it.** Build Intro, A, B and Outro from one pattern using exactly three changes per tier, and write down the three each time.

### A real kit cannot do that

The last idea concerns physical plausibility. An open hi-hat that rings through the next closed-hat hit is something a real kit cannot do: one hand, one hat. On the sampler channel or its group, enable **cut itself** so that a new hit truncates the previous tail. A zero-velocity note at the cutoff point is an alternative, or can be used alongside.

The same problem shows up in the low end, where overlapping tails are far uglier. Bass sample tracks have it too, so check your 808 for the same overlap. It belongs to a family of plausibility constraints that make programmed drums read as played. The four-limb ceiling is the same idea applied to writing: a real drummer has two hands and two feet, so a pattern needing five simultaneous hits is telling on itself.

> **Try it.** Find an open-hat-into-closed-hat transition in an existing beat and enable choke. A/B it, then check your 808 track for the same overlap.

> **In short.** Structure a multi-bar loop as A-B-A-C with inverse hat treatments so it does not collapse into one bar. Build tiers by writing the sparsest Intro and making exactly three obvious changes for each next tier, not counting crashes or fills. Choke open hats and bass tails, because a real kit and a real player cannot sound two things at once.

# Bass Writing & Design
<!-- course: 11 -->

A bass line has three jobs at once. It is rhythmic, locking with the drums. It is harmonic, naming the root of the chord. And it is melodic, carrying hooks and fills. This part is about how a line relates to everything around it (the drums, the chords, the vocal, the kick) and how to write a good one, in that order, because the relationships are the subject and the tone is the smallest part. It is a writing course, not a technique course: no fretboard drills or scale positions, only decisions about notes, rhythm and space. The sound itself arrives only in the last chapter.

## Writing the Line
<!-- lesson: 11.1 -->

### Two steps that most bad basslines skip

Almost every bad bassline is one of two opening steps skipped, and each has a trap inside it.

The first step is to **finish the drum groove, then write the bass around it**. This is a real dependency, not a matter of taste. The trap inside it is to assume that the bass follows the kick map, that every bass note must start on a kick. It does not. The bass locks to the pocket, which is the feel of the whole groove, not to the kick pattern alone. And any rhythmic choices you make with no drums playing are provisional. A real loop will overrule them, so write, then listen with the drums, then revise.

The second step is to **land the root notes under the chords before any decoration, by ear**. The beginner version is literal: one root note per bar, changing on each chord change. The chord quality does not matter yet, because only the root is sounding. The trap here is diagnostic. If you cannot hear the roots, that is an ear-training gap, not a writing gap, and no amount of clever composing will fix it; the ear work is what does.

Register is the third trap, closely related. The identical root line an octave too low goes from fine to undefined mud, because the lowest notes lose their pitch definition. The fix is to move the line up, not to process it.

> **Try it.** Over C, Am, F, G, write a bass line with one root per bar: C, A, F, G. Then add subdivision, then add the octave. Stop there.

### Octaves are the default vocabulary

Once the roots are down, you add motion, and the default move is the octave. Jump up an octave and back, occasionally passing through another note on the way; the fifth above the root is the classic choice. In C, that means C up to the C an octave above, perhaps touching the G between. A strong bassline can be mainly octaves with the occasional tiny fill.

Octave motion is where the bounce of a disco or funk line comes from. It mimics how a real player physically moves around the neck, and that physical plausibility is why it sounds right.

For fills, the method is to **steal the melody's rhythm**. Mirror the *rhythm* of what the guitar or melody just played, though not necessarily its notes. The busyness then hides inside phrasing that already exists, so it feels cohesive rather than arbitrary. Add fills this way and the bass appears to be answering, not interrupting.

Then comes a working habit: **record busy and mute down**. Play a line that is too busy through the whole loop, then delete everything except the killer moments. Never repeat the same fill in consecutive phrases, or it stops being a fill and becomes part of the pattern.

> **Try it.** Take a one-root-per-bar line and add octave jumps only. Then add exactly one fill, borrowed rhythmically from the keys part.

### The band test, and the one hard rule

Two constraints close the lesson. The first is the **band test**. Imagine a bassist physically playing your line. If no player would phrase it that way, rewrite it. The exception is when the unplayable line is the whole point, as with reversed audio. This is the same constraint that governs realistic drum programming, applied to a single player instead of a kit, and it keeps a part honest.

The second is a hard rule: **never run two genuinely different basslines at the same time.** Chords and melody tolerate several simultaneous parts. Two distinct melodic lines in the low end clash and read as mud rather than richness. Most muddy low ends come from this, not from equalisation; the problem is the arrangement, and no EQ will resolve it. Commit to one bassline per section.

The rule has a clear boundary. Doubling the *same* line on two instruments is a different thing entirely, and is fine. That is unison, not two basslines.

> **Try it.** Solo the low end of a current project and count how many distinct melodic lines are running. If it is more than one, decide which survives.

> **In short.** Finish the groove first, then write roots by ear before any decoration; an unclear root is an ear problem, and an octave too low is solved by moving up. Add motion with octaves, steal the melody's rhythm for fills, and record busy then mute down. Check the line with the band test, and never run two different basslines together.

## Bass Against Harmony, Melody and the Kick
<!-- lesson: 11.2 -->

### How busy should the bass be?

This is not a question of taste. It is a question about what else is moving.

Showcase basslines, such as Chris Brown's "Fine China" or the playing of Thundercat, work over **static held chords**. When the harmony above is busy, only root notes work. And when there is a vocal or a synth hook on top, the bass supports; it does not compete.

The corollary is the useful half. With only two chords, **the riffs are the line**. Static harmony moves all the interest into the fills between roots, and a single perfectly placed fill can be the entire event. Most overwritten basslines are written against harmony that was already doing the work.

> **Try it.** Take a busy bass line and freeze the harmony to two chords; hear it come alive. Then put a vocal on top and hear it stop working.

### Bass and keys as a conversation

The central question of this course fits in one line: what story is the bass telling, what story are the keys telling, and do they talk to each other? This is a soul-production formula, from the producer Lophiile. Keep the harmony dead simple (the example given is a two-chord track) and let the arrangement carry the interest. Three instruments playing as a call and response, not as stacked parts, is more engaging than any amount of chord complication.

The difference is between bass as root support and bass as a voice. McCartney's lines are melodic statements, which is the tradition closest to a writer who thinks of the bass as a singer.

There is a polyphonic version of the same instinct. A bass patch can play its own upper harmony voice a third or a fifth above the root, in **contrary motion** to the root line: when the root moves up, the upper voice moves down. That is genuine two-voice writing, not one line on a thicker patch.

> **Try it.** Take a two-chord loop and write a keys part and a bass part that answer each other rather than moving together.

### Funk: syncopate off the kick

One move does most of the work for groove. Switch to a **sixteenth-note grid** and deliberately move some bass notes **off** the kick's strong beats (1, 2, 3 and 4) onto the weaker spots in between. This is named as the key to a funky line. It works because it loosens the rhythmic job, the lock with the kick, without losing it.

Layer octave uppers and downers on top for bounce. Between phrases, connect with a **chromatic walk-up or walk-down**: step by half steps through notes outside the scale towards the next phrase's starting note. It works regardless of the scale the line is in. In C, a walk-up into G might pass through E, F, F-sharp and arrive on G.

A chromatic bass line is also worth knowing as harmony. Hold a chord and walk the bass down by half steps from the root through the major seventh and the flat seventh to the sixth, and in C you get C, B, B-flat, A. That is the classic line cliché, and its smooth descent is why it feels inevitable and a little melancholy.

> **Try it.** Take a line locked to the kick and move about a third of its notes onto sixteenth-note offbeats. Then connect two phrases with a chromatic walk-up.

### One new line for every section

The last idea works at song scale. Write a genuinely new rhythm, register and contour for each section, while every line keeps returning to the **same root as home**. A rising section, a peak, a B section and a wind-down are four different lines, matched to each section's energy and not simply the same pattern played louder or busier. The shared tonal centre is what keeps all four reading as one song instead of four sketches.

This gives you a test for a section that is not working. If the line is only louder or busier than the last one, it has not changed. If it has wandered off the root, the song has come apart. Syncopating off the kick makes one bar funky; this is what stops a four-minute record sounding like one loop with the faders moved.

> **Try it.** Name the four sections of a track you are working on and say what rhythm, register and contour the bass takes in each. Then check they land on the same root.

> **In short.** Showcase bass needs static harmony; under busy chords play roots, and under a vocal or hook support it. Let the bass and keys answer each other as a conversation, and make a line funky by moving notes off the kick onto sixteenth offbeats, joining phrases with chromatic walks. Give each section its own rhythm, register and contour, with one shared root.

## The Low End as a Shared Resource
<!-- lesson: 11.3 -->

### Who owns the sub?

Kick and bass fight because both are trying to own the same few tens of hertz. The cure is not EQ on both. It is deciding which one owns the sub.

First, diagnose. Put an analyser EQ on each and play them together, and find where each fundamental actually peaks. In one real case, the kick peaked around 55 Hz with a second bump near 120 Hz, and the bass also sat at 55 Hz: a direct collision.

Then decide. Pick **one** to hold the sub, the source with more low-end content if the kick is otherwise interchangeable, and high-pass the *other* up until the clash stops. If high-passing the kick guts it, swap in a kick with more inherent high-end character first, then cut that one. This is the same upstream thinking as choosing a better sample. Ownership is a decision, not a compromise. EQing both leaves you with two thin sources and the same collision.

The same decision can be made in time rather than frequency. Sidechaining ducks one source whenever the other hits, and automating kick length by section does something similar. Sidechaining comes in three broad flavours: a compressor reacting to the trigger, a drawn volume shape, and a frequency-specific duck that only touches the colliding band. A multiband version that ducks only the low part of the bass gives much of the benefit with no audible pump. One school of trap production prefers not to duck at all, using EQ pockets and a gated kick tail instead, so there is no single correct method; it depends on the sound and the genre.

> **Try it.** Analyse your kick and bass fundamentals. Write down which one owns the sub, then high-pass the other until it stops fighting.

### Tuning an 808

An 808 is a pitched sub, and a low end on the wrong note fights the song just as a mistuned kick does. The trouble is that pitch at the sub register is genuinely hard to hear on most systems, so the ear cannot do the job in place. **Never guess at pitch down at 40 Hz.**

The method: pitch the 808 up an octave or more, so the note centre is audible. Tune it there. Then drop it back into the sub register. A tuner can confirm the result.

For slides on an audio 808, pitch the sample to the note with warp **off**, which gives a clean stretch. Then set the warp mode to **Tones**, best for bass, and draw the slides with the clip's transposition envelope. That is easier than writing slides in MIDI. When no pitch wheel is at hand, short grace notes clicked in just before a target note read as bends.

Overlapping 808 tails are worse than overlapping hats, which is why the choke habit from the drum part applies here too.

> **Try it.** Detune an 808 deliberately, then try to tune it by ear at the sub octave and fail. Then tune it an octave up, drop it back, and compare with a tuner.

### Walk the ladder, then limit

When the part is right but the tone is wrong, resist processing your way out. Walk the **sound ladder**, one rung at a time: a synth patch; a different synth; a real or sampled bass guitar; and finally a direct-injected signal through an amp simulation. Do not skip rungs by processing a patch that was never going to get there. This is the same lesson as swapping a kick sample instead of stacking chains.

Once the sound is right, control it with a **limiter, not a compressor**. Bass needs a hard ceiling with its dynamics intact, not gain-riding that pumps the low end. Then saturate for body, and sidechain last.

A closing note on synthesised bass for the curious: tuned devices that reinforce the note's own harmonics, such as saturators set to the played pitch and its octave, are a sound-design route to body. A bass patch also straddles two zones, the felt fundamental in the sub and the harmonic body that makes it audible on small speakers. But the order of this part stands. Notes and relationships first; the tone is the smallest part.

> **Try it.** Take a bass part whose tone you dislike and climb one full rung of the ladder before touching a device. Then add limiter, then saturation, then sidechain, in that order.

> **In short.** Decide which of kick and bass owns the sub and high-pass the other; if that guts the kick, change the kick. Tune an 808 an octave or more up, then drop it back, and draw slides with warp set to Tones. When the tone is wrong walk the sound ladder, then use a limiter, saturate for body, and sidechain last.

# Arrangement & Song Form
<!-- course: 12 -->

A loop is not a song, and the gap between them is where most projects die. This part deals with the three things that stand in the way, in the order they actually come up: the loop that stops being interesting, the decision about what leaves and when, and the joins between sections. It assumes a finished loop, and it applies at song scale the same ideas the drum chapters applied at loop scale.

## Loop-itis and the Second Idea
<!-- lesson: 12.1 -->

### The diagnosis

The pattern is specific and familiar. You make a loop, you love it, and thirty to sixty minutes later it feels boring, even worthless, so you close the project or delete it. The usual conclusion is that the idea was bad and you need a better one.

That is a misdiagnosis. **The idea was never bad; it was alone.** A loop that bores you is not asking for a new idea. It is asking for a **B section**. Kenny Beats puts it this way: a lot of the ideas people throw out are good ideas missing one other little idea that points out what they are doing. Loop-itis is the biggest single reason projects die in the folder, and it is a diagnostic error, not a skill gap.

> **Try it.** Open three abandoned projects. For each, write one sentence describing what a complementary B section would do. Do not build them yet.

### How to write the B section

The method has three steps.

1. **Duplicate the drums and strip everything else.** Bass, keys and melody all go. The drums are the thing that stays, because they hold the pulse that both sections share.
2. **Write a complementary part over them.** Complementary means different chords, opposite density and a different mood. If A is full, happy and soulful, B might be sparse, loose, simple and sad.
3. **Test the return.** Play out of B back into A. It should feel like coming home.

That third step is the one people skip, and it is the whole point. The right B section makes the A section better. A B that is merely different is not finished: if the return is flat, B is not working. Extend the same move and you get A-B-C form: verse chords, different pre-hook chords, different hook chords, and so on. You do not need several ideas fused into one track every time. You just need more than one section.

> **Try it.** Take one loop. Duplicate the drums, strip everything else, and write a B. Then loop B into A four times and rate the return honestly.

### Two harmonic routes into B

The risk with a B section is that it is either too close to A to contrast, or so far away it feels random. Two routes both solve the same problem, new but not random, from opposite ends.

The **relative key** route uses the relative major or minor. Up three semitones from a minor root gives the relative major: from A minor you reach C major. The scale tones are identical, but the centre is different. That guarantees contrast, and because the notes are the same the return resolves cleanly without a clash.

The **withheld chord** route starts with an audit. List every chord used in the verse and chorus, then name the diatonic chords of the key that you never used. Open the bridge on exactly one of them. Suppose, in a song in C major, that both sections used C, D minor, E minor, G and A minor but never F; the bridge would open on F. The ear has never heard that chord in this song, so its arrival alone signals somewhere new. It costs nothing, and it works before any change of instrumentation arrives.

> **Try it.** Take a finished song of yours. List every chord in verse and chorus, name the diatonic chords you did not use, and start a bridge on one.

### The honest ceiling

One limit should be stated plainly. No amount of subtractive variation on a single loop sustains a full song. A genuinely second loop eventually becomes unavoidable, and most attempts at one will be discardable. That is a cost of the method, not a sign that it is going wrong. Expect the mediocre second-loop attempts; they come before the one that lands.

Knowing the forms helps you choose what the second section is. Binary form is two contrasting sections. Ternary form (A-B-A) brings the first back. A pop song can add a pre-chorus, a bridge, a post-chorus or a coda. Some songs have no chorus at all and let a riff or a drop fill the slot. These labels are descriptive templates, not fixed rules, and the line between a B section and a chorus can blur.

A verse can even be built with a second idea inside it, such as a miniature A-A-B-A shape, which gives the listener something chorus-shaped long before the real chorus arrives. Other ways to build contrast include moving up to the IV chord when a loop starts on I, swapping one chord in the loop, reordering the chords you already have (they work together by definition), or an emergency stop that holds a single chord. And some songs never leave one loop, staying alive through dynamics: quiet then loud, or a build that escalates continuously.

> **In short.** A loop that bores you needs a B section, not a new idea. Write B by keeping the drums, stripping the rest, writing something complementary, and testing that the return to A feels like coming home. Choose B's chords by moving to the relative key or opening on a chord the song has withheld, and expect many second-loop attempts to be discarded.

## Scheduled Absence and the Energy Curve
<!-- lesson: 12.2 -->

### Interest comes from when things enter

Lil Wayne's "Let the Beat Build" is the standard example. A hi-hat comes in, then a clap, then clap with snares, then the kick, then the bass, and everything is in at the hook. It is one idea giving minutes of interest, purely through when things enter.

The principle inverts the usual instinct. When a section feels flat, the reflex is to add something. The move is almost always to decide what leaves and when it comes back. **Arrangement interest is scheduled absence, not added layers.** Schedule the absences deliberately: take the kick out for a section, or the 808, or all the drums, or the melody. Drop the claps in some sections. Drop everything at the end of a bar.

There is a middle ground between gone and full: temporarily attenuate an element's top end instead of muting it, and restore it later. A related trick is the filtered intro, where the main loop is played filtered, an octave off or reversed as the intro, so when the real version arrives it feels big because the ear was primed by its lesser twin.

The low end can be an arrangement dimension too, with one bass sound in one section and another elsewhere. And a part need not exist throughout the song. A synth texture can lie muted for most of a track and be brought up for only the few bars where it creates tension, then removed so the next thing has room.

> **Try it.** Take a full eight-bar loop and stagger every element's first entrance across 32 bars without writing a single new note.

### The shape of a whole song

A song's energy has a shape, and two rules govern it.

Start deliberately **low**, so there is room to build. Build to exactly **one** clear apex, not several equal peaks. Then pull the energy back down a notch after the apex, before the ending. Sustaining the peak right through to the outro reads as exhausting rather than climactic, and it flattens the peak in retrospect.

At each major boundary, add or remove **three or four elements at the same time** rather than gradually. A gradual change reads as drift. A simultaneous change reads as a felt jump. Punctuate the jump with a crash.

Both rules cut against instinct. The way to learn them is to draw, boundary by boundary, the energy curve of a reference track you love, then draw your own and compare where the apex sits.

> **Try it.** Draw the energy curve of a reference track, then of yours, and find where they diverge.

### Section lengths are conventions

Know the conventions precisely, because breaking one reads as deliberate only against a known pattern. House uses a flat rule of 16 bars everywhere. Pop uses a proportional template that holds across very different songs: a short intro of around four bars, with the verse, pre-chorus and chorus each about double that, roughly eight. Pop also has its own move: **the chorus gets longer each time it returns**, teasing on first appearance and longest at the very end.

Breaking a convention reads as considered rather than sloppy only because the convention is well established. A verse that goes straight to a drop and back at speed, with a three-bar build, violates a pattern the listener already knows, which is why it lands. You cannot deliberately break a rule you cannot state. And an accidental odd length reads as a mistake: a ten-bar loop against a vocal written in eight-bar phrases just sounds off, so trim it to eight.

An odd length can also be a deliberate device. Phrases of three bars against the default expectation of four give forward momentum or a hypnotic quality.

> **Try it.** Count the bars of every section in three reference tracks, and note where the chorus lengthens on repeat.

### The simplicity referee

Scheduled absence only works if there is a limit on what got scheduled in, and that limit is the referee. The rule of thumb is five to seven sounds. The extra percussion layer always matters less than it feels like it does while you are producing. In the example from the notes, the rapper Lil Baby cut producer Kenny Beats off at that count on two tracks.

The principle behind the number is that "too busy" is relative, so it needs a referee outside your own ears. Let the performer or the vocal decide, because the artist is the best common denominator for what the record needs. The bias only runs one way: nobody over-strips while producing, and everyone over-adds, since each layer feels essential at the moment you place it. A related habit is to record a long exploration and keep only the best moment, arranging outwards from that. In one example, about six minutes were jammed and the best ninety seconds kept.

> **Try it.** Count the sounds in the beat you are on. If there are more than seven, mute the one you added most recently and play it back.

> **In short.** Arrangement interest is scheduled absence: decide what leaves and when it returns. Start low, build to one apex, and pull back before the end, changing three or four elements at once at each major boundary with a crash. Know the standard section lengths so any break reads as deliberate, and keep the sound count near five to seven.

## Transitions
<!-- lesson: 12.3 -->

### Automation is the transition, risers are the last step

An analysis of roughly a hundred reference tracks, looking for what makes transitions cohesive, found that most were not leaning on reverse cymbals, swooshes or snare rolls at all. Those are icing, useful once the parts already connect. Reaching for one first only papers over a join that does not work.

The real technique happens earlier. **Automate existing devices across the section itself**: filters, detune, sends, wet and dry. One part then flows into the next. The transition stops being an inserted object and becomes a property of the two sections. Draw section-level moves in bar-aligned blocks, and automate the parameters of sends and inserts instead of the faders, so the mix stays re-balanceable.

Three shapes are worth knowing:

- A **micro drop** is an instant filter wet and dry snap plus a gradual percussion sweep.
- A **macro drop** is the maximum-contrast version: kick filtering, bass removal, a slight detune and a timbre shift.
- A **wet and dry drop** uses send automation to contrast wet against dry and wide against mono, in place of changing tone.

Mine your own elements for a sweep before you import one. A bass line repurposed as a sweep belongs to the track already. A few other automation moves are worth having: opening a filter slowly across a whole build section, then bypassing it altogether at the payoff, which reads as a more complete release than a value reaching its maximum; fading a new layer in with a gain automation over many bars instead of unmuting it; and, for a lift into a chorus that does not rely on level, raising width and reverb sends together.

One cheap standing habit is to delete or silence the note just before the section you want to hit hard; the contrast, not extra level, sells it.

> **Try it.** Take a transition that is not working. Delete every riser and impact, and rebuild it using only filter and send automation.

### Carry one thing across

Two sections either side of a boundary can sound very different without the join reading as an abrupt cut, if one recognisable element continues unchanged straight through: a melodic motif, or a signature sound. It gives the listener something to hold while everything else changes underneath.

Connective tissue and contrast are separate jobs, and they are easy to confuse. Maximum contrast with one constant thread beats moderate contrast everywhere. A complementary device on the same axis is to restate a theme later in a new key, which reads as development rather than repetition, so a returning idea can feel as if it has moved without a full modulation plan. Used on a larger scale, you can keep a section's chord shape and move it to a new key, or double the pace of the chord changes, for a reliable sense of a new section.

> **Try it.** Find your most abrupt section change, pick one element, let it run unchanged across the boundary, and A/B it.

### Strip right before the payoff

You have layered elements in across a build. What happens immediately before the drop? **Cut all of them**, so that only the most essential element carries through into the structural boundary. The sudden reduction reads as dramatic tension release, not as a mistake, and it reinforces whatever hits at the payoff. The last gesture before maximum is minimum.

The reason is perceptual. A listener cannot track many simultaneous parts, so subtraction reads as suspense: less makes what remains read as more. A big reverb wash over the emptied section sells it as intentional, and scheduled silence is legitimate material. Some producers use a full or near-full drum drop-out just before a big beat returns, creating a held-breath tension quite different from a riser.

A signature transitional sound also has a rule of its own. If a single effect marks one moment, use it once, at that moment. Its rarity is what makes it register.

> **Try it.** On a build you have written, mute everything but one element for the last two bars before the drop. Compare it with the stacked version.

> **In short.** Fix transitions by automating filters, detune, sends and wet and dry across the section; risers come last, as icing. Use micro, macro and wet and dry drops, keep one element running unchanged through the boundary, and strip every added layer just before the payoff so the reduction reads as tension and release.
