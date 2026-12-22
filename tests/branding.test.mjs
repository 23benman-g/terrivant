import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const read=p=>readFileSync(p,'utf8');
test('all public entries use the coastal local-font assets, shared palette and white browser chrome',()=>{
 for(const name of ['index','account','directory','find-work','signals','team','map','submit']){
  const html=read('public/'+name+'.html');
  assert.match(html,/name="theme-color" content="#ffffff"/);
  assert.match(html,/\/atlas\.css/);
  assert.match(html,/\/assets\/coastal-light\.woff/);
  assert.match(html,/\/assets\/coastal-regular\.woff/);
  for(const file of ['app-icon.svg','apple.png'])assert.ok(html.includes('/assets/'+file+'?v=coastal2'),name+' '+file);
  assert.match(html,/\/assets\/wordmark-light\.svg\?v=coastal2/);
 }
 for(const path of ['coastal-light.woff','coastal-regular.woff','coastal-bold.woff','apple.png','app-icon.svg']){
  assert.ok(existsSync('public/assets/'+path),path);
 }
 const tokens=read('public/atlas.css');
 for(const color of ['#5ab8bc','#287c80','#dceff0','#3b4d50'])assert.ok(tokens.includes(color),color);
});
test('coastal wordmark and responsive mark are available under all existing asset names',()=>{
 const paths=svg=>svg.match(/<path fill="#(?:287C80|5AB8BC)" d="[^"]+"\/>/g);
 const icon=paths(read('public/assets/terrivant.svg'));
 assert.equal(icon.length,3);
 assert.equal(read('public/assets/wordmark.svg'),read('public/assets/wordmark-light.svg'));
 for(const name of ['wordmark','wordmark-light','terrivant','terrivant-ink','app-icon']){
  const svg=read('public/assets/'+name+'.svg');
  assert.match(svg,/<title>Terrivant<\/title>/);
  assert.match(svg,/#5AB8BC/);
  assert.match(svg,/#287C80/);
  assert.deepEqual(paths(svg),icon,name+' uses the same three-part T');
  assert.doesNotMatch(svg,/C47 16 36 24 29 35/);
  assert.doesNotMatch(svg,/#f7b981|#7de4c2/i);
 }
 const shell=read('member/index.html');
 assert.match(shell,/workspace-style\.css/);assert.match(shell,/atlas\.css/);
 assert.match(read('public/workspace-style.css'),/#app aside,#app aside .bottomside,#app aside .brandbt\{background:#fff/);
});
