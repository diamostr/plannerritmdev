import * as S from './store.js';
import { esc, toHM, nowMin } from './util.js';
import { act, ic, modal, toast } from './ui.js';
import { VOICE_MAX_BYTES, VOICE_MAX_SECONDS, voiceMime, validVoiceData } from './voice-note-format.js';

const nativeCall = async (action,id) => {
  const r=await fetch('/api/native-voice/'+action,{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id}),keepalive:action==='cancel',
  });
  if(!r.ok) throw new Error('recording');
  const data=await r.json();
  if(!data.ok) throw new Error(data.error||'recording');
  return data;
};
const newNativeID = () => Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
const nativeError = e => e.message==='permission'
  ? 'Разрешите «Ритму» доступ к микрофону: Системные настройки → Конфиденциальность и безопасность → Микрофон.'
  : e.message==='busy' ? 'Микрофон уже занят другой голосовой заметкой. Завершите её и повторите.'
  : 'Не удалось записать звук. Проверьте, что микрофон подключён, и попробуйте снова.';

const speechMessage = code => ({
  unavailable:'Локальное распознавание русской речи недоступно на этом Mac. Аудио можно сохранить, а текст ввести вручную.',
  permission:'Распознавание речи не разрешено. Для расшифровки откройте Системные настройки → Конфиденциальность и безопасность → Распознавание речи. Аудио уже готово.',
  empty:'Не удалось разобрать речь. Прослушайте запись, введите текст вручную или повторите.',
  busy:'Распознавание уже выполняется в другой заметке. Аудио можно сохранить.',
  cancelled:'Расшифровка остановлена. Аудио можно сохранить или ввести текст вручную.',
}[code]||'Не удалось распознать речь на устройстве. Аудио можно сохранить или ввести текст вручную.');

