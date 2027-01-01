// R01–07, R11–12, R18. Ranges and transaction safety, separate from costs.
const test=require('node:test'),assert=require('node:assert/strict');
const {prepare}=require('../../src/reforge/core.cjs'),{stage}=require('../../src/reforge/transaction.cjs');
function apply(marked,op,lang='markdown',fresh=false,reverse=false){
 const a=marked.includes('▏')?marked.indexOf('▏'):marked.search(/[|«]/),b=marked.includes('»')?marked.indexOf('»')-1:a;
 const text=marked.replace(marked.includes('▏')?'▏':/[|«»]/g,'');
 const p=prepare(text,reverse?b:a,reverse?a:b,lang,op,fresh);
 return p&&text.slice(0,p.from)+p.parts.map(s=>s??'□').join('')+text.slice(p.to);
}
for(const [op,input,out] of [
 ['fr','p+x_i^2|','p+\\frac{x_i^2}{□}'],
 ['fr','a-bc|','a-\\frac{bc}{□}'],
 ['fr','«a+b»','\\frac{a+b}{□}'],
 ['fr','a_{i+1}|','\\frac{a_{i+1}}{□}'],
 ['rt','p=a+b|','p=\\sqrt{a+b}'],
 ['rt','a+«b»','a+\\sqrt{b}'],
 ['rt','\\frac{a}{b+c|}','\\frac{a}{\\sqrt{b+c}}'],
 ['rt','\\frac{a}{|}','\\frac{a}{\\sqrt{□}}'],
 ['fr','\\sqrt{|}','\\sqrt{\\frac{□}{□}}'],
 ['rt','xjk2|','\\sqrt{xjk2}'],
 ['rt','\\frac{a}{b}|','\\sqrt{\\frac{a}{b}}'],
 ['rt','a_{i}+\\alpha|','\\sqrt{a_{i}+\\alpha}']
])test(op+' '+input,()=>{
 for(const lang of ['markdown','quarto','latex']){
  const line=s=>'例 😀 $x$ 与 $'+s+'$。';
  assert.equal(apply(line(input),op,lang),line(out));
  if(input.includes('«'))assert.equal(apply(line(input),op,lang,false,true),line(out));
 }
});
for(const input of ['a+b|','$$|x$$','`$x|$`','$x|+y$','$x_i_j|$','$x_{i|}$',
 '$\\sum_{i=1}^{n}x_i|$','$\\int x|$','$\\frac{}{x}|$','$\\custom{a|}$',
 '$\\mathrm{a|}$','$\\text{a|}$','$a/|$','$a/b|$','$x|','\\def\\x{a} $x|$',
 '$\\al«pha»$','$«x»_i$','$x+«a$ 及 $b»$','$\\sqrt[3{a}|$',
 '$a=|$','$|$','$x=\\frac{a}{b|$','$x+\\begin{matrix}a&b\\end{matrix}|$'])
 test('reject '+input,()=>{for(const op of ['rt','fr'])assert.equal(apply(input,op),undefined);});
test('native and command constructions share literal forms',()=>{
 for(const op of ['rt','fr']){
  assert.equal(apply('Given $|$',op,'markdown',true),apply('Given $'+op+'|$','write'));
  assert.equal(apply('Given $|$',op),undefined);
 }
});
test('round 8 scripts and round 9 shorthand survive',()=>{
 assert.equal(apply('$xj1/yj1+@2|$','write'),'$\\frac{x_{1}}{y_{1}}+\\frac{x_{2}}{y_{2}}$');
});
function setup(){
 const doc={version:7,text:'$a+b$',languageId:'markdown',getText(){return this.text;},positionAt:n=>n,offsetAt:n=>n};
 const editor={document:doc,selection:{anchor:4,active:4},selections:[{}],count:0,
  async edit(fn){this.count++;fn({replace:(_,s)=>{doc.text='$'+s+'$';doc.version++;}});return true;}};
 const v={window:{activeTextEditor:editor},Range:class{}};
 return {v,editor,doc,commit:stage(v,'rt')};
}
for(const key of ['version','content','editor','document','language','selection','multiple','closed']){
 test('stale '+key,async()=>{
  const {v,editor,doc,commit}=setup();
  switch(key){
   case 'version': doc.version++;break;
   case 'content': doc.text='$a-b$';break;
   case 'editor':v.window.activeTextEditor={...editor};break;
   case 'document':editor.document={...doc};break;
   case 'language':doc.languageId='plaintext';break;
   case 'selection':editor.selection.anchor=1;break;
   case 'multiple':editor.selections.push({});break;
   case 'closed':doc.isClosed=true;
  }
  assert.equal(await commit(),'stale');assert.equal(editor.count,0);
  assert.equal(await commit(),'consumed');
 });
}
for(const status of ['applied','unknown','unchanged'])test(status+' no replay',async()=>{
 const {commit,editor,doc}=setup();
 if(status!=='applied')editor.edit=async()=>{editor.count++;if(status==='unknown'){doc.text='$later$';doc.version++;}throw Error('host');};
 assert.equal(await commit(),status);assert.equal(await commit(),'consumed');assert.equal(editor.count,1);
});
// R04/05/12: menu and accelerator must agree on bytes and destination.
const {plan}=require('../../src/reforge/plan.cjs'),{choices}=require('../../src/reforge/actions.cjs');
for(const [input,op,out] of [
 ['\\sqrt{a+b}','u','a+b'],['\\frac{x}{y}','b','\\binom{x}{y}'],
 ['\\frac{a_i}{\\sqrt{b}}','b','\\binom{a_i}{\\sqrt{b}}'],
 ['\\binom{a}{b}','b','\\frac{a}{b}'],['\\sqrt{\\alpha}','u','\\alpha']
])test('same operation '+input,()=>{
 const text='例 😀 $'+input+'$',p=text.length-1,lang='markdown';
 const items=choices(text,p,p,lang),via=plan({text,anchor:p,active:p,items,lang},op).action;
 const direct=prepare(text,p,p,lang,'alter');
 assert.deepEqual(direct.target,[via.a,via.b]);
 assert.deepEqual({from:direct.from,to:direct.to,insert:direct.parts.join('')},via.patch);
 assert.equal(apply(text.slice(0,-1)+'|$','alter'),'例 😀 $'+out+'$');
});
for(const [op,s] of [
 ['alter','$\\sqrt[3]{x}|$'],['alter','$x|$'],['alter','$\\custom{x}|$'],
 ['alter','$\\sqrt{x}^2|$'],['alter','$\\text{a}|$'],['alter','`$\\frac{x}{y}|$`'],
 ['tab','$;;a+b=Z|$'],['tab','$;;a+|$'],['tab','$a/b|$'],
 ['tab','$\\text{;;a+b|}$'],['tab','$xj1+;;a+b|$'],['tab','plain ;;a+b|'],
 ['slash','$«x»$'],['slash','$xj1|$'],['slash','$fr a|$'],
 ['slash','$x |$'],['slash','$\\sum_{i=1}^n a_i|$'],['slash','a|'],
 ['slash','$\\frac{a}{b|$'],['slash','$x|+y$'],['slash','$x/y|$']
])test('no interception '+op+' '+s,()=>assert.equal(apply(s,op),undefined));
for(const [s,out] of [
 [';;a+b=g','\\alpha+\\beta=\\gamma'],['x=;;a+b','x=\\alpha+\\beta'],['xjk1+;;a+b','xjk1+\\alpha+\\beta'],
 [';a+;b=;g','\\alpha+\\beta=\\gamma'],['xjijk2','x_{ij}^{2}'],
 ['fr ? rt','\\frac{□}{\\sqrt{□}}'],['xj1/yj1+@2','\\frac{x_{1}}{y_{1}}+\\frac{x_{2}}{y_{2}}']
])test('tab '+s,()=>{
 for(const lang of ['markdown','latex','quarto'])assert.equal(apply('$'+s+'|$','tab',lang),'$'+out+'$');
});
for(const s of ['x_i^2','p=a_{mn}','q+u_k','\\frac{a}{b}'])test('same fraction '+s,()=>{
 const text='$'+s+'|$';
 assert(apply(text,'slash'));
 assert.equal(apply(text,'slash'),apply(text,'fr'));
});
const status=require('../../src/reforge/status.cjs');
const {forms}=require('../../src/reforge/notation.cjs');
test('parameter labels match construction arity',()=>{
 for(const [name,parts] of forms)assert.equal(status.labels[name].length,parts.length-1);
});
for(const [s,role] of [['sum','下限'],['sum l ','上限'],['sum l h ...','求和项'],
 ['int 0 1 ','被积式'],['pm x y z ','第 4 格'],['fr rt a ','分母'],['sum i=1 n fr a ','分母'],['fr ? rt','根号内']])
 test('status '+s,()=>assert(status.shorthand(s).includes('【'+role+'】')));
