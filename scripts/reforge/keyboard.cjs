const v=require('vscode'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const tmp=process.env.LAB_DIR,mode=process.env.LAB_MODE;
const firstTab=mode==='first-tab'||mode==='first-tab-vim';
const vim=['vim','combined','bridge-vim','modules-vim','natural-vim','derive-vim','chain-vim','wrappers-vim','first-tab-vim','aligned-vim','layouts-vim'].includes(mode);
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const cmd=v.commands.executeCommand;
async function connect(){
 const port=Number(fs.readFileSync(path.join(tmp,'user/DevToolsActivePort'),'utf8').split('\n')[0]);
 const targets=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
 const pages=targets.filter(x=>x.type==='page'&&x.url.includes('/workbench'));
 assert.equal(pages.length,1,JSON.stringify(targets.map(x=>[x.type,x.url.slice(0,110)])));
 const ws=new WebSocket(pages[0].webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
 let seq=0;const calls=new Map();
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(calls.has(m.id)){calls.get(m.id)(m);calls.delete(m.id);}};
 const send=(method,params)=>new Promise((resolve,reject)=>{
  const id=++seq;calls.set(id,m=>m.error?reject(Error(m.error.message)):resolve(m.result));
  ws.send(JSON.stringify({method,params,id}));
 });
 return {send,close:()=>ws.close()};
}
const names={Tab:['Tab',9],Escape:['Escape',27],Enter:['Enter',13],ArrowRight:['ArrowRight',39],ArrowLeft:['ArrowLeft',37],ArrowDown:['ArrowDown',40],Backspace:['Backspace',8]};
const punctuation={"'":['Quote',222],'`':['Backquote',192],';':['Semicolon',186],'/':['Slash',191],'.':['Period',190],',':['Comma',188],'=':['Equal',187],'-':['Minus',189],' ':['Space',32],'[':['BracketLeft',219],']':['BracketRight',221],'\\':['Backslash',220]};
function stroke(token){
 if(vim&&/^ctrl:[mjrol]$/.test(token))token=token.replace('ctrl:','ctrl:alt:');
 const parts=token.split(':'),letter=parts.pop();
 const shifted='!@#$%^&*()_+{}<>~',normal='1234567890-=[],.`';
 const shift=shifted.includes(letter)||/^[A-Z]$/.test(letter)||parts.includes('shift');
 const raw=shifted.includes(letter)?normal[shifted.indexOf(letter)]:letter.toLowerCase();
 const [code,vk]=names[letter]||punctuation[raw]||[(/\d/.test(raw)?'Digit':'Key')+raw.toUpperCase(),raw.toUpperCase().charCodeAt(0)];
 const modifiers=(shift?8:0)|(parts.includes('ctrl')?2:0)|(parts.includes('cmd')?4:0)|(parts.includes('alt')?1:0);
 return {key:letter,code,windowsVirtualKeyCode:vk,modifiers};
}
async function key(send,token){
 const p=stroke(token),{key:letter,modifiers}=p;
 await send('Input.dispatchKeyEvent',{...p,type:'rawKeyDown'});
 if(!(modifiers&7)&&(letter.length===1||letter==='Enter')){
  const text=letter==='Enter'?'\r':letter;
  await send('Input.dispatchKeyEvent',{...p,type:'char',text,unmodifiedText:text});
 }
 await send('Input.dispatchKeyEvent',{...p,type:'keyUp'});
}
exports.historyKeys=async()=>{
 const wire=await connect();
 await wire.send('Page.bringToFront',{});
 const mod=process.platform==='darwin'?'cmd:':'ctrl:';
 return {close:wire.close,focus:async()=> (await wire.send('Runtime.evaluate',{expression:"[document.activeElement?.className,document.querySelector('.monaco-dialog-box')?.textContent?.slice(0,140),document.querySelector('.quick-input-widget')?.offsetWidth]",returnByValue:true})).result.value,press:redo=>key(wire.send,mod+(redo?'shift:z':'z'))};
};
const rows=[],extensions={};
let seq=0;
function state(e){
 const s=e.document.getText(),a=e.document.offsetAt(e.selection.start),b=e.document.offsetAt(e.selection.end);
 return s.slice(0,a)+(a===b?'|':'«'+s.slice(a,b)+'»')+s.slice(b);
}
exports.run=async()=>{
 assert(!v.extensions.getExtension('local.mathglide-preview'));
 const wire=await connect();
 const send=wire.send;
 try{
  // Only the isolated workbench target connected above. Keep unfocused
  // trials distinguishable from keyboard tests in an active window.
  await send('Page.bringToFront',{});
  if(process.platform==='darwin'&&!v.window.state.focused){
   // Activate only the parent of this disposable extension host. Never
   // select a user's normal window by application name.
   const script=`ObjC.import('AppKit');
    const app=$.NSRunningApplication.runningApplicationWithProcessIdentifier(${process.ppid});
    if(ObjC.unwrap(app.bundleIdentifier)==='com.microsoft.VSCode')app.activateWithOptions(2);`;
   require('node:child_process').execFileSync('/usr/bin/osascript',['-l','JavaScript','-e',script],{timeout:5000});
   await wait(400);
  }
  for(const id of [...(mode==='control'?[]:['zhengze.mathglide']),...JSON.parse(process.env.LAB_IDS)]){
   const ext=v.extensions.getExtension(id);assert(ext,id);
   // Opening a supported file must activate the extension for the first
   // physical Tab, without a test command masking slow activation.
   if(!firstTab||id!=='zhengze.mathglide')await ext.activate();
   extensions[id]=ext.packageJSON.version;
  }
  async function trial(name,start,keys,expected,pace=55,ext='md'){
   const file=path.join(tmp,'test'+(++seq)+'.'+ext);
   const marker=start.includes('▏')?'▏':'|';
   fs.writeFileSync(file,start.replace(marker,''));
   const doc=await v.workspace.openTextDocument(file),e=await v.window.showTextDocument(doc,{preview:false});
   await cmd('workbench.action.focusActiveEditorGroup');await wait(seq===1&&(!firstTab||vim)?1100:160);
   const pos=doc.positionAt(start.indexOf(marker));
   const placed=performance.now();
   let acknowledged;
   const watching=firstTab&&v.window.onDidChangeTextEditorSelection(ev=>{
    if(ev.textEditor===e&&ev.selections[0]?.active.isEqual(pos))acknowledged=Math.round(performance.now()-placed);
   });
   e.selection=new v.Selection(pos,pos);
   await wait(160);
   if(watching)watching.dispose();
   if(vim&&name!=='normal'){
    await cmd('vscode-neovim.lua','vim.cmd.startinsert()');await wait(200);
    e.selection=new v.Selection(pos,pos);await wait(130);
    assert.equal(state(e),start.replace(marker,'|'));
   }
   if(name==='ime'){
    await send('Input.imeSetComposition',{text:'shu',selectionStart:3,selectionEnd:3});
    await wait(100);await send('Input.insertText',{text:'数'});await wait(140);
   }
   const events=[],focused=v.window.state.focused,t=performance.now();
   if(firstTab)events.push([0,'initial selection',acknowledged??'unconfirmed',state(e)]);
   const tick=what=>events.push([Math.round(performance.now()-t),what,state(e).slice(-75)]);
   const sub=v.workspace.onDidChangeTextDocument(ev=>{if(ev.document===doc&&ev.contentChanges.length)tick(['edit',...ev.contentChanges.map(c=>[c.rangeOffset,c.rangeLength,c.text.slice(0,12)])]);});
   const focus=v.window.onDidChangeWindowState(w=>tick(['focus',w.focused]));
   const selection=v.window.onDidChangeTextEditorSelection(ev=>{if(ev.textEditor===e)tick(['caret',ev.kind]);});
   for(const token of keys){
    tick(token);
    if(token.leave){
     await cmd('leaveSnippet');await wait(120);
    }else if(token.suggest){
     await cmd('editor.action.triggerSuggest');
     await wait(350);
     const view=await send('Runtime.evaluate',{expression:"!!document.querySelector('.suggest-widget.visible')?.offsetWidth",returnByValue:true});
     rows.push({name:name+' list visible',ok:view.result.value,actual:view.result.value,focused});
    }else if(token.hint){
     await wait(180);
     const view=await send('Runtime.evaluate',{expression:`Array.from(document.querySelectorAll('.part.statusbar .statusbar-item')).some(x=>x.offsetWidth&&x.textContent.includes('MathGlide')&&x.textContent.includes(${JSON.stringify(token.hint)}))`,returnByValue:true});
     rows.push({name:name+' '+token.hint,ok:view.result.value,actual:view.result.value,focused});
    }else if(typeof token==='number')await wait(token);
    else {
     if(typeof token==='object'){
      if(token.table)await cmd('ultraSnips.table.'+token.table);
      else if(token.batch)await e.edit(b=>b.insert(e.selection.active,token.batch));
      else if(token.preedit)await send('Input.imeSetComposition',{text:token.preedit,selectionStart:token.preedit.length,selectionEnd:token.preedit.length});
      else await send('Input.insertText',{text:token.text});
     }else await key(send,token);
     if(pace&&!(mode==='cold'&&token==='ctrl:/'))await wait(pace);
    }
   }
   await wait(440);
   sub.dispose();focus.dispose();selection.dispose();const actual=state(e);
   const cost=['derive','derive-vim','handoff','burst','compose'].includes(mode)?keys.filter(x=>typeof x==='string').reduce((a,k)=>{
    const {modifiers,key}=stroke(k);
    a.keys++;
    if(modifiers&8)a.shift++;
    if(modifiers&2)a.ctrl++;
    if(key==='Tab')a.tabs++;
    if(key===' ')a.spaces++;
    return a;
   },{keys:0,shift:0,ctrl:0,tabs:0,spaces:0}):undefined;
   const compact=s=>s.length>512?s.length+' UTF-16 … '+s.slice(-90):s;
   rows.push({name,pace,focused,cost,expected:compact(expected),actual:compact(actual),...(actual===expected?{}:{events,language:doc.languageId,focusedAtEnd:v.window.state.focused}),ok:expected===actual&&e.selections.length===1});
   await cmd('workbench.action.revertAndCloseActiveEditor');
  }
  if(mode==='tables'){
   assert(!v.extensions.getExtension('takumii.markdowntable'));
   const table='| A | B |\n| --- | --- |\n| x | y |\n';
   const start=table.replace('x','x▏');
   const choose=n=>['ctrl:alt:j',360,...Array(n).fill('ArrowDown'),'Enter',200];
   await trial('plain-table','|',[...'table','Tab','A','Tab','B','Tab','C','Tab','x'],
    '| A | B | C |\n| --- | --- | --- |\n| x| |  |  |\n|  |  |  |\n');
   await trial('right',start,[...choose(1),'z'],'| A   |     | B   |\n| --- | --- | --- |\n| x   | z|    | y   |\n');
   await trial('left',start,[...choose(2),'z'],'|     | A   | B   |\n| --- | --- | --- |\n| z|    | x   | y   |\n');
   await trial('move-right',start,choose(3),'| B   | A   |\n| --- | --- |\n| y   | x|   |\n');
   await trial('move-left',table.replace('y','y▏'),choose(3),'| B   | A   |\n| --- | --- |\n| y|   | x   |\n');
   await trial('center',start,choose(5),'|   A   | B   |\n| :---: | --- |\n|   x|   | y   |\n');
   await trial('align-left',start,choose(4),'| A    | B   |\n| :--- | --- |\n| x|    | y   |\n');
   await trial('align-right',start,choose(6),'|    A | B   |\n| ---: | --- |\n|    x| | y   |\n');
   await trial('tab-separated','A\tB\nx\ty|',['cmd:a',200,...choose(0)],'| A|   | B   |\n| --- | --- |\n| x   | y   |');
   const wide='| A   | B   |\n| --- | --- |\n| x   | y   |\n';
   const fenced='~~~\n'+table+'~~~\n';
   await trial('all','▏\n'+table+'\n'+fenced+'\n'+table,[{table:'formatAll'}],'|\n'+wide+'\n'+fenced+'\n'+wide);
   await trial('undo-all','▏\n'+table+'\n'+table,[{table:'formatAll'},220,'cmd:z'],'|\n'+table+'\n'+table);
   await trial('fast-table',table.replace('B','B▏'),['Tab','1','Tab','2','Tab','3'],
    '| A   | B   |\n| --- | --- |\n| x1  | y2  |\n| 3|    |     |\n',50);
   await trial('plain-next',start,[{table:'nextCellWithoutFormat'}],table.replace('y','y|'));
   await trial('plain-back',start,[{table:'previousCellWithoutFormat'}],table.replace('B','B|'));
   await trial('command-csv','a,b\n1,2|',['cmd:a',180,{table:'fromCSV'}],'| a|   | b   |\n| --- | --- |\n| 1   | 2   |');
   await trial('cancel',start,['ctrl:alt:j',350,'Escape'],table.replace('x','x|'));
   fs.writeFileSync(path.join(tmp,'result.json'),JSON.stringify({mode,version:v.version,extensions,rows}));return;
  }
  if(['bridge','bridge-vim'].includes(mode)){
   const block=x=>'$$\n'+x+'\n$$';
   const prefix='\\sum_{i} (\\sigma_{i}-\\sigma_{m})^{2}=\\frac{1}{3} ';
   const body='(\\sigma_{j}-\\sigma_{i})^{2}',sum='\\sum_{i<j} '+body;
   for(const shell of [x=>'$'+x+'$',block]){
    const kind=shell('x')[1]==='$'?'block':'inline';
    await trial(kind+'-sum',shell(prefix+'|'),[...'sum','Enter',{hint:'下限'},...'i<j','Enter',{hint:'上限'},'Enter',{hint:'求和项'},{text:body},'Tab'],shell(prefix+sum+'|'));
    await trial(kind+'-partial',shell('y=|'),[...'fr','Enter','x','Tab',{hint:'分母'},'y','Tab','+','z'],shell('y=\\frac{x}{y}+z|'));
   }
   await trial('partial-sum',block('|'),[...'sum','Enter','i','Tab',{hint:'上限'},'n','Tab',{hint:'求和项'},'x','Tab','+','z'],block('\\sum_{i}^{n} x+z|'));
   await trial('partial-child',block('|'),[...'fr','Enter',...'fr','Enter','a','Tab','b','Tab','c','Tab','+','z'],block('\\frac{\\frac{a}{b}}{c}+z|'));
   await trial('partial-snip',block('|'),[...'fr','Enter','x','Tab',...'rt','Tab','y','Tab','+','z'],block('\\frac{x}{\\sqrt{y}}+z|'));
   await trial('row-script',block('|'),[...'fr','Enter',...'xji',{hint:'先展开下标'},'Tab',{hint:'分子'},'+','z'],block('fr\nx_{i}+z|'));
   await trial('row-continue',block('|'),[...'fr','Enter',...'xji','Tab','Tab','b','Tab','+','z'],block('\\frac{x_{i}}{b}+z|'));
   await trial('row-script-undo',block('fr\nxji|'),['Tab',200,'cmd:z'],block('fr\nxji|'));
   await trial('row-greek',block('fr\n\\sigma js|'),['Tab'],block('fr\n\\sigma_{s}|'));
   await trial('row-script-revisit',block('fr\nx+ujd|\ny'),['Tab'],block('fr\nx+u_{d}|\ny'));
   await trial('row-script-nested',block('fr\nsum\ni\n\najk|'),['Tab',{hint:'求和项'},'Enter','b','Tab'],block('\\frac{\\sum_{i} a_{k}}{b}|'));
   await trial('row-snip',block('fr\n|'),[...'rt','Tab','x','Tab','+','y','Enter','G','Tab'],block('\\frac{\\sqrt{x}+y}{G}|'));
   await trial('early-edit',block('q=fr\nx|\ny'),[{hint:'分子'},'+','a','Tab'],block('q=\\frac{x+a}{y}|'));
   await trial('undo-lines',block('q=fr\nx|'),['Tab',200,'cmd:z'],block('q=fr\nx|'));
   await trial('greek-script',block('u_{d,lim}=\\frac{\\sigma js|}{}'),['Tab'],block('u_{d,lim}=\\frac{\\sigma_{s}|}{}'));
   for(const pace of [30,75]){
    await trial('js-'+pace,'$|$',[...'fr','Tab',...';s',210,...'js','Tab','G','Tab','+','z'],'$\\frac{\\sigma_{s}}{G}+z|$',pace);
    await trial('pair-'+pace,'$|$',[...'fr','Tab','(','x','Tab','+','y','Tab','b','Tab','+','z'],'$\\frac{(x)+y}{b}+z|$',pace);
    await trial('nested-pair-'+pace,'$|$',[...'fr','Tab','(','[','x','Tab','Tab','+','y','Tab','b','Tab'],'$\\frac{([x])+y}{b}|$',pace);
    await trial('wave-'+pace,'$|$',[...'w(x)=A sin kx+B cos kx',240,'Tab','.'],'$w(x)=A \\sin kx+B \\cos kx$.|',pace);
   }
   await trial('wave-native','$w(x)=A \\sin kx+B \\cos kx|$',['Tab','.'],'$w(x)=A \\sin kx+B \\cos kx$.|');
   await trial('wave-undo','$|$',[...'sin ',230,'cmd:z'],'$sin |$');
   await trial('word','$|$',[...'design x+basin y+cosine x'],'$design x+basin y+cosine x|$');
   await trial('text','$\\text{|}$',[...'sin x'],'$\\text{sin x|}$');
   await trial('js-fast','$|$',[...'fr','Tab',...';sjs','Tab','G','Tab','+','z'],'$\\frac{\\sigma_{s}}{G}+z|$',45);
   await trial('entry-word','|draft',[...'mk',220],'mk|draft');
   await trial('mk-default','若|',[...'mk',210,'x','Tab',{text:'成立'}],'若 $x$ 成立|');
   await trial('dm-default','|',[...'dm',210,'x'],block('x|'));
   const table='| A | B |\n| --- | --- |\n| x | y |\n';
   await trial('table','|',[...'table1x2','Tab','A','Tab','B','Tab','x','Tab','y','Tab'],table+'|');
   await trial('table-resume',table.replace('B','B▏'),['Tab'],'| A   | B   |\n| --- | --- |\n| x|   | y   |\n');
   await trial('table-back',table.replace('x','x▏'),['shift:Tab'],'| A   | B|   |\n| --- | --- |\n| x   | y   |\n');
   await trial('table-add',table.replace('y','y▏'),['Tab','z'],'| A   | B   |\n| --- | --- |\n| x   | y   |\n| z|    |     |\n');
   await trial('table-math',table.replace('x','$x▏$'),['Tab','!'],table.replace('x','$x$!|'));
   if(!vim)await trial('table-import','A,B\nx,y|',['cmd:a',180,'ctrl:alt:j',360,'Enter'],'| A|   | B   |\n| --- | --- |\n| x   | y   |');
   if(!vim)await trial('table-undo',table.replace('x','x▏'),['ctrl:alt:j',360,'Enter',250,'cmd:z'],table.replace('x','x|'));
   await trial('table-format',table.replace('x','x▏'),['ctrl:alt:j',360,'Enter'],'| A   | B   |\n| --- | --- |\n| x|   | y   |\n');
   fs.writeFileSync(path.join(tmp,'result.json'),JSON.stringify({mode,version:v.version,extensions,rows}));return;
  }
  if(mode==='modules'||mode==='modules-vim'){
   const display=x=>'$$\n'+x+'\n$$';
   const aligned=(lhs,a,b)=>display('\\begin{aligned}\n'+lhs+' &= '+a+' \\\\\n&= '+b+'\n\\end{aligned}');
   const body='(\\sigma_{j}-\\sigma_{i})^{2}',sum='\\sum_{i<j} '+body;
   const first='\\frac{1}{2}\\sum_{i}s_{i}e_{i}',second='\\frac{1}{4G}\\sum_{i}(\\sigma_{i}-\\sigma_{m})^{2}';
   const chain=aligned('u_{d}',first,second).replace('aligned}\n$$','aligned}|\n$$$$');
   const block=display('|');
   const line=['Enter'];
   for(const pace of [30,75]){
    await trial('paren-'+pace,'$|$',[...'(;s+;m)'],'$(\\sigma +\\mu )|$',pace);
    await trial('reopen-'+pace,'$\\sum_{i} (|)$',[...';s',220,'Tab','+','Q'],'$\\sum_{i} (\\sigma )+Q|$',pace);
    await trial('reenter-'+pace,'若 $n|$',['Tab','shift:Tab','+','x','Tab',{text:'成立'}],'若 $n+x$ 成立|',pace);
    await trial('script-'+pace,aligned('|','a','b'),[...'ujd','Tab'],aligned('u_{d}|','a','b'),pace);
    await trial('live-'+pace,block,[...'chain2','Tab',...'ujd','Tab','a','Tab','b','Tab'],aligned('u_{d}','a','b').replace('aligned}\n$$','aligned}|\n$$$$'),pace);
   }
   await trial('limits',block,[...'sum i {}',{hint:'求和项'},' ','x','Tab'],display('\\sum_{i} x|'));
   await trial('limit-k',block,[...'sum','Enter','k','Enter','Enter',...'ajk','Tab','Tab'],display('\\sum_{k} a_{k}|'));
   await trial('limit-k-cell',aligned('X','|','b'),[...'sum k {} ajk','Tab'],aligned('X','\\sum_{k} a_{k}|','b'));
   await trial('limit-after-equals','$X=|$',[...'sum i {} x','Tab'],'$X=\\sum_{i} x|$');
   await trial('limit-cell',aligned('X','|','b'),[...'sum i {} x','Tab'],aligned('X','\\sum_{i} x|','b'));
   await trial('limit-tex',block,[{text:'sum i<j {} '+body},'Tab'],display(sum+'|'));
   await trial('sum-lines',block,[...'sum',...line,{hint:'下限'},...'i<j',...line,{hint:'上限'},...line,{hint:'求和项'},{text:body},'Tab'],display(sum+'|'));
   await trial('sum-typed',block,[...'sum i<j {} (;s',220,...'_{j}-;s_{i})^{2}','Tab'],display(sum+'|'));
   await trial('nested-lines',block,[...'sum','Enter','i','Enter','Enter',...'fr','Enter','x','Enter',{hint:'分母'},'y','Tab'],display('\\sum_{i} \\frac{x}{y}|'));
   await trial('chain-space',block,[{text:'chain2 u_{d} '+first+' '+second},'Tab'],chain);
   const spaced=first.replace('}s','} s');
   await trial('chain-gaps',block,[{text:'chain2 u_{d} '+spaced+' '+second},'Tab'],chain.replace(first,spaced));
   await trial('chain-lines',block,[...'chain2','Enter',{hint:'起始式'},...'ujd','Enter',{hint:'第 1 行右侧'},{text:first},'Enter',{hint:'第 2 行右侧'},{text:second},'Tab'],chain);
   await trial('chain-undo',block,[{text:'chain2\nujd\n'+first+'\n'+second},'Tab',240,'cmd:z'],display('chain2\nujd\n'+first+'\n'+second+'|'));
   await trial('integral-lines',block,[...'iint',{hint:'Enter 逐行'},'Enter',{hint:'区域'},'S','Enter',{hint:'被积'},...'x+y','Enter',{hint:'微分量'},'A','Tab'],display('\\iint_{S} x+y\\mathrm{d}A|'));
   await trial('matrix-lines',block,[...'mat2','Enter','a','Enter','b','Enter',{hint:'第 2 行 第 1 列'},'c','Enter','d','Tab'],display('\\begin{bmatrix}\na & b \\\\\nc & d\n\\end{bmatrix}|'));
   await trial('omit-lower',block,[...'sum','Enter','Enter','n','Enter','x','Tab'],display('\\sum^{n} x|'));
   await trial('nested-chain',block,[...'chain2','Enter',...'ujd','Enter',...'sum','Enter','i','Enter','Enter',{hint:'求和项'},'x','Enter',{hint:'第 2 行右侧'},'y','Tab'],aligned('u_{d}','\\sum_{i} x','y').replace('aligned}\n$$','aligned}|\n$$$$'));
   await trial('paren-fraction','$\\frac{(|)}{a}$',[...';s',190,'Tab','+','x'],'$\\frac{(\\sigma )+x|}{a}$');
   await trial('paren-aligned',aligned('F','(|)','b'),[...';s',230,'Tab','+','x'],aligned('F','(\\sigma )+x|','b'));
   await trial('paren-resume','$sum i {} (|)$',[...';s'],'$sum i {} (\\sigma{}|)$');
   await trial('paren-return','$sum i {} (|)$',[...';s',220,'ArrowRight','Tab'],'$\\sum_{i} (\\sigma)|$');
   await trial('paren-return-fr','$fr (|) y$',[...';s',220,'ArrowRight','ArrowRight','ArrowRight','Tab'],'$\\frac{(\\sigma)}{y}|$');
   await trial('paren-undo','$a+(|)$',[...';s',270,'cmd:z'],'$a+(;s|)$');
   await trial('paren-text','$\\text{(|)}$',[...';s'],'$\\text{(;s|)}$');
   await trial('lines-latex',block,[...'sum','Enter','i','Enter','Enter','x','Tab'],display('\\sum_{i} x|'),50,'tex');
   await trial('lines-quarto',block,[...'sum','Enter','i','Enter','Enter','x','Tab'],display('\\sum_{i} x|'),50,'qmd');
   await trial('back-display',display('x')+'|',[{hint:'Shift+Tab 返回公式'},'shift:Tab','+','y'],display('x+y|'));
   await trial('back-latex','\\(x\\)|',['shift:Tab','+','y'],'\\(x+y|\\)',55,'tex');
   await v.workspace.getConfiguration('ultraSnips').update('autoMathEntry',false,v.ConfigurationTarget.Global);
   await wait(200);
   await trial('disabled-mk','若|',[...'mk',{hint:'Tab 行内公式'}],'若mk|');
   await v.workspace.getConfiguration('ultraSnips').update('autoMathEntry',true,v.ConfigurationTarget.Global);
   await wait(260);
   await trial('entry','若|',[...'mk',220,...'x','Tab',{text:'可知'}],'若 $x$ 可知|');
   await trial('display-entry','|',[...'dm',220,...'x+y'],'$$\nx+y|\n$$');
   await trial('full-energy','|',[...'dm',220,...'chain2','Enter',...'ujd','Enter',{text:first},'Enter',{text:second},'Tab',200,'Tab'],chain.replace('}|','}')+'|');
   await trial('undo-entry','|',[...'mk',240,'cmd:z'],'mk|');
   await trial('word','|',[...'bookmark mkd dm'],'bookmark mkd dm|');
   await trial('paste','|',[{text:'mk'}],'mk|');
   await trial('code','\x60|\x60',[...'mk'],'\x60mk|\x60');
   await trial('in-math','$|$',[...'mk'],'$mk|$');
   fs.writeFileSync(path.join(tmp,'result.json'),JSON.stringify({mode,version:v.version,extensions,rows}));return;
  }
  if(mode==='natural'||mode==='natural-vim'){
   const group=Array(3).fill('shift:ArrowLeft');
   const work=x=>'$$\n\\begin{aligned}\nP_1 &= \\frac{U^{2}}{R_{1}} \\\\\nP_2 &= '+x+'\n\\end{aligned}\n$$';
   for(const pace of [25,65]){
    await trial('lorentz-'+pace,'由 $|$',[...'F=q(E+vxxB)','ArrowRight',{text:'可知'}],'由 $F=q(E+v\\times B)$ 可知|',pace);
    await trial('torque-'+pace,'$|$',[...';t=r1xxF2+M'],'$\\tau =r_{1}\\times F_{2}+M|$',pace);
    await trial('gradient-'+pace,'$|$',[...'E=-nabla(V1+V2)'],'$E=-\\nabla (V_{1}+V_{2})|$',pace);
   }
   await trial('oscillator','$|$',[...'xddot+2;b xdot+;w2sr x=0'],'$\\ddot{x}+2\\beta \\dot{x}+\\omega_{2}^{2} x=0|$',40);
   await trial('dot-native','$|$',[...'\\cdot+cdot+\\dot{x}+dots'],'$\\cdot+cdot+\\dot{x}+dots|$');
   await trial('postfix-guide','$x+y|$',['.',{hint:'y → .rt'},'.',{hint:'x+y → ..rt'},...'box+z'],'$\\boxed{x+y}+z|$');
   await trial('cross-frac','$|$',[...'fr(vxxB,r1)+Q'],'$\\frac{v\\times B}{r_{1}}+Q|$',35);
   await trial('reserved-dot','$|$',[...'tdot+qdot+odot+vdot',240,'s'],'$tdot+qdot+odot+vdots|$');
   await trial('cross-pause','$|$',[...'vxx',310,'B'],'$v\\times B|$');
   await trial('cross-undo','$|$',[...'vxxB',300,'cmd:z'],'$vxxB|$');
   await trial('cross-greek','$|$',[...';axx;b'],'$\\alpha \\times \\beta |$');
   await trial('cross-paste','$|$',[{text:'vxxB'}],'$vxxB|$');
   await trial('word','$|$',[...'exxon+maxxB+xx+xxx'],'$exxon+maxxB+xx+xxx|$');
   await trial('suggest',work('|'),[{hint:'.ud(分母)'},...'.u',{hint:'.un(分子)'},...'d(R2)+Q'],work('\\frac{U^{2}}{R_{2}}+Q|'));
   await trial('default','$a+b|$',[...group,'B'],'$B|$');
   await trial('menu','$a+b|=c$',[...group,{hint:'U 下方标注'},'ctrl:alt:j',250,'U',200,'k','Tab','+','z'],'$\\underbrace{a+b}_{k}+z|=c$');
   await trial('escape','$a+b|=c$',[...group,'ctrl:alt:j',250,'Escape',200,'B'],'$B|=c$');
   await v.workspace.getConfiguration('ultraSnips').update('selectionShortcuts',true,v.ConfigurationTarget.Global);
   await wait(240);
   await trial('box','$a+b|=c$',[...group,'B',180,'+','z'],'$\\boxed{a+b}+z|=c$');
   await trial('cancel','$|a+b=c$',[...Array(3).fill('shift:ArrowRight'),'C'],'$\\cancel{a+b}|=c$');
   await trial('undo','$a+b|=c$',[...group,'B',250,'cmd:z'],'$«a+b»=c$');
   await trial('undo-continue','$a+b|=c$',[...group,'B',250,'cmd:z',160,'x'],'$x|=c$');
   await trial('fast-select','$x|+y$',['shift:ArrowLeft','B','+','t'],'$\\boxed{x}+t|+y$',25);
   await trial('under','$a+b|=c$',[...group,'U',180,'k','Tab','+','z'],'$\\underbrace{a+b}_{k}+z|=c$');
   await trial('over','$a+b|=c$',[...group,'O',180,'k','Tab','+','z'],'$\\overbrace{a+b}^{k}+z|=c$');
   await trial('nested-select','$\\frac{a+b|}{m}$',[...group,'B',180,'Tab','+','r'],'$\\frac{\\boxed{a+b}}{m+r|}$');
   await trial('prose','abc|',[...group,'B'],'B|');
   await trial('partial','$\\alpha|$',[...group,'B'],'$\\alB|$');
   await trial('text','$\\text{abc|}$',[...group,'B'],'$\\text{B|}$');
   fs.writeFileSync(path.join(tmp,'result.json'),JSON.stringify({mode,version:v.version,extensions,rows}));return;
  }
  if(mode==='derive'||mode==='derive-vim'){
   const squares='v_{1}^{2}+v_{2}^{2}+v_{3}^{2}',speed='\\sqrt{'+squares+'}';
   const dot='F_{1}s_{1}+F_{2}s_{2}+F_{3}s_{3}';
   const row=x=>'$$\n\\begin{aligned}\nv &= '+x+' \\\\\n  &= c\n\\end{aligned}\n$$';
   for(const pace of [25,65]){
    await trial('speed-'+pace,'由 $|$',[...'v=v1sr.sum3..rt','ArrowRight',{text:'可知'}],'由 $v='+speed+'$ 可知|',pace);
    await trial('work-'+pace,'$|$',[...'W=F1s1.sum3+Q'],'$W='+dot+'+Q|$',pace);
    await trial('aligned-'+pace,row('|'),[...'v1sr.sum3..rt.box+z'],row('\\boxed{'+speed+'}+z|'),pace);
    await trial('fraction-'+pace,'$|$',[...'fr','Tab',...'v1sr.sum3..rt','Tab','t','Tab','+','a'],'$\\frac{'+speed+'}{t}+a|$',pace);
   }
   await trial('speed-long','由 $|$',[...'v=rt(v1sr+v2sr+v3sr)','ArrowRight',{text:'可知'}],'由 $v='+speed+'$ 可知|');
   await trial('work-long','$|$',[...'W=F1s1+F2s2+F3s3+Q'],'$W='+dot+'+Q|$');
   await trial('negative','$p-v_{1}|$',[...'.sum3'],'$p-v_{1}.sum3|$');
   const work=(x,y='F_{1}s_{1}')=>'$$\n\\begin{aligned}\nW_1 &= '+y+' \\\\\nW_2 &= '+x+'\n\\end{aligned}\n$$';
   for(const pace of [25,65]){
    await trial('reuse-'+pace,work('|'),[...'.u2+Q'],work('F_{2}s_{2}+Q|'),pace);
    await trial('continue-'+pace,work('|'),[...'.up+Q'],work('F_{1}s_{1}+Q|'),pace);
   }
   const derivation='$$\n\\begin{aligned}\nW_{1} &= F_{1}s_{1} \\\\\nW_{2} &= F_{2}s_{2}\n\\end{aligned}|\n$$';
   for(const last of ['F2s2','.u2']){
    await trial('work-rows-'+last,'$$\n|\n$$',[...'align2','Tab',...'W1','Tab',...'F1s1','Tab',...'W2','Tab',...last,'Tab'],derivation,65);
   }
   const power='\\frac{U^{2}}{R_{1}}',updated='\\frac{U^{2}}{R_{2}}';
   for(const pace of [25,65]){
    await trial('den-'+pace,work('|',power),[...'.ud(R2)+Q'],work(updated+'+Q|',power),pace);
    await trial('num-'+pace,work('|',power),[...'.un(rt(x1))+Q'],work('\\frac{\\sqrt{x_{1}}}{R_{1}}+Q|',power),pace);
    await trial('coefficient-'+pace,work('|','12m v^{2}'),[...'.uc(3)+Q'],work('3m v^{2}+Q|','12m v^{2}'),pace);
   }
   const lines='$$\n\\begin{aligned}\nP_{1} &= '+power+' \\\\\nP_{2} &= '+updated+'\n\\end{aligned}|\n$$';
   for(const last of ['fr(Usr,R2)','.ud(R2)']){
    await trial('power-rows-'+last,'$$\n|\n$$',[...'align2','Tab',...'P1','Tab',...'fr(Usr,R1)','Tab',...'P2','Tab',...last,'Tab'],lines,55);
   }
   const resistance='R_{1}+R_{2}';
   const series='$$\n\\begin{aligned}\nP &= \\frac{U^{2}}{R} \\\\\n&= \\frac{U^{2}}{'+resistance+'} \\\\\n&= \\frac{(I('+resistance+'))^{2}}{'+resistance+'}\n\\end{aligned}|\n$$';
   for(const [label,den,num] of [['full','fr(Usr,R1+R2)','fr((I(R1+R2))sr,R1+R2)'],['reuse','.ud(R1+R2)','.un((I(R1+R2))sr)']]){
    await trial('series-'+label,'$$\n|\n$$',[...'chain3','Tab','P','Tab',...'fr(Usr,R)','Tab',...den,'Tab',...num,'Tab'],series,45);
   }
   const kinetic='$$\n\\begin{aligned}\nE_{1} &= \\frac{1}{2}m v^{2} \\\\\nE_{2} &= \\frac{3}{2}m v^{2}\n\\end{aligned}|\n$$';
   for(const [label,term] of [['full','fr(3,2)m vsr'],['reuse','.uc(fr(3,2))'],['numerator','.un(3)']])
    await trial('energy-'+label,'$$\n|\n$$',[...'align2','Tab',...'E1','Tab',...'fr(1,2)m vsr','Tab',...'E2','Tab',...term,'Tab'],kinetic,55);
   const resumed=(term,next)=>work(term,power).replace('\n\\end{aligned}', ' \\\\\n&= '+next+'\n\\end{aligned}');
   for(const [input,out] of [['.ud(R2)',updated],['.up',power],['.u2',updated],['fr(Usr,R2)',updated],['.ud(R2)+Q',updated+'+Q']]){
    await trial('reopen-'+input,resumed('|','z'),[...input,'Tab','+','a'],resumed(out,'z+a|'),55);
   }
   await trial('reopen-manual',work('|',power).replace('W_2 &= ','W_2 &'),[...'= .ud(R2)'],work(updated+'|',power));
   await trial('reopen-enter',work('|',power),[...'.ud(R2)','Enter','Q'],work(updated+' \\\\\nQ|',power));
   await trial('den-exit',work('|',power),[...'.ud(R2)','shift:Enter'],work(updated,power).replace('\\end{aligned}','\\end{aligned}|'));
   await trial('den-undo',work('|',power),[...'.ud(R2)',300,'cmd:z'],work('.ud(R2)|',power));
   await trial('den-slow',work('|',power),[...'.ud(',{hint:'替换分母'},...'R2',260,')'],work(updated+'|',power));
   await trial('coef-frac',work('|','\\frac{1}{2}m v^{2}'),[...'.uc(fr(3,2))'],work('\\frac{3}{2}m v^{2}|','\\frac{1}{2}m v^{2}'));
   const gravity='$$\n\\begin{aligned}\nE_{1} &= 2mg(h_{1}-h_{2}) \\\\\nE_{2} &= 3mg(h_{1}-h_{2})\n\\end{aligned}|\n$$';
   for(const [label,term] of [['full','3mg(h1-h2)'],['reuse','.uc(3)']])
    await trial('gravity-'+label,'$$\n|\n$$',[...'align2','Tab',...'E1','Tab',...'2mg(h1-h2)','Tab',...'E2','Tab',...term,'Tab'],gravity,55);
   await trial('den-continue',work('|',power),[...'.ud(R2)',260,'ArrowLeft','+','r','ArrowRight','+','Q'],work('\\frac{U^{2}}{R_{2}+r}+Q|',power));
   await trial('den-ambiguous',work('|',power+'+'+power),[...'.ud(R2)'],work('.ud(R2)|',power+'+'+power));
   await trial('coef-sign',work('|','2kx'),[...'.uc(-3)'],work('-3kx|','2kx'));
   await trial('coef-sum',work('|','2x+y'),[...'.uc(3)'],work('.uc(3)|','2x+y'));
   await trial('den-paste',work('|',power),[{text:'.ud(R2)'}],work('.ud(R2)|',power));
   await trial('den-tex',work('|',power),[...'.ud(R2)'],work(updated+'|',power),55,'tex');
   await trial('num-qmd',work('|',power),[...'.un(Vsr)'],work('\\frac{V^{2}}{R_{1}}|',power),55,'qmd');
   await trial('reuse-undo',work('|'),[...'.u2',300,'cmd:z'],work('.u2|'));
   await trial('reuse-mixed',work('|','F_1 s_2'),[...'.u2'],work('.u2|','F_1 s_2'));
   await trial('reuse-full',work('x|'),[...'.up'],work('x.up|'));
   await trial('reuse-nested',work('|','\\frac{m v_1^{2}}{2}'),[...'.u2',250,'+','Q'],work('\\frac{m v_2^{2}}{2}+Q|','\\frac{m v_1^{2}}{2}'));
   await trial('axes','$E_x^{2}|$',[...'.sum3..rt'],'$\\sqrt{E_x^{2}+E_y^{2}+E_z^{2}}|$');
   await trial('undo','$W=F_{1}s_{1}|$',[...'.sum3',300,'cmd:z'],'$W=F_{1}s_{1}.sum3|$');
   await trial('slow','$|$',[...'v1',220,...'sr.sum3',230,...'..rt'],'$'+speed+'|$');
   await trial('resume','$'+squares+'|$',[...'..rt',260,'ArrowLeft','+','k','Tab','+','z'],'$\\sqrt{'+squares+'+k}+z|$');
   await trial('nested','$\\frac{a}{b+c|}$',[...'..hat','Tab','+','z'],'$\\frac{a}{\\hat{b+c}}+z|$');
   await trial('single','$a+b|$',[...'.box'],'$a+\\boxed{b}|$');
   await trial('double','$a+b|$',[...'..box'],'$\\boxed{a+b}|$');
   await trial('mixed','$x_{1}y_{2}|$',[...'.sum3'],'$x_{1}y_{2}.sum3|$');
   await trial('protected','$\\text{x|}$',[...'..rt'],'$\\text{x..rt|}$');
   await trial('paste','$|$',[{text:'v1sr.sum3..rt'}],'$v1sr.sum3..rt|$');
   await trial('tex','\\(F=|\\)',[...'v1sr.sum2..rt'],'\\(F=\\sqrt{v_{1}^{2}+v_{2}^{2}}|\\)',45,'tex');
   await trial('quarto','$p=|$',[...'F1s1.sum3'],'$p='+dot+'|$',45,'qmd');
   fs.writeFileSync(path.join(tmp,'result.json'),JSON.stringify({mode,version:v.version,extensions,rows}));
   return;
  }
  if(mode==='chain'||mode==='chain-vim'){
   const frac='\\frac{a}{b}',v='\\boldsymbol{B}',xs='x_{1}^{2}',g='\\alpha_{2}^{2}';
   for(const pace of [25,65]){
    await trial('sum-'+pace,'$|$',[...'x1sr+;a2sr+Ainvs'],'$'+xs+'+'+g+'+A^{-1}|$',pace);
    await trial('vector-'+pace,'$|$',[...'Bvv1sr**;m0+;ahat2cb'],'$'+v+'_{1}^{2}\\cdot \\mu_{0}+\\hat{\\alpha}_{2}^{3}|$',pace);
    await trial('nested-'+pace,'若 $|$',[...'fr','Tab',...'Bvv1sr','Tab',...'x1sr','Tab','+','z','Tab',{text:'成立'}],'若 $\\frac{'+v+'_{1}^{2}}{'+xs+'}+z$ 成立|',pace);
    await trial('slash-'+pace,'$|$',[...'x1sr/y','Tab','+','z'],'$\\frac{'+xs+'}{y}+z|$',pace);
    await trial('group-'+pace,'$|$',[...'(x1+;a2).rt.box+z'],'$\\boxed{\\sqrt{(x_{1}+\\alpha_{2})}}+z|$',pace);
    await trial('call-'+pace,'$|$',[...'fr(x1sr,rt(y)).box+z'],'$\\boxed{\\frac{'+xs+'}{\\sqrt{y}}}+z|$',pace);
    await trial('field-'+pace,'$|$',[...'fr','Tab',...'x.rt','Tab','y','Tab','+','z'],'$\\frac{\\sqrt{x}}{y}+z|$',pace);
   }
   await trial('slow','$|$',[...'Bvv',260,...'1sr','+',...';a',260,...'2sr'],'$'+v+'_{1}^{2}+'+g+'|$');
   await trial('slow-accent','$|$',[...';a',290,...'hat2cb+;a2sr'],'$\\hat{\\alpha}_{2}^{3}+'+g+'|$');
   await trial('inside-call','$|$',[...'fr(x1.rt,y).box+z'],'$\\boxed{\\frac{\\sqrt{x_{1}}}{y}}+z|$');
   await trial('power-exit','$|$',[...'x1sr','ArrowRight',{text:'成立'}],'$'+xs+'$ 成立|');
   await trial('compact-chain','$|$',[...'fr rt x1sr ;a2sr','ArrowRight',{text:'成立'}],'$\\frac{\\sqrt{'+xs+'}}{'+g+'}$ 成立|');
   await trial('compact-field','$|$',[...'fr','Tab',...'rt Bvv1sr','Tab',...'x1sr','Tab','+','z'],'$\\frac{\\sqrt{'+v+'_{1}^{2}}}{'+xs+'}+z|$');
   await trial('box-exit','$a+b|$',[...'.box','Tab',{text:'成立'}],'$a+\\boxed{b}$ 成立|');
   await trial('slow-index','$|$',[...'x1',260,...'sr+;a2',260,...'sr'],'$'+xs+'+'+g+'|$');
   await trial('reopen','$p+'+frac+'|=z$',[...'.rt','+','k'],'$p+\\sqrt{'+frac+'}+k|=z$');
   await trial('rollback','$p+'+frac+'|$',[...'.rt',300,'cmd:z'],'$p+'+frac+'.rt|$');
   await trial('undo-power','$|$',[...'x1sr',300,'cmd:z'],'$x1sr|$');
   await trial('nested-old','$\\frac{a}{x_{i}|}$',[...'sr','Tab','+','k'],'$\\frac{a}{x_{i}^{2}}+k|$');
   await trial('old-power','$x^{2}|$',[...'sr'],'$x^{2}sr|$');
   await trial('text','$\\text{x|}$',[...'.rt'],'$\\text{x.rt|}$');
   await trial('word','$|$',[...'chart.box+modelinvs+tensorvv'],'$chart.box+modelinvs+tensorvv|$');
   await trial('paste','$|$',[{text:'Bvv1sr+;a2sr+x.rt'}],'$Bvv1sr+;a2sr+x.rt|$');
   await trial('aligned','$$\n\\begin{aligned}\nx &= '+frac+'| \\\\\ny &= z\n\\end{aligned}\n$$',[...'.bar+;a2sr'],'$$\n\\begin{aligned}\nx &= \\overline{'+frac+'}+'+g+'| \\\\\ny &= z\n\\end{aligned}\n$$');
   await trial('tex','\\(x_{i}|\\)',[...'.hat+;a2sr'],'\\(\\hat{x_{i}}+'+g+'|\\)',45,'tex');
   await trial('quarto','$|$',[...'x1.vv+;a2sr'],'$\\boldsymbol{x_{1}}+'+g+'|$',45,'qmd');
   fs.writeFileSync(path.join(tmp,'result.json'),JSON.stringify({mode,version:v.version,extensions,rows}));
   return;
  }
  if(mode==='wrappers'||mode==='wrappers-vim'){
   const menu=(word,accept='Enter')=>['ctrl:alt:j',240,...word,100,accept,180];
   const group=Array(3).fill('shift:ArrowLeft');
   const set=async(key,value)=>{
    await v.workspace.getConfiguration('ultraSnips.bracketEnlargement').update(key,value,v.ConfigurationTarget.Global);
    await wait(200);
   };
   const frac='\\frac{x}{y}',plain='('+frac+')',tall='\\left('+frac+'\\right)';
   await trial('default-enlarge','$('+frac+'|)$',['Tab','+','z'],'$'+tall+'+z|$');
   await set('enabled',false);
   await trial('disabled','$('+frac+'|)$',['Tab','+','z'],'$'+plain+'+z|$');
   await trial('box','$a|+b=c$',[...menu('box'),'+','d'],'$\\boxed{a+b=c}+d|$');
   await trial('unbox','$\\boxed{a+b=c}|$',menu('unbox'),'$a+b=c|$');
   await trial('boxed-undo','$x=y|$',[...menu('box'),'cmd:z'],'$x=y|$');
   await trial('box-selected','$x+y|=z$',[...group,...menu('box')],'$\\boxed{x+y}|=z$');
   await trial('annotate','$x+y|=z$',[...group,...menu('ubr'),'n','Tab','+','z'],'$\\underbrace{x+y}_{n}+z|=z$');
   await trial('overbrace','$x+y|$',[...menu('obr'),'k','Tab','+','z'],'$\\overbrace{x+y}^{k}+z|$');
   await trial('uncancel','$\\cancel{a+b}|$',menu('uncancel'),'$a+b|$');
   await trial('undo-annotation','$a+b|$',[...menu('ubr'),'cmd:z'],'$a+b|$');
   await trial('cancel-preview','$x+y|$' ,menu('can','Escape'),'$x+y|$');
   await trial('cancel-selected','$x+y|=z$',[...group,...menu('can')],'$\\cancel{x+y}|=z$');
   await trial('size-prefix','$(x+y)|^{2}$',menu('size'),'$\\left(x+y\\right)|^{2}$');
   await trial('restore','$\\left(x+y\\right)|$',menu('size'),'$(x+y)|$');
   await set('enabled',true);
   for(const pace of [25,55]){
    await trial('derive-'+pace,'由 $(|)$',['x','/','y','Tab','Tab','+','z','Tab',{text:'可知'}],'由 $'+tall+'+z$ 可知|',pace);
    await trial('reopen-'+pace,'$('+frac+'|)$',['Tab','ctrl:shift:l','+','z','Tab'],'$\\left('+frac+'+z\\right)|$',pace);
   }
   await trial('undo-size','$('+frac+'|)$',['Tab',250,'cmd:z'],'$('+frac+'|)$');
   await trial('inner-only','$[('+frac+'|)]$',['Tab','+','1'],'$['+tall+'+1|]$');
   await trial('two-level','$[('+frac+'|)]$',['Tab','Tab','+','1'],'$\\left['+tall+'\\right]+1|$');
   await trial('neighbor','$('+frac+'|)$ 与 $('+frac+')$',['Tab','+','1'],'$'+tall+'+1|$ 与 $('+frac+')$');
   await trial('integral','$[\\oiint_{S} F|]$',['Tab','+','c'],'$\\left[\\oiint_{S} F\\right]+c|$');
   await trial('already-sized','$\\left('+frac+'|\\right)$',['Tab','+','z'],'$'+tall+'+z|$');
   await trial('ordinary','$(x+y|)$',['Tab','+','z'],'$(x+y)+z|$');
   const block=body=>'$$\n\\begin{aligned}\na &= '+body+' \\\\\n  &= '+plain+'\n\\end{aligned}\n$$';
   await trial('aligned',block('('+frac+'|)'),['Tab','+','z'],block(tall+'+z|'));
   await trial('tex','\\(('+frac+'|)\\)',['Tab','+'],'\\('+tall+'+|\\)',55,'tex');
   await trial('quarto','$('+frac+'|)$',['Tab','+'],'$'+tall+'+|$',55,'qmd');
   await set('triggers',['\\sqrt']);
   await trial('excluded','$('+frac+'|)$',['Tab','+'],'$'+plain+'+|$');
   await set('insertSpaces',true);
   await trial('opt-spaces','$[\\sqrt[3]{x}|]$',['Tab','+'],'$\\left[ \\sqrt[3]{x} \\right]+|$');
   fs.writeFileSync(path.join(tmp,'result.json'),JSON.stringify({mode,version:v.version,extensions,rows}));
   return;
  }
  if(firstTab){
   for(const pace of [55,20,10]){
    await trial('open-'+pace,'若 $n|$',['Tab','+'],'若 $n$+|',pace);
    await trial('return-'+pace,'若 $n$|',['ArrowLeft','Tab','+'],'若 $n$+|',pace);
    await trial('nested-'+pace,'$|$',[...'fr','Tab',...'rt','Tab','x','Tab','y','Tab','+','z'],'$\\frac{\\sqrt{x}}{y}+z|$',pace);
    await trial('resume-'+pace,'$\\frac{x}{b}|$',['ArrowLeft','c','Tab','+'],'$\\frac{x}{bc}+|$',pace);
   }
   await trial('native-after','$n$|',['Tab'],'$n$ |');
   await trial('inline-tex','\\(n|\\)',['Tab','+'],'\\(n\\)+|',35,'tex');
   await trial('inline-quarto','若 $n|$',['Tab','+'],'若 $n$+|',35,'qmd');
   await trial('native-before','|See $n$',['Tab'],'    |See $n$');
   await trial('no-intent','$|$',[...'frrt','Tab'],'$frrt$|');
   await trial('nested-undo','$|$',[...'fr','Tab',...'rt','Tab',230,'cmd:z'],'$\\frac{rt|}{}$');
   await trial('nested-reopen','$|$',[...'fr','Tab',...'rt','Tab','x','Tab','y','Tab','ArrowLeft','z','Tab','+'],'$\\frac{\\sqrt{x}}{yz}+|$');
   for(const pace of [25,55]){
    const write=[...'fr','Tab',...'rt','Tab','x','Tab','y','Tab','+','z','Tab'];
    const revise=['ArrowLeft','ArrowLeft','ArrowLeft','ArrowLeft','+','1','Tab','ArrowRight','ArrowRight','Tab'];
    await trial('sentence-'+pace,'设 $|$',[...write,...revise,{text:'成立，继续比较。'}],
     '设 $\\frac{\\sqrt{x}}{y+1}+z$ 成立，继续比较。|',pace);
    await trial('symbols-'+pace,'取 $|$',[...'fr','Tab',';','m','Tab',';','p','Tab','+','z','Tab',{text:'作为初值。'}],
     '取 $\\frac{\\mu }{\\pi }+z$ 作为初值。|',pace);
    const terms=Array.from({length:3},()=>write.slice(0,-2)).flat();
    await trial('series-'+pace,'设 $|$',[...terms,'z','Tab',{text:'作为初值。'}],
     '设 $'+'\\frac{\\sqrt{x}}{y}+'.repeat(3)+'z$ 作为初值。|',pace);
    const reenter=Array.from({length:4},()=>['ArrowLeft','c','Tab']).flat();
    await trial('reenter-'+pace,'$\\frac{x}{y}|$',[...reenter,'+','z','Tab',{text:'可得'}],
     '$\\frac{x}{ycccc}+z$ 可得|',pace);
   }
   fs.writeFileSync(path.join(tmp,'result.json'),JSON.stringify({mode,version:v.version,extensions,rows}));
   return;
  }
  if(mode==='search'){
   const doc=await v.workspace.openTextDocument({language:'markdown',content:'$x$'});
   await v.window.showTextDocument(doc);await wait(600);
   async function label(code,pattern){
    await cmd('ultraSnips.find');await wait(240);
    await send('Input.insertText',{text:code});await wait(320);
    const view=await send('Runtime.evaluate',{expression:"document.querySelector('.quick-input-widget .monaco-list-row.focused')?.textContent",returnByValue:true});
    const actual=view.result.value;
    rows.push({name:code+' '+pattern,actual,ok:!!actual&&actual.includes(code)&&pattern.test(actual),focused:v.window.state.focused});
    await key(send,'Escape');await wait(180);
   }
   await label(';m',/Auto|自动/);
   await label('**',/Auto|自动/);
   await label('vv',/one letter|单字母/);
   await label('sr',/variable|变量/);
   await label('sin',/before \(|接 \(/);
   await label('xx',/nabla/);
   for(const code of ['fr','rt','sum','int'])await label(code,/Auto|自动/);
   await label('/',/directly|直接/);
   await label('sq',/Manual|手动/);
   await label('sq(x)',/Auto|自动/);
   await label('oint',/Manual|手动/);
   await label('mk',/Auto|自动/);
   for(const code of ['.up','.u2','.un','.ud','.uc'])await label(code,/Auto|自动/);
   await v.workspace.getConfiguration('ultraSnips').update('autoSymbols',false,v.ConfigurationTarget.Global);
   await label('fr',/Manual|手动/);
   await label(';m',/Manual|手动/);
   fs.writeFileSync(path.join(tmp,'result.json'),JSON.stringify({mode,version:v.version,extensions,rows}));
   return;
  }
  if(mode==='phrases'){
   for(const n of [1,2,3,4,5,8,12,16,31,48,49,63,64,127,128,129,256,513]){
    const phrase='比较实验中的应力分布'.repeat(n).slice(0,n);
    await trial('batch-'+n,'若 $n|$',['Tab',{batch:phrase}],'若 $n$ '+phrase+'|');
    if(n<=16)await trial('compose-'+n,'若 $n|$',['ArrowRight',{preedit:'bijiao'},{text:phrase}],'若 $n$ '+phrase+'|');
   }
   await trial('parts','若 $n$|',[{batch:'比较'},{batch:'三次'},{batch:'不同实验结果。'}],'若 $n$ 比较三次不同实验结果。|',5);
   await trial('marked','若 $n|$',['Tab',{preedit:'bi'},{preedit:"bi'jiao"},{text:'比较一下，结果如下。'}],'若 $n$ 比较一下，结果如下。|');
   await trial('delete-all','$x$待比较|',['Backspace','Backspace','Backspace',{batch:'新的实验结果'}],'$x$ 新的实验结果|');
   await trial('manual-gap','$n$ |',[{batch:'比较一下'}],'$n$ 比较一下|');
   await trial('native','$n$|',[{batch:'comparison'}],'$n$comparison|');
   await trial('mixed','$n$|',[{batch:'比较 A 与 B。'}],'$n$ 比较 A 与 B。|');
   await trial('batch-paste','|',[{batch:'若$n$比较'}],'若$n$比较|');
   await trial('double','$$n$$|',[{batch:'比较'}],'$$n$$比较|');
   await trial('inline-code','\x60$n$|\x60',[{batch:'比较'}],'\x60$n$比较|\x60');
   fs.writeFileSync(path.join(tmp,'result.json'),JSON.stringify({mode,version:v.version,extensions,rows}));
   return;
  }
  if(mode==='materials'){
   const block=s=>'$$\n'+s+'\n$$';
   const box='\\boxed{\\sigma_{1}\\le [\\sigma ]}';
   const stress='\\sigma_{1}-\\nu(\\sigma_{2}+\\sigma_{3})';
   const prose='对于各向同性的材料，广义胡克定律给出：$\\varepsilon_{1}= \\frac{'+stress+'}{E}$ 而单相拉伸实验中：$\\varepsilon_{lim}=\\frac{\\sigma_{lim}}{E}';
   const word={text:'比较'},ime=[{preedit:'bi'},{preedit:'bijiao'},word];
   for(const [id,keys] of [['tab',['Tab',word]],['arrow',['ArrowRight',word]],['ime',['Tab',...ime]],
    ['imm',['Tab',{text:'比'},{text:'较'}]],['redo-word',['Tab',word,240,'Backspace','Backspace',{text:'比'}]],
    ['redo-space',['Tab',word,240,'Backspace','Backspace','Backspace',...ime]]]){
    await trial('hooke-'+id,prose+'|$',keys,prose+'$ '+(id==='redo-word'?'比':'比较')+'|');
   }
   await trial('already-out',prose+'$|',ime,prose+'$ 比较|');
   await trial('erase',prose+'$比较|',['Backspace','Backspace',{text:'比'}],prose+'$ 比|');
   await trial('han-batch','$n|$',['Tab',{batch:'比较实验结果'}],'$n$ 比较实验结果|');
   await trial('no-punctuation','$n$|',[{text:'，比较'}],'$n$，比较|');
   await trial('no-paste','|',[{batch:prose+'$比较'}],prose+'$比较|');
   await trial('no-code','\x60$n$|\x60',[word],'\x60$n$比较|\x60');
   await trial('box',block(box+'|'),['Tab'],block(box)+'|');
   await trial('box-inside',block(box.slice(0,-1)+'|}'),['Tab','Tab'],block(box)+'|');
   await trial('display','$$x|$$',['Tab'],'$$x$$|');
   await trial('tex-display','\\[x|\\]',['Tab'],'\\[x\\]|',40,'tex');
   await trial('tex-second','\\[x|\\]',['Tab'],'\\[x\\]|',40,'tex');
   await trial('remain',block('a|+b'),['Tab'],block('a   |+b'));
   for(const pace of [20,155])await trial('less-'+pace,block(stress+'|'),[...' <[\\sigma ]'.trim()],block(stress+'<[\\sigma ]|'),pace);
   await trial('less-bare',block('x|'),['<'],block('x<|'));
   await trial('less-le',block('x|'),[...'<=y'],block('x\\le y|'));
   await trial('less-old',block('x|>y'),['<','b'],block('x<b|>y'));
   await trial('less-code','\x60x|\x60',['<','b'],'\x60x<b|\x60');
   await trial('paste-pair',block('x|'),[{text:'<a>'}],block('x<a>|'));
   await trial('undo-gap','$n|$',['Tab',...ime,300,'cmd:z'],'$n$|');
   fs.writeFileSync(path.join(tmp,'result.json'),JSON.stringify({mode,version:v.version,extensions,rows}));
   return;
  }
  if(mode==='writing'){
   const copies='$x_1/y_1+@2 3|$';
   await trial('copies-undo',copies,['ctrl:;',220,'cmd:z'],copies);
   await trial('copies-redo',copies,['ctrl:;',220,'cmd:z',220,'cmd:shift:z'],'$\\frac{x_1}{y_1}+\\frac{x_2}{y_2}+\\frac{x_3}{y_3}|$');
   const grid=(s,after='')=>'$$\n\\begin{bmatrix}\n'+s+'\n\\end{bmatrix}'+after+'\n$$';
   const row=' \\\\\n';
   await trial('accent','$|$',[...'xhat+ybar+qddot+Bavec+;avv'],'$\\hat{x}+\\overline{y}+\\ddot{q}+\\vec{B}+\\boldsymbol{\\alpha}|$');
   await trial('accent-pause','$|$',[...';a',260,...'vv+z'],'$\\boldsymbol{\\alpha}+z|$');
   await trial('accent-undo','$|$',[...'xhat',260,'cmd:z'],'$xhat|$');
   await trial('slash-power','$|$',[...'xsr/y','Tab','+','z'],'$\\frac{x^{2}}{y}+z|$');
   await trial('slash-greek','$|$',[...';a+;b/y','Tab','+','z'],'$\\alpha +\\frac{\\beta}{y}+z|$');
   await trial('slash-after-pause','$|$',[...';m',260,...'/y','Tab','+','z'],'$\\frac{\\mu}{y}+z|$');
   await trial('sqrt-call','$|$',[...'sq(x12)+z'],'$\\sqrt{x_{12}}+z|$');
   await trial('square','$|$',[...'sq','Tab','+','y'],'$\\square +y|$');
   await trial('grow',grid('|'),['a','Tab','b','Enter','c','Tab','d','shift:Enter','+','z'],grid('a & b'+row+'c & d','+z|'));
   await trial('grow-undo',grid('a|'),['Tab',250,'cmd:z'],grid('a|'));
   await trial('resume',grid('a| & b'+row+'c & d'),['Tab','Tab','Tab','Tab','+','z'],grid('a & b'+row+'c & d','+z|'));
   await trial('tab-pair','$f([x|])$',['Tab','+','y','Tab','+','z'],'$f([x]+y)+z|$');
   await trial('tab-sized','$\\left(x|\\right)$',['Tab','+','z'],'$\\left(x\\right)+z|$');
   await trial('tab-spaced','$\\left\\langle x|\\,\\right\\rangle$',['Tab','+','z'],'$\\left\\langle x\\,\\right\\rangle+z|$');
   await trial('tab-spaced-inner','$f([x|\\,])$',['Tab','+','y','Tab','+','z'],'$f([x\\,]+y)+z|$');
   await trial('tab-pair-prose','$f(n|)$',['Tab','Tab',{text:'且为'}],'$f(n)$ 且为|');
   await trial('subscripts','$|$',[...'x12+y3I+;m0I+;p2r'],'$x_{12}+y_{3}I+\\mu_{0}I+\\pi_{2}r|$');
   await trial('slow-scripts','$|$',[...'x12+;m01I'],'$x_{12}+\\mu_{01}I|$',170);
   await trial('script-undo','$|$',[...'x1',270,'cmd:z'],'$x1|$');
   await trial('script-undo-step','$|$',[...'x1',270,'2',270,'cmd:z'],'$x_{1}2|$');
   await trial('native-scripts','$|$',[...'x^2+v_2+abc123+\\log2'],'$x^2+v_2+abc123+\\log2|$');
   await trial('sum-ratio','$|$',[...'sum i=1 n aji/bji','Tab'],'$\\sum_{i=1}^{n} \\frac{a_{i}}{b_{i}}|$');
   await trial('integral','$|$',[...'int 0 1 dt/1+t^2','Tab'],'$\\int_{0}^{1} \\frac{dt}{1+t^2}|$');
   await trial('fraction-prime',"$f''|$",['/','x','Tab'],"$\\frac{f''}{x}|$");
   await trial('direct-undo','$|$',[...';m0I/2;pr',300,'cmd:z'],'$\\frac{\\mu_{0}I}{2;pr|}$');
   await trial('direct-pause','$|$',[...';m',250,...'0I/2;p',250,'r','Tab','+','z'],'$\\frac{\\mu_{0}I}{2\\pi r}+z|$');
   fs.writeFileSync(path.join(tmp,'result.json'),JSON.stringify({mode,version:v.version,extensions,rows}));
   return;
  }
  if(mode==='suite'){
   const lhs='\\boldsymbol{B}(r)=',rhs='\\frac{\\mu_{0}I}{2\\pi r}';
   const line=s=>'$'+lhs+s+'$';
   const align=s=>'$$\n\\begin{aligned}\n'+lhs.replace('=',' &= ')+s+' \\\\\n&= z\n\\end{aligned}\n$$';
   const words='设单位长度上绕组匝数为 ',han={text:'且为'};
   for(const pace of [20,145]){
    await trial('direct-'+pace,line('|'),[...';m0I/2;pr','Tab','+','z'],line(rhs+'+z|'),pace);
    await trial('empty-'+pace,'$|$',[...'//x','Tab','y','Tab','+','z'],'$\\frac{x}{y}+z|$',pace);
    await trial('field-'+pace,line('|'),[...'fr ;mj0I 2;pr','Tab','+','z'],line(rhs+'+z|'),pace);
    await trial('auto-'+pace,line('|'),[...'fr ;m0I 2;pr','ArrowRight',han],line(rhs)+' 且为|',pace);
    await trial('grid-'+pace,align('|'),[...'fr ;mj0I 2;pr','Tab'],align(rhs+'|'),pace);
    await trial('turns-'+pace,words+'$|$',['n','Tab',han],words+'$n$ 且为|',pace);
    await trial('slash-'+pace,'$|$',['x','/','y','Tab','+','z'],'$\\frac{x}{y}+z|$',pace);
   }
   await trial('full', '$|$',[...'\\boldsymbol{B}(r)=fr ;mj0I 2;pr','Tab','Tab',han],line(rhs)+' 且为|');
   await trial('pause',line('|'),[...'fr ;m',250,...'j0I 2;p',250,'r','Tab'],line(rhs+'|'));
   await trial('group',line('|'),[...'fr ;mj{0I}',...' 2;pr','Tab'],line('\\frac{\\mu_{0I}}{2\\pi r}|'));
   await trial('new-turns',words+'|',['ctrl:m','n','Tab',han],words+'$n$ 且为|');
   await trial('existing-turns',words+'$n|$',['Tab',han],words+'$n$ 且为|');
   await trial('turns-tex','\\(n|\\)',['Tab','+'],'\\(n\\)+|',40,'tex');
   await trial('turns-quarto',words+'$n|$',['Tab',han],words+'$n$ 且为|',40,'qmd');
   await trial('prime','$|$',[..."f'(x)",'/','y','Tab','+','z'],"$\\frac{f'(x)}{y}+z|$");
   await trial('prime-only','$|$',[..."f''(x)+g'(x)"],"$f''(x)+g'(x)|$");
   await trial('literal','$x|$',['alt:/','y'],'$x/y|$');
   await trial('literal-after-toggle','$x|$',['ctrl:shift:/',180,'alt:/','y','ctrl:shift:/',180],'$x/y|$');
   await trial('slash-undo','$x|$',['/',220,'cmd:z'],'$x|$');
   await trial('slash-reopen','$x|$',['/','y','Tab','ctrl:shift:l','+','z','Tab'],'$\\frac{x}{y+z}|$');
   await trial('slash-pair','$(a+b)|$',['/','c','Tab'],'$\\frac{(a+b)}{c}|$');
   await trial('inside','$\\frac{|}{}$',[...';mj0I','Tab',...'2;pr','Tab'],'$'+rhs+'|$');
   await trial('plain','|',[..."n/x';m"],"n/x';m|");
   await trial('text','$\\text{|}$',[...'x/y ;m'],'$\\text{x/y ;m|}$');
   await trial('pasted','$|$',[{text:'fr ;mj0I 2;pr'}],'$fr ;mj0I 2;pr|$');
   fs.writeFileSync(path.join(tmp,'result.json'),JSON.stringify({mode,version:v.version,extensions,rows}));
   return;
  }
  if(mode==='compose'){
   for(const pace of [5,10,15,35,120]){
    for(const [route,keys] of [
     ['wrap',[...'rt x','ctrl:/','y','Tab']],
     ['fields',[...'fr','Tab',...'rt','Tab','x','Tab','y','Tab']],
     ['compact',[...'fr rt x y','Tab']],
     ['calls',[...'fr(rt(x),y)']]
    ])await trial(route+'-'+pace,'$|$',[...keys,'+','z'],'$\\frac{\\sqrt{x}}{y}+z|$',pace);
   }
   await trial('term','$q+|$',[...'rt x+1','ctrl:/','y','Tab','+','z'],'$q+\\frac{\\sqrt{x+1}}{y}+z|$');
   await trial('undo','$|$',[...'rt x','ctrl:/',220,'cmd:z'],'$rt x|$');
   await trial('reopen','$|$',[...'rt x','ctrl:/','y','Tab','ctrl:shift:l','+','a','ctrl:l','+','b'],'$\\frac{\\sqrt{x}}{y+a}+b|$');
   await trial('inline','故|',['ctrl:m',...'rt x','ctrl:/','y','Tab','ArrowRight',{text:'成立'}],'故 $\\frac{\\sqrt{x}}{y}$ 成立|');
   await trial('word','$|$',[...'sort x','ctrl:/','y','Tab'],'$\\frac{sort x}{y}|$');
   fs.writeFileSync(path.join(tmp,'result.json'),JSON.stringify({mode,version:v.version,extensions,rows}));
   return;
  }
  if(mode==='cold'){
   for(let i=0;i<4;i++){
    await trial('fraction-'+i,'故 $q+x_i|$',['ctrl:/','y',80,...'+1','Tab','+','z','ArrowRight',{text:'成立'}],'故 $q+\\frac{x_i}{y+1}+z$ 成立|',35);
   }
   fs.writeFileSync(path.join(tmp,'result.json'),JSON.stringify({mode,version:v.version,extensions,rows}));
   return;
  }
  if(mode==='handoff'||mode==='burst'){
   for(const pace of mode==='burst'?[5,10]:[15,30]){
    for(let i=0;i<3;i++){
     await trial('split-'+pace+'-'+i,'故 $q+x_i|$',['ctrl:/',...'y+1','Tab','+','z','ArrowRight',{text:'成立'}],'故 $q+\\frac{x_i}{y+1}+z$ 成立|',pace);
     await trial('direct-'+pace+'-'+i,'$|$',[...'fr rt x y','ArrowRight',{text:'成立'}],'$\\frac{\\sqrt{x}}{y}$ 成立|',pace);
     if(mode==='burst'){
      await trial('compact-'+pace+'-'+i,'$|$',[...'fr rt x y','Tab','+','z'],'$\\frac{\\sqrt{x}}{y}+z|$',pace);
      await trial('calls-'+pace+'-'+i,'$|$',[...'fr(rt(x),y)+z'],'$\\frac{\\sqrt{x}}{y}+z|$',pace);
     }
     await trial('fields-'+pace+'-'+i,'$|$',[...'fr','Tab',...'rt','Tab','x','Tab','y','Tab','+','z'],'$\\frac{\\sqrt{x}}{y}+z|$',pace);
    }
   }
   if(mode==='burst'){
    fs.writeFileSync(path.join(tmp,'result.json'),JSON.stringify({mode,version:v.version,extensions,rows}));
    return;
   }
   const end=['ArrowRight',{text:'成立'}];
   const whole=(name,keys,body,pace=45)=>trial(name,'故|',['ctrl:m',...keys,...end],'故 $'+body+'$ 成立|',pace);
   const body='\\frac{\\sqrt{x}}{y}';
   const forms={calls:[...'fr(rt(x),y)'],compact:[...'fr rt x y','Tab'],fields:[...'fr','Tab',...'rt','Tab','x','Tab','y','Tab']};
   for(const [name,keys] of Object.entries(forms)){
    await whole('exit-'+name,keys,body);
    await whole('continue-'+name,[...keys,'+','z'],body+'+z');
    const rhs=name==='fields'?[...'rt','Tab','z','Tab']:name==='calls'?[...'rt(z)']:[...'rt z','Tab'];
    await whole('equal-'+name,[...keys,'=',...rhs],body+'=\\sqrt{z}');
   }
   await whole('exit-auto',[...'fr rt x y'],body);
   await whole('equal-auto',[...'fr rt x y=rt z'],body+'=\\sqrt{z}');
   await whole('prefix-auto',[...'q=fr rt x y'],'q='+body);
   await whole('equal-tab',[...'fr rt x y=rt z','Tab'],body+'=\\sqrt{z}');
   await whole('sum-auto',[...'sum i=1 n 1/i'],'\\sum_{i=1}^{n} \\frac{1}{i}');
   await whole('simple-auto',[...'fr x y'],'\\frac{x}{y}');
   await whole('simple-shortcut',['x','ctrl:/','y','Tab'],'\\frac{x}{y}');
   await whole('simple-calls',[...'fr(x,y)'],'\\frac{x}{y}');
   await whole('exit-hint',[...'fr x y',{hint:'退出并展开'}],'\\frac{x}{y}');
   await whole('prefix-symbol',[...';a=fr x y'],'\\alpha =\\frac{x}{y}');
   await whole('paused-auto',[...'fr xsr',240,...' rt y'],'\\frac{x^{2}}{\\sqrt{y}}');
   await whole('auto-limits',[...'int 0 1 rt x'],'\\int_{0}^{1} \\sqrt{x}');
   await trial('ctrl-l','$|$',[...'fr rt x y','ctrl:l',{text:'成立'}],'$'+body+'$ 成立|');
   await whole('incomplete',[...'fr rt x'],'fr rt x');
   await whole('literal',['x','alt:/','y'],'x/y');
   await whole('pasted',[{text:'fr x y'}],'fr x y');
   await trial('existing','$fr x y|$',end,'$fr x y$ 成立|');
   await trial('undo','$|$',[...'fr rt x y','ArrowRight',250,'cmd:z'],'$fr rt x y$|');
   await trial('reenter','$|$',[...'fr rt x y','ArrowRight',220,'ctrl:shift:l','ctrl:shift:l','+','a'],'$\\frac{\\sqrt{x}}{y+a|}$');
   for(const pace of [25,140]){
    await trial('nested-compact-'+pace,'$|$',[...'fr','Tab',...'rt x','Tab','y','Tab','+','z'],'$'+body+'+z|$',pace);
    await trial('single-r-'+pace,'$|$',[...'fr','Tab','r','Tab','f','Tab','+','z'],'$\\frac{r}{f}+z|$',pace);
   }
   await v.workspace.getConfiguration('ultraSnips').update('autoSymbols',false,v.ConfigurationTarget.Global);
   await whole('disabled',[...'fr x y'],'fr x y');
   fs.writeFileSync(path.join(tmp,'result.json'),JSON.stringify({mode,version:v.version,extensions,rows}));
   return;
  }
  if(mode==='structures'){
   const display=s=>'$$\n'+s+'\n$$';
   const align=(left,right)=>display('\\begin{aligned}\nx &= '+left+' \\\\\n&= '+right+'\n\\end{aligned}');
   const raw='fr(rt(x+1),fr(a,b))+z';
   const result='\\frac{\\sqrt{x+1}}{\\frac{a}{b}}+z';
   for(const speed of [15,145]){
    await trial('calls-'+speed,'$|$',[...raw],'$'+result+'|$',speed);
    await trial('fields-'+speed,'$|$',[...'fr','Tab',...'rt','Tab','x','Tab','y','Tab','+','z'],'$\\frac{\\sqrt{x}}{y}+z|$',speed);
   }
   await trial('deep',display('|'),[...'fr','Tab',...'rt','Tab',...'fr','Tab','a','Tab','b','Tab','c','Tab','+','d'],display('\\frac{\\sqrt{\\frac{a}{b}}}{c}+d|'));
   await trial('stay',display('|'),[...'fr','Tab',...'rt','Tab','x','ArrowRight','+','z','Tab','b','Tab'],display('\\frac{\\sqrt{x}+z}{b}|'));
   await trial('last-child',display('|'),[...'fr','Tab','x','Tab',...'rt','Tab','b','Tab','+','z'],display('\\frac{x}{\\sqrt{b}}+z|'));
   await trial('inside-parent',display('|'),[...'fr','Tab',...'rt(x)+y','Tab','z','Tab'],display('\\frac{\\sqrt{x}+y}{z}|'));
   await trial('reopen',display('\\frac{\\sqrt{x|}}{b}'),['ctrl:l','+','c','ctrl:l','+','z'],display('\\frac{\\sqrt{x}}{b+c}+z|'));
   await trial('reverse',display('\\frac{\\sqrt{x|}}{b}'),['ctrl:l','ctrl:shift:l','+','d'],display('\\frac{\\sqrt{x+d|}}{b}'));
   await trial('reenter-grid',align('\\frac{\\sqrt{x|}}{b}','z'),['ctrl:l','+','c','ctrl:l','ctrl:l','+','d'],align('\\frac{\\sqrt{x}}{b+c}','z+d|'));
   await trial('reenter-grid-tab',align('\\frac{\\sqrt{x|}}{b}','z'),['Tab','+','c','Tab','Tab','+','d'],align('\\frac{\\sqrt{x}}{b+c}','z+d|'));
   await trial('back-field',display('|'),[...'fr','Tab',...'rt','Tab','x','Tab','y','shift:Tab','ArrowRight','+','c','Tab','Tab'],display('\\frac{\\sqrt{x+c}}{y}|'));
   await trial('grid',display('|'),[...'chain2','Tab','x','Tab',...'fr(rt(x),y)','Tab',...'rt(z)','Tab'],align('\\frac{\\sqrt{x}}{y}','\\sqrt{z}').replace('\\end{aligned}','\\end{aligned}|'));
   await trial('combination',display('|'),[...'fr(sin(x)sr,rt(1+;a))'],display('\\frac{\\sin(x)^{2}}{\\sqrt{1+\\alpha }}|'));
   await trial('sum','\\begin{align}\nx &= |\n\\end{align}',[...'sum(i=1,n,fr(1,i))'],'\\begin{align}\nx &= \\sum_{i=1}^{n} \\frac{1}{i}|\n\\end{align}',40,'tex');
   await trial('integral',display('|'),[...'int(0,1,rt(x))'],display('\\int_{0}^{1} \\sqrt{x}|'));
   await trial('undo',display('|'),[...raw,240,'cmd:z'],display(raw+'|'),25);
   await trial('redo',display('|'),[...raw,240,'cmd:z',130,'cmd:shift:z'],display(result+'|'),25);
   await trial('native',display('|'),[...'\\frac{a}{b}+\\rt(x)+sqrt(x)'],display('\\frac{a}{b}+\\rt(x)+sqrt(x)|'));
   await trial('bad-arity',display('|'),[...'fr(x)+rt(a,b)+fr(x,,y)'],display('fr(x)+rt(a,b)+fr(x,,y)|'));
   await trial('identifiers',display('|'),[...'sort(x)+afr(x,y)+int(x)'],display('sort(x)+afr(x,y)+int(x)|'));
   await trial('paste',display('|'),[{text:raw}],display(raw+'|'));
   await trial('text',display('\\text{|}'),[...'fr(a,b)'],display('\\text{fr(a,b)|}'));
   await trial('prose','|',[...'fr(a,b)'],'fr(a,b)|');
   await trial('after-exit',display('|'),[...'fr(rt(x),y)',210,'ctrl:shift:l','+','b'],display('\\frac{\\sqrt{x}}{y+b|}'));
   await trial('reopen-tab',display('\\frac{\\sqrt{x|}}{b}'),['Tab','+','c','Tab','+','z'],display('\\frac{\\sqrt{x}}{b+c}+z|'));
   await trial('fast-again','$|$',[...raw],'$'+result+'|$',10);
   await trial('hint',display('|'),[...'fr(rt(x),',{hint:'【分母】'},'y',')'],display('\\frac{\\sqrt{x}}{y}|'));
   await trial('paused',display('|'),[...'fr(rt(;a)',250,...',y)+rt(z)'],display('\\frac{\\sqrt{\\alpha }}{y}+\\sqrt{z}|'));
   await trial('shortcut',display('|'),['x','ctrl:/',...'rt','Tab','y','Tab','+','z'],display('\\frac{x}{\\sqrt{y}}+z|'));
   await trial('remaining',display('\\frac{\\sqrt{x|}+y}{b}'),['ctrl:l','+','1'],display('\\frac{\\sqrt{x}+1|+y}{b}'));
   await trial('fast-exit','设|',['ctrl:m',...'fr(rt(x),y)','ArrowRight',{text:'成立'}],'设 $\\frac{\\sqrt{x}}{y}$ 成立|',25);
   await v.workspace.getConfiguration('ultraSnips').update('autoSymbols',false,v.ConfigurationTarget.Global);
   await trial('disabled',display('|'),[...raw],display(raw+'|'));
   fs.writeFileSync(path.join(tmp,'result.json'),JSON.stringify({mode,version:v.version,extensions,rows}));
   return;
  }
  if(mode==='flow'){
   const math=s=>'$$\n\\begin{aligned}\nx &= '+s+' \\\\\n&= y\n\\end{aligned}\n$$';
   const fraction=s=>math('\\frac{'+s+'}{}');
   for(const pace of [20,155]){
    await trial('direct-'+pace,math('|'),[...';m0I/2;pr','Tab','+','z'],math('\\frac{\\mu_{0}I}{2\\pi r}+z|'),pace);
    await trial('field-'+pace,math('|'),[...'fr','Tab',';','m','Tab','b','Tab'],math('\\frac{\\mu }{b}|'),pace);
    await trial('both-fields-'+pace,math('|'),[...'fr','Tab',';','m','Tab',';','p','Tab','+','z'],math('\\frac{\\mu }{\\pi }+z|'),pace);
    await trial('paren-'+pace,math('|'),[...'fr','Tab','(',...'sin(;a)',')','Tab','b','Tab'],math('\\frac{(\\sin(\\alpha ))}{b}|'),pace);
    await trial('functions-'+pace,math('|'),[...'sin(x)sr+cos(x)sr<=1'],math('\\sin(x)^{2}+\\cos(x)^{2}\\le 1|'),pace);
    await trial('curl-'+pace,math('|'),[...'(nablaxxBvv)**Svv'],math('(\\nabla \\times \\boldsymbol{B})\\cdot \\boldsymbol{S}|'),pace);
   }
   await trial('join-parens',math('|'),[...'fr','Tab','(',...'rt','Tab','y','Tab','b','Tab'],math('\\frac{(\\sqrt{y})}{b}|'));
   await trial('split-trigger',math('(|)'),[...'sin(;',220,'m',')','+','z'],math('(\\sin(\\mu )+z|)'));
   await trial('nested-undo',math('|'),[...'fr','Tab','(',...'rt','Tab',150,'cmd:z'],fraction('(rt|)'));
   await trial('nested-stay',math('|'),[...'fr','Tab','(',...'rt','Tab','y','ArrowRight','+','z','Tab','Tab','b','Tab'],math('\\frac{(\\sqrt{y}+z)}{b}|'));
   await trial('inside',math('(|)'),[...';m**Bvv'],math('(\\mu \\cdot \\boldsymbol{B}|)'));
   await trial('inside-call',math('(|)'),[...'fr x y','Tab'],math('(\\frac{x}{y}|)'));
   await trial('inside-field-call',math('|'),[...'fr','Tab','(',...'fr x y','Tab',')','Tab','b','Tab'],math('\\frac{(\\frac{x}{y})}{b}|'));
   await trial('inside-command',math('\\left(|\\right)'),[...'nabla','Tab'],math('\\left(\\nabla |\\right)'));
   await trial('inside-second',math('(|)'),[...';m', 'ArrowRight','+','z'],math('(\\mu )+z|'));
   await trial('rapid-template',math('|'),[...'sin(x)+rt','Tab','b','Tab'],math('\\sin(x)+\\sqrt{b}|'),25);
   await trial('mixed-flow',math('|'),[...'xsr+ycb!=0<->z>=0'],math('x^{2}+y^{3}\\ne 0\\leftrightarrow z\\ge 0|'));
   await trial('native',math('|'),[...'\\sin(x)+\\cos(y)+\\nabla'],math('\\sin(x)+\\cos(y)+\\nabla|'));
   await trial('word',math('|'),[...'design(x)+basin(x)+src+abcbs+xxx'],math('design(x)+basin(x)+src+abcbs+xxx|'));
   await trial('text',math('\\text{|}'),[...'sin(x)+xsr>=2'],math('\\text{sin(x)+xsr>=2|}'));
   await trial('compact',math('|'),[...'fr xsr',210,' ','y','Tab'],math('\\frac{x^{2}}{y}|'));
   await trial('undo',math('|'),[...'sin(x)sr>=1',250,'cmd:z'],math('sin(x)sr>=1|'),25);
   await trial('paste',math('|'),[{text:'sin(x)sr>=1'}],math('sin(x)sr>=1|'));
   await trial('inline','$|$',[...'sin(x)sr+cos(y)cb'],'$\\sin(x)^{2}+\\cos(y)^{3}|$');
   await trial('tex','\\begin{align}\nx &= (|)\n\\end{align}',[...'sin(x)sr'], '\\begin{align}\nx &= (\\sin(x)^{2}|)\n\\end{align}',55,'tex');
   await trial('selected',math('|'),[...'oint','Tab',...';a',200,'Tab','f','Tab'],math('\\oint_{\\alpha } f|'));
   await trial('selected-fast',math('|'),[...'oint','Tab',...';a','Tab','f','Tab'],math('\\oint_{\\alpha } f|'));
   await trial('leave-existing',math('(|)'),[...';m','ArrowRight','+','y'],math('(\\mu )+y|'),15);
   await trial('greek-power',math('|'),[...';a',180,...'sr+;bcb'],math('\\alpha ^{2}+\\beta ^{3}|'));
   await trial('greek-letter',math('|'),[...';m',220,'B'],math('\\mu B|'));
   await trial('greek-vector',math('|'),[...';m',220,...'Bvv'],math('\\mu \\boldsymbol{B}|'));
   await trial('undo-pair',math('(|)'),[...';m',200,'cmd:z'],math('(;m|)'));
   await trial('redo-pair',math('(|)'),[...';m',200,'cmd:z',150,'cmd:shift:z'],math('(\\mu |)'));
   await trial('not-math','|',[...'sin(x)sr>=1'],'sin(x)sr>=1|');
   await trial('name',math('|'),[...'sin+cos+nabla+xx'],math('sin+cos+nabla+xx|'));
   await trial('literal-greater',math('x|>z'),[...'<=y'],math('x\\le y|>z'));
   await trial('empty-parent',math('|'),[...'fr','Tab'],fraction('|'));
   fs.writeFileSync(path.join(tmp,'result.json'),JSON.stringify({mode,version:v.version,extensions,rows}));
   return;
  }
  if(mode==='hybrid'){
   const display=x=>'$$\n\\begin{aligned}\nA &= '+x+' \\\\\n&= z\n\\end{aligned}\n$$';
   const norm='\\left|x\\right|';
   await trial('absolute',display('a<'+norm+'▏'),['ctrl:/','y','Tab','+','z'],display('a<\\frac{'+norm+'}{y}+z|'));
   await trial('absolute-undo',display(norm+'▏'),['ctrl:/',180,'cmd:z'],display(norm+'|'));
   await trial('relation','$a\\le b|$',['ctrl:/','y','Tab','+','c'],'$a\\le \\frac{b}{y}+c|$');
   await trial('reopen-flux',display('\\iint_{S|} F \\cdot \\mathrm{d}\\boldsymbol{A}'),['ctrl:l','+','G','ctrl:l','i','ctrl:shift:l','+','H'],display('\\iint_{S} F+G+H| \\cdot \\mathrm{d}\\boldsymbol{Ai}'));
   await trial('nested',display('\\frac{a|}{b}'),['ctrl:l','+','x','ctrl:/','y','Tab','ctrl:l','+','z'],display('\\frac{a}{b+\\frac{x}{y}}+z|'));
   await trial('auto-undo',display('|'),[';','m',250,'cmd:z'],display(';m|'));
   await trial('closed-curve',display('|'),[...'oint','Tab','S','Tab',...'vv','Tab','B','Tab','*','*',200,...'dvec','Tab','S','Tab'],display('\\oint_{S} \\boldsymbol{B}\\cdot \\mathrm{d}\\boldsymbol{S}|'));
   await trial('quick-differential',display('\\oint_{C} F|'),[...'**dvec','Tab','S','Tab'],display('\\oint_{C} F\\cdot \\mathrm{d}\\boldsymbol{S}|'),20);
   await trial('pause-in-fraction',display('|'),[...'fr ;m',230,' ','x','Tab'],display('\\frac{\\mu}{x}|'));
   const lhs='\\iint_{S} (\\nabla \\times \\boldsymbol{B}) \\cdot \\mathrm{d}\\boldsymbol{S}';
   const rhs='\\mu_{0} \\iint_{S} \\boldsymbol{J} \\cdot \\mathrm{d}\\boldsymbol{S}';
   const lines=(a,b)=>'$$\n\\begin{aligned}\n'+lhs+' &= '+a+' \\\\\n'+b+' &= '+rhs+'\n\\end{aligned}\n$$';
   await trial('ampere',lines(rhs.replace('\\mu_{0}','|'),''),
    [...';m',230,...'_{0','ArrowRight','ctrl:l','ctrl:l',...'oint','Tab','S','Tab',...'vv','Tab','B','Tab',' ',...'**dvec','Tab','S','Tab'],
    lines(rhs,'\\oint_{S} \\boldsymbol{B} \\cdot \\mathrm{d}\\boldsymbol{S}|'));
   await trial('vector-flow',display('|'),[...'Bvv**Svv'],display('\\boldsymbol{B}\\cdot \\boldsymbol{S}|'),15);
   await trial('nested-circulation',display('|'),[...'oint','Tab','S','Tab',...'Bvv**dvec','Tab','S','Tab'],display('\\oint_{S} \\boldsymbol{B}\\cdot \\mathrm{d}\\boldsymbol{S}|'),35);
   await trial('braces',display('|'),[...';m_{0}**Bvv'],display('\\mu_{0}\\cdot \\boldsymbol{B}|'),25);
   await trial('word',display('|'),[...'abvv+\\Bvv+vv'],display('abvv+\\Bvv+vv|'));
   await trial('write-through',display('|'),[...';m_0**B'],display('\\mu_0\\cdot B|'),10);
   await trial('next-field','$$\n|\n$$',[...'align2','Tab','x','Tab',';','m',220,'Tab','y','Tab','*','*',220,'Tab'],'$$\n\\begin{aligned}\nx &= \\mu \\\\\ny &= \\cdot \n\\end{aligned}|\n$$');
   await trial('tex','\\begin{align}\nx &= |\n\\end{align}',[...';m'],'\\begin{align}\nx &= \\mu|\n\\end{align}',55,'tex');
   await trial('plain','|',[...'**;m'],'**;m|');
   await trial('escape',display('|'),[...'\\;m'],display('\\;m|'));
   await trial('text',display('\\text{|}'),[...'**;m'],display('\\text{**;m|}'));
   await trial('variant','$|$',[...';;f'],'$\\varphi |$');
   await trial('old-code','Hello |',[...'im','ctrl:;'],'Hello im|');
   await v.workspace.getConfiguration('ultraSnips').update('autoSymbols',false,v.ConfigurationTarget.Global);
   await trial('manual',display('|'),[...'**;m'],display('**;m|'));
   await trial('manual-tab',display('|'),[...'**','Tab'],display('\\cdot|'));
   fs.writeFileSync(path.join(tmp,'result.json'),JSON.stringify({mode,version:v.version,extensions,rows}));
   return;
  }
  if(mode==='catalog'){
   await require('./catalog.cjs')(v,rows);
   fs.writeFileSync(path.join(tmp,'result.json'),JSON.stringify({mode,version:v.version,extensions,rows}));
   return;
  }
  if(mode==='layouts'||mode==='layouts-vim'){
   const display=s=>'$$\n'+s+'\n$$';
   const grid=(body,env='bmatrix')=>'\\begin{'+env+'}\n'+body+'\n\\end{'+env+'}';
   const matrix=s=>display(grid(s)),cases=s=>display(grid(s,'cases')),align=s=>display(grid(s,'aligned'));
   const br=' \\\\\n';
   await trial('matrix',display('|'),[...'mat2',{hint:'2 × 2'},'Tab','a','Tab','b','Tab','c','Tab','d','Tab'],display(grid('a & b'+br+'c & d')+'|'));
   await trial('nested-grid',display('|'),[...'align2','Tab','A','Tab',...'mat2','Tab','a','Tab','b','Tab','c','Tab','d','Tab','B','Tab',';','m','Tab'],
    display(grid('A &= '+grid('a & b'+br+'c & d')+br+'B &= \\mu','aligned')+'|'));
   await trial('nested-cases',display('|'),[...'align1','Tab','f','Tab',...'cases2','Tab',...'fr','Tab','a','Tab','b','Tab','x','Tab','y','Tab','z','Tab'],
    display(grid('f &= '+grid('\\frac{a}{b} & x'+br+'y & z','cases'),'aligned')+'|'));
   await trial('reopen',display(grid('a & b'+br+'c & d')+'|'),['ctrl:shift:l',{hint:'第 2 行 第 2 列'},'+','x','ctrl:shift:l','+','y','ctrl:l','ctrl:l'],
    display(grid('a & b'+br+'c+y & d+x')+'|'));
   await trial('enter',display('|'+grid('a & b'+br+'c & d')),['ctrl:l','+','t','ctrl:l','+','u','ctrl:l'],matrix('a+t & b+u'+br+'c| & d'));
   await trial('reopen-cases',cases('a| & x>0'+br+' & \\text{otherwise}'),['ctrl:o',{hint:'第 2 行 表达式'},...'rt x','Tab','ctrl:l'],cases('a & x>0'+br+'\\sqrt{x} & \\text{otherwise}|'));
   await trial('align-holes',align('A| &= '+br+'&= '),['ctrl:o',';','m','Tab','ctrl:o',';','a','Tab'],align('A &= \\mu'+br+'&= \\alpha|'));
   await trial('reopen-nested',align('A| &= '+grid(' & b'+br+'c & ')+br+'&= '),['ctrl:o','x','ctrl:o','y','ctrl:o','z'],align('A &= '+grid('x & b'+br+'c & y')+br+'&= z|'));
   await trial('after-display',matrix('x & y'+br+'z & w')+'|',['ctrl:shift:l','+','t','shift:Tab','+','u'],matrix('x & y'+br+'z+u| & w+t'));
   await trial('exit-fill',matrix('x & '+br+'z & \\frac{a}{}')+'|',['ctrl:shift:o','b','ctrl:o','y'],matrix('x & y|'+br+'z & \\frac{a}{b}'));
   await trial('escape-and-continue',display('|'),[...'cases2','Tab','x','Tab','a','Tab',mode==='layouts-vim'?{leave:true}:'Escape','y','Tab','b','Tab'],display(grid('x & a'+br+'y & b','cases')+'|'));
   await trial('resume-tab',matrix('a| & b'+br+'c & d'),['Tab','+','x','Tab','+','y','shift:Tab','+','z'],matrix('a & b+x+z|'+br+'c+y & d'));
   await trial('resume-empty',cases('a| & x'+br+' & '),['Tab','Tab','y','Tab','z','Tab'],display(grid('a & x'+br+'y & z','cases')+'|'));
   await trial('fraction-in-grid',display('|'),[...'mat2','Tab','a','ctrl:/','b','Tab','c','Tab','d','Tab','e','Tab'],display(grid('\\frac{a}{b} & c'+br+'d & e')+'|'));
   await trial('hint-frac',matrix('a & \\frac{b}{|}'+br+'c & d'),[{hint:'【分母】'},'x','ctrl:l','ctrl:l'],matrix('a & \\frac{b}{x}'+br+'c| & d'));
   await trial('sum-example',align('A &= |'),[...'sum k0 oo ajk','Tab'],align('A &= \\sum_{k=0}^{\\infty} a_{k}|'));
   await trial('local-fraction',matrix('a & x|'+br+'\\dots & d'),['ctrl:/','y','Tab','ctrl:l'],matrix('a & \\frac{x}{y}'+br+'\\dots| & d'));
   await trial('local-script',cases('x| & x>0'+br+'y & z'),[...'jik2','Tab','ctrl:l'],cases('x_{i}^{2} & x>0|'+br+'y & z'));
   await trial('unfinished-row',align('\\iint_{S} (\\nabla \\times F| &= '+br+'&= z'),['ctrl:l',...'flux',{hint:'【区域】'},'Tab',{hint:'【区域】'},'S','Tab',{hint:'【向量场】'},'F','Tab',{hint:'【微分量】'},'A','Tab','ctrl:l'],
    align('\\iint_{S} (\\nabla \\times F &= \\iint_{S} F \\cdot \\mathrm{d}\\boldsymbol{A}'+br+'&= z|'));
   for(const name of ['iint','iiint','oint','oiint','oiiint','flux','cflux','lint','vlint','cint']){
    await trial('guide-'+name,align('A &= |'),[...name,{hint:name+'  【区域】'}],align('A &= '+name+'|'));
   }
   await trial('tex-align','\\begin{align*}\na| &= '+br+'&= b\n\\end{align*}',['ctrl:l','x','ctrl:l','+','y','ctrl:l'],'\\begin{align*}\na &= x'+br+'&= b+y\n\\end{align*}|',55,'tex');
   fs.writeFileSync(path.join(tmp,'result.json'),JSON.stringify({mode,version:v.version,extensions,rows}));
   return;
  }
  if(mode==='aligned'||mode==='aligned-vim'){
   const block=body=>'$$\n\\begin{aligned}\n'+body+' &=  \\\\\n &= \n\\end{aligned}\n$$';
   const start='\\iint_{S} (',end='\\mathrm{d}A';
   const chain=[...'chain2','Tab',...'iint','Tab','S','Tab','(',...'nablaxxF',')','Tab','A','Tab',';','m','Tab'];
   const derived=block(start+'\\nabla \\times F)'+end).replace('&=  ','&= \\mu ').replace('\n &=','\n&=');
   await trial('from-blank','|',[...chain,'y','Tab'],derived.replace('&= \n','&= y\n')+'|');
   await trial('grad-return',block('|'),[...'iint','Tab','S','Tab',...'grad','ctrl:;','g','Tab','B','Tab'],block('\\iint_{S} \\nabla g\\mathrm{d}B|'));
   await trial('from-display','$$\n|\n$$',chain,derived.replace('&= \n','&= |\n'));
   await trial('aligned-greek','$$\n|\n$$',[...'align2','Tab','x','Tab',';','m','Tab','y','Tab',';','a','Tab'],'$$\n\\begin{aligned}\nx &= \\mu \\\\\ny &= \\alpha\n\\end{aligned}|\n$$');
   await trial('fast-symbols',block('|'),[...'iint','Tab','S','Tab',...'nabla**F','Tab','A','Tab'],block('\\iint_{S} \\nabla \\cdot F'+end+'|'),20);
   await trial('triple',block('|'),[...'iiint',{hint:'iiint  【区域】'},'Tab'],block('\\iiint_{«V»} \\mathrm{d}V'));
   await trial('escaped',block('|'),[...'\\;m','ctrl:;'],block('\\;m|'));
   await trial('postfix',block('|'),[...'x12','Tab'],block('x_{12}|'));
   await trial('nested-undo',block(start+'|'+end),['*','*','Tab',140,'cmd:z'],block(start+'**|'+end));
   await trial('raw-macro',block('|'),[...'\\nabla','ctrl:;'],block('\\nabla|'));
   await trial('protected',block('\\text{|}'),[...';m','ctrl:;'],block('\\text{;m|}'));
   await trial('automatic',block('|'),[...'**;m'],block('\\cdot \\mu|'));
   await trial('literal',block('|'),[{text:'**;m'}],block('**;m|'));
   await trial('nested-tab',block('|'),[...'iint',{hint:'iint  【区域】'},'Tab','S','Tab','(',...'nablaxxF',')','Tab','A','Tab'],block(start+'\\nabla \\times F)'+end+'|'));
   await trial('nested-grad',block('|'),[...'iint','Tab','S','Tab','(',...'grad','Tab'],block(start+'\\nabla «f»'+end));
   await trial('filled',block('|'),[...'iint S ',{hint:'【被积函数】'},...'f ',{hint:'【微分量】'},'A','Tab'],block('\\iint_{S} f\\mathrm{d}A|'));
   await trial('double-integral',block('|'),[...'iint','Tab'],block('\\iint_{«D»} '+end));
   for(const [code,out] of [['grad','\\nabla «f»'],['nabla','\\nabla |'],['curl','\\nabla\\times «\\mathbf{F}»']]){
    await trial(code,block(start+'|'+end),[...code,'ctrl:;'],block(start+out+end));
   }
   for(const [code,out] of [['**','\\cdot '],['xx','\\times ']]){
    await trial(code,block(start+'\\nabla |'+end),[...code,'Tab'],block(start+'\\nabla '+out+'|'+end));
   }
   const row=key=>block(start+'\\nabla ** '+end).replace('&=  ','&= '+key+' ');
   for(const key of ['Tab','ctrl:;'])await trial('mu-'+key,row('|'),[';','m',key],row('\\mu|'));
   await trial('nested',block('|'),[...'iint','Tab','S','Tab','(',...'nabla','ctrl:;','*','*','ctrl:;','F',')','Tab','A','Tab'],block(start+'\\nabla \\cdot F)'+end+'|'));
   await trial('tex-align','\\begin{align}\nx &= |\n\\end{align}',[...';m','Tab'],'\\begin{align}\nx &= \\mu|\n\\end{align}',55,'tex');
   await trial('compact',block(start+'|'+end),[...'fr a b','Tab'],block(start+'\\frac{a}{b}|'+end));
   fs.writeFileSync(path.join(tmp,'result.json'),JSON.stringify({mode,version:v.version,extensions,rows}));
   return;
  }
  if(mode==='spacing'){
   const han={text:'成立'},ime=[{preedit:'ch'},{preedit:'chengli'},han];
   await trial('both-ime','中文|',['ctrl:m','x','ArrowRight',...ime],'中文 $x$ 成立|',10);
   await trial('mixed-next','故|',['ctrl:m','x','ArrowRight',han,{text:'，又'},'ctrl:m','y','ArrowRight',han],'故 $x$ 成立，又 $y$ 成立|');
   await trial('manual-close','中文|',[...'$x$',180,han],'中文 $x$ 成立|');
   await trial('shortcut','中文|',['ctrl:m','x','ArrowRight'],'中文 $x$|');
   await trial('delayed-both','中文|',['ctrl:m','x','ArrowRight',250,...ime],'中文 $x$ 成立|');
   await trial('shorthand-both','中文|',[...'mk','Tab',...'fr x y','Tab','ctrl:l',han],'中文 $\\frac{x}{y}$ 成立|');
   for(const pace of [5,10,15,20])await trial('fast-both-'+pace,'中文|',['ctrl:m',...'fr x y','Tab','ArrowRight',han],'中文 $\\frac{x}{y}$ 成立|',pace);
   await trial('delayed-call','中文|',['ctrl:m',...'rt(x)','ArrowRight',300,han],'中文 $\\sqrt{x}$ 成立|',30);
   await trial('undo-call','中文|',['ctrl:m',...'rt(x)','ArrowRight',han,250,'cmd:z'],'中文$rt(x)$成立|',25);
   await trial('manual-punct','中文|',[...'$x$',{text:'。'}],'中文 $x$。|');
   await trial('leading-undo','中文$x|',['$',180,'cmd:z'],'中文$x|');
   await trial('no-reformat','中文$x|$',['ArrowRight'],'中文$x$|');
   await trial('not-closed','中文|',[...'$x'],'中文$x|');
   await trial('no-double','中文 |',['ctrl:m','x','ArrowRight',han],'中文 $x$ 成立|');
   await trial('no-display','中文|',[...'$$x$$'],'中文$$x$$|');
   await trial('no-code','`中文|`',[...'$x$'],'`中文$x$|`');
   await trial('direct','$x|$',['ArrowRight',han],'$x$ 成立|');
   await trial('delayed','若 $x|$',['ArrowRight',350,...ime],'若 $x$ 成立|');
   await trial('continue','设 |',['ctrl:m',...'fr x y','Tab','ArrowRight',...ime,{text:'，则'},'ctrl:m','z','ArrowRight',{text:'。'}],'设 $\\frac{x}{y}$ 成立，则 $z$。|');
   await trial('advance','$x|$',['ctrl:l',han],'$x$ 成立|');
   await trial('return-inline','$x|$',['ctrl:l','ctrl:shift:l','+','y','ctrl:l',han],'$x+y$ 成立|');
   await trial('paren','\\(x|\\)',['ctrl:l',han],'\\(x\\) 成立|');
   await trial('quarto','$x|$',['ArrowRight',han],'$x$ 成立|',40,'qmd');
   await trial('latex','$x|$',['ArrowRight',han],'$x$成立|',40,'tex');
   await trial('display','$$x|$$',['ArrowRight','ArrowRight',han],'$$x$$成立|');
   await trial('code','`$x|$`',['ArrowRight',han],'`$x$成立|`');
   await trial('punctuation','$x|$',['ArrowRight',{text:'，'},han],'$x$，成立|');
   await trial('manual','$x|$',['ArrowRight',' ',han],'$x$ 成立|');
   await trial('undo','$x|$',['ArrowRight',han,150,'cmd:z'],'$x$|');
   await trial('no-exit','$x$|',[han],'$x$ 成立|');
   await trial('just-exit','$x|$',['ArrowRight'],'$x$|');
   for(const pace of [10,5])await trial('rapid-'+pace,'故 $q+x_i|$',['ctrl:/',...'y+1','Tab','+','z','ArrowRight',han],'故 $q+\\frac{x_i}{y+1}+z$ 成立|',pace);
   await v.workspace.getConfiguration('ultraSnips').update('spaceAfterInlineMath',false,v.ConfigurationTarget.Global);
   await trial('call-disabled','中文|',['ctrl:m',...'rt(x)','ArrowRight',han],'中文$\\sqrt{x}$成立|',30);
   await trial('both-disabled','中文|',['ctrl:m','x','ArrowRight',han],'中文$x$成立|');
   await trial('disabled','$x|$',['ArrowRight',han],'$x$成立|');
   fs.writeFileSync(path.join(tmp,'result.json'),JSON.stringify({mode,version:v.version,extensions,rows}));
   return;
  }
  if(mode==='library'){
   const suggestions=v.languages.registerCompletionItemProvider('markdown',{
    provideCompletionItems:()=>[new v.CompletionItem('gradientSuggestion')]
   });
   try{
    await trial('explicit-with-suggestions','$$\n\\begin{aligned}\n(grad| &= x\n\\end{aligned}\n$$',
     [{suggest:true},'ctrl:;'],'$$\n\\begin{aligned}\n(\\nabla «f» &= x\n\\end{aligned}\n$$');
   }finally{suggestions.dispose();}
   await trial('reenter-row','$$\n\\begin{aligned}\n| &= z\n\\end{aligned}\n$$',
    [...'iint','Tab','S','Tab','Escape','ArrowRight','ArrowLeft','(',...'nabla','Tab','*','*','Tab'],
    '$$\n\\begin{aligned}\n\\iint_{S} (\\nabla \\cdot |\\mathrm{d}A &= z\n\\end{aligned}\n$$');

   await trial('heading','|',['h','2','Tab',...'Title'],'## Title|');
   await trial('line-code','|',[...'code','Tab'],'\x60\x60\x60«python»\n\n\x60\x60\x60\n');
   await trial('no-line-expansion','continued code|',['ctrl:;'],'continued code|');
   await trial('no-prefix-clobber','h2|text',['ctrl:;'],'h2|text');
   await trial('inline-trigger','Given |',[...'mk','Tab',...'xjik2','Tab','ArrowRight','.'],'Given $x_{i}^{2}$.|');
   await trial('display-trigger','|',[...'dm','Tab',...'frac 1 n','Tab'],'$$\n\\frac{1}{n}|\n$$');
   await trial('legacy-probability','$|$',[...'prob A B','Tab','ArrowRight','.'],'$\\Pr\\left(A\\mid B\\right)$.|');
   await trial('legacy-scripts','$|$',[...'x jij k2','Tab','ArrowRight','.'],'$x_{ij}^{2}$.|');
   await trial('legacy-root','$|$',[...'sqrt 3 x','Tab','ArrowRight','.'],'$\\sqrt[3]{x}$.|');
   await trial('fraction-empty','$|$',['/','/','Tab','x','Tab','y','Tab','ArrowRight','.'],'$\\frac{x}{y}$.|');
   await trial('undo-expand','$fr a b|$',['Tab',120,'cmd:z'],'$fr a b|$');
   await trial('plain-im','tim|',['ArrowRight','.'],'tim.|');
   fs.writeFileSync(path.join(tmp,'result.json'),JSON.stringify({mode,version:v.version,extensions,rows}));
   return;
  }
  if(mode==='continuation'){
   const goal='$q+\\frac{x_i}{y+1}+z$.|';
   for(const pace of [20,10,5]){
    for(let i=0;i<3;i++){
     const routes=[
      ['step','$q+x_i|$',['ctrl:/',...'y+1']],
      ['whole','$q+|$',[...'fr x_i y+1']]
     ];
     if(i%2)routes.reverse();
     for(const [name,start,keys] of routes)
      await trial(name+'-'+pace+'-'+i,start,[...keys,'Tab','+','z','ArrowRight','.'],goal,pace);
    }
   }
   fs.writeFileSync(path.join(tmp,'result.json'),JSON.stringify({mode,version:v.version,extensions,rows}));
   return;
  }
  if(mode==='stress'){
   const lead='正文中有 $x_{i}+y$ 和 $\\frac{a}{b}$，下一行继续推导。\n'.repeat(4800);
   for(const pace of [20,10,5]){
    for(let j=0;j<3;j++){
     await trial('exit-'+pace+'-'+j,'$|$',[...'fr xjik2 rt yjj','Tab','ArrowRight','.'],'$\\frac{x_{i}^{2}}{\\sqrt{y_{j}}}$.|',pace);
     await trial('fraction-'+pace+'-'+j,'$x|$',['ctrl:/','y','Tab','ArrowRight','.'],'$\\frac{x}{y}$.|',pace);
    }
   }
   for(const pace of [10,5]){
    for(let j=0;j<3;j++){
     await trial('multi-'+pace+'-'+j,'$q+x_i|$',['ctrl:/',...'y+1','Tab','+','z','ArrowRight','.'],'$q+\\frac{x_i}{y+1}+z$.|',pace);
     await trial('slash-'+pace+'-'+j,'$x|$',['/','y','Tab','ArrowRight','.'],'$\\frac{x}{y}$.|',pace);
    }
   }
   for(const pace of [35,20]){
    const half=lead.slice(0,lead.length/2);
    const head='```js\nlet example = "$fr";\n```\n`$x$`\n'+half;
    await trial('middle-'+pace,head+'$|$\n'+half,[...'fr x y','Tab','ArrowRight','.'],head+'$\\frac{x}{y}$.|\n'+half,pace);
    await trial('long-'+pace,lead+'Given |',['ctrl:m',...'fr a b','Tab','ArrowRight','.'],lead+'Given $\\frac{a}{b}$.|',pace);
   }
   fs.writeFileSync(path.join(tmp,'result.json'),JSON.stringify({mode,version:v.version,extensions,rows}));
   return;
  }
  if(mode==='lint'){
   const file=path.join(tmp,'guide.md'),sample='#  Test $sum l h ...$';
   fs.writeFileSync(file,sample+'\n\n$\\frac{x}{y}$\n');
   const doc=await v.workspace.openTextDocument(file),ed=await v.window.showTextDocument(doc);
   await cmd('workbench.action.focusActiveEditorGroup');
   const issues=()=>v.languages.getDiagnostics(doc.uri).filter(d=>d.range.start.line===0&&d.source?.toLowerCase().includes('markdownlint'));
   for(let i=0;i<65&&!issues().length;i++)await wait(100);
   const codes=issues().map(d=>d.code?.value||d.code||d.message);
   rows.push({name:'same-line',actual:codes,ok:codes.includes('MD019')});
   const version=doc.version;
   async function bar(name,offset,expected){
    const p=doc.positionAt(offset);
    ed.selection=new v.Selection(p,p);
    await wait(230);
    const view=await send('Runtime.evaluate',{expression:`Array.from(document.querySelectorAll('.part.statusbar .statusbar-item')).filter(x=>x.offsetWidth&&x.textContent.includes('MathGlide')).map(x=>x.textContent.trim())`,returnByValue:true});
    const actual=view.result.value;
    rows.push({name,expected,actual,ok:doc.version===version&&issues().length>0&&
     (expected?actual.length===1&&actual[0].includes(expected):!actual.length)});
   }
   await bar('sum-lower',sample.indexOf('sum')+3,'【下限】');
   await bar('sum-upper',sample.indexOf(' h')+1,'【上限】');
   await bar('sum-body',sample.length-1,'【求和项】');
   await bar('outside',sample.length,'');
   await bar('denominator',doc.getText().lastIndexOf('y}')+1,'【分母】');
   await bar('back-to-body',sample.length-1,'【求和项】');
   await key(send,'ArrowRight');await wait(160);await key(send,'.');await wait(350);
   rows.push({name:'continue',actual:doc.lineAt(0).text,ok:doc.lineAt(0).text===sample+'.'});
   fs.writeFileSync(path.join(tmp,'result.json'),JSON.stringify({mode,version:v.version,extensions,rows}));
   return;
  }
  if(['control','compare'].includes(mode)){
   if(mode==='control')assert(!v.extensions.getExtension('zhengze.mathglide'));
   await trial('braces','$x|$',['_','{','i','ArrowRight','+','y'],'$x_{i}+y|$');
   await trial('manual','$x|$',['_','{','i','}','+','y'],'$x_{i}+y|$');
   await trial('change-list','- first\n- two|',['Tab','shift:Tab'],'- first\n- two|');
   await trial('list-no-suggest','- first\n- two|',['Escape',250,'Tab',260,'shift:Tab'],'- first\n- two|');
   await trial('list-enter','- first\n- two|',['Enter','a'],'- first\n- two\n- a|');
   await trial('code','`$a|$`',['/','b'],'`$a/b|$`');
   fs.writeFileSync(path.join(tmp,'result.json'),JSON.stringify({mode,version:v.version,extensions,rows}));
   return;
  }
  if(vim)await trial('normal','|abc',['l'],'a|bc');
  await trial('text','Hi |',[...'abc.'],'Hi abc.|');
  const inline=['ctrl:m',...'xjik2','Tab','ArrowRight','.'];
  const frac=['ctrl:/','y','Tab','ArrowRight','.'];
  await trial('inline','Hi |',inline,'Hi $x_{i}^{2}$.|');
  await trial('existing','$x|$',frac,'$\\frac{x}{y}$.|');
  await trial('root','$a+b|$',['ctrl:r','ArrowRight','.'],'$\\sqrt{a+b}$.|');
  await trial('convert','$\\frac{a}{b}|$',['ctrl:.','ArrowRight','.'],'$\\binom{a}{b}$.|');
  await trial('nested','Hi |',['ctrl:m','ctrl:/','a','Tab','ctrl:r','b','ctrl:l','ArrowRight','.'],'Hi $\\frac{a}{\\sqrt{b}}$.|');
  await trial('menu','$a+b|$',['ctrl:alt:j',300,'Escape'],'$a+b|$');
  await trial('plain slash','x|',['/','b'],'x/b|');
  await trial('literal','`$a|$`',['/','b'],'`$a/b|$`');
  await trial('latex','$|$',[...'fr a b','Tab','ArrowRight','.'],'$\\frac{a}{b}$.|',45,'tex');
  await trial('quarto','Hi |',inline,'Hi $x_{i}^{2}$.|',55,'qmd');
  await trial('list','- one\n- two|',['Enter','a'],['md','combined','daily'].includes(mode)?'- one\n- two\n- a|':'- one\n- two\na|');
  await trial('toggle','$a|$',['/','b','Tab','ArrowRight','.'],'$\\frac{a}{b}$.|');
  await trial('text fast','x|',['/','b'],'x/b|');
  await trial('exit fast','$a|$',['ctrl:shift:/',150,'/','b'],'$a/b|$');
  await trial('ime','题|',['ctrl:m','x','ArrowRight','.'],'题数 $x$.|');
  await trial('cancelled','$\\sqrt{a+b}|$',['ctrl:alt:j',260,'ArrowDown',100,'Escape'],'$\\sqrt{a+b}|$');
  await trial('menu-change','$\\sqrt{a+b}|$',['ctrl:alt:j',270,'ArrowDown','ArrowDown',120,'Enter'],'$a+b|$');
  await trial('undo','$\\sqrt{a+b}|$',['ctrl:.',160,'cmd:z'],'$\\sqrt{a+b}|$');
  await trial('brackets','$\\left(x+y\\right)|$',['Backspace',']'],'$\\left(x+y\\right]|$');
  if(mode==='daily'||mode==='combined'){
   await trial('return','$|$',[...'fr','Tab','x','Tab','y','shift:Tab','ArrowRight','+','1','Tab','Tab','ArrowRight','.'],'$\\frac{x+1}{y}$.|');
   await trial('braces','$x|$',['_','{','i','ArrowRight','+','y'],'$x_{i}+y|$');
   await trial('dollar','$a|$',['alt:/','b'],'$a/b|$');
   await trial('change-list','- first\n- two|',['Tab','shift:Tab'],'- first\n- two|');
   await trial('markdown-math','- first\n- $x|$',[...'jik2','Tab','ArrowRight','.'],'- first\n- $x_{i}^{2}$.|');
   for(let i=1;i<=4;i++){
    const pace=i<3?35:20;
    await trial('paragraph-'+i,'Given |',['ctrl:m',...';;a+b=g','Tab','ArrowRight',...', put ','ctrl:m',...'fr xjik2 rt yjj','Tab','ArrowLeft','ArrowLeft','+','1','ctrl:l','=','u','ArrowRight','.'],'Given $\\alpha+\\beta=\\gamma$, put $\\frac{x_{i}^{2}}{\\sqrt{y_{j}+1}}=u$.|',pace);
   }
  }
  for(const speed of (['combined','daily'].includes(mode)?[20]:[20,5,0])){
   await trial('inline-'+speed,'Hi |',inline,'Hi $x_{i}^{2}$.|',speed);
   await trial('existing-'+speed,'$x|$',frac,'$\\frac{x}{y}$.|',speed);
   await trial('repeat-'+speed,'$|$',[...'xj1/yj1+@2','Tab','ArrowRight','.'],'$\\frac{x_{1}}{y_{1}}+\\frac{x_{2}}{y_{2}}$.|',speed);
  }
  fs.writeFileSync(path.join(tmp,'result.json'),JSON.stringify({mode,version:v.version,extensions,rows}));
 }catch(error){fs.writeFileSync(path.join(tmp,'failure.txt'),String(error.stack||error));throw error;}
 finally{wire.close();}
};
