// Compare public math codes to actual installed command edits, including every
// automatic-class symbol. Only syntax with a literal standalone trigger belongs
// here. Substitute real sizes for the matrix and alignment patterns.
const assert=require('node:assert/strict');
const {catalog}=require('../../out/core/catalog');
const {parseSnippets,matchFirstSnippet}=require('../../out/core/snippets');
const api=require('../../out/core/nodes').createLatexSuiteApi();
const {scanContext}=require('../../src/reforge/context.cjs');
module.exports=async function audit(v,rows){
 const load=name=>new Function('require','module','isMarkdown',
  require('../../out/snippets/'+name+'.js')+'\nreturn module.exports;')(()=>api,{},true);
 const snippets=parseSnippets([...load('mathsnip'),...load('structures'),...load('markdown')]);
 const before='$$\n\\begin{aligned}\n\\iint_{S} (',after='\\mathrm{d}A &=  \\\\\n &= \n\\end{aligned}\n$$';
 const context=scanContext(before+after,before.length,{language:'markdown'});
 const cases=[];
 for(const {label,redirect} of catalog(snippets)){
  if(redirect||/^(?:code|dm|flow|fold|h[1-6]|im|mind|seqd|table)$/.test(label))continue;
  const code=label.replace(/(?<=^(?:af|align|cases|chain|det|gather|p?mat))N$/,'2').replace(/RxC$/,'2x3');
  const match=matchFirstSnippet(snippets,{before:before+code,after,mode:context.mode,scopes:context.latexStack});
  assert.equal(match?.matchedText,code);
  assert.equal(match.snippet.description.split(' | ')[0],label);
  const compact={int:'\\int_{}^{} ',sum:'\\sum_{}^{} '};
  const output=Object.hasOwn(compact,label)?compact[label]:match.replacement.insert;
  cases.push([code,label.startsWith(';')?output.trimEnd():output]);
 }
 assert(cases.length>=422);
 const doc=await v.workspace.openTextDocument({language:'markdown',content:before+after});
 const e=await v.window.showTextDocument(doc);
 const cmd=v.commands.executeCommand;
 for(const [name,output] of cases){
  await cmd('leaveSnippet');
  await e.edit(edit=>edit.replace(new v.Range(doc.positionAt(0),doc.positionAt(doc.getText().length)),before+name+after));
  const p=doc.positionAt(before.length+name.length);
  e.selection=new v.Selection(p,p);
  await cmd('ultraSnips.expandSnippet');
  const actual=doc.getText(),expected=before+output+after;
  rows.push({name,ok:actual===expected,...(actual===expected?{}:{expected,actual})});
 }
 await cmd('workbench.action.revertAndCloseActiveEditor');
};