test('one item restores latest role on preview close, clears on exit',()=>{
 const item={show(){this.visible=true;},hide(){this.visible=false;}};
 let created=0;
 const ctx={subscriptions:[]},api=status.create({StatusBarAlignment:{Left:1},window:{createStatusBarItem(){created++;return item;}}},ctx);
 api.guide('下限');api.preview('预览');api.guide('上限');
 assert.match(item.text,/预览/);api.preview('');assert.match(item.text,/上限/);
 api.message('已切换');assert.match(item.text,/已切换/);
 api.clear();assert(!item.visible);assert.equal(created,1);
});
test('preview never writes editor decorations or competing status messages',()=>{
 const fs=require('fs'),p=require('path'),dir=p.join(__dirname,'../../src/reforge');
 const code=fs.readdirSync(dir).map(f=>fs.readFileSync(p.join(dir,f),'utf8')).join('\n');
 assert.doesNotMatch(code,/createTextEditorDecorationType|setDecorations|setStatusBarMessage/);
 assert.equal(code.match(/createStatusBarItem/g).length,1);
});
const {createScanner}=require('../../src/reforge/context.cjs');
const {parseContext}=require('../../src/core/context.ts');
const long='前文 😀 $x_i$ 与 $\\frac{a}{b}$。\r\n'.repeat(180);
for(const language of ['markdown','latex'])test('context parity '+language,()=>{
 const scanner=createScanner();
 const tails=['$fr xjik2 rt yjj$','$\\frac{a}{\\text{x}}$','$x% y\n$','`$x$`',
  '~~~math\n$x$\n~~~','\\begin{align}a&=b\\end{align}', '\\[a+b\\]', '$$\\sqrt{a}$$','abc','$$'];
 const bridges=['','% $。\n','```js\n','~~~md\n','`abc。\n','\\text{。\n',
  '\\begin{equation}。\n','\\[。\n','$unclosed。\n','$$unfinished。\n','\\$x$。\n','\\text\n','[。\n'];
 for(const bridge of bridges)for(const tail of tails){
  const text=long+bridge+tail,options={language},ref=parseContext(text,options);
  for(const p of [text.length,text.length-1,text.length-Math.floor(tail.length/2),long.length+bridge.length])
   assert.deepEqual(scanner.scanContext(text,p,options),ref.at(p),bridge+tail);
 }
 scanner.clear();
});
test('prefix edits invalidate the cut even at identical length',()=>{
 const {scanContext}=createScanner();
 for(const prefix of [long,'```\n'+long.slice(4),long]){
  const text=prefix+'$fr a b$';
  for(const language of ['markdown','latex','markdown']){
   const p=text.length-1;
   assert.deepEqual(scanContext(text,p,{language}),parseContext(text,{language}).at(p));
  }
 }
});
test('long document keeps real source coordinates and global guards',()=>{
 assert.equal(apply(long+'$fr a b|$','tab'),long+'$\\frac{a}{b}$');
 assert.equal(apply('\\def\\x{a}。\n'+long+'$fr a b|$','tab'),undefined);
 assert.equal(apply('```md\n'+long+'$fr a b|$','tab'),undefined);
});
test('Neovim aliases match existing actions and never claim Normal or Visual',()=>{
 const bindings=require('../../package.json').contributes.keybindings;
 assert(!bindings.some(b=>b.key==='ctrl+j'));
 const menu=bindings.find(b=>b.key==='ctrl+alt+j');
 assert.equal(menu.command,'ultraSnips.reforge.choose');
 assert(menu.when.includes('(!neovim.init || neovim.mode == insert)'));
 for(const letter of 'mrol'){
  const shortcut=bindings.find(b=>b.key==='ctrl+alt+'+letter);
  const base=bindings.find(b=>b.key==='ctrl+'+letter);
  assert.equal(shortcut.command,base.command);
  assert.deepEqual(shortcut.args,base.args);
  assert(shortcut.when.endsWith('neovim.init && neovim.mode == insert'));
  assert(base.when.includes('!neovim.ctrlKeysInsert.'+letter));
 }
});
for(const type of ['prose','refused-twice','inside','throw','undo','switched','selection','two','delimiter','away','applied'])
 test('Tab after formula exit '+type,async()=>{
  const {doc,editor,v}=setup();
  doc.text='$xjik2$';editor.selection={active:6,anchor:6};
  let change,switchEditor,disposed=0;
  const sub={dispose(){disposed++;}};
  v.window.onDidChangeActiveTextEditor=fn=>{switchEditor=fn;return sub;};
  v.workspace={onDidChangeTextDocument:fn=>{change=fn;return sub;}};
  editor.edit=async fn=>{
   if(++editor.count===1){
    const tail=type==='delimiter'?'$':'。';
    doc.version++;doc.text=type==='inside'?'$xjik2。$':doc.text+tail;
    const delta={rangeOffset:type==='inside'?6:7,rangeLength:0,text:tail};
    change({document:doc,reason:type==='undo'?1:undefined,contentChanges:type==='two'?[delta,delta]:[delta]});
    editor.selection={active:8,anchor:type==='selection'?7:8};
    if(type==='away')editor.selection={active:5,anchor:5};
    if(type==='switched')switchEditor();
    if(type==='throw')throw Error('lost reply');
    return type==='applied';
   }
   if(type==='refused-twice')return false;
   fn({replace:(_,s)=>{doc.text='$'+s+'$。';doc.version++;}});
   return true;
  };
  const commit=stage(v,'tab');
  assert.equal(await commit(),type==='prose'?'applied':'unknown');
  assert.equal(editor.count,['prose','refused-twice'].includes(type)?2:1);
  assert.equal(disposed,2);
  if(type==='prose')assert.equal(doc.text,'$x_{i}^{2}$。');
  assert.equal(await commit(),'consumed');
 });
test('mixed long-document edits agree with the full scanner at arbitrary offsets',()=>{
 const scan=createScanner(),tokens=['$','$$','$$$','\\[','\\]','\\(','\\)','\\text','\\alpha','\\frac',
  '{','}','(',')','[',']','\\begin{align}','\\end{align}','~','`','%','。','😀','x','\n',' '];
 let seed=130013;
 const pick=n=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)%n;
 const mix=()=>Array.from({length:pick(10)},()=>tokens[pick(tokens.length)]).join('');
 for(let i=0;i<180;i++){
  const lead=long+(i%3?mix():'$\\frac{a}{b}$')+'。\n';
  const rest=mix()+'$x_i$'+mix();
  const s=lead+rest,options={language:i%2?'latex':'markdown'},ref=parseContext(s,options);
  for(const p of [lead.length-1,lead.length,lead.length+pick(rest.length),s.length])
   assert.deepEqual(scan.scanContext(s,p,options),ref.at(p),'case '+i+' offset '+p);
 }
});

// Exercise the failure path deterministically, including Tab arriving before
// VS Code replies. No production delay or alternate keyboard handler.
function interrupted(op='fr',source='$q+x_i$',split=source.length-1){
 const {v,doc,editor}=setup(),handlers={},messages=[];
 const listen=k=>fn=>{handlers[k]=fn;return {dispose(){}};};
 v.window.onDidChangeActiveTextEditor=listen('switch');
 v.window.onDidChangeTextEditorSelection=listen('select');
 v.workspace={onDidChangeTextDocument:listen('change')};
 v.SnippetString=class{appendText(){} appendTabstop(){}};
 v.Range=class{constructor(a,b){this.a=a;this.b=b;}};
 doc.text=source;
 const caret=at=>{
  editor.selection={anchor:at,active:at,isEmpty:true};editor.selections=[editor.selection];
  handlers.select?.({textEditor:editor,selections:editor.selections});
 };
 caret(split);
 const fraction=require('../../src/reforge/denominator.cjs').create(v,{subscriptions:[]},x=>messages.push(x));
 let answer;
 editor.insertSnippet=()=>new Promise((resolve,reject)=>{answer=x=>x==='throw'?reject(Error()):resolve(x);});
 editor.edit=async fn=>{
  editor.count++;
  fn({replace:(r,s)=>{doc.text=doc.text.slice(0,r.a)+s+doc.text.slice(r.b);doc.version++;}});
  return true;
 };
 const done=fraction.run(op,stage(v,op));
 function append(text,reason){
  const i=editor.selection.active;
  doc.text=doc.text.slice(0,i)+text+doc.text.slice(i);doc.version++;
  handlers.change({document:doc,reason,contentChanges:[{text,rangeLength:0,rangeOffset:i}]});
  caret(i+text.length);
 }
 return {v,editor,doc,handlers,messages,fraction,done,answer,caret,append};
}
for(const op of ['fr','slash'])for(const early of [true,false])test('bind denominator '+op+' early='+early,async()=>{
 const {v,editor,doc,messages,fraction,done,answer,append}=interrupted(op);
 append('y');append('+');append('1');
 const waiting=early?fraction.take():null;
 answer(false);assert.equal(await done,'refused');
 assert.equal(editor.count,0);
 const plan=await (waiting||fraction.take());
 assert(plan);assert(!fraction.take());
 assert.deepEqual(messages,early?[]:[true,false]);
 const apply=stage(v,'tab',undefined,plan);
 assert.equal(await apply(),'applied');
 assert.equal(doc.text,'$q+\\frac{x_i}{y+1}$');
 assert.equal(await apply(),'consumed');
});
for(const action of ['throw','success','switch','move','undo','paste','symbol','limit','cancel','late','mutation','language','closed','multi'])
 test('do not infer denominator after '+action,async()=>{
  const {editor,doc,handlers,fraction,done,answer,caret,append}=interrupted();
  if(action!=='late')append('y');
  answer(action==='success'?true:action==='throw'?'throw':false);
  await done;
  switch(action){
   case 'switch':handlers.switch();break;
   case 'move':caret(5);caret(7);break;
   case 'undo':append('z',1);break;
   case 'paste':append('ab');break;
   case 'symbol':append('$');break;
   case 'limit':for(let i=0;i<64;i++)append('a');break;
   case 'cancel':fraction.reset();break;
   case 'late':append('y');break;
   case 'mutation':doc.text='$q+x_jy$';break;
   case 'language':doc.languageId='latex';break;
   case 'closed':doc.isClosed=true;break;
   case 'multi':editor.selections.push(editor.selection);break;
  }
  assert.equal(await fraction.take(),undefined);assert.equal(editor.count,0);
 });
