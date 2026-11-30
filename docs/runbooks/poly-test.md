# Record the polyphony test takes and read the result

**Who:** a parent with a Mac, one Android phone, a soprano player and an alto player.
**How long:** about 2 hours for all takes, plus 5 minutes for the verifier.
**Urgency:** NEEDED SOON
**Result:** a pass/fail table that decides if the band needs headphones and if duets are scored together.

## Why this is a human step

The verifier needs real recorder sound through a real phone speaker and microphone. Synthetic takes pass (`npm run poly:verify -- --synth <dir>`), but they cannot show room echo, speaker distortion or a child's timing.

## What is broken until you do it

Nothing in the game. The band feature and the duet feature wait for this result. The research behind it is `docs/research/2026-11-30-polyphonic-detection-research.md`, sections 5 and 6.

## ⚠️ Before you start

- Use the phone speaker. Do not use Bluetooth speakers or headphones. Bluetooth adds a delay the test does not model.
- Keep the phone volume the same for every take. A change in volume makes the band levels meaningless.

## Steps

### Prepare (once per device)

1. Open `https://jonaseck2.github.io/flute-hero/poly-test.html` on the phone. → *The page "Polyphony test — record a take" opens.*

   NOTE: The page is live only after this branch is merged to `main` and deployed. On the Mac, `npm run dev` and `http://localhost:5173/poly-test.html` also work.

2. Set the phone volume to maximum. → *The volume stays fixed for all takes.*
3. Put the phone flat on a table, 30 cm in front of the soprano player. → *The microphone points at the player.*
4. Write down the phone model. → *You can name the device in the result.*

### Record one take

5. Choose the take in the **Take** list. → *The take name shows.*
6. If the **Song** list shows, choose the song. → *The song name shows.*
7. Press **Record take**. → *The browser asks for the microphone the first time.*
8. Allow the microphone. → *A sweep sound plays and the page shows "Sweep — do not play yet".*
9. Stay silent during the sweep. → *The page counts in.*
10. Play the notes the page shows, in time with the ticks. → *The big note name changes with the music.*

    NOTE: A red "wrong on purpose" label means: play the note shown. That note is deliberately wrong.

11. Stop playing when the page shows "Stop playing — end sweep". → *A second sweep plays.*
12. Stay silent until the page shows "Done". → *The download buttons become active.*
13. Press **Download WAV**. → *A `.wav` file is saved.*
14. Press **Download JSON**. → *A `.json` file with the same name is saved.*

    NOTE: The verifier needs both files. Do not rename one without the other.

15. On the Android phone, press **Analyse here** once for a band take and once for a duet take. → *A table shows "verifier ms per frame".*

    NOTE: That row is the Android timing check. It passes at p95 ≤ 2 ms.

### The takes to record

16. Record every take in the table below on the Android phone. → *You have 13 or more file pairs.*
17. On the Mac, record S1, S2 −3 dB and D1. → *You have a Mac baseline.*

| Take in the list | Who plays | Phone position | Times |
|---|---|---|---|
| S1 · Soprano alone | soprano | 30 cm | 2, each with a different song |
| S2 · band −10 dB | soprano | 30 cm | 1 |
| S2 · band −3 dB | soprano | 30 cm | 3 (gives the delay spread) |
| S2 · band 0 dB | soprano | 30 cm | 1 |
| S2x · rules OFF | soprano | 30 cm | 1 |
| S3 · echo cancellation ON | soprano | 30 cm | 1 |
| D1 · interval set | soprano and alto | both 30 cm | 1 |
| D2 · one player far away | soprano and alto | soprano 30 cm, alto 1.5 m | 1 |
| W · wrong notes, soprano alone | soprano | 30 cm | 1 |
| W · wrong notes, soprano + band | soprano | 30 cm | 1 |
| W · wrong notes, soprano + alto | soprano and alto | both 30 cm | 1 |

NOTE: In D1, D2 and W duet, each player reads the column with their name. The soprano's notes sound an octave above what the page shows. The alto's notes sound as shown.

### Run the verifier

18. Copy all `.wav` and `.json` files from one device into one folder on the Mac, for example `~/poly-takes/android`. → *Each take has a pair in the folder.*
19. In the `flute-hero` folder, run the command below. → *A table prints, one row for each take.*

    ```bash
    npm run poly:verify -- ~/poly-takes/android
    ```

20. Repeat steps 18 and 19 for the Mac files in their own folder. → *You have one table for each device.*

### Read the result

Each row ends in PASS or FAIL. FAIL names the checks that failed. The limits come from the research:

| Column | Pass |
|---|---|
| credited % (correct notes heard, no collision) | ≥ 95, S2 at 0 dB ≥ 90 |
| false wrong % (correct notes marked wrong) | ≤ 1 |
| wrong flagged % (W takes) | ≥ 70 |
| onset med/p95 ms | median ≤ 30, p95 ≤ 60 |
| jitter ms (start to end sweep) | ≤ 10 |
| delay spread (line under the table) | ≤ 10 over the takes of one device |

Rows marked INFO (S2x and S3) are comparisons. They do not decide anything alone. The "undecidable %" column shows the share of correct notes the verifier credited because it could not judge them (two players on the same note, or band sound on the note).

Under the table, **Decisions** prints what the result means:

| Result | Decision |
|---|---|
| S2 at −10 dB fails | The band needs wired headphones. |
| S2 passes only at −10 dB | The band volume is capped at −10 dB. |
| D1 fails | Duets ship as call-and-response, one part at a time. |
| D2 fails and D1 passes | The game adds a "move closer" prompt. Record D2 again after that. |
| S3 passes | Browser echo cancellation is worth a second look. |
| S2x judges far fewer notes than S2 −3 dB | The harmonizer rules are needed. |

21. Paste the two tables and the phone model into the follow-up tracker. → *The result is recorded for the next plan.*

## If it does not work

- **"chirp found" is FAIL** — the microphone did not hear the sweep. Check that the volume is at maximum and that nobody played during the sweep. In S3 this is expected, because echo cancellation removes the sweep.
- **The page shows "Error: Permission denied"** — the browser blocked the microphone. Allow the microphone in the site settings and reload the page.
- **The phone saves files with a "(1)" suffix** — the two files of a pair no longer match. Rename them to the same name before step 18.
- **A note is disputed** — open the `.wav` file and listen at the time the verifier prints under a FAIL row. The time is in seconds after the start of the first sweep.
