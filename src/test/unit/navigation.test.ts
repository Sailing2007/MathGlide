import * as assert from "node:assert/strict";
import { toVscodeSnippet } from "../../core/vscodeSnippet";

suite("UltraSnips nested navigation", () => {
	test("grad merges a coincident exit only when nested", () => {
		const arg = {insert:"f", tabstops:[{index:[0],from:0,to:1},{index:[1],from:1,to:1}]};
		assert.equal(toVscodeSnippet(arg, true), "${0:f}");
		assert.equal(toVscodeSnippet(arg), "${1:f}$0");
	});
	test("retains the position outside a denominator", () => {
		assert.equal(toVscodeSnippet({insert:"{x}",tabstops:[
			{index:[0],from:1,to:2},{index:[1],from:3,to:3},
		]}, true), "{${1:x}\\}$0");
	});
});

import { catalog } from "../../core/catalog";
suite("compact snippet picker", () => {
	test("collapses duplicate descriptions and keeps aliases searchable only for built-ins", () => {
		const entries = ["sb | 下标","sb | 下标","abs | 模","card | 基数"].map(description=>({description,trigger:""}));
		const picker = catalog(entries.map(e=>e.description.startsWith("card")?{...e,source:{catalogLabel:"abs"}}:e));
		assert.deepEqual(picker.map(x=>x.label), ["abs","sb"]);
		assert.equal(picker[1].description,"下标");
		assert.ok(picker[0].description.includes("基数"));
		assert.equal(catalog(entries).length,3);
	});
});

import { findTabOutTarget } from "../../core/features";
import { scanContext } from "../../core/context";
suite("sized delimiters", () => {
	for (const close of ["\\right)", "\\right ]", "\\right\\rangle", "\\right|", "\\right.", "\\Biggr\\}"]) {
		test(close,()=>{
			const s = "$x " + close + "+z$";
			assert.equal(findTabOutTarget(s,2,scanContext(s,2).mathBounds!,new Set([")","]"])),s.indexOf("+"));
		});
	}
});

import { PairedBrackets } from "../../editor/pairedBrackets";
suite("paired brackets inside placeholders", () => {
	test("follows the pair across expansion, overtyping and deletion", () => {
		const pairs = new PairedBrackets();
		const change = (rangeOffset:number, rangeLength:number, text:string) => ({rangeOffset,rangeLength,text});
		pairs.update([change(0,0,"{}")], "{}", true);
		pairs.update([change(1,1,"}")], "{}", true, "{}");
		pairs.update([change(1,0,"abc")], "{abc}", false);
		assert.ok(pairs.hasClose(4));
		pairs.update([change(0,1,"")], "abc}", true);
		assert.ok(!pairs.hasClose(3));
	});
	test("ignores snippet braces and handles split pairing", () => {
		const pairs = new PairedBrackets();
		pairs.update([{rangeOffset:0,rangeLength:0,text:"{}"}], "{}", false);
		assert.ok(!pairs.hasClose(1));
		pairs.update([{rangeOffset:1,rangeLength:0,text:"("},{rangeOffset:1,rangeLength:0,text:")"}], "{()}", true);
		assert.ok(pairs.hasClose(2));
		assert.ok(!pairs.hasClose(3));
	});
	test("never skips ahead to a later configured closer", () => {
		const s = "$x)}$";
		assert.equal(findTabOutTarget(s,2,scanContext(s,2).mathBounds!,new Set(["}"]),true),null);
	});
});

suite("manually re-entered math", () => {
 for(const body of [String.raw`\frac{a}{b}`,String.raw`[f(x)]`,String.raw`\left(\frac{a}{b}\right)`,"x<y"]) {
  test(body,()=>{
   const s="$(z+"+body+")+b$";
   assert.equal(findTabOutTarget(s,3,scanContext(s,3).mathBounds!,new Set([")","]","}"])),s.indexOf("+b"));
  });
 }
});

import {findUnenclosedClosingTarget} from "../../core/features";
suite("fraction fallback",()=>{
 for (const find of [findTabOutTarget,findUnenclosedClosingTarget]){
  for (const [prefix,suffix,move] of [
   ["\\frac{\\sqrt{n}(\\overline{X}-\\mu)","}{}",2],["\\frac{x}","{}",1],
   ["\\dfrac{\\frac{1}{2}","} {}",3],["\\frac{x","}{y}",1],["\\binom{x","}{}",1],
   ["x_{i","}^{}",3],["x^{2","}_{}",3],["x^{2","}_{i}",1],
   ["x_{i","}_{}",1],["\\frac{n","}^{}",1],["\\frac{(x",")}{}",1],["\\frac{x","}{}{}",2]
  ] as const){
   test(find.name+prefix+suffix,()=>{
    const s="$"+prefix+suffix+"$", at=prefix.length+1;
    assert.equal(find(s,at,scanContext(s,at).mathBounds!,new Set(["}",")"])),at+move);
   });
  }
 }
});

suite("empty root after degree",()=>{
 test("only a real root with an empty radicand skips the seam",()=>{
  for(const [left,right,move] of [["\\sqrt[n","]{}",2],["\\sqrt[n","]{x}",1],["A[n","]{}",1]] as const){
   const s="$"+left+right+"$",pos=1+left.length;
   assert.equal(findTabOutTarget(s,pos,scanContext(s,pos).mathBounds!,new Set(["]","}"])),pos+move);
  }
 });
});