for(const action of ['plus','prose','letter','cancel','success','throw','undo','switch','move']){
 test('Tab before fraction response: '+action,async()=>{
  const {v,editor,doc,fraction,handlers,answer,caret,append}=interrupted();
  append('y');
  const plan=fraction.take();
  const pending=stage(v,'tab',undefined,plan,plan.valid)();
  if(action==='prose'){caret(8);append('。');}
  else if(action==='letter')append('z');
  else if(action==='move')caret(5);
  else {append('+',action==='undo'?1:undefined);append('z');}
  if(action==='cancel')fraction.reset();
  if(action==='switch')handlers.switch();
  const before=doc.text;
  assert.equal(editor.count,0);
  answer(action==='success'?true:action==='throw'?'throw':false);
  const ok=['plus','prose'].includes(action);
  assert.equal(await pending==='applied',ok);
  assert.equal(editor.count,Number(ok));
  assert.equal(doc.text,ok?'$q+\\frac{x_i}{y}'+(action==='plus'?'+z$':'$。'):before);
 });
}
test('cuts around Markdown code agree with full context, even after language changes',()=>{
 const scanner=createScanner(),markers=['`$unclosed`','`a` and `b`','``x``','\\`a`','`open',
  '```js\n$ { % \\begin{a}\n```','```math\n$x$\n```','```MATH\nx\n```',
  '```\n````\n','```md\n','~~~tex\n$\n~~~','`abc\n```tex\n`\n```'];
 for(const marker of markers){
  const head=marker+'\n'+long;
  for(const body of ['$fr x y$','`$z$` + $a$','\\text{$x$}.','```js\nx\n```','$$foo','`a.']){
   const s=head+body+'\n'+long+'$ `';
   for(const language of ['markdown','latex']){
    const options={language},ref=parseContext(s,options);
    for(const n of [0,Math.floor(body.length/2),body.length-1,body.length]){
     const p=head.length+n;
     assert.deepEqual(scanner.scanContext(s,p,options),ref.at(p),marker+' '+body+' '+n);
    }
   }
  }
 }
});
test('middle edit in code-heavy markdown changes only current expression',()=>{
 const head='```js\n$x $ {\n```\n`$foo`\n'+long;
 assert.equal(apply(head+'$fr x y|$\n'+long,'tab'),head+'$\\frac{x}{y}$\n'+long);
 assert.equal(apply(head+'```\n$fr x y|$\n```\n'+long,'tab'),undefined);
});
for(const [suffix,expected] of [['+z',true],['=u-1',true],['-t',true],['x',false],['+{',false],['+\\',false],['+z$z',false]]){
 test('Tab continuation '+suffix,async()=>{
  const {v,editor,doc}=setup();
  doc.text='$fr a b$';editor.selection={anchor:7,active:7};
  let change;
  const sub={dispose(){}};
  v.window.onDidChangeActiveTextEditor=()=>sub;
  v.workspace={onDidChangeTextDocument:fn=>{change=fn;return sub;}};
  editor.edit=async fn=>{
   if(editor.count++===0){
    for(const text of suffix){
     const at=doc.text.length-1;
     doc.text=doc.text.slice(0,at)+text+'$';doc.version++;
     change({document:doc,contentChanges:[{rangeOffset:at,rangeLength:0,text}]});
    }
    editor.selection={active:doc.text.length-1,anchor:doc.text.length-1};
    return false;
   }
   fn({replace:(_,s)=>{doc.text='$'+s+doc.text.slice(7);doc.version++;}});
   return true;
  };
  const run=stage(v,'tab');
  assert.equal(await run(),expected?'applied':'unknown');
  assert.equal(doc.text,(expected?'$\\frac{a}{b}':'$fr a b')+suffix+'$');
  assert.equal(editor.count,expected?2:1);
  assert.equal(await run(),'consumed');
 });
}
test('explicit empty fraction keeps ordinary slashes literal',()=>{
 assert.equal(apply('$//|$','tab'),'$\\frac{□}{□}$');
 for(const raw of ['a/b','x//','a///','1/2'])assert.equal(apply('$'+raw+'|$','tab'),undefined);
 assert.equal(apply('`$//|$`','tab'),undefined);
});
test('a single controller owns each keybinding',()=>{
 const {contributes}=require('../../package.json');
 assert(!('ultraSnips.engine' in contributes.configuration.properties));
 assert(!contributes.commands.some(c=>c.command==='ultraSnips.switchEngine'));
 for(const binding of contributes.keybindings){
  assert(binding.command.startsWith('ultraSnips.reforge.')||binding.command==='runCommands');
  assert(binding.when.includes('ultraSnips.reforge.ready')||binding.when.includes('inQuickOpen && ultraSnips.reforge.active'));
 }
});
for(const outcome of ['append','move-back','undo','switch','multi','replace']){
 test('only retry after a stable continuation: '+outcome,async()=>{
  const {v,editor,doc}=setup();
  doc.text='$fr a b$';
  const handlers={};
  const listen=name=>cb=>{
   handlers[name]=cb;
   return {dispose(){delete handlers[name];}};
  };
  v.window.onDidChangeActiveTextEditor=listen('switch');
  v.window.onDidChangeTextEditorSelection=listen('select');
  v.workspace={onDidChangeTextDocument:listen('change')};
  const caret=pos=>{
   editor.selection={active:pos,anchor:pos,isEmpty:true};
   editor.selections=[editor.selection];
   handlers.select?.({textEditor:editor,selections:editor.selections});
  };
  caret(7);
  const type=(text,reason,length=0)=>{
   const at=editor.selection.active-length;
   doc.text=doc.text.slice(0,at)+text+doc.text.slice(at+length);
   doc.version++;
   handlers.change?.({document:doc,reason,contentChanges:[{rangeOffset:at,rangeLength:length,text}]});
   caret(at+text.length);
  };
  editor.edit=async fn=>{
   if(editor.count++===0){type('+');return false;}
   fn({replace:(_,s)=>{doc.text='$'+s+doc.text.slice(7);doc.version++;}});
   return true;
  };
  const pending=stage(v,'tab')();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(editor.count,1);
  if(outcome==='switch')handlers.switch();
  if(outcome==='multi')handlers.select({textEditor:editor,selections:[editor.selection,editor.selection]});
  if(outcome==='move-back'){caret(1);caret(8);}
  type('z',outcome==='undo'?1:undefined,outcome==='replace'?1:0);
  caret(editor.selection.active+1);
  type('。');
  const before=doc.text;
  const ok=outcome==='append';
  assert.equal(await pending,ok?'applied':'unknown');
  assert.equal(doc.text,ok?'$\\frac{a}{b}+z$。':before);
  assert.equal(editor.count,ok?2:1);
  assert.deepEqual(handlers,{});
 });
}
test('delayed denominator caret updates must move forward and reach the exact end',async()=>{
 const {handlers,editor,doc,fraction,answer,done,caret}=interrupted();
 for(const text of 'y+1'){
  const at=doc.text.length-1;
  doc.text=doc.text.slice(0,at)+text+'$';doc.version++;
  handlers.change({document:doc,contentChanges:[{text,rangeLength:0,rangeOffset:at}]});
 }
 caret(7);caret(8);caret(9);
 answer(false);await done;
 assert(fraction.take());
 assert.equal(editor.count,0);
});
test('advance exits only confirmed inline math and preserves the return point',()=>{
 const {jump}=require('../../src/reforge/actions.cjs');
 for(const [raw,want] of [['$x|$',3],['\\(x|\\)',5],['$$x|$$',undefined],['`$x|$`',undefined],['$x|',undefined]]){
  const active=raw.indexOf('|'),text=raw.replace('|','');
  const s={text,active,anchor:active,lang:'markdown',items:[]};
  assert.equal(jump(s,'l')?.b,want);
  if(want)assert.equal(jump({...s,active:want,anchor:want,prev:{key:'l',anchor:active}},'backward').b,active);
 }
});
test('a refused Tab and Chinese on both sides share one retry',async()=>{
 const {v,editor,doc}=setup();
 const changes=new Set();
 const noop=()=>({dispose(){}});
 v.window.onDidChangeActiveTextEditor=noop;
 v.workspace={onDidChangeTextDocument:cb=>{changes.add(cb);return {dispose:()=>changes.delete(cb)};}};
 v.Range=class{constructor(a,b){this.a=a;this.b=b;}};
 const ctx={subscriptions:[]};
 const spacing=require('../../src/reforge/spacing.cjs').create(v,ctx);
 doc.text='故$fr a $';
 function caret(at){
  editor.selection={active:at,anchor:at,isEmpty:true};editor.selections=[editor.selection];
  const {mathBounds}=require('../../src/reforge/context.cjs').scanContext(doc.text,at,{language:'markdown'});
  spacing.track(editor,at,mathBounds,doc.text);
 }
 function type(at,text){
  doc.text=doc.text.slice(0,at)+text+doc.text.slice(at);doc.version++;
  for(const cb of changes)cb({document:doc,contentChanges:[{rangeOffset:at,rangeLength:0,text}]});
  caret(at+text.length);
 }
 type(7,'b');
 editor.edit=async fn=>{
  if(++editor.count===1){caret(9);type(9,'成立');return false;}
  const edits=[];
  fn({replace:(r,t)=>edits.push([r.a,r.b,t]),insert:(at,t)=>edits.push([at,at,t])});
  for(const [a,b,t] of edits.sort((x,y)=>y[0]-x[0]))doc.text=doc.text.slice(0,a)+t+doc.text.slice(b);
  doc.version++;
  return true;
 };
 const run=stage(v,'tab',undefined,undefined,undefined,undefined,spacing);
 assert.equal(await run(),'applied');
 assert.equal(doc.text,'故 $\\frac{a}{b}$ 成立');
 assert.equal(editor.count,2);
 for(const sub of ctx.subscriptions)sub.dispose();
});
for(const op of ['fr','slash'])test('refusal before queued denominator delta: '+op,async()=>{
 const {v,doc,answer,append,fraction,done}=interrupted(op);
 answer(false);
 await new Promise(resolve=>setImmediate(resolve));
 append('y');
 const plan=fraction.take();
 assert(plan);
 assert.equal(await stage(v,'tab',undefined,plan,plan.valid)(),'applied');
 assert.equal(await done,'refused');
 assert.equal(doc.text,'$q+\\frac{x_i}{y}$');
});
for(const [op,s,out] of [
 ['alter','\\left(x+[y]\\right)_{i}|','\\left[x+[y]\\right]_{i}'],
 ['alter','a+«[x+y]»+b','a+(x+y)+b'],
 ['alter','\\left[\\sqrt[3]{x}\\right]|','\\left(\\sqrt[3]{x}\\right)'],
 ['rt','\\sqrt[3]{a}|','\\sqrt{\\sqrt[3]{a}}'],
 ['fr','q+\\sqrt[n+1]{b}|','q+\\frac{\\sqrt[n+1]{b}}{□}'],
 ['fr','q+(a+b)|','q+\\frac{(a+b)}{□}'],
 ['rt','\\left[a+b|\\right]','\\left[\\sqrt{a+b}\\right]'],
 ['tab','\\left(xji|\\right)','\\left(x_{i}\\right)'],
 ['tab','fr (x+y) z|','\\frac{(x+y)}{z}'],
 ['tab','(fr x (y+z)|)','(\\frac{x}{(y+z)})'],
 ['tab','(fr x y|)','(\\frac{x}{y})']
])test('nested boundaries '+op+' '+s,()=>{
 for(const lang of ['markdown','quarto','latex']){
  const wrap=x=>'😀 $'+x+'$';
  assert.equal(apply(wrap(s),op,lang),wrap(out));
 }
});
for(const s of ['\\left(a\\right]','\\left(a)','[x)','\\sqrt[]{x}','\\sqrt[3{x}','\\sqrt[3]','(x+)', '([x)]'])
 test('reject unmatched '+s,()=>{
  for(const op of ['alter','fr','rt'])assert.equal(apply('$'+s+'|$',op),undefined);
 });
test('isolate only unrelated named macro declarations',()=>{
 const head='\\newcommand{\\R}{\\mathbb{R}}\n';
 assert.equal(apply(head+'$x|$','rt','latex'),head+'$\\sqrt{x}$');
 for(const input of [head+'$\\R|$','\\renewcommand{\\R}{x} $x|$','\\newcommand{\\frac}{x} $x|$',
  '\\newcommand\\unknown{x} $x|$','\\catcode 1 $x|$'])
  assert.equal(apply(input,'rt','latex'),undefined);
});
for(const env of ['matrix','pmatrix','bmatrix','cases']){
 test('cell movement respects nesting in '+env,()=>{
  const {choices,jump}=require('../../src/reforge/actions.cjs');
  const text='$$\\begin{'+env+'}a & \\frac{x}{y} \\\\   & d\\end{'+env+'}$$';
  const next=(p,key='l')=>jump({text,active:p,anchor:p,lang:'markdown',items:choices(text,p,p)},key)?.b;
  const a=text.indexOf(' &'),end=text.indexOf('y}')+2,empty=text.lastIndexOf('&');
  assert.equal(next(a),end);
  assert.equal(next(end),empty);
  assert.equal(next(empty,'backward'),end);
  assert.equal(next(text.indexOf('{x}')+2),end-1);
 });
}

