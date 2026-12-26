import * as assert from "node:assert/strict";
import {fieldTarget,changePattern,refreshGroup} from "../../core/mathFields";
import {derivation,previousRight} from "../../core/nearby";
import {parseContext} from "../../core/context";

function locate(marked:string){
	const from=marked.indexOf("|"),s=marked.replace("|","");
	const hit=fieldTarget(s,{from:0,to:s.length},{from,to:from});
	if(!hit){return;}
	const {group,index,matches}=hit;
	assert.ok(refreshGroup(s,group));
	return [group.fields.map(f=>s.slice(f.from,f.to)),index,matches.length];
}
function changes(a:string,b:string){
	const result=changePattern(a,b);
	if(!result){return;}
	assert.equal(result.insert,a);
	return result.tabstops.map(f=>a.slice(f.from,f.to));
}

suite("Fields in existing LaTeX",()=>{
	test("choose active arguments, scripts and inner fields without flattening parents",()=>{
		assert.deepEqual(locate("\\frac{x|_{i}+1}{y}"),[["x_{i}+1","y"],0,1]);
		assert.deepEqual(locate("\\frac{x_{i|}+1}{y}"),[["i"],0,1]);
		assert.deepEqual(locate("\\sqrt[3]{a|}"),[["3","a"],1,1]);
		assert.deepEqual(locate("x^{n}_{i|}"),[["n","i"],1,1]);
		assert.deepEqual(locate("\\frac{|}{y}"),[["","y"],0,0]);
		assert.deepEqual(locate("\\left(\\frac{\\partial G}{\\partial T|}\\right)_{p}"),[["G","T","p"],1,1]);
		assert.equal(locate("\\frac{a|}{b"),undefined);
		assert.equal(locate("\\text{x_{i|}}"),undefined);
	});
	test("same role, literal content, sibling scope and row",()=>{
		assert.deepEqual(locate("x_{i|}+y^{i}+z_{i}+w_{ij}+\\text{x_{i}}+\\sum_{i}x_{i}"),[["i"],0,2]);
		assert.deepEqual(locate("\\sum_{i} x_{i|}+y_{i}+\\sum_{i} z_{i}"),[["i"],0,2]);
		assert.deepEqual(locate("x_i+y_i| & z_i \\\\ w_i"),[["i"],0,2]);
		assert.deepEqual(locate("\\frac{a}{n|}+\\frac{b}{n}+\\frac{n}{c}"),[["a","n"],1,2]);
		assert.deepEqual(locate("\\frac{x_{i|}+y_{i}}{z_{i}}"),[["i"],0,2]);
	});
	test("retain fixed source and isolate the deepest changed fields",()=>{
		const p="\\left(\\frac{\\partial G}{\\partial T}\\right)_{p}";
		assert.deepEqual(changes(p,p.replace("G","F")),["G",""]);
		assert.deepEqual(changes("\\frac{x_{i}}{n}","\\frac{x_{12}}{n}"),["i",""]);
		assert.deepEqual(changes("x_{k}+y_{k}","x_{i}+y_{j}"),["k","k",""]);
		for(const other of ["x_{i}-y_{j}","x_{k}+y_{k}","x^{i}+y_{j}","x_{i}+\\text{a}"]){
			assert.equal(changes("x_{k}+y_{k}",other),undefined);
		}
	});
	test("only link subscripts with identical transitions in one sibling scope",()=>{
		const ids=(a:string,b:string)=>changePattern(a,b,true)?.tabstops.map(f=>f.index[0]);
		assert.deepEqual(ids("x_{2}+y_{2}","x_{1}+y_{1}"),[0,0,1]);
		assert.deepEqual(ids("x_{2}+y_{2}","x_{1}+y_{3}"),[0,1,2]);
		assert.deepEqual(ids("x_{2}+y^{2}","x_{1}+y^{1}"),[0,1,2]);
		assert.deepEqual(ids("\\frac{x_{2}}{y_{2}}","\\frac{x_{1}}{y_{1}}"),[0,1,2]);
		assert.deepEqual(ids("x_{2}+\\sum y_{2}","x_{1}+\\sum y_{1}"),[0,1,2]);
	});
	test("a derivation can narrow a compound argument to its changing numeric token",()=>{
		const current="\\frac{\\sqrt{1+x^{2}}}{(k+11)}";
		const delta=changePattern(current,current.replace("11","9"),true);
		assert.deepEqual(delta?.tabstops.map(t=>current.slice(t.from,t.to)),["11",""]);
		assert.equal(changePattern("a+12","a-11",true),undefined);
		assert.equal(changePattern("\\text{12}","\\text{11}",true),undefined);
	});
	test("append only at a balanced, complete final equality",()=>{
		function plan(row:string,env="aligned"){
			const s=["$$","\\begin{"+env+"}","a &= x_{1} \\\\",row,"\\end{"+env+"}","$$"].join("\r\n");
			const source=s.replace("|","");
			return derivation(source,parseContext(source).at(s.indexOf("|")));
		}
		for(const env of ["align","align*","aligned"]){
			assert.deepEqual(plan("&= x_{2}|",env),{append:true,rhs:"x_{2}",prior:"x_{1}"});
		}
		for(const row of ["&= y|+z","&= x=y|","&= x+|","&= x % y|","&= x_{|","&= x_{}|","&= x| \\\\\n&= y","&= x \\tag{1}|"]){
			assert.equal(plan(row),undefined,row);
		}
		assert.deepEqual(plan("&\\leq x_{2}|"),{append:true,rhs:"x_{2}",prior:undefined,relation:"\\leq"});
		assert.equal(plan("&\\leq |"),undefined);
		assert.equal(plan("&\\leq x \\leq y|"),undefined);
		assert.equal(plan("&\\left(x\\right)|"),undefined);
		assert.equal(plan("&= x|","cases"),undefined);
	});
	test("compare consecutive complete right sides only",()=>{
		const source="$$\\begin{aligned}\na &= x_{1}+b \\\\\nb &= x_{2}+b \\\\\nc &= \n\\end{aligned}$$";
		const ctx=parseContext(source).at(source.indexOf("c &=")+5);
		assert.equal(previousRight(source,ctx),"x_{2}+b");
		assert.equal(previousRight(source,ctx,2),"x_{1}+b");
	});
});
