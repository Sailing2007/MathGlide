import type { ResultInsert } from "./nodes";

import { GREEK_NAMES } from "./features";

const symbol = new RegExp("^(?:[A-Za-z]|\\\\(?:"+GREEK_NAMES+"))$");
// Treat control words, escaped characters and text arguments as indivisible.
// A plain number 1 never indicates a varying term: X_1-1 keeps the minus one.
const token = /\\(?:text|operatorname|mathrm)\{[^{}]*\}|\\(?:[a-zA-Z]+|.)|_\{\s*(?:1\s*,\s*1|i\s*,\s*j|ij|[1ij])\s*\}|_[1ij](?![A-Za-z0-9])|(?<![A-Za-z0-9_])i(?![A-Za-z0-9])/g;

export function expandSeries(input:string, defaults:string[]):string[] | undefined {
	const scalar=defaults[0]==="1";
	const indices=defaults.map(value=>scalar ? value : value.match(/_\{([^{}]+)\}$/)?.[1]);
	if (!indices.length || indices.some(x=>!x)) {return;}
	const matrix=indices[0]==="1,1";
	const text=input.trim();
	if (!text || text.includes("\n")) {return;}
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
		if (!replacement) {return part;}
		matched=true;
		return "_{"+replacement+"}";
	}));
	return matched ? terms : undefined;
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
