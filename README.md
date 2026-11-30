# Mafia

A party game for one table and a phone each. One player opens a room, everyone else joins with a four-letter code, and the server deals the roles, runs every night and vote, and keeps the secrets to itself.

Next.js 16 (App Router) · TypeScript in strict mode · Tailwind CSS 4 · Upstash Redis · Vitest · Vercel

## Features

### Setting up a table

- **Short room codes.** Four letters without I or O, so they're easy to read out. Friends join with the code or a share link (the phone's share sheet, or the clipboard). A table holds 4 to 20 players, each with a unique nickname.
- **The host picks the roles.** Mafia, Doctors (0–2) and Detectives (0–2); villagers fill the remaining seats. Until the host changes anything, the counts follow a recommendation that grows with the table, and "Reset to recommended" returns to it.
- **No surprises at start.** The lobby lists every reason the game can't start yet, and the server checks the setup again when the host starts. A balance hint (Village-favoured, Balanced, Mafia-favoured) is advice only. If players join or leave after the host set the counts, the counts stay and the host is asked to review them.
- **House rules.** Whether a doctor can protect themselves, whether they can protect the same player two nights running, whether roles are revealed on elimination, and how long each timer runs, or no timers at all.

### Playing

- **A role card nobody else can read.** Each player taps a face-down card to see their role and taps again to hide it; mafia see their partners on it. Later, a press-and-hold chip in the header shows it again.
- **Night on everyone's phone.** Mafia, doctors and detectives act from their own screens. Mafia see each other's picks beside every target, detectives get their answer straight away, and everyone else sees "The town sleeps".
- **Results as cards.** Each night and vote result is announced to the table, and the player it's about reads it in the second person ("You were saved", "You were voted out").
- **Discussion, then a public vote.** Votes are visible while voting and can be changed until the vote closes.
- **Dead players stay at the table.** They watch everything public but can't act, vote or learn any more roles.

### Hosting

- **Countdowns that agree.** Deadlines are kept on the server, and each phone corrects its countdown for clock drift.
- **Move the game on.** The host can start the night, end it, end the discussion or close the vote at any time, with or without timers.
- **Hand over the host's controls** to any other player, at any point in the game.
- **Play again** with the same table and settings; roles are dealt afresh.

### Staying connected

- **Seats survive reloads.** Each tab keeps its own seat, so several players can share one browser, one tab each. Reloading or reconnecting puts you back in your seat.
- **Eases off in the background.** Phones check for changes every 1.5 s, slow to every 5 s while the tab is in the background, and catch up as soon as it's back.
- **Rooms tidy themselves away** 6 hours after their last change.

## Rules

### How a round goes

| Phase | What happens | It ends when |
| --- | --- | --- |
| Lobby | Players join. The host sets the roles and house rules. | The host starts the game, with at least 4 players and a valid setup. |
| Reveal | Roles are dealt at random. Each player looks at their card. | Everyone has tapped "I've seen my role", 60 s have passed, or the host presses "Start the night now". |
| Night | Living mafia choose a target, doctors protect a player, detectives investigate one. | Every living mafia, doctor and detective has acted, the timer runs out, or the host presses "End the night". |
| Discussion | The night's result is announced. The table talks it over. | The timer runs out, or the host presses "End discussion and vote now". |
| Vote | Every living player votes for another living player, or skips. | Every living player has voted, the timer runs out, or the host presses "Close the vote". |
| Game over | The winning team and everyone's role are shown. | The host presses "Play again with this table". |

After the vote, the next night begins, until one side wins.

### Details

| Rule | Behaviour |
| --- | --- |
| Valid setup | At least 1 mafia, 0–2 doctors, 0–2 detectives, no more special roles than players, and mafia strictly outnumbered by everyone else. |
| Recommended counts | One mafia per four players (at least one), one doctor and one detective. |
| Mafia target | Only a strict majority of living mafia kills. A split, or no picks, and nobody dies. Mafia can't target mafia, and can change their pick until the night ends. |
| Doctor | Any doctor protecting the target saves them. The morning names who was saved, never which doctor saved them; a protection nobody attacked isn't announced. |
| Detective | One investigation per night, of anyone but themselves. Only that detective learns "Mafia" or "Not Mafia". |
| Vote count | The single most-voted player is eliminated. A tie between leaders, a skip count at least as high as the leader's, or no votes at all eliminates nobody. |
| Winning | Checked after every elimination. Village wins when no mafia are left; mafia win when living mafia are at least as many as everyone else alive. |
| Host leaving | Leaving is only possible in the lobby. If the host leaves, the next player to have joined becomes host. |

### House rules

| Setting | Default | Range |
| --- | --- | --- |
| Doctor can protect themselves | On | |
| Doctor can protect the same player two nights running | Off | |
| Reveal roles on elimination | On | |
| Timers | On | |
| Night | 60 s | 15–300 s |
| Discussion | 180 s | 15–900 s |
| Vote | 60 s | 15–300 s |

While timers are on, the reveal lasts up to 60 s; it isn't adjustable. With timers off, no phase has a deadline: the reveal, night and vote end once everyone has acted, and the host can move any phase on, which is the only way to end the discussion.