test('named calls are local in an unfinished alignment',()=>{
 for(const [open,close,lang] of [
  ['$$\n\\begin{aligned}\n','\n\\end{aligned}\n$$','markdown'],
  ['$$\n\\begin{aligned}\n','\n\\end{aligned}\n$$','quarto'],
  ['\\begin{align*}\n','\n\\end{align*}','latex']
 ]){
  const wrap=body=>open+'\\iint_{S} ('+body+'\\mathrm{d}A &=  \\\\\n &= '+close;
  assert.equal(apply(wrap('fr a b|'),'tab',lang),wrap('\\frac{a}{b}'));
  assert.equal(apply(wrap('rt x|'),'write',lang),wrap('\\sqrt{x}'));
  assert.equal(apply(wrap('fr a b|more'),'tab',lang),undefined);
  assert.equal(apply(wrap('\\text{fr a b|}'),'tab',lang),undefined);
  assert.equal(apply(wrap('\\custom{fr a b|}'),'tab',lang),undefined);
 }
});
test('status follows the current cell and ignores control words',()=>{
 for(const key of ['iint','iiint','oiint','oiiint']){
  assert.equal(status.shorthand('\\begin{aligned}\n &= '+key).split('  ')[1].split(' ')[0],'【区域】');
  assert.equal(status.shorthand('\\'+key),'');
  assert.equal(status.shorthand('x'+key),'');
 }
 assert.match(status.shorthand(' &= int 0 '),/【上限】/);
});
test('nested templates carry only exact, untouched, sequential stops',()=>{
 const {join,linear,fields}=require('../../src/reforge/fields.cjs');
 const template=fields(['L',null,' &= ',null,'R']);
 const parent={template,from:1,trailing:1};
 const child=fields(['\\sqrt{',null,'}']);
 const merged=join(parent,child,'$Lrt &= R$',2,4);
 assert.equal(merged.insert,'\\sqrt{} &= R');
 assert.deepEqual(merged.tabstops.map(s=>s.from),[6,11,12]);
 for(const source of ['$Zrt &= R$','$Lrt &+ R$','$Lrt &= xR$','$Lrt &= R$!']){
  assert.equal(join(parent,child,source,2,4),undefined);
 }
 child.tabstops[0].link=1;
 assert(!linear(child));
 assert.equal(join(parent,child,'$Lrt &= R$',2,4),undefined);
});

const {layoutAt}=require('../../src/reforge/layout.cjs');
for(const lang of ['markdown','quarto','latex']){
 test('resume a nested layout from after the display in '+lang,()=>{
  const {jump}=require('../../src/reforge/actions.cjs');
  const text='$$\r\n\\begin{aligned}\r\nA &= \\begin{vmatrix}a & \\frac{x}{} \\\\[2pt]\r\n & d\\end{vmatrix} \\\\\r\n&= z\r\n\\end{aligned}\r\n$$';
  const run=(active,key)=>jump({text,anchor:active,active,lang,items:[]},key)?.b;
  const den=text.indexOf('{}')+1,empty=text.indexOf(' & d'),after=text.indexOf('vmatrix} \\')+8;
  assert.equal(run(text.length,'backward'),text.indexOf('z')+1);
  assert.equal(run(text.length,'p'),empty);
  assert.equal(run(text.length,'o'),den);
  assert.equal(run(den,'o'),empty);
  assert.equal(run(empty,'o'),den);
  assert.equal(run(after,'backward'),text.indexOf('d\\end')+1);
  assert.equal(run(after,'l'),text.indexOf('z')+1);
 });
 test('cell-local construction excludes neighbours in '+lang,()=>{
  const grid=s=>'$$\\begin{aligned}\\unknown{x} &= '+s+' \\\\ &= (\\nabla \\end{aligned}$$';
  assert.equal(apply(grid('x+y|'),'fr',lang),grid('x+\\frac{y}{□}'));
  assert.equal(apply(grid('x+y|'),'rt',lang),grid('\\sqrt{x+y}'));
  assert.equal(apply(grid('\\text{a|}'),'fr',lang),undefined);
  assert.equal(apply(grid('\\unknown{x|}'),'rt',lang),undefined);
  assert.equal(apply(grid('x|+y'),'fr',lang),undefined);
  assert.equal(apply('$$\\begin{pmatrix}«x & y»\\end{pmatrix}$$','rt',lang),undefined);
 });
}
test('alignment separators inside groups and control symbols remain literal',()=>{
 const text='$$\\begin{cases}\\text{a & b} & x\\&y \\\\ \\sqrt{} & \\text{\\frac{}{}}\\end{cases}$$';
 const grid=layoutAt(text,text.indexOf('x'));
 assert.equal(grid.env.cells.length,4);
 assert.deepEqual(grid.holes,[text.indexOf('sqrt{}')+5]);
 assert.equal(layoutAt(text,text.indexOf('a &')),undefined);
});
test('unsafe or incomplete layouts never yield positions',()=>{
 for(const s of ['$$\\begin{matrix}x&{y\\end{matrix}$$','$$\\begin{cases}x&y\\end{matrix}$$',
  '$$\\begin{matrix}x & % a & b\n y\\end{matrix}$$','\x60$\\begin{matrix}x&y\\end{matrix}$\x60',
  '$$\\begin{matrix}x&y$$'])assert.equal(layoutAt(s,s.indexOf('x&')>=0?s.indexOf('x&'):s.indexOf('x ')),undefined,s);
});

for(const relation of ['<','>','\\le ','\\geq ','\\approx ','\\ne ']){
 test('fraction starts after '+relation,()=>{
  assert.equal(apply('$a'+relation+'b|$','fr'),'$a'+relation+'\\frac{b}{□}$');
 });
}
for(const [left,right] of [['\\langle ','\\rangle'],['\\lVert ','\\rVert'],['\\lfloor ','\\rfloor'],['|','|']]){
 test('fraction preserves paired delimiters '+left,()=>{
  const source='\\left'+left+'x\\right'+right;
  assert.equal(apply('$'+source+'▏$','fr'),'$\\frac{'+source+'}{□}$');
  assert.equal(apply('$'+source+'▏$','alter'),undefined);
 });
}

const {plan:automatic}=require('../../src/reforge/symbols.cjs');
for(const raw of [';m','\x60$;m$\x60','$\\;m$','$\\text{;m}$','$\\operatorname{;m}$',
 '$\\ce{;m}$','$\\pu{;m}$','$\\label{;m}$','$fr ;m x$','$sum i ;m x$','$$x % ;m\n$$','$;m']){
 test('no automatic edit in '+raw,()=>{
  const to=raw.indexOf(';m')+2;
  assert.deepEqual(automatic(raw,'markdown',new Map([[';m','\\mu ']]),[{code:';m',to}]),[]);
 });
}
for(const invalid of ['\\left|x\\right)','\\langlefoo\\rangle','\\lfloor x\\rfloored','\\left\\lceil x\\right\\rfloor']){
 test('do not capture malformed pair '+invalid,()=>{
  assert.equal(apply('$'+invalid+'▏$','fr'),undefined);
 });
}

test('automatic vectors leave macros, ordinary names and unevaluated arguments alone',()=>{
 const map=new Map([['vv','\\boldsymbol{}']]);
 for(const raw of ['vv','\\Bvv','abvv','fr Bvv','xxvv',';mvv','_Bvv']){
  assert.deepEqual(automatic('$'+raw+'$','markdown',map,[{code:'vv',to:1+raw.length}]),[],raw);
 }
});

for(const crossed of [false,true])test('refused fraction Tab stays in its cell, crossed='+crossed,async()=>{
 const line='$$\n\\begin{aligned}\nx_i & a \\\\\n b & c\n\\end{aligned}\n$$';
 const split=line.indexOf(' &');
 const {v,doc,editor,append,caret,answer,fraction,done}=interrupted('slash',line,split);
 append('y');answer(false);await done;
 const plan=fraction.take(),write=editor.edit;
 let attempts=0;
 editor.edit=async fn=>{
  if(attempts++)return write(fn);
  append('+');append('z');
  if(crossed)caret(split+4);
  return false;
 };
 assert.equal(await stage(v,'tab',undefined,plan,plan.valid)(),crossed?'unknown':'applied');
 assert.equal(attempts,crossed?1:2);
 assert.equal(doc.text,line.replace('x_i',crossed?'x_iy+z':'\\frac{x_i}{y}+z'));
});

test('refused slash confirmation waits for the queued punctuation after exit',async()=>{
 const {v,doc,editor,append,caret,answer,fraction,done}=interrupted('slash');
 append('y');answer(false);await done;
 const plan=fraction.take(),write=editor.edit;
 let attempts=0;
 editor.edit=async fn=>{
  if(attempts++)return write(fn);
  caret(8);
  setTimeout(()=>append('.'),32);
  return false;
 };
 assert.equal(await stage(v,'tab',undefined,plan,plan.valid)(),'applied');
 assert.equal(attempts,2);
 assert.equal(doc.text,'$q+\\frac{x_i}{y}$.');
});

test('a nested child keeps paired closers before the untouched outer arguments',()=>{
 const {join,fields}=require('../../src/reforge/fields.cjs');
 const parent={template:fields(['L',null,' &= ',null,'R']),from:1,trailing:1};
 const root=fields(['\\sqrt{',null,'}']);
 const merged=join(parent,root,'$L([rt]) &= R$',4,6);
 assert.equal(merged.insert,'\\sqrt{}]) &= R');
 assert.deepEqual(merged.tabstops.map(t=>t.from),[6,13,14]);
 for(const source of ['$L([rt)] &= R$','$L([rt]) &= zR$','$L([rt]) &+ R$','$Lxxrt]) &= R$'])
  assert.equal(join(parent,root,source,4,6),undefined,source);
});
test('compact powers are resolved once by the enclosing call',()=>{
 assert.equal(apply('$(fr xsr ycb|)$','tab'),'$(\\frac{x^{2}}{y^{3}})$');
});

