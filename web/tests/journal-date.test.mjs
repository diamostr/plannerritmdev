import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('journal route opens the real local day, preserves explicit history, and never creates an empty record', async () => {
  process.env.TZ = 'Asia/Ho_Chi_Minh';
  let clock = Date.parse('2026-12-23T16:59:30Z');
  const RealDate=Date, realInterval=setInterval, realTimeout=setTimeout, realRAF=globalThis.requestAnimationFrame;
  globalThis.Date=class extends RealDate { constructor(...args){super(...(args.length?args:[clock]));} static now(){return clock;} };
  globalThis.window={addEventListener(){},matchMedia(){return {matches:false,addEventListener(){}};}};
  globalThis.localStorage={getItem:k=>k==='ritm-ui'?'{"journalDate":"2026-11-28"}':null,setItem(){}};
  globalThis.document={addEventListener(){},documentElement:{classList:{contains(){return false}}},querySelector(){return null;}};
  globalThis.location={hash:'#/journal'};
  globalThis.setInterval=globalThis.setTimeout=globalThis.requestAnimationFrame=()=>0;
  try {
    const S=await import('../src/js/store.js');
    const {ui,actions,navigate}=await import('../src/js/ui.js');
    const {today}=await import('../src/js/util.js');
    const {default:view,journalDateForRoute}=await import('../src/js/views/journal.js');
    S.db.settings.set('main',{id:'main',theme:'animation'});
    S.db.journal.set('2026-11-28',{id:'2026-11-28',date:'2026-11-28',text:'Историческая запись',mood:4});
    assert.equal(ui.journalDate,'2026-11-28');
    let html=view.html(); view.mount();
    assert.equal(today(),'2026-12-23');
    assert.equal(ui.journalDate,'2026-12-23');
    assert.match(html,/<h2 class="text-h1">23 декабря, среда<\/h2>/);
    assert.match(html,/!border-primary !border-2" data-act="j-open" data-d="2026-12-23"/);
    assert.equal(S.db.journal.size,1);

    // Date rollover occurs at midnight in Vietnam, still the 23rd in UTC.
    clock += 60_000;
    assert.equal(today(),'2026-12-24');
    // User typing into old, still visible form does not corrupt the new day.
    actions['j-text']({value:'Написано до обновления формы'});
    assert.equal(S.get('journal','2026-12-23').text,'Написано до обновления формы');
    assert.equal(S.get('journal','2026-12-24'),undefined);
    html=view.html(); view.mount();
    assert.match(html,/<h2 class="text-h1">24 декабря, четверг<\/h2>/);
    assert.match(html,/!border-primary !border-2" data-act="j-open" data-d="2026-12-24"/);
    assert.equal(S.db.journal.size,2);
    actions['j-open']({dataset:{d:'2026-11-28'}});
    assert.equal(location.hash,'#/journal?date=2026-11-28');
    html=view.html();
    assert.match(html,/<h2 class="text-h1">28 ноября, суббота<\/h2>/);
    assert.match(html,/Историческая запись/);
    assert.equal(ui.journalDate,'2026-11-28');
    actions['j-text']({value:'Обновлена историческая запись'});
    assert.equal(S.get('journal','2026-11-28').text,'Обновлена историческая запись');
    assert.equal(S.get('journal','2026-12-24'),undefined);
    clock+=86400000; // deliberate history selection survives midnight
    assert.match(view.html(),/<h2 class="text-h1">28 ноября, суббота<\/h2>/);
    navigate('today');
    navigate('journal');
    assert.match(view.html(),/<h2 class="text-h1">25 декабря, пятница<\/h2>/);
    assert.equal(S.db.journal.size,2);
    // Explicit navigation from search, notification or deep link.
    navigate('journal?date=2026-11-28');
    assert.match(view.html(),/<h2 class="text-h1">28 ноября, суббота<\/h2>/);
    actions['j-date']({value:'2026-12-23'});
    assert.equal(location.hash,'#/journal?date=2026-12-23');
    assert.match(view.html(),/<h2 class="text-h1">23 декабря, среда<\/h2>/);
    actions['j-open']({dataset:{d:'2026-12-25'}});
    assert.equal(location.hash,'#/journal');
    assert.match(view.html(),/<h2 class="text-h1">25 декабря, пятница<\/h2>/);
    for(const invalid of ['2026-11-31','2026-2-3','2026-12-26','abc','']) assert.equal(journalDateForRoute('#/journal?date='+invalid),'2026-12-25');
    assert.equal(S.db.journal.size,2);
  } finally {
    globalThis.Date=RealDate; globalThis.setInterval=realInterval;globalThis.setTimeout=realTimeout;globalThis.requestAnimationFrame=realRAF;
  }
});

test('shell route integration refreshes on same-view date navigation and local-day rollover',()=>{
  const source=readFileSync(new URL('../src/js/main.js',import.meta.url),'utf8');
  assert.match(source,/route\(\) === lastRoute && location.hash === lastHash/);
  assert.match(source,/lastRoute = r; lastHash = location.hash;/);
  assert.match(source,/label: 'Запись в дневнике', onClick: \(\) => navigate\('journal'\)/);
  assert.match(source,/navigate\('journal\?date=' \+ encodeURIComponent\(j.date\)\)/);
  assert.match(source,/n.route && navigate\(n.route\)/);
  assert.match(source,/window.addEventListener\('focus', refreshClock\)/);
  assert.match(source,/setInterval\(refreshClock, 60000\)/);
});
