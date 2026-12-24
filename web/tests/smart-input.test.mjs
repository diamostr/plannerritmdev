import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseSmartInput } from '../src/js/smart-input-parser.js';
const date='2026-12-24';
const habits=[
  {id:'water',name:'Пить воду',target:8,unit:'стак.',log:{[date]:7}},
  {id:'read',name:'Чтение',target:20,unit:'стр.'},
  {id:'med',name:'Медитация',target:1,unit:''},
  {id:'gym',name:'Тренировки',target:1,unit:''},
];
const parse=(s,h=habits,d=date)=>parseSmartInput(s,{habits:h,date:d});
test('mixed spoken Russian commands and compound numbers',()=>{
  const p=parse('Выпил два стакана воды и прочитал двадцать пять страниц, завтра стоматолог в 10');
  assert.deepEqual(p.map(a=>a.type),['habit','habit','event']);
  assert.equal(p[0].value,2);assert.equal(p[1].value,25);
  assert.deepEqual(parse('выпил два стакана воды прочитал 20 страниц завтра стоматолог в 10').map(a=>a.type),['habit','habit','event']);
  assert.deepEqual([p[2].date,p[2].start,p[2].end],['2026-12-25','10:00','11:00']);
});
test('two unqualified tasks from reported regression go to Today, water remains a tracker',()=>{
  const p=parse('прописать 1 сетап. забить 5 книг в черновики. выпил 1 стакан воды');
  assert.deepEqual(p.map(a=>a.type),['task','task','habit']);
  assert.deepEqual(p.slice(0,2).map(a=>[a.title,a.date,a.start]),[['прописать 1 сетап',date,null],['забить 5 книг в черновики',date,null]]);
  assert.equal(p[2].value,1);
  assert.equal(parse('прописать сетап завтра в 10')[0].date,'2026-12-25');
  assert.equal(parse('написать статью в 10')[0].type,'task');
  assert.equal(parse('идея для книги')[0].type,'unknown');
});
test('meditation and training mark existing binary habits, no invented records',()=>{
  const p=parse('медитировал; потренировался');
  assert.deepEqual(p.map(a=>[a.id,a.mode,a.value]),[['med','complete',1],['gym','complete',1]]);
  assert.equal(parse('медитировал',[])[0].type,'unknown');
  const arbitrary=parse('отметь привычку Чтение')[0];assert.equal(arbitrary.id,'read');assert.equal(arbitrary.value,20);assert.equal(arbitrary.mode,'complete');
});
test('units, unknowns, negative and future statements do not mutate trackers',()=>{
  assert.equal(parse('прочитал 20 страниц',[{...habits[1],unit:'мин'}])[0].type,'unknown');
  assert.equal(parse('выпил 500 мл воды')[0].type,'unknown');
  assert.equal(parse('выпил 0 стаканов воды')[0].type,'unknown');
  assert.equal(parse('не выпил 2 стакана воды')[0].type,'unknown');
  assert.equal(parse('завтра выпил 2 стакана воды')[0].type,'unknown');
  assert.equal(parse('медитировал',[habits[2],{...habits[2],id:'2'}])[0].type,'unknown');
  assert.equal(parse('спал 7 часов')[0].type,'unknown');
});
test('calendar dates, explicit task, period, invalid time and year rollover',()=>{
  const p=parse('задача на завтра написать статью с 10 до 11; завтра в 7 вечера стоматолог; событие 2027-01-02 встреча в десять утра');
  assert.deepEqual(p.map(a=>[a.type,a.date,a.start,a.end]),[['task','2026-12-25','10:00','11:00'],['event','2026-12-25','19:00','20:00'],['event','2027-01-02','10:00','11:00']]);
  assert.equal(parse('завтра в 10 встреча',habits,'2026-12-31')[0].date,'2027-01-01');
  assert.equal(parse('2026-02-30 встреча в 10')[0].type,'unknown');
  assert.equal(parse('в 25:00 встреча')[0].type,'unknown');
  assert.equal(parse('встреча с 23 до 02')[0].type,'unknown');
  assert.equal(parse('задача завтра позвонить')[0].start,null);
});
test('decimal quantity converted only between known compatible units',()=>{
  const h=[{...habits[0],unit:'мл',target:2000}];
  assert.equal(parse('выпил 0,5 литра воды',h)[0].value,500);
});
test('apply uses existing records, caps water, keeps binary complete, prevents duplicate event/task and preserves unknown as idea',async()=>{
  const oldSI=globalThis.setInterval;
  globalThis.setInterval=()=>0;globalThis.window={addEventListener(){}};globalThis.document={addEventListener(){}};globalThis.localStorage={getItem:()=>null,setItem(){}};
  try{
    const {applySmartActions}=await import('../src/js/smart-input.js');
    const maps={habits:new Map(habits.map(h=>[h.id,structuredClone(h)])),tasks:new Map(),events:new Map()};
    const store={get:(c,id)=>maps[c].get(id),all:c=>[...maps[c].values()],habitVal:(h,d)=>h.log?.[d]||0,put:(c,o)=>{o.id||=(c+maps[c].size);maps[c].set(o.id,o)},itemsForDay:d=>[...maps.events.values()].filter(e=>e.date===d).map(e=>({...e,kind:'event'})),emit(){}};
    const p=parse('выпил два стакана воды, медитировал, завтра стоматолог в 10, задача завтра написать статью в 12, идея для книги');
    assert.equal(maps.events.size,0);
    assert.deepEqual(applySmartActions(p,store),{count:5,skipped:0});
    assert.equal(maps.habits.get('water').log[date],8);
    assert.equal(maps.habits.get('med').log[date],1);
    assert.equal(maps.events.size,1);
    const task=store.all('tasks').find(t=>t.status==='planned');
    assert.deepEqual(task.scheduled,{date:'2026-12-25',start:'12:00',duration:60});
    assert.equal(store.all('tasks').find(t=>t.status==='idea').description,'идея для книги');
    assert.deepEqual(applySmartActions(p.slice(0,4),store),{count:0,skipped:4});
        const newTasks=parse('прописать 1 сетап. забить 5 книг в черновики');
    assert.deepEqual(applySmartActions(newTasks,store),{count:2,skipped:0});
    assert.equal(store.all('tasks').filter(t=>t.due===date&&t.status==='planned').length,2);
    maps.habits.get('water').unit='мл';
    assert.throws(()=>applySmartActions(p,store),/изменилась/);assert.equal(maps.tasks.size,4);
  }finally{globalThis.setInterval=oldSI;}
});
test('preview is read-only until selected actions are confirmed, cancellation leaves data intact',async()=>{
  const saved={setInterval:globalThis.setInterval,setTimeout:globalThis.setTimeout,raf:globalThis.requestAnimationFrame};
  globalThis.setInterval=()=>0;globalThis.setTimeout=()=>0;globalThis.requestAnimationFrame=()=>0;
  let activeBox;
  const make=()=>({children:[],value:'',classList:{toggle(){},add(){},remove(){}},addEventListener(){},remove(){},appendChild(){},textContent:''});
  const overlay=make(),toasts=make();
  function makeBox(){
    const elements={}; const node=(s)=>elements[s]??=make();
    const preview=node('[data-smart-preview]');let choices=[];
    Object.defineProperty(preview,'innerHTML',{set(html){choices=[...html.matchAll(/data-smart-choice="(\d+)"\s*(checked)?/g)].map(m=>({dataset:{smartChoice:m[1]},checked:!!m[2]}));}});
    preview.querySelectorAll=s=>s==='input:checked'?choices.filter(c=>c.checked):s==='input'?choices:[];
    preview.querySelector=s=>preview.querySelectorAll(s)[0]||null;
    return {querySelector(sel){return sel==='[autofocus]'?null:node(sel);}};
  }
  globalThis.document={addEventListener(){},getElementById(id){return id==='overlay'?overlay:toasts;},createElement(){let n=make();n.firstElementChild=makeBox();activeBox=n.firstElementChild;Object.defineProperty(n,'innerHTML',{set(html){const m=/<textarea[^>]*data-smart-text[^>]*>([\s\S]*?)<\/textarea>/.exec(html);if(m)n.firstElementChild.querySelector('[data-smart-text]').value=m[1];}});return n;}};
  globalThis.window={addEventListener(){}};globalThis.localStorage={getItem:()=>null,setItem(){}};
  try{
    const S=await import('../src/js/store.js');
    const {openSmartInput}=await import('../src/js/smart-input.js');
    const {today}=await import('../src/js/util.js');
    S.db.habits.clear();S.db.events.clear();S.db.tasks.clear();
    S.db.habits.set('water',{...habits[0],log:{}});
    openSmartInput('выпил два стакана воды; завтра стоматолог в 10; идея для книги');
    const q=k=>activeBox.querySelector('[data-smart-'+k+']');
    assert.equal(q('preview').querySelectorAll('input:checked').length,2);
    assert.equal(S.db.events.size,0);assert.equal(S.habitVal(S.get('habits','water'),today()),0);
    q('cancel').onclick();assert.equal(S.db.events.size,0);
    openSmartInput('выпил два стакана воды; завтра стоматолог в 10; идея для книги');
    const choices=q('preview').querySelectorAll('input');
    choices[1].checked=false;choices[1].onchange();assert.equal(q('apply').disabled,false);
    q('apply').onclick();
    assert.equal(S.habitVal(S.get('habits','water'),today()),2);
    assert.equal(S.db.events.size,0);assert.equal(S.db.tasks.size,0);
  }finally{globalThis.setInterval=saved.setInterval;globalThis.setTimeout=saved.setTimeout;globalThis.requestAnimationFrame=saved.raf;}
});
