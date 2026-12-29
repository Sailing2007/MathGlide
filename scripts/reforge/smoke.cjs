const assert=require('node:assert/strict'),path=require('node:path'),v=require('vscode');
exports.run=async()=>{
 const ext=v.extensions.getExtension('zhengze.mathglide');
 assert.equal(path.dirname(ext.extensionPath),process.env.LATEX_SUITE_INSTALLED_DIR);
 assert.equal(v.workspace.isTrusted,process.env.LATEX_SUITE_RESTRICTED!=='1');
 assert(!v.extensions.getExtension('local.mathglide-preview'));
 await ext.activate();
 const commands=await v.commands.getCommands(true);
 assert(commands.includes('ultraSnips.reforge.markInline'));
 assert(!commands.includes('ultraSnips.internal.waitForIdle'));
 const run=v.commands.executeCommand;
 for(const [start,expected] of [
  ['$$\n\\begin{aligned}\n\\iint_{S} (\\nabla **|\\mathrm{d}A &= \\\\\n&= \n\\end{aligned}\n$$',
   '$$\n\\begin{aligned}\n\\iint_{S} (\\nabla \\cdot |\\mathrm{d}A &= \\\\\n&= \n\\end{aligned}\n$$'],
  ['$$\n\\begin{aligned}\n( &= ;m| \\\\\n&= \n\\end{aligned}\n$$',
   '$$\n\\begin{aligned}\n( &= \\mu| \\\\\n&= \n\\end{aligned}\n$$'],
  ['$\\text{;m|}$',null],['$\\ce{**|}$',null],['plain **|',null],['\x60$;m|$\x60',null],
  ['Hi mk|','Hi $|$'],['dm|','$$\n|\n$$'],['$fr xjik2 rt yjj|$','$\\frac{x_{i}^{2}}{\\sqrt{y_{j}}}|$'],
  ['$prob A B|$','$\\Pr\\left(A\\mid B\\right)|$'],['$frac 1 n|$','$\\frac{1}{n}|$'],
  ['$sqrt 3 x|$','$\\sqrt[3]{x}|$'],['$x jij k2|$','$x_{ij}^{2}|$'],
  ['`$fr a b|$`',null],['$\\text{fr a b|}$',null],['plain fr|',null]
 ]){
  const d=await v.workspace.openTextDocument({language:'markdown',content:start.replace('|','')});
  const e=await v.window.showTextDocument(d);
  const pos=d.positionAt(start.indexOf('|'));
  e.selection=new v.Selection(pos,pos);
  await run('ultraSnips.expandSnippet');
  const at=d.offsetAt(e.selection.active);
  const actual=d.getText().slice(0,at)+'|'+d.getText().slice(at);
  console.log('REFORGE',JSON.stringify({start,actual}));
  assert.equal(actual,expected||start);
  await run('workbench.action.revertAndCloseActiveEditor');
 }
 console.log('REFORGE SMOKE PASS');
};
