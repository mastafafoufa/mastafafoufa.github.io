# Ride engine: how the pieces fit

Ride a bike through a real city in the browser. Static files only (GitHub Pages): plain ES modules, three.js r188 from `vendor/`, no build step, no CDN, no npm.

## Rules for everyone
- **You own only the files named in your task.** Many people work in this folder at the same time. Never edit, format, move or delete another file. If you need a change elsewhere, say so in your final report.
- No git commands that change anything (no add, commit, checkout, stash, reset). No publishing.
- No real brands, logos or shop names on anything (invent them, in French and Arabic, correct spelling, right-to-left handled by canvas). No real people. Treat the mosque and everyone in the street with respect.
- Shipped files must be your own work (procedural geometry, canvas textures, synthesised sound) or CC0 (ambientCG `https://ambientcg.com/get?file=NAME_1K-JPG.zip`, Poly Haven). Downscale to at most 1024 px, save as webp/jpg in `ride/engine/assets/<module>/`, at most ~1.2 MB per module. Record each in `ride/credits/<module>.json`: `[{"title","by","licence","url","use"}]`. Never ship frames from the reference video.
- Code: small, readable, a short comment where the why is not obvious. Expose shared geometry with `geometry.userData.shared = true` so streaming does not dispose it.

## Coordinates
Metres. x = east, z = south, y = up. **Heading h: 0 = south (+z), +pi/2 = east (+x); forward = (sin h, cos h); a model faces +z at rest and gets `rotation.y = h`.** Turning right lowers h. Right of a heading = (-cos h, sin h). Morocco drives on the RIGHT.
Road and tram surface y = 0. Everything else y = 0.13 (kerb). Sea level y = -3.
World is x -2430..1743, z -2079..1681. Sun comes from the south-west: `ctx.sun.dir` points to the sun.

## A module: `ride/engine/modules/<name>.js`
`export async function create(ctx) { ...; return { update(dt) {} } }` (update optional). Errors in one module do not stop others. Wait for nothing slow before returning if you can start with less.
`ctx`: THREE-independent state: `scene camera renderer canvas ui(div over the canvas) events quality{level:'low'|'mid'|'high', reach, shadows} world rider cam input stream solids sun time lang('en'|'fr') mobile playing modules query status base engine`.
`ctx.rider`: x y z h v(m/s) steer(-1..1, right +) lean pitch crank wheel(radians) surface distance effort(0..1) braking bump stuck; `reset(x,z,h)`.
`ctx.events`: on(name, fn) / emit. Core events: progress(0..1) ready play teleport crash{force,x,z} resize done. Others: bell (rider rings), near{landmark} (ui emits when a landmark is first reached), horn{x,z}, tram{x,z,v}. Prefix new ones with your module name.
`ctx.cam`: mode 'chase'|'eyes'; `custom = (camera, dt) => {}` takes the camera over, null gives it back.
`ctx.solids`: `add({x,z,r})` or `add({x,z,w,l,h})` (box, w across, l along the heading h) -> remove(); `addMoving(obj)` reads live x,z,h.

### World (`ctx.world`, see world.js)
`tiles[]` (160 m squares): `{i,j,cx,cz,size,buildings[],trees[],lamps[],spots[],parked[],shops[],signals[],crossings[],edges[](indices)}`.
- building `{i,kind,h,ring:Float32Array[x,z..] counter-clockwise as seen on a map with north up,holes,landmark,cx,cz,r}`, kind: deco modern medina tower villa industrial mosque public kiosk. `landmark` set = do not draw or decorate it, a model stands there.
- trees `[x,z,source]` source 0 mapped 1 row 2 boulevard 3 street 4 park. lamps `[x,z,h facing the road,big]`. spots (free places on the pavement by the kerb for furniture) `[x,z,h facing the road,roadClass]`. parked `[x,z,h]`. shops `[x,z,h facing out of the wall,width,trade index into props.trades,building index]`. signals `[x,z,h of the road,road width,oneway]`. crossings `[x,z,h of the road,road width,road class]` (stripes run along h, laid side by side across it).
- `streets.nodes [x,z,signal]`, `streets.edges [nodeA,nodeB,class,width,oneway,nameIndex,lanes,link,[x,z,...]]`, classes trunk primary secondary tertiary residential living_street service foot = 0..7; `streets.names [fr,ar]`; `streets.tram` / `rail` / `under` (tunnels) polylines `[x,z,...]`; `streets.stops [x,z,name]` tram, `busstops [x,z]`; `props.walls [type,height or 0,[x,z,...]]`; `meta.coast`, `meta.oldTown` polygon, `landmarks {id,x,z,r,en,fr,ar}`.
- `surfaceAt(x,z)` road tram sidewalk path plaza parking water pitch beach dirt green block (= inside a city block) or sea; `heightAt`; `inside(x,z)` building or null; `pushOut(x,z,r)`; `ray(x,z,dx,dz,max)`; `streetName(x,z)`; `groundOf(tile)`.

### Drawing many things cheaply (`lib.js`)
- `scatter(ctx,{...})`: thousands of copies, one draw call per part, with levels of detail. Use it for anything repeated. Call its `update()` in yours.
- `ctx.stream.add({name,radius,build(tile)})`: one merged mesh per tile, built near-first within a few ms per frame. Keep build(tile) under ~4 ms.
- `tint/piece/merge`: coloured primitives merged into one vertex-coloured geometry. `rng(seed)`, `hash(x,z)` for stable randomness, `canvasTexture`, `loadTexture`.

## Budgets (high quality, 1280x720, whole game: 60 fps on a laptop, under ~700 draw calls, under ~2.5 M triangles, under ~8 MB before riding)
Per module unless your task says otherwise: 30 draw calls, 250 k triangles near a busy square, 0.4 ms per update, no garbage every frame. `quality.level==='low'` must be clearly cheaper. Use at most one or two materials; MeshStandardMaterial or cheaper; no transparent overdraw in bulk (use alphaTest). Shadows: only things that matter cast.

## Looking at your work
Local server: `python scripts/ride/serve.py`, then http://localhost:8765/ride/casablanca/ . Python needs playwright, pillow, numpy and shapely.
- `scripts/ride/shot.py OUT [--query "skip=people,traffic"] [--mobile] VIEW...`: pictures. VIEW = a landmark id, `x,z,heading` or `cam:x,y,z,tx,ty,tz` (put `--` before views that start with a minus). Prints draw calls, triangles, load time, errors.
- `scripts/ride/robot.py all`: a robot cyclist looks for places to get stuck, frozen pictures and slow loads.
- `scripts/ride/browser.py`: `with ride("only=...") as g: g.evaluate("...")`, with `window.RIDE` = ctx; `RIDE.manual=true; RIDE.advance(1/60)` steps time by hand.
Address options: `?play=1 ?x= ?z= ?h= ?time=night ?q=low|mid|high ?skip= ?only= ?adapt=1 ?tramseed=N`.

## A new map or a new city
`scripts/ride/cities/<city>.json`, then `fetch_city.py`, `build_world.py` (ends by packing the files the page loads into `ride/<city>/packed/`) and `ui_plan.py`. `ride/<city>/world/` is the same data in open form, offered for download on the credits page (ODbL). By hand for each city: `landmarks/`, `stories.json`, and `PLACES` in `modules/ground.js`.

## Good to know
Draw with `rider.view` (smoothed), not `rider.x/z`. Modules with `export const early = true` start while the city downloads and wait for `ctx.loaded`; `ctx.warm(...meshes)` prepares shaders early; `shaders.js` hides an object until its shaders are ready. `level.js` chooses the quality level and steps down on slow devices.
