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
    let html=view.html();
    assert.match(html,/Доброе утро, Дмитрий &lt;test&gt;/);assert.match(html,/data-act="quick-capture"/);assert.match(html,/data-act="voice-note"/);
    assert.ok(html.indexOf('data-act="quick-capture"') < html.indexOf('Сад привычек'));assert.ok(html.indexOf('data-act="voice-note"') < html.indexOf('Сад привычек'));
    assert.doesNotMatch(html,/Главные 3|today-mood/);assert.match(html,/Задачи на сегодня/);assert.match(html,/Расписание/);
    assert.match(html,/5\/20 стр\./);assert.match(html,/1 из 2 привычек/);assert.match(html,/data-act="water-add"/);assert.match(html,/an-bloom/);
    for(const mode of ['morning','day','evening','night']){
      S.db.settings.get('main').animationMode=mode;html=view.html();
      assert.match(html,new RegExp('data-v="'+mode+'" aria-label="[А-Яа-я]+" title="[А-Яа-я]+" aria-pressed="true"'));
    }
    S.db.settings.get('main').theme='aurora';html=view.html();assert.match(html,/Главные 3/);assert.match(html,/today-mood/);assert.doesNotMatch(html,/animation-today/);
    assert.ok(actions['voice-note']);
    assert.equal(S.db.habits.size,3);assert.equal(S.db.habits.get('a').log[k],1);
  } finally {globalThis.setInterval=si;globalThis.requestAnimationFrame=raf;}
});
