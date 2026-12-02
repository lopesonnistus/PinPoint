import test from 'node:test';
import assert from 'node:assert/strict';
import { AlleyPhysics } from '../public/physics.js';

async function makePhysics() {
  const p = new AlleyPhysics(null);
  await p.init();
  return p;
}
function advance(p, seconds, dt = 1 / 120) {
  const count = Math.ceil(seconds / dt);
  for (let i = 0; i < count; i++) p.step(dt);
}

test('untouched pins stay upright for three seconds', async () => {
  const p = await makePhysics();
  advance(p, 3);
  assert.equal(p.fallenCount(), 0, 'pins should not tip or wander without a hit');
  assert.equal(p.pins.length, 10);
});

test('centered full-power shot knocks down at least seven pins on average over 20 runs', async () => {
  let total = 0;
  for (let i = 0; i < 20; i++) {
    const p = await makePhysics();
    p.createBall(0, 1);
    advance(p, 4.5);
    total += p.fallenCount();
  }
  assert.ok(total / 20 >= 7, `average pinfall was ${(total / 20).toFixed(2)}`);
});

test('extreme left and right aims stay on the lane edge (no gutter ball)', async () => {
  for (const aim of [-1, 1]) {
    const p = await makePhysics();
    p.createBall(aim, 1);
    let maxX = 0;
    for (let i = 0; i < 540 && p.ball; i++) {
      p.step(1 / 120);
      if (p.ball) maxX = Math.max(maxX, Math.abs(p.ball.translation().x));
    }
    assert.ok(maxX <= 0.55, `aim ${aim} drifted to x=${maxX.toFixed(3)}, off the lane`);
  }
});

test('aim trajectory keeps endpoints on lane edge and small aims in pocket area', async () => {
  const { aimTrajectory } = await import('../public/physics.js');
  assert.ok(Math.abs(aimTrajectory(0).xAtPins) < 0.01);
  for (const aim of [-1, 1]) assert.ok(Math.abs(aimTrajectory(aim).xAtPins) <= 0.52, `aim ${aim} exceeded lane edge`);
  for (const aim of [-0.1, 0.1]) assert.ok(Math.abs(aimTrajectory(aim).xAtPins) < 0.2, `aim ${aim} missed pocket zone`);
});
