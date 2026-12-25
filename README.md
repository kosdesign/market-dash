# Market Dash

A 3D shopping race for one shopper against three bots or 2–6 friends.

## Run locally

Use Node.js 22.13+ and run these commands in the game directory.

```sh
npm ci
npm run build
npm start
```

Open [Applebell Market](http://localhost:5182/). For LAN play, open the host's LAN address before copying an invite. The Node server handles rooms at `/ws` and health checks at `/healthz`. The routes `/`, `/index.html` and `/applebell.html` all serve the same 3D game.

Choose [Moonberry Night Market](http://localhost:5182/moonberry.html) for Solo or Friends. The market switch on either menu opens the other stage. See the [Moonberry guide](design/moonberry/README.md) for its boost strip, food cart and Blender export.

For offline Solo play, open `output/applebell/Applebell.html` or `output/applebell/Moonberry.html` after building.

## Multiplayer market vote

Open **Friends** from either market, create a room and share the invite. Each of the 2–6 players can pick a shopper and vote for Applebell Market or Moonberry Night Market. Click the other market to change your vote. Select either large preview card to vote. Use **Change vote** to open both cards again. Guests press **Ready!** and the host starts the race. A rematch keeps the winning market.

Naka Lite uses the same vote during its 25-second shopper selection. The race starts early when everyone has joined, picked and voted. At the deadline, missing votes count as abstentions. The server counts one vote per connected player, breaks a tied vote randomly and defaults to Applebell if nobody votes. Rejoining players receive the same market and race state.

Solo and multiplayer show the selected market during the existing three-second countdown. The game closes any open preview at the start. Reduced motion skips the camera move. Rejoining an active race skips the intro.

## Six-player performance and balance

Applebell restocks carrots and donuts in 2.2 seconds for five players and 1.4 seconds for six. Apples and bread take 2.6 and 2.2 seconds respectively. All other shelves, including every Moonberry stall, keep the original three seconds. The starting roster fixes these intervals through disconnects. Publish the web build and game server together so both simulations apply the same timings.

Run `npm run bench:markets` for 16 seeded, one-minute races per map. All six carts use the same steering and reaction settings. Compare lists completed and points across runs. These automated runs measure congestion and throughput, not human win rates. Check touch latency and sustained frame rate on real phones before release.

## Verify changes

- Run `npm test` for game rules, animation, networking and Naka Lite checks.
- Run `npm run bench:applebell` and `npm run bench:jitter` for transport and movement benchmarks.
- Run `npm run preview:naka -- 2` to simulate two platform seats locally.

See the [Applebell guide](design/applebell/README.md) for controls, assets, multiplayer and Naka Lite deployment. The [3D design notes](design/MARKET-DASH-3D.md) cover the original direction.

## Release verification

Run `npm run qa:release` for a four-minute, twelve-client Naka Lite integration check on loopback. Run `npm run package:release` after a successful build to create a runtime archive at `output/release/market-dash-7.10-rc.tar.gz`. See the [release checklist](RELEASE.md) for deployment, staging checks and rollback.
