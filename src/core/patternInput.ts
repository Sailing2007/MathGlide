import {changePattern} from "./mathFields";
import {outerLevel} from "./notation";
import {alignedRow} from "./mathObjects";
import {notation} from "../snippets/notation";
import {maxInput,parseParameters,withGroups,type Templates} from "./parameters";
import type {ResultInsert} from "./nodes";

// Read two immediate siblings only. A separator inside a field (notably
// T_{m,i}) must never become a boundary between examples.
function examples(prefix:string,templates?:Templates){
	if(prefix.length>maxInput || /[\r\n%$#]/.test(prefix)){return;}
	const levels=[{close:"",start:0,cuts:[] as number[]}];
	for(const m of prefix.matchAll(/\\(?:[a-zA-Z]+|.)|[{}()[\]+,;=&\-]/g)){
		const c=m[0],level=levels.at(-1)!;
		const open="({[".indexOf(c);
		if(open>=0){
			if(levels.length>=24){return;}
			levels.push({close:")}]"[open],start:m.index+1,cuts:[]});
		}else if(")}]".includes(c)){
			if(c!==level.close){return;}
			levels.pop();
		}else if(c==="&" || c==="\\\\"){
			level.start=m.index+c.length;
			level.cuts=[];
		}else if(c.length===1){level.cuts.push(m.index);}
	}
	const {cuts,start}=levels.at(-1)!;
	const end=cuts.at(-1),middle=cuts.at(-2);
	if(end===undefined || middle===undefined || prefix[end]==="=" ||
		prefix[end]!==prefix[middle] || prefix.slice(end+1).trim()){return;}
	function example(raw:string){
		const text=raw.trim();
		if(!text || !outerLevel(text) || /\?|\{\s*\}|[\\_^]$/.test(text)){return;}
		if(templates && !text.startsWith("\\")){
			const parsed=parseParameters(text,templates,withGroups(templates,notation,false));
			if(parsed?.start===0){
				if(!parsed.missing && !parsed.tabstops.length){return parsed.insert.trimEnd();}
				return;
			}
		}
		return text;
	}
	const first=example(prefix.slice((cuts.at(-3)??(start-1))+1,middle));
	const last=example(prefix.slice(middle+1,end));
	if(first && last){return {first,last,separator:prefix[end]};}
}

export function siblingPattern(prefix:string,templates?:Templates){
	const pair=examples(prefix,templates);
	if(pair){return learn(pair.last,pair.first);}

}

function learn(last:string,first:string){
	if(/\\\\|[?]|\{\s*\}/.test(last+first)){return;}
	const pattern=changePattern(last,first);
	// Replacing one bare TeX script with multiple tokens changes its scope.
	if(pattern && !pattern.tabstops.slice(0,-1).some(s=>/[_^]/.test(last[s.from-1]??""))){return pattern;}
}

export function rowPattern(lines:string[]){
	const [first,last,current]=lines.slice(-3);
	if(!first || !last || !current || !last.trimEnd().endsWith("\\\\") || !first.trimEnd().endsWith("\\\\")){return;}
	const a=alignedRow(first.trimEnd().slice(0,-2)),b=alignedRow(last.trimEnd().slice(0,-2)),c=alignedRow(current);
	if(a?.rhs && b?.rhs && c && !c.rhs && a.relation===b.relation && b.relation===c.relation){
		return learn(b.rhs,a.rhs);
	}
}

// Dynamic calls share the regular binder, including recursive arguments,
// explicit holes and mirrored fields. Never mutate the repository's map.
export function patternTemplates(base:Templates,input:string,saved?:ResultInsert,rows?:string[]){
	const match=/(?<![a-zA-Z0-9_\\^.])same(?= )/.exec(input);
	const use=/(?<![a-zA-Z0-9_\\^.])use(?= )/.test(input);
	if(!match && !use){return base;}
	const map=Object.assign(new Map(base),{layoutFor:base.layoutFor});
	function add(label:string,pattern?:ResultInsert){
		if(!pattern || map.has(label) || /[\r\n$%&#]|\\(?:begin|end)\b/.test(pattern.insert)){return;}
		const count=pattern.tabstops.at(-1)?.index[0];
		if(!count || pattern.tabstops.slice(0,-1).some(s=>/[_^]/.test(pattern.insert[s.from-1]??""))){return;}
		map.set(label,{...pattern,label,count,kind:"pattern",reserved:new Set<string>()});
	}
	if(use){add("use",saved);}
	if(match){
		const prefix=input.slice(0,match.index);
		// A nested call can reuse the pair before its enclosing expression.
		const parent=/[+,;-]\s*[a-zA-Z][a-zA-Z0-9]* [^+;,\-]*$/.exec(prefix);
		const outer=parent && base.has(prefix.slice(parent.index+1).trimStart().split(" ")[0])
			?siblingPattern(prefix.slice(0,parent.index+1),base):undefined;
		add("same",siblingPattern(prefix,base)??outer??(rows && rowPattern([...rows,prefix])));
	}
	return map;
}

// Require identical literal segments and a common unit step. Only the
// editable endpoint is linked. The examples are never rewritten.
export function seriesContinuation(prefix:string){
	const pair=examples(prefix);
	if(!pair || !["+",","].includes(pair.separator) ||
		/\\(?:sum|prod|i+nt|lim|begin|end|text\w*|operatorname|mathrm)\b|\\[_^]|(?<![a-zA-Z])i(?![a-zA-Z])/.test(pair.first)){return;}
	const script=/([_^])\{(0|[1-9]\d{0,2})\}/g;
	const {first,last}=pair;
	const a=[...first.matchAll(script)],b=[...last.matchAll(script)];
	if(!a.length || a.length>16 || a.length!==b.length){return;}
	let anchor=false;
	const offsets=new Map<number,number>();
	for(const [j,m] of a.entries()){
		if(m[2]===b[j][2]){continue;}
		const value=Number(m[2]);
		if(Number(b[j][2])!==value+1){return;}
		if(value===1){anchor=true;}
		offsets.set(m.index,value-1);
	}
	if(!anchor){return;}
	function term(index:string){
		return first.replace(script,(full,side,_digits,at)=>{
			const offset=offsets.get(at);
			if(offset===undefined){return full;}
			const value=/^\d+$/.test(index)?String(Number(index)+offset):index+(offset>0?"+"+offset:offset<0?String(offset):"");
			return side+"{"+value+"}";
		});
	}
	if(term("1")!==pair.first || term("2")!==pair.last || pair.first.includes("\uE101")){return;}
	const marker=(pair.separator==="+"?"\\cdots+":"\\ldots,")+term("\uE101");
	const insert=marker.replaceAll("\uE101","n");
	const tabstops=[...marker.matchAll(/\uE101/g)].map(m=>({index:[0],from:m.index,to:m.index+1}));
	tabstops.push({index:[1],from:insert.length,to:insert.length});
	return {term:term("i"),insert,tabstops};
}
