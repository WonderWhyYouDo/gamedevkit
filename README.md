# Gamekit

85 free game dev tools that run entirely in your browser. Slice it, light it, tile it, ship it. Nothing uploads, there's no account, and the page makes no requests to any other site: fonts are bundled, and there are no analytics or trackers.

The home page is a gallery: every tool has a picture made from its own output, grouped by category, with search always in the top bar. Pinned tools, recently opened tools and recent files sit above it. The sidebar lists the other tools in the same category, and Back returns to the list you came from. The Settings menu holds the colour theme (light, dark or system), the Simple or Retro style, the default export engine, and a Classic view that puts all the editors on one page. Share a tool directly with a hash link such as `#sprite-sheet-studio`.

Useful everywhere: sprite and map previews zoom with the buttons or Ctrl + scroll and can sit on a checkerboard, dark, grey or light backdrop. Double-click a slider (or press Delete on it) to reset it, and hold Shift with the arrow keys to step a number by 10. The XP, dice, pity, name, jump, easing, shake, dungeon, viewport and deadzone tools remember their settings in this browser until you press Reset.

Open `index.html` in a browser or serve it from any static host. The app, editors and fonts are bundled in the page. Keep `three.min.js` beside it for the model viewers and the `thumbs` folder for the gallery pictures (without it, tools show their icons). When hosted, the service worker caches the app and the pictures on the first visit and the 3D runtime when you first open a model viewer.

## Tools

**Sprites and animation**
- **Sprite sheet studio**: slice a sheet, preview the animation, export frames, a GameMaker strip, a Godot SpriteFrames, a Unity sliced `.meta`, an animated GIF, or files for 13 engines
- **GIF and video to sprite sheet**: split an animated GIF, WebP or video clip into a sheet, with background keying and trimming
- **Sprite stack studio**: rotate MagicaVoxel `.vox` models or horizontal PNG slices, adjust spacing and tilt, and bake 8, 16, or 32 directions. Send the result to the sprite sheet studio or export a Godot or Unity runtime stack. Loaded and rotated sample slices in Godot 4.7.2. Unity import is unverified.
- **Idle and juice animator**: stack breathing, bobs, squash, wobble, sway, hit flash, and dissolve. Bake a GIF or pixel-safe sheet, edit it in the sprite sheet studio, or export Godot and Unity tween scripts.
- **Pixel VFX maker**: bake explosions, hit sparks, smoke, fire, dust, pickups, heals, magic and zaps into pixel-art sprite sheets, as one-shot bursts or seamless loops, with dithered colour ramps and outlines; export a sheet, GIF or frames, or send it to the sprite sheet studio for any engine
- **Hitbox and frame data editor**: draw hurtboxes, hitboxes and pushboxes per frame, see startup, active and recovery frames, export JSON plus a Godot or Unity script
- **Sprite pivot editor**: place a sprite origin and export pixel coordinates, a Unity pivot and a Godot Sprite2D offset as JSON
- **Readability lens**: check a sprite on your own background at game scale, as a silhouette, in values only and with three kinds of colour blindness, with edge-contrast scores, a silhouette match against a second sprite and a report card PNG
- **Sprite packer**: pack many PNGs into one atlas with a JSON map and Godot AtlasTextures
- **Sprite effects**: outlines, drop shadows, hit-flash and silhouette versions
- **Normal map maker**: 2D normal maps with a live lighting preview
- **Collision shapes**: trace a sprite into simplified collision polygons for Godot, Unity, GameMaker, Defold, Phaser, LÖVE and Bevy

