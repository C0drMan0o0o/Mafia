# Mafia

A party game for one table and a phone each. One player opens a room, everyone else joins with a four-letter code, and the server deals the roles, runs every night and vote, and keeps the secrets to itself.

**Play it:** [sanjith-mafia.vercel.app](https://sanjith-mafia.vercel.app)

Next.js 16 (App Router) · TypeScript in strict mode · Tailwind CSS 4 · Upstash Redis · Vitest · Playwright · Vercel

## Features

### Setting up a table

- **Short room codes.** Four letters without I or O, so they're easy to read out. Friends join by scanning the QR code in the lobby, typing the code, or opening a share link (the phone's share sheet, or the clipboard), which shows the room code and the game's image in chat apps. A table holds 4 to 20 players, each with a unique nickname.
- **Join a game that's already running.** Someone who arrives mid-game takes a seat on a waiting list: their phone says they'll be dealt in at the next game and shows only who is at the table, never roles, picks, votes or results. The table sees who is waiting, and when the host plays again or restarts, the waiting players join the lobby.
- **The host picks the roles.** Mafia, Doctors (0–2) and Detectives (0–2); villagers fill the remaining seats. Until the host changes anything, the counts follow a recommendation that grows with the table, and "Reset to recommended" returns to it.
- **No surprises at start.** The lobby lists every reason the game can't start yet, and the server checks the setup again when the host starts. A balance hint (Village-favoured, Balanced, Mafia-favoured) is advice only. If players join or leave after the host set the counts, the counts stay and the host is asked to review them.
- **House rules.** Whether a doctor can protect themselves, whether they can protect the same player two nights running, whether roles are revealed on elimination, and whether phases have timers (off unless the host turns them on) and how long each runs.

### Playing

- **A role card nobody else can read.** Each player taps a face-down card to see their role and taps again to hide it; mafia see their partners on it. Later, a press-and-hold chip in the header shows it again.
- **Night on everyone's phone.** Mafia, doctors and detectives act from their own screens. Mafia see each other's picks beside every target and are told when they're split, detectives get their answer straight away, and everyone else sees "The town sleeps".
- **Every pick is confirmed.** Tapping a player at night or on the ballot (or Skip) only selects them; nothing is sent until the player taps Confirm, and Cancel drops the selection. A pick already sent stays marked until a new one is confirmed.
- **Results as cards.** Each night and vote result is announced to the table, and the player it's about reads it in the second person ("You were saved", "You were voted out"). When the host narrates, the narrator announces the night instead, and phones show no card for it.
- **Discussion, then a public vote.** The vote opens once every living player taps "Ready to vote". Votes are visible while voting and can be changed until the vote closes.
- **See who you're waiting for.** The reveal, the discussion and the vote name the players who haven't tapped yet. At night only a count is shown, since names would give the roles away; the mafia count as waiting until they agree on a target.
- **Dead players stay at the table.** They watch everything public but can't act, vote or learn any more roles.

### Hosting

- **Countdowns that agree.** Deadlines are kept on the server, and each phone corrects its countdown for clock drift.
- **Play or narrate.** The host either plays with a card like everyone else or narrates: no card, no night action and no vote, but a folded-away sheet of every player's role, the public vote tally, and all the host's controls. Narrating needs at least 5 people in the room, the host included.
- **The narrator announces the night.** While the night runs, the narrator sees every mafia pick, protection and investigation as it comes in. At dawn their phone shows how the night went, and every other phone says "Listen to the narrator" and shows nobody dead, the victim's included. Deaths appear once the narrator starts the discussion; phones never say who was saved. A night log keeps every past night for the narrator.
- **Move the game on.** The host can start the night, end it, end the discussion or close the vote at any time, with or without timers.
- **Hand over the host's controls** to any other player, at any point in the game, unless the host is narrating it.
- **Remove a player.** In the lobby the host can take anyone out of the room, and that player's phone says so. During a game the host can take out a player who has left or whose phone has died: they're out as if eliminated, so the night, the discussion and the vote stop waiting for them, and the other mafia no longer need their pick to kill.
- **Play again** with the same table and settings; roles are dealt afresh. Before the game is over, the same control restarts it: everyone goes back to the lobby, no roles are revealed, and the host can change the setup before dealing again.

### Staying connected

