import {complete} from "./reuse";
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

// A unit step anchors the index. Other numeric coordinates may be
// fixed, shifted, or a small positive multiple of that index plus a shift.
export function seriesContinuation(prefix:string){
	const pair=examples(prefix);
	if(!pair || !["+",","].includes(pair.separator) ||
		/\\(?:sum|prod|i+nt|lim|begin|end|text\w*|operatorname|mathrm)(?![a-zA-Z])|\\[_^]|(?<![a-zA-Z])i(?![a-zA-Z])/.test(pair.first)){return;}
	return progression(pair.first,pair.last,pair.separator);
}

// A predicted value is concrete. Unlike a symbolic general term it never
// introduces an index into an existing binding scope.
export function predictNext(first:string,last:string){
	if(first.length>512 || last.length>512 || /[?@]|\\(?:text[a-z]*|operatorname|begin|end|color|ce|pu)(?![a-zA-Z])/.test(first+last) ||
		!complete(first) || !complete(last)){return;}
	return progression(first,last)?.next;
}

export function nextReference(prefix:string,templates:Templates,row?:{prefix:string;source:string;prior?:string}){
	// A reference in the next template can use the same pair as its head.
	if(row?.prior && prefix.startsWith(row.prefix)){
		const rest=prefix.slice(row.prefix.length);
		if(!rest || /^[a-zA-Z][a-zA-Z0-9]* [^+;,=&\-]*$/.test(rest) && templates.has(rest.split(" ")[0])){
			return predictNext(row.prior,row.source);
		}
	}
	const head=/(?:^|[+,;=\-])\s*([a-zA-Z][a-zA-Z0-9]*) [^+;,=&\-]*$/.exec(prefix);
	if(head && templates.has(head[1])){prefix=prefix.slice(0,head.index+head[0].indexOf(head[1]));}
	const pair=examples(prefix,templates);
	if(pair && ["+",","].includes(pair.separator)){return predictNext(pair.first,pair.last);}
}

function progression(first:string,last:string,separator?:string){
	function coordinates(text:string){
		const result:{at:number;digits:string;value:number}[]=[];
		if(!separator){
			for(const m of text.matchAll(/(?<=[{,(=+\-])(?:0|[1-9]\d{0,2})(?=[},)+\-])/g)){
				result.push({at:m.index,digits:m[0],value:Number(m[0])});
			}
			return result;
		}
		for(const m of text.matchAll(/[_^]\{[a-zA-Z0-9]+(?:,[a-zA-Z0-9]+)*\}/g)){
			let at=m.index+2;
			for(const digits of m[0].slice(2,-1).split(",")){
				if(/^(?:0|[1-9]\d{0,2})$/.test(digits)){result.push({at,digits,value:Number(digits)});}
				at+=digits.length+1;
			}
		}
		return result;
	}
	const a=coordinates(first),b=coordinates(last);
	if(!a.length || a.length>16 || a.length!==b.length){return;}
	const changes=a.map((m,j)=>({...m,step:b[j].value-m.value})).filter(m=>m.step);
	const anchors=changes.filter(m=>m.step===1);
	if(!anchors.length || changes.some(m=>m.step<1 || m.step>4)){return;}
	const base=Math.min(...anchors.map(m=>m.value));
	function term(index:string|number){
		let insert="",pos=0;
		const tabstops=[];
		for(const {at,digits,value,step} of changes){
			insert+=first.slice(pos,at);
			pos=at+digits.length;
			if(typeof index==="number"){insert+=value+(index-base)*step;continue;}
			const shift=value-base*step;
			if(step!==1){insert+=step;}
			tabstops.push({from:insert.length,to:insert.length+1,index:[0]});
			insert+=index+(shift>0?"+"+shift:shift<0?String(shift):"");
		}
		return {insert:insert+first.slice(pos),tabstops};
	}
	if(term(base).insert!==first || term(base+1).insert!==last){return;}
	const dots=separator==="+"?"\\cdots+":"\\ldots,";
	const endpoint=term("n"),insert=dots+endpoint.insert;
	const tabstops=endpoint.tabstops.map(s=>({...s,from:s.from+dots.length,to:s.to+dots.length}));
	tabstops.push({index:[1],from:insert.length,to:insert.length});
	return {term:term("i").insert,next:term(base+2).insert,insert,tabstops};
}
