import * as THREE from 'three';
import { PLAYFIELD_CONFIG } from '../table/PlayfieldConfig';

export function createTractorBeamMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPulse: { value: 0 },
      uColorA: { value: new THREE.Color(PLAYFIELD_CONFIG.colors.cyan) },
      uColorB: { value: new THREE.Color(PLAYFIELD_CONFIG.colors.plasmaGreen) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uPulse;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        float fresnel = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewDir))), 1.5);
        float rings = 0.5 + 0.5 * sin(vUv.y * 28.0 + uTime * 7.0);
        float verticalFade = smoothstep(0.0, 0.2, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
        vec3 col = mix(uColorA, uColorB, rings * 0.65 + uPulse * 0.35);
        float alpha = (0.14 + rings * 0.16 + fresnel * 0.25 + uPulse * 0.35) * verticalFade;
        gl_FragColor = vec4(col * (1.2 + uPulse * 1.4), alpha);
      }
    `,
  });
}

interface Particle {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  color: THREE.Color;
}

export class ParticleBurstManager {
  private readonly maxParticles = 240;
  private readonly particles: Particle[] = [];
  private readonly geometry: THREE.BufferGeometry;
  private readonly positions: Float32Array;
  private readonly colors: Float32Array;
  private readonly points: THREE.Points;

  constructor(scene: THREE.Scene) {
    this.positions = new Float32Array(this.maxParticles * 3);
    this.colors = new Float32Array(this.maxParticles * 3);

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.12,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.points = new THREE.Points(this.geometry, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  public spawnBurst(x: number, y: number, z: number, hexColor: number, count = 16, speed = 6.5): void {
    const color = new THREE.Color(hexColor);
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= this.maxParticles) {
        this.particles.shift();
      }
      const angle = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.65) * speed;
      this.particles.push({
        pos: new THREE.Vector3(x, y, z),
        vel: new THREE.Vector3(Math.cos(angle) * spd, 1.2 + Math.random() * 2.8, Math.sin(angle) * spd),
        life: 0.38 + Math.random() * 0.22,
        maxLife: 0.6,
        color,
      });
    }
  }

  public update(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y -= 9.5 * dt;
      p.pos.addScaledVector(p.vel, dt);
    }

    for (let i = 0; i < this.maxParticles; i++) {
      const i3 = i * 3;
      if (i < this.particles.length) {
        const p = this.particles[i];
        const fade = Math.max(0, p.life / p.maxLife);
        this.positions[i3] = p.pos.x;
        this.positions[i3 + 1] = p.pos.y;
        this.positions[i3 + 2] = p.pos.z;
        this.colors[i3] = p.color.r * fade * 1.6;
        this.colors[i3 + 1] = p.color.g * fade * 1.6;
        this.colors[i3 + 2] = p.color.b * fade * 1.6;
      } else {
        this.positions[i3] = 0;
        this.positions[i3 + 1] = -50;
        this.positions[i3 + 2] = 0;
      }
    }

    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.color.needsUpdate = true;
  }
}

export class BallTrailManager {
  private readonly maxPerBall = 18;
  private readonly maxBalls = 4;
  private readonly trails: THREE.Vector3[][] = [];
  private readonly geometry: THREE.BufferGeometry;
  private readonly positions: Float32Array;
  private readonly colors: Float32Array;
  private readonly points: THREE.Points;

  constructor(scene: THREE.Scene) {
    const total = this.maxPerBall * this.maxBalls;
    this.positions = new Float32Array(total * 3);
    this.colors = new Float32Array(total * 3);

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.16,
      vertexColors: true,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.points = new THREE.Points(this.geometry, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  public update(ballPositions: THREE.Vector3[], isMultiball: boolean): void {
    while (this.trails.length < ballPositions.length) {
      this.trails.push([]);
    }
    while (this.trails.length > ballPositions.length) {
      this.trails.pop();
    }

    const baseColor = new THREE.Color(
      isMultiball ? PLAYFIELD_CONFIG.colors.magenta : PLAYFIELD_CONFIG.colors.cyan
    );

    let writeIdx = 0;
    const total = this.maxPerBall * this.maxBalls;

    for (let b = 0; b < ballPositions.length && b < this.maxBalls; b++) {
      const trail = this.trails[b];
      trail.unshift(ballPositions[b].clone());
      if (trail.length > this.maxPerBall) trail.pop();

      for (let i = 1; i < trail.length; i++) {
        const p = trail[i];
        const fade = Math.pow(1 - i / this.maxPerBall, 1.8);
        const i3 = writeIdx * 3;
        this.positions[i3] = p.x;
        this.positions[i3 + 1] = p.y;
        this.positions[i3 + 2] = p.z;
        this.colors[i3] = baseColor.r * fade;
        this.colors[i3 + 1] = baseColor.g * fade;
        this.colors[i3 + 2] = baseColor.b * fade;
        writeIdx++;
      }
    }

    for (let i = writeIdx; i < total; i++) {
      const i3 = i * 3;
      this.positions[i3] = 0;
      this.positions[i3 + 1] = -50;
      this.positions[i3 + 2] = 0;
    }

    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.color.needsUpdate = true;
  }
}

export interface InsertLight {
  mat: THREE.MeshStandardMaterial;
  baseColor: number;
  group: 'ballSave' | 'lock' | 'rampArrow' | 'orbitArrow';
  index: number;
}

export class PlayfieldInsertManager {
  private readonly inserts: InsertLight[] = [];
  private elapsed = 0;

  constructor(private readonly scene: THREE.Scene) {}

  public addCircleInsert(
    x: number,
    z: number,
    radius: number,
    color: number,
    group: InsertLight['group'],
    index = 0
  ): void {
    const mat = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.35,
      roughness: 0.15,
      metalness: 0.1,
    });
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.014, 24), mat);
    mesh.position.set(x, 0.008, z);
    this.scene.add(mesh);
    this.inserts.push({ mat, baseColor: color, group, index });
  }

  public addChevronInsert(
    x: number,
    z: number,
    rotY: number,
    scale: number,
    color: number,
    group: InsertLight['group'],
    index = 0
  ): void {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.22 * scale);
    shape.lineTo(0.16 * scale, -0.14 * scale);
    shape.lineTo(0, -0.04 * scale);
    shape.lineTo(-0.16 * scale, -0.14 * scale);
    shape.closePath();

    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);

    const mat = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.4,
      roughness: 0.15,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 0.012, z);
    mesh.rotation.y = rotY;
    this.scene.add(mesh);
    this.inserts.push({ mat, baseColor: color, group, index });
  }

  public update(
    dt: number,
    state: { isAttract: boolean; ballSaveActive: boolean; ufoLocks: number; isMultiball: boolean }
  ): void {
    this.elapsed += dt;
    for (const ins of this.inserts) {
      let intensity = 0.25;
      if (state.isAttract) {
        const wave = 0.5 + 0.5 * Math.sin(this.elapsed * 4.5 - ins.index * 0.9);
        intensity = 0.25 + wave * 2.2;
      } else if (ins.group === 'ballSave') {
        if (state.ballSaveActive) {
          intensity = 0.4 + (0.5 + 0.5 * Math.sin(this.elapsed * 12.0)) * 2.6;
        } else {
          intensity = 0.12;
        }
      } else if (ins.group === 'lock') {
        if (state.isMultiball) {
          intensity = 0.8 + (0.5 + 0.5 * Math.sin(this.elapsed * 10.0 + ins.index)) * 2.4;
        } else {
          intensity = ins.index < state.ufoLocks ? 2.6 : 0.22;
        }
      } else if (ins.group === 'rampArrow' || ins.group === 'orbitArrow') {
        const chase = Math.floor(this.elapsed * 4.0) % 3 === ins.index;
        intensity = chase ? 2.3 : 0.45;
      }
      ins.mat.emissiveIntensity = intensity;
    }
  }
}
