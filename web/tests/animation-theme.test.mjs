import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ANIMATION_PHASES, animationPhase, applyAnimationPhase, plantSvg, landscapeSvg } from '../src/js/animation-theme.js';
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
test('garden bloom follows completion and contains no injected user text', () => {
  const malicious='"><script>alert(1)</script>';
  assert.match(plantSvg(malicious,false),/an-sprout/);
  assert.match(plantSvg('h',true,true),/an-bloom an-fresh/);
  assert.doesNotMatch(plantSvg(malicious,true),/<script>/);
  assert.match(landscapeSvg(), /an-stars/);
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
