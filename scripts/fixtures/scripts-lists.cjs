const v=require('vscode'), assert=require('node:assert/strict');
module.exports=async function scriptsAndLists(){
 const run=v.commands.executeCommand;
 const type=async text=>{await run('type',{text});await run('ultraSnips.internal.waitForIdle');};
 const close=()=>run('workbench.action.revertAndCloseActiveEditor');
 async function open(mark){
  const d=await v.workspace.openTextDocument({language:'markdown',content:mark.replace('§','')});
  const e=await v.window.showTextDocument(d);
  const pos=d.positionAt(mark.indexOf('§'));
  e.selection=new v.Selection(pos,pos);
  return ()=>{const at=d.offsetAt(e.selection.active);return d.getText().slice(0,at)+'§'+d.getText().slice(at);};
 }
 {
  const d=await v.workspace.openTextDocument({language:'markdown',content:'sum $sum sum1n \\sum \\text{sum}$'});
  for(const [offset,expected] of [[1,false],[6,true],[10,true],[17,true],[27,false]]){
   const results=await run('vscode.executeHoverProvider',d.uri,d.positionAt(offset));
   assert.equal(results.some(h=>h.contents.some(c=>c.value?.includes('sum k0 oo ajk'))),expected,'parameter hover '+offset);
  }
 }
 for(const [keys,want] of [
  ['prob ??','\\Pr\\left(A§\\mid B\\right)'],['lim ? ?-','\\lim_{x§\\to 0^{-}} '],
  ['norm x 2','\\left\\lVert x\\right\\rVert_{2}§'],['prob A B','\\Pr\\left(A\\mid B\\right)§'],
  ['pd 2 f x','\\frac{\\partial^{2} f}{\\partial x^{2}}§'],['sqrt 3 x','\\sqrt[3]{x}§'],
  ['set x {x>0}','\\left\\{x\\mid x>0\\right\\}§'],['ev X','\\operatorname{E}\\left[X\\right]§'],
  ['kL,*','^{L,*}§'],['xkL,*','x^{L,*}§'],['x j{log e 3}','x_{\\ln 3}§'],
  ['log 2 (x+1)','\\log_{2} (x+1)§'],['log e 3','\\ln 3§'],['log 10 3','\\lg 3§'],['log 2 xji','\\log_{2} x_{i}§'],
  ['sum {i=m+1} {n k2 + 1} aji','\\sum_{i=m+1}^{n^{2} + 1} a_{i}§'],
  ['int 0 {sum 1 n aji} ? t','\\int_{0}^{\\sum_{i=1}^{n} a_{i}} §\\mathrm{d}t'],
  ['sum i0 n aji','\\sum_{i=0}^{n} a_{i}§'],['sum1n aji k2','\\sum_{i=1}^{n} a_{i}^{2}§'],
  ['int 0 1 {pd f t} t','\\int_{0}^{1} \\frac{\\partial f}{\\partial t}\\mathrm{d}t§'],
  ['binom n+1 k','\\binom{n+1}{k}§'],['fint 0 oo f t','\\int_{0}^{\\infty} f(t)\\mathrm{d}t§'],
  ['sum1n binom n i','\\sum_{i=1}^{n} \\binom{n}{i}§'],
  ['limnoo sum1n aji','\\lim_{n\\to \\infty} \\sum_{i=1}^{n} a_{i}§'],
  ['int01 ? t','\\int_{0}^{1} §\\mathrm{d}t'],['sum k0 oo ajk','\\sum_{k=0}^{\\infty} a_{k}§'],
  ['int01 xk2 x','\\int_{0}^{1} x^{2}\\mathrm{d}x§'],['pd3fx','\\frac{\\partial^{3} f}{\\partial x^{3}}§'],
  ['pd 2 f xji','\\frac{\\partial^{2} f}{\\partial x_{i}^{2}}§'],['lim x 0+','\\lim_{x\\to 0^{+}} §'],
  ['cov Xji Yjj','\\operatorname{Cov}\\left(X_{i},Y_{j}\\right)§'],
  ['s ji{jj{ _{k}}}','s_{i_{j_{k}}}§'],['i ji{jj{jk','i_{i_{j_{k}}}§'],
  ['x k2 norm','\\left\\lVert x^{2}\\right\\rVert§'],['x norm k2','\\left\\lVert x\\right\\rVert^{2}§'],['x ji norm k2','\\left\\lVert x_{i}\\right\\rVert^{2}§'],['xjil','x_{il}§'],['x ji k2','x_{i}^{2}§'],['ji{k2}','_{i^{2}}§'],['xj;a','x_{\\alpha}§'],['x jij ki','x_{ij}^{i}§'],['ji{jk} ka{kal}','_{i_{k}}^{a^{al}}§'],
  ['xji{jk','x_{i_{k}}§'],['x ji bar kn','\\overline{x_{i}}^{n}§'],['x sb','x_{§}'],
  ['xjik2','x_{i}^{2}§'],['xkn','x^{n}§'],['xvvji','\\boldsymbol{x}_{i}§'],
  ['ccf','\\mathcal{F}§'],['bfx','\\mathbf{x}§'],
  ['pd2fx','\\frac{\\partial^{2} f}{\\partial x^{2}}§'],['sum1n','\\sum_{i=1}^{n} §'],
  ['int01','\\int_{0}^{1} §\\mathrm{d}x'],['ABbar','\\overline{AB}§'],['xvvnorm','\\left\\lVert \\boldsymbol{x}\\right\\rVert§']
 ]){
  const mark=await open('$§$');
  await run('workbench.action.focusActiveEditorGroup');
  for(const key of keys) await type(key);
  const typed=mark();
  await run('ultraSnips.tab');
  assert.equal(mark(),'$'+want+'$',keys+' before Tab '+typed);
  await close();
 }
 {
  const mark=await open('$§$');
  for(const key of '//pd2fx') await type(key);
  await run('ultraSnips.nestedTab');
  await run('ultraSnips.nestedTab');
  assert.equal(mark(),'$\\frac{\\frac{\\partial^{2} f}{\\partial x^{2}}}{§}$');
  await close();
 }
 {
  const mark=await open('$§$');
  for(const key of '//sum1n binom n ?')await type(key);
  await run('ultraSnips.nestedTab');
  assert.equal(mark(),'$\\frac{\\sum_{i=1}^{n} \\binom{n}{k§}}{}$');
  await type('i');
  await run('ultraSnips.nestedTab');
  if(!mark().endsWith('{§}$'))await run('ultraSnips.nestedTab');
  assert.equal(mark(),'$\\frac{\\sum_{i=1}^{n} \\binom{n}{i}}{§}$');
  await close();
 }
 {
  const mark=await open('$pd ? f x§$');
  await run('ultraSnips.tab');
  await type('5');
  assert.equal(mark().replace('§',''),'$\\frac{\\partial^{5} f}{\\partial x^{5}}$');
  await close();
 }
 {
  const mark=await open('$sum 1 n {binom n i§}$');
  await run('ultraSnips.tab');
  assert.equal(mark(),'$\\sum_{i=1}^{n} \\binom{n}{i}§$');
  await close();
 }
 {
  const mark=await open('$§$');
  for(const key of 'int 0 ')await type(key);
  await run('ultraSnips.tab');
  assert.equal(v.window.activeTextEditor.document.getText(v.window.activeTextEditor.selection),'b',mark());
  await type('n');await run('ultraSnips.nestedTab');
  assert.equal(mark(),'$\\int_{0}^{n} §\\mathrm{d}x$');
  await close();
 }
 console.log('PARAMETERS PASS');
 for(const nested of [false,true]){
  const mark=await open('$§$');
  if(nested){await type('/');await type('/');}
  v.window.activeTextEditor.options={cursorStyle:v.TextEditorCursorStyle.Block};
  await type('s ji{jj{jk}}');
  const editor=v.window.activeTextEditor,d=editor.document;
  const start=d.getText().indexOf('jk');
  editor.selection=new v.Selection(d.positionAt(start+2),d.positionAt(start));
  const tab=nested?'ultraSnips.nestedTab':'ultraSnips.tab';
  await run(tab);
  const wrap=x=>nested?'$\\frac{'+x+'}{}$':'$'+x+'$';
  assert.equal(mark(),wrap('s ji{jj{_{k}§}}'));
  await run(tab);
  assert.equal(mark(),wrap('s_{i_{j_{k}}}§'));
  assert.equal(editor.options.cursorStyle,v.TextEditorCursorStyle.Block);
  if(nested){
   await run(tab);
   assert.equal(mark(),'$\\frac{s_{i_{j_{k}}}}{§}$');
  }else{
   await run('undo');
   assert.equal(d.getText(),wrap('s ji{jj{_{k}}}'));
   await run('undo');
   assert.equal(d.getText(),wrap('s ji{jj{jk}}'));
  }
  await close();
 }
 console.log('PARTIAL NOTATION PASS');
 for(const [raw,want] of [
  ['sum1n aji ','\\sum_{i=1}^{n} a_{i} '],['int01 ? t ','int01 ? t  '],
  ['jik ','_{ik} '],['x jij ki ','x_{ij}^{i} '],['ji{jk ','ji{jk  '],
  ['(jik ','(jik  '],['x_{jik ','x_{jik  '],['ker ','ker  '],['sky ','sky  '],['ji{jk  ka ','ji{jk  ka  '],['1.25 ','1.25  ']
 ]){
  const mark=await open('$'+raw+'§$');
  await run('ultraSnips.internal.commitSpace');
  assert.equal(mark(),'$'+want+'§$',raw);
  await close();
 }
 {
  const mark=await open('$§$');
  for(const key of 'xsbji{jk}') await type(key);
  await run('ultraSnips.nestedTab');
  assert.equal(mark(),'$x_{_{i_{k}}§}$');
  await close();
 }
 for(const [prefix,keys,expected] of [
  ['e^{','1/','\\frac{1}{§}'],['x^{','//','\\frac{§}{}'],['t_{','n/','\\frac{n}{§}'],
  ['e^{-','x/','\\frac{x}{§}'],['\\pu{','1/','1/§']
 ]){
  const mark=await open('$'+prefix+'§}$');
  for(const key of keys) await type(key);
  assert.equal(mark(),'$'+prefix+expected+'}$');
  await close();
 }
 for(const [trigger,sign] of [['sp','^'],['sb','_']]){
  const mark=await open('$e§$');
  for(const key of trigger+'//') await type(key);
  await type('a');await run('ultraSnips.nestedTab');await type('b');
  assert.equal(mark(),'$e'+sign+'{\\frac{a}{b§}}$');
  await run('ultraSnips.nestedTab');
  assert.equal(mark(),'$e'+sign+'{\\frac{a}{b}§}$');
  await run('ultraSnips.nestedTab');
  assert.equal(mark(),'$e'+sign+'{\\frac{a}{b}}§$');
  await close();
 }
 console.log('EXPONENT PASS');
 let indents=0;
 const handler=v.commands.registerCommand('markdown.extension.onTabKey',()=>{indents++;});
 try{
  for(const prefix of ['1. ','- ','* ','+ ','2) ','- [ ] ','> ','> - ','    - ','1. 前文 ','- 已有 $x$ ']){
   const mark=await open(prefix+'im§');
   await run('ultraSnips.tab',{markdownList:true});
   assert.equal(mark(),prefix+'$§$');
   await type('x');await run('ultraSnips.tab');
   assert.equal(mark(),prefix+'$x$§');
   await close();
  }
  // Each block shares the same prefix and final-cursor contract.
  for(const [prefix,code,indent,fields] of [
   ['1. ','dm','   ',1],['- ','align2','  ',4],['  10) ','cases2','      ',4],
   ['+ [x] ','chain2','  ',3],['> - ','gather2','>   ',2],['    ','af2','    ',2],
   ['1. 说明：','dm','   ',1],['- 说明 ','align2','  ',4],['> ','dm','> ',1],
   ['1. 前文\n','dm','   ',1],['   ','dm','   ',1]
  ]){
   const mark=await open(prefix+code+'§\n\n## 下一节');
   await run('ultraSnips.tab',{markdownList:true});
   assert.ok(mark().includes('$$\n'+indent),mark());
   for(let i=0;i<fields;i++){
    await type('x');
    await run(code==='dm'?'ultraSnips.tab':'ultraSnips.nestedTab');
   }
   const result=mark();
   assert.ok(result.endsWith('\n'+indent+'$$\n'+indent+'§\n## 下一节'),result);
   for(const line of result.split('$$')[1].split('\n').filter(Boolean))assert.ok(line.startsWith(indent),result);
   assert.equal(await run('ultraSnips.returnToMath'),true,mark());
   await run('ultraSnips.tab');
   assert.equal(mark(),result);
   await type('继续');
   assert.ok(mark().endsWith(indent+'继续§\n## 下一节'),mark());
   await close();
  }
  assert.equal(indents,0);
  for(const input of ['- ','1. trim','- `im§`']){
   const mark=await open(input.includes('§')?input:input+'§');
   await run('ultraSnips.tab',{markdownList:true});
   assert.equal(mark(),input.includes('§')?input:input+'§');
   await close();
  }
  assert.equal(indents,3);
 }finally{handler.dispose();}
 console.log('LIST PASS');
};
