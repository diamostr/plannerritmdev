import * as S from './store.js';
import { esc, dkey } from './util.js';
import { ic, dueLabel, projPill, prioFlag } from './ui.js';
import { taskFlowerSvg, habitTreeSvg, treeStageLabel, habitGrowthStage, HABIT_TREE_DAYS } from './animation-theme.js';

/** Daily garden also includes overdue tasks that were actually finished today. */
export function animationTasksForDay(k) {
  return [...new Map([...S.tasksForDay(k), ...S.tasks().filter(t => S.isDone(t) && t.doneAt && dkey(new Date(t.doneAt)) === k)].map(t=>[t.id,t])).values()];
}
export function treeProgress(h,k,{fresh=false}={}) {
  const stage=habitGrowthStage(h,k),label=treeStageLabel(stage);
  return {stage, label, svg:habitTreeSvg(h.id,stage,fresh), text:`${stage}/${HABIT_TREE_DAYS} дней`};
}
export function animationTaskCard(t,{openAct='task-open',selected=false,showFocus=true,gardenReward=false}={}) {
  const done=S.isDone(t), sub=t.subtasks||[], due=dueLabel(t);
  const id=esc(t.id), title=esc(t.title);
  const fresh=done && Date.now()-(t.doneAt||0)<1500;
  return `<article class="an-habit an-task-card${done?' an-done':''}${selected?' an-selected':''}" data-ctx="${id}" data-act="${openAct}" data-id="${id}" title="${title}"${openAct==='task-open'?' draggable="true"':''}>
    <div class="an-task-top">
      <button type="button" class="an-check" data-act="toggle-task" data-id="${id}" aria-label="${done?'Вернуть задачу':'Выполнить задачу'}: ${title}" aria-pressed="${done}">${ic(done?'check':'radio_button_unchecked','text-[17px]')}</button>
      <div class="an-task-tools">${prioFlag(t.priority)}${showFocus? `<button type="button" data-act="focus-task" data-id="${id}" title="Фокус на задаче" aria-label="Фокус на задаче" class="an-task-focus">${ic('timer','text-[18px]')}</button>`:''}</div>
    </div>
    ${done?(gardenReward?`<span class="an-garden-earned" title="Цветок растёт в общем саду" aria-hidden="true">${ic('local_florist','text-[24px]')}</span>`:`<span class="an-task-flower">${taskFlowerSvg(t.id,fresh)}</span>`):''}
    <button type="button" class="an-task-text${done?' an-task-earned':''}" data-act="${openAct}" data-id="${id}">
      <span class="an-habit-name">${title}</span>
      <span class="an-task-meta">${done?`<span class="an-reward-label">Цветок получен${gardenReward?' · в саду':''}</span>`:''}${due||''}${t.scheduled?`<span>${ic('schedule','text-[13px]')}${esc(t.scheduled.start)}</span>`:''}${sub.length?`<span>${ic('checklist','text-[13px]')}${sub.filter(x=>x.done).length}/${sub.length}</span>`:''}</span>
      ${projPill(t.projectId)}
    </button>
  </article>`;
}
