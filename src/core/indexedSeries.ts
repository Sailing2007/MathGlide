import type { ResultInsert,TabstopSpec } from "./nodes";

import {outerLevel} from "./notation";
import { GREEK_NAMES } from "./features";

const symbol = new RegExp("^(?:[A-Za-z]|\\\\(?:"+GREEK_NAMES+"))$");
// Treat control words, escaped characters and text arguments as indivisible.
// A plain number 1 never indicates a varying term: X_1-1 keeps the minus one.
// Fall back to a varying exponent only when no varying index exists.
// Do not touch powers in text, escaped carets, or constants in X_i^1.
const exponent=/\\(?:text\w*|operatorname|mathrm)\{[^{}]*\}|\\(?:[a-zA-Z]+|.)|\^(?:\{\s*[1i]\s*\}|[1i](?![A-Za-z0-9]))/g;
const token = /\\(?:text|operatorname|mathrm)\{[^{}]*\}|\\(?:[a-zA-Z]+|.)|_\{\s*(?:[a-zA-Z0-9]+(?:\s*,\s*[a-zA-Z0-9]+)+|ij|[1ij])\s*\}|_[1ij](?![A-Za-z0-9])|(?<![A-Za-z0-9_])i(?![A-Za-z0-9])/g;

// A shifted subscript identifies the running index explicitly. Keep
// constants, unrelated scripts and unbraced arithmetic outside the series.
function shiftedTerms(text:string,indices:string[]){
	if(!/_\{[^{}]*\bi\s*[+-]\s*\d/.test(text)){return;}
	if(/\\(?:sum|prod|int|lim|begin|end|text\w*|operatorname|mathrm)\b/.test(text)){return null;}
	let changed=false,invalid=false;
	const terms=indices.map(index=>text.replace(/\\(?:[a-zA-Z]+|.)|_\{[^{}]*\}|_i(?![a-zA-Z0-9])/g,part=>{
		if(!part.startsWith("_")){return part;}
		if(part==="_i"){return "_{"+index+"}";}
		const args=part.slice(2,-1).split(",").map(raw=>{
			const value=raw.trim(),match=/^i(?:\s*([+-])\s*(\d{1,3}))?$/.exec(value);
			if(!match){
				if(/\bi\b/.test(value)){invalid=true;}
				return raw;
			}
			if(!match[1]){return index;}
			changed=true;
			if(/^\d+$/.test(index)){return String(Number(index)+Number(match[1]+match[2]));}
			return index+match[1]+match[2];
		});
		return "_{"+args.join(",")+"}";
	}));
	return changed && !invalid?terms:null;
}

export function expandSeries(input:string, defaults:string[]):string[] | undefined {
	const scalar=defaults[0]==="1";
	const indices=defaults.map(value=>scalar ? value : value.match(/_\{([^{}]+)\}$/)?.[1]);
	if (!indices.length || indices.some(x=>!x)) {return;}
	const matrix=indices[0]==="1,1";
	const text=input.trim();
	if (!text || text.includes("\n")) {return;}
	if(!matrix && !scalar){
		const shifted=shiftedTerms(text,indices as string[]);
		if(shifted!==undefined){return shifted??undefined;}
	}
	if (!scalar && symbol.test(text)) {return indices.map(index=>text+"_{"+index+"}");}
	let matched=false;
	const terms=indices.map(index=>text.replace(token,part=>{
		if (part.startsWith("\\")) {return part;}
		if (part==="i") {
			if (!scalar) {return part;}
			matched=true;
			return index!;
		}
		const marker=part.replace(/[_{}\s]/g,"");
		let replacement:string|undefined;
		if (matrix) {
			const [row,col]=index!.split(",");
			if (marker==="1,1" || marker==="i,j") {replacement=index;}
			if (marker==="ij") {replacement=row+col;}
			if (marker==="i") {replacement=row;}
			if (marker==="j") {replacement=col;}
		} else if (marker==="1" || marker==="i") {replacement=index;}
		else if(marker.includes(",")){
			const parts=marker.split(",");
			const variable=parts.filter(x=>x==="1" || x==="i");
			if(variable.length===1){replacement=parts.map(x=>x===variable[0]?index:x).join(",");}
		}
		if (!replacement) {return part;}
		matched=true;
		return "_{"+replacement+"}";
	}));
	if(matched){return terms;}
	if(matrix || /\\(?:sum|prod|int|lim|begin|end|text\w*|operatorname|mathrm)(?![A-Za-z])/.test(text)){return;}
	const powers=indices.map(index=>text.replace(exponent,part=>{
		if(!part.startsWith("^")){return part;}
		matched=true;
		return "^{"+index+"}";
	}));
	return matched?powers:undefined;
}

export class IndexedSeries {
	private readonly first:number;
	private end:number;
	private edited=false;
	private readonly fields;
	private readonly tail:string;
	private readonly defaults:string[];

	constructor(start:number,template:ResultInsert) {
		const stops=template.tabstops.filter(s=>s.to>s.from);
		this.first=start+stops[0].from;
		this.end=start+stops[0].to;
		this.fields=stops.map(stop=>({from:stop.from-stops[0].to,to:stop.to-stops[0].to}));
		this.tail=template.insert.slice(stops[0].to);
		this.defaults=stops.map(stop=>template.insert.slice(stop.from,stop.to));
	}

	// Provide a running index only while typing the first indexed term.
	firstAt(source:string,cursor:number){
		if(this.edited && cursor===this.end && this.defaults[0]==="a_{1}" && source.startsWith(this.tail,cursor) &&
			cursor-this.first<=512 && source.slice(this.first,cursor).includes("@")){return this.first;}
	}

	canComplete(from:number,to:number,insert:string){
		return this.edited && from===this.first && to===this.end && !!expandSeries(insert,this.defaults);
	}

	// Stop tracking as soon as an edit touches anything but the first term.
	update(changes:readonly {rangeOffset:number; rangeLength:number; text:string}[]):boolean {
		if (changes.some(c=>c.rangeOffset<this.first || c.rangeOffset+c.rangeLength>this.end)) {return false;}
		if (changes.length) {this.edited=true;}
		for(const c of changes){this.end+=c.text.length-c.rangeLength;}
		return true;
	}

	plan(source:string,start:number,end:number) {
		const next=this.fields[1];
		if (!next || start!==this.end+next.from || end!==this.end+next.to ||
			!source.startsWith(this.tail,this.end)) {return;}
		const terms=this.edited ? expandSeries(source.slice(this.first,this.end),this.defaults) : undefined;
		const ranges=this.fields.map((field,i)=>({
			start:i===0?this.first:this.end+field.from,
			end:this.end+field.to,
			text:terms?.[i]??"",
		}));
		return {ranges,exit:this.end+this.tail.length,expand:!!terms};
	}
}

// Fixed separators have no stops. An explicit ? makes all separators a
// single native mirrored field. Reuse the first-term expansion of seq/iseq.
export function seriesInput(code:string,first:string,last="n",separator=",",slots:TabstopSpec[]=[]):ResultInsert|undefined{
	if(!(symbol.test(last) || /^\d{1,6}$/.test(last) || last==="\\infty") ||
		!/^(?:[,;+?]|\\(?:cdot|times|quad|;|,))$/.test(separator)){return;}
	const defaults=["1","2",last].map(x=>code==="iseq"?"a_{"+x+"}":x);
	// An explicit field wins over every inferred i or 1. A manually linked
	// selection may have several occurrences of that one field.
	let terms:string[]|undefined;
	if(slots.length){
		if(first.includes("?")){return;}
		terms=["1","2",last].map(index=>slots.reduceRight((s,f)=>s.slice(0,f.from)+index+s.slice(f.to),first));
	}else if(first.includes("?")){
		if(!/^[^?]*[_^]\{(?:[a-zA-Z0-9]+,)*\?(?:,[a-zA-Z0-9]+)*\}[^?]*$/.test(first) ||
			/\\(?:text\w*|operatorname|mathrm)\b/.test(first)){return;}
		terms=["1","2",last].map(index=>first.replace("?",index));
	}else{terms=expandSeries(first,defaults);}
	if(!terms){return;}
	let insert=terms[0];
	const tabstops:TabstopSpec[]=[];
	const dots=separator==="+" || separator==="\\cdot" || separator==="\\times"?"\\cdots":"\\ldots";
	for(const term of [terms[1],dots,terms[2]]){
		if(separator==="?"){
			tabstops.push({index:[0],from:insert.length,to:insert.length+1});
			insert+=",";
		}else{insert+=separator+(/^\\[A-Za-z]+$/.test(separator)?" ":"");}
		insert+=term;
	}
	if(tabstops.length){tabstops.push({index:[1],from:insert.length,to:insert.length});}
	return {insert,tabstops};
}

// Reopen punctuation on existing source without adding stops to normal Tab.
// Match one three-separator list only. A comma inside an index is not a cell.
export function seriesSeparators(text:string,caret:number){
	if(text.length>512 || /[\r\n$%&#]/.test(text) || !outerLevel(text)){return;}
	const positions:number[]=[];
	let depth=0;
	for(const m of text.matchAll(/\\(?:[A-Za-z]+|.)|[{}()[\],;=]/g)){
		const c=m[0];
		if("([{".includes(c)){depth++;}
		else if(")]}".includes(c)){depth--;}
		else if(!depth && (c==="," || c===";")){positions.push(m.index);}
	}
	const [a,b,c]=positions;
	if(positions.length!==3 || text[a]!==text[b] || text[b]!==text[c] ||
		!positions.some(pos=>pos===caret || pos+1===caret) ||
		!/^\\(?:ldots|dots|cdots)$/.test(text.slice(b+1,c).trim())){return;}
	return positions;
}
