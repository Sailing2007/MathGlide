const v=require('vscode'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const cmd=v.commands.executeCommand,cases=require('./cases.json');
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let api,menuKeys,historyKeys;
const keys={
 '回':['jumpToPrevSnippetPlaceholder',2],'进':['ultraSnips.reforge.advance',2],'空':['ultraSnips.reforge.hole',2],'↷':['redo',3],

 '←':['cursorLeft',1],'→':['cursorRight',1],'⇧':['cursorLeftSelect',2],'⇨':['cursorRightSelect',2],
 '⇤':['cursorHome',2],'⌘':['cursorEnd',2],'⇱':['cursorEndSelect',3],'⌫':['deleteLeft',1],
 '↶':['undo',2],'◈':['editor.action.smartSelect.expand',3],'↹':['jumpToNextSnippetPlaceholder',1],
 '⇢':['cursorWordEndRightSelect',3],'⇠':['cursorWordLeft',2],'⌦':['deleteRight',2],
 '⑸':['editor.action.insertSnippet',2,{snippet:'{$TM_SELECTED_TEXT$0}'}],
 '⑹':['editor.action.insertSnippet',2,{snippet:'\\\\overrightarrow{$TM_SELECTED_TEXT}$0'}],
};
function cost(c){return keys[c]?.[1]??( /[~!@#$%^&*()_+{}|:"<>?A-Z]/.test(c)?2:1);}
 for(const [c,name] of Object.entries({'◇':'inline','◆':'write','分':'fr','方':'rt','改':'alter','展':'tab','字':'literal'}))
  keys[c]=['ultraSnips.reforge.'+name,c==='展'?1:2];
async function key(c){
 const code=({扩:'e',层:'ee',包:'ear',根:'r',拆:'u',换:'b'})[c];
 if(code){
  // Establish a stable host snapshot before starting a new preview.
  const e=v.window.activeTextEditor,before=state(e),version=e.document.version;
  await delay(120);
  assert.equal(e.document.version,version);assert.deepEqual(state(e),before);
  const pending=cmd('ultraSnips.reforge.choose');
  for(let i=0;i<100&&!api.menu;i++)await delay(8);
  const session=api.menu;assert(session);
  try{
   await delay(330);
   assert(api.menu===session,'preview closed before interaction');
   assert.equal(session.picker.activeItems[0],session.entries[0]);
   let route='';
   for(let i=0;i<({扩:1,层:2,包:2}[c]||0);i++){
    await cmd('ultraSnips.reforge.wider');await delay(120);route+='→';
    assert(api.menu===session,'preview closed during range change');
    assert.equal(session.path,code.slice(0,i+1));
   }
   if(session.path!==code){
    const at=session.entries.findIndex(x=>x.result?.action.key===code);
    assert(at>0);
    for(let i=1;i<=at;i++){
     await cmd('workbench.action.quickOpenSelectNext');route+='↓';
     for(let j=0;j<60&&session.picker.activeItems[0]!==session.entries[i];j++)await delay(10);
     assert.equal(session.picker.activeItems[0],session.entries[i]);
    }
   }
   await cmd('workbench.action.acceptSelectedQuickOpenItem');
   assert.equal(await pending,['层','扩'].includes(c)?'moved':'applied');await delay(100);menuKeys.push(route+'↵');return;
  }finally{if(api.menu)session.picker.hide();}
 }
 const spec=keys[c];
 // Send the workbench shortcut to this test window. A global undo
 // command may have no focused editor when the window is in the background.
 if(c==='↶'||c==='↷'){
  const doc=v.window.activeTextEditor.document,version=doc.version;
  await cmd('workbench.action.focusActiveEditorGroup');
  await delay(220);
  const focus=await historyKeys.focus();
  await historyKeys.press(c==='↷');
  for(let n=0;n<40&&doc.version===version;n++)await delay(10);
  await delay(30);
  if(doc.version===version)throw Error('History event missing '+JSON.stringify([focus,await historyKeys.focus(),doc.fileName]));
  return;
 }
 if(!spec&&!v.window.state.focused)await cmd('workbench.action.focusActiveEditorGroup');
 const status=spec?await cmd(spec[0],...spec.slice(2)):await cmd('type',{text:c});
 return status;
}
function state(e){
 const s=e.document.getText(),at=p=>e.document.offsetAt(p);
 const a=at(e.selection.start),b=at(e.selection.end);
 return {marked:s.slice(0,a)+(a===b?'|':'«'+s.slice(a,b)+'»')+s.slice(b),
  directions:e.selections.map(x=>[at(x.anchor),at(x.active)])};
}
let serial=0;
async function open(start,language='markdown'){
 const at=start.search(/[|«]/),end=start.includes('»')?start.indexOf('»')-1:at;assert(at>=0);
 const ext={markdown:'md',quarto:'qmd',latex:'tex'}[language];assert(ext);
 const file=path.join(path.dirname(process.env.GLIDE_RESULTS),'sample'+(++serial)+'.'+ext);
 fs.writeFileSync(file,start.replace(/[|«»]/g,''));
 const d=await v.workspace.openTextDocument(v.Uri.file(file));
 assert.equal(d.languageId,language);
 const e=await v.window.showTextDocument(d,{preview:false});
 await cmd('workbench.action.focusActiveEditorGroup');
 await delay(serial===1?850:70);
 e.selection=new v.Selection(d.positionAt(at),d.positionAt(end));
 assert.equal(state(e).marked,start);await delay(100);
 return e;
}
// Round 11 routes, including intermediate carets. Pin exact LaTeX from
// the verified 0.12.1 run rather than normalizing scripts and whitespace.
exports.run=async()=>{
 assert(!v.extensions.getExtension('local.mathglide-preview'));
 const ext=v.extensions.getExtension('zhengze.mathglide');
 api=await ext.activate();
 const rows=[];
 for(const t of cases){
  const e=await open(t.start,t.language);
  const route=t.route;menuKeys=[];
  const actual=[];
  try{
   for(const step of route){
    for(const c of step){
     await key(c);
     // Allow the workbench to finish delimiter auto-closing before the next move.
     if(c==='['||c===']'||c==='(')await delay(60);
    }
    actual.push(state(e).marked);
    assert.equal(e.selections.length,1);
   }
   rows.push({id:t.id,route,menuKeys,cost:[...route.join('')].reduce((n,k)=>n+('层包扩根拆换'.includes(k)?0:cost(k)),0)+menuKeys.reduce((n,k)=>n+2+k.length,0),actual,ok:actual.length===t.expected.length&&actual.every((s,i)=>s===t.expected[i])});
  }catch(err){rows.push({id:t.id,route,actual,ok:false,error:String(err).slice(0,350)});}
  await cmd('workbench.action.revertAndCloseActiveEditor');
 }
 const guards=[],rapid=[];
 {
  const e=await open('$x_1/y_1+@2 3|$');
  const check=(id,expected)=>{assert.equal(state(e).marked,expected);guards.push(id);};
  assert(await key('◆'));
  const expanded=state(e).marked;
  await key('↶');check('undo','$x_1/y_1+@2 3|$');
  await key('↷');check('redo',expanded);
  await cmd('workbench.action.revertAndCloseActiveEditor');
  const undo=await open('Given $fr ? rt|$, then');
  assert(await key('◆'));
  assert.equal(state(undo).marked,'Given $\\frac{|}{\\sqrt{}}$, then');
  await key('↶');
  assert.equal(state(undo).marked,'Given $fr ? rt|$, then');
  for(const c of ' a◆')await key(c);
  assert.equal(state(undo).marked,'Given $\\frac{|}{\\sqrt{a}}$, then');
  await key('x');await key('↹');await key('→');await key('.');
  assert.equal(state(undo).marked,'Given $\\frac{x}{\\sqrt{a}}$.|, then');
  guards.push('undo-template-revise-continue');
  await cmd('workbench.action.revertAndCloseActiveEditor');
  const literal=await open('plain fr|');
  assert.equal(await key('◆'),false);
  assert.equal(state(literal).marked,'plain fr|');guards.push('prose');
  await cmd('workbench.action.revertAndCloseActiveEditor');
  const h=await open('$\\frac{}{y_1}|$');
  await cmd('ultraSnips.reforge.hole');
  assert.equal(state(h).marked,'$\\frac{|}{y_1}$');
  for(const c of 'x_1')await key(c);
  await cmd('ultraSnips.reforge.advance');
  assert.equal(state(h).marked,'$\\frac{x_1}{y_1|}$');
  await cmd('ultraSnips.reforge.advance');
  for(const c of '+@2◆=t')await key(c);
  assert.equal(state(h).marked,'$\\frac{x_1}{y_1}+\\frac{x_2}{y_2}=t|$');
  guards.push('hole-write-copy-continue');
  h.selections=[h.selection,new v.Selection(0,1,0,1)];
  assert.equal(await key('◆'),false);
  assert.equal(h.selections.length,2);guards.push('multi');
  await cmd('workbench.action.revertAndCloseActiveEditor');
 }
 {
  const wrap=await open('$\\frac{a}{b|}$');
  assert(await key('方'));assert.equal(state(wrap).marked,'$\\frac{a}{\\sqrt{b}|}$');
  await key('↶');assert.equal(wrap.document.getText(),'$\\frac{a}{b}$');guards.push('H03');
  await cmd('workbench.action.revertAndCloseActiveEditor');
  const bad=await open('$\\frac{a}{\\custom{b|$');
  for(const k of ['方','分','◆','◇'])assert.equal(await key(k),false);
  await key('+');await key('c');assert.equal(state(bad).marked,'$\\frac{a}{\\custom{b+c|$');
  guards.push('H04');await cmd('workbench.action.revertAndCloseActiveEditor');
  const cancel=await open('$«a+b»$');
  const before=state(cancel),version=cancel.document.version;
  const pending=cmd('ultraSnips.reforge.choose');
  for(let i=0;i<100&&!api.menu;i++)await delay(8);
  assert(api.menu);api.menu.picker.hide();assert.equal(await pending,'cancelled');
  assert.deepEqual(state(cancel),before);assert.equal(cancel.document.version,version);
  guards.push('H02');await cmd('workbench.action.revertAndCloseActiveEditor');
  for(let i=0;i<4;i++){
   const e=await open('Given |');
   for(const k of '◇分a↹b+c方+w↹→.')await key(k);
   rapid.push({id:'field',ok:state(e).marked==='Given $\\frac{a}{\\sqrt{b+c}+w}$.|',actual:state(e).marked});
   await cmd('workbench.action.revertAndCloseActiveEditor');
   const t=cases.find(t=>t.id==='E04'),b=await open(t.start);
   for(const k of t.route.join(''))await key(k);
   rapid.push({id:'bracket',ok:state(b).marked===t.expected.at(-1),actual:state(b).marked});
   await cmd('workbench.action.revertAndCloseActiveEditor');
  }
 }
 {
  for(const [id,input,op] of [['E04','$\\left(x+y\\right)|$','换'],['E02','$\\sqrt{a+b}|$','拆'],['E03','$\\frac{a}{b}|$','换']]){
   const e=await open(input);
   await key(op);const viaMenu=state(e);
   await key('↶');assert.equal(state(e).marked,input);
   assert(await key('改'));assert.deepEqual(state(e),viaMenu);
   guards.push(id+'-parity');
   await cmd('workbench.action.revertAndCloseActiveEditor');
  }
  const plain=await open('plain |');
  await cmd('ultraSnips.reforge.slash');assert.equal(state(plain).marked,'plain /|');
  await cmd('ultraSnips.reforge.tab');assert.match(plain.document.getText(),/^plain \/[ \t]+$/);
  guards.push('plain-keys');
  await cmd('workbench.action.revertAndCloseActiveEditor');
  for(const input of ['$\\custom{a|}$','`$a|$`','$\\text{a|}$','$xj1|$']){
   const e=await open(input);
   await cmd('ultraSnips.reforge.slash');
   assert.equal(state(e).marked,input.replace('|','/|'));
   guards.push('literal-'+input);
   await cmd('workbench.action.revertAndCloseActiveEditor');
  }
  const e=await open('$x|$');
  await cmd('ultraSnips.reforge.slash');
  assert.equal(state(e).marked,'$\\frac{x}{|}$');
  await cmd('ultraSnips.reforge.toggle');await cmd('ultraSnips.reforge.slash');
  assert.equal(state(e).marked,'$\\frac{x}{/|}$');
  await cmd('ultraSnips.reforge.toggle');guards.push('toggle');
  await cmd('workbench.action.revertAndCloseActiveEditor');
 }
 fs.writeFileSync(process.env.GLIDE_RESULTS,JSON.stringify({mode:'safe',extensions:{[ext.id]:ext.packageJSON.version},version:v.version,platform:process.platform,guards,rapid,rows}));
};
const execute=exports.run;
exports.run=async()=>{
 try{historyKeys=await require('./keyboard.cjs').historyKeys();await execute();}
 catch(e){fs.writeFileSync(path.join(process.env.LAB_DIR,'failure.txt'),String(e.stack));throw e;}
 finally{historyKeys?.close();}
};
