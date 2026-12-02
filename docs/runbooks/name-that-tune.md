# Run "Name that tune" with the family and send the answers

**Who:** each family member, one at a time, on any phone or computer with sound.
**How long:** about 5 minutes per person.
**Urgency:** when convenient.
**Result:** a JSON file per person. The answers set the score at which an Easy version still sounds like its song.

## Why this is a human step

The game measures how close an Easy version is to the original with a number. Only people can say whether they still recognise the tune. The answers tell which number matches "I know this song".

## What is broken until you do it

Nothing. The Easy version uses a start value of 0.68 until the answers arrive.

## Steps

1. Open `https://jonaseck2.github.io/flute-hero/name-that-tune.html`. → *The page "Name that tune" opens.*
2. Type the listener's name or initial. → *The name shows in the field.*
3. Press **Play**. → *A short piece of a song plays.*
4. Choose the song title, or **I don't know**. → *The next piece is ready. The counter shows "2 of 12".*

   NOTE: Do not guess from the title list alone. If you do not recognise the tune, choose **I don't know**.

5. Do steps 3 and 4 for all 12 pieces. → *A table with 12 rows shows.*
6. Press **Download JSON**. → *The phone saves a file such as `name-that-tune-<name>-<date>.json`.*
7. Do steps 1 to 6 for the next person. → *One file per person.*
8. Send the files to Claude in a session, or put them in one folder on the Mac. → *Claude runs `npm run tune:report -- <folder>` and sets the threshold.*

## Check the result

The report prints one line per version (original, easy, heavy) with the share named correctly. Expected: the originals are named most often. If the Easy versions are named about as often as the originals, the threshold is right or can go lower.
