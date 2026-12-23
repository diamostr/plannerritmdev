import { test } from 'node:test';
import assert from 'node:assert/strict';

test('explicit recording, stop, local save, playback and cancellation release microphone', async () => {
  let currentBox, requests=0, stops=0;
  const make = () => ({
    classList:{add(){},remove(){},toggle(){}}, textContent:'',value:'',disabled:false,
    addEventListener(){},remove(){},pause(){},removeAttribute(){},appendChild(){},children:[],
  });
  function makeBox(){const els={};return {els,querySelector(sel){if(sel==='[autofocus]')return null;return els[sel]??=make();}};}
  const overlay=make(),toast=make();
  globalThis.window={addEventListener(){}};globalThis.localStorage={getItem:()=>null,setItem(){}};
  globalThis.document={addEventListener(){},documentElement:{classList:{contains(){return false}}},getElementById(id){return id==='overlay'?overlay:toast},createElement(){const o=make();o.firstElementChild=makeBox();currentBox=o.firstElementChild;return o;}};
  const setI=globalThis.setInterval,setT=globalThis.setTimeout,raf=globalThis.requestAnimationFrame,fetchOrig=globalThis.fetch;
  globalThis.setInterval=()=>0;globalThis.setTimeout=()=>0;globalThis.requestAnimationFrame=()=>0;
  globalThis.fetch=async()=>({ok:true});
  Object.defineProperty(globalThis.navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async()=>{requests++;return{getTracks:()=>[{stop(){stops++}}]}}}});
  class FakeRecorder {
    static isTypeSupported(){return true;}
    constructor(stream,opts){this.state='inactive';this.mimeType='audio/webm;codecs=opus';}
    start(){this.state='recording';}
    stop(){this.state='inactive';this.ondataavailable?.({data:new Blob([new Uint8Array([1,2,3])],{type:'audio/webm'})});this.onstop?.();}
  }
  globalThis.MediaRecorder=FakeRecorder;window.MediaRecorder=FakeRecorder;
  globalThis.FileReader=class {readAsDataURL(b){b.arrayBuffer().then(v=>{this.result='data:'+b.type+';base64,'+Buffer.from(v).toString('base64');this.onload?.();});}};
  try {
    const S=await import('../src/js/store.js');
    const {actions}=await import('../src/js/ui.js');const {voiceNotePlayer}=await import('../src/js/voice-note.js');
    actions['voice-note']();assert.equal(requests,0);
    let b=currentBox, q=x=>b.querySelector('[data-voice-'+x+']');
    q('title').value='Идея';
    await q('start').onclick();assert.equal(requests,1);
    q('stop').onclick();assert.equal(stops,1);
    await q('save').onclick();assert.equal(S.db.tasks.size,1);
    const saved=[...S.db.tasks.values()][0];assert.equal(saved.title,'Идея');assert.equal(saved.status,'idea');assert.equal(saved.voiceNote.data,'data:audio/webm;base64,AQID');assert.match(voiceNotePlayer(saved),/<audio/);
    actions['voice-note']();b=currentBox;await q('start').onclick();q('cancel').onclick();assert.equal(stops,2);assert.equal(S.db.tasks.size,1);
  } finally {
    globalThis.setInterval=setI;globalThis.setTimeout=setT;globalThis.requestAnimationFrame=raf;globalThis.fetch=fetchOrig;
  }
});