- **Seats survive reloads.** Each tab keeps its own seat, so several players can share one browser, one tab each. Reloading or reconnecting puts you back in your seat.
- **Eases off in the background.** Phones check for changes every 1.5 s, slow to every 5 s while the tab is in the background, and catch up as soon as it's back. When the server can't be reached, retries spread out to at most 8 s.
- **Rooms tidy themselves away** 6 hours after their last change.

## Rules

### How a round goes

| Phase | What happens | It ends when |
| --- | --- | --- |
| Lobby | Players join. The host sets the roles and house rules. | The host starts the game, with at least 4 players dealt a card (5 people when the host narrates) and a valid setup. |
| Reveal | Roles are dealt at random. Each player looks at their card. | Everyone has tapped "I've seen my role", 60 s have passed (with timers on), or the host presses "Start the night now". |
| Night | Living mafia choose a target, doctors protect a player, detectives investigate one. | A majority of living mafia agree on one target and every living doctor and detective has acted, or the host presses "End the night". The timer only paces the night: when it runs out, the night still waits. |
| Dawn | Only when the host narrates. The narrator announces the night; phones show nothing of it yet. | The narrator presses "Start the discussion". |
| Discussion | The night's result is announced (by the narrator, at dawn, when the host narrates). The table talks it over. | Every living player has tapped "Ready to vote", the timer runs out (with timers on), or the host presses "End discussion and vote now". |
| Vote | Every living player votes for another living player, or skips. | Every living player has voted, the timer runs out (with timers on), or the host presses "Close the vote". |
| Game over | The winning team and everyone's role are shown. | The host presses "Play again with this table". |

The host can also restart at any point in a game, which goes straight back to the lobby.

After the vote, the next night begins, until one side wins.

### Details

| Rule | Behaviour |
| --- | --- |
| Valid setup | At least 1 mafia, 0–2 doctors, 0–2 detectives, no more special roles than players, and mafia strictly outnumbered by everyone else. |
| Recommended counts | One mafia per four players dealt a card (at least one), one doctor and one detective. |
| Narrating host | The host takes no card and isn't one of the game's players: the night, the discussion, the vote and the win never count them. They see every role and keep the host's controls, but can't pass hosting on until the table is back in the lobby, where they take their seat again. Their nickname stays taken and they count towards the 20-player limit. Each night ends in a dawn with no deadline; a win decided in the night waits until the narrator ends it. |
| Mafia target | The night waits until a strict majority of living mafia pick the same player; once they have, it doesn't wait for the rest. If the host ends the night first, nobody dies. Mafia can't target mafia, and can change their pick until the night ends. |
| Doctor | Any doctor protecting the target saves them. The morning names who was saved, never which doctor saved them; a protection nobody attacked isn't announced. When the host narrates, phones never say who was saved: the narrator decides whether to. |
| Detective | One investigation per night, of anyone but themselves. Only that detective, and the narrator if the host narrates, learns "Mafia" or "Not Mafia". |
| Vote count | The single most-voted player is eliminated. A tie between leaders, a skip count at least as high as the leader's, or no votes at all eliminates nobody. |
| Winning | Checked after every elimination. Village wins when no mafia are left; mafia win when living mafia are at least as many as everyone else alive. |
| Leaving | Possible in the lobby, once the game is over, or at any time for a player still waiting for the next game. Someone who leaves a finished game stays in its results, marked as having left, and isn't in the next one. If the host leaves, narrating or not, the next player to have joined becomes host; if the whole table leaves a finished game, the lobby opens for anyone who was waiting. |
| Joining mid-game | Allowed while a game is running. The player waits for the next game and isn't in this one. Waiting players count towards the 20-player limit and their nicknames are taken. They are seated, after the rest of the table, when the host plays again or restarts. |
| Removing a player | Host only, never themselves, and not once the game is over, except for a waiting player, who can be removed at any time. In the lobby, or from the waiting list, the player leaves the room and can join again with the code. During a game they are out for good: the table is told, their role is shown if roles are revealed on elimination, their picks and votes are dropped, and so are picks and votes for them. The win is checked, and the phase ends if it was only waiting for them. |

### House rules

| Setting | Default | Range |
| --- | --- | --- |
| Host narrates instead of playing | Off | |
| Doctor can protect themselves | On | |
| Doctor can protect the same player two nights running | On | |
| Reveal roles on elimination | On | |
| Timers | Off | |
| Night | 60 s | 15–300 s |
| Discussion | 180 s | 15–900 s |
| Vote | 60 s | 15–300 s |

