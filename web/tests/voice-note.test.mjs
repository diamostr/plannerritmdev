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

test('native macOS voice capture uses the local recorder, saves audio, cancels and handles denied permission', async () => {
  let box, calls=[], denied=false, startGate=null, speechResult={ok:true,text:'Записаться на приём завтра.'};
  const make=()=>({classList:{add(){},remove(){},toggle(){}},textContent:'',value:'',disabled:false,
    addEventListener(){},remove(){},pause(){},removeAttribute(){},appendChild(){},children:[]});
  const overlay=make(),toast=make();
  function makeBox(){const els={};return {els,querySelector(sel){if(sel==='[autofocus]')return null;return els[sel]??=make();}}}
  globalThis.window={addEventListener(){},removeEventListener(){}};
  globalThis.localStorage={getItem:()=>null,setItem(){}};
  globalThis.document={addEventListener(){},documentElement:{classList:{contains(){return false}}},
    getElementById(id){return id==='overlay'?overlay:toast},createElement(){const o=make();o.firstElementChild=makeBox();box=o.firstElementChild;return o;}};
  Object.defineProperty(globalThis.navigator,'mediaDevices',{configurable:true,value:undefined});
  const oldFetch=globalThis.fetch,oldSI=globalThis.setInterval,oldST=globalThis.setTimeout,oldR=globalThis.requestAnimationFrame;
  globalThis.setInterval=()=>0;globalThis.setTimeout=()=>0;globalThis.requestAnimationFrame=()=>0;
  globalThis.fetch=async(path,opts)=>{
    calls.push(path);
    if(path==='/api/native-voice')return{ok:true,json:async()=>({available:true})};
    if(path==='/api/native-voice/start'){
      if(startGate) await startGate;
      return{ok:true,json:async()=>denied?{ok:false,error:'permission'}:{ok:true}};
    }
    if(path==='/api/native-voice/stop')return{ok:true,json:async()=>({ok:true,data:'data:audio/mp4;base64,AQID',duration:1})};
    if(path==='/api/native-voice/cancel')return{ok:true,json:async()=>({ok:true})};
    if(path==='/api/native-speech'){
      assert.deepEqual(JSON.parse(opts.body),{data:'data:audio/mp4;base64,AQID'});
      assert.equal(opts.method,'POST');
      return{ok:true,json:async()=>speechResult};
    }
    return{ok:true};
  };
  try {
    const S=await import('../src/js/store.js');
    const {actions}=await import('../src/js/ui.js');
    const initial=S.db.tasks.size;
    actions['voice-note']();
    assert.equal(calls.length,0,'opening dialog must not activate native recorder');
    const q=k=>box.querySelector('[data-voice-'+k+']');
    q('title').value='Mac';await q('start').onclick();
    assert.deepEqual(calls.slice(0,2),['/api/native-voice','/api/native-voice/start']);
    await q('stop').onclick();
    assert.equal(q('player').src,'data:audio/mp4;base64,AQID');assert.equal(q('save').disabled,false);
    assert.equal(q('text').value,'Записаться на приём завтра.');
    q('text').value='Записаться на приём в понедельник.';
    assert.equal(q('keep-audio').checked,false,'transcript is saved as text by default');
    await q('save').onclick();assert.equal(S.db.tasks.size,initial+1);
    const textNote=[...S.db.tasks.values()].find(t=>t.title==='Mac');
    assert.equal(textNote.description,'Записаться на приём в понедельник.');assert.equal(textNote.status,'idea');assert.equal(textNote.voiceNote,undefined);
    speechResult={ok:false,error:'unavailable'};
    actions['voice-note']();q('title').value='Аудио';await q('start').onclick();await q('stop').onclick();
    assert.match(q('status').textContent,/Локальное распознавание русской речи недоступно/);
    assert.equal(q('keep-audio').checked,true);
    q('keep-audio').checked=false;await q('save').onclick();
    assert.equal([...S.db.tasks.values()].find(t=>t.title==='Аудио').voiceNote.data,'data:audio/mp4;base64,AQID');
    assert.equal(S.db.tasks.size,initial+2);
    actions['voice-note']();await q('start').onclick();q('cancel').onclick();
    await Promise.resolve();assert.equal(calls.at(-1),'/api/native-voice/cancel');
    assert.equal(S.db.tasks.size,initial+2);
    let resolveStart;startGate=new Promise(resolve=>{resolveStart=resolve});
    actions['voice-note']();const starting=q('start').onclick();
    while(calls.at(-1)!=='/api/native-voice/start')await Promise.resolve();
    q('cancel').onclick();resolveStart();await starting;startGate=null;
    assert.equal(calls.at(-1),'/api/native-voice/cancel','closing during permission cancels the native session');
    assert.equal(S.db.tasks.size,initial+2);
    speechResult={ok:true,text:'Выпил два стакана воды'};
    let transcript='';
    const {openVoiceNote}=await import('../src/js/voice-note.js');
    openVoiceNote({onTranscript:t=>{transcript=t}});
    await q('start').onclick();await q('stop').onclick();
    assert.equal(q('text').value,'Выпил два стакана воды');
    await q('save').onclick();assert.equal(transcript,'Выпил два стакана воды');
    assert.equal(S.db.tasks.size,initial+2,'voice to smart entry must not create an inbox note or keep audio');
    denied=true;actions['voice-note']();await q('start').onclick();
    assert.match(q('status').textContent,/Системные настройки/);assert.equal(q('save').disabled,true);
    q('cancel').onclick();
  }finally {
    globalThis.fetch=oldFetch;globalThis.setInterval=oldSI;globalThis.setTimeout=oldST;globalThis.requestAnimationFrame=oldR;
  }
});
