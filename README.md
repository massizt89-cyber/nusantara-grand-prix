# Nusantara Grand Prix

A 3D browser racing game set in Indonesia: 3 tracks, 6 cars, 12 racers,
5 laps. Brake early, drift the hairpins, and beat 11 rivals to the line.

![Nusantara Grand Prix finish](screenshots/1-finish.jpg)

## Tracks and cars

- **Jakarta Street Circuit** — flat city loop, walls close.
- **Bromo Volcano Pass** — hairpins, a 60 m climb, and fog.
- **Bali Sunset Coast** — fast sweepers by the sea at sunset.

Six cars with different speed, grip, and drift behaviour: Komodo GT, Garuda
Rally, Cendrawasih F1, Badak Pickup, Elang Coupe, and Naga Drifter.

## How to play

Pick a track and a car with the mouse, then click **START RACE** (or press
**Enter**).

| Key | Action |
| --- | --- |
| **W A S D** or arrow keys | Drive (throttle, steer, brake) |
| **Space** | Drift |
| **R** | Reset to the track |
| **P** | Pause / resume |
| **Esc** | Back to menu |
| **M** | Sound on/off |

The HUD shows lap, position out of 12, gap, race and lap times, speed, drift
points, and a track map. Results list the full standings after 5 laps.

| Drift | Race | Results |
| --- | --- | --- |
| ![Drifting](screenshots/2-drift.jpg) | ![Racing](screenshots/3-race.jpg) | ![Results](screenshots/4-results.jpg) |

## Run locally

No build step and no network access are needed; the game is static files in
`game/`, with Three.js vendored locally.

```sh
node serve.ts
# or: python3 -m http.server 8080 --directory game
```

Then open <http://localhost:8080>. `serve.ts` uses only the Node standard
library (Node 22 or newer). A keyboard is required to drive.

## Contest result

Built for the make.fun bounty **"Make the best racing game"**. This is the
version that was judged (a later local revision exists and is not included
here). It finished on **4 December 2026** in **536th place**, with a score of
**51.86%** and **$0** in prizes. It did not win; this repository is an honest
archive of the finished entry.

## License

MIT — see [LICENSE](LICENSE). The vendored Three.js library is also MIT;
see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
