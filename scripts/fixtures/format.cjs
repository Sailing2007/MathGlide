const assert=require('node:assert/strict');
const v=require('vscode');
module.exports=async function checkFormat(){
 const cmd=v.commands.executeCommand;
 const original='前 $x=（\\frac{a+b}{c}）$ 后 $m=n$';
 const d=await v.workspace.openTextDocument({language:'markdown',content:original});
 const e=await v.window.showTextDocument(d);
 e.selection=new v.Selection(0,3,0,3);
 assert.ok(await cmd('ultraSnips.format'));
 assert.equal(d.getText(),'前 $x = \\left(\\frac{a + b}{c}\\right)$ 后 $m=n$');
 assert.equal(await cmd('ultraSnips.format'),false);
 await cmd('undo');
 assert.equal(d.getText(),original);
 await cmd('workbench.action.revertAndCloseActiveEditor');
 console.log('FORMAT manual PASS');
};
