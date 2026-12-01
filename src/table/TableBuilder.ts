import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { PhysicsWorld } from '../engine/PhysicsWorld';
import { PLAYFIELD_CONFIG } from './PlayfieldConfig';
import { FlipperSystem } from './FlipperSystem';
import { BumperCluster } from './BumperCluster';
import { SpinnerSystem } from './SpinnerSystem';
import { ChannelAndLaneSystem } from './ChannelAndLane';
import { RampAndSlideSystem } from './RampAndSlide';
import { UfoCenterpiece } from './UfoCenterpiece';
import { ParticleBurstManager, PlayfieldInsertManager } from '../engine/AssetFactory';

export interface PlungerHandle {
  update(dt: number, charging: boolean, released: boolean, ballBody: RAPIER.RigidBody): number;
  getChargeRatio(): number;
}

export interface TableEventHooks {
  onBumperHit?: (id: string) => void;
  onSlingshotHit?: () => void;
  onSpinnerTick?: (id: string, totalTicks: number) => void;
  onMultiplierChange?: (mult: number) => void;
  onKickbackFire?: () => void;
  onRampEnter?: () => void;
  onUfoHit?: () => void;
}

export interface TableBuildResult {
  plunger: PlungerHandle;
  flippers: FlipperSystem;
  bumpers: BumperCluster;
  spinners: SpinnerSystem;
  channels: ChannelAndLaneSystem;
  ramps: RampAndSlideSystem;
  ufo: UfoCenterpiece;
  particles: ParticleBurstManager;
  inserts: PlayfieldInsertManager;
  toggleGlass: () => boolean;
  setGlassEnabled: (enabled: boolean) => void;
  updateVisuals: (dt: number) => void;
}

interface SlingshotFlash {
  mat: THREE.MeshStandardMaterial;
  timer: number;
  baseEmissive: number;
}

export class TableBuilder {
  private readonly scene: THREE.Scene;
  private readonly physics: PhysicsWorld;
  private readonly flashes: SlingshotFlash[] = [];

  constructor(scene: THREE.Scene, physics: PhysicsWorld) {
    this.scene = scene;
    this.physics = physics;
  }

