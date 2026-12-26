import * as assert from "node:assert/strict";
import {parseContext} from "../../core/context";
import {selectionSpans} from "../../core/mathObjects";
import {editableTerm,nearbyTerms,previousRight} from "../../core/nearby";

function ranges(marked:string){
	const pos=marked.indexOf("|"),s=marked.replace("|","");
	return selectionSpans(s,0,s.length,pos).map(r=>s.slice(r.from,r.to));
}
function nearby(value:string,key:string){
	const s="$"+value+"$ $"+key+"$";
	return nearbyTerms(s,s.length-1,parseContext(s).at).items;
}
function fields(value:string){
	const edit=editableTerm(value);
	return edit.tabstops.map(r=>edit.insert.slice(r.from,r.to));
}

suite("Editing existing formulas",()=>{
	test("expand within a side, script, fraction, root or sized pair",()=>{
		const frac="\\frac{x_{i}+1}{\\sqrt[3]{y}}";
		assert.deepEqual(ranges("a="+frac.replace("i","i|")+"+b"),["i","x_{i}","x_{i}+1",frac,frac+"+b"]);
		assert.deepEqual(ranges(frac.replace("3","3|")),["3","\\sqrt[3]{y}",frac]);
		assert.deepEqual(ranges("😀+\\left(x|+y\\right)_{n}"),["x","x+y","\\left(x+y\\right)_{n}"]);
		assert.deepEqual(ranges("x &= a+b| \\\\ y &= c"),["b","a+b"]);
		assert.deepEqual(ranges("\\frac{x|"),[]);
		assert.deepEqual(ranges("a+% b|"),[]);
	});
	test("reuse complete nested terms and edit disjoint fields",()=>{
		const frac="\\frac{x_{i}}{y_{j}}";
		assert.deepEqual(nearby(frac,"fr"),[frac]);
		assert.deepEqual(fields(frac),["x_{i}","y_{j}",""]);
		assert.deepEqual(fields("\\frac{a_i}{b_j}"),["i","j",""]);
		assert.deepEqual(nearby("x_{i_{k}}","x_"),["x_{i_{k}}"]);
		assert.deepEqual(nearby("\\frac{x_{i}}{\\text{no}}","fr"),[]);
		assert.deepEqual(nearby("\\frac{x_{i}}{y","fr"),[]);
		const partial="\\left(\\frac{\\partial G_{i}}{\\partial T}\\right)_{p}";
		assert.deepEqual(nearby(partial,"cpd"),[partial]);
		assert.deepEqual(fields(partial),["G_{i}","T","p",""]);
		assert.deepEqual(nearby(partial.replace("\\partial T","T"),"cpd"),[]);
	});
	test("nearest valid candidates retain the first valid source order on ties",()=>{
		const s="$x_b+x_a+    x_b$";
		assert.deepEqual(nearbyTerms(s,s.indexOf("  "),parseContext(s).at).items,["x_b","x_a"]);
		const long=Array.from({length:100},(_,i)=>"$x_{"+i+"}$").join(" ")+" `x_3` $x_$";
		const c=parseContext(long);
		let calls=0;
		const result=nearbyTerms(long,long.length-1,p=>{calls++;return c.at(p);});
		assert.equal(result.items.length,12);
		assert.equal(result.items[0],"x_{99}");
		assert.equal(calls,13);
	});
	test("copy only an unambiguous previous aligned right side",()=>{
		function previous(row:string,current="y &= "){
			const s="$$\r\n\\begin{aligned}\r\n"+row+" \\\\\r\n"+current+"|\r\n\\end{aligned}\r\n$$";
			const source=s.replace("|","");return previousRight(source,parseContext(source).at(s.indexOf("|")));
		}
		const sum="\\sum_{i=1}^{n} x_{i}";
		assert.equal(previous("x &= "+sum),sum);
		for(const row of ["x &= a=b","x &= a & b","x &= {a","x &= a % b","x &= a \\\\ b","x = a"]){
			assert.equal(previous(row),undefined,row);
		}
		assert.equal(previous("x &= a","y &= z"),undefined);
	});
});
