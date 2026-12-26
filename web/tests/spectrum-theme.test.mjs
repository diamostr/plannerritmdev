import { test } from 'node:test';
import assert from 'node:assert/strict';
import { THEMES, isDarkTheme, SPECTRUM_PRESETS, spectrumHue, spectrumPalette, applySpectrum, applyGlass } from '../src/js/themes.js';
function luminance(rgb) {
  return rgb.split(' ').map(Number).map(x => x/255).map(x => x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((s,x,i)=>s+x*[.2126,.7152,.0722][i],0);
}
function contrast(a,b) {const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
test('Spectrum is independent, contains seven presets, and validates persisted hues',()=>{
  assert.ok(THEMES.some(t=>t.id==='spectrum'));
  assert.equal(isDarkTheme('spectrum'),false);
  assert.equal(new Set(SPECTRUM_PRESETS.map(p=>JSON.stringify(spectrumPalette(p.h)))).size,7);
  assert.equal(spectrumHue(null),220);
  assert.equal(spectrumHue('bad'),220);
  assert.equal(spectrumHue(0),0);
  assert.equal(spectrumHue(-10),350);
});
test('Spectrum accessible text contrast across the entire hue slider',()=>{
  for(let h=0;h<360;h++){
    const p=spectrumPalette(h);
    for(const [a,b] of [['--ink','--card'],['--muted','--surface'],['--on-primary-c','--primary-c']]) assert.ok(contrast(p[a],p[b])>=4.5,`Hue ${h} ${a}/${b}`);
    assert.ok(contrast(p['--primary'],'255 255 255')>=4.5,`Hue ${h} primary button`);
  }
});
test('Switching themes clears spectrum colors and leaves saved Glass hue separate',()=>{
  const values=new Map(),storage=new Map();
  globalThis.document={documentElement:{style:{setProperty:(k,v)=>values.set(k,v),removeProperty:k=>values.delete(k)}}};
  globalThis.localStorage={setItem:(k,v)=>storage.set(k,v)};
  applyGlass('aurora',178);const glass=values.get('--primary');
  applyGlass('spectrum',178);applySpectrum('spectrum',262);
  assert.equal(values.get('--primary'),spectrumPalette(262)['--primary']);
  assert.equal(storage.get('ritm-gh'),'178');
  applyGlass('atlas',178);applySpectrum('atlas',262);
  assert.equal(values.size,0);
  applyGlass('aurora',178);applySpectrum('aurora',262);
  assert.equal(values.get('--primary'),glass);
  delete globalThis.document;delete globalThis.localStorage;
});