  public build(
    getBallByCollider: (handle: number) => RAPIER.RigidBody | undefined,
    onDrain: (ballHandle: number) => void,
    hooks: TableEventHooks = {}
  ): TableBuildResult {
    this.buildPlayfieldSlab();
    this.buildCabinetAndWalls();
    this.buildUpperArch();
    this.buildInlanesOutlanesAndApron();
    this.buildSlingshots(getBallByCollider, hooks.onSlingshotHit);
    this.buildDrainSensor(onDrain);

    const particles = new ParticleBurstManager(this.scene);
    const inserts = new PlayfieldInsertManager(this.scene);
    this.buildPlayfieldInsertsAndPosts(inserts);
    this.buildCabinetBackbox();

    const bumpers = new BumperCluster(this.scene, this.physics);
    bumpers.build(getBallByCollider, (id) => {
      const posMap: Record<string, { x: number; z: number; c: number }> = {
        'pod-top-left': { x: -1.15, z: -2.45, c: PLAYFIELD_CONFIG.colors.cyan },
        'pod-top-right': { x: 0.65, z: -2.45, c: PLAYFIELD_CONFIG.colors.magenta },
        'pod-mid-lower': { x: -0.25, z: -1.35, c: PLAYFIELD_CONFIG.colors.plasmaGreen },
        'pod-mid-upper': { x: -0.25, z: -3.45, c: PLAYFIELD_CONFIG.colors.amber },
        'pod-flipper-left': { x: -1.45, z: 1.85, c: PLAYFIELD_CONFIG.colors.cyan },
        'pod-flipper-right': { x: -0.25, z: 1.70, c: PLAYFIELD_CONFIG.colors.magenta },
        'pod-flipper-center': { x: -0.85, z: 2.75, c: PLAYFIELD_CONFIG.colors.plasmaGreen },
      };
      const info = posMap[id];
      if (info) particles.spawnBurst(info.x, 0.35, info.z, info.c, 16, 6.5);
      if (hooks.onBumperHit) hooks.onBumperHit(id);
    });

    const spinners = new SpinnerSystem(this.scene, this.physics);
    spinners.build(getBallByCollider, hooks.onSpinnerTick);

    const channels = new ChannelAndLaneSystem(this.scene, this.physics);
    channels.build(getBallByCollider, hooks.onMultiplierChange, hooks.onKickbackFire);

    const ramps = new RampAndSlideSystem(this.scene, this.physics);
    ramps.build(getBallByCollider, () => {
      particles.spawnBurst(1.22, 0.25, -1.05, PLAYFIELD_CONFIG.colors.cyan, 14, 5.0);
      if (hooks.onRampEnter) hooks.onRampEnter();
    });

    const ufo = new UfoCenterpiece(this.scene, this.physics);
    ufo.build(getBallByCollider, () => {
      const pos = ufo.getPosition();
      particles.spawnBurst(pos.x, 0.35, pos.z, PLAYFIELD_CONFIG.colors.plasmaGreen, 22, 7.5);
      if (hooks.onUfoHit) hooks.onUfoHit();
    });

    const glassMesh = this.buildCabinetSiderailsAndGlass();
    const toggleGlass = (): boolean => {
      glassMesh.visible = !glassMesh.visible;
      return glassMesh.visible;
    };
    const setGlassEnabled = (enabled: boolean): void => {
      glassMesh.visible = enabled;
    };

    const flippers = this.buildFlippers();
    const plunger = this.buildPlunger();

    const updateVisuals = (dt: number) => {
      flippers.syncVisuals();
      bumpers.update(dt);
      spinners.update(dt);
      channels.update(dt);
      ramps.update(dt);
      ufo.update(dt);
      particles.update(dt);
      for (const f of this.flashes) {
        if (f.timer > 0) {
          f.timer = Math.max(0, f.timer - dt);
          f.mat.emissiveIntensity = f.baseEmissive + (f.timer / 0.14) * 3.5;
        }
      }
    };

    return {
      plunger,
      flippers,
      bumpers,
      spinners,
      channels,
      ramps,
      ufo,
      particles,
      inserts,
      toggleGlass,
      setGlassEnabled,
      updateVisuals,
    };
  }

  private createPlayfieldTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 2048;
    const ctx = canvas.getContext('2d')!;