const readAudio = blob => new Promise((resolve,reject) => {
  const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = reject;
  reader.readAsDataURL(blob);
});
export function openVoiceNote(opts = {}) {
  const onTranscript=typeof opts?.onTranscript==='function'?opts.onTranscript:null;
  let stream, recorder, ticker, previewURL, nativeID=null, nativeData=null, nativeRecording=false, speechController=null, chunks=[], size=0, blob=null, closed=false, busy=false, started=0, elapsed=0, limited=false, errored=false;
  const release = () => { stream?.getTracks().forEach(t=>t.stop()); stream=null; clearInterval(ticker); ticker=null; };
  const cancelNative = () => {
    const id=nativeID;nativeID=null;nativeRecording=false;
    if(id)nativeCall('cancel',id).catch(()=>{});
  };
  const cleanup = () => {
    closed=true;speechController?.abort();cancelNative();window.removeEventListener?.('pagehide',cleanup);
    if (recorder?.state==='recording') { try { recorder.stop(); } catch {} }
    release();if(previewURL)URL.revokeObjectURL(previewURL);
  };
  window.addEventListener('pagehide',cleanup);
  modal(`<div class="p-6"><div class="flex items-center gap-2 text-h2 mb-2">${ic('mic','text-primary')}${onTranscript?'Продиктовать команду':'Голосовая заметка'}</div>
    <p class="text-sm2 text-muted mb-4">До одной минуты. На поддерживаемом Mac русская речь превращается в текст прямо на устройстве, без отправки аудио в облако. ${onTranscript?'Текст будет передан в умный ввод; аудио не сохраняется.':'Заметка сохраняется во «Входящих».'}</p>
    <label class="${onTranscript?'hidden':''}"><span class="lbl">Название (необязательно)</span><input class="inp" data-voice-title placeholder="Мысль, идея, напоминание…"></label>
    <div class="card text-center p-4 mt-4"><div class="font-mono text-[28px]" data-voice-time>00:00</div><p class="text-sm2 text-muted mt-2" role="status" data-voice-status>Нажмите «Записать». Микрофон не включается сам.</p><audio class="hidden w-full mt-3" data-voice-player controls preload="none"></audio></div>
    <label class="block mt-4"><span class="lbl">Текст заметки (можно исправить)</span><textarea class="inp" rows="4" data-voice-text maxlength="10000" placeholder="Здесь появится распознанная речь…"></textarea></label>
    <label class="flex gap-2 items-center mt-2 text-sm2 ${onTranscript?'hidden':''}"><input type="checkbox" data-voice-keep-audio> Приложить оригинальную аудиозапись</label>
    <div class="flex gap-2 flex-wrap justify-center mt-4"><button class="btn-primary" data-voice-start>${ic('mic','text-[18px]')}Записать</button><button class="btn-ghost hidden" data-voice-stop>${ic('stop','text-[18px]')}Остановить</button><button class="btn-ghost hidden" data-voice-browser>Открыть в браузере</button><button class="btn-ghost hidden" data-voice-skip-speech>Не ждать распознавание</button></div>
    <div class="flex gap-2 justify-end mt-5"><button class="btn-ghost" data-voice-cancel>Отмена</button><button class="btn-primary opacity-50" disabled data-voice-save>${onTranscript?'Разобрать текст':'Сохранить'}</button></div></div>`,{
    width:490,onClose:cleanup,bind:(b,close)=>{
      const q=s=>b.querySelector('[data-voice-'+s+']'), msg=t=>{if(!closed)q('status').textContent=t};
      q('save').disabled=true;q('keep-audio').checked=false;
      const enableSave=()=>{
        const canSave=!!(onTranscript?q('text').value.trim():(blob||nativeData||q('text').value.trim()))&&!busy;
        q('save').disabled=!canSave;q('save').classList.toggle('opacity-50',!canSave);
      };
      q('text').oninput=enableSave;
      const fmt=t=> '0'+Math.floor(t/60)+':'+String(t%60).padStart(2,'0');
      const showStart=(show)=>{q('start').classList.toggle('hidden',!show);q('stop').classList.toggle('hidden',show)};
      const clearPreview=()=>{
        if(previewURL)URL.revokeObjectURL(previewURL);
        previewURL=null;blob=null;nativeData=null;elapsed=0;
        q('text').value='';q('keep-audio').checked=false;
        q('player').pause();q('player').removeAttribute('src');q('player').classList.add('hidden');
        q('save').disabled=true;q('save').classList.add('opacity-50');
      };
      const ready=src=>{
        q('player').src=src;q('player').classList.remove('hidden');q('save').disabled=false;
        q('save').classList.remove('opacity-50');msg(onTranscript?'Готово. Проверьте текст или введите его вручную.':'Готово. Прослушайте и сохраните или запишите заново.');
        if(onTranscript)enableSave();
      };
      const transcribe=async(audio)=>{
        if(!audio.startsWith('data:audio/mp4;base64,'))return;
        const controller=new AbortController();speechController=controller;
        const before=q('text').value;
        q('save').disabled=true;q('skip-speech').classList.remove('hidden');
        msg('Распознаю русскую речь на Mac… Если появится системный запрос, разрешите распознавание речи.');
        q('skip-speech').onclick=()=>{controller.abort();q('keep-audio').checked=true;msg(speechMessage('cancelled'));};
        try{
          const r=await fetch('/api/native-speech',{
            method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({data:audio}),signal:controller.signal,
          });
          const result=r.ok?await r.json():null;
          if(closed||speechController!==controller||controller.signal.aborted)return;
          if(result?.ok&&typeof result.text==='string'&&result.text.trim()){
            // Do not overwrite text edited by the user while recognition ran.
            if(q('text').value===before)q('text').value=result.text.slice(0,10000);
            msg('Готово. Проверьте текст и исправьте при необходимости.');
          }else{q('keep-audio').checked=true;msg(speechMessage(result?.error));}
        }catch(e){if(!closed&&speechController===controller){q('keep-audio').checked=true;msg(speechMessage(controller.signal.aborted?'cancelled':null));}}
        finally{if(speechController===controller){speechController=null;if(!closed)q('skip-speech').classList.add('hidden')}}
      };
      const stop=async()=>{
        if(nativeRecording&&nativeID&&!busy){
          const id=nativeID;busy=true;nativeRecording=false;release();q('stop').disabled=true;
          try{
            const data=await nativeCall('stop',id);
            if(closed||nativeID!==id)return;
            if(!validVoiceData(data.data))throw new Error('recording');
            nativeData=data.data;elapsed=Math.min(VOICE_MAX_SECONDS,Math.max(0,Number(data.duration)||0));
            q('time').textContent=fmt(elapsed);ready(nativeData);
            await transcribe(nativeData);
          }catch(e){if(!closed)msg(nativeError(e))}
          finally{
            if(nativeID===id)cancelNative();
            busy=false;if(!closed){showStart(true);q('stop').disabled=false;enableSave();}
          }
        }else if(recorder?.state==='recording'){try{recorder.stop()}catch{release()}}
      };
      const startTimer=()=>{
        started=Date.now();showStart(false);q('browser').classList.add('hidden');msg('● Идёт запись…');q('time').textContent='00:00';
        ticker=setInterval(()=>{elapsed=Math.min(VOICE_MAX_SECONDS,Math.floor((Date.now()-started)/1000));if(!closed)q('time').textContent=fmt(elapsed);if(elapsed>=VOICE_MAX_SECONDS)stop();},200);
      };
      const tryNative=async()=>{
        const capability=await fetch('/api/native-voice').then(r=>r.ok?r.json():null).catch(()=>null);
        if(!capability?.available)return false;
        if(closed)return true;
        const id=newNativeID();nativeID=id;
        msg('Разрешите доступ к микрофону, если macOS попросит.');
        try{
          await nativeCall('start',id);
          if(closed||nativeID!==id){nativeCall('cancel',id).catch(()=>{});return true;}
          clearPreview();nativeRecording=true;startTimer();
        }catch(e){cancelNative();if(!closed)msg(nativeError(e))}
        return true;
      };
      const noMic=(m)=>{msg(m);q('browser').classList.remove('hidden');};
      q('cancel').onclick=close;
      q('stop').onclick=stop;
      q('browser').onclick=async()=>{try{const r=await fetch('/api/open-voice',{method:'POST'});if(!r.ok)throw 0;msg('Ритм открыт в браузере. Нажмите там «Голосовая заметка». После записи вернитесь в это окно и обновите его.');}catch{msg('Откройте Ритм в браузере: '+location.origin+'/#today');}};
      q('start').onclick=async()=>{
        if (busy || closed || nativeRecording || recorder?.state==='recording') return;
        busy=true; q('start').disabled=true;
        try {
          const hasWebMic=!!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
          if(!hasWebMic || String(navigator.userAgent||'').includes('RitmNativeWindow')){
            if(await tryNative())return;
          }
          if(closed)return;
          if(!hasWebMic){noMic('Встроенное окно не поддерживает запись. Можно открыть Ритм в браузере.');return;}
          stream=await navigator.mediaDevices.getUserMedia({audio:true,video:false});
          if(closed){release();return;}
          let mime=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus'].find(t=>MediaRecorder.isTypeSupported?.(t));
          recorder=new MediaRecorder(stream,{...(mime?{mimeType:mime}:{}),audioBitsPerSecond:40000});
          clearPreview();chunks=[];size=0;limited=false;errored=false;
          recorder.ondataavailable=e=>{if(e.data.size){size+=e.data.size;if(size<=VOICE_MAX_BYTES)chunks.push(e.data);else{limited=true;stop()}}};
          recorder.onerror=()=>{errored=true;release();showStart(true);noMic('Не удалось записать звук. Попробуйте снова или откройте Ритм в браузере.')};
          recorder.onstop=()=>{
            release();if(closed)return;showStart(true);
            const type=voiceMime(recorder.mimeType||chunks[0]?.type);
            if(errored||limited||!type||!chunks.length){msg(limited?'Запись слишком большая. Сделайте более короткую.':'Нет записанного звука. Попробуйте снова.');return;}
            blob=new Blob(chunks,{type});previewURL=URL.createObjectURL(blob);ready(previewURL);
          };
          recorder.start(250);startTimer();
        } catch(e) { release(); if(!closed)noMic(e?.name==='NotAllowedError'?'Микрофон недоступен: разрешите запись в настройках системы или откройте Ритм в браузере.':'Не удалось запустить запись. Попробуйте открыть Ритм в браузере.'); }
        finally { busy=false;if(!closed){q('start').disabled=false;enableSave();} }
      };
      q('save').onclick=async()=>{
        if ((!blob&&!nativeData&&!q('text').value.trim())||closed||busy)return;
        busy=true;q('save').disabled=true;q('start').disabled=true;
        try{
          const transcript=q('text').value.trim();
          if(onTranscript){if(!transcript){msg('Введите текст команды.');return;}close();onTranscript(transcript);return;}
          // If recognition failed, always keep the audio; otherwise the
          // original recording is optional and the editable text is primary.
          const keepAudio=!transcript||q('keep-audio').checked;
          const data=keepAudio?(nativeData||(blob?await readAudio(blob):null)):null;
          if(closed)return;
          if(data&&!validVoiceData(data))throw new Error('Запись не подходит по формату или размеру');
          if(!data&&!transcript)throw new Error('Пустая заметка');
          // Use the existing capture destination and preserve audio in the local task object.
          const title=q('title').value.trim()||transcript.split(/\r?\n/)[0].slice(0,90)||'Голосовая заметка · '+toHM(nowMin());
          S.put('tasks',{title,description:transcript||'Голосовая заметка',status:'idea',due:null,priority:0,projectId:'',tags:['Голосовые заметки'],subtasks:[],comments:[],order:Date.now(),...(data?{voiceNote:{data,duration:elapsed}}:{})});
          close();toast('Заметка сохранена во «Входящие»');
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
