const assert=require('node:assert/strict');
const v=require('vscode');
module.exports=async function navigation(){
 const run=v.commands.executeCommand;
 const type=async text=>{await run('type',{text});await run('ultraSnips.internal.waitForIdle');};
 const close=()=>run('workbench.action.revertAndCloseActiveEditor');
 async function open(mark){
  const d=await v.workspace.openTextDocument({language:'markdown',content:mark.replace('§','')});
  const e=await v.window.showTextDocument(d);
  const p=d.positionAt(mark.indexOf('§'));
  e.selection=new v.Selection(p,p);
  return ()=>{const at=d.offsetAt(e.selection.active);return d.getText().slice(0,at)+'§'+d.getText().slice(at);};
 }
 for(const [tail,expected] of [
  ['\n## 标题','\n§\n## 标题'],['\n正文','\n§\n正文'],['\n- 项目','\n§\n- 项目'],
  ['\n\n## 标题','\n§\n## 标题'],['\n\n\n正文','\n§\n\n正文'],['','\n§'],['\n','\n§']
 ]){
  const state=await open('dm§'+tail);
  await run('ultraSnips.tab');
  await type('x');
  await run('ultraSnips.tab');
  assert.equal(state(),'$$\nx\n$$'+expected);
  await run('ultraSnips.returnToMath');
  assert.ok(state().includes('x§\n$$'),state());
  await run('ultraSnips.tab');
  assert.equal(state(),'$$\nx\n$$'+expected);
  await type('继续');
  assert.equal(state(),'$$\nx\n$$'+expected.replace('§','继续§'));
  await close();
 }
 const indented=await open('  $$\n  x§\n  $$\n    ## 保留缩进');
 await run('ultraSnips.tab');
 assert.equal(indented(),'  $$\n  x\n  $$\n  §\n    ## 保留缩进');
 await run('undo');
 assert.equal(indented().replace('§',''),'  $$\n  x\n  $$\n    ## 保留缩进');
 await close();
 const rapid=await open('$$\nx=§\n$$\n## 标题');
 await type('1');await run('ultraSnips.tab');await type('继续');
 assert.equal(rapid(),'$$\nx = 1\n$$\n继续§\n## 标题');
 await close();
 console.log('DM EXIT PASS');
 const edge=await open('前 $  x=1   §$ 后');
 await run('ultraSnips.tab');
 assert.equal(edge(),'前 $x = 1$§ 后');
 await run('ultraSnips.returnToMath');
 assert.equal(edge(),'前 $x = 1§$ 后');
 await run('ultraSnips.tab');await type('。');
 assert.equal(edge(),'前 $x = 1$。§ 后');
 await close();
 for(const [tail,gap] of [['正文',' '],['word',' '],['。',''],['',''],['  后','']]){
  const state=await open('前 $x§$'+tail);
  await run('ultraSnips.tab');
  assert.equal(state(),'前 $x$'+gap+'§'+tail);
  assert.equal(await run('ultraSnips.returnToMath'),true);
  assert.equal(state(),'前 $x§$'+gap+tail);
  await run('ultraSnips.tab');
  assert.equal(state().replace('§',''),'前 $x$'+gap+tail);
  await close();
 }
 console.log('INLINE EDGE PASS');
 for(const [start,inside] of [
  ['$x=§$ text','$x = y§$ text'],
  ['$$\nx=§\n$$\nnext','$$\nx = y§\n$$\n\nnext'],
  ['$x=§$','$x = y§$'],
  ['$$\nx=§\n$$','$$\nx = y§\n$$\n'],
 ]){
  const state=await open(start);
  await type('y');
  await run('ultraSnips.tab');
  await new Promise(resolve=>setTimeout(resolve,250));
  console.log('BACK',JSON.stringify(state()));
  assert.equal(await run('ultraSnips.returnToMath'),true,state());
  assert.equal(state(),inside);
  await run('ultraSnips.tab');
  assert.equal(await run('ultraSnips.returnToMath'),true,state());
  assert.equal(state(),inside);
  await run('ultraSnips.tab');
  await run('cursorLeft');
  assert.equal(await run('ultraSnips.returnToMath'),false);
  await close();
 }
 const mark=await open('align2§');
 await run('ultraSnips.tab');
 for(const code of ['abs','norm','sqrt']){
  await type(code); await run('ultraSnips.nestedTab');
 }
 await type('z');
 for(const stop of ['z}§','\\rVert§','\\right|§','&= §']){
  await run('ultraSnips.nestedTab');
  assert.ok(mark().includes(stop),mark());
  console.log('STEP',mark().split('\n')[2]);
 }
 await type('a');
 await run('ultraSnips.nestedTab');
 await type('b');
 await run('ultraSnips.nestedTab');
 await type('c');
 await run('ultraSnips.nestedTab');
 await new Promise(resolve=>setTimeout(resolve,270));
 console.log('BACK aligned',JSON.stringify(mark()));
 assert.equal(await run('ultraSnips.returnToMath'),true,mark());
 assert.ok(mark().includes('c§'),mark());
 await run('ultraSnips.tab');
 assert.ok(mark().endsWith('$$\n§'),mark());
 await close();
 for(const existing of [false,true]){
  const m=await open(existing?'$x§>$':'$x§$');
  if(existing){await type('<');}
  else {
   const e=v.window.activeTextEditor;
   await e.edit(b=>b.insert(e.selection.active,'<>'));
   e.selection=new v.Selection(0,3,0,3);
   await run('ultraSnips.internal.waitForIdle');
  }
  await type('=');
  console.log('ANGLE',m());
  assert.equal(m(),existing?'$x\\le §>$':'$x\\le §$');
  await close();
 }
};
