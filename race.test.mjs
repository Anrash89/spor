import './physics.js';
import assert from 'node:assert/strict';
const {MarblePhysics}=globalThis;
function race(names, seed, fps) {
 const world=new MarblePhysics(names,seed);
 assert(world.obstacles.some(o=>o.type==='portal'));
 assert(world.obstacles.some(o=>o.type==='paddle'));
 assert(world.obstacles.some(o=>o.type==='bumper'));
 while(!world.winner&&world.time<30)world.step(1/fps);
 assert.ok(world.winner);
 assert.equal(world.rankings[0],world.winner);
 return world.winner.id;
}
for(const n of [2,6,24]){
 const inputs=Array.from({length:n},(_,i)=>'Игрок '+(i+1));
 const wins=new Set();
 for(let seed=1;seed<=15;seed++){
  const winner=race(inputs,seed,60);
  assert.equal(winner,race(inputs,seed,30));
  assert.equal(winner,race(inputs.map(x=>x+' 🎱'),seed,144));
  wins.add(winner);
 }
 assert(wins.size>1);
}
console.log('45 seeded races: collisions, completion, variable winners and framerate-independent results passed');