test('only full, balanced structure calls in the typed math span can commit',()=>{
 const calls=require('../../src/reforge/calls.cjs');
 function write(text,start=0,end=text.length){
  const {roots}=calls.scan(text,start,end);
  for(const e of calls.merge(text,'markdown',roots,[]).reverse())
   text=text.slice(0,e.from)+e.value+text.slice(e.to);
  return text;
 }
 for(const raw of ['fr(x)','rt(a,b)','int(f)','fr(x, )','fr(,x)','fr(rt(x),)','fr(rt(x),y',
    'fr(rt(a,b),y)','fr([x),y)','fr(1,2,3)','fr(a&b,c)','fr(x,\\text{fr(a,b)})',
    'afr(a,b)','x_rt(a)','\\rt(x)','\\operatorname{rt(x)}','\\text{rt(x)}','\\ce{rt(x)}','\\label{rt(x)}']){
  const text='$'+raw+'$';
  assert.equal(write(text),text);
 }
 for(const text of ['rt(x)','\x60$rt(x)$\x60','$$\n% rt(x)\n$$','$rt(x)'])assert.equal(write(text),text);
 assert.equal(write('$rt(x)$',2),'$rt(x)$');
 assert.equal(write('$rt(x)$',1,5),'$rt(x)$');
 assert.equal(write('$fr(f(a,b),rt(x_{i,j}))+rt(z)$'),'$\\frac{f(a,b)}{\\sqrt{x_{i,j}}}+\\sqrt{z}$');
 const invalid='$fr(;a,)$';
 assert.deepEqual(calls.merge(invalid,'markdown',calls.scan(invalid,1,invalid.length-1).roots,
  [{from:4,to:6,value:'\\alpha '}]),[]);
 const raw='fr(rt(x),';
 assert.equal(calls.scan(raw,0,raw.length).active.index,1);
});
test('coalesced exit after an inline replacement still authorizes both gaps',()=>{
 for(const sequence of ['merged','normal','arrow-first','continued']){
  const {v,editor,doc}=setup();
  let change;
  v.window.onDidChangeActiveTextEditor=()=>{};
  v.workspace={onDidChangeTextDocument:fn=>{change=fn;}};
  doc.positionAt=n=>({line:0,character:n});
  doc.lineAt=()=>doc;
  const spacing=require('../../src/reforge/spacing.cjs').create(v,{subscriptions:[]});
  const release=spacing.hold(editor);
  if(sequence==='continued'){
   doc.text='故$rt x+z$';
   edit(7,0,'z');
   spacing.track(editor,9,undefined,doc.text);
  }
  if(sequence==='arrow-first'){
   doc.text='故$rt x$';
   edit(5,0,'x');
   spacing.track(editor,7,undefined,doc.text);
  }
  doc.text=sequence==='continued'?'故$\\sqrt{x}+z$':'故$\\sqrt{x}$';
  const exit=doc.text.length;
  function edit(rangeOffset,rangeLength,text){
   doc.version++;
   change({document:doc,contentChanges:[{rangeOffset,rangeLength,text}]});
  }
  edit(2,4,'\\sqrt{x}');
  if(sequence==='normal')spacing.track(editor,exit,undefined,doc.text);
  doc.text+='成';
  edit(exit,0,'成');
  doc.text+='立';
  edit(exit+1,0,'立');
  spacing.track(editor,exit+2,undefined,doc.text);
  assert.deepEqual(spacing.gaps(editor,exit,'成立'),{left:1,right:true});
  spacing.reset();
  release();
 }
});

test('display padding stays outside a wrapped operand',()=>{
 assert.equal(apply('$$\n  x+y|\n$$','fr'),'$$\n  x+\\frac{y}{□}\n$$');
 assert.equal(apply('$$\n  x+y|\n$$','rt'),'$$\n  \\sqrt{x+y}\n$$');
 assert.equal(apply('$$\nx+\ny|\n$$','fr'),undefined);
});
test('only verified structure ends recover field Tab',()=>{
 const {resumeField}=require('../../src/reforge/actions.cjs');
 for(const input of ['$\\frac{(x|)}{b}$','$\\sqrt{x|}$','$\\binom{a}{x|}$'])
  assert(resumeField(input.replace('|',''),input.indexOf('|'),'markdown'),input);
 for(const input of ['$\\text{x|}$','$\\foo{x|}$','$\\frac{x|+z}{y}$','$\\sqrt{x|$','$(x|)$'])
  assert(!resumeField(input.replace('|',''),input.indexOf('|'),'markdown'),input);
});
test('a direct exit agrees with normal movement and retains inner stops',()=>{
 const {resumeField,choices,jump}=require('../../src/reforge/actions.cjs');
 for(const marked of ['$\\frac{x}{bc|}$','$\\sqrt{y|}$','$\\binom{x}{b|}$']){
  const text=marked.replace('|',''),active=marked.indexOf('|');
  const items=choices(text,active,active,'markdown');
  const step=jump({text,active,anchor:active,lang:'markdown',items},'l');
  assert.equal(resumeField(text,active,'markdown').direct.b,step.b);
  assert.equal(step.b,text.length-1);
 }
 for(const marked of ['$\\frac{x|}{b}$','$\\frac{\\sqrt{x|}}{y}$','$\\sqrt{x|}+z$'])
  assert.deepEqual(resumeField(marked.replace('|',''),marked.indexOf('|'),'markdown'),{});
});

test('exit commits only a complete compact call and preserves argument arithmetic',()=>{
 const {complete}=require('../../src/reforge/notation.cjs');
 for(const [input,expected] of [
  ['fr rt x y','\\frac{\\sqrt{x}}{y}'],
  ['fr rt x y=rt z','\\frac{\\sqrt{x}}{y}=\\sqrt{z}'],
  ['fr x y+z','\\frac{x}{y+z}'],
  ['sum i=1 n 1/i','\\sum_{i=1}^{n} \\frac{1}{i}'],
  ['int 0 1 rt x','\\int_{0}^{1} \\sqrt{x}']
 ]){
  assert.equal(complete(input),expected);
  assert.equal(apply('$'+input+'|$','tab'),'$'+expected+'$');
 }
 for(const input of ['fr','fr a','fr ? b','fr rt x','fr a b=rt ','rt x+','rt (a','fr x y z',
  'fr x  y','x/y','fr hello world','rt word','int x','pm a b c d','sum k0 oo ajk','\\fr a b'])
  assert.equal(complete(input),undefined,input);
});

test('a refused field insertion carries only verified keys before the first stop',async()=>{
 for(const failure of ['none','delayed','undo','paste','moved','unknown','superseded','second refusal']){
  const {v,doc,editor}=setup();
  let notify;
  const sub={dispose(){}};
  v.workspace={onDidChangeTextDocument:fn=>{notify=fn;return sub;}};
  v.window.onDidChangeActiveTextEditor=()=>sub;
  v.Range=class{constructor(a,b){this.a=a;this.b=b;}};
  v.SnippetString=class{constructor(value){this.value=value;}};
  doc.text='$fr$';
  function caret(at){
   editor.selection={anchor:at,active:at,isEmpty:true};
   editor.selections=[editor.selection];
  }
  caret(3);
  const library={prepareFields(c){c.snippet='\\\\frac{$1\\}{$2\\}$0';}};
  const calls=[];
  editor.insertSnippet=async(snippet,range)=>{
   calls.push([snippet.value,range.a,range.b]);
   if(calls.length===1){
    if(failure==='delayed'){
     setTimeout(()=>{
      doc.text='$frr$';doc.version++;
      notify({document:doc,contentChanges:[{rangeOffset:3,rangeLength:0,text:'r'}]});
      caret(4);
     },10);
     return false;
    }
    const text=failure==='paste'?'rt':'r';
    doc.text='$fr'+text+'$';doc.version++;
    notify({document:doc,reason:failure==='undo'?1:undefined,contentChanges:[{rangeOffset:3,rangeLength:0,text}]});
    caret(failure==='moved'?2:3+text.length);
    return failure==='unknown'?undefined:false;
   }
   if(failure==='second refusal')return false;
   doc.text='$\\frac{r}{}$';doc.version++;
   return true;
  };
  const run=stage(v,'tab',undefined,undefined,()=>failure!=='superseded'||!calls.length,library);
  const result=await run();
  assert.equal(result==='applied',['none','delayed'].includes(failure),failure);
  assert.equal(calls.length,['none','delayed','second refusal'].includes(failure)?2:1,failure);
  if(calls.length===2)assert.deepEqual(calls[1],['\\\\frac{r$1\\}{$2\\}$0',1,4]);
 }
});

for(const scenario of ['child','chain','greek','literal','undo','paste','move','switch','unknown','accepted','changed suffix']){
 test('overtaking child Tab: '+scenario,async()=>{
  const {confirmChild}=require('../../src/reforge/transaction.cjs');
  const {v,doc,editor}=setup(),handlers={},calls=[];
  const listen=k=>fn=>{handlers[k]=fn;return {dispose(){}};};
  v.workspace={onDidChangeTextDocument:listen('edit')};
  v.window.onDidChangeActiveTextEditor=listen('switch');
  v.window.onDidChangeTextEditorSelection=listen('select');
  v.Range=class{constructor(a,b){this.a=a;this.b=b;}};
  v.SnippetString=class{
   constructor(value=''){this.value=value;}
   appendText(s){this.value+=s;return this;}
   appendTabstop(n){this.value+='$'+n;return this;}
  };
  const caret=n=>{
   editor.selection={anchor:n,active:n,isEmpty:true};editor.selections=[editor.selection];
   handlers.select?.({textEditor:editor,selections:editor.selections});
  };
  const type=(text,reason)=>{
   const i=editor.selection.active;
   doc.text=doc.text.slice(0,i)+text+doc.text.slice(i);doc.version++;
   handlers.edit({document:doc,reason,contentChanges:[{rangeOffset:i,rangeLength:0,text}]});
   caret(i+text.length);
  };
  doc.text='$fr$ and text';caret(3);
  const library={auto:new Map([[';m','\\mu '],[';p','\\pi ']]),prepareFields(c){
   if(!c.parts.includes(null))return;
   c.fieldTemplate=require('../../src/reforge/fields.cjs').fields(c.parts);
   let n=0;
   c.snippet=c.parts.map(s=>s===null?'$'+(++n):s).join('')+'$0';
  }};
  let confirmed;
  editor.insertSnippet=async({value},{a,b})=>{
   calls.push([a,b,value]);
   if(calls.length===1){
    if(scenario==='greek'){type(';');type('m');}
    else if(scenario==='paste')type('rt');
    else {type('r');type('t',scenario==='undo'?1:undefined);}
    if(scenario==='move'){caret(3);caret(5);}
    if(scenario==='switch')handlers.switch();
    if(scenario==='changed suffix')doc.text+='!';
    if(scenario!=='literal')confirmed=confirmChild(editor);
    if(scenario==='unknown')throw Error();
    if(scenario==='child')type('x');
    if(scenario==='greek'){type(';');type('p');confirmChild(editor);type('+');type('z');}
    if(scenario==='chain'){
     type('x');confirmChild(editor);type('y');confirmChild(editor);type('+');type('z');
    }
    return scenario==='accepted';
   }
   doc.text=doc.text.slice(0,a)+value.replace(/\$\d/g,'')+doc.text.slice(b);doc.version++;
   return true;
  };
  const outcome=await stage(v,'tab',undefined,undefined,()=>true,library)();
  const applied=['child','chain','greek','literal'].includes(scenario);
  assert.equal(outcome==='applied',applied);
  assert.equal(calls.length,applied?2:1);
  if(scenario==='child'){
   assert(confirmed);
   assert.deepEqual(calls[1],[1,6,'\\frac{\\sqrt{x$1}}{$2}$0']);
   assert.equal(doc.text,'$\\frac{\\sqrt{x}}{}$ and text');
  }else if(scenario==='greek'){
   assert.equal(doc.text,'$\\frac{\\mu }{\\pi }+z$ and text');
  }else if(scenario==='chain'){
   assert.deepEqual(calls[1],[1,9,'\\frac{\\sqrt{x}}{y}+z$0']);
   assert.equal(doc.text,'$\\frac{\\sqrt{x}}{y}+z$ and text');
  }else if(scenario==='literal')assert.equal(doc.text,'$\\frac{rt}{}$ and text');
  else if(!['accepted','unknown'].includes(scenario))assert.equal(confirmed,false);
  assert(!confirmChild(editor));
 });
}

