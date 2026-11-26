# 3D Alien/UFO Web Pinball — Multi-Phase Build Plan

## 1. Project Vision & Overview
**Working Title:** *ABDUCTION PROTOCOL* (or *ROSWELL REACTOR*)  
**Platform:** Modern Web Browsers (Desktop & Mobile/Tablet WebGL2)  
**Core Concept:** A high-detail, physically-driven 3D video pinball game set inside an extraterrestrial/UFO-themed cabinet. The playfield features **multiple sets of flippers**, an **elaborate pop-bumper cluster**, **multi-level elevated slides and ramps**, **orbit/lane channels with one-way gates**, **high-speed spinners**, and an interactive **hovering UFO Mothership centerpiece** with a tractor-beam multiball lock.

---

## 2. Technology Stack

| Layer | Choice | Rationale |
| :--- | :--- | :--- |
| **Language & Bundler** | TypeScript + Vite | Fast HMR, strict typing for physics/rules state, clean ES module bundling. |
| **3D Graphics Engine** | **Three.js** | Mature, high-detail PBR pipeline, `UnrealBloomPass` post-processing, custom GLSL shaders, instanced meshes, and full control over lighting/materials. |
| **3D Physics Engine** | **Rapier3D (`@dimforge/rapier3d-compat`)** | Deterministic WASM rigid-body engine with Continuous Collision Detection (CCD) to prevent fast pinball tunneling, trimesh/convex-hull support for curved slides/ramps, and zero-GC step performance. |
| **Audio Engine** | Web Audio API (custom synth + sample playback) | Low-latency solenoid/bumper/flipper hits, escalating spinner ticks, and layered sci-fi synth music. |
| **UI / HUD** | HTML/CSS Overlay + Canvas/Shader Holo-DMD | Crisp retro-futuristic alien Dot-Matrix / Holographic display, score popups, and settings modal without 3D text overhead. |
| **Testing & Quality** | Vitest + Playwright | Unit tests for scoring/rules/state machine; headless browser smoke tests for WebGL/WASM boot and frame stability. |

---

## 3. Target Architecture & Directory Structure

```text
Pinball/
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
├── src/
│   ├── main.ts                  # Entry point, boot sequence, game loop
│   ├── engine/
│   │   ├── PhysicsWorld.ts      # Rapier3D init, fixed-timestep accumulator, CCD, collision events
│   │   ├── SceneManager.ts      # Three.js WebGLRenderer, EffectComposer (Bloom), cameras, resize
│   │   ├── AssetFactory.ts      # Procedural PBR materials, neon/plasma shaders, textures
│   │   ├── AudioManager.ts      # Web Audio SFX, spatial/velocity-scaled hits, music stems
│   │   └── InputManager.ts      # Keyboard, mouse/touch zones, gamepad, nudge/tilt detection
│   ├── table/
│   │   ├── TableBuilder.ts      # Assembles playfield, cabinet, glass, and lighting rig
│   │   ├── PlayfieldConfig.ts   # Coordinates, slope angle (6.5°), dimensions, shot geometry
│   │   ├── FlipperSystem.ts     # Multiple flipper sets (lower pair, upper-left, mid/upper-right)
│   │   ├── BumperCluster.ts     # Alien Plasma Pop Bumpers + Slingshots
│   │   ├── RampAndSlide.ts      # Spline-extruded 3D slides, wireforms, elevated ramps, diverters
│   │   ├── ChannelAndLane.ts    # Plunger lane, top rollovers, orbits, inlanes/outlanes, gates
│   │   ├── SpinnerSystem.ts     # High-speed optical spinners with angular momentum & tick events
│   │   └── UfoCenterpiece.ts    # Hovering Mothership, tractor beam magnet/lock, bash core
│   ├── game/
│   │   ├── GameState.ts         # State machine (Attract, Ready, Playing, Multiball, GameOver, HighScoreEntry)
│   │   ├── RulesEngine.ts       # Scoring math, missions, combos, skill shot, multipliers, ball save, extra ball
│   │   └── SaveSystem.ts        # LocalStorage high score leaderboard (Grand Champion + Top N) & user preferences
│   └── ui/
│       ├── HudOverlay.ts        # Live player score, active player (1-4P), ball count, multiplier, mission prompts
│       ├── HoloDmd.ts           # Animated alien-themed DMD/hologram callouts, bonus tally & 3-letter initial entry
│       └── SettingsMenu.ts      # Camera presets, graphics quality, audio volume, controls, reset high scores
└── tests/
    ├── rules.test.ts            # Scoring, multipliers, mission progression tests
    └── smoke.spec.ts            # Browser boot & physics loop verification
```

