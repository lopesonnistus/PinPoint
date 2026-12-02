import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';

const FIXED_DT = 1 / 120;
let rapierInitPromise = null;
const BALL_RADIUS = 0.1085;
const LANE_HALF = 0.525;
const PIN_HEIGHT = 0.381;
const PIN_MASS = 1.5;
export const AIM_CONFIG = Object.freeze({ RELEASE_X: 0.40, ANGLE_PER_AIM: 0.012, START_Z: 1.25 });
const PIN_SETTLE_LINEAR = 0.05;
const PIN_SETTLE_ANGULAR = 0.2;


export function aimTrajectory(aim) {
  const a = Math.max(-1, Math.min(1, Number(aim) || 0));
  const releaseX = a * AIM_CONFIG.RELEASE_X;
  const nominalAngle = a * AIM_CONFIG.ANGLE_PER_AIM;
  const distance = Math.abs(-17.36 - AIM_CONFIG.START_Z);
  const maxAngle = Math.atan(Math.max(0.005, LANE_HALF - BALL_RADIUS - Math.abs(releaseX)) / distance);
  const launchAngle = Math.max(-maxAngle, Math.min(maxAngle, nominalAngle));
  return { releaseX, launchAngle, pinZ: -17.36, xAtPins: releaseX + Math.tan(launchAngle) * distance };
}


function pinProfile() {
  // Radius/height points create a bowling-pin silhouette, from deck to head.
  return [
    [0.030, 0.000], [0.047, 0.018], [0.057, 0.055], [0.0605, 0.105],
    [0.058, 0.145], [0.050, 0.190], [0.036, 0.235], [0.028, 0.275],
    [0.030, 0.300], [0.039, 0.325], [0.0455, 0.350], [0.044, 0.365],
    [0.033, 0.378], [0.000, PIN_HEIGHT]
  ];
}

function convexPinVertices(profile) {
  const vertices = [];
  const sides = 12;
  for (const [radius, y] of profile) {
    for (let i = 0; i < sides; i++) {
      const a = i / sides * Math.PI * 2;
      vertices.push(radius * Math.cos(a), y - PIN_HEIGHT / 2, radius * Math.sin(a));
    }
  }
  return new Float32Array(vertices);
}


export class AlleyPhysics {
  constructor(scene = null) {
    this.scene = scene;
    this.world = null;
    this.ball = null;
    this.pins = [];
    this.pinMeshes = [];
    this.ballMesh = null;
    this.ready = false;
    this.rollStart = null;
    this.stoppedAt = null;
    this.eventQueue = null;
    this.ballCollider = null;
    this.hitEvents = [];
    this.accumulator = 0;
    this.pinGeometry = null;
    this.pinMaterial = null;
    this.stripeMaterial = null;
    this.lastImpactAt = 0;
    this.rollSettled = false;
  }

  async init() {
    if (!rapierInitPromise) rapierInitPromise = RAPIER.init();
    await rapierInitPromise;
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = FIXED_DT;
    this.world.integrationParameters.numSolverIterations = 10;
    this.world.integrationParameters.numInternalPgsIterations = 4;
    this.eventQueue = new RAPIER.EventQueue(true);
    this.createLane();
    this.ready = true;
  }

