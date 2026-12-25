# Applebell Market

[เล่นแข่งกับบอต 3 ตัว](../../output/applebell/Applebell.html) · [ฉาก Blender](Applebell.blend) · [ภาพสนาม](Applebell.png) · [ชิ้นงาน](Objects.png) · [Mochi](Mochi.png)

## Phase 6 · Multiplayer & Naka Lite

Run `npm ci`, `npm run build`, and `npm start` from the game directory with Node 22.13+.
Open [Applebell Market](http://localhost:5182/) in a browser. The offline HTML file still runs Solo. The original /index.html link opens Applebell Market too.

### Friends

[3D storefront](online/Storefront.png) · [Six-player checkout](online/Race.jpg)

Open **Friends**, enter a name and select **Create room**. Share the six-character code or **Copy invite link**. On a LAN, open the game using the host's LAN address before copying a link. A localhost link only works on the host computer. Friends can enter the code under **Join**. Select an available shopper. Tap a shopper or their name at the storefront to switch. The crown marks the host. Guests tap **Ready!** or **Cancel ready**. Changing shoppers clears your ready status. Changing the race length (1 or 4 minutes) clears all guests’ confirmations. The host starts once all connected guests are ready and 2–6 players are online. The online badge shows your own round-trip time to the server, sampled every three seconds in the lobby. The storefront borrows the six race rigs and runs the door animation during the existing countdown. Solo and Friends both offer Mochi, Pip, Boba, Miso, [Taro](../friends/Taro.blend) the raccoon and [Sunny](../friends/Sunny.blend) the cat. Solo pits your shopper against the next three in rotation. Empty seats stay empty.

The race menu leaves the shared clock running. Refresh in the same tab to recover your seat within 30 seconds. Closing the connection unexpectedly reserves a seat. Choosing **Leave race** forfeits it. A connected player takes over if the host leaves the lobby. A message appears when another shopper disconnects, returns or leaves.

Tap the smile button next to Dash or press **C** for [Quick Chat](online/Chat.png). Pick a reaction or phrase by tapping or pressing **1–8** in reading order. Escape closes the menu. The server accepts only the eight presets, at most once every 1.5 seconds per shopper.

The [podium](online/Podium.png) includes every finisher in ranks 1–3, with equal heights for ties. **Rematch** votes to race again with the same room, shoppers and duration. Use **Cancel vote** to withdraw. Once all online players agree (at least two), the next countdown starts immediately. Only connected shoppers carry over. **Leave room** exits. Finished rooms expire after 90 seconds of inactivity. Naka Lite parties return to the platform for their next session.

### Naka Lite

Deploy the same build with HTTPS and WebSocket upgrades for `/ws` on one game server process. Point the Naka game address at the root URL and configure 2–6 seats. Set `PLATFORM=naka`, `NAKA_API_URL` and `NAKA_SERVER_KEY` on the server. Use a persistent writable `DATA_DIR` for queued results (default `/data`). Set `NAKA_GAME_SLUG` if the registered slug differs from `market-dash`. Set `PUBLIC_URL` to the game origin if a reverse proxy changes the Host header.

For a gateway that strips a prefix, use a game address ending with a slash, such as `https://host.example/games/market-dash/`. The browser resolves the socket relative to that directory. `NAKA_PENDING_FILE` overrides the default queue location. Point it at persistent storage. The server writes each update to a temporary file and renames it on the same filesystem. A malformed queue is preserved for recovery. The party lobby shows HTTPS profile photos if provided by the platform. Missing photos leave the player name and shopper visible.

The iframe reads `?session=…#token=…`, clears the fragment and sends the launch token to the game server. The server verifies the session and roster through the platform API. Only this party can enter. The join window is 30 seconds. Once everyone connects, players get up to 25 seconds to pick a shopper and [vote for a market](../../README.md#multiplayer-market-vote). The game fills missing selections, then starts a four-minute round if at least two players remain. Results include the selected map ID (`applebell` or `moonberry`), the full roster, tied ranks, scores and connected play time. Only UI events (ready, ended, leave) go to the parent. Private rooms and Solo never submit platform results.

#### Local integration check

Run `npm run build` followed by `npm run preview:naka -- 2` from the game directory. Choose 2–6 seats. Open the printed localhost links in separate tabs within 30 seconds, pick different shoppers, vote for a market, reload one game iframe, score at PAY, and finish the four-minute round. The preview runs the actual game server on port 5899 and a local stand-in for the platform on 5900 with temporary identities and storage. Each parent page shows the UI events it received. On the podium press **Back to party** to send **leave**. The fixture deliberately answers the first result request with HTTP 503, checks that the retry is identical, and prints the received ranks, scores and playtimes. Restart the fixture for another session. No coins are granted.

#### Live verification

For a live release, check a real party launch, one refresh during the match, all six score rows, returning to the party and receipt of the result in Naka Lite. A local mock cannot verify production rewards.

### Simulation and assets

The [server](../../server/applebell.ts) owns movement, collisions, pickup priority, power-ups and checkout. [Input replay](online/simulation.js) uses two 60 Hz physics steps per server frame. The [display clock](online/motion.js) interpolates remote carts with a 50 ms buffer on stable links. The remote buffer can grow to 167 ms during bursts, then shrinks gradually. Local steering uses its own clock. Your cart previews steering and braking against the static floor for at most five physics ticks. Only confirmed steps trigger interactions and points.

[Protocol v2](online/wire.js) sends 5-byte inputs on changes, with a refresh every 180 ms while moving. Releasing the controls sends a stop. Idle carts send no movement packets. A 30 Hz server frame starts with a 2-byte tick and a 1-byte mask, followed by optional dash and forfeit masks and two axis bytes per changed cart. Once per second a 4-byte check lets a client detect drift. A full state and the input baseline travel on start, resume and repair. The server sends the final state to everyone. Earlier clients still receive full inputs and two-second checkpoints.

Run `npm run bench:applebell` to compare per-player application bytes over 60 seconds for keyboard turns and continuous analog steering. The benchmark includes the final checkpoint and excludes initial room setup, WebSocket headers and transport overhead.

### Phase 6.3 performance checks

Run `npm run bench:jitter` for a repeatable six-seat constant-speed simulation at 30, 60 and 120 Hz. The benchmark delays inbound frames while preserving WebSocket order. It measures a remote cart over 15 seconds after one second of warmup. At 60 Hz the measured results compared with commit `6fc1853` were

| Simulated inbound delays | Stationary frames before → after | Mean position delay before → after |
| --- | ---: | ---: |
| 3–6 ms | 0 → 0 | 54 → 53 ms |
| 22–112 ms | 57 → 0 | 103 → 142 ms |
| 50–178 ms | 92 → 1 | 124 → 196 ms |

A gap over 550 ms in compact race updates triggers a checkpoint request on delivery. The client ignores stale frames until the snapshot arrives. A visible page without race updates for over 5.5 seconds tries to reconnect using its seat token. Tiny changes in touch direction are coalesced for up to 100 ms. Stops and dash edges bypass this filter.

[Render scaling](online/performance.js) caps the WebGL buffer at 2.1 million pixels on desktop and 1.05 million for coarse pointers. Touch devices start at up to 1.4× CSS resolution and drop two steps when sustained FPS falls below 27. Sustained frame rates below 46 FPS reduce resolution in steps. Six consecutive 1.5-second windows above 55 FPS restore one step. HTML controls stay at native resolution. [Build-time simplification](optimize.mjs) keeps morph targets and painted boundaries intact. The eight targeted meshes dropped from 367,184 to 175,686 triangles. The Blender and source GLB files are unchanged.

Chromium checks on one computer included six game tabs, a mid-round refresh, and a touch-enabled 844 × 390 viewport at DPR 3 with five WebSocket drivers. Suppressing 25 inbound frames triggered one repair. A sustained interruption triggered one resume. These checks do not measure mobile GPU performance or real cellular links. For device validation, run a four-minute race on six physical devices, switch networks mid-turn, trigger power-ups near checkout and confirm that all six clients show the same final standings.

The build uses the committed files under `baked/`. After exporting a new Blender hall, run `node design/applebell/build.mjs --bake` to refresh them and check the stand and till coordinates. Run `npm test` to verify frame timing, deterministic replay, checkout, roster handling and reconnect state.

## Solo

![หน้าก่อนเริ่มแข่ง](Race.png)

เลือก Mochi, Pip, Boba, Miso, Taro หรือ Sunny ด้วยปุ่ม 1–6 หรือแตะรูป เลือก 1 นาทีสำหรับรอบสั้น หรือ 4 นาทีตามกติกาเดิม กด **เริ่มแข่ง** แล้วรอนับ 3–2–1 เครื่องหมาย YOU และวงสีเหลืองอยู่ที่ผู้เล่นตลอดรอบ อีกสามตัวแข่งด้วยบอตในเครื่อง

| การควบคุม | วิธีเล่น |
| --- | --- |
| เข็นรถ | ใช้ WASD ลูกศร หรือลากบนลาน ปล่อยเพื่อเบรก |
| พุ่ง | กด Space หรือปุ่ม Dash พุ่งตามทิศที่หัน 0.3 วินาที พัก 5 วินาที |
| เก็บของ | ขับแตะของตามรูปมุมซ้ายบน วงสีเหลืองใต้สินค้าบอกจุดที่ยังต้องเก็บ ✓ หมายถึงอยู่ในรถ ★ หมายถึงส่งแล้ว |
| ส่งของ | จอดนิ่งในช่อง PAY ใดก็ได้ 1 วินาที ส่งทีละส่วนได้ ชิ้นละ 10 คะแนน โบนัสครบใบ 20 คะแนน |
| พัก | กด P, Esc หรือปุ่มพักมุมขวา สลับแท็บแล้วเกมพักอัตโนมัติ |
| เล่นซ้ำ | ดูอันดับ จำนวนใบที่ครบ และจำนวนชิ้นที่ส่ง กดเล่นอีกครั้งหรือกลับไปเลือกตัวละคร |

ใบแรกให้ลองพุ่งเฉียงซ้ายขึ้นไปเก็บขนมปัง เก็บแอปเปิลด้านบน ข้ามหลังตาชั่งไปเก็บนม แล้วลงมาจอดที่ช่อง 3 จะได้ 50 คะแนน ถ้าบอตตัดหน้า ของจะเติมใน 3 วินาที รายการถัดไปมี 4 ชิ้นและมีของซ้ำ 1 คู่

ชนปกติจะเด้งออก พุ่งชนทำให้ของฝ่ายตรงข้ามตกได้ครั้งละชิ้น เจ้าของมีสิทธิ์เก็บคืนก่อน 0.8 วินาทีหลังของถึงพื้น ของหายใน 10 วินาที วงสีฟ้าคุ้มกันการเสียของซ้ำ 2 วินาที ในเขต PAY รถผ่านกันได้และพุ่งไม่ได้ ของที่ค้างในรถตอนหมดเวลาไม่นับคะแนน ถ้าได้คะแนนเท่ากันให้ครองอันดับร่วม

[ระบบการแข่งขัน](race.js) จำลองที่ 60 ครั้งต่อวินาที ใช้ตำแหน่งสินค้า 12 จุดและช่องส่ง 3 ช่องจากฉาก Blender บอตเลือกเป้าหมายตามของที่ยังขาด ระยะอ้อมตาชั่ง เวลาของเติม และคู่แข่งใกล้จุดหมาย ทั้งสี่ใช้กติกาชน เก็บ และส่งของชุดเดียวกัน โหมด Solo ทำงานในเครื่อง ส่วนการเล่นกับเพื่อนใช้เซิร์ฟเวอร์ใน Phase 6

## Phase 3.2 · ใบสั่งซื้อ คะแนน และเวลา

[ดูคลิปแข่งพร้อมเสียง 36 วินาที](hud/Applebell-HUD.mp4) · [ลองเล่นกับบอต 3 ตัว](../../output/applebell/Applebell.html)

![Mochi รับโบนัสและขึ้นนำร่วมกับ Pip](hud/Bonus.jpg)

- **ใบสั่งซื้อ** อยู่มุมซ้ายบน เก็บสินค้าแล้วรูปจะลอยเข้าช่องที่ตรงกัน แม้จะสั่งของชนิดเดียวกันสองชิ้น ช่องสีเขียวมีเครื่องหมาย ✓ คือของในรถ ช่องดาวคือของที่ส่งแล้ว ถ้าทำของหล่น ช่องนั้นจะส่ายและกลับมารอของ
- **ส่งของ** จอดที่ PAY แล้วดูแถบความคืบหน้ามุมซ้ายล่าง คะแนนเด้งขึ้นทีละชิ้น ชิ้นละ 10 คะแนน ส่งครบใบได้โบนัส 20 คะแนนแล้วใบใหม่จะเลื่อนลงมา บอตแสดงยอดรวมที่ส่งครั้งนั้น
- **อันดับ** รูปตัวละครเลื่อนสลับตำแหน่งและเด้งเมื่ออันดับเปลี่ยน หลังเริ่มมีคะแนน ผู้ที่นำอยู่จะมีมงกุฎทุกคน แม้คะแนนเสมอกัน
- **พลัง** ดูวงเวลาที่ลดลงรอบไอคอนมุมซ้ายล่าง วงเปลี่ยนสีเตือนในวินาทีสุดท้าย เมื่อเหลือเวลาแข่ง 10 วินาที แถบใต้นาฬิกาเปลี่ยนเป็น 10 ขีด ตัวเลขเด้งและกระดิ่งส่ายตามจังหวะนับถอยหลัง
- กด **Esc** พักเกมและหยุดแอนิเมชันของ HUD เลือก **กล้องนิ่ง** เพื่อแสดงสถานะและคะแนนโดยลดการเคลื่อนไหว

[ข้อมูลที่ใช้แสดงผล](hud/state.js) อ้างอิงคะแนน อันดับ และเวลาจากการแข่งขัน [แอนิเมชัน](hud/view.js) ใช้ Web Animations API กับ [สไตล์ HUD](hud/style.css) ที่รวมไว้ในเดโม HTML

## Phase 3.1 · เพลง เอฟเฟกต์ และเสียงตัวละคร

[ดูตัวอย่างพร้อมเสียง 47 วินาที](sound/Market-Sound.mp4) · [เล่นใน Applebell Market](../../output/applebell/Applebell.html)

แตะปุ่ม **เสียง** มุมซ้ายบนของหน้าแรก เลือกอารมณ์แล้วแตะรูป Mochi, Pip, Boba หรือ Miso เพื่อฟังเสียงทักทาย ดีใจ ตกใจ เสียใจ หรือหนีไก่ เสียงทั้งหมดเป็นเสียงร้องสั้น ๆ แบบการ์ตูน ไม่มีบทพูด เสียงของ Mochi ใช้ส่วนหนึ่งจากชุดเสียงของเพื่อนที่ตัดและปรับความเร็วให้ทุ้มลง

- เบราว์เซอร์จะเริ่มเล่นเสียงหลังแตะหน้าจอหรือกดปุ่มครั้งแรก กด **M** เพื่อปิดหรือเปิดเสียงทั้งหมดได้ทุกเวลา
- ตั้งระดับเพลง เอฟเฟกต์ และเสียงตัวละครแยกกันได้ที่หน้าแรกหรือกด **Esc → ปรับเสียง** ระหว่างพักเกม เมื่อเบราว์เซอร์อนุญาต เกมจะจำค่าไว้ในเครื่อง
- กด **V** ที่หน้าแรกเพื่อฟังเสียงพลังพร้อมภาพ กด **G** เพื่อเทียบตอนมีโล่ ระหว่างแข่งเสียงล้อจะเร็วขึ้นตามรถ เสียงบอตที่อยู่ไกลจะเบาลง และเสียงฝีเท้าไก่จะเร่งเมื่อใกล้ชน
- เพลงหลักวนทุก 40 วินาที เกมเปลี่ยนเพลงเมื่อเหลือ 10 วินาที หยุดเสียงเมื่อพักเกมหรือซ่อนแท็บ และลดระดับเพลงชั่วคราวเมื่อมีเสียงร้อง

[ระบบเลือกเสียงตามเหตุการณ์](sound/director.js) แยกจากกติกาการแข่ง [ระบบมิกซ์](sound/mixer.js) ใช้ Web Audio เล่นไฟล์เสียงจาก Sound ที่ฝังใน HTML ภายในไฟล์เดียว [สคริปต์สร้างเดโม](build.mjs) ใช้ MP3 ทั้งสามไฟล์กับตาราง [cues.json](sound/cues.json) ได้เลยโดยไม่ต้องสร้างเสียงใหม่

หากต้องการปรับจุดตัดจาก WAV ต้นฉบับในเครื่อง ให้รัน `python3 design/applebell/sound/pack.py` จากโฟลเดอร์เกมด้วย Python 3 และ ffmpeg แล้วรัน `node design/applebell/build.mjs` อีกครั้ง ไฟล์ต้นฉบับใน `output/applebell-sound-sources/` เก็บแยกจาก Git และไม่รวมในเดโม

## Phase 3 · ทดลองพลังและโล่หัวใจ

[ดูคลิปทดลองพลังและแข่งกับบอต](impact/Power-Show.mp4) · [เล่น Applebell Market](../../output/applebell/Applebell.html) · [เปิดชุดเอฟเฟกต์ใน Blender](impact/Impact.blend)

![ชุดเอฟเฟกต์จาก Blender](impact/Impact.png)

เลือกตัวละครที่หน้าแรกแล้วกด **V** หรือ **ทดลองพลัง** กด **1** น้ำแข็ง **2** ฟ้าผ่า **3** ไก่ชน **4** ระเบิด กด **G** สลับโล่ของฝ่ายรับ กด **Space** เล่นท่าเดิมซ้ำ หรือแตะปุ่มฝ่ายรับและฝ่ายใช้เพื่อสลับบทบาท กด **Esc** เพื่อเปลี่ยนตัวละคร กด **เริ่มแข่ง** เพื่อเข้ารอบใหม่กับบอตทั้งสาม

| พลัง | เมื่อโดนเต็ม ๆ | เมื่อมีโล่ |
| --- | --- | --- |
| ผลึกน้ำแข็ง | หยุด 1.6 วินาที ตัวสั่น มีไอเย็น รอยร้าวลาม 3 ช่วง แล้วน้ำแข็งกระจาย | เกล็ดน้ำแข็งเกาะรอบโล่แล้วหลุดออก ยังเข็นได้ช้าลง 1.6 วินาที |
| เมฆสายฟ้า | เมฆแยกไปหาคู่แข่งทั้งสาม มึน 2 วินาที ของที่ยังไม่ได้ส่งกระเด็นแล้วหาย คะแนนเดิมยังอยู่ | สายฟ้าแลบรอบโล่ เก็บของในรถไว้ได้ |
| ไก่ชน | ไก่ไล่คนที่ใกล้ผู้ใช้ที่สุดนานสุด 7 วินาที พุ่งชนจนรถยกล้อ | ไก่เด้งกลับ ตีลังกาแล้วมึน |
| ระเบิดดาว | ของตกเป็นวง เก็บคืนได้ | โล่ยุบแล้วเด้งคืน ของยังอยู่ครบ |

โล่หัวใจอยู่ได้ 9 วินาทีหรือจนกันได้หนึ่งครั้ง ลองดูตอนป้องกันสำเร็จ ตัวละครจะขยิบตาและมีหัวใจลอยขึ้น ลองสลับตัวโดนฟ้าผ่าเพื่อดูหมวก Mochi เด้ง หาง Pip พอง แว่น Boba เอียง และหู Miso ดีดขึ้น โหมดกล้องนิ่งปิดแสงวาบ กล้องสั่น และการหยุดภาพตอนกระแทก

[หน้าทดลอง](impact/lab.js) จัดตำแหน่งทั้งสี่คนให้อยู่กับที่ เติมของในรถ และใช้กติกาเดียวกับสนามจริง ย่นฟิวส์ระเบิดเหลือ 1 วินาที และย่นเวลาไล่เมื่อเลือก **ดูไก่หมดแรง** เท่านั้น [เอฟเฟกต์ในสนาม](impact/stage.js) เล่นโมเดลจาก [Impact.glb](impact/Impact.glb) และซ้อนท่าบนริกตัวละครด้วย [Three.js](reactions/acting.js) ไฟล์ Blender ของเอฟเฟกต์แยกจากฉากหลัก

สร้างชุดเอฟเฟกต์ใหม่จากโฟลเดอร์เกมด้วยคำสั่งด้านล่าง คำสั่งแรกเขียนทับ Impact.blend, Impact.glb และ Impact.png คำสั่งที่สองใช้ Market.glb และ Hall.png ที่สร้างไว้ตามขั้นตอนท้ายเอกสาร

```sh
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P design/applebell/impact/build.py
node design/applebell/build.mjs
```

## Phase 3 · การเข็นรถและมุมกล้อง

[ดูคลิปออกตัว เข้าโค้ง พุ่งชน และช่วงท้ายรอบ](feel/Cart-Camera.mp4) · [เล่นกับบอต 3 ตัว](../../output/applebell/Applebell.html)

ลองเข็นเฉียงซ้ายไปทางร้านขนมปัง หักเลี้ยวแล้วปล่อยปุ่มทันที สังเกตว่าตะกร้าโยกกลับและของเด้งเมื่อรถหยุด ยิ่งเก็บของเยอะ รถยิ่งใช้ระยะออกตัวและเบรกมากขึ้นเล็กน้อย ความเร็วสูงสุดเท่าเดิม ก่อนถึง PAY ให้เผื่อระยะหยุดนิดหนึ่ง

- [ฟิสิกส์รถ](race.js) ใช้กฎเดียวกันทั้งผู้เล่นและบอต การพุ่งชนรถหรือขอบสนามทำให้รถสะบัดกลับตามแนวกระแทก ถ้าเฉี่ยวด้านข้างจะยังไถลต่อได้ พุ่งชนสิ่งกีดขวางเองจะไม่ทำของหล่น
- [ริกรถ](feel/cart.js) ใช้ระยะที่ล้อแต่ละล้อเคลื่อนจริงคำนวณการหมุนและหักเลี้ยว ล้อวงนอกวิ่งไกลกว่าวงใน ตะกร้าเอียงตามความเร่งโดยให้ล้อสัมผัสพื้น มือขยับตามด้าม ของแต่ละชนิดมีน้ำหนักและแรงเด้งต่างกัน
- [กล้อง](feel/camera.js) ซูมเข้าหาแถวรถตอนนับถอยหลัง แล้วกลับสู่มุมเต็มสนาม เมื่อรถของเราโดนกระแทกหนัก ภาพสั่นสั้น ๆ และเกมชะงัก 0.05 วินาที แถบคะแนนกับปุ่มควบคุมอยู่กับที่ พื้นที่เรนเดอร์ไว้ โมเดล 3D และป้ายเหนือรถขยับด้วยกัน
- **10 วินาทีสุดท้าย** นาฬิกาและขอบจอเต้นตามเวลา จังหวะถี่ขึ้นใน 3 วินาทีสุดท้าย เมื่อหมดเวลาคะแนนจะหยุดทันที รถไหลต่อในภาพช้าก่อนหันมาฉลองหรือแสดงความเสียดาย กด Enter เพื่อข้ามไปตารางคะแนน
- กด **Esc** หรือ **P** แล้วแตะ **กล้องเคลื่อนไหว** เพื่อสลับเป็น **กล้องนิ่ง** ระหว่างเล่นได้ โหมดนี้ปิดซูม การสั่น การชะงัก ภาพช้าและจังหวะเต้นของนาฬิกา เปิดเป็นค่าเริ่มต้นเมื่อระบบตั้งค่าให้ลดการเคลื่อนไหว

## Phase 3 · สีหน้า ท่าทาง และเอฟเฟกต์

[ดูคลิปทั้ง 10 ท่ากับช่วงแข่งในสนาม](reactions/Reactions.mp4) · [เปิดเกม](../../output/applebell/Applebell.html)

![ทั้งหกตัวในหน้าท่าทาง](reactions/Six.png)

ที่หน้าเลือกตัวละคร กด **ท่าทาง** หรือ **R** เพื่อดูทั้งหกตัวใกล้ ๆ เลือกท่าที่อยากดูด้วยปุ่มด้านล่างหรือลูกศรซ้ายขวา กด **ดูทุกท่า** เพื่อวนอัตโนมัติ กด **Esc** หรือ **R** เพื่อกลับแล้วเริ่มแข่ง

| จังหวะในเกม | การตอบสนอง |
| --- | --- |
| เก็บสินค้าและไอเทม | ดาวในตา ตามด้วยรอยยิ้มและประกายรอบรถ |
| เก็บครบใบและส่งครบที่ PAY | เด้งตัวดีใจ เมื่อส่งสำเร็จมีดาวกับกระดาษสีโปรย |
| พุ่งและโดนชน | หรี่ตาตั้งใจ ฝุ่นและเส้นสีประจำรถ เมื่อโดนพุ่งชนจะผงะ ตาโต มีดาวกระจาย |
| ของหล่น | ของตีลังกาก่อนถึงพื้น ตัวละครก้มหน้าสะอื้น มีน้ำตากลิ้งลงแก้ม |
| หนีไก่ | เหลียวมองซ้ายขวา วิ่งขาสับ เหงื่อกระเด็น |
| มึนและแช่แข็ง | แสงฟ้าผ่ากับดาวหมุนรอบหัว หรือตัวสั่นพ่นไอเย็นในก้อนน้ำแข็งที่แตกออกเมื่อหายหนาว |
| แพ้และชนะ | เมื่อหมดเวลา รถหันเข้าหากล้อง ผู้ชนะกระโดดฉลอง คนอื่นก้มซบรถ กด Enter เพื่อข้ามไปดูคะแนน |

ทุกคนใช้กติกาเดิม รูปบนแถบคะแนนเปลี่ยนตามสีหน้าแม้รถหันหลังให้กล้อง เมื่อจบเกมจะหยุดคิดคะแนนก่อนเล่นท่าสุดท้ายประมาณ 2.2 วินาที หรือ 1.85 วินาทีในโหมดกล้องนิ่ง ผู้ที่ได้คะแนนสูงสุดเท่ากันจะฉลองร่วมกัน

[การแสดงของตัวละคร](reactions/acting.js) ใช้คลิปและ Shape Keys ของริก Blender เดิม เพิ่มการขยับกระดูกใน Three.js ตามสถานะจริง และคำนวณระยะยืดแขนขาเมื่อย่อตัว [เอฟเฟกต์](reactions/effects.js) วาดเป็นกลุ่มด้วย InstancedMesh และแยกการสุ่มออกจากกติกาการแข่งขัน [หน้าท่าทาง](reactions/show.js) ใช้โมเดลชุดเดียวกับในสนาม ท่าที่ผสมตอนเล่นและเอฟเฟกต์ใหม่ดูได้ในเดโม HTML และคลิป ไม่ได้บันทึกเป็นคีย์เฟรมใหม่ในไฟล์ Blender

## Phase 2 · ไอเทมพิเศษ

[ดูแอนิเมชันและรอบทดลอง](powers/Powers.mp4) · [เปิดโมเดลใน Blender](powers/Powers.blend) · [โมเดลเกม](powers/Powers.glb) · [ภาพในสนาม](powers/InMarket.png)

![ไอเทมทั้งหกบนฐานมาการอง](powers/Powers.png)

กด **ไอเทม** ที่หน้าเลือกตัวละครหรือหน้าพักเพื่อดูโมเดลเคลื่อนไหวและวิธีใช้ กด **I** ระหว่างแข่งเพื่อพักและเปิดคู่มือ ปิดคู่มือแล้วกดเล่นต่อ เข็นรถผ่านไอเทมเพื่อใช้ทันที ลองกด **W+A** หลังสัญญาณ GO เพื่อเก็บรองเท้าทางซ้ายก่อนถึงร้านขนมปัง ดูเวลาที่เหลือของแต่ละสถานะได้ที่มุมล่างซ้าย

| ไอเทม | ผลในสนาม |
| --- | --- |
| รองเท้าติดปีก | เพิ่มความเร็วเข็นรถ 50% นาน 4 วินาที |
| โล่หัวใจ | ฟองใสคุ้มกัน 9 วินาที ป้องกันการเสียของจากการพุ่งชน ระเบิด หรือสายฟ้า หรือกันไก่ชนได้ 1 ครั้ง เจอน้ำแข็งจะช้าลงครึ่งหนึ่งแทนการแช่แข็ง |
| ระเบิดดาว | เก็บไม่ได้ ระเบิดเมื่อครบ 7 วินาที ออกจากวงแดงก่อนเลขถึงศูนย์ ของที่ยังไม่จ่ายตกทั้งหมด เก็บคืนได้ภายใน 15 วินาที |
| เมฆสายฟ้า | คู่แข่งมึน 2 วินาทีและเสียของที่ยังไม่จ่ายทั้งหมด แม้อยู่ในช่อง PAY คะแนนที่ได้แล้วคงเดิม |
| ไก่จอมไล่ | วิ่งอ้อมตาชั่งไล่ชนคู่แข่งที่อยู่ใกล้ที่สุดตอนปล่อย สูงสุด 7 วินาที รถกระเด็นแต่ของไม่ตก |
| ผลึกน้ำแข็ง | หยุดคู่แข่งและพักการส่งของ 1.6 วินาที ระหว่างที่ช้าลงหรือถูกแช่แข็งจะพุ่งไม่ได้ |

[กติกาไอเทม](powers/rules.js) ใช้เวลาเดียวกับการจำลองรถ เริ่มด้วยรองเท้าและโล่ เว้นช่วงการเกิดเมฆสายฟ้าอย่างน้อย 55 วินาทีเพื่อให้มีเวลาส่งของ สนามมีไอเทมพร้อมกันได้สูงสุด 5 ชิ้น บอตคำนวณระยะอ้อมก่อนตัดสินใจเก็บและหลบวงระเบิดในช่วง 2 วินาทีสุดท้าย

โมเดลมีคีย์เฟรมที่ 30 เฟรมต่อวินาที วนเฟรม 1–72 ใน Powers.blend และมีเฟรม 73 ซ้ำเฟรมแรกสำหรับส่งออก ใน Applebell.blend เปิดคอลเลกชัน 13 • Power-ups เพื่อดูทั้งหกชิ้น [โค้ดแสดงผล](powers/view.js) ใช้โมเดลชุดเดียวกันทำรูปสถานะ คู่มือ และไอเทมในสนาม

## ตัวละคร

[ดูทั้งสี่ตัวในเดโมก่อนเพิ่มระบบแข่งขัน](Cast.mp4) · [ดู 12 ท่าแบบใกล้ ๆ](../friends/Friends-Motion.mp4) · [ไฟล์ Blender และ GLB รายตัว](../friends/README.md)

## แอนิเมชัน

[ดูวัตถุขยับครบหนึ่งรอบ 8 วินาที](Objects-Motion.mp4) · [ดู Mochi เก็บของและจ่ายเงิน 17.4 วินาที](Shopping.mp4)

เปิดฉากใน Blender กด Space เพื่อดูแอนิเมชันของร้าน ช่วงพรีวิวคือเฟรม 1–240 ที่ 30 fps เฟรม 241 ซ้ำท่าแรกเพื่อเชื่อมลูปตอนส่งออก กด Alt+P ใน Timeline เพื่อล้างช่วงพรีวิวและดูชุดท่าของทั้งสี่ตัวได้ครบ แอนิเมชันของร้านจะวนต่อด้วย Cycles modifier

คอลเลกชัน **08 • Market motion** มีชิ้นส่วนและจุดหมุนสำหรับปรับคีย์เฟรม

| ส่วน | สิ่งที่ขยับ |
| --- | --- |
| Pip, WeighingPan, Needle | แอปเปิลกะพริบตา ย่อแล้วเด้งขึ้น ใบไม้สะบัด จานยุบและเข็มดีดตาม |
| Bunny1–3 | กระต่ายผลัดกันโบกมือ เอียงหัวและกระดิกหู |
| Treat00–11, Glint00–11 | ของลอยและเอียงเบา ๆ เหนือฐาน ประกายสลับจังหวะ |
| Ducky, DuckHead, Bubble0–5 | เป็ดลอย พยักหน้า ฟองสบู่ผุดขึ้นแล้วหายไป |
| OrchardSign, MilkMoo, Toast, SprinklesL/R, Balloon0–3 | ป้ายแอปเปิลโยก วัวกะพริบตา ขนมปังและโดนัทเด้งตามกัน ลูกโป่งไกว |

เดโมใช้คีย์เฟรมจาก Blender ร่วมกับการตอบสนองระหว่างเล่นใน [motion.js](motion.js) ของที่เก็บจะลอยโค้งเข้าตะกร้าที่กำลังเคลื่อนที่ แล้วเด้งกลับมาที่ฐานเมื่อใกล้ครบเวลาเกิดใหม่ เมื่อจ่ายเงิน กระต่ายช่องที่ใช้จะเด้งพร้อมดาว กระดิ่งและใบเสร็จขยับตาม วิดีโอไม่มีเสียง

## ลานของร้าน

แนวคิดจากสนามจัตุรัสของ Paint Parade คือเปิดพื้นที่กลางให้เห็นรถทุกคัน ใช้ฉากขอบสนามเล่าเรื่อง และวางจุดจำเพียงชิ้นเดียวกลางลาน Applebell ใช้โถงกระจกของซูเปอร์มาร์เก็ต มีเสาโคมไฟ ธงราว กระบะดอกไม้ และป้ายร้านอยู่รอบขอบกระเบื้องครีม กล้อง Perspective ล็อกทิศ ก้ม 38.1° เลนส์ 56.7 มม. ที่เซนเซอร์กว้าง 36 มม. ภาพ 16:9

- **กลางลาน** ตาชั่งแอปเปิลบนฐานดอกไม้แบ่งทางวิ่งเป็นสองฝั่ง รถทางซ้ายและขวาจะเห็นกันก่อนเลี้ยวลงแคชเชียร์ ในเดโมตาชั่งจะจางเมื่อผู้เล่นอยู่ด้านหลัง
- **ริมด้านบน** ลังไม้และแอปเปิลบนหลังคาแดงบอกตำแหน่งผักผลไม้ ฝั่งน้ำเงินใช้ขวดนมและหน้าวัว
- **ด้านข้าง** รถเบเกอรี่มีโดนัทกับขนมปังบนหลังคา อีกฝั่งเป็นรถอ่างฟองสบู่กับเป็ดเหลือง รถทั้งสองหันเฉียงเข้ากลางสนาม
- **ด้านล่าง** แคชเชียร์กระต่ายสามช่อง ใช้ป้าย PAY แป้นสีเขียว และเลขที่ฝั่งซ้ายของแป้นให้เห็นชัดเหนือเคาน์เตอร์

## ไฟล์

เปิด Applebell.blend ใน Blender 5.3 กล้อง 01 ใช้ดูทั้งลาน กล้อง 02 ใช้ดูตาชั่งกับ Mochi ซ่อนคอลเลกชัน 11 และ 12 เพื่อดูเฉพาะผู้เล่นหลักโดยไม่มีป้าย คอลเลกชัน 09 มี Mochi กับรถมิ้นต์ คอลเลกชัน 11 มี Pip, Boba และ Miso พร้อมรถและริกของตัวเอง

เดโมใช้ภาพเรนเดอร์โถงจาก Blender ที่กล้องคงที่ ประกอบกับตาชั่ง สินค้า และตัวละคร 3D ที่วาดสดด้วย Three.js ตัวกระต่ายและของตกแต่งที่ขยับได้แยกจากภาพพื้นหลัง ใช้โมเดลเคาน์เตอร์กำหนดการบังกันของวัตถุ ไฟล์ HTML รวมทุกอย่างไว้แล้ว เปิดได้แบบออฟไลน์ด้วยเบราว์เซอร์ที่รองรับ WebGL 2 และ DecompressionStream

หากต้องการสร้างโมเดลใหม่จากสคริปต์ ให้รันสองคำสั่งนี้จากโฟลเดอร์ shopping-cart-chaos คำสั่งที่สองจะแทนที่คอลเลกชัน 13 และบันทึกทับ Applebell.blend ให้สำรองงานที่แก้ด้วยมือไว้ก่อน

```sh
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P design/applebell/powers/build.py
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --disable-autoexec design/applebell/Applebell.blend --python-exit-code 1 -P design/applebell/powers/place.py
```

สร้างเดโมจากไฟล์ที่มีในโฟลเดอร์ shopping-cart-chaos ที่ติดตั้ง dependencies แล้ว

```sh
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --disable-autoexec design/applebell/Applebell.blend --python-exit-code 1 -P design/applebell/bake.py
node design/friends/check.mjs
node design/applebell/check-motion.mjs
node design/applebell/build.mjs --bake
npm test
```

ไฟล์ใน output/applebell สร้างจากต้นฉบับและไม่ได้เก็บใน Git
