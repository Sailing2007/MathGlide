import {focusPath,focusPlan,focusScope} from "../../core/focus";
import {layers,editLayer,supplyBounds,parentheses} from "../../core/layers";
import {changeForm,outward,withReplay} from "../../core/outward";
import {draftTarget,expandDraft,reverseInput} from "../../core/reverseInput";
import {nextReference,predictNext,seriesContinuation,patternTemplates,siblingPattern,rowPattern} from "../../core/patternInput";
import {contextualSuggestions} from "../../core/contextSuggestions";
import {nearbyTerms} from "../../core/nearby";
import {parameterRoles} from "../../snippets/parameterRoles";
import {parameterLabels} from "../../snippets/parameterLabels";
import {concisePlan,parameterGuide} from "../../core/parameterGuide";
import {expressionInput} from "../../core/expressionInput";
import {fieldTrail,scriptInput,parameterTemplates,parseParameters,parameterPath,withGroups} from "../../core/parameters";
import {notation} from "../../snippets/notation";
import * as assert from "node:assert/strict";
import {parseSnippets,matchFirstSnippet} from "../../core/snippets";
import {createLatexSuiteApi} from "../../core/nodes";
import {parseContext,scanContext} from "../../core/context";
import {catalog} from "../../core/catalog";

suite("Short math codes",()=>{
 const [data,codes]=new Function("require","module",require("../../snippets/mathsnip.js")+
  "\nreturn [module.exports,shortCodes];")(()=>createLatexSuiteApi(),{});
 const snippets=parseSnippets(data);
 const items=catalog(snippets);
 const math=scanContext("$x$",1).mode;
 const match=(before:string,automatic=false,mode=math)=>matchFirstSnippet(snippets,{before,automatic,mode});
 const templates=parameterTemplates(snippets);
 test("verify both siblings before suggesting a linked endpoint",()=>{
  const result=seriesContinuation("\\frac{a_{1}}{b_{2}}+\\frac{a_{2}}{b_{3}}+");
  assert.equal(result?.term,"\\frac{a_{i}}{b_{i+1}}");
  assert.equal(result.insert,"\\cdots+\\frac{a_{n}}{b_{n+1}}");
  assert.deepEqual(result.tabstops.map(f=>f.index[0]),[0,0,1]);
  assert.equal(seriesContinuation("T^{1},T^{2},")?.insert,"\\ldots,T^{n}");
  const matrix=seriesContinuation("A_{1,2}x_{3}+A_{2,4}x_{5}+");
  assert.equal(matrix?.term,"A_{i,2i}x_{2i+1}");
  assert.equal(matrix.next,"A_{3,6}x_{7}");
  assert.equal(matrix.insert,"\\cdots+A_{n,2n}x_{2n+1}");
  assert.deepEqual(matrix.tabstops.slice(0,-1).map(s=>matrix.insert.slice(s.from,s.to)),["n","n","n"]);
  assert.equal(seriesContinuation("A_{2,4}x_{5}+A_{3,6}x_{7}+")?.next,"A_{4,8}x_{9}");
  for(const raw of ["a_{1}+a_{3}+","a_{1}+b_{2}+","a_{1}b_{3}+a_{2}b_{2}+","a_{1},a_{2}+","a_{1}i+a_{2}i+"]){
   assert.equal(seriesContinuation(raw),undefined,raw);
  }
 });
 test("focus climbs only enclosing layers, retains cross-layer links and composes atomically",()=>{
  const p=parseParameters("int01 {sqrt frac ?1 ?} ?1",templates,notation)!;
  const path=focusPath(p,p.tabstops[0].from);
  assert.deepEqual(path.map(s=>p.insert.slice(s.from,s.to)),["\\frac{}{}","\\sqrt{\\frac{}{}}",p.insert]);
  const read=(s:string)=>focusPlan(p,path,s,templates,notation);
  assert.equal(read(".. -")?.plan.insert,"\\int_{0}^{1} \\frac{}{}\\mathrm{d}");
  const q=read("= |> sqrt")!;
  assert.equal(q.plan.insert,"\\int_{0}^{1} \\sqrt{\\sqrt{\\binom{}{}}}\\mathrm{d}");
  assert.deepEqual(q.plan.tabstops.map(s=>s.index[0]),[0,1,0,2]);
  const kept=focusPath(q.plan,q.plan.tabstops[0].from,q.focus);
  assert.deepEqual(kept[0],q.focus);
  assert.equal(focusPlan(q.plan,kept,"-|>=",templates,notation)?.plan.insert,p.insert);
  for(const op of ["-", ".. =", "...... sqrt", "sqrt|>typo", "|>", "sqrt\n"]){assert.equal(read(op),undefined,op);}
  const latex="z+\\sqrt{\\frac{x}{y}}+w";
  const span=focusScope(latex,{from:0,to:latex.length},latex.indexOf("y"))!;
  assert.equal(latex.slice(span.from,span.to),"\\sqrt{\\frac{x}{y}}");
  assert.equal(outward("frac 1 t|>=|>sqrt",templates,notation)?.insert,"\\sqrt{\\binom{1}{t}}");
 });
 test("follow the edited layer when VS Code makes a sibling mirror primary",()=>{
  const p=outward("frac aj?1 bj?1|>sqrt|>sqrt",templates,notation)!;
  const path=focusPath(p,p.tabstops[1].from);
  const q=focusPlan(p,path,"sqrt",templates,notation)!;
  const retained=focusPath(q.plan,q.plan.tabstops[0].from,q.focus);
  assert.deepEqual(retained[0],q.focus);
  const r=focusPlan(q.plan,retained,"-",templates,notation)!;
  assert.equal(r.plan.insert,p.insert);
  assert.deepEqual(r.plan.tabstops,p.tabstops);
 });
 test("late bounds and edits through a cross-layer mirror",()=>{
  const read=(s:string)=>outward(s,templates,withGroups(templates,notation));
  assert.equal(read("frac aj@ bj@+1 |> sum k1 n")?.insert,"\\sum_{k=1}^{n} \\frac{a_{k}}{b_{k+1}}");
  assert.equal(read("x |> int dt 0 {sqrt 2}")?.insert,"\\int_{0}^{\\sqrt{2}} x\\mathrm{d}t");
  assert.equal(read("x |> sum {i\\in I} {}")?.insert,"\\sum_{i\\in I} x");
  assert.equal(read("aj@ |> sum k=1 n")?.insert,"\\sum_{k=1}^{n} a_{k}");
  assert.equal(read("x |> int dt 0 1 z"),undefined);
  assert.equal(read("x |> int dt 0 1")?.insert,"\\int_{0}^{1} x\\mathrm{d}t");
  assert.equal(read("x |> int 0 1 dt")?.insert,read("x |> int dt 0 1")?.insert);
  const p=parseParameters("int01 {sqrt frac ?1 ?} ?1",templates,notation)!;
  const [inner,outer]=layers(p,p.tabstops[0].from);
  const result=editLayer(p,inner,changeForm)!;
  assert.equal(result.insert,"\\int_{0}^{1} \\sqrt{\\binom{}{}}\\mathrm{d}");
  assert.deepEqual(result.tabstops.map(s=>s.index[0]),[0,1,0,2]);
  assert.equal(editLayer(result,layers(result,result.tabstops[0].from)[0],changeForm)?.insert,p.insert);
  assert.equal(editLayer(p,outer,changeForm)?.insert,"\\int_{0}^{1} \\frac{}{}\\mathrm{d}");
 });
 test("supply only missing bounds and return from parentheses with mirrors intact",()=>{
  const p=parseParameters("indint {frac ?1 ?} ?1",templates,notation)!;
  const bounded=supplyBounds(p)!;
  assert.equal(bounded.insert,"\\int_{}^{} \\frac{}{}\\mathrm{d}");
  assert.deepEqual(bounded.tabstops.map(f=>f.index[0]),[0,1,2,3,2,4]);
  assert.equal(supplyBounds(bounded),undefined);
  const again=parentheses(parentheses(bounded)!)!;
  assert.equal(again.insert,bounded.insert);
  assert.deepEqual(again.tabstops,bounded.tabstops);
  assert.equal(supplyBounds(parseParameters("sum k {} {frac ? x}",templates,notation)!)?.insert,"\\sum_{k}^{} \\frac{}{x}");
 });
 test("build from the inside out without flattening child slots",()=>{
  const read=(s:string)=>outward(s,templates,withGroups(templates,notation));
  const nested=read("frac 1 ? |> sqrt |> int01 t");
  assert.equal(nested?.insert,"\\int_{0}^{1} \\sqrt{\\frac{1}{}}\\mathrm{d}t");
  assert.equal(nested.tabstops[0].from,nested.insert.indexOf("{}")+1);
  assert.equal(read("xji|>frac|>sqrt")?.insert,"\\sqrt{\\frac{x_{i}}{}}");
  assert.equal(read("a+b |> sum1n")?.insert,"\\sum_{i=1}^{n} \\left(a+b\\right)");
  assert.equal(read("frac aj@ bj@+1 |> sqrt |> sumk1n")?.insert,"\\sum_{k=1}^{n} \\sqrt{\\frac{a_{k}}{b_{k+1}}}");
  assert.equal(read("aj@ |> sum1n")?.insert,"\\sum_{i=1}^{n} a_{i}");
  assert.equal(read("x |> frac @")?.insert,"\\frac{x}{x}");
  const slots=read("frac ?1 ?1 |> sqrt")!;
  assert.deepEqual(slots.tabstops.map(f=>f.index[0]),[0,0,1]);
  assert.equal(changeForm(slots)?.insert,"\\frac{}{}");
  assert.equal(changeForm(read("x |> sum1n")!)?.insert,"\\prod_{i=1}^{n} x");
  assert.equal(read("x |> int")?.tabstops.length,4);
  for(const raw of ["x |>","x |> unknown","{x |> sqrt","x |> sqrt y","\\text{x} |> frac"]){assert.equal(read(raw),undefined,raw);}
 });

 const params=(s:string)=>parseParameters(s,templates,notation);
 test("resolve changes in order and reopen only the final role",()=>{
  const term="frac {int01 {frac 1 x} x} ";
  const result=params(term+"@:dt:high+1:den?")!;
  assert.equal(result.insert,"\\frac{\\int_{0}^{1} \\frac{1}{x}\\mathrm{d}x}{\\int_{0}^{2} \\frac{1}{t}\\mathrm{d}t}");
  assert.deepEqual(result.tabstops.map(f=>result.insert.slice(f.from,f.to)),["t",""]);
  assert.equal(params(term+"@:dt:high{b}:den{sqrt t}")?.insert,
   "\\frac{\\int_{0}^{1} \\frac{1}{x}\\mathrm{d}x}{\\int_{0}^{b} \\frac{1}{\\sqrt{t}}\\mathrm{d}t}");
  assert.equal(params("frac {frac xj9 y} @:sub+1:den{sqrt z}")?.insert,"\\frac{\\frac{x_{9}}{y}}{\\frac{x_{10}}{\\sqrt{z}}}");
  for(const bad of ["@:dt:high{b}:high+1","@:dt::high+1","@:dt:high-2","@:dt:low?:high+1","@:dt:again","@:dt:bad"]){
   assert.equal(params(term+bad),undefined,bad);
  }
 });
 test("derivative replay reads both orders and uses the new function and variable",()=>{
  const v=withReplay(templates,notation,[":order+1"]);
  const read=(s:string)=>outward(s,templates,v)?.insert;
  assert.equal(read("pd g y|>again"),"\\frac{\\partial^{2} g}{\\partial y^{2}}");
  assert.equal(read("pd 2 f x|>again"),"\\frac{\\partial^{3} f}{\\partial x^{3}}");
  assert.equal(read("dd 2 f x|>:order-1"),"\\frac{\\mathrm{d}f}{\\mathrm{d}x}");
  assert.equal(read("pd f(x) x|>:order+1:var{t}"),read("pd f(x) x|>:var{t}:order+1"));
  assert.equal(read("pd f(x) x|>:order+1:var{t}"),"\\frac{\\partial^{2} f(t)}{\\partial t^{2}}");
  assert.equal(parseParameters("frac {pd g y} @:again",templates,v)?.insert,
   "\\frac{\\frac{\\partial g}{\\partial y}}{\\frac{\\partial^{2} g}{\\partial y^{2}}}");
  for(const input of ["pd f x|>:order-1","frac x y|>again","\\frac{\\partial^{2} f}{\\partial x^{3}}|>again","pd f x+pd g y|>again"]){
   assert.equal(read(input),undefined,input);
  }
 });
 test("late composition finds a unique role, including an empty linked argument",()=>{
  const read=(s:string)=>outward(s,templates,notation);
  const plan=read("frac ?1 ?1|>.den sqrt k2|>.frac =")!;
  assert.equal(plan.insert,"\\binom{}{\\sqrt{}^{2}}");
  assert.deepEqual(plan.tabstops.map(f=>f.index[0]),[0,0,1]);
  assert.equal(plan.tabstops[1].from,plan.insert.indexOf("sqrt{")+5);
  assert.equal(read("frac x y|>.den sqrt|>k frac 1 ?")?.insert,"\\frac{x}{\\sqrt{y}}^{\\frac{1}{}}");
  assert.equal(read("frac aj@ bj@+1|>sqrt sum k1 n|>int dt 0 1")?.insert,
   "\\int_{0}^{1} \\sum_{k=1}^{n} \\sqrt{\\frac{a_{k}}{b_{k+1}}}\\mathrm{d}t");
  assert.equal(read("x+y|>k2")?.insert,"\\left(x+y\\right)^{2}");
  assert.equal(read("xk2|>k3")?.insert,"\\left(x^{2}\\right)^{3}");
  assert.equal(read("frac x y|>.den frac ?1|>.num k?1")?.tabstops.filter(s=>s.link===1).length,2);
  assert.equal(read("sqrt {frac x y+frac a b}|>.den sqrt"),undefined);
  assert.equal(read("frac x y|>.den typo"),undefined);
  const v=withReplay(templates,notation,[".den sqrt","k2"]);
  assert.equal(parseParameters("frac {frac a b} @:again",templates,v)?.insert,
   "\\frac{\\frac{a}{b}}{\\frac{a}{\\sqrt{b}}^{2}}");
 });
 test("literal script bases and inherited modifiers have distinct boundaries",()=>{
  assert.equal(params("frac {jk}ji k^j")?.insert,"\\frac{{jk}_{i}}{k^{j}}");
  assert.equal(params("frac j_i k^j")?.insert,"\\frac{j_{i}}{k^{j}}");
  assert.equal(params("frac jk k")?.insert,"\\frac{jk}{k}");
  assert.equal(params("frac xji jk")?.insert,"\\frac{x_{i}}{x_{k}}");
  assert.equal(params("frac xji {jk}")?.insert,"\\frac{x_{i}}{jk}");
  assert.equal(scriptInput("jk",templates,notation),undefined);
  assert.equal(scriptInput("xjk",templates,notation)?.insert,"x_{k}");
 });
 test("copy a binding without capturing another variable or rewriting its limits",()=>{
  const copy=(previous:string,edit:string)=>parseParameters("@prev:"+edit,templates,{...notation,previous});
  const term="\\int_{x}^{1} \\sum_{k=1}^{x} \\frac{a_{k}}{x^{2}}\\mathrm{d}x";
  const renamed="\\int_{x}^{1} \\sum_{k=1}^{t} \\frac{a_{k}}{t^{2}}\\mathrm{d}t";
  assert.equal(copy(term,"dt")?.insert,renamed);
  assert.equal(copy(term,"var{t}")?.insert,renamed);
  const linked=copy(term,"var?")!;
  assert.deepEqual(linked.tabstops.map(f=>[f.index[0],term.slice(f.from,f.to)]),[[0,"x"],[0,"x"],[0,"x"],[1,""]]);
  const shadow="\\int_{0}^{1} \\sum_{x=1}^{x} a_{x}\\mathrm{d}x";
  assert.equal(copy(shadow,"dt")?.insert,"\\int_{0}^{1} \\sum_{x=1}^{t} a_{x}\\mathrm{d}t");
  assert.equal(copy(term,"dk"),undefined);
  assert.equal(copy(term,"da"),undefined);
  assert.equal(copy("\\int_{0}^{1} \\mathcal{x}\\mathrm{d}x","dt"),undefined);
  assert.equal(copy("\\sum_{i=1}^{n} \\frac{a_{i}}{b_{i+1}}","var{k}")?.insert,"\\sum_{k=1}^{n} \\frac{a_{k}}{b_{k+1}}");
  assert.equal(copy("\\sum_{i=1}^{n} a_{i}","dt"),undefined);
  const derivative="\\left(\\frac{\\partial G(T,p)}{\\partial T}\\right)_{p}";
  assert.equal(copy(derivative,"var{V}")?.insert,derivative.replaceAll("T","V"));
  assert.equal(copy(derivative,"fixed{V}")?.insert,derivative.replace("T,p","T,V").replace("_{p}","_{V}"));
  assert.equal(copy(derivative,"fixed{T}"),undefined);
 });
 test("reopened copies keep filled defaults, distinct slots and a single exit",()=>{
  const copy=params("frac {frac x y} @?")!;
  assert.deepEqual(copy.tabstops.map(f=>copy.insert.slice(f.from,f.to)),["x","y",""]);
  const fields=parseParameters("@prev?",templates,{...notation,previous:"\\frac{x}{y}"})!;
  assert.deepEqual(fields.layout,{code:"frac",args:["x","y"],indices:[0,1]});
  const prefix="frac {int01 sumk1n frac aj@ tk2 dt} ";
  assert.equal(params(prefix+"@:dx")!.insert,params(prefix+"{int01 sumk1n frac aj@ xk2 dx}")!.insert);
  const linked=params(prefix+"@int:var?")!;
  assert.deepEqual(linked.tabstops.map(f=>f.index[0]),[0,0,1]);
  assert.equal(params("frac {frac x y} @:den?")?.tabstops.length,2);
  assert.equal(params("frac ? @?"),undefined);
  assert.equal(params("frac {sumk1n ajk} @var")?.insert,"\\frac{\\sum_{k=1}^{n} a_{k}}{k}");
  const bare=parseParameters("@prev?",templates,{...notation,previous:"x_i^2"})!;
  assert.equal(bare.insert,"x_{i}^{2}");
  assert.deepEqual(bare.tabstops.map(f=>bare.insert.slice(f.from,f.to)),["i","2",""]);
  assert.equal(params("frac {frac x y} {@?}")?.insert,"\\frac{\\frac{x}{y}}{@?}");
 });
 test("continue concrete nested coordinates only after replaying both examples",()=>{
  const term=(n:number)=>"\\int_{0}^{1} \\frac{a_{"+n+"}}{t^{"+(2*n)+"}}\\mathrm{d}t";
  const row={prefix:"B &= ",source:term(2),prior:term(1)};
  assert.equal(nextReference("B &= frac ",templates,row),term(3));
  assert.equal(nextReference("B &= z+",templates,row),undefined);
  assert.equal(nextReference("a_{1},a_{2},",templates), "a_{3}");
  assert.equal(predictNext(term(1),term(3)),undefined);
  assert.equal(predictNext(term(1),term(2).replace("a_","b_")),undefined);
  assert.equal(predictNext("\\text{1}","\\text{2}"),undefined);
  assert.equal(predictNext("x_{1}+x_{2}","x_{2}+x_{1}"),undefined);
  assert.equal(parseParameters("frac @next.den @next.num",templates,{...notation,next:term(3)})?.insert,"\\frac{t^{6}}{a_{3}}");
 });
 test("named objects follow a unique branch and edits only change the copy",()=>{
  for(const [input,expected] of [
   ["frac {sqrt frac x yji} @den:j2","\\frac{\\sqrt{\\frac{x}{y_{i}}}}{y_{2}}"],
   ["frac {frac x y} @frac:den{sqrt t}","\\frac{\\frac{x}{y}}{\\frac{x}{\\sqrt{t}}}"],
   ["frac {frac x y} sqrt @den","\\frac{\\frac{x}{y}}{\\sqrt{y}}"],
   ["frac {int01 {frac 1 t} t} @body","\\frac{\\int_{0}^{1} \\frac{1}{t}\\mathrm{d}t}{\\frac{1}{t}}"],
   ["frac {frac x y} @:x~y","\\frac{\\frac{x}{y}}{\\frac{y}{x}}"],
   ["frac {frac {frac x y} a} @num.den","\\frac{\\frac{\\frac{x}{y}}{a}}{y}"],
   ["frac {sumk1n x} @sum:body{a+b}","\\frac{\\sum_{k=1}^{n} x}{\\sum_{k=1}^{n} (a+b)}"],
   ["frac {pd f t} @var","\\frac{\\frac{\\partial f}{\\partial t}}{t}"],
   ["frac {frac x y} {@den}","\\frac{\\frac{x}{y}}{@den}"]
  ]){
   assert.equal(params(input)?.insert,expected,input);
  }
  for(const input of ["frac {frac a b+frac c d} @den","frac ? @den","frac {frac a b} @num:j2","frac {int01 x t} @:x~t",
   "frac {sqrt frac ? y} @den","frac {frac a b} @:a~x","frac {frac x y} @frac:den{sqrt ?}","frac a @unknown"]){
   assert.equal(params(input),undefined,input);
  }
  assert.equal(params("frac {frac x y} @frac:den{sqrt t"),undefined);
  assert.equal(params("frac {sumk1n x} @:x~n"),undefined);
  assert.equal(expressionInput("frac a+@prev",templates,notation),undefined);
  const nested="frac {int01 sumk1n frac aj@ tk2 dt} ";
  const integral="\\int_{0}^{1} \\sum_{k=1}^{n} \\frac{a_{k}}{t^{2}}\\mathrm{d}t";
  assert.equal(params(nested+"@int:den{sqrt t}")?.insert,
   "\\frac{"+integral+"}{"+integral.replace("t^{2}","\\sqrt{t}")+"}");
  assert.equal(params(nested+"@den:k3")?.insert,"\\frac{"+integral+"}{t^{3}}");
  const row={prefix:"B &\\approx ",source:"\\frac{x}{y}"};
  assert.equal(parseParameters(row.prefix+"@prev.den",templates,{...notation,row})?.insert,"y");
  assert.equal(parseParameters("B &= @prev.den",templates,{...notation,row}),undefined);
  const joined=expressionInput("frac x y+frac @prev.den @prev.num",templates,notation);
  assert.equal(joined?.insert,"\\frac{x}{y}+\\frac{y}{x}");
  assert.equal(expressionInput("frac x y+@den:j2",templates,notation),undefined);
  assert.equal(params("\\sqrt{\\frac{x}{y_{i}}}+@den:j2")?.insert,"y_{2}");
  assert.equal(params("\\frac{x}{y}+z+@den"),undefined);
 });
 test("references read completed arguments in the current scope",()=>{
  for(const [input,explicit] of [
   ["frac n @+1","frac n n+1"],
   ["frac {sqrt x} @","frac {sqrt x} {sqrt x}"],
   ["frac x sqrt @","frac x {sqrt x}"],
   ["int01 frac 1 t @","int01 {frac 1 t} t"],
   ["int01 frac 1 t-frac 1 u dt","int01 {frac 1 t-frac 1 u} t"],
   ["int01 int01 frac 1 t dt dx","int01 {int01 {frac 1 t} t} x"],
   ["sum1n limnoo aj@","sum1n {limnoo ajn}"],
   ["sumk1n Ajm,@+1","sumk1n A_{m,k+1}"],
   ["cpd G(T,p) T @","cpd G(T,p) T p"],
   ["mat2 a b @2 @1","mat2 a b b a"],
   ["sumk1n frac aj@ bj@+1","sumk1n {frac ajk bj{k+1}}"],
   ["int01 sumk1n frac aj@ tk2 t","int01 {sumk1n {frac ajk tk2}} t"],
   ["frac sum1n aji sum1n bji","frac {sum1n aji} {sum1n bji}"]
  ]){
   const result=params(input);
   assert.equal(result?.start,0,input);
   assert.equal(result?.insert,params(explicit)?.insert,input);
   assert.equal(result?.tabstops.length,0,input);
  }
  for(const input of ["frac @ x","frac ? @","frac x @2","int01 f(x,y) @","frac x @0","frac x aj@"]){
   assert.equal(params(input),undefined,input);
  }
  assert.equal(params("frac x {@}")?.insert,"\\frac{x}{@}");
  assert.equal(params("sumk1n sumj1n frac aj@ bj@+1")?.insert,"\\sum_{k=1}^{n} \\sum_{j=1}^{n} \\frac{a_{j}}{b_{j+1}}");
  assert.equal(params("iseq frac aj@ bj@+1 n +")?.insert,params("iseq {frac aj@ bj@+1} n +")?.insert);
  assert.equal(params("iseq Aj@,@+1")?.insert,"A_{1,2},A_{2,3},\\ldots,A_{n,n+1}");
  assert.equal(params("iseq {frac aj@ aj@+1} n +")?.insert,"\\frac{a_{1}}{a_{2}}+\\frac{a_{2}}{a_{3}}+\\cdots+\\frac{a_{n}}{a_{n+1}}");
  const path=(s:string)=>parameterPath(s,templates).map(f=>[f.code,f.index]);
  assert.deepEqual(path("int01 frac 1 "),[["int",2],["frac",1]]);
  assert.deepEqual(path("int01 frac 1 t "),[["int",3]]);
 });
 test("reverse only compact spellings that preserve all source",()=>{
  for(const code of ["frac 1 T-frac 1 Tjm,i","sqrt {pd f x+pd g y}","int01 {frac 1 Tjm,i} t","frac {sqrt x} {pd g t}","sum1n {frac 1 aji}","cpd G T p","frac xjikS xjikL","sqrt 3 x","Tjm,i","sum k {} ajk"]){
   const native=expandDraft(code,templates)!;
   assert.ok(native,code);
   const draft=reverseInput(native,templates);
   assert.ok(draft,native);
   assert.equal(expandDraft(draft,templates),native);
  }
  const integral=reverseInput("\\int_{0}^{1} \\frac{1}{T_{m,i}}\\mathrm{d}t",templates)!;
  assert.equal(expandDraft(integral.replace("m,i","m,j"),templates),"\\int_{0}^{1} \\frac{1}{T_{m,j}}\\mathrm{d}t");
  const text="\\frac{\\sqrt{x}}{n}";
  assert.equal(draftTarget(text,{from:0,to:text.length},{from:12,to:12},templates)?.draft,"sqrt x");
  for(const text of ["\\frac {x}{y}","\\text{a}","\\frac{x}{}","x_i","\\unknown{x}","\\frac{x}{y}%"]){
   assert.equal(reverseInput(text,templates),undefined,text);
  }
  for(const code of ["frac x","x+frac a b","frac ?1 y","frac 1 {x","mat2 a b c d"]){
   assert.equal(expandDraft(code,templates),undefined,code);
  }
 });
 test("arity can delimit nonfinal child calls without extra braces",()=>{
  for(const [flat,grouped] of [
   ["int01 frac 1 t t","int01 {frac 1 t} t"],
   ["frac pd f x pd g y","frac {pd f x} {pd g y}"],
   ["int01 frac 1 sqrt x x","int01 {frac 1 {sqrt x}} x"],
   ["mat2 frac 1 t sqrt x pd f x 0","mat2 {frac 1 t} {sqrt x} {pd f x} 0"],
   ["frac int01 frac 1 t t sqrt x","frac {int01 {frac 1 t} t} {sqrt x}"]
  ]){
   const p=params(flat)!;
   assert.equal(p?.start,0,flat);
   assert.equal(p.insert,params(grouped)?.insert,flat);
  }
 });
 test("explicit numbered holes link across parents and series",()=>{
  const p=params("frac {pd ?1 ?2} {pd ?1 ?2}")!;
  assert.deepEqual(p.tabstops.map(t=>t.index[0]),[0,1,0,1,2]);
  assert.equal(p.insert,"\\frac{\\frac{\\partial }{\\partial }}{\\frac{\\partial }{\\partial }}");
  const q=params("int01 frac 1 ?1 ?1")!;
  assert.deepEqual(q.tabstops.map(t=>t.index[0]),[0,0,1]);
  const joined=expressionInput("pd f ?1+pd g ?1",templates,notation)!;
  assert.deepEqual(joined.tabstops.map(t=>t.index[0]),[0,0,1]);
  assert.equal(params("iseq {frac xj?1 yj?1} n +")?.insert,params("iseq {frac x_{?1} y_{?1}} n +")?.insert);
  assert.equal(params("iseq {frac x_{?1} y_{?1}} n +")?.insert,["1","2","n"].map(i=>"\\frac{x_{"+i+"}}{y_{"+i+"}}").join("+").replace("+\\frac{x_{n}","+\\cdots+\\frac{x_{n}"));
  assert.equal(params("iseq {frac ?1 ?2}"),undefined);
  assert.deepEqual(params("frac aj?1,?2 bj?2,?1")?.tabstops.map(t=>t.index[0]),[0,1,1,0,2]);
  assert.deepEqual(params("frac ? ?")?.tabstops.map(t=>t.index[0]),[0,1,2]);
 });
 test("two examples and selected fields are composable calls",()=>{
  const pair="pd f x+pd g y+";
  const pattern=siblingPattern(pair,templates)!;
  assert.equal(pattern.insert,"\\frac{\\partial g}{\\partial y}");
  const run=(s:string)=>{
   const map=patternTemplates(templates,s,pattern);
   const result=expressionInput(s,map,withGroups(map,notation))??parseParameters(s,map,withGroups(map,notation));
   return result && s.slice(0,result.start)+result.insert;
  };
  assert.equal(run(pair+"same h z"),["f x","g y","h z"].map(x=>params("pd "+x)!.insert).join("+"));
  assert.equal(run("frac {use . t} {sqrt x}"),"\\frac{\\frac{\\partial g}{\\partial t}}{\\sqrt{x}}");
  assert.equal(run("iseq {T_{m,?}^{S}}"),"T_{m,1}^{S},T_{m,2}^{S},\\ldots,T_{m,n}^{S}");
  assert.equal(run("iseq {frac 1 ?} n +"),"\\frac{1}{1}+\\frac{1}{2}+\\cdots+\\frac{1}{n}");
  assert.equal(run("iseq {frac 1 T_{m,?}^{S}} n +"),"\\frac{1}{T_{m,1}^{S}}+\\frac{1}{T_{m,2}^{S}}+\\cdots+\\frac{1}{T_{m,n}^{S}}");
  assert.equal(run("iseq {use . ?}"),["1","2","\\ldots","n"].map(x=>x==="\\ldots"?x:"\\frac{\\partial g}{\\partial "+x+"}").join(","));
  assert.equal(run(pair+"frac {same h z} R"),["f x","g y"].map(x=>params("pd "+x)!.insert).join("+")+"+\\frac{"+params("pd h z")!.insert+"}{R}");
  assert.equal(run("mat2 {use a x} {use b y} 0 1"),"\\begin{bmatrix} \\frac{\\partial a}{\\partial x} & \\frac{\\partial b}{\\partial y} \\\\ 0 & 1 \\end{bmatrix}");
  const source="\\int_{0}^{1} \\frac{1}{T_{m,i}^{S}}\\mathrm{d}t";
  const second=source.replace(",i",",j");
  const prefix=source+"+"+second+"+";
  assert.equal(run(prefix+"same k"),prefix+source.replace(",i",",k"));
  assert.equal(run("int01 {frac 1 T_{m,i}^{S}} t+int01 {frac 1 T_{m,j}^{S}} t+same k"),prefix+source.replace(",i",",k"));
  assert.equal(params("iseq {frac ? ?}"),undefined);
  assert.equal(params("iseq {T_{?,?}}"),undefined);
  assert.equal(templates.has("same") || templates.has("use"),false);
  assert.equal(rowPattern(["a &= "+source+" \\\\","b &= "+second+" \\\\","&= "])?.insert,second);
  assert.equal(rowPattern(["a &= "+source+" \\\\","b &= "+second+" \\\\","&< "]),undefined);
  for(const s of ["a_{i}+a_{i}+","a_{i}+a_{j}=","a_{i}+a_{j},","a_{i}+a^{j}+","a_{i}+a_{}+","a_{i}+\\text{a_{j}}+"]){
   assert.equal(siblingPattern(s),undefined,s);
  }
 });
 test("omitted upper bounds, pending fields and literal names stay distinct",()=>{
  assert.equal(params("sum k {}")?.insert.trimEnd(),"\\sum_{k}");
  assert.equal(params("sum {i\\in I} {} {frac 1 aji}")?.insert,"\\sum_{i\\in I} \\frac{1}{a_{i}}");
  assert.equal(params("prod j {} xjj")?.insert,"\\prod_{j} x_{j}");
  assert.equal(params("sum k {} ?")?.tabstops.length,2);
  assert.equal(params("sum k ?")?.tabstops.length,2);
  assert.equal(params("sum k")?.insert.trimEnd(),"\\sum_{k}^{n}");
  assert.equal(params("frac j k")?.insert,"\\frac{j}{k}");
  assert.equal(params("frac {jk} T")?.insert,"\\frac{jk}{T}");
  assert.equal(params("frac {{xji}} k")?.insert,"\\frac{{xji}}{k}");
  assert.equal(params("frac {} x"),undefined);
 });
 test("explicit inheritance composes across terms and nested fields",()=>{
  const expand=(s:string)=>{
   const p=expressionInput(s,templates,withGroups(templates,notation));
   return p && s.slice(0,p.start)+p.insert;
  };
  const input="int01 {frac 1 t} t+int . . {frac . u} u+int . . {frac . v} v";
  assert.equal(expand(input),["t","u","v"].map(x=>"\\int_{0}^{1} \\frac{1}{"+x+"}\\mathrm{d}"+x).join("+"));
  const partial=expressionInput("int01 {frac 1 t} t+int . . {frac . ?} .",templates,notation)!;
  assert.equal(partial.tabstops.length,2);
  assert.equal(partial.insert.slice(partial.tabstops[0].from-1,partial.tabstops[0].to+1),"{}");
  assert.equal(expand("sum1n {frac 1 aji}+sum . m {frac . bji}"),"\\sum_{i=1}^{n} \\frac{1}{a_{i}}+\\sum_{i=1}^{m} \\frac{1}{b_{i}}");
  assert.equal(expand("sum k {} ajk+sum . . bjk"),"\\sum_{k} a_{k}+\\sum_{k} b_{k}");
  assert.equal(expand("pd f j+pd . k"),"\\frac{\\partial f}{\\partial j}+\\frac{\\partial f}{\\partial k}");
  assert.ok(expand("cpd G T p+cpd H . .")?.endsWith("\\left(\\frac{\\partial H}{\\partial T}\\right)_{p}"));
  assert.equal(params("frac 1 2.5")?.insert,"\\frac{1}{2.5}");
  for(const s of ["pd . x","pd f x+frac . n","pd f x+z+pd . k","int01 f t+int . . {frac . n} ."]){
   assert.equal(expand(s),undefined,s);
  }
  const hint=parameterGuide(parameterPath("int01 f t+int . . ? .",templates))!;
  assert.deepEqual(hint.filled,["…","↳1","□"]);
  assert.equal(hint.active,"t");
  assert.equal(hint.holes,1);
  assert.equal(parameterGuide(parameterPath("pd .",templates))?.active,"×");
 });
 test("series compile the first expression once and only expose requested punctuation",()=>{
  assert.equal(params("iseq Tk1")?.insert,"T^{1},T^{2},\\ldots,T^{n}");
  assert.equal(params("iseq {Tjm,i kS} n +")?.insert,"T_{m,1}^{S}+T_{m,2}^{S}+\\cdots+T_{m,n}^{S}");
  assert.equal(params("iseq {frac 1 Tk1} m +")?.tabstops.length,0);
  const linked=params("iseq Tk1 n ?")!;
  assert.deepEqual(linked.tabstops.map(f=>f.index[0]),[0,0,0,1]);
  assert.equal(params("iseq xji n arbitrary"),undefined);
 });
 test("thermodynamic indices stay together next to native LaTeX",()=>{
  const p=params("RT log e frac {xji kS} {xji kL}");
  assert.equal(p?.start,3);
  assert.equal(p?.insert,"\\ln \\frac{x_{i}^{S}}{x_{i}^{L}}");
  assert.equal(params("frac 1 Tjm,i")?.insert,"\\frac{1}{T_{m,i}}");
  assert.equal(params("frac {\\Delta_{fus}Hjm,i k*} R")?.insert,"\\frac{\\Delta_{fus}H_{m,i}^{*}}{R}");
 });
 test("one explicit pass composes mixed terms without splitting argument arithmetic",()=>{
  const expand=(s:string)=>{
   const p=expressionInput(s,templates,withGroups(templates,notation));
   return p && s.slice(0,p.start)+p.insert;
  };
  const left="\\ln \\frac{x_{i}^{S}}{x_{i}^{L}}";
  const right="\\frac{\\Delta_{fus}H_{m,i}^{*}}{R}(\\frac{1}{T}-\\frac{1}{T_{m,i}})";
  assert.equal(expand("RT log e frac xjikS kL=frac {\\Delta jfus Hjm,i k*} R(frac 1 T-frac 1 Tjm,i)"),"RT "+left+"="+right);
  assert.equal(expand("\\ln \\frac{xji kS}{xji kL}=frac {\\Delta_{fus}Hjm,i k*} R(frac 1 T-frac 1 Tjm,i)"),left+"="+right);
  assert.equal(expand("x=frac 1 T-1+frac 1 T"),"x=\\frac{1}{T-1}+\\frac{1}{T}");
  assert.equal(expand("e^{frac 1 T - frac 1 Tjm,i}"),"e^{\\frac{1}{T} - \\frac{1}{T_{m,i}}}");
  for(const s of ["x=\\text{xji}","x=\\operatorname{xji}","x=\\foo{xji}","x=frac {xji","xji&=frac a b","xji+%","x".repeat(512)+"=frac a b"]){
   assert.equal(expand(s),undefined,s);
  }
  assert.equal(params("frac xjikS jk")?.insert,"\\frac{x_{i}^{S}}{x_{k}^{S}}");
  assert.equal(params("frac xjikS {kL}")?.insert,"\\frac{x_{i}^{S}}{kL}");
  assert.equal(params("frac xji kL"),undefined);
 });
 test("field ancestry and ownership survive composite arguments and grid exits",()=>{
  const row=params("mat2 {int01 {frac ? n-frac 1 m} t} ? {sum1n aji} 1")!;
  assert.ok(row.insert.includes("\\left(\\frac{}{n}-\\frac{1}{m}\\right)\\mathrm{d}t"));
  assert.deepEqual(fieldTrail(row.layout!,0),[{code:"mat2",index:0},{code:"int",index:2},{code:"frac",index:0}]);
  assert.deepEqual(fieldTrail(row.layout!,1),[{code:"mat2",index:1}]);
  const cases=params("cases2 {sum1n {frac ? n+frac ? m}} x>0 0 {x\\le0}")!;
  assert.deepEqual(fieldTrail(cases.layout!,1).map(f=>f.code),["cases2","sum","frac"]);
  assert.equal(cases.tabstops.length,3);
  const typed=parameterPath("mat2 {int01 {frac 1 n-frac 1 ",templates);
  assert.deepEqual(typed.map(f=>[f.code,f.index]),[["mat2",0],["int",2],["frac",1]]);
  const one=params("mat2 {int01 {frac ? n} t} b c d")!;
  assert.deepEqual(fieldTrail(one.layout!,0).map(f=>f.code),["mat2","int","frac"]);
  const joined=expressionInput("frac ? n+frac ? m",templates,notation)!;
  assert.deepEqual(joined.tabstops.map(t=>t.index[0]),[0,1,2]);
  assert.deepEqual(joined.layout?.owners?.map(o=>o.index),[0,0]);
 });
 test("a compact guide distinguishes prior blanks from future slots and follows the active term",()=>{
  const guide=(s:string)=>parameterGuide(parameterPath(s,templates))!;
  const nested=guide("mat2 {int01 {frac ? ");
  assert.deepEqual(nested.next,[{code:"int",index:3},{code:"mat2",index:1}]);
  assert.equal(nested.holes,1);
  assert.equal(guide("mat2 {int01 {frac ? n-frac 1 ").holes,1);
  assert.equal(guide("frac ? x=frac ? ").holes,2);
  assert.equal(guide("frac ??").holes,1);
  assert.equal(nested.remaining,4);
  assert.equal(guide("mat2 {int01 {frac ? n} t} ? {sum1n aji} ").holes,2);
  const s="log e frac xjikS kL=frac {\\Delta_{fus}Hjm,i k*} R(frac 1 T-frac 1 Tjm,i";
  assert.equal(guide(s).active,"T_{m,i}");
  assert.deepEqual(guide(s).filled,["1"]);
  const ready=expressionInput(s+")",templates,withGroups(templates,notation))!;
  assert.equal(concisePlan(ready.insert),"ln frac{x_i^S}{x_i^L}=frac{Δ_{fus}H_{m,i}^*}{R}(frac{1}{T}-frac{1}{T_{m,i}})");
  assert.equal(concisePlan("x".repeat(513)),undefined);
  assert.equal(concisePlan("\\text{a long literal text argument}"),undefined);
 });
 test("script inheritance uses only a known sibling with the same script",()=>{
  const s="mat2 xj1kS kL j2 kL";
  const guide=parameterGuide(parameterPath(s,templates))!;
  assert.deepEqual(guide.filled,["…","x_1^L","x_2^S"]);
  assert.equal(guide.active,"x_2^L");
  assert.equal(guide.inherited,true);
  assert.equal(params(s)?.insert,"\\begin{bmatrix} x_{1}^{S} & x_{1}^{L} \\\\ x_{2}^{S} & x_{2}^{L} \\end{bmatrix}");
  assert.equal(params("cases2 xjikS k>0 kL {k\\le0}")?.insert,"\\begin{cases} x_{i}^{S} & k>0 \\\\ x_{i}^{L} & k\\le0 \\end{cases}");
  assert.equal(params("frac xjikS jm,i")?.insert,"\\frac{x_{i}^{S}}{x_{m,i}^{S}}");
  assert.equal(params("mat2 xji {jj} {jk} {jl}")?.insert,"\\begin{bmatrix} x_{i} & jj \\\\ jk & jl \\end{bmatrix}");
  for(const raw of ["mat2 xji kL","mat2 ? jj","cases2 xji jj","frac {a+b} kL"]){
   assert.equal(params(raw),undefined,raw);
  }
 });
 test("grid calls preserve row order, dimensions and the stops of nested cells",()=>{
  assert.equal(params("mat2x3 1 2 3 4 5 6")?.insert,"\\begin{bmatrix} 1 & 2 & 3 \\\\ 4 & 5 & 6 \\end{bmatrix}");
  const large=params("mat9 "+"1 ".repeat(80)+"1");
  assert.equal(large?.tabstops.length,0);
  assert.equal(large?.insert.match(/1/g)?.length,81);
  const p=params("mat2 {int01 {sqrt ?}} ? {sum1n aji} 1")!;
  assert.deepEqual(p.layout?.owners?.map(s=>s.layout.code),["sqrt","int","mat2"]);
  assert.deepEqual(parameterPath("mat2 a {int01 ",templates).map(f=>[f.code,f.index]),[["mat2",1],["int",2]]);
  assert.equal(params("frac {det2 a b c d} n")?.insert,"\\frac{\\begin{vmatrix} a & b \\\\ c & d \\end{vmatrix}}{n}");
  for(const raw of ["det2x3 a","mat0 a","mat2x2 a","mat1 a b","mat2 a & b","mat2 a \\\\ b"]){
   assert.equal(params(raw),undefined,raw);
  }
 });
 test("script groups keep editable children without leaking internal references",()=>{
  for(const raw of ["ek{frac ? ?}","xj{frac ? ?} k{frac ? ?}","ek{frac ? ?} bar"]){
   const p=scriptInput(raw,templates,notation)!;
   assert.ok(p.insert.includes("\\frac{}{}"),raw);
   assert.doesNotMatch(p.insert,/[\uE000-\uE0FF]/);
   assert.equal(p.safe,false);
   assert.equal(p.tabstops.length,raw.startsWith("x")?5:3);
   for(const f of p.tabstops.slice(0,-1)){assert.equal(p.insert.slice(f.from-1,f.to+1),"{}");}
  }
  assert.equal(params("frac ek{frac ? ?} n")?.insert,"\\frac{e^{\\frac{}{}}}{n}");
 });
 test("nested products, sums, integrals and mixed TeX expand in one pass",()=>{
  const parse=(s:string)=>parseParameters(s,templates,withGroups(templates,notation));
  for(const [raw,tex] of [
   ["limnoo sumk1n {frac 1 n}{int01 {frac ek{-k xk2} {sqrt {1+xk2}}} x}",
    "\\lim_{n\\to \\infty} \\sum_{k=1}^{n} \\frac{1}{n}\\int_{0}^{1} \\frac{e^{-k x^{2}}}{\\sqrt{1+x^{2}}}\\mathrm{d}x"],
   ["frac {int01 {frac 1 {sqrt {1+tk2}}} t} {sum1n aji}",
    "\\frac{\\int_{0}^{1} \\frac{1}{\\sqrt{1+t^{2}}}\\mathrm{d}t}{\\sum_{i=1}^{n} a_{i}}"],
   ["frac {pd f(t) t}+{pd g(t) t} {sqrt {\\alpha+tk2}}",
    "\\frac{\\frac{\\partial f(t)}{\\partial t}+\\frac{\\partial g(t)}{\\partial t}}{\\sqrt{\\alpha+t^{2}}}"],
   ["cpd {int 0 T {frac {pd f(t,V) V} {sqrt {1+tk2}}} t} T V",
    "\\left(\\frac{\\partial \\int_{0}^{T} \\frac{\\frac{\\partial f(t,V)}{\\partial V}}{\\sqrt{1+t^{2}}}\\mathrm{d}t}{\\partial T}\\right)_{V}"],
   ["limnoo prodk1n frac {1+xjk} {sqrt {1+xjk k2}}",
    "\\lim_{n\\to \\infty} \\prod_{k=1}^{n} \\frac{1+x_{k}}{\\sqrt{1+x_{k}^{2}}}"],
   ["frac {sum1n binom n i} {sum1n {binom n i}{binom m i}}",
    "\\frac{\\sum_{i=1}^{n} \\binom{n}{i}}{\\sum_{i=1}^{n} \\binom{n}{i}\\binom{m}{i}}"],
   ["int01 {frac ek{frac 1 x} {sqrt {1+xk2}}} x",
    "\\int_{0}^{1} \\frac{e^{\\frac{1}{x}}}{\\sqrt{1+x^{2}}}\\mathrm{d}x"],
   ["sqrt norm sqrt norm sqrt frac x y","\\sqrt{\\left\\lVert \\sqrt{\\left\\lVert \\sqrt{\\frac{x}{y}}\\right\\rVert}\\right\\rVert}"]
  ]){
   const result=parse(raw);
   assert.equal(result?.start,0,raw);
   assert.equal(result?.insert,tex,raw);
   assert.equal(result?.tabstops.length,0);
  }
  assert.equal(parse("frac {\\text{a xk2}} b")?.insert,"\\frac{\\text{a xk2}}{b}");
  assert.equal(parse("frac {sqrt ?} {int01")?.start,undefined);
 });
 test("sibling templates own independent fields and share one exit",()=>{
  const p=params("frac {int01} {sqrt}")!;
  assert.deepEqual(p.layout?.owners?.map(o=>[o.layout.code,o.index]),[["int",2],["int",3],["sqrt",0]]);
  assert.deepEqual(p.tabstops.map(t=>p.insert.slice(t.from,t.to)),["","x","",""]);
  assert.equal(p.safe,false);
  const pair=params("frac {pd f(u)} {pd g(t)}")!;
  assert.deepEqual(pair.tabstops.map(t=>pair.insert.slice(t.from,t.to)),["u","t",""]);
  assert.deepEqual(parameterPath("limnoo sumk1n {frac 1 n}{int01 {frac a ",templates).map(f=>[f.code,f.index]),
   [["lim",2],["sum",2],["int",2],["frac",1]]);
  assert.equal(params("frac {x}{y} b"),undefined);
  assert.equal(params("limnoo sum1n ?")?.tabstops.length,2);
  assert.deepEqual(parameterPath("frac {int01 f(t) ",templates).map(f=>[f.code,f.index]),[["frac",0],["int",3]]);
 });
 test("semantic rules refer to earlier slots of the resolved template",()=>{
  for(const [slot,rule] of parameterRoles){
   const [code,index]=slot.split(".");
   assert.ok(parameterLabels.get(code)?.[Number(index)],slot);
   for(const prior of [rule.source,rule.exclude]){
    if(prior!==undefined){assert.ok(prior<Number(index),slot);}
   }
  }
 });
 test("inferred values stay selected and never consume explicit slots",()=>{
  for(const [input,expected,field] of [
   ["int01 tk2","\\int_{0}^{1} t^{2}\\mathrm{d}t","t"],
   ["indint f(u)","\\int f(u)\\mathrm{d}u","u"],
   ["pd 2 F(t)","\\frac{\\partial^{2} F(t)}{\\partial t^{2}}","t"],
   ["dd g(\\theta)","\\frac{\\mathrm{d}g(\\theta)}{\\mathrm{d}\\theta}","\\theta"],
   ["sum1n binom n","\\sum_{i=1}^{n} \\binom{n}{i}","i"],
   ["sum1n binom n ?","\\sum_{i=1}^{n} \\binom{n}{k}","k"],
   ["int01 tk2 ?","\\int_{0}^{1} t^{2}\\mathrm{d}x","x"],
   ["int01 f(t,u)","\\int_{0}^{1} f(t,u)\\mathrm{d}x","x"],
   ["pd y","\\frac{\\partial y}{\\partial x}","x"]
  ]){
   const result=params(input)!;
   assert.equal(result.insert,expected,input);
   assert.equal(result.safe,false,input);
   assert.deepEqual(result.tabstops.map(p=>result.insert.slice(p.from,p.to)),[field,""],input);
  }
  for(const [input,expected] of [["cpd G(T,V) T","V"],["mpd f(u,v) v","u"],["cpd G(T,V) x","p"],["cpd G(T,V) T ?","p"]]){
   const result=params(input)!;
   assert.equal(result.insert.slice(result.tabstops[0].from,result.tabstops[0].to),expected,input);
  }
  const linked=params("evald f(t)")!;
  assert.deepEqual(linked.tabstops.map(p=>linked.insert.slice(p.from,p.to)),["t","t","a",""]);
  assert.deepEqual(linked.tabstops[0].index,linked.tabstops[1].index);
  assert.equal(params("int01 tk2 z")!.insert,"\\int_{0}^{1} t^{2}\\mathrm{d}z");
  assert.equal(params("int01 tk2 z")!.safe,true);
  assert.equal(parseParameters("int01 tk2",templates,{...notation,contextual:false})!.insert,"\\int_{0}^{1} t^{2}\\mathrm{d}x");
 });
 test("preset, skipped and nested fields retain their original argument roles",()=>{
  assert.deepEqual(params("int01 ? ?")?.layout?.indices,[2,3]);
  assert.deepEqual(params("pd 2 ")?.layout?.indices,[1,2]);
  const nested=params("sumk1n binom ")?.layout;
  assert.equal(nested?.code,"binom");
  assert.equal(nested?.parent?.args[0],"k=1");
  assert.equal(params("\\sum_{j=1}^{n} binom n")?.insert,"\\binom{n}{j}");
  assert.equal(params("\\sum_{j=1}^{n} + binom n")?.insert,"\\binom{n}{k}");
 });
 test("suggestions follow the active role and nearby math only",()=>{
  function choices(value:string,prior="",manual=true){
   const source=prior+"$"+value+"$",p=source.length-1,ctx=parseContext(source);
   const {start}=nearbyTerms(source,p,ctx.at);
   return contextualSuggestions(source,ctx.at(p),source.slice(start,p),templates,ctx.at,manual)?.items;
  }
  assert.deepEqual(choices("int01 {frac 1 T} "),["T"]);
  assert.deepEqual(choices("int01 {frac 1 T-frac 1 U} "),["T","U"]);
  assert.equal(choices("int01 {frac ? n} "),undefined);
  assert.equal(choices("int01 {frac 1} "),undefined);
  assert.deepEqual(choices("int01 f(t,u) "),["t","u"]);
  assert.deepEqual(choices("pd F(x_{i}) "),["x_{i}"]);
  assert.deepEqual(choices("cpd G(T,p) T "),["p"]);
  assert.deepEqual(choices("mpd f(u,v) v "),["u"]);
  assert.deepEqual(choices("limnoo sum1n binom n "),["i"]);
  assert.deepEqual(choices("sumk1n a"),["a_{k}"]);
  assert.deepEqual(choices("\\prod_{j=1}^{n} b_","",false),["b_{j}"]);
  assert.deepEqual(choices("limnoo a"),["a_{n}"]);
  assert.deepEqual(choices("lim t ","$\\lim_{t\\to \\infty}$ $\\lim_{u\\to 0}$ "),["\\infty"]);
  assert.deepEqual(choices("sum k1 ","$\\sum_{k=1}^{m}+\\sum_{i=1}^{n}$ "),["m"]);
  const history="f(q) `$f(z)$` $f(t)+g(x)+\\text{f(y)}$ ";
  assert.deepEqual(choices("pd f ","$f(t)+f(t)+f(u)$"),["t","u"]);
  assert.deepEqual(choices("f(u)+pd f ","$f(t)+f(t)$"),["u","t"]);
  assert.deepEqual(choices("cpd G T ","$G(T,p)$"),["p"]);
  assert.deepEqual(choices("pd f ",history),["t"]);
  assert.deepEqual(choices("int01 ",history),["g(x)","f(t)"]);
  assert.equal(choices("pd f ","$f(t)$"+" ".repeat(4100)),undefined);
  assert.equal(choices("pd f ","$f(t)$",false),undefined);
  assert.equal(choices("int01 {\\text{hello}} "),undefined);
  assert.equal(choices("sum1n a+b_"),undefined);
  assert.equal(choices("limnoo a","",false),undefined);
 });
 test("parameter guides follow every template, preset, nested group and exit",()=>{
  const path=(s:string)=>parameterPath(s,templates).map(x=>x.code+"."+parameterLabels.get(x.code)?.[x.index]);
  for(const [name,t] of templates){
   const names=parameterLabels.get(name)!;
   assert.equal(names.length,t.count+Number(t.kind==="index" || t.kind==="limit"),name);
   names.forEach((label,i)=>assert.deepEqual(path(name+" "+"? ".repeat(i)),[name+"."+label],name));
  }
  for(const [input,want] of [
   ["log ","log.底数"],["log e ","log.真数"],["int01 ","int.被积函数"],["int01 ? ","int.变量"],["int {a ji + 1} {b k2 - ","int.上限"],
   ["sum k 0 ","sum.上限"],["pd 3 ","pdn.函数"],["limnoo sum1n binom n ","lim.表达式 sum.通项 binom.下项"],
   ["int 0 {sum 1 {binom n ","int.上限 sum.上限 binom.下项"],
   ["int 0 {sum 1 {binom n i} ","int.上限 sum.通项"],
   ["int 0 {sum 1 {binom n i} aji} ","int.被积函数"],
   ["int 0 1 f x ",""],["\\int ",""],["print ",""],["sum 1  ",""],["int 0 } ",""]
  ]){assert.equal(path(input).join(" "),want,input);}
 });
 test("boundaries accept complex terms and keep grouped TeX intact",()=>{
  for(const [input,want] of [
   ["log e {x+1}","\\ln \\left(x+1\\right)"],["log 10 xj{i+1}","\\lg x_{i+1}"],
   ["sum {i=m+1} {n k2 + 1} aji","\\sum_{i=m+1}^{n^{2} + 1} a_{i}"],
   ["int {a ji + 1} {b k2 - 1} t t","\\int_{a_{i} + 1}^{b^{2} - 1} t\\mathrm{d}t"],
   ["int {\\frac{1}{n}} {\\sqrt{n+1}} f(t) t","\\int_{\\frac{1}{n}}^{\\sqrt{n+1}} f(t)\\mathrm{d}t"],
   ["int 0 {sum 1 n {binom n i}} t t","\\int_{0}^{\\sum_{i=1}^{n} \\binom{n}{i}} t\\mathrm{d}t"],
  ]){assert.equal(params(input)?.insert,want,input);}
  for(const [input,active] of [["log e ","x"],["log 10 ?","x"],["int ","a"],["int 0 ","b"],["sum1n binom ","n"]]){
   const result=params(input)!;
   assert.equal(result.insert.slice(result.tabstops[0].from,result.tabstops[0].to),active,input);
  }
 });
 test("parameter binding preserves every linked reference and leaves only skipped fields",()=>{
  assert.ok(templates.size>60);
  for(const [name,t] of templates){
   const keys=Array.from({length:t.count},(_,i)=>"abcde"[i]);
   for(let gap=-1;gap<t.count;gap++){
    const input=name+" "+keys.map((k,i)=>i===gap?"?":k).join(" ");
    const result=params(input);
    assert.equal(result?.start,0,input);
    let expected=t.insert;
    for(const {index:[id],from,to} of [...t.tabstops].reverse()){
     if(id!==gap && id<t.count){expected=expected.slice(0,from)+keys[id]+expected.slice(to);}
    }
    assert.equal(result?.insert,expected,input);
    const stops=result!.tabstops;
    assert.equal(stops.length,gap<0?0:t.tabstops.filter(x=>x.index[0]===gap).length+1,input);
    assert.equal(result?.safe,gap<0,input);
    if(gap>=0){
     assert.equal(stops.at(-1)?.from,expected.length,input);
     assert.ok(stops.slice(0,-1).every(x=>x.index[0]===0),input);
    }
   }
  }
 });
 test("search migrations have no standalone, compact or parameter trigger",()=>{
  const retired=items.filter(e=>e.redirect);
  assert.ok(retired.length>=18);
  for(const {label} of retired){
   assert.equal(match(label),null,label);
   assert.equal(match(label,true),null,label);
   assert.equal(templates.has(label),false,label);
   assert.deepEqual(parameterPath(label+" ",templates),[],label);
   for(const suffix of [" "," x"," x y"," 2 f x"]){assert.equal(params(label+suffix),undefined,label);}
  }
  for(const [keys,expected] of [
   ["norm x p","\\left\\lVert x\\right\\rVert_{p}"],["sqrt 3 x","\\sqrt[3]{x}"],
   ["ev X Y","\\operatorname{E}\\left[X\\mid Y\\right]"],["prob A B","\\Pr\\left(A\\mid B\\right)"],
   ["set x {x>0}","\\left\\{x\\mid x>0\\right\\}"],["part x","\\partial x"],["dif t","\\mathrm{d}t"],
   ["lim x a+","\\lim_{x\\to a^{+}} "],["dd n y t","\\frac{\\mathrm{d}^{n}y}{\\mathrm{d}t^{n}}"],
   ["pd2fx","\\frac{\\partial^{2} f}{\\partial x^{2}}"],["int 0 1 {sqrt 3 x} x","\\int_{0}^{1} \\sqrt[3]{x}\\mathrm{d}x"]
  ]){assert.equal(params(keys)?.insert,expected,keys);}
  assert.equal(params("pd ? f x")?.tabstops.length,3);
  for(const keys of ["prob ??","pd ???","iint D ?? y","log ??","int ?? f x"]){
   assert.deepEqual(params(keys)?.tabstops,params(keys.replace(/\?{2,}/g,s=>s.split("").join(" ")))?.tabstops,keys);
  }
  assert.equal(params("prob ??")?.tabstops.length,3);
  assert.equal(params("lim x {a+b}+")?.insert,"\\lim_{x\\to \\left(a+b\\right)^{+}} ");
  assert.equal(params("lim ? ?-")?.tabstops.length,3);
 });
 test("a recognized final call consumes the remaining arguments and keeps its fields",()=>{
  for(const [short,grouped] of [
   ["sqrt sum1n aji","sqrt {sum1n aji}"],
   ["sqrt 3 sum1n aji","sqrt 3 {sum1n aji}"],
   ["norm sqrt pd f(u)","norm {sqrt {pd f(u)}}"],
   ["log 2 sqrt tk2","log 2 {sqrt tk2}"],
   ["int01 {norm sqrt tk2} t","int01 {norm {sqrt tk2}} t"]
  ]){
   const a=params(short)!,b=params(grouped)!;
   assert.equal(a.start,0,short);
   assert.equal(a.insert,b.insert,short);
   assert.deepEqual(a.tabstops,b.tabstops,short);
  }
  assert.deepEqual(parameterPath("norm sqrt pd f(u) ",templates).map(f=>[f.code,f.index]),[["norm",0],["sqrt",0],["pd",1]]);
  assert.equal(params("sqrt pd f(u) t junk"),undefined);
  assert.equal(params("sqrt unknown x"),undefined);
  assert.equal(params("sqrt 3 x")?.insert,"\\sqrt[3]{x}");
  assert.equal(params("int01 pd f(u) u")?.start,6);
 });
 test("compose parameterized templates without consuming unrelated text",()=>{
  for(const [keys,expected] of [
   ["sum1n binom n i","\\sum_{i=1}^{n} \\binom{n}{i}"],
   ["sum 1 n {binom n i}","\\sum_{i=1}^{n} \\binom{n}{i}"],
   ["sum k 0 oo ajk","\\sum_{k=0}^{\\infty} a_{k}"],
   ["prod i0 n aji k2","\\prod_{i=0}^{n} a_{i}^{2}"],
   ["limnoo sum1n aji","\\lim_{n\\to \\infty} \\sum_{i=1}^{n} a_{i}"],
   ["int -oo oo {pd f t} t","\\int_{-\\infty}^{\\infty} \\frac{\\partial f}{\\partial t}\\mathrm{d}t"],
   ["pd3fx","\\frac{\\partial^{3} f}{\\partial x^{3}}"],
   ["dd 12 y t","\\frac{\\mathrm{d}^{12}y}{\\mathrm{d}t^{12}}"],
   ["lim x 0-","\\lim_{x\\to 0^{-}} "],
   ["pd 2 f xji","\\frac{\\partial^{2} f}{\\partial x_{i}^{2}}"],
   ["sum1n pd2fx","\\sum_{i=1}^{n} \\frac{\\partial^{2} f}{\\partial x^{2}}"],
   ["fint 0 oo f t","\\int_{0}^{\\infty} f(t)\\mathrm{d}t"]
  ]){
   const hit=params("A+"+keys);
   assert.equal(hit?.start,2,keys);
   assert.equal(hit?.insert,expected,keys);
   assert.equal(hit?.tabstops.length,0,keys);
  }
  const open=params("sum 1 n xji{jk}");
  assert.equal(open?.missing,0);
  assert.equal(open?.safe,true);
  assert.equal(open?.dots[0].offset,11);
  for(const raw of ["sum1n ddel","sum1n ddot","\\pd f x","otherpd f x","pd f x t","pd f  x","pd {f x","int 0 1 {a+b","\\sum 1 n","x.pd f x"]){
   assert.equal(params(raw),undefined,raw);
  }
 });
 test("short names are unique and retired triggers stay inactive",()=>{
  const labels=new Set(items.map(e=>e.label));
  for(const old of ["card","avg","surfaceint","anticomm","sim",...codes.keys()]){
   assert.equal(match(old),null,old);
   assert.ok(!labels.has(old),old);
  }
  for(const [long,short] of codes){
   assert.ok(short.length<long.length,short);
   if(items.some(i=>i.label===short && i.redirect)){assert.equal(match(short),null);continue;}
   assert.equal(match(short)?.snippet.description.split(" | ")[0],short,long);
  }
 });
 test("manual and automatic triggers share the same math boundaries",()=>{
  const regions=[
   ...["bmatrix*","psmallmatrix","Vmatrix*","rcases","drcases*","multlined","xalignat*","alignedat"]
    .map(env=>"\\begin{"+env+"}\n§\n\\end{"+env+"}"),
   "$\\boxed{\\frac{§}{y}}$","$\\overset{§}{x}$","\\[\\sqrt{§}\\]","$\\mathbf{§}$",
   "$\\textcolor{blue}{§}$","\u0060\u0060\u0060math\n§\n\u0060\u0060\u0060"
  ];
  const protectedText=["$\\text{§}$","$\\operatorname{§}$","$\\textcolor{§}{x}$","$\\ce{§}$",
   "$\\pu{§}$","$x % §\n$","\\begin{§}","\u0060$§$\u0060","\u0060\u0060\u0060js\n$§$\n\u0060\u0060\u0060"];
  for(const region of [...regions,...protectedText]){
   for(const [key,command] of [["<->","\\leftrightarrow"],[";s","\\sigma"],["cong","\\cong"],["hom","\\operatorname{Hom}"],["wt","\\widetilde"],["wd","\\wedge"],["sqrt","\\sqrt"]]){
    const source=region.replace("§",key),at=region.indexOf("§")+key.length;
    const {mode,latexStack}=scanContext(source,at);
    const hit=matchFirstSnippet(snippets,{before:source.slice(0,at),after:source.slice(at),mode,scopes:latexStack,automatic:key==="<->"||key===";s"});
    assert.equal(hit?.replacement.insert.startsWith(command)??false,regions.includes(region),source);
   }
  }
 });
 test("short postfixes wrap a variable without touching words or TeX commands",()=>{
  for(const [key,cmd] of [["wt","widetilde"],["wh","widehat"],["til","tilde"]]){
   assert.equal(match("x"+key,true)?.replacement.insert,"\\"+cmd+"{x}");
   assert.equal(match("\\alpha "+key,true)?.replacement.insert,"\\"+cmd+"{\\alpha}");
   assert.equal(match(key)?.replacement.insert,"\\"+cmd+"{}");
   for(const prefix of ["abc","\\x"]){assert.equal(match(prefix+key,true),null);}
  }
 });
 test("explicit template arguments skip filled fields and keep the originals",()=>{
  for(const [keys,expected] of [
   ["xji","x_{i}"],["xkn","x^{n}"],["xjik2","x_{i}^{2}"],["xk2ji","x^{2}_{i}"],
   ["ccf","\\mathcal{F}"],["bfx","\\mathbf{x}"],["\\alpha jn","\\alpha_{n}"],
   ["ddxt","\\frac{\\mathrm{d}x}{\\mathrm{d}t}"],
   ["sum1n","\\sum_{i=1}^{n} "],["prodk0oo","\\prod_{k=0}^{\\infty} "],["limx0","\\lim_{x\\to 0} "],
   ["ABbar","\\overline{AB}"],["(a+b)inv","(a+b)^{-1}"],["xabs","\\left|x\\right|"],
   ["\\boldsymbol{F}_{i}norm","\\left\\lVert \\boldsymbol{F}_{i}\\right\\rVert"],
  ]){
   const hit=match(keys);
   assert.equal(hit?.replacement.insert,expected,keys);
   assert.equal(hit?.replacement.tabstops.length,0,keys);
   assert.equal(match(keys,true),null,keys);
   for(const source of ["abc","`x`"]){assert.equal(match(keys,false,scanContext(source,1).mode),null);}
  }
  for(const {label} of items){
   const hit=match(label);
   if(hit){assert.equal(hit.snippet.description.split(" | ")[0],label,label);}
  }
  assert.equal(match("int01")?.replacement.tabstops.length,3);

  for(const text of ["\\pd2fx","otherpdxy","\\xinv","absent","limit","\\int01","xsi","xpn"]){
   assert.equal(match(text),null,text);
  }
 });
 test("no premature or out-of-context expansion",()=>{
  const modes=["abc","\u0060abc\u0060"].map(source=>scanContext(source,2).mode);
  for(const name of [...codes.keys(),...codes.values()]){
   for(let n=1;n<=name.length;n++){assert.equal(match(name.slice(0,n),true),null,name);}
   for(const prefix of ["\\","abc"]){assert.equal(match(prefix+name),null,name);}
   for(const mode of modes){assert.equal(match(name,false,mode),null,name);}
  }
 });
});
