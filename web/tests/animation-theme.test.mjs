import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ANIMATION_PHASES, animationPhase, applyAnimationPhase, habitGrowthStage, habitTreeSvg, taskFlowerSvg, treeStageLabel, landscapeSvg } from '../src/js/animation-theme.js';
import { voiceMime, validVoiceData, VOICE_MAX_BYTES } from '../src/js/voice-note-format.js';
import { THEMES, isDarkTheme } from '../src/js/themes.js';

test('four phases follow the local clock and manual selection', () => {
  assert.equal(ANIMATION_PHASES.length, 4);
  assert.deepEqual([0, 4, 5, 9, 10, 16, 17, 20, 21, 23].map(h => animationPhase(h)), ['night','night','morning','morning','day','day','evening','evening','night','night']);
  assert.equal(animationPhase(23,'morning'),'morning');
  assert.equal(animationPhase(14,'unknown'),'day');
  const root = {dataset:{},removeAttribute(n){assert.equal(n,'data-animation-phase');delete this.dataset.animationPhase;}};
  assert.equal(applyAnimationPhase(root,'animation','auto',11),true);
  assert.equal(root.dataset.animationPhase,'day');
  assert.equal(applyAnimationPhase(root,'animation','auto',11),false);
  assert.equal(applyAnimationPhase(root,'aurora','night',21),false);
  assert.equal(root.dataset.animationPhase,undefined);
  assert.equal(THEMES.filter(t=>t.id==='animation').length,1);
  assert.equal(isDarkTheme('animation'),true);
});
test('habit tree is planted at creation and has 21 distinct completed-day growth stages', () => {
  const end='2026-12-23', log={};
  const h={id:'tree',target:3,log};
  assert.equal(habitGrowthStage(h,end),0);
  assert.match(habitTreeSvg(h.id,0),/an-seed/);
  const svgs=new Set([habitTreeSvg(h.id,0)]);
  for(let day=1;day<=21;day++){
    const date='2026-12-'+String(day).padStart(2,'0');
    log[date]=3;
    assert.equal(habitGrowthStage(h,end),day);
    const svg=habitTreeSvg(h.id,habitGrowthStage(h,end));
    assert.match(svg,new RegExp('data-tree-stage="'+day+'"'));
    svgs.add(svg.replace(/data-tree-stage="\d+"/,''));
  }
  assert.equal(svgs.size,22);
  assert.match(habitTreeSvg(h.id,21,true),/an-tree-fresh an-tree-grown/);
  assert.equal(treeStageLabel(21),'Дерево выросло');
  log['2026-12-22']=3;log['2026-12-23']=3;
  assert.equal(habitGrowthStage(h,end),21);
  log['2026-12-03']=2;delete log['2026-12-07'];log['2030-01-01']=9;
  assert.equal(habitGrowthStage(h,end),21,'completed days beyond 21 preserve mature tree');
  delete log['2026-12-23'];assert.equal(habitGrowthStage(h,end),20);
});
test('omissions, partial goals, future marks and undo are handled from the existing log', () => {
  const h={target:8,log:{'2026-12-01':8,'2026-12-02':7,'2026-12-05':9,'2026-12-25':8,'not-a-date':100}};
  assert.equal(habitGrowthStage(h,'2026-12-23'),2);
  h.log['2026-12-02']=8;assert.equal(habitGrowthStage(h,'2026-12-23'),3);
  delete h.log['2026-12-05'];assert.equal(habitGrowthStage(h,'2026-12-23'),2);
  assert.equal(habitGrowthStage({log:{'2026-12-23':1}},'2026-12-23'),1);
});
test('task rewards vary by stable ID, and neither tree nor flower inserts arbitrary input', () => {
  const key='"><script>alert(1)</script>';
  assert.doesNotMatch(habitTreeSvg(key,21),/<script>/);
  assert.doesNotMatch(taskFlowerSvg(key),/<script>/);
  assert.equal(taskFlowerSvg(key),taskFlowerSvg(key));
  assert.ok(new Set(Array.from({length:40},(_,i)=>taskFlowerSvg('task-'+i))).size>=10);
  assert.match(taskFlowerSvg('task',true),/an-task-bloom an-fresh/);
  assert.match(landscapeSvg(),/an-stars/);
});
test('voice notes accept bounded audio data only', () => {
  assert.equal(voiceMime('audio/webm;codecs=opus'),'audio/webm');
  assert.equal(voiceMime('audio/mp4'),'audio/mp4');
  assert.equal(voiceMime('text/html'),'');
  assert.equal(validVoiceData('data:audio/webm;base64,AAEC'),true);
  assert.equal(validVoiceData('data:audio/mp4;base64,AA=='),true);
  assert.equal(validVoiceData('data:text/html;base64,AAEC'),false);
  assert.equal(validVoiceData('javascript:alert(1)'),false);
  assert.equal(validVoiceData('data:audio/webm;base64,A'),false);
  assert.equal(validVoiceData('data:audio/wav;base64,'+Buffer.alloc(VOICE_MAX_BYTES).toString('base64')),true);
  assert.equal(validVoiceData('data:audio/wav;base64,'+Buffer.alloc(VOICE_MAX_BYTES+1).toString('base64')),false);
});