test('explicit fraction consumes a complete root and preserves selections and relation boundaries',()=>{
 for(const lang of ['markdown','quarto','latex']){
  assert.equal(apply('$q+rt x+1|$','fr',lang),'$q+\\frac{\\sqrt{x+1}}{□}$');
  assert.equal(apply('$rt xsr|$','fr',lang),'$\\frac{\\sqrt{x^{2}}}{□}$');
  assert.equal(apply('$rt x=y|$','fr',lang),'$rt x=\\frac{y}{□}$');
  assert.equal(apply('$«rt x»$','fr',lang),'$\\frac{rt x}{□}$');
  assert.equal(apply('$sort x|$','fr',lang),'$\\frac{sort x}{□}$');
  assert.equal(apply('rt x|','fr',lang),undefined);
  assert.equal(apply('$\\text{rt x|}$','fr',lang),undefined);
 }
});

test('a denominator typed ahead of Ctrl+/ preserves the entire compact root',async()=>{
 const {v,doc,answer,append,fraction,done}=interrupted('fr','$q+rt x+1$');
 append('y');
 answer(false);
 assert.equal(await done,'refused');
 const plan=fraction.take();
 assert(plan);
 assert.equal(await stage(v,'tab',undefined,plan,plan.valid)(),'applied');
 assert.equal(doc.text,'$q+\\frac{\\sqrt{x+1}}{y}$');
});

test('Greek factors keep trailing variables outside numeric indices',()=>{
 const lhs='\\boldsymbol{B}(r)=';
 for(const lang of ['markdown','quarto','latex']){
  for(const raw of ['fr ;mj0I 2;pr','fr ;m0I 2;pr','fr \\mu{}j0I 2\\pi{}r']){
   const line='$'+lhs+raw+'|$';
   assert.equal(apply(line,'tab',lang),'$'+lhs+'\\frac{\\mu_{0}I}{2\\pi r}$');
  }
  for(const raw of [';mj0I','\\mu{}j0I','\\mu j0I'])
   assert.equal(apply('$\\frac{'+raw+'|}{}$','tab',lang),'$\\frac{\\mu_{0}I}{}$');
  assert.equal(apply('$fr x ;sjs|$','tab',lang),'$\\frac{x}{\\sigma_{s}}$');
  assert.equal(apply('$fr xj0I y12|$','tab',lang),'$\\frac{x_{0}I}{y_{12}}$');
  assert.equal(apply('$fr xj{0I} y12|$','tab',lang),'$\\frac{x_{0I}}{y_{12}}$');
  assert.equal(apply('$fr ;mj{0I} 2;pr|$','tab',lang),'$\\frac{\\mu_{0I}}{2\\pi r}$');
  assert.equal(apply('$'+lhs+';m0I|$','slash',lang),'$'+lhs+'\\frac{\\mu_{0}I}{□}$');
  assert.equal(apply("$f''(x)|$",'slash',lang),"$\\frac{f''(x)}{□}$");
  assert.equal(apply('$sq|$','tab',lang),undefined);
  for(const raw of ['plain ;m0I|',...(lang==='latex'?[]:['\x60$;m0I|$\x60']),'$\\text{;m0I|}$','$fr ;m0I|$','$;J0I|$'])
   assert.equal(apply(raw,'slash',lang),undefined,raw);
 }
});
for(const sample of [
 '$$\n\\begin{aligned}\nx &= x_i| \\\\\n &= z\n\\end{aligned}\n$$',
 '$$\n\\begin{matrix}\nx_i| & b\n\\end{matrix}\n$$',
 '$\\sqrt{x_i|}$','$\\frac{x_i|}{b}$','$$(x_i|)$$','$$x_i|$$'
])test('overtaking denominator preserves surrounding structure '+sample,async()=>{
 const {v,doc,answer,append,fraction,done}=interrupted('slash',sample.replace('|',''),sample.indexOf('|'));
 for(const key of '2;pr')append(key);
 const plan=fraction.take();
 answer(false);
 assert.equal(await done,'refused');
 assert(plan?.fixedRight);
 assert.equal(plan(doc.text+'!',sample.indexOf('|')+4,doc.languageId),undefined);
 const apply=stage(v,'tab',undefined,plan,plan.valid);
 assert.equal(await apply(),'applied');
 assert.equal(doc.text,sample.replace('x_i|','\\frac{x_i}{2\\pi r}'));
});
test('an overtaking Greek denominator retains the slash boundary',async()=>{
 const {v,doc,answer,append,fraction,done}=interrupted('slash');
 for(const key of '2;pr')append(key);
 const plan=fraction.take();
 answer(false);
 assert.equal(await done,'refused');
 assert.equal(await stage(v,'tab',undefined,plan,plan.valid)(),'applied');
 assert.equal(doc.text,'$q+\\frac{x_i}{2\\pi r}$');
});

for(const outcome of ['refused','late','unknown','undo','move','replacement']){
 test('idle accent overtaken by next key: '+outcome,async()=>{
  const callbacks={},ctx={subscriptions:[]},on=key=>fn=>{callbacks[key]=fn;};
  const doc={text:'$$',version:1,languageId:'markdown',lineCount:1,getText(){return this.text;},
   positionAt:n=>({line:0,character:n}),offsetAt:p=>p.character,lineAt:()=>({text:doc.text,range:{end:doc.positionAt(doc.text.length)}})};
  const editor={document:doc};
  const v={window:{activeTextEditor:editor,onDidChangeActiveTextEditor:on('editor'),onDidChangeTextEditorSelection:on('select')},
   workspace:{onDidChangeTextDocument:on('change'),onDidChangeConfiguration:on('config')},
   Range:class{constructor(a,b){this.start=a;this.end=b;}}};
  const symbols=require('../../src/reforge/symbols.cjs');
  const watcher=symbols.watch(v,ctx,()=>({auto:new Map([['hat','\\hat{}'],['bar','\\overline{}']])}));
  function caret(at){
   editor.selection={active:doc.positionAt(at),isEmpty:true};editor.selections=[editor.selection];
   callbacks.select({textEditor:editor,selections:editor.selections});
  }
  function type(text,reason,rangeLength=0){
   const at=doc.text.length-1-rangeLength;
   doc.text=doc.text.slice(0,at)+text+'$';doc.version++;
   callbacks.change({document:doc,reason,contentChanges:[{rangeOffset:at,rangeLength,text}]});
   caret(doc.text.length-1);
  }
  caret(1);
  for(const c of 'xhat+')type(c);
  let reply;
  editor.edit=()=>new Promise((resolve,reject)=>{reply=outcome==='unknown'?reject:resolve;});
  const first=watcher.flush();
  if(outcome!=='late')type('y',outcome==='undo'?1:undefined,outcome==='replacement'?1:0);
  if(outcome==='move'){caret(1);caret(doc.text.length-1);}
  reply(false);
  assert.equal(await first,false);
  if(outcome==='late'){
   assert(!watcher.waiting(editor));
   type('y');
  }
  const edits=[];
  editor.edit=async fn=>{fn({replace:(range,value)=>edits.push([range.start.character,range.end.character,value])});return false;};
  await watcher.flush();
  assert.deepEqual(edits,['refused','late'].includes(outcome)?[[1,5,'\\hat{x}']]:[]);
  assert(!watcher.waiting(editor));
  ctx.subscriptions.at(-1).dispose();
 });
}

test('remember outer stops when the first field changed before acknowledgement',async()=>{
 for(const outcome of ['accepted','unknown','undo','paste','moved','superseded']){
  const {v,doc,editor}=setup();
  let notify,remembered=0,writes=0;
  const sub={dispose(){}};
  v.workspace={onDidChangeTextDocument:fn=>{notify=fn;return sub;}};
  v.window.onDidChangeActiveTextEditor=()=>sub;
  v.SnippetString=class{};
  const caret=at=>{editor.selection={anchor:at,active:at,isEmpty:true};editor.selections=[editor.selection];};
  doc.text='$fr$';caret(3);
  const state={prepareFields(c){c.snippet='\\\\frac{$1\\}{$2\\}$0';c.remember=()=>remembered++;}};
  editor.insertSnippet=async()=>{
   writes++;
   function edit(rangeOffset,rangeLength,text,reason){
    doc.text=doc.text.slice(0,rangeOffset)+text+doc.text.slice(rangeOffset+rangeLength);
    doc.version++;
    notify({document:doc,reason,contentChanges:[{rangeOffset,rangeLength,text}]});
   }
   edit(1,2,'\\frac{}{}');
   if(outcome==='paste')edit(7,0,'rt');
   else{edit(7,0,'r');edit(8,0,'t',outcome==='undo'?1:undefined);}
   caret(outcome==='moved'?7:9);
   return outcome==='unknown'?undefined:true;
  };
  const run=stage(v,'tab',undefined,undefined,()=>outcome!=='superseded'||!writes,state);
  const result=await run();
  assert.equal(writes,1);assert.equal(remembered,outcome==='accepted'?1:0,outcome);
  assert.equal(result==='applied',outcome==='accepted');
 }
});
test('display exit requires a closed nonempty formula with only padding left',()=>{
 const {displayExit}=require('../../src/reforge/actions.cjs');
 const {scanContext}=require('../../src/reforge/context.cjs');
 for(const [marked,exit] of [['$$\n\\boxed{x}|\n$$',true],['\\[x|\\]',true],['$$x|+y$$',false],['$$\n|\n$$',false],['$$x|',false],['$$x| % note\n$$',false]]){
  const at=marked.indexOf('|'),text=marked.replace('|','');
  assert.equal(displayExit(scanContext(text,at,{language:'latex'}),at,text),exit?text.length:undefined,marked);
 }
});

test('only the exact final field may consume the remaining closers',()=>{
 const {fields,finish}=require('../../src/reforge/fields.cjs');
 const parent={from:1,trailing:1,template:fields(['\\frac{',null,'}{',null,'}'])};
 const text='$\\frac{x}{2;pr}$',end=text.length-2;
 const edits=[{from:end-3,to:end-1,value:'\\pi '}];
 assert.deepEqual(finish(parent,text,end,edits),{from:end-3,to:end+1,value:'\\pi r}'});
 for(const bad of [text.replace('r}', 'r+z}'),text.replace('frac','sqrt'),text+'$'])
  assert.equal(finish(parent,bad,end,edits),undefined);
 assert.equal(finish(parent,text,end,[...edits,...edits]),undefined);
});

