import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { PhysicsWorld } from '../engine/PhysicsWorld';
import { PLAYFIELD_CONFIG } from './PlayfieldConfig';

export type DiverterMode = 'slide' | 'subsurface';

export class RampAndSlideSystem {
  private diverterMode: DiverterMode = 'slide';
  private diverterBody!: RAPIER.RigidBody;
  private diverterMesh!: THREE.Mesh;
  private diverterMat!: THREE.MeshStandardMaterial;
  private rampGlowMat!: THREE.MeshStandardMaterial;
  private rampFlashTimer = 0;
  private lastRampEntry = 0;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly physics: PhysicsWorld
  ) {}

  public build(
    getBallByCollider: (handle: number) => RAPIER.RigidBody | undefined,
    onRampEnter?: () => void
  ): void {
    this.buildAbductionRamp(getBallByCollider, onRampEnter);
    this.buildWarpSlide();
    this.buildDiverterGate();
    this.buildSubPlayfieldChannel(getBallByCollider);
  }

  private buildSplineTroughGeometry(
    curve: THREE.CatmullRomCurve3,
    segments: number,
    halfWidth: number,
    wallHeight: number
  ): { vertices: Float32Array; indices: Uint32Array; geometry: THREE.BufferGeometry } {
    const verts: number[] = [];
    const idx: number[] = [];
    const up = new THREE.Vector3(0, 1, 0);

    for (let i = 0; i <= segments; i++) {
      const u = i / segments;
      const p = curve.getPointAt(u);
      const t = curve.getTangentAt(u).normalize();
      const side = new THREE.Vector3().crossVectors(up, t).normalize();
      if (side.lengthSq() < 0.001) side.set(1, 0, 0);
      const normal = new THREE.Vector3().crossVectors(t, side).normalize();

      const p0 = p.clone().addScaledVector(side, -halfWidth).addScaledVector(normal, wallHeight);
      const p1 = p.clone().addScaledVector(side, -halfWidth * 0.72);
      const p2 = p.clone().addScaledVector(side, halfWidth * 0.72);
      const p3 = p.clone().addScaledVector(side, halfWidth).addScaledVector(normal, wallHeight);

      verts.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, p3.x, p3.y, p3.z);
    }

    for (let i = 0; i < segments; i++) {
      const r0 = i * 4;
      const r1 = (i + 1) * 4;
      for (let j = 0; j < 3; j++) {
        const a = r0 + j;
        const b = r0 + j + 1;
        const c = r1 + j;
        const d = r1 + j + 1;
        idx.push(a, c, b, b, c, d);
      }
    }

    const vertices = new Float32Array(verts);
    const indices = new Uint32Array(idx);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
    geometry.setIndex(new THREE.BufferAttribute(indices, 1));
    geometry.computeVertexNormals();

    return { vertices, indices, geometry };
  }

  private buildAbductionRamp(
    getBallByCollider: (handle: number) => RAPIER.RigidBody | undefined,
    onRampEnter?: () => void
  ): void {
    // Elevated translucent acrylic ramp starting at (1.15, -0.02, -0.65)
    const rampPoints = [
      new THREE.Vector3(1.15, -0.02, -0.65),
      new THREE.Vector3(1.42, 0.42, -2.05),
      new THREE.Vector3(1.25, 0.88, -3.75),
      new THREE.Vector3(0.05, 1.05, -4.45),
      new THREE.Vector3(-1.45, 0.92, -3.75),
      new THREE.Vector3(-2.45, 0.74, -2.15),
    ];
    const curve = new THREE.CatmullRomCurve3(rampPoints, false, 'catmullrom', 0.45);
    const { vertices, indices, geometry } = this.buildSplineTroughGeometry(curve, 56, 0.28, 0.34);

    this.physics.createStaticTrimesh(vertices, indices, 0.15, 0.02);

    // Translucent tinted acrylic body
    const acrylicMat = new THREE.MeshStandardMaterial({
      color: 0x0b3352,
      emissive: 0x003355,
      emissiveIntensity: 0.6,
      roughness: 0.12,
      metalness: 0.25,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
    });
    const rampMesh = new THREE.Mesh(geometry, acrylicMat);
    this.scene.add(rampMesh);

    // Neon cyan edge rails along top of ramp walls
    this.rampGlowMat = new THREE.MeshStandardMaterial({
      color: PLAYFIELD_CONFIG.colors.cyan,
      emissive: PLAYFIELD_CONFIG.colors.cyan,
      emissiveIntensity: 1.9,
      roughness: 0.2,
    });

    const up = new THREE.Vector3(0, 1, 0);
    for (const sideSign of [-1, 1]) {
      const railPts: THREE.Vector3[] = [];
      for (let i = 0; i <= 40; i++) {
        const u = i / 40;
        const p = curve.getPointAt(u);
        const t = curve.getTangentAt(u).normalize();
        const side = new THREE.Vector3().crossVectors(up, t).normalize();
        const normal = new THREE.Vector3().crossVectors(t, side).normalize();
        railPts.push(p.clone().addScaledVector(side, sideSign * 0.28).addScaledVector(normal, 0.34));
      }
      const railCurve = new THREE.CatmullRomCurve3(railPts);
      const railMesh = new THREE.Mesh(new THREE.TubeGeometry(railCurve, 44, 0.028, 8, false), this.rampGlowMat);
      this.scene.add(railMesh);
    }

    // Ramp entrance booster/trigger sensor
    const { collider } = this.physics.createStaticSensorBox(0.24, 0.2, 0.22, 1.22, 0.18, -1.05, -0.2);
    this.physics.registerSensor(collider, (otherHandle, started) => {
      if (!started) return;
      const now = performance.now();
      if (now - this.lastRampEntry < 350) return;

      const ball = getBallByCollider(otherHandle);
      if (!ball) return;

      const vel = ball.linvel();
      // Only trigger when ball is heading UP the ramp (-z)
      if (vel.z < -4.0) {
        this.lastRampEntry = now;
        const speed = Math.hypot(vel.x, vel.z);
        if (speed < 15.0) {
          const boost = 15.8 / Math.max(speed, 1);
          ball.setLinvel({ x: vel.x * boost, y: vel.y + 0.8, z: vel.z * boost }, true);
        }
        this.rampFlashTimer = 0.25;
        if (onRampEnter) onRampEnter();
      }
    });
  }

  private buildWarpSlide(): void {
    // Wireform spiral slide continuing from (-2.45, 0.74, -2.15) straight into Left Inlane (x = -2.24)
    const slidePoints = [
      new THREE.Vector3(-2.45, 0.74, -2.15),
      new THREE.Vector3(-2.72, 0.62, -0.75),
      new THREE.Vector3(-2.15, 0.48, 0.75),
      new THREE.Vector3(-2.26, 0.22, 1.95),
      new THREE.Vector3(-2.24, 0.06, 2.80),
    ];
    const curve = new THREE.CatmullRomCurve3(slidePoints, false, 'catmullrom', 0.45);
    const { vertices, indices } = this.buildSplineTroughGeometry(curve, 48, 0.24, 0.3);

    // Invisible smooth physics trough
    this.physics.createStaticTrimesh(vertices, indices, 0.1, 0.015);

    // Dual chrome wireform rails
    const wireMat = new THREE.MeshStandardMaterial({
      color: 0xdbe8f5,
      metalness: 0.95,
      roughness: 0.1,
    });
    const neonTieMat = new THREE.MeshStandardMaterial({
      color: PLAYFIELD_CONFIG.colors.plasmaGreen,
      emissive: PLAYFIELD_CONFIG.colors.plasmaGreen,
      emissiveIntensity: 1.8,
    });

    const up = new THREE.Vector3(0, 1, 0);
    for (const sideSign of [-1, 1]) {
      const railPts: THREE.Vector3[] = [];
      for (let i = 0; i <= 40; i++) {
        const u = i / 40;
        const p = curve.getPointAt(u);
        const t = curve.getTangentAt(u).normalize();
        const side = new THREE.Vector3().crossVectors(up, t).normalize();
        railPts.push(p.clone().addScaledVector(side, sideSign * 0.16).addScaledVector(up, 0.08));
      }
      const railCurve = new THREE.CatmullRomCurve3(railPts);
      const railMesh = new THREE.Mesh(new THREE.TubeGeometry(railCurve, 44, 0.026, 8, false), wireMat);
      railMesh.castShadow = true;
      this.scene.add(railMesh);
    }

    // Glowing green support hoops along the wireform
    for (let i = 1; i < 8; i++) {
      const u = i / 8;
      const p = curve.getPointAt(u);
      const t = curve.getTangentAt(u).normalize();
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.018, 8, 16, Math.PI), neonTieMat);
      hoop.position.copy(p).add(new THREE.Vector3(0, 0.08, 0));
      hoop.lookAt(p.clone().add(t));
      hoop.rotateZ(Math.PI);
      this.scene.add(hoop);
    }
  }

  private buildDiverterGate(): void {
    // Positioned at the apex of Abduction Ramp to switch between Warp Slide and Sub-Playfield Channel
    const dx = -0.35;
    const dy = 1.18;
    const dz = -4.25;

    this.diverterBody = this.physics.createKinematicBox(0.04, 0.18, 0.34, dx, dy, dz, 0.3);
    this.diverterMat = new THREE.MeshStandardMaterial({
      color: PLAYFIELD_CONFIG.colors.cyan,
      emissive: PLAYFIELD_CONFIG.colors.cyan,
      emissiveIntensity: 2.0,
      metalness: 0.6,
      roughness: 0.2,
    });
    this.diverterMesh = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.68), this.diverterMat);
    this.diverterMesh.position.set(dx, dy, dz);
    this.scene.add(this.diverterMesh);

    this.applyDiverterMode();
  }

  public toggleDiverter(): DiverterMode {
    this.diverterMode = this.diverterMode === 'slide' ? 'subsurface' : 'slide';
    this.applyDiverterMode();
    return this.diverterMode;
  }

  public getDiverterMode(): DiverterMode {
    return this.diverterMode;
  }

  private applyDiverterMode(): void {
    const isSub = this.diverterMode === 'subsurface';
    const angle = isSub ? 0.55 : -0.65;
    const half = angle * 0.5;
    this.diverterBody.setNextKinematicRotation({ x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) });
    this.diverterMesh.rotation.y = angle;

    const color = isSub ? PLAYFIELD_CONFIG.colors.magenta : PLAYFIELD_CONFIG.colors.cyan;
    this.diverterMat.color.setHex(color);
    this.diverterMat.emissive.setHex(color);
  }

  private buildSubPlayfieldChannel(
    getBallByCollider: (handle: number) => RAPIER.RigidBody | undefined
  ): void {
    // Illuminated sub-surface return channel exiting straight into the Right Inlane (x = 1.72, z = 2.85)
    const subPoints = [
      new THREE.Vector3(-0.24, -0.26, -2.0),
      new THREE.Vector3(-0.24, -0.26, 0.0),
      new THREE.Vector3(0.95, -0.20, 1.35),
      new THREE.Vector3(1.68, -0.02, 2.15),
      new THREE.Vector3(1.72, 0.02, 2.85),
    ];
    const curve = new THREE.CatmullRomCurve3(subPoints, false, 'catmullrom', 0.4);
    const { vertices, indices, geometry } = this.buildSplineTroughGeometry(curve, 32, 0.26, 0.24);
    this.physics.createStaticTrimesh(vertices, indices, 0.15, 0.02);

    const tunnelMat = new THREE.MeshStandardMaterial({
      color: 0x260836,
      emissive: PLAYFIELD_CONFIG.colors.magenta,
      emissiveIntensity: 0.75,
      roughness: 0.2,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    });
    const tunnelMesh = new THREE.Mesh(geometry, tunnelMat);
    this.scene.add(tunnelMesh);

    // Diverter drop sensor: when diverterMode === 'subsurface', warp ball into sub-playfield tunnel
    const { collider } = this.physics.createStaticSensorBox(0.24, 0.2, 0.24, -0.35, 1.12, -4.1);
    let lastDrop = 0;
    this.physics.registerSensor(collider, (otherHandle, started) => {
      if (!started || this.diverterMode !== 'subsurface') return;
      const now = performance.now();
      if (now - lastDrop < 600) return;

      const ball = getBallByCollider(otherHandle);
      if (!ball) return;

      lastDrop = now;
      ball.setTranslation({ x: -0.24, y: -0.1, z: -1.9 }, true);
      ball.setLinvel({ x: 0, y: 0, z: 14.5 }, true);
    });
  }

  public update(dt: number): void {
    if (this.rampFlashTimer > 0) {
      this.rampFlashTimer = Math.max(0, this.rampFlashTimer - dt);
      this.rampGlowMat.emissiveIntensity = 1.9 + (this.rampFlashTimer / 0.25) * 3.0;
    }
  }
}
