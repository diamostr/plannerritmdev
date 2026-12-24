import * as S from './store.js';
import { esc, today } from './util.js';
import { act, ic, modal, toast, calendarTaskFromEvent } from './ui.js';
import { parseSmartInput } from './smart-input-parser.js';
import { openVoiceNote } from './voice-note.js';

const taskBase = (title,description='') => ({title,description,priority:0,projectId:'',tags:[],subtasks:[],comments:[],order:Date.now()});
const formatDate = d => d.split('-').reverse().join('.');
function description(a) {
  if(a.type==='habit')return `${a.name} · ${formatDate(a.date)} · ${a.mode==='complete'?'отметить выполнение': '+'+a.value+' '+a.unit}${a.kind==='water'?' (до дневной нормы)':''}`;
  if(a.type==='unknown')return a.reason+' Выберите, куда сохранить.';
  return `${a.type==='task'?'Задача':'Событие'} · ${formatDate(a.date)}${a.start?' · '+a.start+'–'+a.end:''}`;
}
// Confirmed actions use the existing local store; calendar tasks and scheduled
// events follow the same document shape as the ordinary create dialog.
export function applySmartActions(actions, store=S) {
  // Reject stale or archived habits before writing any selected change.
  for(const a of actions.filter(a=>a.type==='habit')){
    const h=store.get('habits',a.id);
    if(!h||h.archived||h.name!==a.name|| (Number(h.target)||1)!==a.target || (h.unit||'')!==a.unit)throw new Error('Привычка изменилась. Разберите текст повторно.');
  }
  let count=0, skipped=0;
  for(const a of actions){
    if(a.type==='habit'){
      const h=store.get('habits',a.id), v=Number(store.habitVal(h,a.date))||0;
      const next=a.mode==='complete'?Math.max(v,a.value):a.kind==='water'?Math.max(v,Math.min(a.target,v+a.value)):v+a.value;
      if(next===v){skipped++;continue;}
      store.put('habits',{...h,log:{...(h.log||{}),[a.date]:next},lastTick:Date.now()},true);count++;
    }else if(a.type==='unknown'){
      store.put('tasks',{...taskBase(a.source.slice(0,90),a.source),status:'idea',due:null,tags:['Умный ввод']},true);count++;
    }else{
      const dup=a.type==='event'
        ?store.itemsForDay(a.date).some(i=>i.kind==='event'&&i.title.toLowerCase()===a.title.toLowerCase()&&(i.start||'')===(a.start||''))
        :store.all('tasks').some(t=>t.title.toLowerCase()===a.title.toLowerCase()&&t.due===a.date&&(t.scheduled?.start||'')===(a.start||''));
      if(dup){skipped++;continue;}
      if(a.type==='task')store.put('tasks',calendarTaskFromEvent({title:a.title,date:a.date,start:a.start,end:a.end,allDay:!a.start}),true);
      else store.put('events',{title:a.title,date:a.date,start:a.start||'',end:a.end||'',allDay:!a.start,projectId:'',notes:'',color:'sky',remind:15,repeat:'',online:false},true);
      count++;
    }
  }
  store.emit();return {count,skipped};
}