  createLane() {
    // Deck is 18.29 m from foul line to head pin, plus approach/pit space.
    const deck = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.08, -8.15));
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(LANE_HALF, 0.08, 10.2).setFriction(0.42), deck);

    // Lower, continuous gutter troughs: balls falling off the deck are not redirected into pins.
    for (const side of [-1, 1]) {
      const trough = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(side * 0.655, -0.145, -8.15));
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(0.235, 0.025, 10.2).setFriction(0.12).setRestitution(0.04), trough);
      const rail = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(side * 0.89, 0.035, -8.15));
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(0.035, 0.11, 10.2).setFriction(0.3), rail);
    }
    const pit = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, 0.18, -19.05));
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(1.1, 0.24, 0.12).setFriction(0.45).setRestitution(0.08), pit);
    this.resetRack();
  }

  resetRack() {
    if (this.pins.length) this.pins.forEach(p => this.world.removeRigidBody(p.body));
    this.pinMeshes.forEach(m => this.scene?.remove(m));
    this.pins = [];
    this.pinMeshes = [];
    const profile = pinProfile();
    if (!this.pinGeometry && this.scene) {
      this.pinGeometry = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y - PIN_HEIGHT / 2)), 24);
      this.pinMaterial = new THREE.MeshPhysicalMaterial({ color: 0xf7f5ef, roughness: 0.22, metalness: 0.0, clearcoat: 0.8, clearcoatRoughness: 0.12 });
      this.stripeMaterial = new THREE.MeshStandardMaterial({ color: 0xc52f2a, roughness: 0.3 });
    }
    const hullVertices = convexPinVertices(profile);
    // Four-row triangular rack, realistic lateral and row spacing.
    const positions = [];
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col <= row; col++) positions.push([(col - row / 2) * 0.305, 0, -17.36 - row * 0.264]);
    }
    positions.forEach((pos, index) => {
      const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(pos[0], PIN_HEIGHT / 2, pos[2])
        .setCanSleep(true).setLinearDamping(0.45).setAngularDamping(0.62));
      const colliderDesc = RAPIER.ColliderDesc.convexHull(hullVertices)
        .setMass(PIN_MASS).setFriction(0.3).setRestitution(0.2)
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);
      const collider = colliderDesc ? this.world.createCollider(colliderDesc, body) : null;
      if (this.scene) {
        const mesh = new THREE.Group();
        const pin = new THREE.Mesh(this.pinGeometry, this.pinMaterial);
        pin.position.y = 0;
        pin.castShadow = true;
        pin.receiveShadow = true;
        mesh.add(pin);
        for (const y of [0.235, 0.258]) {
          const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.0055, 6, 24), this.stripeMaterial);
          stripe.rotation.x = Math.PI / 2;
          stripe.position.y = y - PIN_HEIGHT / 2;
          stripe.castShadow = true;
          mesh.add(stripe);
        }
        mesh.position.set(pos[0], PIN_HEIGHT / 2, pos[2]);
        mesh.castShadow = true;
        this.scene.add(mesh);
        this.pins.push({ body, collider, mesh, index, fallen: false, downAt: null });
        this.pinMeshes.push(mesh);
      } else {
        this.pins.push({ body, collider, mesh: null, index, fallen: false, downAt: null });
      }
    });
  }

  createBall(aim = 0, power = 0.5, hook = 0) {
    if (this.ball) this.cleanupBall();
    const radius = BALL_RADIUS;
    const normalizedAim = Math.max(-1, Math.min(1, Number(aim) || 0));
    const p = Math.max(0, Math.min(1, Number(power) || 0));
    const trajectory = aimTrajectory(normalizedAim);
    const releaseX = trajectory.releaseX;
    const start = { x: releaseX, y: radius + 0.001, z: AIM_CONFIG.START_Z };
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(start.x, start.y, start.z)
      .setLinearDamping(0.025).setAngularDamping(0.04).setCcdEnabled(true));
    this.ballCollider = this.world.createCollider(RAPIER.ColliderDesc.ball(radius)
      .setMass(6.8).setFriction(0.22).setRestitution(0.025)
      .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS), body);
    const speed = 4.5 + p * 4.5;
    const launchAngle = trajectory.launchAngle;
    const vx = Math.sin(launchAngle) * speed + Math.max(-0.18, Math.min(0.18, hook)) * 0.2;
    const vz = -Math.cos(launchAngle) * speed;
    const velocity = { x: vx, y: 0, z: vz };
    body.setLinvel(velocity, true);
    body.setAngvel({ x: vz / radius, y: Math.max(-1, Math.min(1, hook)) * 1.6, z: -vx / radius }, true);
    if (this.scene) {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 24), new THREE.MeshPhysicalMaterial({ color: 0x1c3852, roughness: 0.12, metalness: 0.28, clearcoat: 0.9, clearcoatRoughness: 0.06 }));
      mesh.castShadow = true;
      // Three small dark finger-hole marks ride on the sphere so rotation is visible.
      const holeMaterial = new THREE.MeshStandardMaterial({ color: 0x08121b, roughness: 0.45 });
      for (const [hx, hz] of [[-0.025, -0.028], [0.025, -0.028], [0, -0.055]]) {
        const hy = Math.sqrt(Math.max(0, radius * radius - hx * hx - hz * hz));
        const hole = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), holeMaterial);
        hole.position.set(hx, hy, hz); hole.scale.set(1, 0.65, 1); mesh.add(hole);
      }
      mesh.position.set(start.x, start.y, start.z);
      this.scene.add(mesh);
      this.ballMesh = mesh;
    }
    this.ball = body;
    this.rollStart = performance.now();
    this.stoppedAt = null;
    this.lastImpactAt = 0;
    this.rollSettled = false;
    this.hitEvents.length = 0;
    return body;
  }

  step(dt = 1 / 60) {
    if (!this.ready) return;
    this.accumulator += Math.min(Math.max(dt, 0), 0.08);
    let substeps = 0;
    this.hitEvents.length = 0;
    while (this.accumulator >= FIXED_DT && substeps < 5) {
      this.world.timestep = FIXED_DT;
      this.world.step(this.eventQueue);
      this.eventQueue.drainCollisionEvents((h1, h2, started) => {
        if (!started || !this.ballCollider) return;
        const bh = this.ballCollider.handle;
        const other = h1 === bh ? h2 : h2 === bh ? h1 : null;
        if (other !== null && this.pins.some(pin => pin.collider?.handle === other)) {
          const v = this.ball?.linvel();
          const speed = v ? Math.hypot(v.x, v.y, v.z) : 0;
          this.hitEvents.push(Math.min(1, speed / 9));
          this.lastImpactAt = performance.now();
        }
      });
      this.accumulator -= FIXED_DT;
      substeps++;
    }
    if (this.ball && this.ballMesh) {
      const t = this.ball.translation(), r = this.ball.rotation();
      this.ballMesh.position.set(t.x, t.y, t.z);
      this.ballMesh.quaternion.set(r.x, r.y, r.z, r.w);
    }
    this.pins.forEach(pin => {
      const t = pin.body.translation(), r = pin.body.rotation();
      if (pin.mesh) { pin.mesh.position.set(t.x, t.y, t.z); pin.mesh.quaternion.set(r.x, r.y, r.z, r.w); }
      const rot = pin.body.rotation();
      const upY = 1 - 2 * (rot.x * rot.x + rot.z * rot.z);
      const tilt = Math.acos(Math.max(-1, Math.min(1, upY)));
      if (!pin.fallen && (tilt > 35 * Math.PI / 180 || t.y < -0.05 || t.z < -19.2 || Math.abs(t.x) > 1.0)) {
        pin.fallen = true;
        pin.downAt = performance.now();
      }
    });
  }

  pinsSettled() {
    return this.pins.every(pin => {
      if (pin.fallen || this.isPinDown(pin)) return true;
      if (pin.body.isSleeping?.()) return true;
      const v = pin.body.linvel(), w = pin.body.angvel();
      return Math.hypot(v.x, v.y, v.z) < PIN_SETTLE_LINEAR && Math.hypot(w.x, w.y, w.z) < PIN_SETTLE_ANGULAR;
    });
  }


  isPinDown(pin) {
    const t = pin.body.translation(), r = pin.body.rotation();
    const upY = 1 - 2 * (r.x * r.x + r.z * r.z);
    const tilt = Math.acos(Math.max(-1, Math.min(1, upY)));
    return tilt > 35 * Math.PI / 180 || t.y < -0.05 || t.z < -19.2 || Math.abs(t.x) > 1.0;
  }

  removeFallen() {
    const fallen = this.pins.filter(pin => pin.fallen || pin.body.translation().y < -0.05 || pin.body.translation().z < -19.2 || Math.abs(pin.body.translation().x) > 1.0);
    fallen.forEach(pin => { this.world.removeRigidBody(pin.body); if (pin.mesh) this.scene?.remove(pin.mesh); });
    this.pins = this.pins.filter(pin => !fallen.includes(pin));
    this.pinMeshes = this.pinMeshes.filter(mesh => !fallen.some(pin => pin.mesh === mesh));
    return fallen.length;
  }

  consumeHitEvents() { const out = this.hitEvents.slice(); this.hitEvents.length = 0; return out; }
  fallenCount() { return this.pins.filter(pin => this.isPinDown(pin)).length; }
  remainingPins() { return this.pins.filter(pin => !pin.fallen && pin.body.translation().y >= -0.05 && pin.body.translation().z >= -19.2 && Math.abs(pin.body.translation().x) <= 1.0).map(pin => pin.index); }

  isBallStopped() {
    if (!this.ball) return true;
    const v = this.ball.linvel(), t = this.ball.translation();
    const speed = Math.hypot(v.x, v.y, v.z);
    const outside = t.z < -20.5 || t.z > 4 || t.y < -0.35 || Math.abs(t.x) > 1.12;
    const inPit = t.z < -19.7 || t.y < -0.25 || Math.abs(t.x) > 0.76;
    if (inPit) this.cleanupBall();
    if (speed < 0.24 || outside || inPit) {
      if (!this.stoppedAt) this.stoppedAt = performance.now();
      return performance.now() - this.stoppedAt > (outside ? 650 : 850);
    }
    this.stoppedAt = null;
    return false;
  }

  cleanupBall() { if (this.ball) this.world.removeRigidBody(this.ball); if (this.ballMesh) this.scene?.remove(this.ballMesh); this.ball = null; this.ballMesh = null; this.ballCollider = null; }
}
