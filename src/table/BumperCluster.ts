import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { PhysicsWorld } from '../engine/PhysicsWorld';
import { PLAYFIELD_CONFIG } from './PlayfieldConfig';

export interface BumperSpec {
  id: string;
  x: number;
  z: number;
  color: number;
  kickSpeed?: number;
}

interface BumperInstance {
  spec: BumperSpec;
  skirtMesh: THREE.Mesh;
  domeMat: THREE.MeshStandardMaterial;
  ringMat: THREE.MeshStandardMaterial;
  light: THREE.PointLight;
  flashTimer: number;
  lastHitTime: number;
}

export class BumperCluster {
  private readonly bumpers: BumperInstance[] = [];

  constructor(
    private readonly scene: THREE.Scene,
    private readonly physics: PhysicsWorld
  ) {}

  public build(
    getBallByCollider: (handle: number) => RAPIER.RigidBody | undefined,
    onBumperHit?: (id: string) => void
  ): void {
    const specs: BumperSpec[] = [
      // Upper reactor cluster
      { id: 'pod-top-left', x: -1.15, z: -2.45, color: PLAYFIELD_CONFIG.colors.cyan, kickSpeed: 14.5 },
      { id: 'pod-top-right', x: 0.65, z: -2.45, color: PLAYFIELD_CONFIG.colors.magenta, kickSpeed: 14.5 },
      { id: 'pod-mid-lower', x: -0.25, z: -1.35, color: PLAYFIELD_CONFIG.colors.plasmaGreen, kickSpeed: 14.0 },
      { id: 'pod-mid-upper', x: -0.25, z: -3.45, color: PLAYFIELD_CONFIG.colors.amber, kickSpeed: 14.0 },
      // Mid-lower cluster near main flippers (shifted left to keep Abduction Ramp shot lane clear)
      { id: 'pod-flipper-left', x: -1.45, z: 1.85, color: PLAYFIELD_CONFIG.colors.cyan, kickSpeed: 14.0 },
      { id: 'pod-flipper-right', x: -0.25, z: 1.70, color: PLAYFIELD_CONFIG.colors.magenta, kickSpeed: 14.0 },
      { id: 'pod-flipper-center', x: -0.85, z: 2.75, color: PLAYFIELD_CONFIG.colors.plasmaGreen, kickSpeed: 13.5 },
    ];

    for (const spec of specs) {
      this.createBumper(spec, getBallByCollider, onBumperHit);
    }
  }

  private createBumper(
    spec: BumperSpec,
    getBallByCollider: (handle: number) => RAPIER.RigidBody | undefined,
    onBumperHit?: (id: string) => void
  ): void {
    const coreRadius = 0.27;
    const sensorRadius = 0.34;

    // Solid inner core
    this.physics.createStaticCylinder(0.28, coreRadius, spec.x, 0.28, spec.z, 0.7);
    // Trigger sensor ring
    const { collider } = this.physics.createStaticSensorCylinder(0.26, sensorRadius, spec.x, 0.26, spec.z);

    // Visual Alien Plasma Pod
    const group = new THREE.Group();
    group.position.set(spec.x, 0, spec.z);

    const baseMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.31, 0.22, 24),
      new THREE.MeshStandardMaterial({
        color: 0x10182b,
        metalness: 0.85,
        roughness: 0.22,
      })
    );
    baseMesh.position.y = 0.11;
    baseMesh.castShadow = true;
    group.add(baseMesh);

    // Recoil skirt ring
    const skirtMat = new THREE.MeshStandardMaterial({
      color: 0xdbe8f5,
      metalness: 0.9,
      roughness: 0.18,
    });
    const skirtMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.25, 0.1, 24), skirtMat);
    skirtMesh.position.y = 0.26;
    skirtMesh.castShadow = true;
    group.add(skirtMesh);

    // Glowing plasma dome
    const domeMat = new THREE.MeshStandardMaterial({
      color: spec.color,
      emissive: spec.color,
      emissiveIntensity: 1.5,
      roughness: 0.15,
      metalness: 0.2,
      transparent: true,
      opacity: 0.9,
    });
    const domeMesh = new THREE.Mesh(new THREE.SphereGeometry(0.24, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.6), domeMat);
    domeMesh.position.y = 0.32;
    group.add(domeMesh);

    // Neon halo ring
    const ringMat = new THREE.MeshStandardMaterial({
      color: spec.color,
      emissive: spec.color,
      emissiveIntensity: 2.2,
    });
    const ringMesh = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.038, 12, 28), ringMat);
    ringMesh.rotation.x = Math.PI / 2;
    ringMesh.position.y = 0.36;
    group.add(ringMesh);

    // Dynamic hit light
    const light = new THREE.PointLight(spec.color, 0.8, 3.2, 1.8);
    light.position.y = 0.65;
    group.add(light);

    this.scene.add(group);

    const instance: BumperInstance = {
      spec,
      skirtMesh,
      domeMat,
      ringMat,
      light,
      flashTimer: 0,
      lastHitTime: 0,
    };
    this.bumpers.push(instance);

    this.physics.registerSensor(collider, (otherHandle, started) => {
      if (!started) return;
      const now = performance.now();
      if (now - instance.lastHitTime < 55) return;

      const ball = getBallByCollider(otherHandle);
      if (!ball) return;

      instance.lastHitTime = now;
      const pos = ball.translation();
      let dx = pos.x - spec.x;
      let dz = pos.z - spec.z;
      const dist = Math.hypot(dx, dz) || 0.001;
      dx /= dist;
      dz /= dist;

      const kick = spec.kickSpeed ?? 18.0;
      ball.setLinvel({ x: dx * kick, y: 0, z: dz * kick }, true);

      instance.flashTimer = 0.16;
      if (onBumperHit) onBumperHit(spec.id);
    });
  }

  public update(dt: number): void {
    for (const b of this.bumpers) {
      if (b.flashTimer > 0) {
        b.flashTimer = Math.max(0, b.flashTimer - dt);
        const t = b.flashTimer / 0.16;
        b.skirtMesh.position.y = 0.26 - t * 0.09;
        b.skirtMesh.scale.set(1 + t * 0.12, 1, 1 + t * 0.12);
        b.domeMat.emissiveIntensity = 1.5 + t * 3.2;
        b.ringMat.emissiveIntensity = 2.2 + t * 3.5;
        b.light.intensity = 0.8 + t * 6.5;
      } else {
        b.skirtMesh.position.y = 0.26;
        b.skirtMesh.scale.set(1, 1, 1);
      }
    }
  }
}