**Pixel art**
- **Pixel art fixer**: turn AI-generated or resized "fake" pixel art into true 1× pixel art
- **Pixel art scaler**: nearest neighbour, Scale2x, Scale3x and Scale4x
- **Pixel art rotation**: RotSprite rotation and 4/8/16/32-direction sheets
- **Palette studio**: extract and swap colours, export `.gpl`, `.pal` and `.hex`
- **Palette swap studio**: build colour variants of one sprite (team colours, status effects, damage flash) with hue shifts, tints and ramp lock, and export a palette texture, an index map, a Godot 4 shader and a Unity sprite shader
- **Colour grade LUT maker**: grade a screenshot with presets, exposure, contrast, saturation, temperature, split toning, posterising or a locked palette, preview colour blindness, and export a LUT strip for Unity, Godot or Unreal, or a `.cube` file
- **Colour ramps**: hue-shifted shading ramps
- **Bitmap font maker**: bake a font into an atlas plus BMFont `.fnt` (text and XML)

**Levels and maps**
- **Level painter**: paint or generate caves, islands and platformer layouts with your autotiles, export a Godot scene, a Tiled map or a PNG
- **Dungeon generator**: rooms and corridors, caves or ruins from a seed, with a start, an exit, treasure in dead ends and enemies away from the start, exported for Tiled, as PNG, CSV or JSON, or sent to the level painter
- **Metroidvania gate planner**: map rooms, one-way doors, abilities and spendable keys. Check reachability, softlocks and skipped pickups, then export JSON, Graphviz DOT, Mermaid or an engine loader. Tested pickup tracking and key consumption with the generated loader in Godot 4.7.2. Unity import is unverified.
- **Wave function collapse**: paint an example with built-in or imported tiles, pin specific output cells, and replay contradictions. Edit the result in the level painter or export a Godot scene, Unity Tilemap helper, or Tiled map.
- **Playtest heatmap**: align a position log to a screenshot, filter deaths and other events by player or time, show flow lines, and export hotspot CSV, PNG, and Godot or Unity markers.
- **Autotile builder**: 2×3 RPG Maker A2 autotile to a 47-tile set and a Godot 4 TileSet with terrain bits filled in
- **Tileset ripper**: map screenshot to unique tiles, CSV and Tiled `.tmj`
- **Parallax previewer**: layered scrolling backgrounds, export Godot Parallax2D, Unity, Phaser or LÖVE
- **Pixel viewport planner**: compare integer scaling, letterboxing and cropping for different displays, with JSON plan export
- **Seamless checker**: tile and offset a texture to find seams

**Game design**
- **XP curve designer**: levelling curves with grind time, exported as code in 9 languages
- **Encounter balancer**: compare player builds, test three armour formulas, and generate wave lineups for a threat budget at each level. Exports include CSV, JSON and a Godot or Unity combat helper. Ran the percentage armour and time-to-kill helper in Godot 4.7.2. Unity import is unverified.
- **Economy simulator**: test sources, sinks, conversions, and growing upgrade prices across player profiles. See median wallet and upgrade curves, the first grind wall, and individual runs. Export data or use the Godot and Unity wallet helpers.
- **Bullet pattern designer**: layer emitters into bullet-hell patterns and dodge them yourself. A solver looks for a path a player at your chosen speed can follow without a hit, and shows the tightest moment and how many bullets to pool. Exports JSON with a Godot or Unity emitter.
- **Utility AI lab**: score enemy actions with response curves, see on a map which action wins where, and find actions that never happen or flicker. Exports JSON with a Godot or Unity evaluator.
- **Netcode lag lab**: play a small arena at any ping, jitter and packet loss, and switch prediction, interpolation and lag compensation on and off. Compares their effect in a table and exports snapshot buffer, prediction and rewind helpers for Godot or Unity.
- **Loot table designer**: drop odds, kills to find each item, and a working loot roller in 9 languages
- **Dice odds calculator**: exact outcome counts and success probabilities for matching dice with modifiers, exported as CSV
- **Pity and shuffle-bag tuner**: compare true random, pseudo-random distribution, shuffle bags and pity timers at the same hit rate, see how long dry spells get, roll them yourself, and export the one you pick for Godot, Unity or JavaScript
- **Name generator**: roll names for characters, places, taverns and shops, weapons, spells, monsters, potions, planets and starships in seven sounds (classic fantasy, elven, dwarven, orcish, Norse, sci-fi, cute), keep the ones you like, and export them as text, JSON, CSV, a Godot script or a Unity C# class
- **Jump and movement tuner**: set jump height, time to the top, falling gravity, short hops, run speed, acceleration, air control, coyote time, jump buffering and double jumps, play them on a test course with gaps and ledges, and export a Godot CharacterBody2D script, a Unity C# component or JSON
- **Easing curve lab**: 11 easing families in, out and in-out, or a custom Bézier with draggable handles, previewed on a moving sprite, exported as an ease function in 8 languages plus the matching Godot, DOTween, Phaser and CSS built-ins
- **Screen shake designer**: trauma-based camera shake with smooth noise, 6 presets, a live shaking scene and a timeline, exported as a ready Godot Camera2D script, a Unity camera component, or code for MonoGame, GameMaker, LÖVE, Phaser, pygame, Unreal and Bevy