test('symbol Tab enters only the untouched next empty argument',()=>{
 const {fields,finish}=require('../../src/reforge/fields.cjs');
 const parent={from:1,trailing:1,template:fields(['\\frac{',null,'}{',null,'}'])};
 const plan=text=>finish(parent,text,9,[{from:7,to:9,value:'\\pi '}]);
 assert.deepEqual(plan('$\\frac{;p}{}$'),{from:7,to:12,value:'\\pi }{',afterStop:'}'});
 for(const text of ['$\\frac{;p}{b}$','$\\frac{;p}{ }$','$\\frac{;p}{}+x$'])
  assert.equal(plan(text),undefined);
 parent.template.tabstops[1].from--;
 assert.equal(plan('$\\frac{;p}{}$'),undefined);
});

const {enlarge}=require('../../src/reforge/wrappers.cjs');
function sizeAt(marked,names=['\\frac','\\sum','\\int'],spaces=false){
 const text=marked.replace('|',''),at=marked.indexOf('|');
 const item=enlarge(text,at,'markdown',new Set(names),spaces);
 if(!item)return;
 const change=require('../../src/reforge/core.cjs').rewrite(text,at,at,'markdown',item);
 assert(change);
 const result=text.slice(0,change.from)+change.parts[0]+text.slice(change.to);
 return result.slice(0,item.b)+'|'+result.slice(item.b);
}
test('sizing on exit matches a whole trigger only inside the exiting pair',()=>{
 const f='\\frac{x}{y}';
 assert.equal(sizeAt('$[('+f+'|)]^2$'),'$[\\left('+f+'\\right)|]^2$');
 assert.equal(sizeAt('$( '+f+' |)$',undefined,true),'$\\left( '+f+' \\right)|$');
 assert.equal(sizeAt('$[\\sum_{i=1}^{n} x_i|]$'),'$\\left[\\sum_{i=1}^{n} x_i\\right]|$');
 assert.equal(sizeAt('$('+f+'|)^{2}$'),'$\\left('+f+'\\right)|^{2}$');
 assert.equal(sizeAt('$(\\sqrt[3]{x}|)$',['\\sqrt'],true),'$\\left( \\sqrt[3]{x} \\right)|$');
 for(const name of require('../../package.json').contributes.configuration.properties['ultraSnips.bracketEnlargement.triggers'].default){
  const term=name==='\\frac'?f:name+'_{S} x';
  assert.equal(sizeAt('$('+term+'|)$',[name]),'$\\left('+term+'\\right)|$');
 }
 assert.equal(sizeAt('$(\\begin{matrix}'+f+' & x\\end{matrix}|)$'),undefined);
 for(const input of ['$(x|)+'+f+'$','$'+f+'+(y|)$','$\\left('+f+'|\\right)$',
  '$\\big('+f+'|\\big)$','$\\sqrt['+f+'|]{x}$','$(\\iint x|)$','$(\\integer|)$',
  '$(x+|)$','$('+f+'|+y)$','$(\\foo{'+f+'}|)$','$(\\text{sum}|)$',
  '$('+f+'|]$','\x60$('+f+'|)$\x60','\\renewcommand{\\frac}{} $('+f+'|)$'])
  assert.equal(sizeAt(input),undefined,input);
});

test('menu wraps exact math, validates the composed result, and preserves selections',()=>{
 const {view,filter}=require('../../src/reforge/navigation.cjs');
 const menu=(marked,query)=>{
  const text=marked.replace(/[|«»]/g,''),lang='markdown';
  const anchor=marked.indexOf('«')<0?marked.indexOf('|'):marked.indexOf('«');
  const active=marked.indexOf('»')<0?anchor:marked.indexOf('»')-1;
  const items=choices(text,anchor,active,lang);
  if(!items.length)return;
  const result=filter(view({text,anchor,active,items,lang},''),query)[0]?.result;
  if(!result)return;
  const last=result.trace.at(-1);
  return last.text.slice(0,last.active)+'|'+last.text.slice(last.active);
 };
 assert.equal(menu('$a|+b=c$','box'),'$\\boxed{a+b=c}|$');
 assert.equal(menu('$$\n  x|=y\n$$','box'),'$$\n  \\boxed{x=y}|\n$$');
 assert.equal(menu('$«a+b»=c$','ubr'),'$\\underbrace{a+b}_{|}=c$');
 assert.equal(menu('$a+«b»=c$','obr'),'$a+\\overbrace{b}^{|}=c$');
 assert.equal(menu('$«a+b»=c$','can'),'$\\cancel{a+b}|=c$');
 assert.equal(menu('$\\boxed{a+b=c}|$','unbox'),'$a+b=c|$');
 assert.equal(menu('$\\boxed{x}^2|$','unbox'),undefined);
 assert.equal(menu('$\\fr«ac{x}»{y}$','box'),undefined);
 assert.equal(menu('$\\sqrt[«3»]{x}$','box'),'$\\sqrt[\\boxed{3}|]{x}$');
 assert.equal(menu('$\\left[x+y\\right]|_i$','size'),'$[x+y]|_i$');
 for(const sample of ['$\\unknown{a}|$','$$\na| &= b \\\\\nc &= d\n$$','$$\\begin{matrix}x| & y\\end{matrix}$$'])
  assert.equal(menu(sample,'box'),undefined);
});

test('postfix edits project an entire operand, never a fragment of a prior edit',()=>{
 const postfix=require('../../src/reforge/postfix.cjs');
 const run=(input,prior=[])=>{
  let text='$'+input+'$';
  for(const e of postfix.apply(text,'markdown',1,text.length-1,prior).reverse())
   text=text.slice(0,e.from)+e.value+text.slice(e.to);
  return text.slice(1,-1);
 };
 assert.equal(run('(x1+;a2).rt.box+z',[{from:2,to:4,value:'x_{1}'},{from:5,to:8,value:'\\alpha_{2}'}]),
  '\\boxed{\\sqrt{(x_{1}+\\alpha_{2})}}+z');
 assert.equal(run('x1+y.rt',[{from:1,to:3,value:'x_{1}'}]),'x_{1}+\\sqrt{y}');
 assert.equal(run('p+\\frac{x}{y}.bar=z'),'p+\\overline{\\frac{x}{y}}=z');
 assert.equal(run('x_{i}^{2}.hat'),'\\hat{x_{i}^{2}}');
 assert.equal(run('\\sqrt[3]{x}.box'),'\\boxed{\\sqrt[3]{x}}');
 for(const t of ['chart.box','\\text{x.rt}','\\label{x.rt}','\\unknown{x}.hat','\\frac{x}{}.box',
  'x.rt1','x.boxed','f(x).rt','\\sum_{i}.rt','x+.bar','fr x y.rt','(x+y].rt','12.rt','\\begin{matrix}a&b\\end{matrix}.box'])
  assert.equal(run(t),t,t);
});

test('powers after a committed Greek symbol respect the exact alignment boundary',()=>{
 const map=new Map([['sr','^{2}'],['cb','^{3}'],['invs','^{-1}']]);
 for(const [code,value] of map){
  const left='$$\n\\begin{aligned}\nx &= \\alpha',right=' \\\\\n&= y\n\\end{aligned}\n$$';
  const prior={to:left.length,value:'\\alpha '},to=left.length+code.length;
  const text=left+code+right;
  assert.deepEqual(automatic(text,'markdown',map,[{code,to}],undefined,prior),[{from:left.length,to,value}]);
  assert.deepEqual(automatic(text,'markdown',map,[{code,to}]),[]);
 }
});

test('component sums change one consistent index in the last positive term',()=>{
 const postfix=require('../../src/reforge/postfix.cjs');
 const apply=(s,code)=>{
  const at=s.indexOf('|'),text=s.replace('|',code);
  const edits=postfix.apply(text,'markdown',at,at+code.length,[]);
  if(!edits.length)return;
  assert.equal(edits.length,1);
  const [e]=edits;
  return text.slice(0,e.from)+e.value+text.slice(e.to);
 };
 assert.equal(apply('$p+F_x s_x|$','.sum3'),'$p+F_x s_x+F_y s_y+F_z s_z$');
 assert.equal(apply('$a=\\frac{p_{1}}{m}|$','.sum2'),'$a=\\frac{p_{1}}{m}+\\frac{p_{2}}{m}$');
 assert.equal(apply('$x=-a+b|$','..box'),'$x=\\boxed{-a+b}$');
 assert.equal(apply('$\\frac{x+y|}{a+b}$','..rt'),'$\\frac{\\sqrt{x+y}}{a+b}$');
 assert.equal(apply('$a_{i-1}+b|$','..hat'),'$\\hat{a_{i-1}+b}$');
 assert.equal(apply('$$\\begin{matrix}a&x+y|\\\\z&w\\end{matrix}$$','..bar'),
  '$$\\begin{matrix}a&\\overline{x+y}\\\\z&w\\end{matrix}$$');
 for(const raw of ['a_{1}b_{2}','x_i','x_{10}','x_y','x_{1}+y','x_{1}-y_{1}','-x_1','\\iint_{1} x_{1}','x_{1}^{2}y_x','\\text{x_1}','\\foo{x_1}'])
  assert.equal(apply('$'+raw+'|$','.sum3'),undefined,raw);
 for(const code of ['...rt','..boxcar','.sum4','.sum32','..sum3'])
  assert.equal(apply('$a+x_{1}|$',code),undefined,code);
});

test('reuse reads the preceding row of the same alignment without copying its relation',()=>{
 const {above}=require('../../src/reforge/copies.cjs');
 const reuse=(seed,code='.up',name='aligned',dest='&= ',tail='')=>{
  const text='$$\n\\begin{'+name+'}\nA &= '+seed+' \\\\\n'+dest+code+tail+'\n\\end{'+name+'}\n$$';
  const start=text.indexOf(code);
  return above(text,start,start+code.length,'markdown')?.value;
 };
 assert.equal(reuse('\\frac{m v_1^2}{2}','.u2'),'\\frac{m v_2^2}{2}');
 assert.equal(reuse('E_x B_x','.uy','align*'),'E_y B_y');
 assert.equal(reuse('a+b','.up','split','&\\approx '),'a+b');
 assert.equal(reuse('F_1 s_2'),'F_1 s_2');
 for(const args of [['F_1 s_2','.u2'],['a','.u3'],['a','.up','matrix'],['x','.up','aligned','&= b'],
  ['x','.up','aligned','&= ','+a'],['\\unknown{x}'],['\\frac{x}{}'],['\\text{a}'],['x=y'],['\\iint_{1}x','.u2']])
  assert.equal(reuse(...args),undefined,args.join(' '));
});

