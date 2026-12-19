import test from 'node:test';
import assert from 'node:assert/strict';
import {wormAt} from '../src/sandworm.js';
import {closestPoint,predictEncounter,keepClear,nearestBody} from '../src/avoidance.js';
const ground=()=>0;
test('segment midpoint',()=>assert.deepEqual(closestPoint({x:5,y:2,z:0},[0,0,0],[10,0,0]),[5,0,0]));
for(const [i,t] of [[0,6.7],[1,16],[2,11]]){
 const [x,y,z]=wormAt(i,t);
 test(`route ${i}: direct approach`,()=>assert.ok(predictEncounter({x,y,z:z-100,yaw:0,speed:97,climb:0},t,ground)));
 test(`route ${i}: high altitude`,()=>assert.equal(predictEncounter({x,y:400,z,yaw:0,speed:97,climb:0},t,ground),null));
 test(`route ${i}: emergency clearance`,()=>{const p={x,y,z};assert.ok(keepClear(p,t,ground));assert.ok(nearestBody(p,i,t,ground).distance>=16+19*[1.17,1,.87][i]);});
}