**UI and audio**
- **Pixel UI kit**: generate matching pixel-art panels, buttons (normal, hover, pressed, disabled, focus), checkboxes, sliders, progress bars and tooltips from five colours, try them on a live menu, and export 9-slice PNGs with a JSON border map or a Godot 4 theme
- **Input prompt maker**: draw matching pixel-art prompts for letters, numbers, arrows, special keys, F-keys, the mouse, Xbox and PlayStation buttons, the D-pad and sticks, with pressed versions, packed into one atlas for Godot (with a script that hands out icons by name), Unity (pre-sliced), JSON or separate PNGs
- **Stick deadzone lab**: test a real controller (Gamepad API) or a virtual stick, measure stick drift and how far the stick reaches in every direction, compare axial, radial, scaled radial and hybrid deadzones with response curves and direction snapping, and export the code for Godot or Unity
- **Haptics designer**: draw low and high rumble plus trigger tracks or derive them from audio. Preview on a controller and export for Godot, Unity Input System, SDL3 or JSON. Ran playback and stop in Godot 4.7.2. Physical rumble, Unity and SDL3 are unverified.
- **Subtitle and caption lab**: style dialogue over a screenshot, compare viewing distances and colour vision, and export SRT, WebVTT, style JSON, a Godot theme or a Unity UGUI component. Applied the exported theme to a Label in Godot 4.7.2. Unity import is unverified.
- **9-slice UI panels**: Godot, Unity, GameMaker, Defold, Phaser, LÖVE, Unreal, Construct 3, GDevelop and CSS
- **Retro SFX**: 8-bit sound effects as WAV
- **Music loop maker**: chiptune step sequencer with seamless WAV loops
- **Adaptive music mixer**: layer loops on gain curves, snap intensity changes to a beat or bar, and cue stingers. Export aligned WAV files and a mixer for Godot or Unity.
- **Music loop finder**: find where a finished track repeats, line the join up to the sample, and add a crossfade if it needs one. Exports a WAV with loop points, or an intro and loop with players for Godot, Unity and RPG Maker.

**Ship it**
- **Store page art**: Steam capsules, itch.io cover, Google Play feature graphic and icon
- **Game icon maker**: PNGs from 16 to 1024 px, Windows `.ico` and macOS `.icns`
- **Press kit builder**: fill in your game's facts, add a logo, key art and screenshots, preview the page live, and download a ready-to-host press page with an images folder, a zip of all images for journalists and a Markdown fact sheet
- **Achievement designer**: write an achievement list, make pixel icons with locked versions, check the pacing across the game, preview the unlock pop-up, and export icons, CSV and JSON, a Godot autoload and a Unity class
- **Flash safety checker**: scan a gameplay video, or record a running game, for flashing that breaks the photosensitivity limits in WCAG 2.3.1. Shows where and when, how far to tone it down, and saves a report. It is a screening check, not a medical or broadcast certificate.
- **Save migration checker**: compare a save from the old version with one from the new version. Finds renamed, moved, added, removed and retyped fields, and exports upgrade code in GDScript, C# or JavaScript with test files.
- **Build size inspector**: open a build folder or zip to see a map of every file, duplicates, uncompressed audio, leftover source and debug files and size budgets, compare two builds, and export a CSV or HTML report
- **Pseudo-localiser**: turn JSON, CSV (including Godot translation files), gettext `.po`, `key = value` or Apple `.strings` files into longer, accented test text with placeholders kept intact, and check every string against a box width in a chosen font