While timers are on, the reveal lasts up to 60 s; it isn't adjustable. The night timer never ends the night on its own: the night waits for the mafia to agree and for every living doctor and detective, or for the host. With timers off, no phase has a deadline: each phase ends once everyone has acted (or tapped ready), and the host can move any phase on.

## Architecture

The game is three layers with one rule between them: only the server ever holds the whole game, and each phone only ever receives its own view of it.

```mermaid
flowchart TB
  subgraph Phone["Each phone (browser tab)"]
    Screens["Screens<br/>components/room"]
    UseRoom["useRoom<br/>seat, stale responses, clock offset"]
    Transport["RoomTransport<br/>polling: 1.5 s, 5 s in the background"]
    Client["Typed API client<br/>lib/client/api.ts"]
    Screens --> UseRoom
    UseRoom --> Transport
    UseRoom -- "actions" --> Client
    Transport --> Client
  end

  subgraph Server["Vercel functions (stateless)"]
    Routes["Route handlers<br/>app/api/rooms/**<br/>zod-validated, one per action"]
    Service["roomService<br/>authenticate → load → apply → save → view"]
    Engine["Game engine, pure<br/>lib/game: applyAction, advanceIfExpired"]
    View["toPlayerView(state, playerId, now)"]
    Routes --> Service
    Service --> Engine
    Service --> View
  end

  subgraph Storage["RoomRepository"]
    Redis[("Upstash Redis<br/>room:CODE → version + data<br/>6 h TTL")]
    Memory[("In-memory<br/>tests and local dev")]
  end

  Client -- "HTTPS + Bearer token" --> Routes
  Service -- "load / compare-and-set" --> Storage
  View -- "{ ok: true, data: PlayerView }" --> Client
```

A vote, from tap to response. Every authenticated request, including the poll, follows the same path; the poll simply has no action to apply.

```mermaid
sequenceDiagram
  participant P as Phone
  participant R as vote route
  participant S as roomService
  participant DB as Redis
  participant E as Engine

  P->>R: POST /api/rooms/ABCD/vote { choice }<br/>Authorization: Bearer token
  R->>R: check the room code, validate the body
  R->>S: performAction(code, token, playerId → vote)
  loop up to 8 attempts
    S->>DB: load room (version n)
    S->>S: hash the token, find whose seat it is
    S->>E: applyAction(state, vote, { now, random })
    Note over E: advances an expired phase first,<br/>then applies the vote
    S->>DB: save version n + 1 only if still at n (Lua)
    alt saved
      DB-->>S: ok
    else another request wrote first
      DB-->>S: conflict, so reload and try again
    end
  end
  S->>E: toPlayerView(state, playerId, now)
  S-->>P: { ok: true, data: view }
```

### Project layout

```
lib/game/            The engine: pure TypeScript, no I/O
  types.ts             Game state, actions, errors, and the per-player view types
  constants.ts         Player limits, role limits, timer defaults and ranges, house-rule defaults
  setup.ts             Recommended role counts, setup validation, balance hint
  lobby.ts             Create, join, leave, settings, start, ready, host transfer, play again
  roles.ts             Fisher–Yates deal with an injected random source
  phases.ts            Entering each phase and setting its deadline
  night.ts             Night actions, the mafia majority, resolving the night
  day.ts               Ready to vote, ending the discussion, votes and their tally
  win.ts               Win conditions
  removal.ts           The host removing a player, in the lobby or mid-game
  reducer.ts           applyAction and advanceIfExpired
  view.ts              toPlayerView, knownRolesFor, the narrator's view, and what players see when the host narrates
  helpers.ts           Small shared helpers
  index.ts             The engine's public API
lib/server/          Storage and the request pipeline
  env.ts               Validated Upstash settings
  repository.ts        RoomRepository interface and the room TTL
  redisRepository.ts   Lua scripts for atomic create and compare-and-set
  memoryRepository.ts  The same semantics in memory
  storage.ts           Picks the repository
  identity.ts          Room codes, player ids, tokens and their hashes
  roomService.ts       authenticate → load → apply → save → view, with retries
  errors.ts            Application errors
  http.ts              Response envelope, error-to-status mapping, action-route factory
lib/client/          Browser side
  api.ts               Typed API client
  transport.ts         RoomTransport and the polling implementation
  session.ts           Per-tab seat storage
  useRoom.ts           The hook every screen reads from
  countdown.ts         Clock-offset countdown maths
  roles.ts             Role labels and the publicly known roles
  events.ts            Which host removals are still shown to the table
lib/site.ts          The site's address, name and description
lib/brandImage.tsx   Font, colours and icon for the generated images
app/                 Also the link-preview image, home-screen icons, web app manifest and robots.txt
app/api/rooms/       One thin route handler per action
app/, components/    Home, lobby, role reveal, night, dawn, day and vote, game over, the waiting screen, the narrator's role sheet and night log, host controls
e2e/                 Playwright tests: each player on their own phone-sized browser, against the in-memory store
```

