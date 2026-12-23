import { test } from 'node:test';
import assert from 'node:assert/strict';

test('calendar modal creates scheduled tasks, converts a one-off event once, and preserves recurring events', async () => {
  const storage = new Map(), requests = [];
  globalThis.localStorage = { getItem:k=>storage.get(k)||null, setItem:(k,v)=>storage.set(k,v), removeItem:k=>storage.delete(k) };
  const el = () => ({ classList:{toggle(){},add(){},remove(){}},textContent:'',value:'',disabled:false,children:[],querySelectorAll(){return[]},addEventListener(){},remove(){},appendChild(){} });
  let current, markup;
  function tree(html) {
    const map = new Map();
    const find = sel => {
      if (!map.has(sel)) map.set(sel,el());
      return map.get(sel);
    };
    const form = find('form');
    form.values = {};
    form.querySelector = sel => sel==='[name=kind]'&&!html.includes('name="kind"') ? null : find(sel);
    form.querySelectorAll = () => [];
    form.reportValidity = () => true;
    return {querySelector(sel) {
      if (sel==='[autofocus]') return null;
      if (sel==='[data-x=convert]'&&!html.includes('data-x="convert"')) return null;
      if (sel==='[data-x=del]'&&!html.includes('data-x="del"')) return null;
      return find(sel);
    },querySelectorAll(){return[]},form,find};
  }
  const overlay=el(),toast=el();
  globalThis.window={addEventListener(){}};
  globalThis.document={addEventListener(){},documentElement:{classList:{contains:()=>false}},
    getElementById(id){return id==='overlay'?overlay:toast},createElement(){
      const wrap=el();
      Object.defineProperty(wrap,'innerHTML',{set(h){markup=h;current=tree(h);wrap.firstElementChild=current;}});
      return wrap;
    }};
  const OldFormData=globalThis.FormData,oldTimer=globalThis.setTimeout,oldInterval=globalThis.setInterval,oldRaf=globalThis.requestAnimationFrame,oldFetch=globalThis.fetch;
  globalThis.FormData=class { constructor(form){this.form=form} [Symbol.iterator](){return Object.entries(this.form.values)[Symbol.iterator]()} };
  globalThis.setTimeout=()=>0;globalThis.setInterval=()=>0;globalThis.requestAnimationFrame=()=>0;
  let fail=false;
  globalThis.fetch=async(url,opts)=>{
    requests.push({url,opts});
    if(opts?.method==='POST'){
      if(fail)return {ok:false,status:409};
      const body=JSON.parse(opts.body);
      return {ok:true,json:async()=>({ok:true,task:body.task})};
    }
    return {ok:true,json:async()=>({})};
  };
  try {
    const S=await import('../src/js/store.js');
    const {eventModal}=await import('../src/js/ui.js');
    const date='2026-12-24';
    const form={title:'Написать статью Б17',date,start:'10:00',end:'11:00',projectId:'blog',notes:'План статьи',repeat:'',remind:'15'};
    eventModal({date,start:'10:00',end:'11:00'});
    assert.match(markup,/Событие<\/option><option value="task">Задача/);
    current.find('[name=kind]').value='task';current.find('[name=kind]').onchange();
    current.form.values={...form,kind:'task'};
    current.form.onsubmit({preventDefault(){},target:current.form});
    assert.equal(S.all('events').length,0);
    let task=S.tasksForDay(date)[0];
    assert.equal(task.title,form.title);
    assert.deepEqual(task.scheduled,{date,start:'10:00',duration:60});
    assert.equal(task.due,date);assert.equal(task.description,form.notes);
    assert.equal(S.itemsForDay(date).length,1);
    S.toggleTask(task.id);
    assert.equal(S.itemsForDay(date)[0].done,true);

    const event={...form,id:'event1',title:'Редактура',updatedAt:123};
    S.db.events.set(event.id,event);
    eventModal({id:event.id});
    assert.match(markup,/Преобразовать в задачу/);
    current.form.values={...event,notes:'Редактируемая заметка'};
    await current.find('[data-x=convert]').onclick();
    assert.equal(S.get('events',event.id),undefined);
    task=S.get('tasks',event.id);
    assert.equal(task.description,'Редактируемая заметка');
    assert.equal(task.projectId,'blog');assert.equal(task.convertedFromEventId,event.id);
    assert.equal(S.itemsForDay(date).filter(i=>i.id===event.id).length,1);
    assert.equal(S.itemsForDay(date).find(i=>i.id===event.id).kind,'task');
    const post=requests.find(r=>r.opts?.method==='POST');
    assert.equal(post.url,'/api/c/events/event1');
    assert.equal(JSON.parse(post.opts.body).expectedUpdatedAt,123);

    const repeating={...event,id:'series',repeat:'weekly'};
    S.db.events.set(repeating.id,repeating);
    eventModal({id:repeating.id});
    assert.match(markup,/повторяющееся событие/);
    assert.equal(current.querySelector('[data-x=convert]'),null);
    assert.equal(S.get('events','series'),repeating);
    assert.ok(S.itemsForDay('2026-12-31').some(i=>i.id==='series'));

    const conflict={...event,id:'conflict'};
    S.db.events.set(conflict.id,conflict);
    eventModal({id:conflict.id});
    current.form.values=conflict;fail=true;
    await current.find('[data-x=convert]').onclick();
    assert.equal(S.get('events','conflict'),conflict);
    assert.equal(S.get('tasks','conflict'),undefined);
    assert.match(current.find('[data-convert-status]').textContent,/Событие изменилось/);

    fail=false;eventModal({date});
    current.find('[name=kind]').value='task';current.find('[name=kind]').onchange();
    current.form.values={...form,kind:'task',title:'Весь день',allDay:'on',start:'',end:''};
    current.form.onsubmit({preventDefault(){},target:current.form});
    const allDay=S.tasksForDay(date).find(t=>t.title==='Весь день');
    assert.equal(allDay.scheduled,null);assert.equal(allDay.due,date);
    assert.ok(!S.itemsForDay(date).some(i=>i.id===allDay.id));
  } finally {
    globalThis.FormData=OldFormData;globalThis.setTimeout=oldTimer;globalThis.setInterval=oldInterval;globalThis.requestAnimationFrame=oldRaf;globalThis.fetch=oldFetch;
  }
});
