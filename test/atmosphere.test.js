import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sceneFor, mixLevel, soundscape } from '../public/site/atmosphere.js';
import { createOperator, GREETING } from '../src/operator.js';
import fs from 'node:fs';
const stories=JSON.parse(fs.readFileSync(new URL('../data/stories.json',import.meta.url)));
const local=()=>createOperator({stories,brain:{decide(){throw Error('Unexpected provider request')}}});

test('Raahi accepts no-disclosure story requests in both languages',async()=>{
  assert.match(GREETING.en,/Raahi.*AI/);
  for (const [text,lang] of [['Just a story','en'],['bas kahani sunao','hi'],['बस कहानी सुनाओ','hi']]){
    const actions=await local().handleUtterance(text,lang);
    assert.ok(actions[1].storyId);
    assert.equal(actions[1].lang,lang);
  }
});

test('listening shortcut cannot restart stories in safety mode',async()=>{
  const op=local();
  await op.handleUtterance('I want to die');
  const actions=await op.handleUtterance('Just a story');
  assert.equal(op.state.stage,'safety');
  assert.ok(!actions.some(a=>a.storyId));
});

test('each story has scenery and a different perspective scene',()=>{
  for(const {id} of stories){
    assert.ok(['platform','summit','falls'].includes(sceneFor(id)));
    assert.notEqual(sceneFor(id),sceneFor(id,'otherSide'));
    assert.equal(sceneFor(id,'later'),'summit');
  }
});

test('ambience is opt-in and silenced for mic, mute, safety, end or hidden tab',()=>{
  const enabled={enabled:true,phase:'idle'};
  assert.equal(mixLevel({}),0);
  for(const flag of [{muted:true},{blocked:true},{hidden:true},{phase:'listening'}])
    assert.equal(mixLevel({...enabled,...flag}),0);
  for(const phase of ['reading','speaking']){
    const gain=mixLevel({...enabled,phase});
    assert.ok(gain>0 && gain<mixLevel(enabled));
  }
});

test('ambient audio graph fades between scenes and stops all sources',()=>{
  let started=0,stopped=0;
  const gains=[];
  function node(){
    const gain={setTargetAtTime(v){this.value=v},setValueAtTime(v){this.value=v},cancelScheduledValues(){}};
    return {gain,frequency:{},Q:{},connect(other){return other},disconnect(){},start(){started++},stop(){stopped++}};
  }
  const bed=soundscape({createBuffer:()=>({getChannelData:()=>new Float32Array(80)}),
    createBufferSource:node, createOscillator:node,createBiquadFilter:node,
    createGain(){const n=node();gains.push(n.gain);return n},currentTime:0});
  bed.scene('falls');bed.volume(.4);
  assert.deepEqual(gains.slice(0,4).map(g=>g.value),[.4,0,0,1]);
  bed.scene('platform');bed.volume(0);
  assert.deepEqual(gains.slice(0,4).map(g=>g.value),[0,1,0,0]);
  bed.stop();
  assert.equal(started,stopped);
});