**3D**

- **Voxel modeller** builds and paints block models with mirroring, fill and undo. Export MagicaVoxel, GLB, OBJ with materials or horizontal PNG slices, or send the model directly to the sprite stack studio.
- **PBR material maker** derives normal, height, roughness and occlusion maps from a texture. It previews a sphere, cube or plane and exports Godot and Unreal ORM, Unity masks, or separate PNGs. Open its source texture in the seamless tile checker for an edge check.
- **Skybox converter** converts panoramas, six named faces and both cross layouts. Paint a new sky with a sun and stars, look around inside it and export Unity face textures or a Godot Sky resource.
- **Trim sheet designer** lays out power-of-two texture strips at a chosen texel density and previews their tiling on a wall. Export a texture template, UV guide, JSON and a textured OBJ.
- **Heightmap terrain forge** generates four types of landscapes, runs hydraulic or thermal erosion in a worker, and paints elevation or splat maps. Export a 16-bit heightmap, RGBA splat map, Godot mesh and collision scene, or Unity RAW with a C# terrain helper.
- **Model to sprite baker** renders GLB, glTF and OBJ to orthographic direction sheets with flat or toon colours, optional palette lock, a one-pixel outline and glTF animation frames. Download a PNG with frame metadata, a GIF or send it to the sprite sheet studio.
- **Model inspector** checks imported meshes against mobile, handheld and desktop budgets. It estimates texture memory and draw calls, reports missing UVs and topology issues, and downloads CSV and HTML reports.
- **Toon shader studio** previews discrete light bands, rim and specular effects and outlines under a moving light. Export a ramp and matching shader for Godot 4 or Unity URP.
- **Lighting and fog lab** previews sun, exposure, ambient light and distance fog on the sample ruins or an imported model. Export a Godot Environment and sun scene, a Unity helper or JSON.
- **Third-person camera lab** tunes distance, shoulder offset, damping, camera collision and sprint FOV on a playable course. It can use the jump tuning settings and exports Godot SpringArm3D or Unity camera code.

- **3D model & voxel turntable** orbits local GLB, glTF, OBJ and MagicaVoxel VOX models with wireframe and flat shading. Bake transparent PNG direction sheets or send them to the sprite sheet studio. Gamekit recognizes FBX on drop and directs you to convert it to GLB or OBJ.

- **LOD lab** simplifies a static model with protected seams, compares the original with up to three lower-detail meshes, and tests distance switches. Export a named GLB with Godot and Unity setup notes.
- **Greybox level blocker** snaps boxes, ramps, stairs, cylinders and doorways to a metric grid. Check capsule clearance and jump reach, walk the scene, or send it to the navmesh and reach previewer. Export GLB, OBJ, a Godot scene with collision shapes, and editable JSON.
- **Modular kit checker** compares dimensions, pivots and border vertices for up to 12 pieces. Preview a test room and selected seams, then download millimetre measurements and engine-specific pivot notes.
- **Navmesh and reach previewer** rasterizes a static model or Greybox level into navigation layers. Tune agent clearance, slope and steps, preview jump links and routes, and export a PNG, region JSON, and Godot and Unity settings.
- **Procedural creature walker** tunes two to eight legs and three gaits on uneven terrain. Export matching Godot GDScript and Unity C# two-bone IK controllers.

