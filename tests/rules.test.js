import test from 'node:test';
import assert from 'node:assert/strict';
import { needsFreshRack } from '../public/rules.js';

test('tenth-frame strike on first ball requires fresh rack for ball two', () => assert.equal(needsFreshRack([10]), true));
test('tenth-frame double strike requires fresh rack for ball three', () => assert.equal(needsFreshRack([10, 10]), true));
test('tenth-frame strike then non-strike keeps pins for ball three', () => assert.equal(needsFreshRack([10, 8]), false));
test('tenth-frame spare after first non-strike requires fresh rack for ball three', () => assert.equal(needsFreshRack([7, 3]), true));
test('tenth-frame open frame does not require rack', () => assert.equal(needsFreshRack([7, 2]), false));
test('no further rack after three tenth-frame rolls', () => assert.equal(needsFreshRack([10, 10, 8]), false));
