const v=require('vscode'), assert=require('node:assert/strict');
exports.run=async()=>{
 const run=v.commands.executeCommand;
 const doc=await v.workspace.openTextDocument({language:'markdown',content:'- first\n- second\n- im'});
 const e=await v.window.showTextDocument(doc);
 await v.extensions.getExtension(process.env.LATEX_SUITE_TEST_ID).activate();
 await v.extensions.getExtension('yzhang.markdown-all-in-one').activate();
 e.selection=new v.Selection(2,4,2,4);
 await run('ultraSnips.tab',{markdownList:true});
 assert.equal(doc.lineAt(2).text,'- $$');
 assert.equal(e.selection.active.character,3);
 e.selection=new v.Selection(1,2,1,2);
 await new Promise(resolve=>setTimeout(resolve,200));
 await run('ultraSnips.tab',{markdownList:true});
 await new Promise(resolve=>setTimeout(resolve,200));
 assert.match(doc.lineAt(1).text,/^\s+- second$/);
 const list=await v.workspace.openTextDocument({language:'markdown',content:'10. dm\n11. 下一项'});
 const view=await v.window.showTextDocument(list);
 view.selection=new v.Selection(0,6,0,6);
 const tab=()=>run('ultraSnips.tab',{markdownList:true});
 const type=async text=>{await run('type',{text});await run('ultraSnips.internal.waitForIdle');};
 await tab();
 assert.equal(list.getText(),'10. $$\n    \n    $$\n11. 下一项');
 await type('align2');await tab();
 for(const value of ['a','b','c','d']){await type(value);await run('ultraSnips.nestedTab');}
 assert.equal(view.selection.active.line,list.lineCount-2,list.getText());
 await type('继续');
 assert.ok(list.getText().endsWith('\n    $$\n    继续\n11. 下一项'),list.getText());
 const enter=()=>run('ultraSnips.internal.listEnter');
 await enter();
 await new Promise(resolve=>setTimeout(resolve,200));
 console.log('LIST ENTER',JSON.stringify(list.getText()),view.selection.active);
 assert.equal(list.lineAt(view.selection.active).text,'11. ');
 assert.ok(list.getText().endsWith('\n    继续\n11. \n12. 下一项'),list.getText());
 await run('workbench.action.focusActiveEditorGroup');
 assert.equal(v.window.activeTextEditor,view);
 await run('undo');
 assert.ok(list.getText().endsWith('\n    继续\n11. 下一项'),list.getText());
 for(const [lead,indent,expected] of [
  ['1. ','   ','2. '],['  - ','    ','  - '],['> 9) ','>    ','> 10) '],
  ['- [x] ','  ','- [ ] '],['* 说明\n  ','  ','* '],['+ ','  ','+ ']
 ]){
  const d=await v.workspace.openTextDocument({language:'markdown',content:lead+'dm'});
  const editor=await v.window.showTextDocument(d);
  const pos=d.positionAt(d.getText().length);
  editor.selection=new v.Selection(pos,pos);
  await tab();await type('x');await tab();
  assert.equal(d.lineAt(editor.selection.active).text,indent,d.getText());
  await enter();
  assert.ok(d.getText().endsWith('$$\n'+expected),d.getText());
  assert.equal(editor.selection.active.character,expected.length);
  await run('workbench.action.revertAndCloseActiveEditor');
 }
 console.log('MARKDOWN indentation PASS');
};
