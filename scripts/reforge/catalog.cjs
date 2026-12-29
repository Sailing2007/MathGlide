// Compare public math codes to actual installed command edits, including every
// automatic-class symbol. Also exercise the examples offered by search,
// including redirects and text-only shortcuts in their intended context.
const assert=require('node:assert/strict');
const {parameterTemplates,parseParameters,scriptInput}=require('../../out/core/parameters');
const {expressionInput}=require('../../out/core/expressionInput');
const {notation}=require('../../out/snippets/notation');
const {catalog,usageCatalog,usageRow}=require('../../out/core/catalog');
const {parseSnippets,matchFirstSnippet}=require('../../out/core/snippets');
const api=require('../../out/core/nodes').createLatexSuiteApi();
const {scanContext}=require('../../src/reforge/context.cjs');
module.exports=async function audit(v,rows){
 const load=name=>new Function('require','module','isMarkdown',
  require('../../out/snippets/'+name+'.js')+'\nreturn module.exports;')(()=>api,{},true);
 const snippets=parseSnippets([...load('mathsnip'),...load('structures'),...load('markdown')]);
 const before='$$\n\\begin{aligned}\n\\iint_{S} (',after='\\mathrm{d}A &=  \\\\\n &= \n\\end{aligned}\n$$';
 const context=scanContext(before+after,before.length,{language:'markdown'});
 const cases=[],templates=parameterTemplates(snippets);
 const seen=new Set();
 const items=catalog(snippets);
 const prose=new Set(snippets.filter(s=>s.options.mode.text&&!s.options.mode.inMath()).map(s=>s.description.split(' | ')[0]));
 for(const item of usageCatalog(items,true)){
  const {copy,sample}=usageRow(item,item.label);
  for(const code of [copy,sample,...(item.examples||[])]){
   if(!code||seen.has(code))continue;
   seen.add(code);
   if(prose.has(item.label)&&!item.label.endsWith('N')){
    const m=matchFirstSnippet(snippets,{before:code,mode:scanContext(code,code.length,{language:'markdown'}).mode});
    assert.equal(m?.matchedText,code);
    cases.push([code,m.replacement.insert,'','']);
    continue;
   }
   if(code===item.label&&!item.redirect)continue;
   const match=matchFirstSnippet(snippets,{before:before+code,after,mode:context.mode,scopes:context.latexStack});
   const parsed=[parseParameters(code,templates,notation),scriptInput(code,templates,notation),expressionInput(code,templates,notation)].find(x=>x?.start===0);
   const expected=match?.matchedText===code?match.replacement.insert:parsed?.insert;
   assert(expected,'No expansion for '+code);
   cases.push([code,expected]);
  }
 }
 for(const {label,redirect} of items){
  if(redirect||/^(?:code|dm|flow|fold|h[1-6]|mk|mind|seqd|table)$/.test(label))continue;
  const code=label.replace(/(?<=^(?:af|align|cases|chain|det|gather|p?mat))N$/,'2').replace(/RxC$/,'2x3');
  const match=matchFirstSnippet(snippets,{before:before+code,after,mode:context.mode,scopes:context.latexStack});
  assert.equal(match?.matchedText,code);
  assert.equal(match.snippet.description.split(' | ')[0],label);
  const compact={int:'\\int_{}^{} ',sum:'\\sum_{}^{} '};
  const output=Object.hasOwn(compact,label)?compact[label]:match.replacement.insert;
  const expected=label.startsWith(';')?output.trimEnd():output;
  cases.push([code,expected]);
  // The same explicit trigger must work before an existing closer too.
  // Include both native bracket pairs and a TeX control-word boundary.
  cases.push([code,expected,before+'[','] )'+after]);
  cases.push([code,expected,before.slice(0,-1)+'\\left(','\\right)'+after]);
 }
 assert(cases.length>=422);
 const doc=await v.workspace.openTextDocument({language:'markdown',content:before+after});
 const e=await v.window.showTextDocument(doc);
 const cmd=v.commands.executeCommand;
 for(const [name,output,left=before,right=after] of cases){
  await cmd('leaveSnippet');
  await e.edit(edit=>edit.replace(new v.Range(doc.positionAt(0),doc.positionAt(doc.getText().length)),left+name+right));
  const p=doc.positionAt(left.length+name.length);
  e.selection=new v.Selection(p,p);
  await cmd('ultraSnips.expandSnippet');
  const actual=doc.getText(),expected=left+output+right;
  rows.push({name,ok:actual===expected,...(actual===expected?{}:{expected,actual})});
 }
 await cmd('workbench.action.revertAndCloseActiveEditor');
};