## How roles stay secret

The server never sends the game state. Every response carries `toPlayerView(state, playerId, now)`, built for the player making the request, and these rules decide what goes into it.

- **A leak is a type error.** The server's `Player` has a `role`; the `PublicPlayer` sent to phones declares `role?: never`, so passing one where the other is expected doesn't compile. Public players are built field by field, never by spreading a `Player`, and a test uses `@ts-expect-error` to keep it that way.
- **One function decides who knows which roles.** `knownRolesFor` gives you your own role; the other mafia if you are mafia; roles announced on elimination, if the host turned reveals on; and everyone's role once the game is over. Dying doesn't reveal anything extra. A narrating host gets every role, and every night's picks and results, from a view of their own, with no card, night action or ballot. When the host narrates, players' views never carry who was saved, and at dawn they show the night's victim alive and leave out the night's result until the narrator moves on. A player waiting for the next game gets a view with no roles, results, picks or votes at all.
- **Night secrets stay with their owners.** Mafia picks appear only in mafia views. A detective's results appear only in that detective's view. A doctor's protection is shown to that doctor and nobody else; when it stops a kill, the morning says who was saved but not by whom. The one exception is a narrating host, whose view carries every pick, protection and investigation; no player's view ever does.
- **You are your token, not your name.** Creating or joining a room returns a 256-bit random token. Redis keeps only its SHA-256 hash, beside the game state rather than in it, and compares it in constant time. The server works out who is asking from the token alone, so nobody can request another player's view.
- **The screen doesn't give it away.** The player list is always on screen, so it shows only publicly announced roles, never your own or your fellow mafia's.

`lib/game/view.test.ts` checks each rule against the engine, and `lib/server/api.test.ts` checks through the real route handlers that no response contains another player's role.

## Design decisions

- **A pure engine.** `applyAction(state, action, { now, random })` does no I/O and returns either a new state or a `{ code, message }` error. Injecting the clock and the random source makes timers and deals deterministic in tests; in production the random source is cryptographic.
- **Nothing kept in server memory.** Vercel functions come and go, so every request loads the room from Redis and writes it back.
- **Optimistic concurrency.** Each room is a Redis hash with a `version` and the JSON `data`. A Lua script saves only if the version hasn't moved; if it has, the service reloads and applies the action again, up to 8 times before answering `CONFLICT`. Two players voting at once can't overwrite each other.
- **Timers without background jobs.** Each phase stores its deadline. `advanceIfExpired` runs before every action and on every poll, so the first request after a deadline moves the game on, and a poll only writes when that happens. Views include `serverNow`, which phones use to correct their countdown for clock drift.
- **Storage behind an interface.** Business logic talks to `RoomRepository`. Redis implements it in production; an in-memory version with the same compare-and-set rules runs the tests.
- **A transport you can replace.** Screens depend on `RoomTransport`, not on polling, so moving to WebSockets means one new implementation and no changes to the screens or the engine.
- **Thin, uniform routes.** One factory builds every action route from a zod schema and a mapping to an engine action. Every response uses the same envelope, `{ ok: true, data }` or `{ ok: false, error }`, sent with `Cache-Control: no-store`, and each error code maps to one HTTP status.
- **Rooms clean up after themselves.** A room expires 6 hours after its last write, since every save refreshes the expiry, and is deleted as soon as its last player leaves.
- **Rate limiting at the edge, not in code.** Creating and joining a room are the only requests that need no token, so a Vercel Firewall rule, set up in the dashboard, limits them to 30 a minute per IP. Polling and game actions aren't limited, so a game in progress is never blocked. The firewall turns requests away before any function runs; a limiter in the app would keep its counts in Redis, and its own checks would use up the Redis quota it was meant to protect. The limit is generous because a whole table usually shares one Wi-Fi network, and so one IP. Blocked responses carry an `x-vercel-mitigated` header, which the API client turns into "Too many tries from this network. Wait a minute, then try again."
