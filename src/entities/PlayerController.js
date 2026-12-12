import * as THREE from 'three';
import { buildCharacterRig, animateCharacterRig } from './CharacterModels.js';

export class PlayerController {
  constructor(engine, physics, input, audio) {
    this.engine = engine;
    this.physics = physics;
    this.input = input;
    this.audio = audio;

    this.leaderId = 'kcr';
    this.rig = null;
    this.phys = null;

    this.position = new THREE.Vector3(-49, 1.2, 4);
    this.yaw = 0;       // Character facing yaw
    this.camYaw = 0;    // Orbit camera yaw
    this.camPitch = 0.26;
    this.camDistance = 5.4;

    this.velY = 0;
    this.isGrounded = true;
    this.currentSpeed = 0;
    this.inVehicle = null;
    this.health = 100;
    this.animTime = 0;
    this.camTransition = 0; // smooth cinematic transition when entering/exiting vehicle

    this._camTarget = new THREE.Vector3();
    this._desiredCamPos = new THREE.Vector3();
    this._raycaster = new THREE.Raycaster();
    this._rayDir = new THREE.Vector3();
  }

  spawn(leaderId, pos) {
    if (this.rig) {
      this.engine.scene.remove(this.rig.root);
    }
    this.leaderId = leaderId;
    this.rig = buildCharacterRig(leaderId);
    this.engine.scene.add(this.rig.root);

    if (!this.phys) {
      this.phys = this.physics.createCharacterBody(pos.x, pos.y + 0.9, pos.z);
    } else {
      this.phys.body.setNextKinematicTranslation({ x: pos.x, y: pos.y + 0.9, z: pos.z });
    }

    this.position.set(pos.x, pos.y, pos.z);
    this.velY = 0;
    this.inVehicle = null;
    this.rig.root.visible = true;
    this.camYaw = leaderId === 'kcr' ? -Math.PI * 0.5 : Math.PI * 0.5;
    this.yaw = this.camYaw + Math.PI;
    this.rig.root.position.copy(this.position);
    this.rig.root.rotation.y = this.yaw;
    this.camTransition = 1.0;

    // Snap camera nicely behind player on spawn
    this._camTarget.set(pos.x, pos.y + 1.45, pos.z);
    this.engine.camera.position.set(
      pos.x + Math.sin(this.camYaw) * this.camDistance,
      pos.y + 2.6,
      pos.z + Math.cos(this.camYaw) * this.camDistance
    );
    this.engine.camera.lookAt(this._camTarget);
  }

  setPosition(x, y, z) {
    this.position.set(x, y, z);
    if (this.phys) {
      this.phys.body.setNextKinematicTranslation({ x, y: y + 0.88, z });
    }
    if (this.rig) {
      this.rig.root.position.copy(this.position);
    }
  }

  enterVehicle(vehicle) {
    this.inVehicle = vehicle;
    this.rig.root.visible = false;
    this.currentSpeed = 0;
    this.camTransition = 1.0;
  }

  exitVehicle(exitPos) {
    const exitY = this.inVehicle ? this.inVehicle.mesh.position.y + 0.2 : 0.2;
    this.inVehicle = null;
    this.rig.root.visible = true;
    this.setPosition(exitPos.x, exitY, exitPos.z);
    this.velY = 0;
    this.camTransition = 1.0;
  }

  update(dt, allowControl = true) {
    this.animTime += dt;
    if (this.camTransition > 0) {
      this.camTransition = Math.max(0, this.camTransition - dt * 1.6);
    }

    // Update camera orbit from mouse
    if (allowControl) {
      const { dx, dy, wheel } = this.input.consumeMouse();
      this.camYaw -= dx * 0.0028;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.0022, 0.05, 1.12);
      if (wheel !== 0) {
        this.camDistance = THREE.MathUtils.clamp(this.camDistance + wheel * 0.65, 3.2, 15.0);
      }
    }

