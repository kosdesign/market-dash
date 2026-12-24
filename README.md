# Market Dash · Applebell Market

A 3D shopping race for one shopper against three bots or 2–6 friends.

## Run locally

Use Node.js 22.13+ and run these commands in the game directory.

```sh
npm ci
npm run build
npm start
```

Open [Applebell Market](http://localhost:5182/). For LAN play, open the host's LAN address before copying an invite. The Node server handles rooms at `/ws` and health checks at `/healthz`. The routes `/`, `/index.html` and `/applebell.html` all serve the same 3D game.

For offline Solo play, open `output/applebell/Applebell.html` after building.

## Verify changes

- Run `npm test` for game rules, animation, networking and Naka Lite checks.
- Run `npm run bench:applebell` and `npm run bench:jitter` for transport and movement benchmarks.
- Run `npm run preview:naka -- 2` to simulate two platform seats locally.

See the [Applebell guide](design/applebell/README.md) for controls, assets, multiplayer and Naka Lite deployment. The [3D design notes](design/MARKET-DASH-3D.md) cover the original direction.