test('aligned substitution preserves nested fractions and changes only an unambiguous target',()=>{
 const calls=require('../../src/reforge/calls.cjs');
 function run(seed,keys,lang='markdown',env='aligned'){
  const before='$$\n\\begin{'+env+'}\nP &= '+seed+' \\\\\n&= ',text=before+keys+'\n\\end{'+env+'}\n$$';
  const end=before.length+keys.length;
  const {roots}=calls.scan(text,before.length,end);
  const edits=calls.merge(text,lang,roots,[],end);
  return edits[0]?.value;
 }
 const seed='\\dfrac{a+\\frac{b}{c}}{d}';
 for(const lang of ['markdown','quarto','latex']){
  assert.equal(run(seed,'.ud(rt(x))',lang),'\\dfrac{a+\\frac{b}{c}}{\\sqrt{x}}');
  assert.equal(run(seed,'.un(a+b)',lang),'\\dfrac{a+b}{d}');
  assert.equal(run('2.75m v^{2}','.uc(fr(1,2))',lang),'\\frac{1}{2}m v^{2}');
  assert.equal(run('-2kx','.uc(3)',lang),'3kx');
  assert.equal(run('2kx','.uc(-3)',lang),'-3kx');
  assert.equal(run('m v^{2}','.uc(3)',lang,'split'),'3 v^{2}');
  assert.equal(run('2x','.uc(\\mu)',lang,'align*'),'\\mu x');
 }
 for(const [s,keys] of [[seed+'+'+seed,'.un(x)'],[seed,'.un()'],[seed,'.ud(x,y)'],[seed,'.un(rt(x)'],
  [seed,'.ud(\\unknown{b})'],[seed,'.ud(x=1)'],[seed,'.ud(rt())'],[seed,'.ud(x+)'],[seed,'.uc(2)'],
  ['a+b','.uc(2)'],['\\sum_{i}x','.uc(2)'],['2x','.uc(a+b)'],['x','.ud(2)']])
  assert.equal(run(s,keys),undefined,keys);
});

test('cross products and gradient require a math operand and a matching trigger',()=>{
 const {plan,hits}=require('../../src/reforge/symbols.cjs');
 const auto=new Map([['xx','\\times '],['nabla','\\nabla '],[';a','\\alpha '],[';b','\\beta ']]);
 const read=(s,lang,start=1)=>{
  const text='$'+s+'$',end=text.length-1;
  return plan(text,lang,auto,hits(text,start,end),undefined,undefined,end).map(e=>e.value);
 };
 for(const lang of ['markdown','quarto','latex']){
  for(const s of ['vxxB','(r+t)xxF','vxx(B+C)','\\alpha xxB','r_{1}xxF'])
   assert.deepEqual(read(s,lang),['\\times '],s);
  assert.deepEqual(read('r1xxF2',lang),['r_{1}','\\times ','F_{2}']);
  assert.deepEqual(read(';axx;b',lang),['\\alpha ','\\times ','\\beta ']);
  assert.deepEqual(read('nabla(V)',lang),['\\nabla ']);
  for(const s of ['xxx','xxB','exxon','maxxB','\\vxxB','\\text{vxxB}','fr vxxB t','nabla','anabla(x)','\\nabla(x)','vxxBig'])
   assert.deepEqual(read(s,lang),[],s);
 }
});

test('continuation guide only offers targets the previous cell can supply',()=>{
 const {suggestions}=require('../../src/reforge/copies.cjs');
 function guide(seed,key=''){
  const pre='$$\n\\begin{aligned}\nP &= '+seed+' \\\\\n&= ';
  const at=pre.length+key.length;
  return suggestions(pre+key+'\n\\end{aligned}\n$$',at,'markdown',{lo:pre.length,to:at});
 }
 assert.match(guide('\\frac{x}{y}','.u'),/\.ud/);
 assert.match(guide('2x'),/\.uc/);
 assert.match(guide('v_{1}'),/\.u2/);
 assert.doesNotMatch(guide('2x+y'),/\.uc/);
 assert.doesNotMatch(guide('\\frac{x}{y}+\\frac{a}{b}'),/\.ud/);
 assert.equal(guide('x','v'),'');
 assert.equal(guide(''),'');
});

test('newlines delimit arguments and only an explicit empty limit can disappear',()=>{
 const {render,hint,plan}=require('../../src/reforge/modules.cjs');
 const {guide}=require('../../src/reforge/status.cjs');
 const body='(\\sigma_{j}-\\sigma_{i})^{2}';
 for(const lang of ['markdown','quarto','latex']){
  for(const raw of ['sum i<j {} '+body,'sum\r\ni<j\r\n\r\n'+body,'sum\ni<j\n\n(;s_{j}-;s_{i})^{2}']){
   const text='$$\n'+raw+'\n$$';
   const at=text.length-3;
   const p=raw.includes('\n')?plan(text,at,lang):prepare(text,at,at,lang,'tab');
   assert.deepEqual(p,{from:3,to:text.length-3,parts:['\\sum_{i<j} '+body]});
  }
  const text='$$\n\\begin{aligned}\nujd &= a \\\\\n&= b\n\\end{aligned}\n$$';
  const at=text.indexOf('ujd')+3;
  assert.deepEqual(prepare(text,at,at,lang,'tab')?.parts,['u_{d}']);
 }
 for(const newline of ['\n','\r\n']){
  const source='$$'+newline+'chain2 a b c'+newline+'$$';
  const at=source.lastIndexOf('c')+1;
  const layout=(name,args)=>name+':'+args.join(',');
  assert.deepEqual(plan(source,at,'markdown',layout)?.parts,['chain2:a,b,c']);
  assert.equal(plan(source,at-2,'markdown',layout),undefined);
 }
 assert.equal(render(['sum','k','','ajk']),'\\sum_{k} a_{k}');
 assert.equal(apply('$sum k {} ajk|$','tab'),'$\\sum_{k} a_{k}$');
 assert.equal(render(['sum','','','x + y']),'\\sum x + y');
 assert.equal(render(['int','','1','fr','x','b']),'\\int^{1} \\frac{x}{b}');
 assert.equal(render(['fr','sum','i','','x','a + b']),'\\frac{\\sum_{i} x}{a + b}');
 assert.match(hint('fr\nsum\ni\n\n',guide),/求和项.*Enter/);
 assert.match(hint('fr\nx\nsum\ni\n\n',guide),/求和项.*Tab/);
 assert.match(hint('fr\nsum\ni\n\nx\n',guide),/分母/);
 for(const rows of [['fr','','x'],['fr','x'],['sum','i','',''],['rt','x','y'],['sum','x&y','z','x'],['fr','a','\\end{aligned}'],['sum','i','n','x%'],['rt','(x']])
  assert.equal(render(rows),undefined,rows.join(' '));
 for(const text of ['\x60$sum i {} x$\x60','sum i {} x','$$\nfr\na\nb\nc\n$$','$$\n\\text{sum i {} x}\n$$']){
  const i=text.lastIndexOf('x')+1||text.length-3;
  assert.equal(plan(text,i,'markdown'),undefined,text);
 }
});
test('reverse entry requires the exact outside boundary of closed math',()=>{
 const {reenter}=require('../../src/reforge/actions.cjs');
 for(const [text,end] of [['若 $n$',4],['\\(x\\)',3],['$$\nx\n$$',4],['\\[x\\]',3],['若 $n$ ',undefined],['\x60$x$\x60',undefined],['$x',undefined],['$x$。',undefined]])
  assert.equal(reenter(text,text.length,'markdown'),end,text);
});

test('line input preserves the prefix, unfinished siblings and edits to earlier arguments',()=>{
 const {plan,hint}=require('../../src/reforge/modules.cjs');
 const {guide}=require('../../src/reforge/status.cjs');
 for(const lang of ['markdown','quarto','latex'])for(const fence of ['$','$$']){
  const prefix=fence+'\\frac{1}{3} ';
  const t=prefix+'fr\r\nsum\r\ni'+fence;
  const p=plan(t,t.length-fence.length,lang);
  assert.equal(p.from,prefix.length);
  assert.deepEqual(p.missing,[['sum',1],['sum',2],['fr',1]]);
  assert.equal(p.parts.map(x=>x??'!').join(''),'\\frac{\\sum_{i}^{!} !}{!}');
  const source=prefix+'fr\nx+z\ny'+fence;
  const q=plan(source,source.indexOf('+'),lang);
  assert.equal(q.parts.join(''),'\\frac{x+z}{y}');
  assert.equal(q.target[0],prefix.length+q.parts[0].length);
  assert.match(hint('a=fr\nsum\ni\n',guide),/fr.*上限/);
 }
 for(const text of ['$\\text{fr\nx}$','$\\fr\nx$','$prefr\nx$','$fr\nx\nb\nc$','$fr\nx\n(unclosed$','$fr\nx\n$ and $y$']){
  const i=text.lastIndexOf('$');
  assert.equal(plan(text,i,'markdown'),undefined,text);
 }
});

test('a field-local Tab never consumes other lines, even with unfinished arguments',()=>{
 const {plan}=require('../../src/reforge/modules.cjs');
 for(const row of ['xji','a+ujd','\\sigma js','rt','fr','sum','fr x y']){
  for(const suffix of ['','\ny']){
   const {doc,editor,v}=setup();
   const prefix='$$\na=fr\n',at=prefix.length+row.length;
   doc.text=prefix+row+suffix+'\n$$';
   editor.selection={anchor:at,active:at};
   let found;
   const library={modulePlan:(t,i)=>plan(t,i,'markdown'),expand:()=>undefined,prepareFields:c=>{found=c;}};
   stage(v,'tab',undefined,undefined,undefined,library);
   assert.equal(found?.from,prefix.length,row+suffix);
   assert.equal(found.to,at);
  }
 }
});

test('table movement skips the separator and formatting preserves escaped content',()=>{
 const {at,step,format,records}=require('../../src/reforge/table.cjs');
 const text='| 甲 | B |\r\n| :--- | ---: |\r\n| x\\|y | \x60a|b\x60 |';
 const compact='A|B\n:-|:-:\n1|二';
 assert.match(format(at(compact,0,'markdown'),'format').parts[0],/:--- .*:---:/);
 const t=at(text,text.indexOf('B'),'markdown');
 const x=text.indexOf('y')+1;
 assert.equal(step(t,false).move,x);
 assert.equal(step(at(text,x,'quarto'),true).move,text.indexOf('B')+1);
 const add=step(at(text,text.indexOf('b')+2,'markdown'),false);
 assert.equal(add.parts[0],'\r\n|  |  |');
 const swap=format(t,'prev');
 assert.equal(swap.parts[0].slice(0,swap.target[0]),'|     B');
 assert.match(swap.parts[0],/a\|b.*x\\\|y/);
 assert.equal(format(t,'after').parts[0].split('\r\n')[1].split('|').length,5);
 for(const bad of ['x | y\nx | y','| a | b |\n| --- | --- |\n| x |','~~~\n'+text+'\n~~~']){
  assert.equal(at(bad,bad.indexOf('|')+1,'markdown'),undefined);
 }
 for(const data of ['a,b\n1,"2,3"','a\tb\n1\t2|3']){
  const out=format(records(data,0,data.length,'markdown'),'format');
  assert.match(out.parts[0],/2(?:,|\\\|)3/);
 }
 for(const data of ['a,b\n1','a,b\n"x,y','a,b','a,b\nx,y,z']){
  assert.equal(records(data,0,data.length,'markdown'),undefined);
 }
});
