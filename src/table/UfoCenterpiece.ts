import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { PhysicsWorld } from '../engine/PhysicsWorld';
import { PLAYFIELD_CONFIG } from './PlayfieldConfig';
import { createTractorBeamMaterial } from '../engine/AssetFactory';

export class UfoCenterpiece {
  private readonly saucerGroup = new THREE.Group();
  private readonly rimLeds: THREE.Mesh[] = [];
  private readonly beamMat: THREE.ShaderMaterial;
  private coreRingMat!: THREE.MeshStandardMaterial;
  private ufoLight!: THREE.PointLight;

  private elapsed = 0;
  private pulseTimer = 0;
  private lastHit = 0;
  private lockedBallsVisualCount = 0;
  private readonly lockOrbs: THREE.Mesh[] = [];

  private readonly centerX = -0.24;
  private readonly centerZ = -0.35;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly physics: PhysicsWorld
  ) {
    this.beamMat = createTractorBeamMaterial();
  }

  public build(
    getBallByCollider: (handle: number) => RAPIER.RigidBody | undefined,
    onUfoHit?: () => void
  ): void {
    // 1. Hovering 3D Flying Saucer (LatheGeometry hull + dome + 12 rotating rim LEDs)
    this.saucerGroup.position.set(this.centerX, 1.72, this.centerZ);

    const hullProfile = [
      new THREE.Vector2(0.0, -0.14),
      new THREE.Vector2(0.42, -0.11),
      new THREE.Vector2(0.92, -0.02),
      new THREE.Vector2(0.96, 0.03),
      new THREE.Vector2(0.55, 0.14),
      new THREE.Vector2(0.0, 0.16),
    ];
    const hullGeo = new THREE.LatheGeometry(hullProfile, 36);
    const hullMat = new THREE.MeshStandardMaterial({
      color: 0x2a3b5c,
      metalness: 0.92,
      roughness: 0.14,
      envMapIntensity: 1.5,
    });
    const hullMesh = new THREE.Mesh(hullGeo, hullMat);
    hullMesh.castShadow = true;
    this.saucerGroup.add(hullMesh);

    // Glowing cockpit dome
    const domeMat = new THREE.MeshStandardMaterial({
      color: PLAYFIELD_CONFIG.colors.cyan,
      emissive: PLAYFIELD_CONFIG.colors.cyan,
      emissiveIntensity: 1.6,
      roughness: 0.1,
      transparent: true,
      opacity: 0.85,
    });
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.38, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.52),
      domeMat
    );
    dome.position.y = 0.12;
    this.saucerGroup.add(dome);

    // 12 rotating rim LEDs
    const ledGeo = new THREE.SphereGeometry(0.045, 10, 10);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const color = i % 2 === 0 ? PLAYFIELD_CONFIG.colors.plasmaGreen : PLAYFIELD_CONFIG.colors.magenta;
      const ledMat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 2.2,
      });
      const led = new THREE.Mesh(ledGeo, ledMat);
      led.position.set(Math.cos(a) * 0.9, 0.01, Math.sin(a) * 0.9);
      this.saucerGroup.add(led);
      this.rimLeds.push(led);
    }

    this.ufoLight = new THREE.PointLight(PLAYFIELD_CONFIG.colors.plasmaGreen, 3.2, 6.5, 1.6);
    this.ufoLight.position.set(0, -0.35, 0);
    this.saucerGroup.add(this.ufoLight);

    this.scene.add(this.saucerGroup);

    // 2. Volumetric-style Tractor Beam Cone Shader
    const beamCone = new THREE.Mesh(new THREE.ConeGeometry(0.76, 1.72, 32, 1, true), this.beamMat);
    beamCone.position.set(this.centerX, 0.86, this.centerZ);
    this.scene.add(beamCone);

    // 3. Playfield Tractor Core Target (small glowing bash post under the beam)
    this.physics.createStaticCylinder(0.24, 0.2, this.centerX, 0.24, this.centerZ, 0.95);
    const { collider } = this.physics.createStaticSensorCylinder(0.24, 0.28, this.centerX, 0.24, this.centerZ);

    this.coreRingMat = new THREE.MeshStandardMaterial({
      color: PLAYFIELD_CONFIG.colors.plasmaGreen,
      emissive: PLAYFIELD_CONFIG.colors.plasmaGreen,
      emissiveIntensity: 2.0,
    });
    const coreRing = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.04, 12, 24), this.coreRingMat);
    coreRing.rotation.x = Math.PI / 2;
    coreRing.position.set(this.centerX, 0.06, this.centerZ);
    this.scene.add(coreRing);

    // Orbiting energy orbs representing locked balls (up to 3)
    const orbGeo = new THREE.SphereGeometry(0.08, 16, 16);
    const orbMat = new THREE.MeshStandardMaterial({
      color: PLAYFIELD_CONFIG.colors.cyan,
      emissive: PLAYFIELD_CONFIG.colors.cyan,
      emissiveIntensity: 2.6,
    });
    for (let i = 0; i < 3; i++) {
      const orb = new THREE.Mesh(orbGeo, orbMat);
      orb.visible = false;
      this.scene.add(orb);
      this.lockOrbs.push(orb);
    }

    this.physics.registerSensor(collider, (otherHandle, started) => {
      if (!started) return;
      const now = performance.now();
      if (now - this.lastHit < 120) return;

      const ball = getBallByCollider(otherHandle);
      if (!ball) return;

      this.lastHit = now;
      const pos = ball.translation();
      let dx = pos.x - this.centerX;
      let dz = pos.z - this.centerZ;
      const dist = Math.hypot(dx, dz) || 0.001;
      dx /= dist;
      dz /= dist;
      ball.setLinvel({ x: dx * 15.5, y: 0, z: dz * 15.5 }, true);

      this.pulseTimer = 0.28;
      if (onUfoHit) onUfoHit();
    });
  }

  public setLockedBallsVisual(count: number): void {
    this.lockedBallsVisualCount = Math.max(0, Math.min(3, count));
    this.lockOrbs.forEach((orb, idx) => {
      orb.visible = idx < this.lockedBallsVisualCount;
    });
  }

  public getPosition(): { x: number; z: number } {
    return { x: this.centerX, z: this.centerZ };
  }

  public update(dt: number): void {
    this.elapsed += dt;
    this.saucerGroup.rotation.y += dt * 1.1;
    this.saucerGroup.position.y = 1.72 + Math.sin(this.elapsed * 2.4) * 0.06;

    this.beamMat.uniforms.uTime.value = this.elapsed;

    if (this.pulseTimer > 0) {
      this.pulseTimer = Math.max(0, this.pulseTimer - dt);
      const t = this.pulseTimer / 0.28;
      this.beamMat.uniforms.uPulse.value = t;
      this.coreRingMat.emissiveIntensity = 2.0 + t * 3.5;
      this.ufoLight.intensity = 3.2 + t * 6.0;
    } else {
      this.beamMat.uniforms.uPulse.value = 0;
      this.coreRingMat.emissiveIntensity = 2.0;
      this.ufoLight.intensity = 3.2;
    }

    for (let i = 0; i < this.lockedBallsVisualCount; i++) {
      const angle = this.elapsed * 3.2 + (i * Math.PI * 2) / Math.max(1, this.lockedBallsVisualCount);
      this.lockOrbs[i].position.set(
        this.centerX + Math.cos(angle) * 0.42,
        1.12 + Math.sin(this.elapsed * 4 + i) * 0.08,
        this.centerZ + Math.sin(angle) * 0.42
      );
    }
  }
}