---

## 4. Alien / UFO Playfield & Mechanics Design

### 4.1 Playfield Zones & Multiple Flipper Sets
1. **Primary Lower Flippers (Left & Right):** Standard-length high-torque flippers guarding the main drain.
2. **Upper-Left Mini-Flipper:** Positioned mid-upper left to shoot across the playfield into the **Abduction Ramp** and **UFO Mothership Lock**.
3. **Mid/Upper-Right Flipper:** Positioned on the right wall to feed the **Left Outer Orbit**, **Wormhole Spinner**, and **Warp Slide** entrance.

### 4.2 Elaborate Bumper, Slide, Channel & Spinner Systems
- **Bumper Cluster ("Plasma Pods"):**
  - 3–4 triangularly arranged pop bumpers in the upper-mid reactor zone, styled as glowing alien containment pods.
  - Radial impulse scaled by impact, animated piston/ring recoil, shockwave light pulse, and escalating chain-reaction pitch.
  - Paired with dual **Tractor Deflector Slingshots** above the lower inlanes.
- **Slide & Ramp System:**
  - **Warp Slide (Left Wireform / Acrylic Chute):** Elevated curved spiral slide built from 3D Catmull-Rom splines; guides the ball smoothly down to the left inlane for a guaranteed flipper feed.
  - **Abduction Ramp (Center-Right):** Steep entry shot (best hit from the upper-left or lower-left flipper) leading to a translucent neon-rimmed bridge that feeds the **UFO Mothership** or diverts to the right inlane.
  - **Sub-Playfield Return Channel:** Recessed/under-playfield illuminated tunnel returning locked/ejected balls back into play.
- **Channel & Lane System:**
  - **Launch / Plunger Lane:** Spring-loaded manual plunger (for Skill Shot timing) + auto-plunger solenoid for multiball/ball-save.
  - **Top Rollover Channels (`U - F - O`):** 3 upper lanes above the bumper cluster; left/right flipper buttons cycle the lit letters to complete the set and increment the bonus multiplier (`2x` → `4x` → `6x` → `8x` → `10x`).
  - **Outer Orbit Channels (Left & Right):** High-speed perimeter loops with one-way spring gates so balls exit cleanly without back-travel.
  - **Inlanes & Outlanes:** Left outlane equipped with a **Force Field Kickback** (earned via target banks) to save draining balls.
- **Spinner System:**
  - **Wormhole Spinner:** Mounted at the left orbit / channel entrance. Ball velocity transfers into angular velocity; every half-revolution triggers an optical sensor tick, awarding points, advancing warp energy, and playing a rapid sci-fi synth blip.
  - **Ion Gate Spinner:** Secondary spinner guarding the upper-right channel shot.

### 4.3 Interactive UFO Mothership Centerpiece
- Hovering 3D saucer model above the upper-center playfield with rotating rim LEDs and a translucent animated **Tractor Beam** shader cone.
- **Ball Lock & Multiball:** Shooting the Abduction Ramp or center saucer scoop during lit *Tractor Beam* mode captures/locks up to 3 balls (visually held/orbited in the saucer beam or lock trough), then releases all 3 simultaneously for **Mothership Multiball**.

### 4.4 Visual Direction & Aesthetic Decisions (High-Detail Showcase)
To maximize visual impact directly in the browser with zero external asset bottlenecks:
- **Procedural High-Detail Geometry + Custom GLSL Shaders:**
  - Every mechanical toy (hovering UFO Mothership, Plasma Pop Bumpers, spline-extruded acrylic ramps, chrome wireform slides, flippers, and targets) is built with high-segment procedural Three.js geometry (`LatheGeometry`, `ExtrudeGeometry`, `TubeGeometry`, and instanced LED arrays).
  - **Custom GLSL Shaders:** Volumetric-style animated **Tractor Beam** cone, swirling **Plasma Energy Cores** inside pop bumpers, animated **Crop Circle / Circuit** emissive playfield traces, and a **Warp Portal** shader under the spinner.
