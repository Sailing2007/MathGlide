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
 const type=async text=>{await run('type',{text});await run('ultraSnips.internal.waitForIdle');};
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
 console.log('NESTED CALLS AND DERIVATIONS PASS');
};
