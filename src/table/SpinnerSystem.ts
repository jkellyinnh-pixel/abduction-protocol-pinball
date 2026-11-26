import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { PhysicsWorld } from '../engine/PhysicsWorld';
import { PLAYFIELD_CONFIG } from './PlayfieldConfig';

export interface SpinnerSpec {
  id: string;
  x: number;
  z: number;
  width: number;
  color: number;
}

interface SpinnerInstance {
  spec: SpinnerSpec;
  bladeGroup: THREE.Group;
  bladeMat: THREE.MeshStandardMaterial;
  angle: number;
  angularVelocity: number;
  accumulatedHalfTurns: number;
  flashTimer: number;
  lastTriggerTime: number;
}

export class SpinnerSystem {
  private readonly spinners: SpinnerInstance[] = [];
  private totalTicks = 0;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly physics: PhysicsWorld
  ) {}

  public build(
    getBallByCollider: (handle: number) => RAPIER.RigidBody | undefined,
    onSpinnerTick?: (id: string, totalTicks: number) => void
  ): void {
    const specs: SpinnerSpec[] = [
      { id: 'wormhole-spinner', x: -2.72, z: -1.95, width: 0.5, color: PLAYFIELD_CONFIG.colors.cyan },
      { id: 'ion-gate-spinner', x: 2.24, z: -2.1, width: 0.46, color: PLAYFIELD_CONFIG.colors.magenta },
    ];

    for (const spec of specs) {
      this.createSpinner(spec, getBallByCollider, onSpinnerTick);
    }
  }

  private createSpinner(
    spec: SpinnerSpec,
    getBallByCollider: (handle: number) => RAPIER.RigidBody | undefined,
    onSpinnerTick?: (id: string, totalTicks: number) => void
  ): void {
    const group = new THREE.Group();
    group.position.set(spec.x, 0, spec.z);

    const postMat = new THREE.MeshStandardMaterial({
      color: 0x3b4d70,
      metalness: 0.9,
      roughness: 0.2,
    });

    const halfW = spec.width * 0.5;
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.52, 12), postMat);
      post.position.set(side * (halfW + 0.04), 0.26, 0);
      group.add(post);
    }

    // Overhead axle rod
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, spec.width + 0.1, 10), postMat);
    axle.rotation.z = Math.PI / 2;
    axle.position.y = 0.44;
    group.add(axle);

    // Spinning blade pivoted at axle (y = 0.44)
    const bladeGroup = new THREE.Group();
    bladeGroup.position.y = 0.44;

    const bladeMat = new THREE.MeshStandardMaterial({
      color: spec.color,
      emissive: spec.color,
      emissiveIntensity: 1.6,
      metalness: 0.5,
      roughness: 0.2,
    });
    const bladeMesh = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.86, 0.28, 0.025), bladeMat);
    bladeMesh.position.y = -0.14;
    bladeGroup.add(bladeMesh);

    group.add(bladeGroup);
    this.scene.add(group);

    // Thin sensor across gate opening
    const { collider } = this.physics.createStaticSensorBox(halfW, 0.22, 0.08, spec.x, 0.22, spec.z);

    const instance: SpinnerInstance = {
      spec,
      bladeGroup,
      bladeMat,
      angle: 0,
      angularVelocity: 0,
      accumulatedHalfTurns: 0,
      flashTimer: 0,
      lastTriggerTime: 0,
    };
    this.spinners.push(instance);

    this.physics.registerSensor(collider, (otherHandle, started) => {
      if (!started) return;
      const now = performance.now();
      if (now - instance.lastTriggerTime < 90) return;

      const ball = getBallByCollider(otherHandle);
      if (!ball) return;

      instance.lastTriggerTime = now;
      const vel = ball.linvel();
      const speed = Math.hypot(vel.x, vel.z);
      const dir = vel.z >= 0 ? 1 : -1;
      const spinImpulse = Math.min(85, Math.max(14, speed * 3.8)) * dir;
      instance.angularVelocity = spinImpulse;
      instance.flashTimer = 0.18;
    });

    // Store callback on instance via closure in update
    (instance as SpinnerInstance & { onTick?: () => void }).onTick = () => {
      this.totalTicks++;
      instance.flashTimer = 0.1;
      if (onSpinnerTick) onSpinnerTick(spec.id, this.totalTicks);
    };
  }

  public getTotalTicks(): number {
    return this.totalTicks;
  }

  public update(dt: number): void {
    for (const s of this.spinners) {
      if (Math.abs(s.angularVelocity) > 0.1) {
        const deltaAngle = s.angularVelocity * dt;
        s.angle += deltaAngle;
        s.accumulatedHalfTurns += Math.abs(deltaAngle) / Math.PI;

        while (s.accumulatedHalfTurns >= 1) {
          s.accumulatedHalfTurns -= 1;
          const cb = (s as SpinnerInstance & { onTick?: () => void }).onTick;
          if (cb) cb();
        }

        // Exponential bearing friction
        s.angularVelocity *= Math.exp(-1.85 * dt);
      } else {
        // Settle blade vertically
        s.angularVelocity = 0;
        s.angle = THREE.MathUtils.lerp(s.angle, Math.round(s.angle / Math.PI) * Math.PI, 1 - Math.exp(-10 * dt));
      }

      s.bladeGroup.rotation.x = s.angle;

      if (s.flashTimer > 0) {
        s.flashTimer = Math.max(0, s.flashTimer - dt);
        s.bladeMat.emissiveIntensity = 1.6 + (s.flashTimer / 0.18) * 3.0;
      }
    }
  }
}
