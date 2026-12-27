import {atomEnd,partialFields,readObject,selectionSpans,type Span} from "./mathObjects";
import {notation} from "../snippets/notation";
import {outerLevel} from "./notation";
import type {ResultInsert} from "./nodes";

const unsafe=/[%$#]|\\(?:label|tag|url|href|input|include|def|write|directlua|catcode|newcommand|verb|csname)\b/;
const layouts=/^(?:[bpBvV]?matrix|smallmatrix|cases|aligned|gathered|split)$/;
export function complete(text:string,allowLayout=false){
	if(!text.trim() || text.length>2048 || unsafe.test(text) || /[\\_^]$|\{\s*\}/.test(text)){return false;}
	for(const match of text.matchAll(/\\(?:[dt]?frac|binom|sqrt)(?![A-Za-z])/g)){
		if(!readObject(text,match.index,text.length)){return false;}
	}
	const stack:string[]=[];
	let ok=true;
	const flat=text.replace(/\\(begin|end)\{([a-zA-Z*]+)\}|\\\\|&/g,(_,kind:string,name:string)=>{
		if(!allowLayout){ok=false;}
		if(!kind){if(!stack.length){ok=false;}}
		else if(!layouts.test(name)){ok=false;}
		else if(kind==="begin"){stack.push(name);}
		else if(stack.pop()!==name){ok=false;}
		return " ";
	});
	return ok && !stack.length && outerLevel(flat.replace(/\\left\|/g,"(").replace(/\\right\|/g,")"));
}

export function displayOnly(template:ResultInsert){
	return /[\r\n]|\\begin\{/.test(template.insert);
}

function splitsCommand(source:string,pos:number){
	return /[a-zA-Z]/.test(source[pos]??"") && /\\[a-zA-Z]*$/.test(source.slice(Math.max(0,pos-256),pos));
}

// One selected range is one field. Even identical text can have different
// meanings in the integral, the summation and the differential.
function capture(source:string,scope:Span,holes:Span[]):ResultInsert|undefined{
	const text=source.slice(scope.from,scope.to);
	if(!complete(text,true) || /^\{[^{}]*\}$/.test(text)){return;}
	let insert="",end=scope.from;
	const tabstops=[];
	for(const h of holes){
		if(h.from<end || h.to>scope.to){return;}
		insert+=source.slice(end,h.from);
		const group=followsScript(source,h.from) && atomEnd(source,h.from,h.to)===h.to;
		if(group){insert+="{";}
		const from=insert.length;
		insert+=source.slice(h.from,h.to);
		tabstops.push({index:[tabstops.length],from,to:insert.length});
		if(group){insert+="}";}
		end=h.to;
	}
	insert+=source.slice(end,scope.to);
	if(holes.length===1 && holes[0].from===scope.from && holes[0].to===scope.to){return;}
	tabstops.push({index:[tabstops.length],from:insert.length,to:insert.length});
	return {insert,tabstops};
}

export function captureScopes(source:string,bounds:Span,selected:Span[]):ResultInsert[]{
	if(!selected.length || selected.length>16 || bounds.to-bounds.from>16384){return [];}
	const holes=selected.slice().sort((a,b)=>a.from-b.from);
	const first=holes[0],last=holes[holes.length-1];
	if(first.from<bounds.from || last.to>bounds.to || last.to-first.from>2048){return [];}
	for(const h of holes){
		if(h.to<=h.from || !complete(source.slice(h.from,h.to)) ||
			splitsCommand(source,h.from) || splitsCommand(source,h.to)){return [];}
	}
	const spans=selectionSpans(source,bounds.from,bounds.to,first.from+1);
	// Also support a single complete row of a display. Do not copy a
	// delimiter, a neighbouring alignment cell or an environment header.
	let from=Math.max(bounds.from,source.lastIndexOf("\n",first.from-1)+1);
	let to=source.indexOf("\n",last.to);
	to=to<0?bounds.to:Math.min(to,bounds.to);
	while(from<first.from && /\s/.test(source[from])){from++;}
	while(to>last.to && /\s/.test(source[to-1])){to--;}
	spans.push({from,to});
	let start=bounds.from,finish=bounds.to;
	while(start<first.from && /\s/.test(source[start])){start++;}
	while(finish>last.to && /\s/.test(source[finish-1])){finish--;}
	spans.push({from:start,to:finish});
	const results:ResultInsert[]=[];
	for(const span of spans){
		if(span.from>first.from || span.to<last.to || span.to-span.from>2048){continue;}
		const template=capture(source,span,holes);
		if(template && !results.some(r=>r.insert===template.insert)){results.push(template);}
	}
	if(holes.length===1){
		const obj=readObject(source,first.from,first.to);
		if(obj?.to===first.to){
			const args=partialFields(source,obj)??[...obj.fields,...obj.scripts];
			const whole=args.length && capture(source,first,args);
			if(whole){results.push(whole);}
		}
	}
	return results;
}

export function preview(template:ResultInsert){
	return template.tabstops.slice(0,-1).reduceRight((s,f)=>s.slice(0,f.from)+"□"+(f.link??"")+s.slice(f.to),template.insert).replace(/\s+/g," ");
}

// Recover a postfix operation only when the successful expansion preserved
// its original operand. Never infer a transformation from arbitrary typing.
export function postfixTemplate(raw:string,insert:string):ResultInsert|undefined{
	if(raw.length>256 || insert===raw || !complete(insert)){return;}
	const obj=readObject(raw,0,raw.length);
	if(!obj || obj.to===raw.length || !/^[a-zA-Z(\\]/.test(raw)){return;}
	const suffix=raw.slice(obj.to).trimStart();
	if(!notation.scripts.has(suffix[0]) && !notation.wrappers.has(suffix.split(" ")[0]) && suffix!=="sr"){return;}
	const operand=raw.slice(0,obj.to);
	if(!complete(operand)){return;}
	let from=insert.indexOf(operand);
	while(from>=0 && splitsCommand(insert,from)){from=insert.indexOf(operand,from+1);}
	if(from<0){return;}
	const to=from+operand.length;
	if(from===0?!/^[_^]\{/.test(insert.slice(to)):!/^\\/.test(insert) || !/[{ (|]$/.test(insert.slice(0,from))){return;}
	const pattern=insert.slice(0,from)+"□"+insert.slice(to);
	return capture(pattern,{from:0,to:pattern.length},[{from,to:from+1}]);
}

// Pin a compound operand before attaching scripts. Keep scripts already
// present on the operand, including when both use the same side.
export function replay(template:ResultInsert,target:string):string|undefined{
	if(template.tabstops.length!==2 || displayOnly(template) || !complete(target)){return;}
	const {from,to}=template.tabstops[0];
	const prefix=template.insert.slice(0,from),suffix=template.insert.slice(to);
	if(/[_^]$/.test(prefix) || /\\[A-Za-z]+$/.test(prefix) && /^[a-zA-Z]/.test(target)){return;}
	const obj=readObject(target,0,target.length);
	const signs=suffix.match(/^(?:[_^]\{[^{}]*\})+/)?.[0]??suffix[0];
	if(/^[_^]/.test(suffix) && (!obj || obj.to!==target.length ||
		obj.scripts.some(s=>signs.includes(target[s.from-(target[s.from-1]==="{"?2:1)])))){
		target="\\left("+target+"\\right)";
	}
	const result=prefix+target+suffix;
	return complete(result) && result!==target?result:undefined;
}

export function replayableRange(source:string,{from,to}:Span){
	return !splitsCommand(source,from) && !splitsCommand(source,to) &&
		!/^[_^]/.test(source.slice(to,to+1)) &&
		!/^\\(?:sum|prod|i+nt|oint|lim|begin|end|left|right|sqrt|[dtc]?frac)$/.test(source.slice(from,to)) &&
		!(/^\\[A-Za-z]+$/.test(source.slice(from,to)) && /^\s*[{[]/.test(source.slice(to,to+64)));
}

function followsScript(source:string,pos:number){
	return /[_^][ \t]*$/.test(source.slice(Math.max(0,pos-64),pos));
}

export function replaySelection(template:ResultInsert,source:string,span:Span){
	if(!replayableRange(source,span)){return;}
	const value=replay(template,source.slice(span.from,span.to));
	if(!value || !followsScript(source,span.from)){return value;}
	if(atomEnd(source,span.from,span.to)===span.to){return "{"+value+"}";}
}

export function precedingObject(source:string,bounds:Span,cursor:number){
	const span=selectionSpans(source,bounds.from,bounds.to,cursor).find(s=>s.to===cursor && !followsScript(source,s.from));
	if(!span || span.to-span.from>512 || !replayableRange(source,span)){return;}
	const obj=readObject(source,span.from,span.to);
	if(!obj || obj.to!==span.to){return;}
	return span;
}

// Only selections explicitly marked by the writer are eligible. Unmarked
// identical symbols remain literal, including bound variables elsewhere.
export function linkSelected(template:ResultInsert):ResultInsert|undefined{
	const slots=new Map<string,number>();
	let linked=false;
	const tabstops=template.tabstops.map(({from,to},i)=>{
		const value=template.insert.slice(from,to);
		const key=/^(?:[A-Za-z]|\\[a-zA-Z]+)(?:_\{[a-zA-Z0-9]+\})?$/.test(value)?value:"#"+i;
		if(slots.has(key)){linked=true;}
		else{slots.set(key,slots.size);}
		return {from,to,index:[slots.get(key)!]};
	});
	if(linked){return {...template,tabstops};}
}
