const v=require('vscode'),assert=require('node:assert/strict');
module.exports=async function reuse(){
 const run=v.commands.executeCommand;
 const close=()=>run('workbench.action.revertAndCloseActiveEditor');
 const type=async text=>{await run('workbench.action.focusActiveEditorGroup');await run('type',{text});await run('ultraSnips.internal.waitForIdle');};
 const tab=()=>run('ultraSnips.nestedTab');
 async function open(content){
  const doc=await v.workspace.openTextDocument({language:'markdown',content});
  const ed=await v.window.showTextDocument(doc);
  const select=(...pairs)=>{ed.selections=pairs.map(([a,b=a])=>new v.Selection(doc.positionAt(a),doc.positionAt(b)));};
  const selected=()=>doc.getText(ed.selection);
  return {doc,ed,select,selected};
 }
 const accept=async ed=>{
  const version=ed.document.version;
  await run('workbench.action.focusActiveEditorGroup');
  await run('ultraSnips.nearby');
  for(let i=0;i<20 && ed.document.version===version;i++){
   await new Promise(resolve=>setTimeout(resolve,75));
   await run('acceptSelectedSuggestion');
  }
  await run('ultraSnips.internal.waitForIdle');
  assert.ok(ed.document.version>version,'suggestion accepted');
 };
 {
  const prefix='$a_{1}b_{2}+a_{2}b_{3}+';
  const {doc,ed,select,selected}=await open(prefix+'$');
  select([prefix.length]);await accept(ed);
  assert.equal(selected(),'n',doc.getText());
  await type('m');assert.equal(doc.getText(),prefix+'\\cdots+a_{m}b_{m+1}$');
  await close();
 }
 {
  const prefix='$\\sqrt{\\frac{1}{x}+\\frac{1}{y}+';
  const {doc,ed,select,selected}=await open(prefix+'}$');
  select([prefix.length]);await accept(ed);
  assert.equal(selected(),'y',doc.getText());
  await type('z');assert.equal(doc.getText(),prefix+'\\frac{1}{z}}$');
  await close();
 }
 {
  const source='$x_{i}^{S}+y_{j}^{S}+z_{j}^{Q}$';
  const {doc,select,selected}=await open(source);
  select([source.indexOf('S')]);
  await run('ultraSnips.revisit');
  assert.equal(selected(),'S');
  await type('L');await run('ultraSnips.tab');
  const edited=source.replace('S','L');
  assert.equal(doc.getText(),edited);
  select([source.indexOf('+z')]);await run('ultraSnips.replay');
  assert.equal(doc.getText(),edited.replace('S','L'));
  await run('undo');assert.equal(doc.getText(),edited);
  select([source.length-1]);await run('ultraSnips.replay');
  assert.equal(doc.getText(),edited);
  select([source.indexOf('+z')]);await run('ultraSnips.clearTemplate');await run('ultraSnips.replay');
  assert.equal(doc.getText(),edited);
  await close();
 }
 {
  const {doc,ed,select}=await open('$xk2$ $y_{j}$ $u+v$');
  select([4]);await run('ultraSnips.tab');
  const original=doc.getText();
  select([original.indexOf('j}')+2]);
  await accept(ed);
  assert.equal(doc.getText(),original.replace('y_{j}','y_{j}^{2}'));
  await run('undo');
  assert.equal(doc.getText(),original);
  const start=original.indexOf('u+v');
  select([start,start+3]);
  await run('ultraSnips.replay');
  assert.equal(doc.getText(),original.replace('u+v','\\left(u+v\\right)^{2}'));
  await run('undo');
  select([start,start+1],[start+2,start+3]);
  await run('ultraSnips.replay');
  assert.equal(doc.getText(),original.replace('u+v','u^{2}+v^{2}'));
  await run('undo');
  assert.equal(doc.getText(),original);
  await close();
 }
 {
  const tex='\\int_{0}^{1} \\frac{\\sqrt{x_{i}^{2}+1}}{1+t^{2}}\\,\\mathrm{d}t';
  const {doc,ed,select,selected}=await open('$'+tex+'$ $ $');
  const original=doc.getText(),i=original.indexOf('i}'),t=original.lastIndexOf('t');
  select([t,t+1],[i,i+1]);
  await run('ultraSnips.captureTemplate');
  assert.equal(doc.getText(),original);
  select([original.length-1]);await accept(ed);
  assert.equal(selected(),'i',doc.getText());
  await type('vk2');await tab();
  assert.equal(selected(),'t',doc.getText());
  await type('u');
  assert.equal(doc.getText(),original.slice(0,-1)+tex.replace('_{i}','_{v^{2}}').slice(0,-1)+'u$');
  await tab();
  assert.equal(doc.offsetAt(ed.selection.active),doc.getText().length);
  select([doc.getText().length-1]);
  await run('ultraSnips.clearTemplate');
  const version=doc.version;
  await run('ultraSnips.insertTemplate');
  assert.equal(doc.version,version);
  await close();
 }
 {
  const {doc,ed,select}=await open('$\\frac{u}{u}$ $ $');
  const original=doc.getText(),a=original.indexOf('u'),b=original.lastIndexOf('u');
  select([a,a+1],[b,b+1]);
  const pick=run('ultraSnips.reuse');
  await new Promise(resolve=>setTimeout(resolve,250));
  await run('workbench.action.quickOpenSelectNext');
  await run('workbench.action.acceptSelectedQuickOpenItem');
  await run('workbench.action.closeQuickOpen');
  await pick;
  select([original.length-1]);await run('ultraSnips.insertTemplate');
  assert.equal(ed.selections.length,2,doc.getText());
  await type('q');
  assert.equal(doc.getText(),original.slice(0,-1)+'\\frac{q}{q}$');
  await close();
 }
 {
  const tex=['\\begin{bmatrix}','a_{i} & b \\\\','c & d_{k}','\\end{bmatrix}'].join('\n');
  const {doc,select,selected}=await open('$$\n'+tex+'\n$$\n\n$$\n\n$$');
  const original=doc.getText(),i=original.indexOf('i}'),k=original.indexOf('k}');
  select([i,i+1],[k,k+1]);await run('ultraSnips.captureTemplate');
  const insert=original.lastIndexOf('\n$$');
  select([insert]);await run('ultraSnips.insertTemplate');
  assert.equal(selected(),'i',doc.getText());
  await type('p');await tab();assert.equal(selected(),'k');
  await type('q');await tab();
  assert.equal(doc.getText(),original.slice(0,insert)+tex.replace('{i}','{p}').replace('{k}','{q}')+original.slice(insert));
  await close();
 }
 console.log('STRUCTURAL REPLAY AND SELECTED TEMPLATE PASS');
};
