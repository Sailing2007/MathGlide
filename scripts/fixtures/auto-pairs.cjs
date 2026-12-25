const assert = require('node:assert/strict');
const v = require('vscode');
module.exports = async function autoPairs() {
 const run = v.commands.executeCommand;
 const type = async text => {
  await run('workbench.action.focusActiveEditorGroup');
  await run('type', {text});
  await run('ultraSnips.internal.waitForIdle');
 };
 // VS Code may replace an existing auto-close with itself instead of inserting.
 for(const [seed,keys,want] of [
  ['$\\boxed{§}$','xwt','\\boxed{\\widetilde{x}}'],['$\\frac{§}{y}$','xwh','\\frac{\\widehat{x}}'],
  ['$box§$','<->','\\boxed{\\leftrightarrow }'],['$sqrt§$','<->','\\sqrt{\\leftrightarrow }'],
  ['align2§','<->','\\leftrightarrow  &='],['$\\frac{1}{§}$','<->','\\frac{1}{\\leftrightarrow }'],
  ['$x^{§}$','<->','x^{\\leftrightarrow }'],['$x_{§}$','<=','x_{\\le }'],
  ['$\\begin{bmatrix}§\\end{bmatrix}$','=>','\\Rightarrow '],
  ['$\\text{§}$','<->','\\text{<->}'],['$\\operatorname{§}$','<->','\\operatorname{<->}'],
  ['\x60$§$\x60','<->','<->']
 ]){
  const d=await v.workspace.openTextDocument({language:'markdown',content:seed.replace('§','')});
  const e=await v.window.showTextDocument(d);
  await run("workbench.action.focusActiveEditorGroup");
  const pos=d.positionAt(seed.indexOf('§'));
  e.selection=new v.Selection(pos,pos);
  if(['$box§$','$sqrt§$','align2§'].includes(seed))await run('ultraSnips.tab');
  for(const key of keys)await type(key);
  assert.ok(d.getText().includes(want),seed+' '+d.getText());
  if(seed==='$box§$'){
   await type('b');await run('ultraSnips.nestedTab');
   assert.equal(d.getText(),'$\\boxed{\\leftrightarrow b}$');
   assert.equal(d.offsetAt(e.selection.active),d.getText().length-1);
  }
  await run('workbench.action.revertAndCloseActiveEditor');
 }
 // Replacing a selected placeholder may finish a trigger whose prefix is
 // already present. Undo restores the literal trigger, not another expansion.
 const doc=await v.workspace.openTextDocument({language:'markdown',content:'$\\boxed{<-x}$'});
 const view=await v.window.showTextDocument(doc);
 const x=doc.getText().indexOf('x}');
 view.selection=new v.Selection(0,x,0,x+1);
 await type('>');
 assert.equal(doc.getText(),'$\\boxed{\\leftrightarrow }$');
 await run('undo');await run('ultraSnips.internal.waitForIdle');
 assert.equal(doc.getText(),'$\\boxed{<->}$');
 await run('workbench.action.revertAndCloseActiveEditor');
 console.log('ARROW PASS');
 for (const [open, inside, close] of [['(', "r'", ')'], ['[', 'x', ']'], ['([', 'x', '])'], ['{', 'x', '}'], ['(', '', ')'], ['(', "rvv'", ')']]) {
  const d = await v.workspace.openTextDocument({language:'markdown',content:'$$\n\n$$'});
  const e = await v.window.showTextDocument(d);
  e.selection = new v.Selection(1,0,1,0);
  for (const key of '//;r') await type(key);
  // The extension-host type command can omit keyboard auto-closing.
  // Replay the same paired edit and position the caret between its characters.
  for (const key of open) {
   const suffix = {'(':')','[':']','{':'}'}[key];
   const original = d.getText().length;
   await type(key);
   if (d.getText().length === original+1) {
    await type(suffix);
    await run('cursorLeft');
   }
  }
  for (const key of inside) await type(key);
  const line = () => d.lineAt(1).text;
  const mark = () => line().slice(0,e.selection.active.character)+'|'+line().slice(e.selection.active.character);
  if (inside === "rvv'") assert.ok(line().includes("\\boldsymbol{r}'"),mark());
  const at = line().indexOf(close+'}{');
  console.log('PAIR',mark());
  assert.ok(at>=0 && line().includes('\\rho'), mark());
  assert.equal(e.selection.active.character,at,mark());
  for (let i=1;i<=close.length;i++) {
   await run('ultraSnips.nestedTab');
   assert.equal(e.selection.active.character,at+i,mark());
  }
  await run('ultraSnips.nestedTab');
  await type('R');
  assert.ok(line().endsWith(close+'}{R}'),mark());
  await run('workbench.action.revertAndCloseActiveEditor');
 }
};
