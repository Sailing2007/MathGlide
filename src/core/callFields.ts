import {alignedRow,atomEnd,partialFields,readObject,type Span} from "./mathObjects";
import {outerLevel} from "./notation";
import type {CursorContext} from "./context";

// The inverse of a small set of unambiguous template layouts. All offsets
// are local to the supplied source. A failed read never yields partial slots.
export type CallFields={code:string;fields:Span[]};
// Keep higher orders out of the two-argument reverse-input grammar.
// A relative edit needs the actual order and both marker ranges instead.
export function derivativeInfo(text:string){
	if(!text.startsWith("\\frac{")){return;}
	const obj=readObject(text,0,text.length);
	if(!obj || obj.to!==text.length || obj.scripts.length){return;}
	const [top,bottom]=obj.fields;
	const marker=/^(\\partial|\\mathrm\{d\})(?:\^\{([1-9]\d?)\})?/.exec(text.slice(top.from,top.to));
	if(!marker){return;}
	const partial=marker[1]==="\\partial",prefix=marker[1]+(partial?" ":"");
	const power=marker[2]?"^{"+marker[2]+"}":"";
	const body={from:top.from+prefix.length+power.length,to:top.to};
	const variable={from:bottom.from+prefix.length,to:bottom.to-power.length};
	if(body.from>=body.to || partial && text[body.from-1]!==" " ||
		!text.startsWith(prefix,bottom.from) || !text.slice(bottom.from,bottom.to).endsWith(power) ||
		!/^(?:[a-zA-Z]|\\[a-zA-Z]+)(?:_\{[a-zA-Z0-9,]+\})?$/.test(text.slice(variable.from,variable.to))){return;}
	return {code:partial?"pd":"dd",fields:[body,variable],order:Number(marker[2]??1),
		powers:[{from:top.from+marker[1].length,to:top.from+marker[0].length},{from:variable.to,to:bottom.to}]};
}

export function callFields(text:string,allowHoles=false):CallFields|undefined{
	if(!text || text.length>512 || (!allowHoles && /\{\s*\}/.test(text)) || /[\r\n%$&#?]|\\(?:text\w*|begin|end|verb|url|label|tag|def|input|include|write|catcode|csname|directlua|require|operatorname)\b/.test(text) || !outerLevel(text)){return;}
	const obj=readObject(text,0,text.length);
	if(!obj){return;}
	const name=text.slice(0,atomEnd(text,0,text.length));
	if(obj.to===text.length){
		const partial=partialFields(text,obj);
		if(partial){return {code:"cpd",fields:partial};}
		if(name==="\\frac" && !obj.scripts.length){
			for(const [code,marker] of [["pd",/^\\partial\s+/],["dd",/^\\mathrm\{d\}/]] as const){
				const fields=obj.fields.map(({from,to})=>{
					const prefix=marker.exec(text.slice(from,to));
					return {from:from+(prefix?.[0].length??0),to};
				});
				if(fields.every((f,i)=>f.from>obj.fields[i].from && f.from<f.to)){return {code,fields};}
			}
		}
		if(!obj.scripts.length && /^\\(?:frac|sqrt|binom)$/.test(name)){
			return {code:name==="\\sqrt" && obj.fields.length===2?"root":name.slice(1),fields:obj.fields};
		}
	}
	if(!/^\\(?:int|sum|prod)$/.test(name)){return;}
	const [lower,upper]=obj.scripts;
	if(!lower && !(allowHoles && name==="\\int") || lower && text.slice(lower.from-2,lower.from)!=="_{" ||
		upper && text.slice(upper.from-2,upper.from)!=="^{"){return;}
	const from=obj.to+(text.slice(obj.to).match(/^\s*/)?.[0].length??0);
	if(name==="\\int"){
		const marker="\\mathrm{d}",to=text.lastIndexOf(marker);
		const variable=to+marker.length;
		if(!upper && (!allowHoles || lower) || to<=from || !outerLevel(text.slice(from,to)) || lastBoundary(text.slice(from,to))>=0 ||
			!(allowHoles && variable===text.length) && !/^(?:[a-zA-Z]|\\[a-zA-Z]+)(?:_\{[a-zA-Z0-9,]+\})?$/.test(text.slice(variable))){return;}
		return {code:"int",fields:[...obj.scripts,{from,to},{from:variable,to:text.length}]};
	}
	const fields=[lower,upper??{from:obj.to,to:obj.to}];
	if(from<text.length){
		// Do not guess how far an ungrouped summand extends.
		if(lastBoundary(text.slice(from))>=0){return;}
		fields.push({from,to:text.length});
	}
	return {code:name.slice(1),fields};
}

function lastBoundary(text:string){
	let level=0,last=-1;
	for(const m of text.matchAll(/\\(?:[A-Za-z]+|.)|[{}()[\]+\-=,;]/g)){
		const c=m[0];
		if("({[".includes(c)){level++;}
		else if(")}]".includes(c)){level--;}
		else if(!level && c.length===1){last=m.index;}
	}
	return last;
}

export function precedingCall(text:string){
	const from=lastBoundary(text)+1;
	const tail=text.slice(from).trimStart();
	const call=callFields(tail);
	if(call && ["int","sum","prod"].includes(call.code)){return text.length-tail.length;}
}

export function precedingTerm(before:string){
	const prefix=before.trimEnd();
	if(!/[+=,;\-]$/.test(prefix)){return;}
	const body=prefix.slice(0,-1).trimEnd();
	const term=body.slice(lastBoundary(body)+1).trim();
	return term && outerLevel(term)?term:undefined;
}

// Only a direct neighbour across an identical aligned relation can supply
// a previous row. Nothing survives an editor change or is written to disk.
export function precedingRow(source:string,context:CursorContext){
	const env=context.environments[0],cursor=context.offset;
	if(!env?.closed || !["align","align*","aligned"].includes(env.name)){return;}
	const start=source.lastIndexOf("\n",cursor-1)+1;
	if(start<=env.inner_start || cursor-start>512){return;}
	const currentLine=source.slice(start,cursor);
	const head=/&\s*(?:=|[<>]|\\(?:leq?|geq?|approx|sim|equiv|propto)(?![A-Za-z]))\s*/.exec(currentLine);
	if(!head){return;}
	const prefix=currentLine.slice(0,head.index+head[0].length);
	const current=alignedRow(prefix);
	const last=Math.max(env.inner_start,source.lastIndexOf("\n",start-2)+1);
	const line=source.slice(last,start-1).trimEnd();
	if(!current || !line.endsWith("\\\\")){return;}
	const prior=alignedRow(line.slice(0,-2));
	if(prior?.relation!==current.relation){return;}
	const row:{prefix:string;source:string;prior?:string}={prefix,source:prior.rhs};
	if(last>env.inner_start && row.source && row.source.length<=512){
		const older=source.slice(Math.max(env.inner_start,source.lastIndexOf("\n",last-2)+1),last-1).trimEnd();
		const a=older.endsWith("\\\\")?alignedRow(older.slice(0,-2)):undefined;
		if(a?.relation===current.relation){row.prior=a.rhs;}
	}
	return row;
}
