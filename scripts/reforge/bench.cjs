// R19: isolated engine timings with changing source, not end-to-end key latency.
const {performance}=require('node:perf_hooks');
const {scanContext,clear}=require('../../src/reforge/context.cjs');
const {prepare}=require('../../src/reforge/core.cjs');
const assert=require('node:assert/strict');
function time(f){
 const times=[];
 for(let i=0;i<65;i++){
  const start=performance.now();f(i);
  if(i>=5)times.push(performance.now()-start);
 }
 return Number(times.sort((a,b)=>a-b)[56].toFixed(3));
}
const line='正文中有 $x_{i}+y$ 和 $\\frac{a}{b}$，下一行继续推导。\n';
const table=[];
for(const count of [20,500,2000,4800]){
 const prefix=line.repeat(count);
 if(prefix.length>245000)continue;
 const context=time(i=>{
  const s=prefix+'例 '+i+' $x_i$';
  assert.equal(scanContext(s,s.length-1,{language:'markdown'}).kind,'inlineMath');
 });
 const expand=time(i=>{
  const s=prefix+'例 '+i+' $fr xjik2 rt yjj$';
  assert(prepare(s,s.length-1,s.length-1,'markdown','tab'));
 });
 const cold=time(i=>{
  clear();
  const s=prefix+'例 '+i+' $x_i$';
  assert.equal(scanContext(s,s.length-1,{language:'markdown'}).kind,'inlineMath');
 });
 const inlineCode=time(i=>{
  const s='`code`\n'+prefix+'例 '+i+' $x_i$';
  assert.equal(scanContext(s,s.length-1,{language:'markdown'}).kind,'inlineMath');
 });
 const inlineCodeExpand=time(i=>{
  const s='`code`\n'+prefix+'例 '+i+' $fr xjik2 rt yjj$';
  assert(prepare(s,s.length-1,s.length-1,'markdown','tab'));
 });
 const half=line.repeat(count/2);
 const middle=time(i=>{
  const head=half+'例 '+i+' $x_i$';
  const s=head+'\n'+half;
  assert.equal(scanContext(s,head.length-1,{language:'markdown'}).kind,'inlineMath');
 });
 const fenced=time(i=>{
  const head='```js\nconst x = "$";\n```\n'+half+'例 '+i+' $fr xjik2 rt yjj$';
  const s=head+'\n'+half;
  assert(prepare(s,head.length-1,head.length-1,'markdown','tab'));
 });
 const full=time(i=>{
  const s='~~~js\nconst x = "$";\n~~~\n'+prefix+'例 '+i+' $x_i$';
  assert.equal(scanContext(s,s.length-1,{language:'markdown'}).kind,'inlineMath');
 });
 table.push({prefix:prefix.length,context,expand,cold,inlineCode,inlineCodeExpand,middle,fenced,full});
}
// Measure in memory. Never open the original files in a writable editor.
const fs=require('node:fs'),path=require('node:path');
const {parseContext}=require('../../src/core/context.ts');
const documents=[];
for(const file of ['README.md','README.zh-CN.md','docs/INPUT_LANGUAGE.zh-CN.md']){
 const original=fs.readFileSync(path.resolve(__dirname,'../..',file),'utf8');
 const opts={language:'markdown'},ref=parseContext(original,opts);
 let checks=0;
 for(let at=0;at<original.length;at+=97){
  assert.deepEqual(scanContext(original,at,opts),ref.at(at));
  checks++;
 }
 const prefix=original+'\n\n';
 const context=time(i=>{
  const s=prefix+'例 '+i+' $x_i$';
  assert.equal(scanContext(s,s.length-1,opts).kind,'inlineMath');
 });
 const expand=time(i=>{
  const s=prefix+'例 '+i+' $fr xjik2 rt yjj$';
  const plan=prepare(s,s.length-1,s.length-1,'markdown','tab');
  assert.equal(s.slice(0,plan.from)+plan.parts.join('')+s.slice(plan.to),
   prefix+'例 '+i+' $\\frac{x_{i}^{2}}{\\sqrt{y_{j}}}$');
 });
 documents.push({file,length:original.length,checks,context,expand});
}
console.log(JSON.stringify({node:process.version,unit:'ms',p95:table,documents},null,2));