- **Transform & pivot workbench** converts model units and axes, places a prop’s origin, and exports a GLB with a transform log. glTF and GLB animation, materials and texture data stay in the file. OBJ conversion supports static geometry and base-color textures.
- **3D collision proxy builder** fits and edits compound boxes, capsules and convex hulls against a reference model. Download Godot collision scenes, a Unity runtime component and portable JSON.
- **Mesh repair bench** previews duplicate-face removal, degenerate cleanup, attribute-aware vertex welding and consistent triangle winding. Patch a static GLB while retaining its UV and normal splits, or send it to Transform & Pivot.
- **GLB packaging workbench** resolves local glTF buffers and textures into one GLB while retaining original scene, material and animation data. It reports missing dependencies together.

- **UV & texel density inspector** compares UV sets, flags exact mirrored stacks separately from overlaps, and links chart selections to the model. Export the UV overlay and a per-mesh CSV with density in pixels per metre.
- **Animation clip cutter** trims and names multiple glTF or GLB animations in one export. Preview the selected time span and optionally keep the original clips. Cubic rotation cuts require existing rotation key times.
- **Root motion lab** measures horizontal travel and yaw on a selected node. It exports an in-place GLB and a parent-local motion report, retaining vertical motion and untouched channels. Optional yaw removal supports linear and stepped rotation tracks.
- **Socket & attachment editor** attaches named points to nodes or bones, supports surface picking and an optional local accessory preview, and exports GLB and socket JSON.

Gamekit loads the local Three.js runtime on demand for viewers that need it. To open a model with external dependencies, select its textures, BIN or MTL files together with the model. Use a self-contained, uncompressed GLB when possible. Remote texture URLs and Draco, Meshopt and KTX2 decoders are outside this build.

## Engines

Godot, Unity, GameMaker, Defold, Phaser, LÖVE, Bevy, Unreal, MonoGame, pygame, Construct 3, GDevelop and RPG Maker, plus Tiled. Pick yours on the home screen and every tool defaults to its exports.

## How the exports were tested