    // Deep obsidian space base
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0, '#040814');
    grad.addColorStop(0.45, '#091229');
    grad.addColorStop(1, '#040710');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle alien circuit grid
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.06)';
    ctx.lineWidth = 2;
    const step = 64;
    for (let x = 0; x <= canvas.width; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let y = 0; y <= canvas.height; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }

    // Glowing crop-circle sacred geometry in lower-center playfield
    const cx = canvas.width * 0.46;
    const cy = canvas.height * 0.72;
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.24)';
    ctx.lineWidth = 4;
    for (const r of [110, 165, 220]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255, 0, 170, 0.26)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 138, 0.2, Math.PI * 1.65);
    ctx.stroke();

    // U - F - O top rollover lane labels
    const toCanvasX = (wx: number) => ((wx + PLAYFIELD_CONFIG.width / 2) / PLAYFIELD_CONFIG.width) * canvas.width;
    const toCanvasZ = (wz: number) => ((wz + PLAYFIELD_CONFIG.length / 2) / PLAYFIELD_CONFIG.length) * canvas.height;

    ctx.font = 'bold 42px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const ufoCoords = [
      { ch: 'U', x: -0.95 },
      { ch: 'F', x: -0.25 },
      { ch: 'O', x: 0.45 },
    ];
    for (const u of ufoCoords) {
      ctx.fillStyle = 'rgba(57, 255, 20, 0.85)';
      ctx.fillText(u.ch, toCanvasX(u.x), toCanvasZ(-4.1));
    }

    // Playfield zone callout decals
    ctx.font = 'bold 26px Consolas, monospace';
    ctx.fillStyle = 'rgba(0, 240, 255, 0.72)';
    ctx.fillText('ABDUCTION RAMP', toCanvasX(1.15), toCanvasZ(-0.25));

    ctx.fillStyle = 'rgba(57, 255, 20, 0.72)';
    ctx.fillText('MOTHERSHIP', toCanvasX(-0.24), toCanvasZ(0.28));
    ctx.fillText('LOCK', toCanvasX(-0.24), toCanvasZ(0.55));

    ctx.fillStyle = 'rgba(255, 0, 170, 0.75)';
    ctx.fillText('BALL SAVE', toCanvasX(-0.24), toCanvasZ(5.15));

    ctx.font = 'bold 20px Consolas, monospace';
    ctx.fillStyle = 'rgba(255, 170, 0, 0.75)';
    ctx.fillText('KICKBACK', toCanvasX(-2.78), toCanvasZ(3.55));

    // Apron branding
    ctx.font = 'bold 34px Consolas, monospace';
    ctx.fillStyle = 'rgba(0, 240, 255, 0.42)';
    ctx.fillText('ABDUCTION PROTOCOL', toCanvasX(-0.24), toCanvasZ(5.68));

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }

  private addSegmentWall(
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    thickness: number,
    height: number,
    mat: THREE.Material,
    restitution = 0.45
  ): void {
    const mx = (x0 + x1) * 0.5;
    const mz = (z0 + z1) * 0.5;
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);
    const halfH = height * 0.5;

    this.physics.createStaticBox(thickness * 0.5, halfH, len * 0.5, mx, halfH, mz, restitution, 0.05, angle);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(thickness, height, len), mat);
    mesh.position.set(mx, halfH, mz);
    mesh.rotation.y = angle;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
  }

  private buildPlayfieldSlab(): void {
    const { width, length, thickness } = PLAYFIELD_CONFIG;
    const halfT = thickness / 2;

    // Seamless full-length left & right floor slabs (zero seams in plunger lane or orbits!)
    // Center strip (x: -0.65..0.95) is split around the recessed sub-playfield window (z: -2.0..1.5)
    this.physics.createStaticBox(1.375, halfT, 6.5, -2.025, -halfT, 0, 0.2, 0.04); // Full-length Left
    this.physics.createStaticBox(1.225, halfT, 6.5, 2.175, -halfT, 0, 0.2, 0.04); // Full-length Right (includes plunger lane)
    this.physics.createStaticBox(0.8, halfT, 2.25, 0.15, -halfT, -4.25, 0.2, 0.04); // Center-Top
    this.physics.createStaticBox(0.8, halfT, 2.5, 0.15, -halfT, 4.0, 0.2, 0.04); // Center-Bottom

    // Glass viewing window over the sub-playfield return channel
    this.physics.createStaticBox(0.8, 0.02, 1.75, 0.15, -0.02, -0.25, 0.2, 0.03);

    // Invisible physics containment glass roof at y = 1.48 (keeps balls inside cabinet above ramps)
    this.physics.createStaticBox(3.4, 0.1, 6.5, 0, 1.58, 0, 0.2, 0.02);
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x0a1c30,
      roughness: 0.08,
      metalness: 0.2,
      transparent: true,
      opacity: 0.28,
    });
    const glassMesh = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.03, 3.5), glassMat);
    glassMesh.position.set(0.15, -0.015, -0.25);
    glassMesh.receiveShadow = true;
    this.scene.add(glassMesh);

    const playfieldMat = new THREE.MeshStandardMaterial({
      map: this.createPlayfieldTexture(),
      roughness: 0.28,
      metalness: 0.35,
    });
    const addVisualSlab = (w: number, l: number, x: number, z: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, thickness, l), playfieldMat);
      m.position.set(x, -halfT, z);
      m.receiveShadow = true;
      this.scene.add(m);
    };
    addVisualSlab(width, 4.2, 0, -4.1);
    addVisualSlab(width, 4.7, 0, 3.85);
    addVisualSlab(2.45, 3.5, -1.875, -0.25);
    addVisualSlab(2.15, 3.5, 2.025, -0.25);
    void length;
  }

  private buildCabinetAndWalls(): void {
    const {
      width,
      length,
      wallHeight,
      wallThickness,
      plungerLaneWidth,
      plungerDividerZStart,
      plungerDividerZEnd,
    } = PLAYFIELD_CONFIG;

    const halfW = width / 2;
    const halfL = length / 2;
    const halfH = wallHeight / 2;
    const halfWT = wallThickness / 2;

    const railMat = new THREE.MeshStandardMaterial({
      color: 0x1b263b,
      metalness: 0.85,
      roughness: 0.22,
    });

    const neonCyanMat = new THREE.MeshStandardMaterial({
      color: PLAYFIELD_CONFIG.colors.cyan,
      emissive: PLAYFIELD_CONFIG.colors.cyan,
      emissiveIntensity: 0.65,
      roughness: 0.2,
    });

    const addWall = (
      hx: number,
      hz: number,
      x: number,
      z: number,
      rotY = 0,
      mat: THREE.Material = railMat,
      physicsHalfH = halfH
    ) => {
      this.physics.createStaticBox(hx, physicsHalfH, hz, x, physicsHalfH, z, 0.5, 0.05, rotY);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(hx * 2, wallHeight, hz * 2), mat);
      mesh.position.set(x, halfH, z);
      mesh.rotation.y = rotY;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
    };

    // Outer walls: physics sealed up to y = 1.65 (meets glass roof at y = 1.48 so balls never fly out)
    const sealedHalfH = 0.825;
    addWall(halfWT, halfL + wallThickness, -halfW - halfWT, 0, 0, railMat, sealedHalfH);
    addWall(halfWT, halfL + wallThickness, halfW + halfWT, 0, 0, railMat, sealedHalfH);
    addWall(halfW + wallThickness, halfWT, 0, -halfL - halfWT, 0, railMat, sealedHalfH);
    addWall(halfW + wallThickness, halfWT, 0, halfL + halfWT, 0, railMat, sealedHalfH);

    // Plunger lane divider
    const dividerX = halfW - plungerLaneWidth;
    const dividerLen = plungerDividerZEnd - plungerDividerZStart;
    const dividerCenterZ = (plungerDividerZStart + plungerDividerZEnd) / 2;
    addWall(0.06, dividerLen / 2, dividerX, dividerCenterZ, 0, neonCyanMat);
  }

  private buildUpperArch(): void {
    const segments = 20;
    const radiusX = PLAYFIELD_CONFIG.width / 2;
    const radiusZ = 2.6;
    const centerZ = -3.55;
    const wallH = 0.95;
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x243452,
      metalness: 0.85,
      roughness: 0.2,
    });

    for (let i = 0; i < segments; i++) {
      const a0 = (i / segments) * Math.PI;
      const a1 = ((i + 1) / segments) * Math.PI;
      const x0 = Math.cos(a0) * radiusX;
      const z0 = centerZ - Math.sin(a0) * radiusZ;
      const x1 = Math.cos(a1) * radiusX;
      const z1 = centerZ - Math.sin(a1) * radiusZ;
      this.addSegmentWall(x0, z0, x1, z1, 0.16, wallH, wallMat, 0.45);
    }
  }

  private buildInlanesOutlanesAndApron(): void {
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0x3b4d70,
      metalness: 0.9,
      roughness: 0.18,
    });
    const apronMat = new THREE.MeshStandardMaterial({
      color: 0x10182b,
      metalness: 0.75,
      roughness: 0.28,
    });

    const guideH = 0.42;

    // Left inlane/outlane divider + angled feed to lower-left flipper (-1.22, 4.95)
    this.addSegmentWall(-2.46, 2.7, -2.46, 4.32, 0.08, guideH, chromeMat, 0.35);
    this.addSegmentWall(-2.46, 4.32, -1.26, 4.94, 0.08, guideH, chromeMat, 0.25);

    // Right inlane/outlane divider + angled feed to lower-right flipper (0.74, 4.95)
    this.addSegmentWall(1.98, 2.7, 1.98, 4.32, 0.08, guideH, chromeMat, 0.35);
    this.addSegmentWall(1.98, 4.32, 0.78, 4.94, 0.08, guideH, chromeMat, 0.25);

    // Lower apron drain funnels (guide outlane balls cleanly to center drain at x = -0.24)
    this.addSegmentWall(-3.1, 4.55, -0.95, 5.95, 0.12, 0.48, apronMat, 0.3);
    this.addSegmentWall(2.6, 4.55, 0.47, 5.95, 0.12, 0.48, apronMat, 0.3);

    // Upper-left mini-flipper feed rail -> (-2.68, -0.55)
    this.addSegmentWall(-3.08, -1.55, -2.7, -0.58, 0.08, guideH, chromeMat, 0.3);

    // Mid/upper-right flipper feed rail -> (2.24, -0.25)
    this.addSegmentWall(2.58, -1.25, 2.26, -0.28, 0.08, guideH, chromeMat, 0.3);
  }

  private buildSlingshots(
    getBallByCollider: (handle: number) => RAPIER.RigidBody | undefined,
    onSlingshotHit?: () => void
  ): void {
    const slingSpecs = [
      {
        top: { x: -2.02, z: 3.05 },
        bottomOuter: { x: -2.02, z: 4.02 },
        bottomInner: { x: -1.36, z: 4.32 },
        kickDir: { x: 9.5, z: -11.5 },
        color: PLAYFIELD_CONFIG.colors.cyan,
      },
      {
        top: { x: 1.54, z: 3.05 },
        bottomOuter: { x: 1.54, z: 4.02 },
        bottomInner: { x: 0.88, z: 4.32 },
        kickDir: { x: -9.5, z: -11.5 },
        color: PLAYFIELD_CONFIG.colors.magenta,
      },
    ];

    for (const s of slingSpecs) {
      const baseMat = new THREE.MeshStandardMaterial({
        color: 0x162038,
        metalness: 0.8,
        roughness: 0.25,
      });
      const neonMat = new THREE.MeshStandardMaterial({
        color: s.color,
        emissive: s.color,
        emissiveIntensity: 1.6,
        roughness: 0.2,
      });

      this.flashes.push({ mat: neonMat, timer: 0, baseEmissive: 1.6 });

      this.addSegmentWall(s.top.x, s.top.z, s.bottomOuter.x, s.bottomOuter.z, 0.09, 0.44, baseMat, 0.5);
      this.addSegmentWall(s.bottomOuter.x, s.bottomOuter.z, s.bottomInner.x, s.bottomInner.z, 0.09, 0.44, baseMat, 0.5);
      this.addSegmentWall(s.top.x, s.top.z, s.bottomInner.x, s.bottomInner.z, 0.09, 0.44, neonMat, 0.9);

      const mx = (s.top.x + s.bottomInner.x) * 0.5;
      const mz = (s.top.z + s.bottomInner.z) * 0.5;
      const dx = s.bottomInner.x - s.top.x;
      const dz = s.bottomInner.z - s.top.z;
      const len = Math.hypot(dx, dz);
      const angle = Math.atan2(dx, dz);
      const { collider } = this.physics.createStaticSensorBox(0.14, 0.22, len * 0.48, mx, 0.22, mz, angle);

      let lastFire = 0;
      this.physics.registerSensor(collider, (otherHandle, started) => {
        if (!started) return;
        const now = performance.now();
        if (now - lastFire < 120) return;

        const ball = getBallByCollider(otherHandle);
        if (!ball) return;

        lastFire = now;
        ball.setLinvel({ x: s.kickDir.x, y: 0, z: s.kickDir.z }, true);
        const flashEntry = this.flashes.find((f) => f.mat === neonMat);
        if (flashEntry) flashEntry.timer = 0.14;
        if (onSlingshotHit) onSlingshotHit();
      });
    }
  }

  private buildFlippers(): FlipperSystem {
    const flippers = new FlipperSystem(this.scene, this.physics);

    flippers.addFlipper({
      id: 'lower-left',
      side: 'left',
      pivotX: -1.22,
      pivotZ: 4.95,
      length: 0.86,
      color: PLAYFIELD_CONFIG.colors.cyan,
    });
    flippers.addFlipper({
      id: 'lower-right',
      side: 'right',
      pivotX: 0.74,
      pivotZ: 4.95,
      length: 0.86,
      color: PLAYFIELD_CONFIG.colors.magenta,
    });

    flippers.addFlipper({
      id: 'upper-left',
      side: 'left',
      pivotX: -2.68,
      pivotZ: -0.55,
      length: 0.66,
      baseRadius: 0.095,
      tipRadius: 0.055,
      restDeg: 32,
      activeDeg: 34,
      color: PLAYFIELD_CONFIG.colors.plasmaGreen,
    });

    flippers.addFlipper({
      id: 'upper-right',
      side: 'right',
      pivotX: 2.24,
      pivotZ: -0.25,
      length: 0.72,
      baseRadius: 0.095,
      tipRadius: 0.055,
      restDeg: 32,
      activeDeg: 34,
      color: PLAYFIELD_CONFIG.colors.amber,
    });

    return flippers;
  }

  private buildPlayfieldInsertsAndPosts(inserts: PlayfieldInsertManager): void {
    // Ball Save pulsing insert between main flippers
    inserts.addCircleInsert(-0.24, 4.82, 0.16, PLAYFIELD_CONFIG.colors.magenta, 'ballSave', 0);

    // Lock 1, 2, 3 inserts in front of UFO Mothership
    inserts.addCircleInsert(-0.56, 0.75, 0.11, PLAYFIELD_CONFIG.colors.plasmaGreen, 'lock', 0);
    inserts.addCircleInsert(-0.24, 0.82, 0.11, PLAYFIELD_CONFIG.colors.plasmaGreen, 'lock', 1);
    inserts.addCircleInsert(0.08, 0.75, 0.11, PLAYFIELD_CONFIG.colors.plasmaGreen, 'lock', 2);

    // Chasing Ramp & Orbit chevron arrows
    inserts.addChevronInsert(1.05, 0.55, -0.15, 0.9, PLAYFIELD_CONFIG.colors.cyan, 'rampArrow', 0);
    inserts.addChevronInsert(1.12, 0.10, -0.15, 0.9, PLAYFIELD_CONFIG.colors.cyan, 'rampArrow', 1);
    inserts.addChevronInsert(1.18, -0.35, -0.15, 0.9, PLAYFIELD_CONFIG.colors.cyan, 'rampArrow', 2);

    inserts.addChevronInsert(-2.72, -1.2, 0.0, 0.8, PLAYFIELD_CONFIG.colors.amber, 'orbitArrow', 0);
    inserts.addChevronInsert(-2.72, -1.6, 0.0, 0.8, PLAYFIELD_CONFIG.colors.amber, 'orbitArrow', 1);
    inserts.addChevronInsert(2.24, -1.3, 0.0, 0.8, PLAYFIELD_CONFIG.colors.amber, 'orbitArrow', 2);

    // Mechanical rubber bumper posts at key lane corners
    const postSpecs = [
      { x: -2.46, z: 2.7, c: PLAYFIELD_CONFIG.colors.cyan },
      { x: 1.98, z: 2.7, c: PLAYFIELD_CONFIG.colors.magenta },
      { x: -2.02, z: 3.05, c: PLAYFIELD_CONFIG.colors.cyan },
      { x: 1.54, z: 3.05, c: PLAYFIELD_CONFIG.colors.magenta },
      { x: -2.32, z: -1.55, c: PLAYFIELD_CONFIG.colors.amber },
      { x: 1.86, z: -1.55, c: PLAYFIELD_CONFIG.colors.amber },
    ];
    for (const p of postSpecs) {
      this.physics.createStaticCylinder(0.22, 0.09, p.x, 0.22, p.z, 0.75);
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.095, 0.44, 14),
        new THREE.MeshStandardMaterial({ color: 0xdbe8f5, metalness: 0.9, roughness: 0.15 })
      );
      post.position.set(p.x, 0.22, p.z);
      this.scene.add(post);

      const rubber = new THREE.Mesh(
        new THREE.TorusGeometry(0.09, 0.028, 8, 16),
        new THREE.MeshStandardMaterial({
          color: p.c,
          emissive: p.c,
          emissiveIntensity: 1.4,
          roughness: 0.4,
        })
      );
      rubber.rotation.x = Math.PI / 2;
      rubber.position.set(p.x, 0.18, p.z);
      this.scene.add(rubber);
    }
  }

  private buildCabinetBackbox(): void {
    const { width, length } = PLAYFIELD_CONFIG;
    const backboxZ = -length / 2 - 0.55;

    const cabinetMat = new THREE.MeshStandardMaterial({
      color: 0x0b101d,
      metalness: 0.75,
      roughness: 0.3,
    });

    // Backbox housing
    const housing = new THREE.Mesh(new THREE.BoxGeometry(width + 0.7, 2.5, 0.7), cabinetMat);
    housing.position.set(0, 1.45, backboxZ);
    this.scene.add(housing);

    // Illuminated Translite Marquee
    const marqueeCanvas = document.createElement('canvas');
    marqueeCanvas.width = 1024;
    marqueeCanvas.height = 384;
    const ctx = marqueeCanvas.getContext('2d')!;
    const bg = ctx.createLinearGradient(0, 0, 1024, 384);
    bg.addColorStop(0, '#041226');
    bg.addColorStop(0.5, '#12082e');
    bg.addColorStop(1, '#041226');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1024, 384);

    ctx.strokeStyle = '#00f0ff';
    ctx.lineWidth = 8;
    ctx.strokeRect(14, 14, 996, 356);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 84px Consolas, monospace';
    ctx.fillStyle = '#00f0ff';
    ctx.shadowColor = '#00f0ff';
    ctx.shadowBlur = 24;
    ctx.fillText('ABDUCTION PROTOCOL', 512, 165);

    ctx.font = 'bold 34px Consolas, monospace';
    ctx.fillStyle = '#39ff14';
    ctx.shadowColor = '#39ff14';
    ctx.shadowBlur = 16;
    ctx.fillText('MOTHERSHIP PINBALL // INSERT COIN', 512, 265);

    const tex = new THREE.CanvasTexture(marqueeCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const marquee = new THREE.Mesh(
      new THREE.PlaneGeometry(width + 0.35, 2.1),
      new THREE.MeshBasicMaterial({ map: tex })
    );
    marquee.position.set(0, 1.5, backboxZ + 0.36);
    this.scene.add(marquee);
  }

  private buildCabinetSiderailsAndGlass(): THREE.Mesh {
    const { width, length } = PLAYFIELD_CONFIG;
    const siderailMat = new THREE.MeshStandardMaterial({
      color: 0x1e2b45,
      metalness: 0.92,
      roughness: 0.16,
    });

    // Brushed titanium siderails & lockdown bar
    for (const sx of [-width / 2 - 0.18, width / 2 + 0.18]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.25, length + 0.6), siderailMat);
      rail.position.set(sx, 0.72, 0);
      this.scene.add(rail);
    }
    const lockdownBar = new THREE.Mesh(new THREE.BoxGeometry(width + 0.56, 0.28, 0.36), siderailMat);
    lockdownBar.position.set(0, 0.72, length / 2 + 0.18);
    this.scene.add(lockdownBar);

    // Subtle playfield glass cover (toggleable with G)
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xdff6ff,
      roughness: 0.05,
      metalness: 0.1,
      transparent: true,
      opacity: 0.06,
      reflectivity: 0.9,
      depthWrite: false,
    });
    const glassMesh = new THREE.Mesh(new THREE.PlaneGeometry(width + 0.1, length + 0.1), glassMat);
    glassMesh.rotation.x = -Math.PI / 2;
    glassMesh.position.set(0, 1.38, 0);
    this.scene.add(glassMesh);
    return glassMesh;
  }

  private buildDrainSensor(onDrain: (ballHandle: number) => void): void {
    const { collider } = this.physics.createStaticSensorBox(1.2, 0.3, 0.25, -0.24, 0.2, 6.02);
    this.physics.registerSensor(collider, (otherHandle, started) => {
      if (started) {
        onDrain(otherHandle);
      }
    });
  }

  private buildPlunger(): PlungerHandle {
    const laneCenterX = PLAYFIELD_CONFIG.width / 2 - PLAYFIELD_CONFIG.plungerLaneWidth / 2;
    const restZ = PLAYFIELD_CONFIG.plungerRestZ;
    const maxPull = PLAYFIELD_CONFIG.plungerMaxPull;

    const plungerBody = this.physics.createKinematicBox(0.18, 0.2, 0.22, laneCenterX, 0.2, restZ, 0.2);

    const plungerMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.36, 0.44),
      new THREE.MeshStandardMaterial({
        color: PLAYFIELD_CONFIG.colors.amber,
        emissive: PLAYFIELD_CONFIG.colors.amber,
        emissiveIntensity: 1.4,
        metalness: 0.6,
        roughness: 0.25,
      })
    );
    plungerMesh.position.set(laneCenterX, 0.2, restZ);
    plungerMesh.castShadow = true;
    this.scene.add(plungerMesh);

    // Shooter rod & spring coil behind the plunger head
    const rodMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 1.4, 10),
      new THREE.MeshStandardMaterial({ color: 0xdbe8f5, metalness: 0.95, roughness: 0.12 })
    );
    rodMesh.rotation.x = Math.PI / 2;
    rodMesh.position.set(laneCenterX, 0.2, restZ + 0.7);
    this.scene.add(rodMesh);

    const springMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.9, 12),
      new THREE.MeshStandardMaterial({ color: 0x8aa4c2, metalness: 0.85, roughness: 0.25, wireframe: true })
    );
    springMesh.rotation.x = Math.PI / 2;
    springMesh.position.set(laneCenterX, 0.2, restZ + 0.55);
    this.scene.add(springMesh);

    let charge = 0;

    return {
      getChargeRatio: () => charge,
      update: (dt: number, charging: boolean, released: boolean, ballBody: RAPIER.RigidBody): number => {
        if (charging) {
          charge = Math.min(1, charge + dt * 1.15);
        } else if (released && charge > 0.02) {
          const ballPos = ballBody.translation();
          const inLane = Math.abs(ballPos.x - laneCenterX) < 0.3 && ballPos.z > restZ - 0.9;
          if (inLane) {
            const launchSpeed = 12.5 + charge * 12.5;
            // Ensure ball is cleanly in front of plunger face before applying launch velocity
            const frontZ = restZ - 0.42;
            if (ballPos.z > frontZ) {
              ballBody.setTranslation({ x: laneCenterX, y: ballPos.y, z: frontZ }, true);
            }
            ballBody.setLinvel({ x: 0, y: 0, z: -launchSpeed }, true);
          }
          charge = 0;
        } else if (!charging) {
          charge = Math.max(0, charge - dt * 8.0);
        }

        const currentZ = restZ + charge * maxPull;
        plungerBody.setNextKinematicTranslation({ x: laneCenterX, y: 0.2, z: currentZ });
        plungerMesh.position.set(laneCenterX, 0.2, currentZ);
        rodMesh.position.z = currentZ + 0.7;
        springMesh.scale.y = Math.max(0.25, 1 - charge * 0.65);
        springMesh.position.z = (currentZ + restZ + maxPull) * 0.5 + 0.15;
        return charge;
      },
    };
  }
}
