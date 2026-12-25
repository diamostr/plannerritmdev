// Original geometric coast illustration. No remote assets and no clock-dependent
// mutations to planner data: all progress is derived from the visible day's records.
export function atlasPhase(hour = new Date().getHours()) {
  return hour < 5 || hour >= 22 ? 'night' : hour < 11 ? 'morning' : hour < 18 ? 'day' : 'evening';
}
export function atlasProgress(tasks, habits, isDone, habitDone) {
  const td=tasks.filter(isDone).length, hd=habits.filter(habitDone).length;
  const total=tasks.length+habits.length;
  return {td,hd,total,done:td+hd,percent:total?Math.round(100*(td+hd)/total):0};
}
export function atlasLandscape(phase) {
  const sky={morning:['#e9c1b4','#eacac5','#ffd69b','#8d8fbb'],day:['#7ba6d3','#c9e0e6','#ffeab4','#6287a8'],evening:['#3e416e','#ac7fa9','#ffd39d','#7e769e'],night:['#141c3b','#536386','#e9e5c3','#384f70']}[phase]||['#7ba6d3','#c9e0e6','#ffeab4','#6287a8'];
  const sunY=phase==='day'?43:phase==='night'?35:87;
  return `<svg class="atlas-landscape" viewBox="0 0 620 230" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs><linearGradient id="atlasSky" x2="0" y2="1"><stop stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient><linearGradient id="atlasWater" x2="0" y2="1"><stop stop-color="#86b8be"/><stop offset="1" stop-color="#426b8c"/></linearGradient><pattern id="atlasGrain" width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".5" fill="white" opacity=".15"/><circle cx="5" cy="4" r=".4" fill="#121c43" opacity=".1"/></pattern></defs>
  <rect width="620" height="230" fill="url(#atlasSky)"/><circle class="atlas-sun" cx="468" cy="${sunY}" r="31" fill="${sky[2]}"/><circle cx="468" cy="${sunY}" r="42" fill="none" stroke="${sky[2]}" stroke-opacity=".35" stroke-width="1.5"/>
  ${phase==='night'?'<g fill="#f6f0d6"><circle cx="307" cy="34" r="1.4"/><circle cx="368" cy="56" r="1.7"/><circle cx="535" cy="24" r="1.2"/><circle cx="590" cy="58" r="1.4"/></g>':''}
  <path d="M0 138L93 111 158 133 220 79 297 141 355 106 406 140 506 97 620 126V230H0Z" fill="${sky[3]}" opacity=".8"/><path d="M0 163Q119 123 206 159T374 164Q514 119 620 146V230H0Z" fill="#6e8b92"/><path d="M0 179Q181 128 328 184T620 163V230H0Z" fill="url(#atlasWater)"/>
  <path d="M0 198Q141 153 231 177T399 202Q534 166 620 179V230H0Z" fill="#668b82"/><path d="M0 216Q131 184 268 212T620 197V230H0Z" fill="#adc4a5"/>
  <path d="M314 192C366 168 400 169 455 194" fill="none" stroke="#e7d8b6" stroke-width="2" stroke-linecap="round" opacity=".75"/><g transform="translate(490 167)"><rect x="0" y="-38" width="8" height="39" rx="2" fill="#f0d6ad"/><path d="M-3-37h14l-7-9Z" fill="#b5685c"/><rect x="2" y="-29" width="4" height="5" fill="#4e627d"/><path d="M-4 2h16" stroke="#d9e0c4" stroke-width="2"/></g>
  <g fill="#3d6f71" opacity=".94"><path d="M547 213v-27l-10 18h7l-10 9Z"/><path d="M565 217v-39l-14 21h10l-15 18Z"/><path d="M588 213v-24l-9 15h6l-10 9Z"/></g>
  <path class="atlas-birds" d="M370 62q5-4 10 0 5-4 10 0m16 10q3-3 6 0 3-3 6 0" fill="none" stroke="#394b6a" opacity=".65" stroke-width="1.5" stroke-linecap="round"/><rect width="620" height="230" fill="url(#atlasGrain)"/>
  </svg>`;
}
