import * as S from './store.js';
import { esc, toHM, nowMin } from './util.js';
import { act, ic, modal, toast } from './ui.js';
import { VOICE_MAX_BYTES, VOICE_MAX_SECONDS, voiceMime, validVoiceData } from './voice-note-format.js';

const readAudio = blob => new Promise((resolve,reject) => {
  const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = reject;
  reader.readAsDataURL(blob);
});
function openVoiceNote() {
  let stream, recorder, ticker, previewURL, chunks=[], size=0, blob=null, closed=false, busy=false, started=0, elapsed=0, limited=false, errored=false;
  const release = () => { stream?.getTracks().forEach(t=>t.stop()); stream=null; clearInterval(ticker); ticker=null; };
  const cleanup = () => { closed=true; if (recorder?.state==='recording') { try { recorder.stop(); } catch {} } release(); if(previewURL) URL.revokeObjectURL(previewURL); };
  modal(`<div class="p-6"><div class="flex items-center gap-2 text-h2 mb-2">${ic('mic','text-primary')}Голосовая заметка</div>
    <p class="text-sm2 text-muted mb-4">До одной минуты. Запись хранится в «Ритме» локально, без облака и распознавания речи. Сохраняется как идея во «Входящих».</p>
    <label><span class="lbl">Название (необязательно)</span><input class="inp" data-voice-title placeholder="Мысль, идея, напоминание…"></label>
    <div class="card text-center p-4 mt-4"><div class="font-mono text-[28px]" data-voice-time>00:00</div><p class="text-sm2 text-muted mt-2" role="status" data-voice-status>Нажмите «Записать». Микрофон не включается сам.</p><audio class="hidden w-full mt-3" data-voice-player controls preload="none"></audio></div>
    <div class="flex gap-2 flex-wrap justify-center mt-4"><button class="btn-primary" data-voice-start>${ic('mic','text-[18px]')}Записать</button><button class="btn-ghost hidden" data-voice-stop>${ic('stop','text-[18px]')}Остановить</button><button class="btn-ghost hidden" data-voice-browser>Открыть в браузере</button></div>
    <div class="flex gap-2 justify-end mt-5"><button class="btn-ghost" data-voice-cancel>Отмена</button><button class="btn-primary opacity-50" disabled data-voice-save>Сохранить</button></div></div>`,{
    width:490,onClose:cleanup,bind:(b,close)=>{
      const q=s=>b.querySelector('[data-voice-'+s+']'), msg=t=>{if(!closed)q('status').textContent=t};
      const fmt=t=> '0'+Math.floor(t/60)+':'+String(t%60).padStart(2,'0');
      const showStart=(show)=>{q('start').classList.toggle('hidden',!show);q('stop').classList.toggle('hidden',show)};
      const stop=()=>{if(recorder?.state==='recording'){try{recorder.stop()}catch{release()}}};
      const noMic=(m)=>{msg(m);q('browser').classList.remove('hidden');};
      q('cancel').onclick=close;
      q('stop').onclick=stop;
      q('browser').onclick=async()=>{try{const r=await fetch('/api/open-voice',{method:'POST'});if(!r.ok)throw 0;msg('Ритм открыт в браузере. Нажмите там «Голосовая заметка». После записи вернитесь в это окно и обновите его.');}catch{msg('Откройте Ритм в браузере: '+location.origin+'/#today');}};
      q('start').onclick=async()=>{
        if (busy || closed || recorder?.state==='recording') return;
        if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { noMic('Встроенное окно не поддерживает запись. Можно открыть Ритм в браузере.'); return; }
        busy=true; q('start').disabled=true;
        try {
          stream=await navigator.mediaDevices.getUserMedia({audio:true,video:false});
          if(closed){release();return;}
          let mime=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus'].find(t=>MediaRecorder.isTypeSupported?.(t));
          recorder=new MediaRecorder(stream,{...(mime?{mimeType:mime}:{}),audioBitsPerSecond:40000});
          if(previewURL)URL.revokeObjectURL(previewURL);previewURL=null;blob=null;chunks=[];size=0;limited=false;errored=false;elapsed=0;
          q('player').pause();q('player').removeAttribute('src');q('player').classList.add('hidden');q('save').disabled=true;q('save').classList.add('opacity-50');
          recorder.ondataavailable=e=>{if(e.data.size){size+=e.data.size;if(size<=VOICE_MAX_BYTES)chunks.push(e.data);else{limited=true;stop()}}};
          recorder.onerror=()=>{errored=true;release();showStart(true);noMic('Не удалось записать звук. Попробуйте снова или откройте Ритм в браузере.')};
          recorder.onstop=()=>{
            release();if(closed)return;showStart(true);
            const type=voiceMime(recorder.mimeType||chunks[0]?.type);
            if(errored||limited||!type||!chunks.length){msg(limited?'Запись слишком большая. Сделайте более короткую.':'Нет записанного звука. Попробуйте снова.');return;}
            blob=new Blob(chunks,{type});previewURL=URL.createObjectURL(blob);q('player').src=previewURL;q('player').classList.remove('hidden');q('save').disabled=false;q('save').classList.remove('opacity-50');msg('Готово. Прослушайте и сохраните или запишите заново.');
          };
          recorder.start(250);started=Date.now();showStart(false);q('browser').classList.add('hidden');msg('● Идёт запись…');q('time').textContent='00:00';
          ticker=setInterval(()=>{elapsed=Math.min(VOICE_MAX_SECONDS,Math.floor((Date.now()-started)/1000));if(!closed)q('time').textContent=fmt(elapsed);if(elapsed>=VOICE_MAX_SECONDS)stop();},200);
        } catch(e) { release(); if(!closed)noMic(e?.name==='NotAllowedError'?'Микрофон недоступен: разрешите запись в настройках системы или откройте Ритм в браузере.':'Не удалось запустить запись. Попробуйте открыть Ритм в браузере.'); }
        finally { busy=false;if(!closed)q('start').disabled=false; }
      };
      q('save').onclick=async()=>{
        if (!blob||closed||busy)return;
        busy=true;q('save').disabled=true;q('start').disabled=true;
        try{
          const data=await readAudio(blob);
          if(closed)return;
          if(!validVoiceData(data))throw new Error('Запись не подходит по формату или размеру');
          // Use the existing capture destination and preserve audio in the local task object.
          const title=q('title').value.trim()||'Голосовая заметка · '+toHM(nowMin());
          S.put('tasks',{title,description:'Голосовая заметка',status:'idea',due:null,priority:0,projectId:'',tags:['Голосовые заметки'],subtasks:[],comments:[],order:Date.now(),voiceNote:{data,duration:elapsed}});
          close();toast('Голосовая заметка сохранена во «Входящие»');
        }catch(e){msg('Не удалось сохранить. '+(e.message||''));q('save').disabled=false;q('start').disabled=false}
        finally{busy=false}
      };
    }
  });
}
act('voice-note',openVoiceNote);
export function voiceNotePlayer(t) {
  const v=t.voiceNote; if(!v||!validVoiceData(v.data))return '';
  return `<div class="card p-3"><div class="flex gap-2 items-center mb-2">${ic('mic','text-primary')}<span class="text-title">Голосовая заметка</span></div><audio class="w-full" controls preload="none" src="${esc(v.data)}"></audio></div>`;
}
