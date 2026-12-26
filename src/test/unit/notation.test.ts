import * as assert from "node:assert/strict";
import {canContinueIndex,parseNotation,outerLevel,hintPosition} from "../../core/notation";
import {notation} from "../../snippets/notation";

suite("Composed scripts",()=>{
	test("only active compact scripts keep a denominator comma",()=>{
		for(const s of ["Tjm","Tjm,i","xji kS","\\Delta_{fus}Hjm"]){assert.ok(canContinueIndex(s,notation),s);}
		for(const s of ["2","x","f(x,y)","\\alpha","T_{m,i}","\\frac{1}{2}","keep"]){
			assert.ok(!canContinueIndex(s,notation),s);
		}
	});
	test("virtual closures leave one cursor cell without splitting graphemes",()=>{
		for(const char of ["$", "}", "+", "α", "e\u0301", "👩‍💻"]){
			assert.deepEqual(hintPosition("jk"+char+"a",2,true),{column:2+char.length,pad:false});
		}
		assert.deepEqual(hintPosition("jk",2,true),{column:2,pad:true});
		assert.deepEqual(hintPosition("jk$",2,false),{column:2,pad:false});
	});
	test("segments, levels and repeated scripts",()=>{
		for(const [keys,expected] of [
			["kL,*","^{L,*}"],["xkL,*","x^{L,*}"],["x j{i jk}","x_{i_{k}}"],["jik","_{ik}"],["kal","^{al}"],["jik kal","_{ik}^{al}"],["ji{jk}","_{i_{k}}"],
			["ka{kal}","^{a^{al}}"],["ji{jk} ka{kal}","_{i_{k}}^{a^{al}}"],["ji{jk{jl}}","_{i_{k_{l}}}"],
			["x_{i} jl kn","x_{il}^{n}"],["xjij ki","x_{ij}^{i}"],["x j(i+1) k(n-1)","x_{i+1}^{n-1}"],
			["x j\\alpha ki","x_{\\alpha}^{i}"],["ji{hat}","_{\\hat{i}}"],["x ji bar kn","\\overline{x_{i}}^{n}"]
		]){
			const result=parseNotation(keys,notation);
			assert.equal(result?.start,0,keys);
			assert.equal(result?.insert,expected,keys);
			assert.equal(result?.missing,0,keys);
		}
		assert.equal(parseNotation("ji{jk{jl",notation)?.missing,2);
	});
	test("partial expansion is equivalent to expanding the complete tree",()=>{
		for(const inner of ["jj{jk}","jj{ _{k}}","jj{_{k}}","jj_{k}","_{j_{k}}"]){
			const result=parseNotation("s ji{"+inner+"}",notation);
			assert.equal(result?.insert,"s_{i_{j_{k}}}",inner);
			assert.equal(result?.missing,0);
		}
		for(const [keys,want] of [
			["s ji{jj{ _{k}^{n}}}","s_{i_{j_{k}^{n}}}"],
			["s ji{_{j_k}}","s_{i_{j_k}}"],
			["x j{a_{i}+b} kn","x_{a_{i}+b}^{n}"],
			["x j\\frac{a_{i}}{b}","x_{\\frac{a_{i}}{b}}"],
			["x j(i+(n-1))","x_{i+(n-1)}"],
			["x ji{jj{ ^{2}}}","x_{i_{j^{2}}}"],
			["x norm k2","\\left\\lVert x\\right\\rVert^{2}"],
			["x_{i} abs","\\left|x_{i}\\right|"],
			["(a+b) abs sqrt","\\sqrt{\\left|(a+b)\\right|}"],
			["\\frac{a}{b} ji abs","\\left|\\frac{a}{b}_{i}\\right|"],
			["x ji norm k2","\\left\\lVert x_{i}\\right\\rVert^{2}"],
			["x ji{avec} abs","\\left|x_{\\vec{i}}\\right|"]
		]){assert.equal(parseNotation(keys,notation)?.insert,want,keys);}
		const pending=parseNotation("i ji{jj{jk",notation);
		assert.deepEqual(pending?.dots.filter(d=>d.open).map(d=>d.offset),[4,7]);
	});
	test("every inner cut and every omitted closer agree with complete expansion",()=>{
		for(let depth=2;depth<=5;depth++){
			for(let mask=0;mask<1<<depth;mask++){
				const fields=Array.from({length:depth},(_,i)=>"jk"[(mask>>i)&1]+"ijklm"[i]);
				const wanted=fields.reduceRight((body,f)=>(f[0]==="j"?"_":"^")+"{"+f[1]+body+"}","");
				for(let cut=1;cut<depth;cut++){
					const head="x "+fields.slice(0,cut).join("{")+"{";
					const tail=fields.slice(cut).join("{")+"}".repeat(depth-cut-1);
					const expanded=parseNotation(tail,notation,true)?.insert;
					for(const raw of [tail,expanded," "+expanded]){
						for(let closed=0;closed<=cut;closed++){
							const input=head+raw+"}".repeat(closed);
							const actual=parseNotation(input,notation);
							assert.equal(actual?.insert,"x"+wanted,input);
							assert.equal(actual?.missing,cut-closed,input);
						}
					}
				}
			}
		}
	});
	test("refuse ambiguous and nested commits",()=>{
		for(const keys of ["sky","joke","keyboard"]){assert.ok(!parseNotation(keys,notation)?.safe);}
		for(const keys of ["\\begin{aligned} ji norm","x j\\frac{a}{}","x kl","x j{a+(b}","x j{a","x sqrt","x _{i}","x ker","ket","\\jik","ji.","1.25","ji...","a.xyz","x_{i} ker","ji{jk}}","ji.jk.","kL,"]){
			assert.equal(parseNotation(keys,notation),undefined,keys);
		}
		for(const input of ["{","[","(","\\left(","\\langle ","\\frac{x}{","\\begin{aligned}","|","([)]"]){
			assert.equal(outerLevel(input+"jik"),false,input);
		}
		assert.ok(outerLevel("\\frac{a}{b}+\\left(x\\right)jik"));
	});
});
