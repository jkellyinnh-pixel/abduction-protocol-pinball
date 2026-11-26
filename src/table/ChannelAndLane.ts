import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { PhysicsWorld } from '../engine/PhysicsWorld';
import { PLAYFIELD_CONFIG } from './PlayfieldConfig';

interface RolloverLane {
  letter: string;
  lit: boolean;
  mat: THREE.MeshStandardMaterial;
  lastTrigger: number;
}

interface OneWayGate {
  blockerCollider: RAPIER.Collider;
  flapMesh: THREE.Mesh;
  openTimer: number;
}

export class ChannelAndLaneSystem {
  private readonly lanes: RolloverLane[] = [];
  private readonly gates: OneWayGate[] = [];
  private bonusMultiplier = 1;

  private kickbackArmed = true;
  private kickbackMesh!: THREE.Mesh;
  private kickbackMat!: THREE.MeshStandardMaterial;
  private lastKickbackFire = 0;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly physics: PhysicsWorld
  ) {}

  public build(
    getBallByCollider: (handle: number) => RAPIER.RigidBody | undefined,
    onMultiplierChange?: (mult: number) => void,
    onKickbackFire?: () => void
  ): void {
    this.buildTopUfoRollovers(getBallByCollider, onMultiplierChange);
    this.buildOrbitChannelsAndGates(getBallByCollider);
    this.buildLeftOutlaneKickback(getBallByCollider, onKickbackFire);
  }

  private buildTopUfoRollovers(
    getBallByCollider: (handle: number) => RAPIER.RigidBody | undefined,
    onMultiplierChange?: (mult: number) => void
  ): void {
    const laneXs = [-0.95, -0.25, 0.45];
    const letters = ['U', 'F', 'O'];
    const laneZ = -4.65;

    const dividerMat = new THREE.MeshStandardMaterial({
      color: 0x3b4d70,
      metalness: 0.9,
      roughness: 0.2,
    });

    // 4 divider walls forming 3 lanes
    const dividerXs = [-1.3, -0.6, 0.1, 0.8];
    for (const dx of dividerXs) {
      this.physics.createStaticBox(0.045, 0.2, 0.48, dx, 0.2, laneZ, 0.4, 0.05);
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.4, 0.96), dividerMat);
      wall.position.set(dx, 0.2, laneZ);
      wall.castShadow = true;
      this.scene.add(wall);
    }

    laneXs.forEach((lx, idx) => {
      const mat = new THREE.MeshStandardMaterial({
        color: PLAYFIELD_CONFIG.colors.plasmaGreen,
        emissive: PLAYFIELD_CONFIG.colors.plasmaGreen,
        emissiveIntensity: 0.35,
        roughness: 0.25,
      });

      const pad = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.02, 0.56), mat);
      pad.position.set(lx, 0.015, laneZ);
      this.scene.add(pad);

      const lane: RolloverLane = {
        letter: letters[idx],
        lit: false,
        mat,
        lastTrigger: 0,
      };
      this.lanes.push(lane);

      const { collider } = this.physics.createStaticSensorBox(0.22, 0.2, 0.28, lx, 0.2, laneZ);
      this.physics.registerSensor(collider, (otherHandle, started) => {
        if (!started) return;
        const now = performance.now();
        if (now - lane.lastTrigger < 250) return;
        if (!getBallByCollider(otherHandle)) return;

        lane.lastTrigger = now;
        lane.lit = true;
        this.syncLaneLights();

        if (this.lanes.every((l) => l.lit)) {
          for (const l of this.lanes) l.lit = false;
          this.bonusMultiplier = Math.min(10, this.bonusMultiplier === 1 ? 2 : this.bonusMultiplier + 2);
          this.syncLaneLights();
          if (onMultiplierChange) onMultiplierChange(this.bonusMultiplier);
        }
      });
    });

    this.syncLaneLights();
  }

  public cycleRollovers(direction: 'left' | 'right'): void {
    if (this.lanes.length < 2) return;
    const states = this.lanes.map((l) => l.lit);
    if (direction === 'right') {
      const last = states.pop()!;
      states.unshift(last);
    } else {
      const first = states.shift()!;
      states.push(first);
    }
    this.lanes.forEach((l, i) => {
      l.lit = states[i];
    });
    this.syncLaneLights();
  }

  private syncLaneLights(): void {
    for (const l of this.lanes) {
      l.mat.emissiveIntensity = l.lit ? 2.8 : 0.25;
      l.mat.color.setHex(l.lit ? PLAYFIELD_CONFIG.colors.plasmaGreen : 0x163820);
    }
  }

  public getBonusMultiplier(): number {
    return this.bonusMultiplier;
  }

  public resetMultiplier(): void {
    this.bonusMultiplier = 1;
    for (const l of this.lanes) l.lit = false;
    this.syncLaneLights();
  }

  private buildOrbitChannelsAndGates(
    getBallByCollider: (handle: number) => RAPIER.RigidBody | undefined
  ): void {
    const channelMat = new THREE.MeshStandardMaterial({
      color: 0x26385a,
      metalness: 0.85,
      roughness: 0.2,
    });

    // Left outer orbit inner guide wall (creates clean channel along x = -3.10..-2.34)
    this.physics.createStaticBox(0.06, 0.22, 1.05, -2.32, 0.22, -2.6, 0.4, 0.05);
    const leftOrbitWall = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.44, 2.1), channelMat);
    leftOrbitWall.position.set(-2.32, 0.22, -2.6);
    leftOrbitWall.castShadow = true;
    this.scene.add(leftOrbitWall);

    // Right inner orbit guide wall (creates channel along x = 1.88..2.62)
    this.physics.createStaticBox(0.06, 0.22, 1.0, 1.86, 0.22, -2.55, 0.4, 0.05);
    const rightOrbitWall = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.44, 2.0), channelMat);
    rightOrbitWall.position.set(1.86, 0.22, -2.55);
    rightOrbitWall.castShadow = true;
    this.scene.add(rightOrbitWall);

    // 1. Plunger Exit One-Way Gate (allows ball UP out of plunger lane at z = -3.65, blocks reentry)
    this.createOneWayGate(2.86, -3.65, 0.44, -1, getBallByCollider);
  }

  private createOneWayGate(
    x: number,
    z: number,
    width: number,
    allowedVzSign: -1 | 1,
    getBallByCollider: (handle: number) => RAPIER.RigidBody | undefined
  ): void {
    const bodyDesc = RAPIER.RigidBodyDesc.fixed().setTranslation(x, 0.24, z);
    const body = this.physics.world.createRigidBody(bodyDesc);
    const blockerCollider = this.physics.world.createCollider(
      RAPIER.ColliderDesc.cuboid(width * 0.48, 0.22, 0.04).setRestitution(0.3),
      body
    );

    // Approach sensor on the allowed entry side (deep enough for high-speed CCD balls)
    const approachZ = z - allowedVzSign * 0.42;
    const { collider: approachSensor } = this.physics.createStaticSensorBox(width * 0.5, 0.22, 0.38, x, 0.22, approachZ);

    const flapMat = new THREE.MeshStandardMaterial({
      color: PLAYFIELD_CONFIG.colors.amber,
      emissive: PLAYFIELD_CONFIG.colors.amber,
      emissiveIntensity: 0.9,
      metalness: 0.7,
      roughness: 0.2,
      transparent: true,
      opacity: 0.85,
    });
    const flapMesh = new THREE.Mesh(new THREE.BoxGeometry(width * 0.88, 0.28, 0.03), flapMat);
    flapMesh.position.set(x, 0.26, z);
    this.scene.add(flapMesh);

    const gate: OneWayGate = { blockerCollider, flapMesh, openTimer: 0 };
    this.gates.push(gate);

    this.physics.registerSensor(approachSensor, (otherHandle, started) => {
      if (!started) return;
      const ball = getBallByCollider(otherHandle);
      if (!ball) return;
      const vz = ball.linvel().z;
      if (Math.sign(vz) === allowedVzSign) {
        gate.openTimer = 0.35;
        gate.blockerCollider.setEnabled(false);
      }
    });
  }

  private buildLeftOutlaneKickback(
    getBallByCollider: (handle: number) => RAPIER.RigidBody | undefined,
    onKickbackFire?: () => void
  ): void {
    const kx = -2.78;
    const kz = 4.1;

    this.kickbackMat = new THREE.MeshStandardMaterial({
      color: PLAYFIELD_CONFIG.colors.cyan,
      emissive: PLAYFIELD_CONFIG.colors.cyan,
      emissiveIntensity: 2.5,
      transparent: true,
      opacity: 0.85,
    });
    this.kickbackMesh = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.06), this.kickbackMat);
    this.kickbackMesh.position.set(kx, 0.18, kz);
    this.scene.add(this.kickbackMesh);

    const { collider } = this.physics.createStaticSensorBox(0.28, 0.22, 0.18, kx, 0.2, kz);
    this.physics.registerSensor(collider, (otherHandle, started) => {
      if (!started || !this.kickbackArmed) return;
      const now = performance.now();
      if (now - this.lastKickbackFire < 400) return;

      const ball = getBallByCollider(otherHandle);
      if (!ball) return;

      this.lastKickbackFire = now;
      this.kickbackArmed = false;
      this.syncKickbackVisual();
      ball.setLinvel({ x: 2.0, y: 0, z: -18.0 }, true);
      if (onKickbackFire) onKickbackFire();
    });
  }

  public armKickback(): void {
    this.kickbackArmed = true;
    this.syncKickbackVisual();
  }

  public isKickbackArmed(): boolean {
    return this.kickbackArmed;
  }

  private syncKickbackVisual(): void {
    this.kickbackMesh.visible = this.kickbackArmed;
    this.kickbackMat.emissiveIntensity = this.kickbackArmed ? 2.5 : 0;
  }

  public update(dt: number): void {
    for (const g of this.gates) {
      if (g.openTimer > 0) {
        g.openTimer = Math.max(0, g.openTimer - dt);
        g.flapMesh.rotation.x = -0.9;
        if (g.openTimer === 0) {
          g.blockerCollider.setEnabled(true);
        }
      } else {
        g.flapMesh.rotation.x = THREE.MathUtils.lerp(g.flapMesh.rotation.x, 0, 1 - Math.exp(-12 * dt));
      }
    }
  }
}
