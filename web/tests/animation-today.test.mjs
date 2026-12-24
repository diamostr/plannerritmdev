import { test } from 'node:test';
import assert from 'node:assert/strict';

test('real Today view keeps original themes intact and uses existing store data in Animation', async()=>{
  globalThis.window={addEventListener(){}};
  globalThis.localStorage={getItem:()=>null,setItem(){}};
  globalThis.document={addEventListener(){},documentElement:{classList:{contains(){return false}},dataset:{}},querySelectorAll:()=>[]};
  const si=globalThis.setInterval, raf=globalThis.requestAnimationFrame;
  globalThis.setInterval=()=>0;globalThis.requestAnimationFrame=()=>0;
  try {
    const S=await import('../src/js/store.js');const {today}=await import('../src/js/util.js');
    const {default:view}=await import('../src/js/views/today.js');const {actions}=await import('../src/js/ui.js');
    const {W}=await import('../src/js/weather.js'); W.key='auto'; W.at=Date.now(); W.loc={name:'Демо'}; W.data={temp:23,feels:23,code:0,isDay:true,wind:0};
    S.db.settings.set('main',{id:'main',name:'Дмитрий <test>',theme:'animation',animationMode:'morning',dayStart:8,dayEnd:20});
    const k=today();
    S.db.habits.set('a',{id:'a',name:'Тренировка',target:1,log:{[k]:1},order:1});
    S.db.habits.set('b',{id:'b',name:'Чтение',target:20,unit:'стр.',log:{[k]:5},order:2});
    S.db.habits.set('w',{id:'w',name:'Пить воду',icon:'water_drop',target:8,log:{[k]:4},order:3});
    S.db.tasks.set('task-a',{id:'task-a',title:'Встреча',due:k,status:'planned',subtasks:[],priority:1});
    S.db.tasks.set('task-b',{id:'task-b',title:'Готово <x>',due:k,status:'done',doneAt:Date.now()-2000,subtasks:[],priority:2});
    let html=view.html();
    assert.match(html,/Доброе утро, Дмитрий &lt;test&gt;/);assert.match(html,/data-act="quick-capture"/);assert.match(html,/data-act="voice-note"/);
    assert.ok(html.indexOf('data-act="quick-capture"') < html.indexOf('Сад привычек'));assert.ok(html.indexOf('data-act="voice-note"') < html.indexOf('Сад привычек'));
    assert.doesNotMatch(html,/Главные 3|today-mood|Благодарность дня/);assert.match(html,/Задачи на сегодня/);assert.match(html,/Расписание/);
    assert.match(html,/5\/20 стр\./);assert.match(html,/1 из 2 привычек/);assert.match(html,/data-act="water-add"/);assert.match(html,/data-tree-stage="1"/);assert.match(html,/data-tree-stage="0"/);
    assert.match(html,/an-task-grid/);assert.doesNotMatch(html,/an-task-card an-done/);assert.match(html,/an-task-bloom/);
    // All reward flowers are in the same garden as the habit trees, rather
    // than in a second row or duplicated as large illustrations on Today cards.
    const garden = source => source.match(/<div class="an-garden an-mixed-garden" aria-label="Общий сад привычек и выполненных задач">([\s\S]*?)<\/div>/)?.[1]||'';
    const plants = source => [...garden(source).matchAll(/<svg class="(an-tree[^"]*|an-plant an-bloom an-task-bloom[^"]*)"/g)].map(m=>m[1].startsWith('an-tree')?'tree':'flower');
    assert.deepEqual(plants(html),['tree','flower','tree']);
    assert.doesNotMatch(html,/an-tree-row|an-flower-row|class="an-task-flower"/);
    assert.equal((html.match(/an-task-bloom/g)||[]).length,1);
    assert.doesNotMatch(html,/class="an-garden-earned"|Цветок получен · в саду/);
    assert.match(garden(html),/class="an-garden-flower" data-ctx="task-b" data-act="open-task-modal" data-id="task-b"/);
    assert.match(html,/data-act="garden-completed"/);
    assert.match(html,/Готово &lt;x&gt;/);assert.doesNotMatch(html,/Готово <x>/);
    assert.match(garden(html),/aria-label="Выполнено: Готово &lt;x&gt;"/);
    assert.match(html,/data-id="task-a" aria-label="Выполнить задачу/);
    assert.match(html,/class="an-upper an-today-zones"/);assert.match(html,/class="an-main-zones"/);
    assert.match(html,/aria-label="Сад привычек"/);assert.match(html,/class="an-water an-day-side"/);
    assert.ok(html.indexOf('Сад привычек') < html.indexOf('Задачи на сегодня'));
    assert.ok(html.indexOf('Задачи на сегодня') < html.indexOf('class="an-water an-day-side"'));
    const zones = source => [...source.matchAll(/data-task-zone="(open|done)"[^>]*>([\s\S]*?)<\/section>/g)].map(m=>[m[1],m[2]]);
    let [pending,completed]=zones(html);
    assert.equal(pending[0],'open'); assert.match(pending[1],/К выполнению/);assert.match(pending[1],/task-a/);assert.doesNotMatch(pending[1],/task-b|an-task-bloom/);
    assert.equal(completed,undefined);assert.doesNotMatch(html,/Выполнено · цветы|Завершённые задачи появятся здесь|За каждую выполненную задачу/);
    S.db.tasks.get('task-a').status='done';S.db.tasks.get('task-a').doneAt=Date.now();
    [pending,completed]=zones(view.html());assert.match(pending[1],/Все задачи выполнены/);assert.equal(completed,undefined);assert.match(garden(view.html()),/data-ctx="task-a"/);assert.equal(plants(view.html()).filter(t=>t==='flower').length,2);
    S.db.tasks.get('task-a').status='planned';S.db.tasks.get('task-a').doneAt=null;
    assert.deepEqual(plants(view.html()),['tree','flower','tree']);
    // No arbitrary 32-flower truncation. Large daily reward counts and empty
    // gardens still render every earned flower with no separate flower strip.
    for(let i=0;i<35;i++)S.db.tasks.set('reward-'+i,{id:'reward-'+i,title:'Готово '+i,due:k,status:'done',doneAt:Date.now()-5000,subtasks:[]});
    assert.equal(plants(view.html()).filter(t=>t==='flower').length,36);
    const hA=S.db.habits.get('a'),hB=S.db.habits.get('b');
    S.db.habits.delete('a');S.db.habits.delete('b');
    assert.equal(plants(view.html()).length,36);
    assert.ok(plants(view.html()).every(t=>t==='flower'));
    S.db.habits.set('a',hA);S.db.habits.set('b',hB);
    for(let i=0;i<35;i++)S.db.tasks.delete('reward-'+i);

    for(const mode of ['morning','day','evening','night']){
      S.db.settings.get('main').animationMode=mode;html=view.html();
      assert.match(html,new RegExp('data-v="'+mode+'" aria-label="[А-Яа-я]+" title="[А-Яа-я]+" aria-pressed="true"'));
    }
    const {default:tasks}=await import('../src/js/views/tasks.js');const {default:habits}=await import('../src/js/views/habits.js');const {ui}=await import('../src/js/ui.js');
    ui.taskView='list';html=tasks.html();assert.match(html,/an-task-list/);assert.match(html,/an-task-card an-done/);assert.match(html,/class="an-task-flower"/);assert.match(html,/data-act="task-open" data-id="task-a"/);assert.match(html,/class="px-6 pb-6 an-task-list an-task-zones"/);assert.match(html,/class="an-task-zone an-task-zone-done"/);
    assert.match(habits.html(),/an-habit-track-tree/);
    ui.taskView='kanban';S.db.settings.get('main').columns=[{id:'planned',name:'План',color:'sage'},{id:'done',name:'Готово',color:'lavender'}];assert.match(tasks.html(),/an-kanban-reward/);
    S.db.settings.get('main').theme='aurora';ui.taskView='list';assert.doesNotMatch(tasks.html(),/an-task-list/);assert.doesNotMatch(habits.html(),/an-habit-track-tree/);html=view.html();assert.match(html,/Главные 3/);assert.match(html,/today-mood/);assert.match(html,/Благодарность дня/);assert.doesNotMatch(html,/animation-today/);
    assert.ok(actions['voice-note']);
    assert.equal(S.db.habits.size,3);assert.equal(S.db.habits.get('a').log[k],1);
  } finally {globalThis.setInterval=si;globalThis.requestAnimationFrame=raf;}
});
