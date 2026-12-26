import * as assert from "node:assert/strict";
import {fieldTarget,changePattern,refreshGroup} from "../../core/mathFields";
import {previousRight} from "../../core/nearby";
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
	test("compare consecutive complete right sides only",()=>{
		const source="$$\\begin{aligned}\na &= x_{1}+b \\\\\nb &= x_{2}+b \\\\\nc &= \n\\end{aligned}$$";
		const ctx=parseContext(source).at(source.indexOf("c &=")+5);
		assert.equal(previousRight(source,ctx),"x_{2}+b");
		assert.equal(previousRight(source,ctx,2),"x_{1}+b");
	});
});
