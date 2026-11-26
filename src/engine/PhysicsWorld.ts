import RAPIER from '@dimforge/rapier3d-compat';
import { getTiltedGravity, PLAYFIELD_CONFIG } from '../table/PlayfieldConfig';

export type CollisionCallback = (otherHandle: number, started: boolean) => void;

export class PhysicsWorld {
  public world!: RAPIER.World;
  public eventQueue!: RAPIER.EventQueue;

  private readonly fixedDt = 1 / 120;
  private accumulator = 0;
  private sensorCallbacks = new Map<number, CollisionCallback>();

  public async init(): Promise<void> {
    await RAPIER.init();
    const gravity = getTiltedGravity();
    this.world = new RAPIER.World(gravity);
    this.eventQueue = new RAPIER.EventQueue(true);
  }

  public registerSensor(collider: RAPIER.Collider, cb: CollisionCallback): void {
    this.sensorCallbacks.set(collider.handle, cb);
  }

  public step(frameDt: number, onSubstep?: (subDt: number) => void): void {
    const clampedDt = Math.min(frameDt, 0.05);
    this.accumulator += clampedDt;

    let substeps = 0;
    const maxSubsteps = 6;
    while (this.accumulator >= this.fixedDt && substeps < maxSubsteps) {
      if (onSubstep) {
        onSubstep(this.fixedDt);
      }
      this.world.step(this.eventQueue);
      this.eventQueue.drainCollisionEvents((handle1, handle2, started) => {
        const cb1 = this.sensorCallbacks.get(handle1);
        if (cb1) cb1(handle2, started);
        const cb2 = this.sensorCallbacks.get(handle2);
        if (cb2) cb2(handle1, started);
      });
      this.accumulator -= this.fixedDt;
      substeps++;
    }
  }

  public createStaticTrimesh(
    vertices: Float32Array,
    indices: Uint32Array,
    restitution = 0.2,
    friction = 0.03
  ): RAPIER.RigidBody {
    const bodyDesc = RAPIER.RigidBodyDesc.fixed();
    const body = this.world.createRigidBody(bodyDesc);
    const colliderDesc = RAPIER.ColliderDesc.trimesh(vertices, indices)
      .setRestitution(restitution)
      .setFriction(friction);
    this.world.createCollider(colliderDesc, body);
    return body;
  }

  public createStaticBox(
    hx: number,
    hy: number,
    hz: number,
    x: number,
    y: number,
    z: number,
    restitution = 0.45,
    friction = 0.08,
    rotY = 0
  ): RAPIER.RigidBody {
    const bodyDesc = RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z);
    if (rotY !== 0) {
      const half = rotY * 0.5;
      bodyDesc.setRotation({ x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) });
    }
    const body = this.world.createRigidBody(bodyDesc);
    const colliderDesc = RAPIER.ColliderDesc.cuboid(hx, hy, hz)
      .setRestitution(restitution)
      .setFriction(friction);
    this.world.createCollider(colliderDesc, body);
    return body;
  }

  public createStaticCylinder(
    halfHeight: number,
    radius: number,
    x: number,
    y: number,
    z: number,
    restitution = 0.85
  ): RAPIER.RigidBody {
    const bodyDesc = RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z);
    const body = this.world.createRigidBody(bodyDesc);
    const colliderDesc = RAPIER.ColliderDesc.cylinder(halfHeight, radius)
      .setRestitution(restitution)
      .setFriction(0.05);
    this.world.createCollider(colliderDesc, body);
    return body;
  }

  public createKinematicBox(
    hx: number,
    hy: number,
    hz: number,
    x: number,
    y: number,
    z: number,
    restitution = 0.3
  ): RAPIER.RigidBody {
    const bodyDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y, z);
    const body = this.world.createRigidBody(bodyDesc);
    const colliderDesc = RAPIER.ColliderDesc.cuboid(hx, hy, hz)
      .setRestitution(restitution)
      .setFriction(0.1);
    this.world.createCollider(colliderDesc, body);
    return body;
  }

  public createStaticSensorBox(
    hx: number,
    hy: number,
    hz: number,
    x: number,
    y: number,
    z: number,
    rotY = 0
  ): { body: RAPIER.RigidBody; collider: RAPIER.Collider } {
    const bodyDesc = RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z);
    if (rotY !== 0) {
      const half = rotY * 0.5;
      bodyDesc.setRotation({ x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) });
    }
    const body = this.world.createRigidBody(bodyDesc);
    const colliderDesc = RAPIER.ColliderDesc.cuboid(hx, hy, hz)
      .setSensor(true)
      .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);
    const collider = this.world.createCollider(colliderDesc, body);
    return { body, collider };
  }

  public createStaticSensorCylinder(
    halfHeight: number,
    radius: number,
    x: number,
    y: number,
    z: number
  ): { body: RAPIER.RigidBody; collider: RAPIER.Collider } {
    const bodyDesc = RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z);
    const body = this.world.createRigidBody(bodyDesc);
    const colliderDesc = RAPIER.ColliderDesc.cylinder(halfHeight, radius)
      .setSensor(true)
      .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);
    const collider = this.world.createCollider(colliderDesc, body);
    return { body, collider };
  }

  public createBall(x: number, y: number, z: number): RAPIER.RigidBody {
    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(x, y, z)
      .setCcdEnabled(true)
      .setLinearDamping(PLAYFIELD_CONFIG.ballLinearDamping)
      .setAngularDamping(0.1);
    const body = this.world.createRigidBody(bodyDesc);

    const colliderDesc = RAPIER.ColliderDesc.ball(PLAYFIELD_CONFIG.ballRadius)
      .setRestitution(PLAYFIELD_CONFIG.ballRestitution)
      .setFriction(PLAYFIELD_CONFIG.ballFriction)
      .setMass(PLAYFIELD_CONFIG.ballMass);
    this.world.createCollider(colliderDesc, body);
    return body;
  }

  public clampBallSpeed(body: RAPIER.RigidBody, maxSpeed = PLAYFIELD_CONFIG.maxBallSpeed): void {
    const v = body.linvel();
    const speed = Math.hypot(v.x, v.y, v.z);
    if (speed > maxSpeed) {
      const scale = maxSpeed / speed;
      body.setLinvel({ x: v.x * scale, y: v.y * scale, z: v.z * scale }, true);
    }
  }
}
