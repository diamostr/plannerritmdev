import { test } from 'node:test';
import assert from 'node:assert/strict';
import { atlasPhase, atlasProgress, atlasLandscape } from '../src/js/atlas-theme.js';
import { THEMES, isDarkTheme } from '../src/js/themes.js';
test('Atlas is independent, selects light colors and has original scenes for four phases',()=>{
  assert.ok(THEMES.some(t=>t.id==='atlas'&&t.name==='Атлас'));assert.equal(isDarkTheme('atlas'),false);
  assert.deepEqual([0,6,12,18,22].map(atlasPhase),['night','morning','day','evening','night']);
  assert.equal(new Set(['morning','day','evening','night'].map(atlasLandscape)).size,4);
});
test('Atlas metrics reflect real completion and handle empty days',()=>{
  const t=[{done:true},{done:false}],h=[{done:true},{done:true},{done:false}];
  assert.deepEqual(atlasProgress(t,h,x=>x.done,x=>x.done),{td:1,hd:2,done:3,total:5,percent:60});
  assert.equal(atlasProgress([],[],x=>x.done,x=>x.done).percent,0);
});
