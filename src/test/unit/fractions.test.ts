import * as assert from "node:assert/strict";
import { scanContext } from "../../core/context";
import { planAutoFraction, denominatorComplete } from "../../core/features";

function expand(body: string) {
	const source = "$" + body + "$";
	const pos = source.length - 2;
	const plan = planAutoFraction(source, pos, scanContext(source, pos, {language:"markdown"}),
		{symbol:"\\frac",breakingCharacters:"+-=\t",excludedRegions:[]},undefined,pos+1);
	return plan ? source.slice(1,plan.start) + plan.replacement.insert + source.slice(plan.end,-1) : body;
}
test("fraction boundaries", () => {
	for (const [input, expected] of [
		["//", "\\frac{}{}"], ["x//", "\\frac{x}{}"], ["a\\partial x/", "a\\frac{\\partial x}{}"],
		["a\\mathrm{d}x/", "a\\frac{\\mathrm{d}x}{}"], ["a∂x/","a\\frac{∂x}{}"],
		["aⅆx/","a\\frac{ⅆx}{}"], ["a\\partial^{2} f/", "a\\frac{\\partial^{2} f}{}"],
		["a\\partial f(x)/","a\\frac{\\partial f(x)}{}"], ["a\\partial x\\partial y/", "a\\partial x\\frac{\\partial y}{}"],
		["f(\\partial x)/", "\\frac{f(\\partial x)}{}"], ["a\\delta/", "\\frac{a\\delta}{}"],
		["abcd/", "\\frac{abcd}{}"],["a\\partiality/", "\\frac{a\\partiality}{}"], ["a + x/", "a + \\frac{x}{}"],
	]) {
		assert.equal(expand(input),expected,input);
	}
});

suite("separators and fraction grouping",()=>{
 test("stop at separators",()=>{
 for (const sep of [",","，","、",";","；",":","&","≤","\\le","\\to","\\,","\\;","\\quad","\\sim"]) {
   assert.equal(expand("a"+sep+"/"),"a"+sep+"/");
   assert.equal(expand("a"+sep+"1/"),"a"+sep+"\\frac{1}{}");
   assert.equal(expand("a"+sep+"//"),"a"+sep+"\\frac{}{}");
 }
 });
 test("retain groups after commas",()=>{
 for(const [body,num] of [
  ["(a,b)","(a,b)"],["f(a,b)","f(a,b)"],["(a+b)","a+b"],["x_{i,j}","x_{i,j}"],
  ["\\frac{a}{b}","\\frac{a}{b}"],["f((x,y),z)","f((x,y),z)"]
 ]){
  assert.equal(expand("x,"+body+"/"),"x,\\frac{"+num+"}{}",body);
 }
 });
});

test("denominator exits",()=>{
 for(const s of ["", "f(x", "f(a,b", "[a", "2\\", "a+", "x="]){
  assert.equal(denominatorComplete(s),false,s);
 }
 for(const s of ["2", "f(x,y)", "x_{i,j}", "2+\\frac{1}{3}"]){
  assert.ok(denominatorComplete(s),s);
 }
});

suite("matrix division",()=>{
 for(const env of ["bmatrix","pmatrix","vmatrix","matrix","array","smallmatrix"]){
  test(env,()=>{
   const prefix="$\\begin{"+env+"}";
   for(const [body,expected] of [
   ["a/","a/"],["a//","\\frac{a}{}"],["//","\\frac{}{}"],["(x+y)//","\\frac{x+y}{}"],
   ["x&\\mu //","x&\\frac{\\mu}{}"],["a&b//","a&\\frac{b}{}"],
   ["\\frac{a}{1/","\\frac{a}{\\frac{1}{}"]
  ]){

    const source=prefix+body+(body.includes("\\frac")?"}":"")+"\\end{"+env+"}$";
    const pos=prefix.length+body.length-1;
    const plan=planAutoFraction(source,pos,scanContext(source,pos),{symbol:"\\frac",breakingCharacters:"+-=",excludedRegions:[]},undefined,pos+1);
    assert.equal(plan?source.slice(prefix.length,plan.start)+plan.replacement.insert:body,expected,body);
   }
  });
 }
});
