const assert=require('node:assert/strict');
const v=require('vscode');
module.exports=async function objects(){
 const run=v.commands.executeCommand;
 const frac='\\frac{x_{i}+1}{\\sqrt{y}}';
 const partial='\\left(\\frac{\\partial G}{\\partial T}\\right)_{p}';
 const content=['$'+frac+'$', '$'+partial+'$ $cpd$', '$$', '\\begin{aligned}', 'a &= x_{i}+1 \\\\', 'b &= ', '\\end{aligned}', '$$'].join('\n');
 const doc=await v.workspace.openTextDocument({language:'markdown',content});
 const editor=await v.window.showTextDocument(doc);
 const caret=n=>{
  const p=doc.positionAt(n);
  editor.selection=new v.Selection(p,p);
  return p;
 };
 const pos=caret(content.indexOf('i}')+1);
 const selected=[];
 for(let step=0;step<10;step++){
  await run('editor.action.smartSelect.expand');
  selected.push(doc.getText(editor.selection));
  if(selected.at(-1)===frac)break;
 }
 console.log('MATH SELECTION',selected);
 for(const value of ['x_{i}','x_{i}+1',frac])assert.ok(selected.includes(value),value);
 for(let step=0;step<selected.length;step++)await run('editor.action.smartSelect.shrink');
 assert.ok(editor.selection.isEmpty && editor.selection.active.isEqual(pos));
 assert.equal(doc.getText(),content);
 const completions=async p=>(await run('vscode.executeCompletionItemProvider',doc.uri,p)).items;
 const rhs=await completions(caret(content.indexOf('b &= ')+5));
 assert.ok(rhs.some(item=>item.insertText==='x_{i}+1'));
 const list=await completions(caret(content.indexOf('cpd$')+3));
 const edit=list.find(item=>item.label.label?.startsWith(partial+'  ·') && item.insertText instanceof v.SnippetString);
 assert.ok(edit,'edit all fields of a nearby constrained derivative');
 await editor.insertSnippet(edit.insertText,edit.range);
 assert.equal(doc.getText(editor.selection),'G');
 await run('type',{text:'H'});
 await run('ultraSnips.internal.waitForIdle');
 await run('ultraSnips.nestedTab');
 assert.equal(doc.getText(editor.selection),'T');
 await run('ultraSnips.nestedTab');
 assert.equal(doc.getText(editor.selection),'p');
 assert.equal(doc.getText(),content.replace('cpd',partial.replace('G','H')));
 await run('leaveSnippet');
 await run('workbench.action.focusActiveEditorGroup');
 await run('undo');
 assert.equal(doc.getText(),content.replace('cpd',partial));
 await run('undo');
 assert.equal(doc.getText(),content);
 await run('workbench.action.revertAndCloseActiveEditor');
};
