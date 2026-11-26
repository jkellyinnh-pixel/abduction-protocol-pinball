import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { PhysicsWorld } from '../engine/PhysicsWorld';
import { PLAYFIELD_CONFIG } from './PlayfieldConfig';

export type FlipperSide = 'left' | 'right';

export interface FlipperConfig {
  id: string;
  side: FlipperSide;
  pivotX: number;
  pivotZ: number;
  length: number;
  baseRadius?: number;
  tipRadius?: number;
  restDeg?: number;
  activeDeg?: number;
  color?: number;
}

interface FlipperInstance {
  config: FlipperConfig;
  body: RAPIER.RigidBody;
  meshGroup: THREE.Group;
  currentAngle: number;
  restAngle: number;
  activeAngle: number;
  dir: number;
}

export class FlipperSystem {
  private readonly flippers: FlipperInstance[] = [];
  private leftPressed = false;
  private rightPressed = false;
  private tilted = false;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly physics: PhysicsWorld
  ) {}

  public addFlipper(cfg: FlipperConfig): void {
    const dir = cfg.side === 'left' ? 1 : -1;
    const baseR = cfg.baseRadius ?? 0.11;
    const tipR = cfg.tipRadius ?? 0.065;
    const restRad = ((cfg.restDeg ?? 28) * Math.PI) / 180;
    const activeRad = ((cfg.activeDeg ?? 31) * Math.PI) / 180;

    // Left (+X local): negative angle points down-right (+Z), positive points up-right (-Z)
    // Right (-X local): positive angle points down-left (+Z), negative points up-left (-Z)
    const restAngle = cfg.side === 'left' ? -restRad : restRad;
    const activeAngle = cfg.side === 'left' ? activeRad : -activeRad;

    const bodyDesc = RAPIER.RigidBodyDesc.kinematicPositionBased()
      .setTranslation(cfg.pivotX, 0.2, cfg.pivotZ)
      .setRotation({
        x: 0,
        y: Math.sin(restAngle * 0.5),
        z: 0,
        w: Math.cos(restAngle * 0.5),
      });
    const body = this.physics.world.createRigidBody(bodyDesc);

    // Compound collider: pivot cylinder + connecting bar + tip cylinder
    const halfH = 0.2;
    this.physics.world.createCollider(
      RAPIER.ColliderDesc.cylinder(halfH, baseR)
        .setTranslation(0, 0, 0)
        .setRestitution(0.25)
        .setFriction(0.12),
      body
    );

    this.physics.world.createCollider(
      RAPIER.ColliderDesc.cuboid(cfg.length * 0.5, halfH, (baseR + tipR) * 0.44)
        .setTranslation(dir * cfg.length * 0.5, 0, 0)
        .setRestitution(0.25)
        .setFriction(0.12),
      body
    );

    this.physics.world.createCollider(
      RAPIER.ColliderDesc.cylinder(halfH, tipR)
        .setTranslation(dir * cfg.length, 0, 0)
        .setRestitution(0.25)
        .setFriction(0.12),
      body
    );

    // Visual tapered alien flipper mesh
    const meshGroup = new THREE.Group();
    meshGroup.position.set(cfg.pivotX, 0.2, cfg.pivotZ);
    meshGroup.rotation.y = restAngle;

    const shape = new THREE.Shape();
    shape.absarc(0, 0, baseR, Math.PI * 0.5, Math.PI * 1.5, false);
    shape.lineTo(cfg.length, -tipR);
    shape.absarc(cfg.length, 0, tipR, -Math.PI * 0.5, Math.PI * 0.5, false);
    shape.lineTo(0, baseR);

    const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.28,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.02,
      bevelSegments: 2,
    });
    extrudeGeo.rotateX(Math.PI / 2);
    extrudeGeo.translate(0, 0.14, 0);
    if (dir === -1) {
      extrudeGeo.scale(-1, 1, 1);
    }

    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x162238,
      metalness: 0.85,
      roughness: 0.2,
    });
    const flipperMesh = new THREE.Mesh(extrudeGeo, bodyMat);
    flipperMesh.castShadow = true;
    flipperMesh.receiveShadow = true;
    meshGroup.add(flipperMesh);

    const accentColor =
      cfg.color ??
      (cfg.side === 'left' ? PLAYFIELD_CONFIG.colors.cyan : PLAYFIELD_CONFIG.colors.magenta);

    const stripGeo = new THREE.BoxGeometry(cfg.length * 0.84, 0.06, 0.04);
    const stripMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      emissive: accentColor,
      emissiveIntensity: 2.0,
    });
    const strip = new THREE.Mesh(stripGeo, stripMat);
    strip.position.set(dir * cfg.length * 0.5, 0.16, 0);
    meshGroup.add(strip);

    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(baseR * 0.55, baseR * 0.55, 0.34, 16),
      stripMat
    );
    meshGroup.add(cap);

    this.scene.add(meshGroup);

    this.flippers.push({
      config: cfg,
      body,
      meshGroup,
      currentAngle: restAngle,
      restAngle,
      activeAngle,
      dir,
    });
  }

  public setInputs(left: boolean, right: boolean): void {
    this.leftPressed = left;
    this.rightPressed = right;
  }

  public setTilted(tilted: boolean): void {
    this.tilted = tilted;
  }

  public stepPhysics(subDt: number): void {
    const upSpeed = 26.0;
    const downSpeed = 16.0;

    for (const f of this.flippers) {
      const pressed = !this.tilted && (f.config.side === 'left' ? this.leftPressed : this.rightPressed);
      const target = pressed ? f.activeAngle : f.restAngle;
      const diff = target - f.currentAngle;

      if (Math.abs(diff) > 0.0005) {
        const speed = pressed ? upSpeed : downSpeed;
        const maxStep = speed * subDt;
        if (Math.abs(diff) <= maxStep) {
          f.currentAngle = target;
        } else {
          f.currentAngle += Math.sign(diff) * maxStep;
        }
      }

      const half = f.currentAngle * 0.5;
      f.body.setNextKinematicRotation({
        x: 0,
        y: Math.sin(half),
        z: 0,
        w: Math.cos(half),
      });
    }
  }

  public syncVisuals(): void {
    for (const f of this.flippers) {
      f.meshGroup.rotation.y = f.currentAngle;
    }
  }
}