- **Reflections, Materials & Post-Processing:**
  - **Procedural Sci-Fi HDRI (`PMREMGenerator`):** Gives the chrome pinball, brushed-steel rails, and tinted playfield glass crisp, realistic environment reflections.
  - **Color Palette:** Obsidian space-black playfield with high-contrast **Alien Cyan (`#00f0ff`)**, **Plasma Green (`#39ff14`)**, and **Ultraviolet Magenta (`#ff00aa`)** neon accents.
  - **Post-Processing:** `EffectComposer` with `UnrealBloomPass` (for neon/plasma glow) and anti-aliasing, paired with dynamic per-event point lights and GPU-friendly particle bursts.
- **Cinematic Camera & Presentation:**
  - Defaults to a dramatic angled **Cabinet Classic** view with subtle dynamic pan/tilt, plus smooth animated camera transitions for **Skill Shot**, **UFO Tractor Lock**, and **Mothership Multiball** launch (user-switchable to Overhead or Dynamic Follow).

### 4.5 Player Scoring & High Score Requirements
- **Live Player Score:**
  - Real-time formatted score counter (comma-separated, supporting 9+ digit arcade totals) with animated Holo-DMD point callouts on major shots.
  - **Table Scoring Sources:** Pop bumpers, slingshots, optical spinner ticks, `U-F-O` rollover completions, orbit loops, ramp/slide traversals, UFO bash/locks, timed **Shot Combos** (2x/3x/4x chain), **Skill Shot** bonus, and **Mothership Multiball Jackpots**.
  - **End-of-Ball Bonus:** Tallies accumulated base bonus (from switches, bumpers, and modes) multiplied by the active `U-F-O` bonus multiplier (`1x`–`10x`); **forfeited on Tilt**.
  - **Score Milestones:** Configurable score thresholds (e.g., 1,000,000 / 5,000,000) award an **Extra Ball** or **Replay Special**.
  - **Multi-Player Hot-Seat (1–4 Players):** Optional local turn-based play where each player maintains independent score, ball count, bonus multiplier, and mission/lock progress.
- **High Score Leaderboard & Persistence:**
  - Persistent **Grand Champion** + **Top 5 (or Top 10) High Scores** saved in `localStorage` via `SaveSystem.ts`.
  - Pre-seeded on first launch with default alien-themed arcade scores and 3-character initials (e.g., `UFO`, `ALN`, `XEN`, `ROS`, `ZAP`).
  - Each entry stores: **Rank**, **3-Letter Initials**, **Score**, **Date**, and optional **Best Mode / Multiball** tag.
  - **Initials Entry Flow:** On `GameOver`, if any player's score qualifies for the leaderboard, transition to `HighScoreEntry` where the player cycles A–Z / 0–9 / symbols using the **Left/Right Flipper buttons** and confirms with **Plunger / Enter**.
  - **Attract Mode & Reset:** The Holo-DMD cycles through the High Score table during Attract Mode, and `SettingsMenu.ts` includes a confirmed **"Reset High Scores"** action.

---

## 5. Multi-Phase Build Plan

### Phase 1: Project Setup, 3D Scene & Physics Foundation
**Goal:** Bootable Vite + TypeScript app with a 60/120Hz fixed-timestep Rapier3D physics world synced to a Three.js scene.
- **Tasks:**
  1. Initialize Vite + TypeScript project; install `three`, `@types/three`, `@dimforge/rapier3d-compat`, and test tooling.
  2. Implement `PhysicsWorld.ts` with WASM initialization, fixed-timestep accumulator (`1/120s` or `1/240s` sub-stepping), gravity tuned for a `6.5°` playfield slope, and collision event hooks.
  3. Implement `SceneManager.ts` with WebGLRenderer (shadows, tone mapping, ACESFilmic), perspective camera rig, and resize handling.
  4. Build a minimal test playfield slab, perimeter walls, a metallic pinball sphere with **CCD enabled**, and a basic plunger/spawn key.
- **Verification:** Ball rolls down the sloped playfield, bounces off walls without tunneling, and renders smoothly at 60+ FPS.

