// Local, deterministic parser. It proposes changes, never mutates storage or calls the network.
const normalize = s => String(s || '').toLowerCase().replace(/ё/g,'е').trim();
const numbers = {один:1,одна:1,одно:1,одну:1,два:2,две:2,три:3,четыре:4,пять:5,шесть:6,семь:7,восемь:8,девять:9,десять:10,одиннадцать:11,двенадцать:12,пятнадцать:15,двадцать:20,тридцать:30,сорок:40,пятьдесят:50,шестьдесят:60,сто:100};
const NUM = '(?:\\d+(?:[.,]\\d+)?|(?:двадцать|тридцать|сорок|пятьдесят|шестьдесят)\\s+(?:один|одна|одно|одну|два|две|три|четыре|пять|шесть|семь|восемь|девять)|'+Object.keys(numbers).join('|')+')';
const nval = n => {const x=normalize(n);return numbers[x]??(x.includes(' ')?x.split(/\s+/).reduce((v,w)=>v+(numbers[w]??NaN),0):Number(x.replace(',','.')));};
const validDate = s => {
  const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if(!m)return false;
  const d=new Date(+m[1],+m[2]-1,+m[3],12);
  return d.getFullYear()===+m[1]&&d.getMonth()===+m[2]-1&&d.getDate()===+m[3];
};
const dayKey = d => [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
function shift(date,n){const [y,m,d]=date.split('-').map(Number);return dayKey(new Date(y,m-1,d+n,12));}
const kindOfUnit = s => {
  const x=normalize(s);
  if(/^стак/.test(x))return 'glass';
  if(/^страниц|^стр\.?$/.test(x))return 'page';
  if(/^мин/.test(x))return 'minute';
  if(/^час/.test(x))return 'hour';
  if(/^мл|^миллилитр/.test(x))return 'ml';
  if(/^л\.?$|^литр/.test(x))return 'liter';
  if(/^раз|^трениров/.test(x))return 'count';
  return x ? 'other' : 'count';
};
const habitsByKind = (habits,kind) => habits.filter(h=>{
  const name=normalize(h.name);
  if(kind==='water')return h.icon==='water_drop'||/^(?:пить\s+)?вод[ауы]$|^вода\b|^water$/.test(name);
  if(kind==='reading')return /чтен|чита|прочита/.test(name);
  if(kind==='meditation')return /медитац|медитир/.test(name);
  if(kind==='workout')return /трениров|спорт|зарядк/.test(name);
  return false;
});
function resolveHabit(habits,kind,amount,unit,date,source){
  const candidates=habitsByKind(habits,kind);
  if(candidates.length!==1)return {type:'unknown',source,reason:candidates.length?'Есть несколько подходящих привычек. Уточните вручную.':'Подходящая привычка не создана.'};
  const h=candidates[0], target=Number(h.target)||1, hu=kindOfUnit(h.unit);
  if(!Number.isFinite(amount)||amount<=0||amount>100000)return {type:'unknown',source,reason:'Некорректное количество.'};
  let value=amount, mode='add';
  if(target===1 && (hu==='count'||!h.unit)){value=1;mode='complete';}
  else if(kind==='water' && hu==='glass' && unit==='glass'){}
  else if(hu===unit && hu!=='other'){}
  else if(hu==='minute'&&unit==='hour')value*=60;
  else if(hu==='hour'&&unit==='minute')value/=60;
  else if(hu==='ml'&&unit==='liter')value*=1000;
  else if(hu==='liter'&&unit==='ml')value/=1000;
  else return {type:'unknown',source,reason:'Единицы не совпадают с привычкой «'+h.name+'» ('+(h.unit||'отметки')+').'};
  return {type:'habit',source,id:h.id,name:h.name,date,value,mode,target,unit:h.unit||'',kind};
}
function splitCommands(raw){
  // Split only on separators and conjunctions starting a supported new statement.
  return String(raw||'').split(/\r?\n|;|[!?]+|\.(?=\s|$)|,(?!\d)|\s+и\s+(?=(?:выпил[а]?|пил[а]?|прочитал[а]?|читал[а]?|медитировал[а]?|тренировал(?:ся|ась)|потренировал(?:ся|ась)|сегодня|завтра|послезавтра|вчера|добавь|создай|задача|событие|напомни|отметь)(?:\s|$))/iu).map(s=>s.trim()).filter(Boolean);
}
function extractDate(text,base){
  const word=/^(?:на\s+)?(сегодня|завтра|послезавтра|вчера)\s+/iu.exec(text);
  if(word)return {date:shift(base,{сегодня:0,завтра:1,послезавтра:2,вчера:-1}[normalize(word[1])]),rest:text.slice(word[0].length),explicit:true};
  const iso=/^(\d{4}-\d{2}-\d{2})\s+/u.exec(text);
  if(iso)return {date:iso[1],rest:text.slice(iso[0].length),explicit:true};
  const local=/^(\d{1,2})\.(\d{1,2})(?:\.(\d{4}))?\s+/u.exec(text);
  if(local){
    const yr=local[3]||base.slice(0,4);
    return {date:yr+'-'+local[2].padStart(2,'0')+'-'+local[1].padStart(2,'0'),rest:text.slice(local[0].length),explicit:true};
  }
  return {date:base,rest:text,explicit:false};
}
const hm=(h,m='0',period='')=>{
  let hour=nval(h);const minute=Number(m);
  if(period==='вечера'||period==='дня'){if(hour>=1&&hour<12)hour+=12;}
  if(period==='ночи'&&hour===12)hour=0;
  return Number.isInteger(hour)&&hour>=0&&hour<24&&minute>=0&&minute<60?String(hour).padStart(2,'0')+':'+String(minute).padStart(2,'0'):null;
};
const plusHour=start=>{const [h,m]=start.split(':').map(Number);const t=Math.min(1439,h*60+m+60);return hm(String(Math.floor(t/60)),String(t%60));};
const unknown=(source,reason='Не удалось однозначно разобрать команду.')=>({type:'unknown',source,reason});
function parseClause(source,habits,base){
  // Negative/future/conditional statements must never check off a habit.
  let {date,rest,explicit}=extractDate(source,base);
  if(!explicit){
    const tailDate=/\s+(сегодня|завтра|послезавтра|вчера)$/iu.exec(rest);
    if(tailDate){const parsed=extractDate(tailDate[1]+' x',base);date=parsed.date;rest=rest.slice(0,tailDate.index).trim();explicit=true;}
  }
  if(!validDate(date))return unknown(source,'Неверная дата.');
  let lower=normalize(rest);
  const exact=/^(?:отметь|выполнил[а]?)\s+привычку\s+(.+)$/iu.exec(rest);
  if(exact){
    if(date>base)return unknown(source,'Нельзя отметить привычку заранее.');
    const name=normalize(exact[1]).replace(/^["«]|["»]$/g,'');
    const found=habits.filter(h=>normalize(h.name)===name);
    if(found.length!==1)return unknown(source,'Не найдена единственная привычка с таким названием.');
    const h=found[0], target=Number(h.target)||1;
    return {type:'habit',source,id:h.id,name:h.name,date,value:target,mode:'complete',target,unit:h.unit||'',kind:'custom'};
  }
  const water=new RegExp('^(?:выпил[а]?|пил[а]?)\\s+('+NUM+')\\s+(стакан(?:а|ов)?|мл|миллилитр(?:а|ов)?|литр(?:а|ов)?|л)\\s+воды$','iu').exec(lower);
  const reading=new RegExp('^(?:прочитал[а]?|читал[а]?)\\s+('+NUM+')\\s+(страниц(?:у|ы)?|стр|минут(?:у|ы)?|мин|час(?:а|ов)?)$','iu').exec(lower);
  const meditation=new RegExp('^(?:медитировал[а]?|(?:сделал[а]?|провел[а]?)\\s+медитацию)(?:\\s+('+NUM+')\\s+(минут(?:у|ы)?|мин|час(?:а|ов)?))?$','iu').exec(lower);
  const workout=new RegExp('^(?:потренировал(?:ся|ась)|тренировал(?:ся|ась)|(?:сделал[а]?|провел[а]?)\\s+тренировку)(?:\\s+('+NUM+')\\s+(минут(?:у|ы)?|мин|час(?:а|ов)?))?$','iu').exec(lower);
  for(const [match,kind] of [[water,'water'],[reading,'reading'],[meditation,'meditation'],[workout,'workout']]){
    if(match){
      if(date>base)return unknown(source,'Нельзя отметить привычку заранее.');
      return resolveHabit(habits,kind,match[1]?nval(match[1]):1,match[2]?kindOfUnit(match[2]):'count',date,source);
    }
  }
  let forced=null;
  const prefix=/^(?:(?:добавь|создай|запланируй)\s+)?(задач[ау]|событие|встречу|напомни|запланируй)\s*[:\-]?\s+/iu.exec(rest);
  if(prefix){
    forced=/задач|напомни/u.test(normalize(prefix[1]))?'task':'event';
    rest=rest.slice(prefix[0].length);
    if(!explicit){const d=extractDate(rest,base);date=d.date;rest=d.rest;explicit=d.explicit;}
  }
  if(!explicit){
    const nearTime=/\s+(сегодня|завтра|послезавтра|вчера)(?=\s+(?:в|с)\s+\d|$)/iu.exec(rest);
    if(nearTime){const parsed=extractDate(nearTime[1]+' x',base);date=parsed.date;rest=(rest.slice(0,nearTime.index)+rest.slice(nearTime.index+nearTime[0].length)).trim();explicit=true;}
  }
  if(!validDate(date))return unknown(source,'Неверная дата.');
  const tpat='(?:с|в)\\s+('+NUM+')(?::(\\d{2}))?(?:\\s+(?:час(?:а|ов)?))?(?:\\s+(утра|дня|вечера|ночи))?(?:\\s+(?:до|[-–])\\s*('+NUM+')(?::(\\d{2}))?(?:\\s+(утра|дня|вечера|ночи))?)?';
  const tail=new RegExp('\\s+'+tpat+'$','iu').exec(rest);
  const head=tail?null:new RegExp('^'+tpat+'\\s+','iu').exec(rest);
  const time=tail||head;
  let start=null,end=null;
  if(time){
    start=hm(time[1],time[2],normalize(time[3]));end=time[4]?hm(time[4],time[5],normalize(time[6]||time[3])):(start?plusHour(start):null);
    if(!start||!end||end<=start)return unknown(source,'Некорректное время или интервал через полночь.');
    rest=(tail?rest.slice(0,time.index):rest.slice(time[0].length)).trim();
  }
  // Do not interpret past-tense health logs with unknown quantities as calendar items.
  if(/^(?:не\s+(?!забыть(?:\s|$))|выпил|пил[а]?\s|прочитал|читал|медитировал|(?:по)?тренировал|сделал|провел|спал|прошел|съел)/iu.test(rest))return unknown(source,'Не удалось сопоставить запись с трекером.');
  // Plain actionable phrases (infinitives/imperatives) are today's tasks.
  // Never turn unsupported completed-health statements or free-form notes into tasks.
  const actionable=/^(?:(?:надо|нужно|необходимо|стоит)\s+|(?:не\s+)?забыть\s+)?(?:[а-яё]+(?:ать|ять|еть|ить|уть|ыть|оть|сти|зти|чь)(?:ся|сь)?|(?:позвони|напиши|пропиши|добавь|забей|сделай|купи|подготовь|прочитай|отправь|проверь|обнови|закажи|заполни|сохрани|найди|оплати|запиши|открой|закрой|собери|разбери|запланируй))(?=\s|$)/iu.test(rest);
  if(!forced&&!explicit&&!start&&!actionable)return unknown(source);
  const title=rest.replace(/^[:\s-]+|[:\s-]+$/g,'').trim();
  if(!title||title.length>300)return unknown(source,'Уточните название.');
  const type=forced||(actionable?'task':start?'event':'task');
  return {type,source,title,date,start,end};
}
export function parseSmartInput(raw,{habits=[],date}={}){
  if(!validDate(date))throw new Error('Некорректная текущая дата');
  const clauses=splitCommands(String(raw).slice(0,10000));
  // Speech transcription sometimes supplies no punctuation. Split only when
  // a confirmed habit is followed by a clearly new command, not inside titles.
  function parseChunk(s){
    const full=parseClause(s,habits,date);
    if(s.length>2000)return [full];
    if(full.type!=='unknown')return [full];
    const re=/\s+(?=(?:выпил[а]?|прочитал[а]?|медитировал[а]?|потренировал(?:ся|ась)|тренировал(?:ся|ась)|сегодня|завтра|послезавтра|вчера|задача|событие|добавь|отметь)\s)/giu;
    for(const m of s.matchAll(re)){
      const first=parseClause(s.slice(0,m.index).trim(),habits,date);
      if(first.type==='habit')return [first,...parseChunk(s.slice(m.index).trim())];
    }
    return [full];
  }
  const plan=clauses.slice(0,50).flatMap(parseChunk);
  if(clauses.length>50)plan.push(unknown(clauses.slice(50).join('; '),'Слишком много команд за раз; оставшийся текст сохраните как заметку.'));
  return plan;
}
