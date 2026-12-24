import { test } from 'node:test';
import assert from 'node:assert/strict';

test('task context menu shows one delete action before priority/status and supports undo',async()=>{
  const timers={setInterval:globalThis.setInterval,setTimeout:globalThis.setTimeout,raf:globalThis.requestAnimationFrame};
  globalThis.setInterval=()=>0;globalThis.setTimeout=()=>0;globalThis.requestAnimationFrame=()=>0;
  globalThis.window={addEventListener(){}};
  globalThis.localStorage={getItem:()=>null,setItem(){}};
  globalThis.innerWidth=1000;globalThis.innerHeight=700;
  const elements=[];
  const make=()=>({
    style:{},children:[],events:{},offsetWidth:200,offsetHeight:500,
    addEventListener(name,fn){this.events[name]=fn;},remove(){},
    appendChild(child){this.children.push(child);},
    querySelector(sel){if(sel==='button')return this.button??={};return null;},
  });
  const body=make(),toasts=make();
  globalThis.document={addEventListener(){},body,getElementById(id){return toasts;},createElement(){const e=make();elements.push(e);return e;}};
  try{
    const S=await import('../src/js/store.js');
    const {taskContextMenu}=await import('../src/js/views/tasks.js');
    S.db.settings.set('main',{id:'main',columns:[{id:'planned',name:'В планах',color:'sky'},{id:'done',name:'Готово',color:'sage'}]});
    const task={id:'demo',title:'Прописать сетап',status:'planned'};
    S.db.tasks.set(task.id,task);
    const el=taskContextMenu(task,40,40), html=el.innerHTML;
    assert.equal((html.match(/Удалить задачу/g)||[]).length,1);
    assert.ok(html.indexOf('Удалить задачу')<html.indexOf('Важность'));
    const index=[...html.matchAll(/data-i="(\d+)"[^>]*>([\s\S]*?)(?=<\/div>)/g)].find(m=>m[2].includes('Удалить задачу'))?.[1];
    assert.ok(index);
    el.events.click({target:{closest:()=>({dataset:{i:index}})}});
    assert.equal(S.get('tasks',task.id),undefined);
    const toast=toasts.children.at(-1);
    assert.match(toast.innerHTML,/Задача удалена/);
    toast.button.onclick();
    assert.equal(S.get('tasks',task.id).title,task.title);
  }finally{
    globalThis.setInterval=timers.setInterval;globalThis.setTimeout=timers.setTimeout;globalThis.requestAnimationFrame=timers.raf;
  }
});
