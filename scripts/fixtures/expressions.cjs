const assert=require('node:assert/strict');
const v=require('vscode');
module.exports=async function expressions(){
 const run=v.commands.executeCommand;
 const type=async text=>{await run('workbench.action.focusActiveEditorGroup');await run('type',{text});await run('ultraSnips.internal.waitForIdle');};
 const tab=async()=>{await run('ultraSnips.nestedTab');await new Promise(resolve=>setTimeout(resolve,18));};
 const close=()=>run('workbench.action.revertAndCloseActiveEditor');
 const open=async code=>{
  const d=await v.workspace.openTextDocument({language:'markdown',content:'$'+code+'$'});
  const e=await v.window.showTextDocument(d);
  e.selection=new v.Selection(0,code.length+1,0,code.length+1);
  await run('ultraSnips.tab');
  return e;
 };
 for(const code of ['seq','iseq','ivec','rvec','pivec','prvec','matk','matmn','pmatk','pmatmn','detk']){
  const e=await open(code),d=e.document;
  if(!code.endsWith('seq'))assert.match(d.getText(),/\\begin\{[bpv]matrix\}/);
  const count=code.includes('mat')||code==='detk'?9:3;
  for(let i=0;i<count;i++){
   assert.equal(e.selections.length,1,code+' linked fields');
   assert.ok(!e.selection.isEmpty,code+' skipped term '+i+' '+d.getText());
   await type('z+'+(i+1));await tab();
  }
  for(let i=0;i<count;i++)assert.ok(d.getText().includes((code.endsWith('seq')?'z + ':'z+')+(i+1)),d.getText());
  assert.equal(d.offsetAt(e.selection.active),d.getText().length-(code.endsWith('seq')?0:1),code);
  console.log('TERM PASS',code);
  await close();
 }
 const e=await open('ivec'),d=e.document;
 const field=()=>d.getText(e.selection);
 const mark=()=>{const at=d.offsetAt(e.selection.active);return d.getText().slice(0,at)+'§'+d.getText().slice(at);};
 assert.equal(field(),'x_{1}');
 await type('(');
 await type('X-\\mu');
 if(mark().includes('mu§)'))await run('cursorRight');
 else await type(')');
 await type('/');await type('\\sigma');
 assert.ok(mark().includes('(X-\\mu)/\\sigma§'),mark());
 await tab();assert.equal(field(),'x_{2}',mark());
 await type('a');await type('/');await type('(');
 await type('b+c');
 assert.ok(mark().includes('a/(b+c§)'),mark());
 await tab();assert.ok(mark().includes('a/(b+c)§'),mark());
 await tab();assert.equal(field(),'x_{n}',mark());
 await type('z');await type('/');await type('/');
 assert.ok(mark().includes('\\frac{z}{§}'),mark());
 await type('b');await tab();
 assert.ok(mark().includes('\\frac{z}{b}§'),mark());
 await tab();assert.ok(mark().endsWith('\\end{bmatrix}§$'),mark());
 console.log('SLASH PASS',JSON.stringify(mark()));
 await close();
 const row=await open('rvec');
 const value=()=>row.document.getText();
 const live=()=>value().slice(0,row.document.offsetAt(row.selection.active))+'§'+value().slice(row.document.offsetAt(row.selection.active));
 await type('/');await type('/');
 assert.ok(live().includes('\\frac{§}{} &'),live());
 await type('x');await tab();await type('y');await tab();await tab();
 assert.equal(row.document.getText(row.selection),'x_{2}',live());
 await type('a');await type('/');await type('b');await tab();
 assert.equal(row.document.getText(row.selection),'x_{n}',live());
 await type('u');await type('/');await type('(');await type('v+w');
 assert.ok(live().includes('u/(v+w§)'),live());
 await tab();assert.ok(live().includes('u/(v+w)§'),live());
 await tab();assert.ok(live().endsWith('\\end{bmatrix}§$'),live());
 console.log('SLASH row PASS',live());
 await close();
 const nested=await open('ivec');
 const selected=()=>nested.document.getText(nested.selection);
 const marked=()=>{const a=nested.document.offsetAt(nested.selection.active);const t=nested.document.getText();return t.slice(0,a)+'§'+t.slice(a);};
 for(const key of 'X-;m') await type(key);
 assert.ok(marked().includes('X-\\mu'),marked());
 await tab();assert.equal(selected(),'x_{2}',marked());
 await type('sqrt');await tab();await type('a');await tab();
 assert.ok(marked().includes('\\sqrt{a}§'),marked());
 await tab();assert.equal(selected(),'x_{n}',marked());
 await type('grad');await tab();
 assert.equal(selected(),'f',marked());
 await type('g');await tab();
 assert.ok(marked().endsWith('\\end{bmatrix}§$'),marked());
 console.log('TERM PASS nested',JSON.stringify(marked()));
 await close();
 for(const [code,count] of [['emat',9],['dmat',3],['pdmat',3],['mat3x1',3],['pmat1x3',3],['jac',4]]){
  const editor=await open(code);
  for(let i=1;i<=count;i++){
   await type('z+'+i);await tab();
  }
  const content=editor.document.getText();
  for(let i=1;i<=count;i++)assert.ok(content.includes('z+'+i),code+content);
  assert.equal(editor.document.offsetAt(editor.selection.active),content.length-1,code+content);
  await close();
 }
 console.log('TERM PASS grids and Jacobian');
};
