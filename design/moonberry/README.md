# Moonberry Night Market

[Concept](Concept.png) · [Gameplay camera render](Moonberry.png) · [Market scene](Moonberry.blend) · [Product render](Goods.png) · [Product scene](Goods.blend)

Phase 7.2 is a Blender art study. Open the scene in Blender 5.3 and press F12 at frame 99 to see the lighting and composed view. The six Applebell shoppers retain their original rigs and carts. The timeline previews the run cycle in place. Hide collection 14 to review the plaza without shoppers.

Each kiosk contains three pickup groups numbered 00 through 17. The parent empty carries a zero-based product ID. Move the group to reposition a collectible. The three bunny counters come from Applebell. The central flower bed, boost marking and pickup rings are visual guides for later gameplay work.

| ID | Product | Location |
| --- | --- | --- |
| 0 | Bubble tea | Left |
| 1 | Steamed bun | Back left |
| 2 | Glazed skewer | Back right |
| 3 | Cotton candy | Right |
| 4 | Mango sticky rice | Front left |
| 5 | Star waffle | Front right |

## Rebuild the art

Run from this directory on the design machine with Blender 5.3 and Arial Rounded Bold available. These commands regenerate the corresponding blend and PNG files. The saved lettering is mesh geometry.

```sh
blender -b --python-exit-code 1 -P build.py -- final
blender -b --python-exit-code 1 -P build.py -- goods
```

The builder reads the source scenes in the sibling applebell, friends and mochi-mint directories. Both saved scenes can be opened independently.

## Phase 7.3 · Festival loop

[Watch the silent preview](Moonberry-Motion.mp4) · [Open the animation](Moonberry-Motion.blend) · [Full-size still](Festival.png)

In Blender 5.3 play frames 1–180 at 30 fps. The fixed camera keeps the entire plaza visible. Frame 19 shows Mochi and Sunny cheering together. Each shopper stays by their cart and alternates Idle and Celebrate on the Night parade NLA track. The original face and body tracks remain available, muted in the motion file.

- Collection 02 holds the crescent, garden stars and expression keys. The blueberry pivots from the Blueberry • hop control.
- Collections 03–08 hold the pickups and roof mascots. The animated models retain the product IDs from the base scene.
- Collection 16 contains the pendant pivots, fireflies, steam, sparkles and berry control. The bulbs and their supporting wires remain in collection 10.
- The Ferris wheel rotates four spokes per cycle. Its alternating gondola colors line up again at frame 181. Exclude that duplicate frame from playback.

Rebuild and check the animation from this directory. The checks reopen the saved file and verify the six shoppers, product motion, effect counts and loop boundary.

```sh
blender -b Moonberry.blend --python-exit-code 1 -P motion.py
blender -b Moonberry-Motion.blend --python-exit-code 1 -P check-motion.py
```

The source file defaults to 1920 × 1080. To render the lighter preview with Blender and FFmpeg, run the following commands. Keep the frames directory local.

```sh
blender -b Moonberry-Motion.blend --python-expr "import bpy; s=bpy.context.scene; s.render.resolution_percentage=50; s.cycles.samples=4" -a
ffmpeg -framerate 30 -start_number 1 -i frames/Moonberry-%04d.png -frames:v 180 -c:v libx264 -crf 15 -preset slow -pix_fmt yuv420p -movflags +faststart Moonberry-Motion.mp4
```

## Phase 7.4 · Play against three bots

Run `npm run build` and `npm start` in the game directory. Open [Moonberry Night Market](http://localhost:5182/moonberry.html) or use the market switch in Applebell. Both pages are self-contained. Keep the two files in `output/applebell` together when copying the offline version so the switch works.

Choose a shopper and start the one-minute sprint or four-minute race. Move with WASD, the arrow keys or a drag. Use Space or Dash to burst forward. Collect items marked by yellow rings and stop on any green PAY pad for one second. Each delivery scores 10 per item. Finishing the list adds 20. The first list includes mango sticky rice, bubble tea and a star waffle.

The cyan arrows on the east side grant 1.35 seconds of speed. A warning marks the upper crossing two seconds before a food cart appears. The cart alternates directions every twelve seconds. It bumps unprotected shoppers without taking their items. Friends and Naka Lite support [market voting](../../README.md#multiplayer-market-vote) for 2–6 players.

### Export the festival again

The checked-in WebP, compressed GLB and stock positions are enough for a normal game build. Run these commands from this directory after changing the Blender scene.

```sh
blender -b Moonberry-Motion.blend --python-exit-code 1 -P bake.py
node ../applebell/build.mjs --festival --web
```

The still pass contains fixed scenery and lighting. The WebGL pass uses Blender meshes for the six foods, signs, clerks, moon, berry, wheel and lanterns. The browser animates them and draws the traffic cart, boost, steam and particle effects. Blender coordinates map to game coordinates as (14 + x, 0.25 + height, 10.73 − y).

## Phase 7.5 · Night market sound

Click Sound to hear the mix and adjust Music, Ambience, Effects and Voices. M toggles mute. The original instrumental Lantern Run loops during normal play. Star Sprint takes over for the last 16 seconds of either race length. Night Market keeps playing independently under both tracks. The cart rings twice on its approach side, then its wheels pan with its position. The express strip uses a pitched zip and dash from the shared effects bank.

The three MP3 files are bundled only in the Moonberry page. The original recordings were created with Sound. The optional sound/pack.py script expects private stereo WAV sources in output/moonberry/sources and uses FFmpeg for leveling and encoding. Ordinary builds use the checked-in files.
