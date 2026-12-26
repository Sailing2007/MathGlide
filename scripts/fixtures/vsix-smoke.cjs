const assert = require('node:assert/strict');
const path = require('node:path');
const vscode = require('vscode');

exports.run = async () => {
	const extension = vscode.extensions.getExtension(process.env.LATEX_SUITE_TEST_ID);
	assert.ok(extension, 'installed extension is discoverable');
	assert.equal(path.dirname(extension.extensionPath), process.env.LATEX_SUITE_INSTALLED_DIR,
		'test must use the installed VSIX, never the development checkout');
	const restricted = process.env.LATEX_SUITE_RESTRICTED === '1';
	assert.equal(vscode.workspace.isTrusted, !restricted, 'real workspace trust state');
	await extension.activate();
 await require("./language.cjs")();
 await require("./thermo.cjs")();
 {
  const doc=await vscode.workspace.openTextDocument({language:"markdown",content:"$\\sigma_{i}$ $sig$"});
  const ed=await vscode.window.showTextDocument(doc);
  const pos=doc.positionAt(doc.getText().length-1);
  ed.selection=new vscode.Selection(pos,pos);
  const list=await vscode.commands.executeCommand("vscode.executeCompletionItemProvider",doc.uri,pos);
  const names=list.items.map(x=>typeof x.label==="string"?x.label:x.label.label);
  assert.ok(names.includes("\\sigma_{i}") && names.includes("\\sigma_{i}  ·  "+(vscode.env.language.startsWith("zh")?"改写":"Edit")),names.join(","));
  assert.ok(names.includes("\\sigma"),names.join(","));
  await vscode.commands.executeCommand("workbench.action.revertAndCloseActiveEditor");
  console.log("NATIVE COMPLETION PASS");
 }
 await require("./objects.cjs")();
 await require("./fields.cjs")();
 await require("./semantics.cjs")();
 await require("./ranking.cjs")();
 await require("./derivations.cjs")();
 await require("./reuse.cjs")();
 await require("./series.cjs")();
 await require("./auto-pairs.cjs")();
 await require("./revisit.cjs")();
 await require("./expressions.cjs")();
 await require("./fraction-sequences.cjs")();
 await require("./distribution.cjs")();
 await require("./scripts-lists.cjs")();
 await require("./navigation.cjs")();
 await require("./delimiters.cjs")();
 await require("./format.cjs")();
 await require("./leave.cjs")();
 await require("./projection.cjs")();
 await require("./operators.cjs")();
 await require("./layout.cjs")();
 await require("./fractions.cjs")();
	const run=vscode.commands.executeCommand;
 const tab=()=>run('ultraSnips.nestedTab');
 const type=async text=>{
   await run('type',{text});
   await run('ultraSnips.internal.waitForIdle');
 };
 assert.ok((await vscode.commands.getCommands()).includes('ultraSnips.find'));
 for(const [input,expected] of [['**','\\cdot '],[';a','\\alpha '],['x12','x_{12}'],['->','\\to '],['xsr','x^{2}'],['xvv','\\boldsymbol{x}'],['deep','\\cdot ']]){
  const d=await vscode.workspace.openTextDocument({language:'markdown',content:'align2'});
  const e=await vscode.window.showTextDocument(d);
  e.selection=new vscode.Selection(0,6,0,6);
  await run('ultraSnips.tab');
  assert.ok(d.getText().includes('begin{aligned}'),d.getText());
  if(input==='deep'){await type('/');await type('/');}
  await type('grad');await tab();
  assert.equal(d.getText(e.selection),'f',d.getText());
  for(const c of input==='deep'?'**':input){ if(c==='*' && !e.selection.isEmpty)await run('ultraSnips.literalStar');else await type(c); }
  assert.ok(d.lineAt(2).text.includes(expected),d.getText());
  await tab();
  if(input==='deep'){
   assert.equal(e.selection.active.character,21);
   await type(';');await type('a');await tab();await tab();
  }
  const rhs=d.lineAt(2).text.indexOf(' &= ')+4;
  assert.equal(e.selection.active.character,rhs,d.getText());
  await tab();assert.equal(e.selection.active.line,3);
  await run('jumpToPrevSnippetPlaceholder');assert.equal(e.selection.active.character,rhs);
  console.log(input,'PASS');
  await run('workbench.action.revertAndCloseActiveEditor');
 }
 console.log('MathGlide VSIX PASS');
};
