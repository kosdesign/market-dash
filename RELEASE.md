# Market Dash 7.10 release candidate

This build includes Applebell Market and Moonberry Night Market. Each Naka Lite launch supports 2–6 players and lasts four minutes. Run one game process per service. Rooms and reconnect seats live in memory.

## Local verification

From source, run `npm ci`, `npm run build`, `npm test`, then `npm run qa:release`. Run `npm run package:release` to create the runtime archive. From an extracted archive use Node.js 22.13 or later and run `npm run qa:release` directly. It includes the server dependency and compiled clients.

The local test starts two rooms on loopback, votes 4–2 in each, drives twelve WebSocket clients, compares state checks, reconnects a seat, requests a repair and checks every rank and score. A local fixture rejects the first submission with HTTP 503 and must receive the same body again. The test takes just over four minutes. No real platform credentials or rewards are used.

## Staging and release gates

1. Provision a running host with persistent storage. Set `PLATFORM=naka`, `NAKA_API_URL`, `NAKA_SERVER_KEY` and `PUBLIC_URL` in the server environment. Set `DATA_DIR` to a writable persistent directory. The default is `/data`. Confirm the game slug or set `NAKA_GAME_SLUG`. Never put credentials in the archive or client.
2. From the extracted directory run `npm start`. Forward HTTPS and WebSocket upgrades to the same Node process, preserving the game origin. Check that `/healthz` returns 200 and `ok`, and that both game pages load. Leave the process running for active rounds.
3. Confirm 2–6 seats and the launch address in the platform. Launch a real staging party from the platform on desktop and physical iOS and Android devices. Test both maps with six participants, a mid-race refresh, a background/resume cycle and a checkout. Verify a single result per session with all six scores, correct map, time, ranks and expected reward policy. Verify Back to party.
4. Promote the same tested client and server together only after those checks pass. Confirm health, a real launch, and result delivery. Monitor the pending queue and delivery errors.

## Rollback

Keep the previous runtime and persistent result queue. Stop new launches and drain active rooms before replacing the process. Restore the previous client and server together, retain the queue and recheck health and result delivery before reopening launches. Never delete pending results to clear an error.
