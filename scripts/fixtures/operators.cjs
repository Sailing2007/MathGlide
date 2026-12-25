const assert = require('node:assert/strict');
const vscode = require('vscode');

module.exports = async function operators() {
 const run = vscode.commands.executeCommand;
 const tab = () => run('ultraSnips.nestedTab');
 const type = async text => {
  await run('type', {text});
  await run('ultraSnips.internal.waitForIdle');
 };
 async function open(text) {
  const doc = await vscode.workspace.openTextDocument({language:'markdown', content:text});
  const editor = await vscode.window.showTextDocument(doc);
  const pos = doc.positionAt(text.endsWith('$') ? text.length-1 : text.length);
  editor.selection = new vscode.Selection(pos,pos);
  return editor;
 }
 for(const [code,command] of [['wd','wedge'],['ox','otimes'],['div','div'],['opl','oplus'],['mid','mid'],['defeq','triangleq']]){
  const editor=await open('$a '+code+'$');
  await run('ultraSnips.tab');
  await type('b');
  assert.equal(editor.document.getText(),'$a \\'+command+' b$');
  await run('workbench.action.revertAndCloseActiveEditor');
 }
 const big=await open('$bwd$');
 await run('ultraSnips.tab');
 assert.equal(big.document.getText(big.selection),'i=1');
 await tab();
 assert.equal(big.document.getText(big.selection),'n');
 await tab();
 await type('u');
 assert.equal(big.document.getText(),'$\\bigwedge_{i=1}^{n} u$');
 await run('workbench.action.revertAndCloseActiveEditor');
 console.log('WEDGE PASS');
 const determinant=await open('$det$');
 await run('ultraSnips.tab');
 await type('A');
 assert.equal(determinant.document.getText(),'$\\det A$');
 for(const code of ['det2','detk']){
  const editor=await open('$'+code+'$');
  await run('ultraSnips.tab');
  assert.ok(editor.document.getText().includes('\\begin{vmatrix}'));
 }
 for(const text of ['det','$\\det$','$undet$','\x60$det$\x60']){
  const editor=await open(text);
  if(text.startsWith('\x60')){
   const pos=editor.document.positionAt(5);
   editor.selection=new vscode.Selection(pos,pos);
  }
  await run('ultraSnips.tab');
  assert.equal(editor.document.getText().replace(/\s/g,''),text);
 }
 for (const outer of [false,true]) {
  const e=await open(outer?'align2':'$indint$'), d=e.document;
  await run('ultraSnips.tab');
  if(outer){await type('indint');await tab();}
  assert.ok(d.getText().includes('\\int '),d.getText());
  await type('s');await type('b');await tab();
  const cursor=()=>d.offsetAt(e.selection.active);
  assert.equal(d.getText().slice(cursor()-2,cursor()+1),'_{}',d.getText());
  await type('D');await tab();await type('f');await tab();
  assert.equal(d.getText(e.selection),'x',d.getText());
  assert.ok(d.getText().replaceAll(' ','').includes('\\int_{D}f\\mathrm{d}x'),d.getText());
  await run('jumpToPrevSnippetPlaceholder');
  await run('jumpToPrevSnippetPlaceholder');
  assert.equal(d.getText(e.selection),'D',d.getText());
  await run('workbench.action.revertAndCloseActiveEditor');
 }
 for (const [base, code, expected] of [
  ['\\sum ', 'sb', '_{}'], ['\\prod ', 'sp', '^{}'], ['\\iint ', 'sb', '_{}'],
  ['\\oint ', 'sp', '^{}'], ['\\operatorname{Var} ', 'sr', '^{2}'], ['\\lim ', 'cb', '^{3}'],
 ]) {
  const e=await open('$'+base+code+'$');
  await run('ultraSnips.tab');
  assert.equal(e.document.getText(),'$'+base+expected+'$');
  await run('workbench.action.revertAndCloseActiveEditor');
 }
 for (const input of ['sb','$\\sb$','$asbsb$','$\\text{sb}$','\x60sb\x60']){
  await open(input);
  assert.equal(await run('ultraSnips.expandSnippet'),false,input);
  await run('workbench.action.revertAndCloseActiveEditor');
 }
 const e=await open('$x$');
 await type('s');await type('b');
 assert.equal(e.document.getText(),'$x_{}$');
 await run('workbench.action.revertAndCloseActiveEditor');
 console.log('indint + sb PASS');
};