### Phase 2: Multiple Flipper Sets, Slingshots & Core Controls
**Goal:** Responsive, skill-based flipper feel with multiple flipper sets, drain/plunger loop, and table nudging.
- **Tasks:**
  1. Implement `FlipperSystem.ts` using kinematic/velocity-driven Rapier bodies with swept angular limits so fast upward swings impart crisp, controllable ball velocity (live catch, cradle, and backhand shots).
  2. Place and tune **all flipper sets**: Lower Left/Right, Upper-Left Mini-Flipper, and Mid/Upper-Right Flipper, mapped cleanly to Left/Right inputs.
  3. Implement **Slingshots** above the lower inlanes with angled kickers and debounce timers.
  4. Add **Plunger Lane** (hold-and-release variable power) and **Drain Sensor** + ball reset.
  5. Implement **Table Nudge** (Left/Right/Up impulse on physics world + subtle camera shake) with a **Tilt** warning/lockout counter.
- **Verification:** Player can cradle, pass, aim across the playfield with all flipper sets, launch with variable plunger strength, and nudge without breaking physics bounds.

### Phase 3: Elaborate Bumper, Spinner & Channel System
**Goal:** Build the core scoring toys—pop bumpers, optical spinners, rollover lanes, orbits, and one-way gates.
- **Tasks:**
  1. Implement `BumperCluster.ts`: 3–4 alien Plasma Pop Bumpers with cylindrical colliders, radial impulse calculation, recoil animation, and point-light flash.
  2. Implement `SpinnerSystem.ts`: Sensor-triggered spinner blades that spin proportionally to ball speed, decay with realistic friction, and emit per-revolution tick events.
  3. Implement `ChannelAndLane.ts`:
     - Top `U-F-O` rollover sensors with flipper-button lane cycling.
     - Left & Right Orbit perimeter channels with **one-way physical gates**.
     - Left/Right Inlanes & Outlanes, plus **Force Field Kickback** solenoid in the left outlane.
- **Verification:** Ball enters top lanes, bounces energetically through the bumper cluster, rips through the spinner (generating multiple ticks), and loops cleanly around orbits.

### Phase 4: Elevated Slides, Ramps & Multi-Level Playfield
**Goal:** Add verticality with 3D spline-based ramps, spiral wireform slides, diverters, and under-playfield channels.
- **Tasks:**
  1. Build a spline geometry generator in `RampAndSlide.ts` (Catmull-Rom curve → Three.js extruded/tube meshes + matching Rapier `trimesh` colliders with smooth normals).
  2. Construct the **Abduction Ramp** (center-right shot rising above the bumper cluster) and **Warp Slide** (elevated spiral return chute feeding the left/right inlane).
  3. Add **Diverter Gates** (controlled by game state) to route ramp shots either to the UFO Lock or back to the return slide.
  4. Build a recessed/sub-playfield return channel with transparent view window.
- **Verification:** Fast shots cleanly climb the ramp without catching on collider seams, traverse the elevated slide, and drop smoothly onto the inlane feeding the flippers.

### Phase 5: Alien / UFO Theme, Centerpiece & High-Detail Graphics
**Goal:** Transform the greybox table into a rich, atmospheric sci-fi pinball machine.
- **Tasks:**
  1. Build `UfoCenterpiece.ts`: Detailed 3D Flying Saucer mesh with rotating rim lights, animated **Tractor Beam** GLSL shader, and physical bash/lock target.
  2. Upgrade `AssetFactory.ts` with procedural/textured PBR materials: brushed chrome rails, dark metallic/circuit-etched playfield decals, translucent neon-tinted acrylic ramps, and glass cover with subtle glare toggle.
  3. Enable post-processing pipeline (`EffectComposer` + `UnrealBloomPass` + anti-aliasing) for glowing plasma bumpers, neon channels, and laser targets.
  4. Add **Particle Systems** for bumper shockwaves, flipper sparks, and high-speed ball warp trails.
  5. Implement **Dynamic Camera Modes** (Cabinet Classic, Dynamic Follow, Overhead, Lock Zoom).
- **Verification:** Table looks cohesive and high-detail with bloom, reflections, and reactive lighting running within target frame budget.

