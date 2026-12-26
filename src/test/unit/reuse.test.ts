import * as assert from "node:assert/strict";
import {callFields} from "../../core/callFields";
import {applyFieldEdit,fieldEdit,fieldTarget} from "../../core/mathFields";
import {captureScopes,linkSelected,postfixTemplate,precedingObject,preview,replay,replayableRange,replaySelection} from "../../core/reuse";
import {toVscodeSnippet} from "../../core/vscodeSnippet";

function capture(s:string,...values:string[]){
 let pos=0;
 const spans=values.map(v=>{
  const from=s.indexOf(v,pos);
  assert.ok(from>=0);
  pos=from+v.length;
  return {from,to:pos};
 });
 return captureScopes(s,{from:0,to:s.length},spans);
}

suite("Reuse selected math structure",()=>{
 test("replay only the visited roles with matching old values, atomically",()=>{
  const s="x_{i}^{S}",start={from:0,to:0};
  const group=fieldTarget(s,{from:0,to:s.length},start)!.group;
  const edit=fieldEdit(group,["i","S"],["j","L"])!;
  assert.equal(applyFieldEdit(edit,"y_{i}^{S}"),"y_{j}^{L}");
  for(const raw of ["y_{j}^{S}","y^{S}_{i}","y_{i}^{Q}","y_i^S","y_{i}^{S}+z","\\sum_{i}^{S}"]){
   assert.equal(applyFieldEdit(edit,raw),undefined,raw);
  }
  assert.equal(fieldEdit(group,["i","S"],["i","S"]),undefined);
  assert.equal(fieldEdit(group,["i","S"],["i","a+b"]),undefined);
  const f="\\frac{x}{n}",frac=fieldTarget(f,{from:0,to:f.length},start)!.group;
  const denominator=fieldEdit(frac,["x","n"],["x","m"])!;
  assert.equal(applyFieldEdit(denominator,"\\frac{a+b}{n}"),"\\frac{a+b}{m}");
  assert.equal(applyFieldEdit(denominator,"\\binom{a}{n}"),undefined);
 });
 test("one matching nested role is reusable, ambiguous or mismatched roles are not",()=>{
  const pd="\\frac{\\partial f}{\\partial x}";
  const group=fieldTarget(pd,{from:0,to:pd.length},{from:pd.length-2,to:pd.length-2})!.group;
  const change=fieldEdit(group,["f","x"],["f","y"])!;
  const target="\\int_{0}^{1} "+pd.replace(" f"," g")+"\\mathrm{d}t";
  assert.equal(applyFieldEdit(change,target),target.replace(" x"," y"));
  assert.equal(applyFieldEdit(change,"\\sum_{i=1}^{n} "+pd),"\\sum_{i=1}^{n} "+pd.replace(" x"," y"));
  assert.equal(applyFieldEdit(change,"\\frac{"+pd+"}{"+pd+"}"),undefined);
  assert.equal(applyFieldEdit(change,"\\frac{f}{x}"),undefined);
  assert.equal(callFields(target+"+"+target),undefined);
  assert.equal(callFields("\\sum_{k} a_{k}+b"),undefined);
 });
 test("offer inner and outer scopes without flattening a nested integral",()=>{
  const s="\\int_{0}^{1} \\frac{\\sqrt{x_{k}^{2}+1}}{1+t^{2}}\\,\\mathrm{d}t";
  const options=capture(s,"k").map(preview);
  assert.equal(options[0],"x_{□}^{2}");
  assert.ok(options.includes("\\frac{\\sqrt{x_{□}^{2}+1}}{1+t^{2}}"));
  assert.equal(options.at(-1),s.replace("k","□"));
  assert.equal(preview(capture("x_i","i")[0]),"x_{□}");
  const frac="\\frac{\\sqrt{a}}{b_{k}}";
  assert.equal(preview(capture(frac,frac)[0]),"\\frac{□}{□}");
 });
 test("linked variables are explicit and leave unselected copies alone",()=>{
  const tex="\\frac{u+u}{u}";
  const saved=capture(tex,"u","u","u").at(-1)!;
  assert.deepEqual(saved.tabstops.map(t=>t.index[0]),[0,1,2,3]);
  const partial=capture(tex,"u","u").at(-1)!;
  const linked=linkSelected(partial)!;
  assert.deepEqual(linked.tabstops.map(t=>t.index[0]),[0,0,1]);
  assert.ok(toVscodeSnippet(linked).includes("${1:u}+$1"));
  assert.equal(preview(linked),"\\frac{□+□}{u}");
 });
 test("keep closed layouts including nested cells and structural row breaks",()=>{
  const s="\\begin{cases}\n\\frac{a}{x} & x>0 \\\\\n b & x<0\n\\end{cases}";
  assert.equal(capture(s,"x","b").at(-1)?.insert,s);
  assert.equal(capture(s.replace("end{cases}","end{aligned}"),"x","b").length,0);
  for(const bad of ["\\frac{x}{","\\input{x}","x%comment","x & y","x $ y"]){
   assert.equal(capture(bad,"x").length,0,bad);
  }
  assert.equal(capture("\\alpha+b","pha").length,0);
 });
 test("replay preserves a complex operand and never creates duplicate scripts",()=>{
  const square=postfixTemplate("xk2","x^{2}")!;
  assert.deepEqual(precedingObject("x_i",{from:0,to:3},3),{from:0,to:3});
  assert.equal(replaySelection(square,"x_i",{from:2,to:3}),"{i^{2}}");
  assert.equal(replaySelection(square,"x_i",{from:0,to:3}),"x_i^{2}");
  assert.equal(square.insert,"□^{2}");
  assert.ok(!replayableRange("\\alpha",{from:1,to:6}));
  assert.ok(!replayableRange("x^{2}",{from:0,to:1}));
  assert.ok(!replayableRange("\\sum",{from:0,to:4}));
  assert.equal(replay(square,"y_{i}"),"y_{i}^{2}");
  assert.equal(replay(square,"x+y"),"\\left(x+y\\right)^{2}");
  assert.equal(replay(square,"z^{n}"),"\\left(z^{n}\\right)^{2}");
  const op=postfixTemplate("xji norm","\\left\\lVert x_{i}\\right\\rVert")!;
  assert.equal(replay(op,"\\frac{a}{b}"),"\\left\\lVert \\frac{a}{b}_{i}\\right\\rVert");
  assert.equal(postfixTemplate("sig","\\sigma"),undefined);
  assert.equal(replay(square,"x_{"),undefined);
  const target="\\frac{a}{\\sqrt{b}}";
  assert.deepEqual(precedingObject(target,{from:0,to:target.length},target.length),{from:0,to:target.length});
 });
});
