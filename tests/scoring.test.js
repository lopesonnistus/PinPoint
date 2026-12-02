import test from 'node:test';
import assert from 'node:assert/strict';
import { BowlingScore } from '../public/scoring.js';
function run(rolls){const s=new BowlingScore();rolls.forEach(r=>assert.equal(s.addRoll(r),true));return s.score().total;}
test('perfect game totals 300',()=>assert.equal(run(Array(12).fill(10)),300));
test('all spares with five bonus totals 150',()=>assert.equal(run([...Array(10).fill([5,5]).flat(),5]),150));
test('open game totals pins',()=>assert.equal(run(Array(20).fill(3)),60));
test('strike bonus uses next two rolls',()=>assert.equal(run([10,3,4,...Array(16).fill(0)]),24));
test('spare bonus uses next roll',()=>assert.equal(run([7,3,4,...Array(16).fill(0)]),18));
test('tenth frame spare earns bonus',()=>assert.equal(run([...Array(18).fill(0),7,3,5]),15));
test('tenth frame strike gets two bonus rolls',()=>assert.equal(run([...Array(18).fill(0),10,4,6]),20));
test('tenth-frame legal pins are validated',()=>{const s=new BowlingScore();for(let i=0;i<9;i++){s.addRoll(4);s.addRoll(3);}s.addRoll(7);assert.equal(s.addRoll(4),false);assert.equal(s.addRoll(3),true);assert.equal(s.addRoll(5),true);assert.equal(s.finished,true);});
test('no rolls accepted after game finishes',()=>{const s=new BowlingScore();for(let i=0;i<10;i++){s.addRoll(0);s.addRoll(0);}assert.equal(s.finished,true);assert.equal(s.addRoll(1),false);});