    if (this.inVehicle) {
      this.position.copy(this.inVehicle.mesh.position);
      this._updateDrivingCamera(dt);
      this.audio.updateFootsteps(dt, false, false);
      return;
    }

    // On-foot movement
    let moveX = 0;
    let moveZ = 0;
    if (allowControl) {
      if (this.input.isDown('KeyW') || this.input.isDown('ArrowUp')) moveZ += 1;
      if (this.input.isDown('KeyS') || this.input.isDown('ArrowDown')) moveZ -= 1;
      if (this.input.isDown('KeyA') || this.input.isDown('ArrowLeft')) moveX -= 1;
      if (this.input.isDown('KeyD') || this.input.isDown('ArrowRight')) moveX += 1;
    }

    const isRunning = allowControl && (this.input.isDown('ShiftLeft') || this.input.isDown('ShiftRight'));
    const perkMult = this.leaderId === 'revanth' ? 1.14 : 1.0;
    const baseSpeed = (isRunning ? 8.8 : 4.2) * perkMult;

    let desiredX = 0;
    let desiredZ = 0;
    const len = Math.hypot(moveX, moveZ);

    if (len > 0.01) {
      const nx = moveX / len;
      const nz = moveZ / len;
      const fwdX = -Math.sin(this.camYaw);
      const fwdZ = -Math.cos(this.camYaw);
      const rightX = Math.cos(this.camYaw);
      const rightZ = -Math.sin(this.camYaw);

      const dirX = fwdX * nz + rightX * nx;
      const dirZ = fwdZ * nz + rightZ * nx;

      desiredX = dirX * baseSpeed * dt;
      desiredZ = dirZ * baseSpeed * dt;
      this.currentSpeed = baseSpeed;

      const targetYaw = Math.atan2(dirX, dirZ);
      let diff = targetYaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += diff * Math.min(1, dt * 11);
    } else {
      this.currentSpeed = 0;
    }

    // Jump & Gravity
    if (allowControl && this.isGrounded && this.input.consumePress('Space')) {
      this.velY = 8.2;
      this.isGrounded = false;
      this.audio.playJump();
    }
    this.velY -= 22 * dt;
    const desiredY = this.velY * dt;

    // Rapier Character Controller collision resolution
    this.phys.controller.computeColliderMovement(this.phys.collider, {
      x: desiredX,
      y: desiredY,
      z: desiredZ,
    });

    const corrected = this.phys.controller.computedMovement();
    const cur = this.phys.body.translation();
    const nextPos = {
      x: cur.x + corrected.x,
      y: cur.y + corrected.y,
      z: cur.z + corrected.z,
    };

    if (nextPos.y < 0.86) {
      nextPos.y = 0.86;
      this.velY = 0;
      this.isGrounded = true;
    } else {
      this.isGrounded = this.phys.controller.computedGrounded();
      if (this.isGrounded && this.velY < 0) this.velY = -1.0;
    }

    this.phys.body.setNextKinematicTranslation(nextPos);
    this.position.set(nextPos.x, nextPos.y - 0.86, nextPos.z);

    if (this.rig) {
      this.rig.root.position.copy(this.position);
      this.rig.root.rotation.y = this.yaw;
      animateCharacterRig(this.rig, this.currentSpeed, this.isGrounded, false, this.animTime, dt);
    }

