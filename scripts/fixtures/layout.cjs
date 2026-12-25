const assert=require('node:assert/strict');
const v=require('vscode');
module.exports=async function layout(){
 const run=v.commands.executeCommand;
 for(const [language,source,expected] of [
  ...Array.from({length:6},(_,i)=>['markdown','line\nh'+(i+1),'line\n'+'#'.repeat(i+1)+' ']),
  ['markdown','  h2','  ## '],['markdown','a h2'],['markdown','$h2$'],
  ['markdown','```js\nh2\n```'],['latex','h2'],['markdown','quad'],
  ...Object.entries({quad:'quad ',qquad:'qquad ',thin:',',med:':',thick:';',negsp:'!'}).map(([k,t])=>['markdown','$'+k+'$','$\\'+t+'$'])
 ]){
  const d=await v.workspace.openTextDocument({language,content:source});
  const e=await v.window.showTextDocument(d);
  const pos=d.positionAt(source.endsWith('$')?source.length-1:source.includes('js')?source.indexOf('h2')+2:source.length);
  e.selection=new v.Selection(pos,pos);
  if(expected) await run('ultraSnips.tab');
  else assert.equal(await run('ultraSnips.expandSnippet'),false,source);
  assert.equal(d.getText(),expected??source,source);
  if(expected?.includes('#')) assert.equal(e.selection.active.character,expected.split('\n').pop().length);
  await run('workbench.action.revertAndCloseActiveEditor');
 }
 const d=await v.workspace.openTextDocument({language:'markdown',content:'$indint$ text'});
 const e=await v.window.showTextDocument(d);
 e.selection=new v.Selection(0,7,0,7);
 await run('ultraSnips.tab');
 await run('type',{text:'f'});
 await run('ultraSnips.internal.waitForIdle');
 assert.equal(d.getText(),'$\\int f\\mathrm{d}x$ text');
 const outside=d.positionAt(d.getText().length);
 e.selection=new v.Selection(outside,outside);
 await new Promise(resolve=>setTimeout(resolve,300));
 assert.equal(d.getText(),'$\\int f\\,\\mathrm{d}x$ text');
 assert.equal(d.offsetAt(e.selection.active),d.getText().length);
 await run('workbench.action.revertAndCloseActiveEditor');
 console.log('LAYOUT PASS');
};
