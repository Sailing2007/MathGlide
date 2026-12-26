const v=require('vscode'),assert=require('node:assert/strict');
module.exports=async function derivations(){
 const run=v.commands.executeCommand;
 const close=()=>run('workbench.action.revertAndCloseActiveEditor');
 async function open(marked){
  const doc=await v.workspace.openTextDocument({language:'markdown',content:marked.replace('§','')});
  const ed=await v.window.showTextDocument(doc);
  const pos=doc.positionAt(marked.indexOf('§'));
  ed.selection=new v.Selection(pos,pos);
  return ed;
 }
 const type=async text=>{await run('workbench.action.focusActiveEditorGroup');await run('type',{text});await run('ultraSnips.internal.waitForIdle');};
 async function accept(ed){
  const version=ed.document.version;
  await run('ultraSnips.nearby');
  for(let i=0;i<20 && ed.document.version===version;i++){
   await new Promise(resolve=>setTimeout(resolve,75));
   await run('acceptSelectedSuggestion');
  }
  await run('ultraSnips.internal.waitForIdle');
  assert.ok(ed.document.version>version,'suggestion accepted');
 }
 {
  const ed=await open('$§$');
  await type('sqrt sum1n aji');
  await run('ultraSnips.tab');
  assert.equal(ed.document.getText(),'$\\sqrt{\\sum_{i=1}^{n} a_{i}}$');
  assert.equal(ed.selection.active.character,ed.document.getText().length-1);
  await run('undo');
  assert.equal(ed.document.getText(),'$sqrt sum1n aji$');
  await close();
 }
 {
  const ed=await open('$norm sqrt pd f(u)§$');
  await run('ultraSnips.tab');
  assert.equal(ed.document.getText(ed.selection),'u');
  await type('v');
  assert.equal(ed.document.getText(),'$\\left\\lVert \\sqrt{\\frac{\\partial f(u)}{\\partial v}}\\right\\rVert$');
  await run('ultraSnips.nestedTab');
  assert.equal(ed.selection.active.character,ed.document.getText().length-1);
  await close();
 }
 {
  const ed=await open('$int01§$');
  const tab=()=>run('ultraSnips.nestedTab');
  await run('ultraSnips.tab');
  await type('sqrt');await tab();
  assert.equal(ed.document.getText(),'$\\int_{0}^{1} \\sqrt{}\\mathrm{d}x$');
  await type('t');await tab();
  assert.equal(ed.document.getText().slice(ed.selection.active.character),'\\mathrm{d}x$');
  await tab();
  assert.equal(ed.document.getText(ed.selection),'t',ed.document.getText());
  await close();
 }
 {
  const ed=await open('chain2§');
  await run('ultraSnips.tab');
  await type('a');await run('ultraSnips.nestedTab');
  await type('x1');await run('ultraSnips.nestedTab');
  await type('x2');
  await accept(ed);
  assert.equal(ed.document.getText(ed.selection),'2',ed.document.getText());
  await type('3');
  assert.ok(ed.document.getText().includes('&= x_{3}'),ed.document.getText());
  await close();
 }
 const block=rows=>['$$','\\begin{aligned}',...rows,'\\end{aligned}','$$'].join('\n');
 {
  const ed=await open(block(['  a &= x_{1}+b \\\\','  &= x_{2}+b§']));
  const original=ed.document.getText();
  await accept(ed);
  assert.equal(ed.document.getText(),block(['  a &= x_{1}+b \\\\','  &= x_{2}+b \\\\','  &= x_{2}+b']));
  assert.equal(ed.document.getText(ed.selection),'2');
  await type('3');
  assert.ok(ed.document.getText().includes('  &= x_{3}+b'));
  await run('undo');await run('undo');
  assert.equal(ed.document.getText(),original);
  await close();
 }
 {
  const ed=await open(block(['a &= \\frac{x_{i}}{n}§']));
  await accept(ed);
  assert.equal(ed.document.getText(),block(['a &= \\frac{x_{i}}{n} \\\\', '&= \\frac{x_{i}}{n}']));
  assert.equal(ed.document.lineAt(ed.selection.active).text.slice(ed.selection.active.character),'');
  await close();
 }
 for(const empty of [true,false]){
  const rhs=i=>'x_{'+i+'}+y_{'+i+'}';
  const rows=['a &= '+rhs(1)+' \\\\', '&= '+rhs(2)];
  if(empty){rows[1]+=' \\\\';rows.push('&= ');}
  const ed=await open(block([...rows.slice(0,-1),rows.at(-1)+'§']));
  await accept(ed);
  assert.deepEqual(ed.selections.map(s=>ed.document.getText(s)),['2','2'],ed.document.getText());
  await type('3');
  assert.equal(ed.document.getText(),block(['a &= '+rhs(1)+' \\\\', '&= '+rhs(2)+' \\\\', '&= '+rhs(3)]));
  await close();
 }
 {
  const input='limnoo sumk1n {frac 1 n}{int01 {frac ek{-k xk2} {sqrt {1+xk2}}} x}';
  const ed=await open('$§$');
  for(const key of input){await type(key);}
  await run('ultraSnips.tab');
  assert.equal(ed.document.getText(),'$\\lim_{n\\to \\infty} \\sum_{k=1}^{n} \\frac{1}{n}\\int_{0}^{1} \\frac{e^{-k x^{2}}}{\\sqrt{1+x^{2}}}\\mathrm{d}x$');
  await run('undo');
  assert.equal(ed.document.getText(),'$'+input+'$');
  await close();
 }
 {
  const ed=await open('$frac {int01} {sqrt}§$');
  const tab=()=>run('ultraSnips.nestedTab');
  await run('ultraSnips.tab');
  assert.equal(ed.document.getText(),'$\\frac{\\int_{0}^{1} \\mathrm{d}x}{\\sqrt{}}$');
  await type('tk2');await tab();
  assert.equal(ed.document.getText(ed.selection),'t',ed.document.getText());
  await tab();
  assert.equal(ed.document.getText().slice(ed.selection.active.character),'}}$');
  await type('sum1n aji');await tab();
  assert.equal(ed.document.getText(),'$\\frac{\\int_{0}^{1} t^{2}\\mathrm{d}t}{\\sqrt{\\sum_{i=1}^{n} a_{i}}}$');
  await close();
 }
 {
  const rhs=n=>'\\frac{\\sqrt{1+x^{2}}}{(k+'+n+')}';
  const rows=['a &\\le '+rhs(10)+' \\\\', '&\\le '+rhs(11)];
  const ed=await open(block([rows[0],rows[1]+'§']));
  await accept(ed);
  assert.equal(ed.document.getText(ed.selection),'11',ed.document.getText());
  await type('12');
  assert.equal(ed.document.getText(),block([rows[0],rows[1]+' \\\\', '&\\le '+rhs(12)]));
  await close();
 }
 {
  const ed=await open('$frac§$');
  const tab=()=>run('ultraSnips.nestedTab');
  await run('ultraSnips.tab');
  await type('int01');await tab();
  await type('sqrt {1+tk2}');await tab();
  assert.equal(ed.document.getText(ed.selection),'t',ed.document.getText());
  await tab();
  assert.equal(ed.document.getText().slice(ed.selection.active.character),'}$',ed.document.getText());
  await type('sum1n aji');await tab();
  assert.equal(ed.document.getText(),'$\\frac{\\int_{0}^{1} \\sqrt{1+t^{2}}\\mathrm{d}t}{\\sum_{i=1}^{n} a_{i}}$');
  await close();
 }
 {
  const ed=await open('$frac {int01 {sqrt ?}} {sum1n}§$');
  await run('ultraSnips.tab');
  await type('1+u');await run('ultraSnips.nestedTab');
  assert.equal(ed.document.getText(ed.selection),'u',ed.document.getText());
  await run('ultraSnips.nestedTab');
  await type('aji');await run('ultraSnips.nestedTab');
  assert.equal(ed.document.getText(),'$\\frac{\\int_{0}^{1} \\sqrt{1+u}\\mathrm{d}u}{\\sum_{i=1}^{n} a_{i}}$');
  await close();
 }
 {
  const ed=await open(block(['z &= \\frac{p}{q}§']));
  const doc=ed.document,end=ed.selection.active;
  ed.selections=['p}','q}'].map(s=>{
   const i=doc.getText().indexOf(s);
   return new v.Selection(doc.positionAt(i),doc.positionAt(i+1));
  });
  const pick=run('ultraSnips.reuse');
  await new Promise(resolve=>setTimeout(resolve,250));
  await run('workbench.action.acceptSelectedQuickOpenItem');
  await run('workbench.action.closeQuickOpen');
  await pick;
  ed.selection=new v.Selection(end,end);
  await accept(ed);
  assert.equal(doc.getText(ed.selection),'p',doc.getText());
  await type('m');await run('ultraSnips.nestedTab');
  assert.equal(doc.getText(ed.selection),'q',doc.getText());
  await type('n');
  assert.equal(doc.getText(),block(['z &= \\frac{p}{q} \\\\', '&= \\frac{m}{n}']));
  await close();
 }
 console.log('NESTED CALLS AND DERIVATIONS PASS');
};