    this.audio.updateFootsteps(dt, this.currentSpeed > 0.5 && this.isGrounded, isRunning);
    this._updateThirdPersonCamera(dt);
  }

  _applyCameraCollision(target, desired) {
    const occluders = this.engine.cameraOccluders;
    if (!occluders || !occluders.length) return desired;
    this._rayDir.subVectors(desired, target);
    const maxDist = this._rayDir.length();
    if (maxDist < 0.5) return desired;
    this._rayDir.divideScalar(maxDist);
    this._raycaster.set(target, this._rayDir);
    this._raycaster.far = maxDist;
    const hits = this._raycaster.intersectObjects(occluders, false);
    if (hits.length > 0 && hits[0].distance > 0.8) {
      const clampedDist = Math.max(1.2, hits[0].distance - 0.35);
      desired.copy(target).addScaledVector(this._rayDir, clampedDist);
    }
    return desired;
  }

  _updateThirdPersonCamera(dt) {
    const dist = this.camDistance;
    const horiz = Math.cos(this.camPitch) * dist;
    const vert = Math.sin(this.camPitch) * dist + 1.35;

    // Subtle GTA V-style right-shoulder offset when walking
    const shoulderX = Math.cos(this.camYaw) * 0.45;
    const shoulderZ = -Math.sin(this.camYaw) * 0.45;

    this._camTarget.set(
      this.position.x + shoulderX,
      this.position.y + 1.48,
      this.position.z + shoulderZ
    );
    this._desiredCamPos.set(
      this._camTarget.x + Math.sin(this.camYaw) * horiz,
      this._camTarget.y + vert - 1.15,
      this._camTarget.z + Math.cos(this.camYaw) * horiz
    );
    if (this._desiredCamPos.y < this.position.y + 0.65) {
      this._desiredCamPos.y = this.position.y + 0.65;
    }

    this._applyCameraCollision(this._camTarget, this._desiredCamPos);

    const smooth = this.camTransition > 0 ? 7.5 : 13.5;
    this.engine.camera.position.lerp(this._desiredCamPos, Math.min(1, dt * smooth));
    this.engine.camera.lookAt(this._camTarget);

    // Dynamic FOV for sprint
    const targetFov = this.currentSpeed > 6.8 ? 65 : 58;
    if (Math.abs(this.engine.camera.fov - targetFov) > 0.1) {
      this.engine.camera.fov = THREE.MathUtils.lerp(this.engine.camera.fov, targetFov, Math.min(1, dt * 6));
      this.engine.camera.updateProjectionMatrix();
    }
  }

  _updateDrivingCamera(dt) {
    const v = this.inVehicle;
    const speedAbs = Math.abs(v.speed);
    const dist = Math.max(6.8, this.camDistance + 1.8) + Math.min(3.4, speedAbs * 0.085);
    const horiz = Math.cos(this.camPitch * 0.78) * dist;
    const vert = Math.sin(this.camPitch * 0.78) * dist + 2.0;

    // Smooth GTA-style auto-follow behind moving vehicle
    const targetCamYaw = v.yaw + Math.PI;
    let diff = targetCamYaw - this.camYaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (speedAbs > 1.8 && !this.input.isDragging) {
      this.camYaw += diff * Math.min(1, dt * 2.6);
    }

    this._camTarget.set(v.mesh.position.x, v.mesh.position.y + 1.45, v.mesh.position.z);
    this._desiredCamPos.set(
      this._camTarget.x + Math.sin(this.camYaw) * horiz,
      this._camTarget.y + vert - 0.85,
      this._camTarget.z + Math.cos(this.camYaw) * horiz
    );
    if (this._desiredCamPos.y < v.mesh.position.y + 1.1) {
      this._desiredCamPos.y = v.mesh.position.y + 1.1;
    }

    this._applyCameraCollision(this._camTarget, this._desiredCamPos);

    const smooth = this.camTransition > 0 ? 6.5 : 10.5;
    this.engine.camera.position.lerp(this._desiredCamPos, Math.min(1, dt * smooth));
    this.engine.camera.lookAt(this._camTarget);

    // Speed-sensitive FOV for cinematic driving
    const targetFov = 60 + Math.min(14, speedAbs * 0.36);
    if (Math.abs(this.engine.camera.fov - targetFov) > 0.1) {
      this.engine.camera.fov = THREE.MathUtils.lerp(this.engine.camera.fov, targetFov, Math.min(1, dt * 5));
      this.engine.camera.updateProjectionMatrix();
    }
  }
}
