const v=require('vscode'),assert=require('node:assert/strict');
module.exports=async function language(){
 const run=v.commands.executeCommand;
 const close=()=>run('workbench.action.revertAndCloseActiveEditor');
 const tab=()=>run('ultraSnips.tab'),next=()=>run('ultraSnips.nestedTab');
 const type=async text=>{await run('workbench.action.focusActiveEditorGroup');await run('type',{text});await run('ultraSnips.internal.waitForIdle');};
 async function open(marked){
  const d=await v.workspace.openTextDocument({language:'markdown',content:marked.replace('§','')});
  const e=await v.window.showTextDocument(d);
  const go=i=>{e.selection=new v.Selection(d.positionAt(i),d.positionAt(i));};
  go(marked.indexOf('§'));
  return {d,e,go,read:()=>d.getText(e.selection)};
 }
 {
  const {d,go}=await open('$frac x y§$ $frac {frac u v} @:again$');
  for(const c of '|>.den sqrt k2'){await type(c);}
  await tab();
  assert.ok(d.getText().startsWith('$\\frac{x}{\\sqrt{y}^{2}}$'),d.getText());
  go(d.getText().length-1);await tab();
  assert.ok(d.getText().endsWith('$\\frac{\\frac{u}{v}}{\\frac{u}{\\sqrt{v}^{2}}}$'),d.getText());
  await close();
 }
 {
  const {d}=await open('$jk§$');
  await tab();assert.equal(d.getText(),'$jk$');
  await close();
 }
 {
  const {d,read}=await open('$frac ? ?§$');
  await tab();await type('int01 frac 1 x dx');await next();
  await type('@:dt:high+1:den?');await next();
  assert.equal(read(),'t',d.getText());
  await type('z');await next();
  assert.equal(d.getText(),'$\\frac{\\int_{0}^{1} \\frac{1}{x}\\mathrm{d}x}{\\int_{0}^{2} \\frac{1}{z}\\mathrm{d}t}$');
  await close();
 }
 {
  const {d,e}=await open('$frac ?1 ?1|>.den sqrt|>k2§$');
  await tab();
  assert.equal(d.getText(),'$\\frac{}{\\sqrt{}}^{2}$');
  assert.equal(e.selections.length,2);
  await type('u');
  assert.equal(d.getText(),'$\\frac{u}{\\sqrt{u}}^{2}$');
  await close();
 }
 {
  const {d}=await open('$x+y§$');
  for(const c of '|>k2|>int dt 0 1'){await type(c);}
  await tab();
  assert.equal(d.getText(),'$\\int_{0}^{1} \\left(x+y\\right)^{2}\\mathrm{d}t$');
  await run('undo');assert.equal(d.getText(),'$x+y|>k2|>int dt 0 1$');
  await close();
 }
 {
  const {d,go}=await open('$pd f x|>:order+1§$ $pd g y|>again$ $\\frac{\\partial u}{\\partial z}$');
  await tab();
  assert.ok(d.getText().startsWith('$\\frac{\\partial^{2} f}{\\partial x^{2}}$'),d.getText());
  go(d.getText().indexOf('again')+5);await tab();
  assert.ok(d.getText().includes('$\\frac{\\partial^{2} g}{\\partial y^{2}}$'),d.getText());
  go(d.getText().length-1);await run('ultraSnips.replay');
  assert.ok(d.getText().endsWith('$\\frac{\\partial^{2} u}{\\partial z^{2}}$'),d.getText());
  await close();
 }
 {
  const pre='$$\n\\begin{aligned}\nA &= \\int_{0}^{1} x^{2}\\mathrm{d}x \\\\\nB &= ';
  const tail=' \\\\\nC &= @prev:again\n\\end{aligned}\n$$';
  const {d,go}=await open(pre+'@prev:dt:high+1§'+tail);
  await tab();
  assert.equal(d.getText(),pre+'\\int_{0}^{2} t^{2}\\mathrm{d}t'+tail);
  go(d.getText().indexOf('again')+5);await tab();
  assert.ok(d.getText().includes('C &= \\int_{0}^{3} t^{2}\\mathrm{d}t'),d.getText());
  await close();
 }
 {
  const {d}=await open('$frac {jk}ji k^j§$');
  await tab();assert.equal(d.getText(),'$\\frac{{jk}_{i}}{k^{j}}$');
  await close();
 }
 {
  const original='\\int_{0}^{1} \\sum_{k=1}^{n} \\frac{a_{k}}{t^{2}}\\mathrm{d}t';
  const pre='$$\n\\begin{aligned}\nA &= '+original+' \\\\\nB &= ',tail='\n\\end{aligned}\n$$';
  const {d,e}=await open(pre+'§'+tail);
  for(const c of '@prev:'){await type(c);}
  const list=await run('vscode.executeCompletionItemProvider',d.uri,e.selection.active);
  assert.ok(list.items.some(s=>s.label.label==='@prev:var?'),d.getText());
  for(const c of 'var?'){await type(c);}
  await tab();
  assert.deepEqual(e.selections.map(sel=>d.getText(sel)),['t','t'],d.getText());
  await type('x');
  assert.equal(d.getText(),pre+original.replace('t^{2}','x^{2}').replace('}t','}x')+tail);
  await next();
  assert.equal(d.offsetAt(e.selection.active),d.getText().length-tail.length);
  await close();
 }
 {
  const {d}=await open('$frac {int01 xk2 x} §$');
  for(const c of '@int:dt'){await type(c);}
  await tab();
  assert.equal(d.getText(),'$\\frac{\\int_{0}^{1} x^{2}\\mathrm{d}x}{\\int_{0}^{1} t^{2}\\mathrm{d}t}$');
  await close();
 }
 {
  const {d,e,read}=await open('$frac {frac x y} @frac?§$');
  await tab();assert.equal(read(),'x',d.getText());
  await type('a');await next();assert.equal(read(),'y');
  await type('b');await next();
  assert.equal(d.getText(),'$\\frac{\\frac{x}{y}}{\\frac{a}{b}}$');
  assert.equal(d.offsetAt(e.selection.active),d.getText().length-1);
  await close();
 }
 {
  const {d,read}=await open('$frac ? ?§$');
  await tab();await type('sqrt frac x y');await next();
  await type('@:den?');await next();
  assert.equal(read(),'y',d.getText());
  await type('z');await next();
  assert.equal(d.getText(),'$\\frac{\\sqrt{\\frac{x}{y}}}{\\sqrt{\\frac{x}{z}}}$');
  await close();
 }
 {
  const term=n=>'\\int_{0}^{1} \\frac{a_{'+n+'}}{t^{'+(2*n)+'}}\\mathrm{d}t';
  const pre='$$\n\\begin{aligned}\nA &= '+term(1)+' \\\\\nB &= '+term(2)+' \\\\\nC &= ',tail='\n\\end{aligned}\n$$';
  const {d,e}=await open(pre+'§'+tail);
  const list=await run('vscode.executeCompletionItemProvider',d.uri,e.selection.active);
  assert.ok(list.items.some(s=>s.label.label===term(3)),d.getText());
  await type('@next');await tab();
  assert.equal(d.getText(),pre+term(3)+tail);
  await run('undo');assert.equal(d.getText(),pre+'@next'+tail);
  await close();
  const staged=await open(pre+'frac ? ?§'+tail);
  await tab();await type('@next.den');await next();await type('@next.num');await next();
  assert.equal(staged.d.getText(),pre+'\\frac{t^{6}}{a_{3}}'+tail);
  await close();
 }
 {
  const {d}=await open('$a_{1},a_{2},@next§$');
  await tab();assert.equal(d.getText(),'$a_{1},a_{2},a_{3}$');await close();
 }
 {
  const {d}=await open('$frac {sqrt frac x yji} @den:j2§$');
  await tab();
  assert.equal(d.getText(),'$\\frac{\\sqrt{\\frac{x}{y_{i}}}}{y_{2}}$');
  await run('undo');
  assert.equal(d.getText(),'$frac {sqrt frac x yji} @den:j2$');
  await close();
 }
 {
  const {d,e}=await open('$frac ? ?§$');
  await tab();await type('sqrt frac x yji');await next();
  assert.equal(d.getText(),'$\\frac{\\sqrt{\\frac{x}{y_{i}}}}{}$');
  await type('@');
  const suggestions=await run('vscode.executeCompletionItemProvider',d.uri,e.selection.active);
  assert.ok(suggestions.items.some(s=>s.label.label==='@den'),d.getText());
  for(const c of 'den:j2'){await type(c);}
  await next();
  assert.equal(d.getText(),'$\\frac{\\sqrt{\\frac{x}{y_{i}}}}{y_{2}}$');
  await close();
 }
 {
  const {d}=await open('$\\frac{\\sqrt{\\frac{x}{y}}}{@frac:den{sqrt t}§}$');
  await tab();
  assert.equal(d.getText(),'$\\frac{\\sqrt{\\frac{x}{y}}}{\\frac{x}{\\sqrt{t}}}$');
  await close();
 }
 for(const [input,expected] of [
  ['@prev:x~y','\\sqrt{\\frac{y}{x}}'],
  ['frac @prev.den @prev.num','\\frac{y}{x}'],
  ['@prev:den{sqrt t}','\\sqrt{\\frac{x}{\\sqrt{t}}}']
 ]){
  const pre='$$\n\\begin{aligned}\nA &= \\sqrt{\\frac{x}{y}} \\\\\nB &= ',tail='\n\\end{aligned}\n$$';
  const {d}=await open(pre+input+'§'+tail);
  await tab();assert.equal(d.getText(),pre+expected+tail);
  await close();
 }
 {
  const pre='$$\n\\begin{aligned}\nA &= \\frac{x}{y} \\\\\nB &= ',tail='\n\\end{aligned}\n$$';
  const {d}=await open(pre+'frac ? ?§'+tail);
  await tab();await type('@prev.den');await next();await type('@prev.num');await next();
  assert.equal(d.getText(),pre+'\\frac{y}{x}'+tail);
  await close();
 }
 async function reshape(offset=0,action){
  const pick=run('ultraSnips.reshape');
  await new Promise(r=>setTimeout(r,300));
  for(let i=0;i<offset;i++){await run('workbench.action.quickOpenSelectNext');}
  await run('workbench.action.acceptSelectedQuickOpenItem');
  if(action!==undefined){
   await new Promise(r=>setTimeout(r,220));
   for(let i=0;i<action;i++){await run('workbench.action.quickOpenSelectNext');}
   await run('workbench.action.acceptSelectedQuickOpenItem');
  }
  await pick;
 }
 {
  const {d,e}=await open('$int01 {sqrt frac ?1 ?} ?1§$');
  await tab();
  await type('|>=|>sqrt');await next();
  assert.equal(d.getText(),'$\\int_{0}^{1} \\sqrt{\\sqrt{\\binom{}{}}}\\mathrm{d}$');
  assert.equal(e.selections.length,2);
  await type('|>-|>=');await next();
  assert.equal(d.getText(),'$\\int_{0}^{1} \\sqrt{\\frac{}{}}\\mathrm{d}$');
  await type('t');await run('jumpToNextSnippetPlaceholder');await type('n');
  assert.equal(d.getText(),'$\\int_{0}^{1} \\sqrt{\\frac{t}{n}}\\mathrm{d}t$');
  await close();
 }
 {
  const {d,e}=await open('$frac 1 ?§$');
  await tab();
  for(const ch of '|>sqrt'){await type(ch);}
  await next();
  assert.equal(d.getText(),'$\\sqrt{\\frac{1}{}}$');
  assert.equal(d.offsetAt(e.selection.active),d.getText().indexOf('{}')+1);
  await type('x');
  assert.equal(d.getText(),'$\\sqrt{\\frac{1}{x}}$');
  await close();
 }
 {
  const {d,e}=await open('$int01 {frac ?2 ?} ?2§$');
  await tab();await type('t');await run('jumpToNextSnippetPlaceholder');
  await type('|>sqrt');await next();
  assert.equal(d.getText(),'$\\int_{0}^{1} \\sqrt{\\frac{t}{}}\\mathrm{d}t$');
  assert.equal(e.selections.length,1);
  assert.equal(d.offsetAt(e.selection.active),d.getText().indexOf('{}')+1);
  await type('x');
  assert.equal(d.getText(),'$\\int_{0}^{1} \\sqrt{\\frac{t}{x}}\\mathrm{d}t$');
  await close();
 }
 {
  const {d}=await open('$z+\\sqrt{\\frac{a}{b}|>=§}+w$');
  await tab();
  assert.equal(d.getText(),'$z+\\sqrt{\\binom{a}{b}}+w$');
  await close();
 }
 {
  const {d}=await open('$frac 1 ?§$');
  await tab();
  for(const ch of '|>='){await type(ch);}
  await next();
  assert.equal(d.getText(),'$\\binom{1}{}$');
  await close();
 }
 {
  const {d}=await open('$|x|§$');
  for(const ch of '>='){await type(ch);}
  assert.equal(d.getText(),'$|x|\\ge $');
  await close();
 }
 {
  const {d,e}=await open('$int01 {frac ?2 ?} ?2§$');
  await tab();await type('t');
  const cancel=run('ultraSnips.focus');
  await new Promise(r=>setTimeout(r,250));
  await run('workbench.action.closeQuickOpen');await cancel;
  assert.equal(e.selections.length,2);
  await run('ultraSnips.focus','frac ?2');
  assert.equal(d.getText(),'$\\int_{0}^{1} \\frac{\\frac{t}{}}{t}\\mathrm{d}t$');
  assert.equal(e.selections.length,3);
  await type('y');
  assert.equal(d.getText(),'$\\int_{0}^{1} \\frac{\\frac{y}{}}{y}\\mathrm{d}y$');
  await close();
 }
 const focus=op=>run('ultraSnips.focus',op);
 {
  const {d,e}=await open('$int01 {sqrt frac ?1 ?} ?1§$');
  await tab();await focus('=|>sqrt');
  assert.equal(d.getText(),'$\\int_{0}^{1} \\sqrt{\\sqrt{\\binom{}{}}}\\mathrm{d}$');
  assert.equal(e.selections.length,2);
  await focus('-|>=');
  assert.equal(d.getText(),'$\\int_{0}^{1} \\sqrt{\\frac{}{}}\\mathrm{d}$');
  await type('t');await focus('.. -');
  assert.equal(d.getText(),'$\\int_{0}^{1} \\frac{t}{}\\mathrm{d}t$');
  assert.equal(e.selections.length,2);
  await type('u');await run('jumpToNextSnippetPlaceholder');await type('n');
  assert.equal(d.getText(),'$\\int_{0}^{1} \\frac{u}{n}\\mathrm{d}u$');
  await close();
 }
 {
  const {d,e}=await open('$z+\\sqrt{\\frac{x}{y§}}+w$');
  await focus('=|>sqrt');
  assert.equal(d.getText(),'$z+\\sqrt{\\sqrt{\\binom{x}{y}}}+w$');
  assert.equal(d.offsetAt(e.selection.active),d.getText().indexOf('}+w'));
  await focus('-');
  assert.equal(d.getText(),'$z+\\sqrt{\\binom{x}{y}}+w$');
  await run('undo');assert.equal(d.getText(),'$z+\\sqrt{\\sqrt{\\binom{x}{y}}}+w$');
  await close();
 }
 {
  const {d}=await open('$frac 1 t|>=|>sqrt§$');
  await tab();
  assert.equal(d.getText(),'$\\sqrt{\\binom{1}{t}}$');
  await close();
 }
 {
  const {d,e}=await open('$int01 {sqrt frac ?1 ?} ?1§$');
  await tab();
  assert.equal(e.selections.length,2,d.getText());
  await reshape(8,1);
  assert.equal(d.getText(),'$\\int_{0}^{1} \\sqrt{\\binom{}{}}\\mathrm{d}$');
  assert.equal(e.selections.length,2);
  await type('xy');
  assert.equal(d.getText(),'$\\int_{0}^{1} \\sqrt{\\binom{xy}{}}\\mathrm{d}xy$');
  await reshape(8,1);
  assert.equal(d.getText(),'$\\int_{0}^{1} \\sqrt{\\frac{xy}{}}\\mathrm{d}xy$');
  assert.equal(e.selections.length,2);
  await type('t');await run('jumpToNextSnippetPlaceholder');await type('n');
  assert.equal(d.getText(),'$\\int_{0}^{1} \\sqrt{\\frac{t}{n}}\\mathrm{d}t$');
  await close();
 }
 {
  const {d}=await open('$indint {frac 1 ?} t§$');
  await tab();await reshape(7);
  assert.equal(d.getText(),'$\\int_{}^{} \\frac{1}{}\\mathrm{d}t$');
  await type('0');await next();await type('1');await next();await type('x');
  assert.equal(d.getText(),'$\\int_{0}^{1} \\frac{1}{x}\\mathrm{d}t$');
  await close();
 }
 {
  const {d}=await open('$int01 {sqrt frac 1 t} t§$');
  await tab();await reshape(9,1);
  assert.equal(d.getText(),'$\\int_{0}^{1} \\sqrt{\\binom{1}{t}}\\mathrm{d}t$');
  await run('undo');
  assert.equal(d.getText(),'$\\int_{0}^{1} \\sqrt{\\frac{1}{t}}\\mathrm{d}t$');
  await close();
 }
 {
  const {d}=await open('$xji§$');
  for(const ch of '|>frac|>sqrt'){await type(ch);}
  await tab();
  assert.equal(d.getText(),'$\\sqrt{\\frac{x_{i}}{}}$');
  await close();
 }
 {
  const {d,e}=await open('$frac ? ?§$');
  await tab();await type('frac 1 ?');await next();await reshape();
  assert.equal(d.getText(),'$\\sqrt{\\frac{\\frac{1}{}}{}}$');
  assert.equal(d.offsetAt(e.selection.active),d.getText().indexOf('{}')+1);
  await type('y');await next();await type('z');
  assert.equal(d.getText(),'$\\sqrt{\\frac{\\frac{1}{y}}{z}}$');
  await close();
 }
 {
  const {d}=await open('$frac ? ?§$');
  await tab();await type('frac 1 ?');await next();await reshape(9);
  assert.equal(d.getText(),'$\\frac{\\binom{1}{}}{}$');
  await type('r');await next();await type('s');
  assert.equal(d.getText(),'$\\frac{\\binom{1}{r}}{s}$');
  await close();
 }
 {
  const {d}=await open('$frac ? ?§$');
  await tab();await type('x+1');await reshape();await type('n');
  assert.equal(d.getText(),'$\\sqrt{\\frac{x+1}{n}}$');
  await close();
 }
 {
  const {d,e}=await open('$F=frac 1 ? |> sqrt |> int01 t§$');
  await tab();
  assert.equal(d.getText(),'$F=\\int_{0}^{1} \\sqrt{\\frac{1}{}}\\mathrm{d}t$');
  assert.equal(d.offsetAt(e.selection.active),d.getText().indexOf('{}')+1);
  await type('u');await next();
  assert.equal(d.getText(),'$F=\\int_{0}^{1} \\sqrt{\\frac{1}{u}}\\mathrm{d}t$');
  await close();
 }
 {
  const {d,e}=await open('$frac 1 ?§$');
  await tab();await reshape(1);
  assert.equal(d.getText(),'$\\binom{1}{}$');
  assert.equal(d.offsetAt(e.selection.active),d.getText().indexOf('{}')+1);
  await type('k');await next();
  assert.equal(d.getText(),'$\\binom{1}{k}$');
  await close();
 }
 {
  const {d,e}=await open('$int01 {frac 1 ?} ?§$');
  await tab();await reshape();
  assert.equal(d.getText(),'$\\sqrt{\\int_{0}^{1} \\frac{1}{}\\mathrm{d}x}$');
  assert.equal(d.offsetAt(e.selection.active),d.getText().indexOf('{}')+1);
  await type('x');await next();await type('t');
  assert.equal(d.getText(),'$\\sqrt{\\int_{0}^{1} \\frac{1}{x}\\mathrm{d}t}$');
  await close();
 }
 {
  const {d}=await open('$\\frac{x}{y}§$');
  await reshape();
  assert.equal(d.getText(),'$\\sqrt{\\frac{x}{y}}$');
  await run('undo');assert.equal(d.getText(),'$\\frac{x}{y}$');
  await close();
 }
 for(const [input,expected] of [
  ['int01 frac 1 t-frac 1 u dt','\\int_{0}^{1} \\left(\\frac{1}{t}-\\frac{1}{u}\\right)\\mathrm{d}t'],
  ['iseq Aj@,@+1','A_{1,2},A_{2,3},\\ldots,A_{n,n+1}'],
  ['frac x sqrt @','\\frac{x}{\\sqrt{x}}'],
  ['int01 frac 1 t @','\\int_{0}^{1} \\frac{1}{t}\\mathrm{d}t'],
  ['int01 sumk1n frac aj@ tk2 t','\\int_{0}^{1} \\sum_{k=1}^{n} \\frac{a_{k}}{t^{2}}\\mathrm{d}t'],
  ['sumk1n frac aj@ bj@+1','\\sum_{k=1}^{n} \\frac{a_{k}}{b_{k+1}}'],
  ['iseq {frac aj@ aj@+1} n +','\\frac{a_{1}}{a_{2}}+\\frac{a_{2}}{a_{3}}+\\cdots+\\frac{a_{n}}{a_{n+1}}'],
  ['int01 frac 1 sqrt x x','\\int_{0}^{1} \\frac{1}{\\sqrt{x}}\\mathrm{d}x'],
  ['iseq {frac xj?1 yj?1} n +','\\frac{x_{1}}{y_{1}}+\\frac{x_{2}}{y_{2}}+\\cdots+\\frac{x_{n}}{y_{n}}'],
  ['pd f x+pd g y+same h z','\\frac{\\partial f}{\\partial x}+\\frac{\\partial g}{\\partial y}+\\frac{\\partial h}{\\partial z}'],
  ['iseq {T_{?,i}^{S}}','T_{1,i}^{S},T_{2,i}^{S},\\ldots,T_{n,i}^{S}'],
  ['sum k {} ajk','\\sum_{k} a_{k}'],
  ['sum {i\\in I} {} {frac 1 aji}','\\sum_{i\\in I} \\frac{1}{a_{i}}'],
  ['iseq Tk1','T^{1},T^{2},\\ldots,T^{n}'],
  ['iseq {frac 1 Tk1} m +','\\frac{1}{T^{1}}+\\frac{1}{T^{2}}+\\cdots+\\frac{1}{T^{m}}'],
  ['pd f j+pd . k','\\frac{\\partial f}{\\partial j}+\\frac{\\partial f}{\\partial k}'],
  ['sum1n aji+sum . m .','\\sum_{i=1}^{n} a_{i}+\\sum_{i=1}^{m} a_{i}'],
  ['int01 {frac 1 x} x+int . . {frac . y} y','\\int_{0}^{1} \\frac{1}{x}\\mathrm{d}x+\\int_{0}^{1} \\frac{1}{y}\\mathrm{d}y']
 ]){
  const {d,e}=await open('$'+input+'§$');
  await tab();
  assert.equal(d.getText(),'$'+expected+'$',input+' ⇒ '+d.getText());
  assert.equal(d.offsetAt(e.selection.active),d.getText().length-1,input);
  await close();
 }
 {
  const {d,e}=await open('$iseq Tk1 n ?§$');
  await tab();
  assert.equal(e.selections.length,3,d.getText());
  await type(';');
  assert.equal(d.getText(),'$T^{1};T^{2};\\ldots;T^{n}$');
  await close();
 }
 {
  const {d,e}=await open('$a_{1,j}§,a_{2,j},\\ldots,a_{n,j}$');
  await run('ultraSnips.selectMatching');
  assert.equal(e.selections.length,3,d.getText());
  await type(';');assert.equal(d.getText(),'$a_{1,j};a_{2,j};\\ldots;a_{n,j}$');
  await close();
 }
 {
  const {d,e}=await open('$\\frac{\\partial f}{\\partial x}+pd§$');
  await tab();await type('.');await next();
  assert.equal(d.getText(e.selection),'x',d.getText());
  await type('t');assert.equal(d.getText(),'$\\frac{\\partial f}{\\partial x}+\\frac{\\partial f}{\\partial t}$');
  await close();
 }
 {
  const s='$$\n\\begin{aligned}\nA &= \\int_{0}^{1} \\frac{1}{t}\\mathrm{d}t \\\\\nB &= int . . {frac . u} u§\n\\end{aligned}\n$$';
  const {d}=await open(s);await tab();
  assert.ok(d.getText().includes('B &= \\int_{0}^{1} \\frac{1}{u}\\mathrm{d}u'),d.getText());
  await close();
 }
 {
  const s='$\\frac{\\partial f}{\\partial §x}$\n$$\n\\begin{aligned}\nA &= \\int_{0}^{1} \\frac{\\partial g}{\\partial x}\\mathrm{d}t \\\\\nB &= \n\\end{aligned}\n$$';
  const {d,go,read}=await open(s);
  await run('ultraSnips.revisit');assert.equal(read(),'x');
  await type('y');await tab();
  go(d.getText().indexOf('B &= ')+5);
  const version=d.version;await run('ultraSnips.nearby');
  for(let i=0;i<20 && d.version===version;i++){
   await new Promise(resolve=>setTimeout(resolve,75));await run('acceptSelectedSuggestion');
  }
  assert.ok(d.getText().includes('B &= \\int_{0}^{1} \\frac{\\partial g}{\\partial y}\\mathrm{d}t'),d.getText());
  await close();
 }
 {
  const tex='\\int_{0}^{1} \\frac{1}{T_{m,i}^{S}}\\mathrm{d}t';
  const line=tex+'+'+tex.replace(',i',',j')+'+';
  const {d,e,read}=await open('$'+line+'same ?§$');
  await tab();assert.equal(read(),'j',d.getText());
  await type('q');assert.equal(d.getText(),'$'+line+tex.replace(',i',',q')+'$');
  await close();
 }
 {
  const {d}=await open('$$\n\\begin{aligned}\na &= \\frac{1}{x} \\\\\nb &= \\frac{1}{y} \\\\\nc &= same z§\n\\end{aligned}\n$$');
  await tab();assert.ok(d.getText().includes('c &= \\frac{1}{z}'),d.getText());
  await close();
 }
 {
  const {d,e,go}=await open('$\\frac{a}{b}$ $sqrt {use x y}§$');
  const original=d.getText();
  e.selections=['a}','b}'].map(vv=>{
   const i=original.indexOf(vv);return new v.Selection(d.positionAt(i),d.positionAt(i+1));
  });
  await run('ultraSnips.captureTemplate');go(original.length-1);
  await tab();assert.equal(d.getText(),'$\\frac{a}{b}$ $\\sqrt{\\frac{x}{y}}$');
  await run('undo');assert.equal(d.getText(),original);
  await close();
 }
 {
  const {d,e}=await open('$frac pd ?1 ?2 pd ?1 ?2§$');
  await tab();assert.equal(e.selections.length,2,d.getText());
  await type('f');await run('jumpToNextSnippetPlaceholder');
  assert.equal(e.selections.length,2,d.getText());
  await type('x');
  assert.equal(d.getText(),'$\\frac{\\frac{\\partial f}{\\partial x}}{\\frac{\\partial f}{\\partial x}}$');
  await close();
 }
 {
  const {d,e}=await open('$\\frac{1}{\\sqrt{§x}}$');
  const before=d.getText(),version=d.version;
  const wait=()=>new Promise(r=>setTimeout(r,350));
  const cancel=run('ultraSnips.editNotation');await wait();
  await run('workbench.action.closeQuickOpen');await cancel;
  assert.equal(d.version,version);
  const accept=run('ultraSnips.editNotation');await wait();
  await run('workbench.action.acceptSelectedQuickOpenItem');await accept;
  assert.equal(d.version,version);
  assert.equal(d.getText(),before);
  await close();
 }
 for(const [arg,ref,expected] of [
  ['n','@+1','\\frac{n}{n+1}'],
  ['sqrt x','@','\\frac{\\sqrt{x}}{\\sqrt{x}}'],
  ['x','sqrt @','\\frac{x}{\\sqrt{x}}']
 ]){
  const {d}=await open('$frac§$');
  await tab();await type(arg);await next();await type(ref);await next();
  assert.equal(d.getText(),'$'+expected+'$',arg+' '+ref+' → '+d.getText());
  await close();
 }
 {
  const {d}=await open('$sumk1n ?§$');
  await tab();await type('frac aj@ bj@+1');await next();
  assert.equal(d.getText(),'$\\sum_{k=1}^{n} \\frac{a_{k}}{b_{k+1}}$');
  await close();
 }
 {
  const {d}=await open('$int01§$');
  await tab();await type('f(x,y)');await next();await type('dy');await next();
  assert.equal(d.getText(),'$\\int_{0}^{1} f(x,y)\\mathrm{d}y$');
  await close();
 }
 {
  const {d}=await open('$§$');
  const input='iseq frac aj@ bj@+1 n +';
  for(const ch of input){await type(ch);}
  assert.equal(d.getText(),'$'+input+'$');
  await tab();
  assert.equal(d.getText(),'$\\frac{a_{1}}{b_{2}}+\\frac{a_{2}}{b_{3}}+\\cdots+\\frac{a_{n}}{b_{n+1}}$');
  await run('undo');assert.equal(d.getText(),'$'+input+'$');
  await close();
 }
 console.log('LANGUAGE PASS');
};