- **3D Wave 1**: Godot 4.7.2 imported the voxel GLB, StandardMaterial3D and its texture channels, panorama Sky, trim OBJ and UVs, and the terrain scene. A physics ray matched the exported height field. Unity packages were checked as files, and import into the Unity Editor remains unverified.
- **3D Wave 2**: Chromium rendered the live viewers, opened local GLB, glTF and OBJ files, rejected remote resource URLs and baked transparent animated sprite sheets. Godot 4.7.2 loaded the toon material and outline, loaded the lighting scene and fog settings, and ran the SpringArm3D camera against an obstacle. Unity Editor imports remain unverified.
- **3D Wave 3** ran in Chromium with offline workers and a WebGL fallback. Godot 4.7.2 imported all four named LOD meshes, loaded the Greybox scene and its colliders, accepted the navigation settings, and ran the six-leg walker over the level. Unity Editor validation is pending.
- **3D Asset Workbenches** passed Chromium checks for offline use, model handoffs, and 320 px layouts. Godot 4.7.2 imported the transformed model with its animation, the repaired mesh, and both collider scenes. Physics rays verified that the doorway opening is clear and its posts collide. Unity Editor validation is pending.
- **Wave 4 UV and animation workbenches** passed Chromium checks for offline use, 320 px layouts, mirrored UV stacks, and trimmed linear and cubic channels. Godot 4.7.2 imported the original and trimmed clips and the in-place animation, and verified that the exported socket follows an animated bone.
- **Godot**: every Godot export was imported into Godot 4.5.1. The generated TileSet painted 884 random terrain cells with no wrong tiles, a painted level matched Godot's own terrain painter exactly, and the hitbox script landed a hit with real physics.
- **Generated code**: XP and loot code was compiled or parsed and run in GDScript, C#, JavaScript, Python, C++, Rust and Lua. Every easing curve (32 variants) was compiled and run in JavaScript, Python, C++ and Rust and matched the in-browser curve; its GDScript, C#, GML and Lua output has not been run yet. The screen shake code for JavaScript, Python, C++ and Rust was run against the in-browser simulation for all 6 presets and matched; the Godot, Unity, MonoGame, GameMaker and Lua versions have not been run yet.
- **Bevy**: the animation and collider code compiles against Bevy 0.15 and bevy_rapier2d 0.28.
- **pygame**: the animation module was run in real pygame.
- **Palette swap studio**: the palette texture and index map were decoded the same way the shaders read them, and matched the recoloured sheets pixel for pixel for every variant, including semi-transparent pixels.
- **Pity tuner and achievement designer**: the C# and JavaScript code was compiled and run. Each system hit its target rate over 200,000 rolls with dry spells no longer than the tool predicts, and the achievement class unlocked by name and by stat.
- **Wave 3**: Godot 4.7.2 ran the idle animator with flash and dissolve, loaded a generated WFC map and kept the tile edited in the level painter, loaded the heatmap markers, ran the economy wallet helpers, and exercised the adaptive mixer's stem loops and stinger queue. Tiled files were checked for tile IDs and layer dimensions. Unity imports and audible playback in Godot are unverified.
- **Wave 5** (bullet patterns, utility AI, netcode, loop finder, flash checker, save migration): the save migration code upgraded 41 save pairs (40 of them random) to the same result in Godot 4.5.1, in C# with Json.NET, and in JavaScript. The utility AI made the same choice as the site in 500 of 500 situations, and all seven bullet patterns matched the site to within 0.01 px after seven seconds, in Godot 4.5.1 and in C# compiled against stand-in Unity classes. Each safe path was walked at the player's speed with no hits. The loop finder hit the sample-exact loop in a clean track and a noisy one. The flash checker was right on five test videos. Unity Editor imports, the RPG Maker loop tags and the Godot loop player's sound are unverified.
- **Not yet tested in the real engine**: Unity `.meta` imports, Defold tile sources and collision shapes, Unreal Paper2D import, the Pixel UI kit's Godot theme, the Godot and Unity scripts from the input prompt, name, jump and deadzone tools, the colour grading LUTs, the palette swap shaders, and the GDScript from the pity tuner and achievement designer.

## Hosting

Upload these files to any static host, all in the same folder:

- `index.html`: the app
- `three.min.js`: local runtime for model viewers
- `thumbs/`: the gallery pictures, one 4:3 WebP per tool named after its id in `index.html` (`thumbs/sheet.webp`). A new tool without one shows its icon until you add it
- `sw.js`: offline support (optional; the app works without it)
- `og.png`: the picture shown when someone shares a link
- `apple-touch-icon.png`: the icon for "Add to Home Screen"

Cloudflare Pages (the live site): Workers & Pages → Create → Pages → Connect to Git, pick this repository, set the project name to `gamedevkit`, framework preset None, no build command, build output directory `/`. The site is at `https://gamedevkit.pages.dev/` and redeploys on every push to the production branch. Leave Cloudflare Web Analytics and Rocket Loader off: they add scripts to the page.

The bundled Three.js runtime is distributed under the MIT license in `vendor/THREE-LICENSE.txt`.

Any other static host works too (GitHub Pages, Netlify, itch.io). If the site moves to another address, change the two `og.png` addresses near the top of `index.html` (`og:image` and `twitter:image`) to match. Link previews need the full address.

When you publish a new version, change the `CACHE` name in `sw.js` (for example `gamekit-v23` to `gamekit-v24`) so old offline copies are cleared.

## Licence

The code is under the MIT licence; see `LICENSE`. Everything Gamekit exports for you (images, sounds, maps and code) is yours to use in any project, commercial or not, with no credit needed. The bundled fonts are under the SIL Open Font License 1.1.
