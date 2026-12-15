# Clash of Classes student videos: voice-over scripts

Four short "how to" videos for rolling the site out to students. Each one has big captions on
screen, so it also works with the sound off. Read the lines below over the matching caption. The
times are rough, so go by the captions rather than the clock.

All four videos use **practice data** (made-up students like "Ann L." and made-up numbers). No real
student names, 800#s or points appear.

---

## 1. Find your way around (tour.mp4, about 1½ minutes)

| When the caption says… | Say |
|---|---|
| *Title: Find your way around* | "Here's a quick tour of Clash of Classes, our squad competition." |
| Go to clashofclasses.org | "Start at clashofclasses.org. It works on your Chromebook or your phone." |
| The board shows which squad is in the lead | "This board shows which squad is winning right now. It updates live as points come in." |
| Next up | "Next up counts down to our next big event, so you know what's coming." |
| My Squad: type your 800# | "Tap My Squad and type your 800 number. That's how the site knows who you are." |
| Your squad, your place in the race, and your badges | "Here's your squad, where you stand in the race, and the badges you've earned. Everything you do adds to your squad." |
| Pulse: quick polls | "Pulse has quick polls. There are no right or wrong answers." |
| Tap your answer | "Just tap your answer. Every vote counts for your squad, so vote every day." |
| Map | "The Map shows the school. Squads take over areas by earning points there." |
| Trait | "Trait shows this month's Life Ready Graduate trait, the one we're all working on." |
| *End: Together we climb* | "Every point you earn helps your squad. Together we climb!" |

## 2. My Climb (climb.mp4, about 1 minute)

| When the caption says… | Say |
|---|---|
| *Title: My Climb* | "My Climb is your own page, with your own climber." |
| Open My Climb and sign in | "Open My Climb and sign in with your school Google account." |
| Your creature evolves | "As you earn points, your creature evolves and gets bigger and stronger." |
| Pick a boost | "Pick a boost. It makes one kind of thing you do count extra for your squad." |
| Your creature, your squad, and your place | "At the top you'll see your creature, your squad and where your squad is in the race." |
| Tickets are personal goals | "Tickets are personal goals. Finish one and your squad earns the points." |
| Draw three, keep at least one | "Draw three tickets and keep the ones you want, at least one. You can hold three at a time." |
| Game: this month's opponent | "The Game tab shows this month's opponent. Every squad works together to beat it." |
| Earn gear, then tap it to wear it | "You earn gear as you climb. Tap a piece to put it on your creature." |
| Unlock titles, frames and scenes | "Keep going to unlock titles, frames and scenes for your page." |
| *End: Keep climbing* | "Every point you earn helps your squad. Keep climbing!" |

## 3. Trait Arcade (arcade.mp4, about 1 minute)

| When the caption says… | Say |
|---|---|
| *Title: Trait Arcade* | "The Trait Arcade has games all about this month's trait." |
| Open the Arcade tab | "On My Climb, open the Arcade tab." |
| The ⭐ look-for is this week's focus | "Each week has a star look-for. That's what we're watching for in class too. Right answers on it earn a bonus." |
| Read how to play, then press Start | "Press Play This Week, read how the game works, then press Start." |
| Read the card. Your move is your answer. | "Read the card, then pick your answer. Here you drop the case into the right bin." |
| Tap the right bin, or steer with the arrow keys | "You can tap the bin, or steer with the arrow keys." |
| Right answers in a row build a combo | "Get answers right in a row to build a combo, all the way up to times four." |
| More games below | "There are more games below. Every game you play earns Pebbles for your squad, and 100 Pebbles make a squad point." |
| *End: Play for your squad* | "Show the trait, earn the points. Play for your squad!" |

## 4. Summit Party (summit.mp4, about 1½ minutes)

| When the caption says… | Say |
|---|---|
| *Title: Summit Party* | "Summit Party is our squad board game. We play it together in class." |
| Your teacher starts Summit Party | "Your teacher starts the game on the big screen." |
| Every squad has a creature on the trail | "Each squad has a creature on the trail around the mountain." |
| When it's your squad's turn, tap ROLL | "When it's your squad's turn, someone from your squad comes up and taps Roll." |
| Blue spaces give coins… | "Blue spaces give your squad coins. Red spaces take some away. A question mark is a surprise!" |
| Some spaces let you pick | "Some spaces let you choose: challenge another squad to a duel, buy an item, or pick a path." |
| Save up 20 coins to buy a Summit Flag | "Save up 20 coins to buy a Summit Flag. The squad with the most flags at the end wins." |
| Playing on Chromebooks? | "If your class plays on Chromebooks, join with the game code on the screen and your 800 number." |
| Every round ends with a minigame | "Every round ends with a minigame. Pass the keyboard and press Start." |
| Winners earn coins for their squad | "Win the minigame and your squad earns more coins." |
| *End: Race to the summit* | "Play fair, cheer loud, and climb together. See you at the summit!" |

---

## Making the videos again

If the site changes, re-record them on this computer with the local practice copy (nothing real is
touched, and nothing goes to the live site):

1. `node tests/build-preview.js` (leave it running)
2. `node tools/record-demos.js tour climb arcade summit` (needs `playwright-core` and `ffmpeg-static`
   installed, and Microsoft Edge)
3. The MP4s land in `videos/` (not saved to GitHub). Stills of each step are in `videos/.keyframes/`.

The steps and captions for each video are in `tools/demo-videos.js`.
