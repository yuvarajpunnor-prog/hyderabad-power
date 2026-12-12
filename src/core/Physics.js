import RAPIER from '@dimforge/rapier3d-compat';

export class PhysicsWorld {
  constructor() {
    this.RAPIER = RAPIER;
    this.world = null;
    this.staticColliders = [];
  }

  async init() {
    await RAPIER.init();
    this.world = new RAPIER.World({ x: 0, y: -22, z: 0 });

    // Large ground plane collider (city extends roughly -240 to +240)
    const groundDesc = RAPIER.ColliderDesc.cuboid(260, 1, 260)
      .setTranslation(0, -1, 0);
    this.world.createCollider(groundDesc);

    // City boundary invisible walls at +-235
    this.addStaticBox(0, 10, -236, 240, 12, 2);
    this.addStaticBox(0, 10, 236, 240, 12, 2);
    this.addStaticBox(-236, 10, 0, 2, 12, 240);
    this.addStaticBox(236, 10, 0, 2, 12, 240);
  }

  addStaticBox(x, y, z, hx, hy, hz, rotY = 0) {
    if (!this.world) return null;
    const desc = RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z);
    if (rotY !== 0) {
      const half = rotY * 0.5;
      desc.setRotation({ x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) });
    }
    const col = this.world.createCollider(desc);
    this.staticColliders.push(col);
    return col;
  }

  createCharacterBody(x, y, z) {
    const rbDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y, z);
    const body = this.world.createRigidBody(rbDesc);
    const colDesc = RAPIER.ColliderDesc.capsule(0.5, 0.36);
    const collider = this.world.createCollider(colDesc, body);

    const controller = this.world.createCharacterController(0.04);
    controller.enableAutostep(0.45, 0.25, true);
    controller.enableSnapToGround(0.35);
    controller.setApplyImpulsesToDynamicBodies(true);

    return { body, collider, controller };
  }

  createVehicleBody(x, y, z, hx = 1.15, hy = 0.75, hz = 2.25) {
    const rbDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y, z);
    const body = this.world.createRigidBody(rbDesc);
    const colDesc = RAPIER.ColliderDesc.cuboid(hx, hy, hz);
    const collider = this.world.createCollider(colDesc, body);

    const controller = this.world.createCharacterController(0.05);
    controller.enableAutostep(0.3, 0.2, false);
    controller.enableSnapToGround(0.4);
    controller.setMaxSlopeClimbAngle((35 * Math.PI) / 180);

    return { body, collider, controller };
  }

  step(dt) {
    if (!this.world) return;
    this.world.timestep = Math.min(dt, 0.05);
    this.world.step();
  }
}
