# Practice Coach

A personal music teacher that runs in any modern browser on PC, Mac, Android and iPhone. It listens through the microphone and teaches guitar, piano, drums, voice, music theory, ear training and songwriting.

## Open it

- **Online:** the GitHub Pages link for this repository. On a phone, use the browser's "Add to Home Screen" to install it like an app. It works offline after the first visit.
- **On your computer:** open a terminal in this folder and run `python3 -m http.server 8000`, then visit http://localhost:8000. (Browsers allow the microphone on `localhost` and `https` pages.)

Allow the microphone when asked. To use a MIDI keyboard or e-drums, plug it in and press **Connect MIDI** at the top (Chrome or Edge on Windows, Mac, Linux or Android; Safari and iPhone/iPad browsers don't support MIDI). Press it again to turn the app's own sound on or off. For rhythm scoring, use speakers rather than Bluetooth headphones and run Calibrate once.

## What it does (v1)

| Area | What you get |
|---|---|
| Today | A daily plan built on deliberate practice and interleaving: warm-up, a focus lesson that rotates instruments, ear training, theory, an interleaved review on another instrument, songwriting. Session length 15–90 min. |
| Listen | Chromatic and guitar tuner (McLeod Pitch Method, cents needle, A4 calibration); chord recogniser (major, minor, 7, maj7, m7, dim, sus2, sus4, power); metronome with tap tempo, subdivisions, gap bars, and timing scoring of your hits (early/late, rushing/dragging advice). |
| Lessons | 51 graded lessons in 8 paths, Foundation to Advanced. Each has a goal, explanation, practice routine, tip and a check: the app listens for notes, chords, rhythm or sung pitch, or runs an ear quiz or a timed writing session. |
| Theory | Practical, one idea per lesson in the order of Gracie Terzian's Easy Music Theory / Easy Chord Theory videos (linked from each lesson): clickable keyboard diagrams with half-step counts, "use it today" on guitar, piano and in songwriting, auto-generated worksheets with correct note spelling. |
| Reading | Staff, treble and bass clef, ledger lines, key signatures, rhythm reading, drum notation, guitar tab. |
| Train | Ear training (intervals, chord qualities, scale degrees) plus note-reading (tap or play/sing it, timed) and rhythm-reading (clap the bar, scored) drills. |
| Notebook | Daily object-writing prompt, timer, saved entries. |
| Progress | Streak, minutes, 28-day chart, path completion, rhythm and ear accuracy history, backup code to move progress between devices. |

Progress is stored in the browser on each device (no account, nothing uploaded).

## How the teaching is designed

- **Deliberate practice:** one clear goal per block, slow tempo, immediate feedback. Platz et al. (2014) meta-analysis found a large link between task-relevant practice and musical achievement ([PMC4073287](https://pmc.ncbi.nlm.nih.gov/articles/PMC4073287)); Macnamara & Maitra (2019) found the effect real but smaller than first claimed ([PMC6731745](https://pmc.ncbi.nlm.nih.gov/articles/PMC6731745)), so the app also trains listening, creativity and performance.
- **Interleaving:** Carter & Grahn (2016) found interleaved schedules tended to help advanced clarinettists ([PMC4989027](https://pmc.ncbi.nlm.nih.gov/articles/PMC4989027/)). The daily plan mixes instruments and skills.
- **Graded order:** modelled on ABRSM and RCM graded theory/aural and technique syllabi ([RCM curriculum](https://rcmusic.com/learning/about-our-program/curriculum-and-disciplines)).
- **Songwriting:** object writing, prosody and stable/unstable structure as taught by Pat Pattison at Berklee ([faculty page](https://www.berklee.edu/faculty/pat-pattison)).
- **Drums:** rudiments from the Percussive Arts Society's 40 International Drum Rudiments ([PAS](https://pas.org/resources/rudiments)).
- **Pitch detection:** McLeod Pitch Method ([Tartini papers, Univ. of Otago](https://www.cs.otago.ac.nz/graphics/Geoff/tartini/papers.html)).

## Code

Plain HTML, CSS and JavaScript, no build step.

- `js/dsp.js` pitch, chroma, chord matching, rhythm scoring (pure functions, testable in Node)
- `js/audio.js` microphone analysis, onset detection (low-passed so the metronome click is ignored), metronome scheduler, synth
- `js/curriculum.js` lesson content and sources
- `js/staff.js` notation drawing (staff, clefs, key signatures, drum notation, tab, rhythms)
- `js/theory.js` note spelling, keyboard diagrams, worksheet generators
- `js/app.js` screens and state
- `sw.js`, `manifest.webmanifest` offline and install support

## Ideas for next versions

Polyphonic note detection for piano pieces, sheet music and tab display, a backing-track generator, MIDI keyboard and e-drum input (Web MIDI), recording and playback with self-review, spaced-repetition scheduling of review lessons, cloud sync.