### Phase 6: Rules Engine, Scoring, Multiball, Audio & Holo-DMD UI
**Goal:** Deliver a complete, replayable pinball ruleset with deep scoring, persistent high scores, missions, multiball, and full audio/HUD.
- **Tasks:**
  1. Implement `GameState.ts` and `RulesEngine.ts`:
     - **Player Score & Multipliers:** Real-time point awarding for all switches/toys, timed combo chains, `U-F-O` bonus multiplier (`1x`–`10x`), Extra Ball score thresholds, end-of-ball bonus tally (with Tilt forfeiture), and optional 1–4 player hot-seat turn tracking.
     - **Skill Shot:** Plunge into lit target/lane for bonus points.
     - **Ball Save:** Timed grace period at ball start and multiball start.
     - **Missions / Modes:** *Crop Circle Combos*, *Reactor Overload* (bumper hits), *Wormhole Dash* (spinner + orbit), and *Mothership Multiball* (lock 3 balls via Abduction Ramp/UFO for Jackpots).
  2. Implement `SaveSystem.ts` for **High Score Persistence**:
     - Pre-seeded Grand Champion + Top 5/10 leaderboard in `localStorage`.
     - Qualification check at Game Over, sorting/truncation, and reset-to-defaults support.
  3. Implement `AudioManager.ts`: Synthesized/sampled mechanical solenoids (flippers, bumpers, slingshots, plunger) + sci-fi SFX (laser, warp spinner, tractor beam, high-score fanfare) + adaptive background synth.
  4. Build `HudOverlay.ts` & `HoloDmd.ts`: Live score/multiplier/ball/player indicator, alien holographic dot-matrix animations, Attract Mode high-score rotation, and **3-character arcade initial entry** controlled by flippers/keyboard.
- **Verification:** Full 3-ball game loop from Start → Skill Shot → Missions → 3-Ball Multiball → Bonus Tally → Game Over → High Score Qualification & Initial Entry → Attract Mode leaderboard display, persisting across browser reloads.

### Phase 7: Polish, Performance Optimization & QA
**Goal:** Harden physics stability, optimize rendering, support all input methods, and validate in-browser.
- **Tasks:**
  1. Profile frame times; optimize draw calls (instanced LEDs/posts, shared geometries) and tune quality presets (Low/Medium/High bloom & shadows).
  2. Stress-test multiball physics (3–4 simultaneous balls) for zero tunneling, zero stuck-ball deadlocks (add automatic ball-search / unstick pulse if a ball stalls).
  3. Add touch controls (left/right screen tap zones + swipe plunger), gamepad support, and rebindable keyboard controls.
  4. Run Vitest unit suite (`rules.test.ts` covering scoring math, multipliers, tilt bonus forfeiture, extra-ball thresholds, and high-score sorting/qualification/persistence) and Playwright browser smoke test (`smoke.spec.ts`).
- **Verification:** Clean production build (`npm run build`), passing automated tests, and smooth playability across desktop and mobile viewports.

---

## 6. Key Technical Risks & Mitigations

| Risk | Impact | Mitigation |
| :--- | :--- | :--- |
| **Ball Tunneling** at high flipper/ramp speeds | Ball passes through flippers, walls, or ramps | Enable Rapier CCD on every ball, use `1/120s`–`1/240s` physics sub-steps, and cap maximum linear velocity. |
| **Ramp Collider Seams** | Ball bounces unexpectedly when entering/exiting ramps | Use continuous Catmull-Rom splines for both visual meshes and `trimesh` colliders; bevel ramp entry lips flush with the playfield. |
| **Flipper Feel** | Flippers feel sluggish or "spongy" | Use kinematic position/rotation updates with angular velocity calculation rather than soft spring joints, plus 1-frame input responsiveness. |
| **Stuck Balls** on multi-level geometry | Game soft-locks | Implement a periodic velocity/position watchdog ("Ball Search") that pulses solenoids/kickers if a live ball is stationary outside a lock/plunger for >5 seconds. |
| **Post-Processing Cost** | FPS drops on integrated GPUs or mobile | Provide a Graphics Quality toggle (disabling or downscaling `UnrealBloomPass` and shadow map resolution on Low/Medium). |