export function openSmartInput(initial='', record=false) {
  modal(`<div class="p-6 flex flex-col gap-4">
    <div class="flex items-center gap-2 text-h2">${ic('auto_awesome','text-primary')}Умный ввод</div>
    <p class="text-sm2 text-muted">Расскажите, что сделали или запланировали. Простые команды разбираются локально, без ИИ и интернета. Проверьте результат перед сохранением.</p>
    <textarea autofocus class="inp" rows="4" maxlength="10000" data-smart-text placeholder="Выпил два стакана воды, медитировал, завтра стоматолог в 10">${esc(initial)}</textarea>
    <div class="flex gap-2 flex-wrap"><button class="btn-primary" data-smart-parse>${ic('auto_awesome','text-[18px]')}Разобрать</button><button class="btn-ghost" data-smart-voice>${ic('mic','text-[18px]')}Продиктовать</button></div>
    <div class="text-sm2 text-muted">Примеры: «прописать сетап, забить 5 книг в черновики», «выпил 2 стакана воды», «завтра стоматолог в 10». Задачи без даты запланированы на сегодня. Незнакомый текст можно сохранить во «Входящие».</div>
    <div data-smart-preview class="flex flex-col gap-2" aria-live="polite"></div>
    <div data-smart-status class="text-sm2 text-muted" role="status"></div>
    <div class="flex justify-end gap-2"><button class="btn-ghost" data-smart-cancel>Отмена</button><button class="btn-primary" data-smart-apply disabled>Применить выбранное</button></div>
    </div>`,{width:640,bind:(b,close)=>{
      const q=s=>b.querySelector('[data-smart-'+s+']');
      let plan=[],parsedText='',parsedDate='',applied=false;
      const reset=()=>{plan=[];parsedText='';q('preview').innerHTML='';q('status').textContent='';q('apply').disabled=true};
      const parse=()=>{
        reset();
        parsedText=q('text').value.trim();if(!parsedText){q('status').textContent='Введите команду.';return;}
        parsedDate=today();
        plan=parseSmartInput(parsedText,{habits:S.habits(),date:parsedDate});
        if(!plan.length){q('status').textContent='Нет команд для разбора.';return;}
        q('preview').innerHTML=plan.map((a,i)=>`<label class="flex gap-3 items-start p-3 rounded-md border border-line bg-subtle/50"><input type="checkbox" data-smart-choice="${i}" ${a.type==='unknown'?'':'checked'}><span class="min-w-0"><span class="text-title break-words">${esc(a.title||a.source)}</span><span class="block text-sm2 text-muted mt-1">${esc(description(a))}</span>${a.type==='unknown'?`<select class="inp mt-2" data-smart-destination aria-label="Куда сохранить: ${esc(a.source)}"><option value="note">Заметка во «Входящих»</option><option value="task">Задача на сегодня</option></select>`:''}</span></label>`).join('');
        const check=()=>q('apply').disabled=!q('preview').querySelector('input:checked');
        q('preview').querySelectorAll('input').forEach(x=>x.onchange=check);
        q('preview').querySelectorAll('[data-smart-destination]').forEach(x=>x.onchange=()=>{const checkbox=x.closest('label')?.querySelector('input');if(checkbox)checkbox.checked=true;check();});check();
      };
      q('text').oninput=reset;q('parse').onclick=parse;q('cancel').onclick=close;
      const voice=()=>openVoiceNote({onTranscript:txt=>{q('text').value=(q('text').value.trim()?q('text').value.trim()+'; ':'')+txt;parse();}});
      q('voice').onclick=voice;
      q('apply').onclick=()=>{
        if(applied||!plan.length)return;
        if(parsedText!==q('text').value.trim()||parsedDate!==today()){parse();q('status').textContent='Текст или дата изменились. Проверьте новый результат.';return;}
        const selected=[...q('preview').querySelectorAll('input:checked')].map(x=>{
          const a=plan[Number(x.dataset.smartChoice)];
          const destination=x.closest?.('label')?.querySelector('[data-smart-destination]')?.value;
          return a?.type==='unknown'&&destination==='task'?{type:'task',source:a.source,title:a.source,date:parsedDate,start:null,end:null}:a;
        }).filter(Boolean);
        if(!selected.length)return;
        applied=true;q('apply').disabled=true;
        try{const result=applySmartActions(selected);close();toast(`Сохранено: ${result.count}${result.skipped?' · пропущено (уже выполнено или есть запись): '+result.skipped:''}`);}
        catch(e){applied=false;parse();q('status').textContent=e.message||'Не удалось сохранить.';}
      };
      if(initial.trim())parse();
      if(record)voice();
    }});
}
act('smart-input',()=>openSmartInput());
act('smart-input-voice',()=>openSmartInput('',true));
export function smartInputBar() {
  return `<form class="card p-3 flex flex-wrap items-center gap-2 w-full" data-smart-bar><label class="sr-only" for="smart-day-input">Умный ввод</label><span class="text-primary">${ic('auto_awesome','text-[20px]')}</span><input id="smart-day-input" class="inp flex-1 min-w-[120px]" name="smart" placeholder="Расскажи о своём дне…" maxlength="10000" autocomplete="off"><button class="icon-btn" type="button" data-act="smart-input-voice" title="Продиктовать" aria-label="Продиктовать">${ic('mic')}</button><button class="btn-primary" type="submit">Разобрать</button></form>`;
}
export function mountSmartInput(root) {
  const f=root.querySelector('[data-smart-bar]');if(!f)return;
  f.onsubmit=e=>{e.preventDefault();const text=f.elements.smart.value.trim();if(text){openSmartInput(text);f.elements.smart.value='';}else openSmartInput();};
  // Preserve typed text when opening the microphone, too.
  const button=f.querySelector('[data-act="smart-input-voice"]');
  button.removeAttribute('data-act');
  button.onclick=()=>{const text=f.elements.smart.value.trim();openSmartInput(text,true);f.elements.smart.value='';};
}
