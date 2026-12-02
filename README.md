# PINPOINT — Motion-Controlled Bowling

A browser 3D ten-pin bowling game. A laptop or TV shows the bowling hall (Three.js + Rapier physics). Your phone is the controller: scan the QR code, tilt to aim, flick to throw. Made by Onnistus Lopes.

## Run locally
```bash
npm install
npm start        # http://localhost:3000
npm test
```
Phone motion sensors only work over HTTPS (Render provides this). Without them the phone still has an aim slider and a Practice throw button.

## Deploy on Render (free)
1. Put these files at the top level of a GitHub repo (`package.json` and `server.js` must be in the repo root, on the `main` branch). Do not upload `node_modules`.
2. Render → New → Web Service → pick the repo.
3. Runtime Node · Branch `main` · Build `npm install` · Start `npm start` · Instance Free · Health Check Path `/healthz`.
4. Open the Render URL on the laptop/TV, scan the QR with the phone.
The free tier sleeps when idle; the first load can take about 30 seconds.

## How to play
- Phone: tap **Enable motion control**, hold the phone flat like a tray, tap **Set centre**.
- Aim: tilt the phone left or right (about 25 degrees is full aim).
- Throw: flick the phone sharply, in any direction. A harder flick is a faster ball.
- Keyboard on the display: Left/Right aim, Space throw, Enter start/continue, P pause.
- The result card closes by itself after about 3 seconds.

## Notes
- Real dimensions: lane 1.05 m wide, head pin 18.29 m from the foul line, real pin and ball size and weight.
- Dependencies are pinned to exact versions. The server serves Rapier from whichever file name the installed version uses.
- Tests: `tests/scoring.test.js` and `tests/rules.test.js` need nothing installed; `tests/physics.test.js` needs `npm install`.
