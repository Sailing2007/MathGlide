import {objectReference,objectToken} from "./objectReference";
import {argumentReference,boundScript,differential,referenceToken} from "./argumentReference";
import {advise,boundName,indexStart,nativeSum} from "./parameterSemantics";
import {notation} from "../snippets/notation";
import {parameterRoles} from "../snippets/parameterRoles";
import {callFields,derivativeInfo,precedingTerm,type precedingRow} from "./callFields";
import {seriesInput} from "./indexedSeries";
import {readObject} from "./mathObjects";
import {ArrayNode} from "./nodes";
import type {Snippet} from "./snippets";
import type {ResultInsert,TabstopSpec} from "./nodes";
import {canContinueIndex,parseNotation} from "./notation";

type Row=ReturnType<typeof precedingRow>;
export type Vocabulary=Parameters<typeof parseNotation>[1] & {enclosing?:string;runningIndex?:string;series?:boolean;contextual?:boolean;row?:Row;next?:string;previous?:string;again?:{steps:string[];apply:(body:ResultInsert)=>ResultInsert|undefined}};
type Template=ResultInsert & {variant?:Template;label:string;kind:string;count:number;reserved:ReadonlySet<string>};
export type Templates=ReadonlyMap<string,Template> & {layoutFor?:(word:string)=>Template|undefined};

// Parameter calls use a compact single-line layout even in nested arguments.
// Build only the requested size. Never run a generator while typing.
export function gridShape(word:string){
	const size=/^(mat|pmat|det|cases)([1-9])(?:x([1-9]))?$/.exec(word);
	if(!size){return;}
	const rows=Number(size[2]),cases=size[1]==="cases";
	const cols=cases?2:Number(size[3]??size[2]);
	return {rows,cols,cases,kind:size[1],rectangular:!!size[3]};
}

function gridTemplate(word:string,kinds:Map<string,string>,reserved:ReadonlySet<string>):Template|undefined{
	const shape=gridShape(word);
	if(!shape){return;}
	const {rows,cols,kind,rectangular}=shape;
	const env=kinds.get(kind+"N");
	if(!env || (rectangular && (env==="cases" || env==="vmatrix" || rows===cols))){return;}
	let insert="\\begin{"+env+"} ";
	const count=rows*cols,tabstops:TabstopSpec[]=[];
	for(let i=0;i<count;i++){
		if(i){insert+=i%cols?" & ":" \\\\ ";}
		tabstops.push({index:[i],from:insert.length,to:insert.length});
	}
	insert+=" \\end{"+env+"}";
	tabstops.push({index:[count],from:insert.length,to:insert.length});
	return {label:word,kind:"grid",reserved,count,insert,tabstops};
}
type Dot={offset:number;depth:number;open?:boolean};
type ChildRange={arg:number;back:number;count:number;left:number;right:number};
export type FieldRole=Pick<ParameterFrame,"code"|"index"|"head">;
type Slot={trail?:FieldRole[];layout:ParameterLayout;index:number;children?:ChildRange[]};
export type ParameterLayout={
	trail?:FieldRole[];
	parent?:ParameterFrame;code:string;args:(string|undefined)[];indices:number[];owners?:Slot[];
};
export const maxCallDepth=10;
export const maxInput=512;
type Parsed=ResultInsert & {additive?:boolean;layout?:ParameterLayout;code:string;start:number;dots:Dot[];missing:number;safe:boolean};

// Compile static, opt-in templates once. No calls to dynamic replacements.
export function parameterTemplates<T>(snippets:readonly Snippet<T>[]):Templates{
	const map=new Map<string,Template>();
	const grids=new Map<string,string>();
	const series=new Map<string,Template>();
	const reserved=new Set(snippets.map(s=>s.description.split(" | ")[0]).filter(word=>/^[a-zA-Z0-9]+$/.test(word)));
	function compile(label:string,kind:string,template:ResultInsert):Template|undefined{
		const last=template.tabstops.at(-1);
		if(!last || last.from!==template.insert.length || template.insert.includes("\n")){return;}
		return {...template,label,kind,reserved,count:last.index[0]};
	}
	for(const s of snippets){
		const name=s.description.split(" | ")[0];
		const kind=s.source.parameterKind;
		if(typeof s.replacement==="function"){
			if(kind && /^grid:(?:[bpv]matrix|cases)$/.test(kind)){grids.set(name,kind.slice(5));}
			continue;
		}
		let base=kind?compile(name,kind,s.replacement.applyInsert()):undefined;
		for(const layout of s.source.parameterVariants??[]){
			if(!layout.parameterKind){continue;}
			const label=layout.description.split(" | ")[0];
			const variant=compile(label,layout.parameterKind,new ArrayNode(layout.replacement).applyInsert());
			if(base){base.variant=variant;}
			else if(variant){base={...variant,label:name};}
		}
		if(base){map.set(name,base);}
		if(s.source.indexedSeries && (name==="seq" || name==="iseq")){
			const seriesTemplate=compile(name,"series",s.replacement.applyInsert());
			if(seriesTemplate){series.set(name,seriesTemplate);}
		}
	}
	return Object.assign(map,{layoutFor:(word:string)=>series.get(word)??gridTemplate(word,grids,reserved)});
}

// Preserve the original argument numbers across preset heads, explicit
// holes and partially bound templates. Child stops have their own numbering.
function layout(t:Template,args:(string|undefined)[]):ParameterLayout{
	const indices:number[]=[];
	for(const stop of t.tabstops){
		const i=stop.index[0];
		if(i<t.count && args[i]===undefined){indices.push(i);}
	}
	return {code:t.label,args,indices};
}

export function templateLayout(word:string,templates:Templates){
	const op=head(word,templates);
	if(op && op.template.kind!=="grid" && op.template.kind!=="series"){return layout(op.template,op.preset);}
}

// Supplied fields disappear from the Tab sequence. Repeated references
// share an index, including when earlier fields were deliberately skipped.
function bind(t:Template,values:(ResultInsert|undefined)[],direction?:string,preferred?:string):ResultInsert{
	let insert="",end=0;
	const tabstops:TabstopSpec[]=[];
	const live=new Map<string,number>();
	function add(key:string,from:number,to:number,link?:number){
		if(link){key="link"+link;}
		if(!live.has(key)){live.set(key,live.size);}
		tabstops.push({index:[live.get(key)!],from,to,...(link?{link}:{})});
	}
	// Omission removes the upper script delimiters, preserving the original
	// argument numbers and any editable children of the lower bound.
	const lowerOnly=t.kind==="index" && values[1]?.insert==="";
	for(const stop of t.tabstops){
		const id=stop.index[0];
		let literal=t.insert.slice(end,stop.from);
		if(lowerOnly && id===1){literal=literal.replace(/\^\{$/,"");}
		if(lowerOnly && id===t.count){literal=literal.replace(/^\}/,"");}
		insert+=literal;
		end=stop.to;
		const value=values[id];
		const from=insert.length;
		if(value){
			// The parent owns the final exit. Child fields keep their links.
			for(const child of value.tabstops.slice(0,-1)){
				add(id+"."+child.index.join("."),from+child.from,from+child.to,child.link);
			}
			insert+=value.insert;
		}else if(id!==t.count){
			insert+=id===values.length && preferred?preferred:t.insert.slice(stop.from,end);
			add(String(id),from,insert.length);
		}
		if(direction && id===1){insert+="^{"+direction+"}";}
		if(id===t.count && live.size){add("exit",insert.length,insert.length);}
	}
	return {insert:insert+t.insert.slice(end),tabstops};
}

// Single top-level spaces split fields. Group contents stay intact.
export function fields(text:string,partial=false,limit=32){
	const result:{raw:string;at:number}[]=[];
	const stack:string[]=[];
	let at=0;
	for(let i=0;i<=text.length;i++){
		const c=text[i];
		if(c==="\\" && /[{}()[\] ]/.test(text[i+1]??"")){i++;continue;}
		if(c==="{" || c==="(" || c==="["){
			if(stack.length===24){return;}
			stack.push(c==="{"?"}":c==="("?")":"]");
		}else if(c==="}" || c===")" || c==="]"){
			if(stack.pop()!==c){return;}
		}else if((!stack.length && c===" ") || i===text.length){
			if((at===i && !(partial && i===text.length)) || result.length>=limit){return;}
			const raw=text.slice(at,i);
			if(/^\?{2,}$/.test(raw)){
				if(result.length+raw.length>limit){return;}
				for(let offset=at;offset<i;offset++){result.push({raw:"?",at:offset});}
			}else{result.push({raw,at});}
			at=i+1;
		}
	}
	return stack.length && !partial?undefined:result;
}

const headPattern=/(?<![a-zA-Z0-9_\\^.])[a-zA-Z][a-zA-Z0-9]{1,15}(?= )/g;

function head(word:string,templates:Templates){
	let code=word;
	let preset:string[]=[];
	if(!templates.has(code)){
		const generated=templates.layoutFor?.(word);
		if(generated){return {code,template:generated,preset};}
		const bounds=word.match(/^([A-Za-z]+)([0-9])([0-9]|oo)$/);
		const range=word.match(/^([A-Za-z]+)([0-9])([a-zA-Z]|oo)$/);
		const limit=word.match(/^([A-Za-z]+)([A-Za-z])([0-9]|oo)$/);
		if(bounds && templates.get(bounds[1])?.kind==="bounds"){
			code=bounds[1];preset=bounds.slice(2);
		}else if(range && templates.get(range[1])?.kind==="index"){
			code=range[1];preset=range.slice(2);
		}else if(range && templates.get(range[1].slice(0,-1))?.kind==="index"){
			code=range[1].slice(0,-1);preset=[range[1].slice(-1)+range[2],range[3]];
		}else if(limit && templates.get(limit[1])?.kind==="limit"){
			code=limit[1];preset=limit.slice(2);
		}else{return;}
	}
	const template=templates.get(code);
	if(template){return {code,template,preset};}
}

function compact(word:string,templates:Templates){
	const higher=word.match(/^([a-z]+)([2-9]|[1-9]\d)([a-zA-Z])([a-zA-Z])$/);
	if(higher && templates.get(higher[1])?.variant?.kind==="order"){
		return higher[1]+" "+higher.slice(2).join(" ");
	}
	const pair=word.match(/^([a-z]+)([a-zA-Z])([a-zA-Z])$/);
	if(pair && templates.get(pair[1])?.kind==="pair" && !templates.get(pair[1])!.reserved.has(word)){
		return pair[1]+" "+pair.slice(2).join(" ");
	}
}

function atomic(key:string){
	return /^(?:[+-]?(?:[A-Za-z]|\d+(?:\.\d+)?|\\[a-zA-Z]+)(?:[=+\-*/](?:\d+|[a-zA-Z]))*|[=+*-])$/.test(key) ||
		(/^[a-zA-Z\\(]/.test(key) && /[({_^]/.test(key) && /^[a-zA-Z0-9\\(){}_^.,=+\-*/]+$/.test(key));
}

function splitCall(text:string,templates:Templates,partial=false){
	const gap=text.indexOf(" ");
	if(gap<1){return;}
	const op=head(text.slice(0,gap),templates);
	if(!op){return;}
	const rest=text.slice(gap+1);
	// Leave room for every cell of a 9x9 matrix, plus a nested final call.
	const limit=op.template.kind==="grid"?op.template.count+32:32;
	const args=partial?fields(rest,true,limit):!rest?[]:fields(rest.endsWith(" ")?rest.slice(0,-1):rest,false,limit);
	if(!args){return;}
	const {code,preset,template}=op;
	const variant=template.variant;
	const first=args[0]?.raw;
	const extended=variant?.kind==="order" ?
		/^(?:[2-9]|[1-9]\d)$/.test(first) || (args.length===3 && (first==="n" || first==="?")) :
		args.length>template.count;
	// A named inner call in the last slot has an unambiguous end. Prefer
	// the base form over an optional extra argument only when the head
	// could not itself be a literal (sqrt 3 x still means a cube root).
	const wrapper=template.count===1 && first && !atomic(first) && head(first,templates);
	const t=variant && extended && !wrapper?variant:template;
	const tail=t.kind==="index" || t.kind==="limit";
	const parts=[...preset.map(raw=>({raw,at:0})),...args];
	if(t.kind==="index" && parts.length){
		const lower=parts[0].raw;
		if(/^[a-z]$/.test(lower) && parts.length>=3 && /^-?\d+$/.test(parts[1].raw)){
			parts[0].raw+="="+parts.splice(1,1)[0].raw;
		}else if(/^-?\d+$/.test(lower)){parts[0].raw="i="+lower;}
		else{parts[0].raw=indexStart(lower);}
	}
	// Read complete prefix calls by arity only when the ordinary flat call
	// overflows. Never consume an optional tail, an operator or a partial child.
	const implicitSlots=new Set<number>();
	// An explicit differential delimits a sum of named calls in the integrand.
	// The inner parser preserves the sum as a single parenthesized operand.
	if(parts.length>t.count && differential(parts.at(-1)!.raw,t.label,t.count-1)){
		const body=t.count-2,at=parts[body].at;
		const raw=rest.slice(at,parts.at(-1)!.at-1);
		if(head(parts[body].raw,templates) && namedTerms(raw,templates)){
			parts.splice(body,parts.length-body-1,{raw,at});
			implicitSlots.add(body);
		}
	}
	const series=t.kind==="series";
	if(!tail && parts.length>(series?1:t.count) && t.count>1){
		function consume(pos:number,depth:number):number{
			if(depth>=maxCallDepth || pos>=parts.length || !parts[pos].raw){return -1;}
			const child=head(parts[pos].raw,templates);
			if(!child || atomic(parts[pos].raw)){return pos+1;}
			const {template,preset}=child;
			const scoped=template.kind==="index" || template.kind==="limit";
			if(template.kind==="series" || scoped && preset.length!==template.count){return -1;}
			let end=pos+1;
			for(let n=preset.length;n<template.count+Number(scoped);n++){
				end=consume(end,depth+1);
				if(end<0){return -1;}
			}
			return end;
		}
		for(let i=preset.length;i<(series?1:t.count-1) && parts.length>(series?1:t.count);i++){
			const end=consume(i,0);
			if(end<=i+1 || !series && parts.length-end<t.count-i-1){continue;}
			const at=parts[i].at;
			parts.splice(i,end-i,{raw:rest.slice(at,end===parts.length?undefined:parts[end].at-1).trimEnd(),at});
			implicitSlots.add(i);
		}
	}
	const last=t.count-1,inner=parts[last];
	const nested=t.kind!=="series" && !tail && inner && !atomic(inner.raw) && head(inner.raw,templates) &&
		(parts.length>t.count || text.endsWith(" "));
	if(nested){
		parts.splice(last,parts.length-last,{raw:rest.slice(inner.at),at:inner.at});
	}
	return {t,code,gap,parts,tail,nested,implicitSlots};
}

export type ParameterFrame={origin?:number;copied?:number[];inherited?:string[];earlierBlanks?:number;resolvedArgs?:string[];code:string;head?:string;index:number;grouped:boolean;args:string[];fragment:string};

export const copySlot=/(?:^| )\.(?= |[}]|$)/;
export function priorValues(code:string,source?:string){
	if(!source){return;}
	const native=callFields(source);
	if(native?.code!==code){return;}
	return native.fields.map(f=>source.slice(f.from,f.to));
}

// A single dot is an explicit reference to one corresponding parameter.
// Read a preceding complete call, never search past an unrelated term.
export function priorSource(prefix:string,templates:Templates,row?:Row,depth=0):string|undefined{
	if(depth>=maxCallDepth){return;}
	if(row && prefix.trim()===row.prefix.trim()){return row.source;}
	const term=precedingTerm(prefix);
	if(!term || term.startsWith("\\")){return term;}
	const prior=copySlot.test(term)?priorSource(prefix.slice(0,prefix.lastIndexOf(term)),templates,row,depth+1):undefined;
	const expanded=call(term,0,templates,withGroups(templates,notation,false),depth,undefined,prior);
	if(expanded && !expanded.missing && !expanded.tabstops.length){return expanded.insert.trimEnd();}
}

// Object references use the same adjacency rule as dot inheritance.
// A bare symbol or function can also be a previous mathematical object.
export function objectSource(prefix:string,templates:Templates,row?:Row){
	const prior=priorSource(prefix,templates,row);
	if(prior){return prior;}
	const term=precedingTerm(prefix);
	if(!term || head(term.split(" ")[0],templates)){return;}
	const script=scriptInput(term,templates,withGroups(templates,notation,false));
	if(script?.start===0 && !script.missing && !script.tabstops.length){return script.insert;}
	if(atomic(term)){return term;}
}

export function resolveObject(raw:string,local:string|undefined,previous:string|undefined,templates:Templates,v:Vocabulary):(ResultInsert & {layout?:ParameterLayout})|undefined{
	if(/^@next\b/.test(raw)){raw="@prev"+raw.slice(5);previous=v.next;}
	const result=objectReference(raw,local,previous,value=>{
		if(/[@?%$#&\r\n]|\\\\/.test(value)){return;}
		const parsed=parseParameters(value,templates,v);
		const script=scriptInput(value,templates,v);
		const result=parsed?.start===0?parsed:script?.start===0?script:undefined;
		if(result){return !result.missing && !result.tabstops.length?result.insert:undefined;}
		if(atomic(value)){return value;}
	},compoundArgument,v.again?.apply);
	if(result && raw.endsWith("?") && !raw.includes(":")){
		const call=derivativeInfo(result.insert)??callFields(result.insert);
		if(call){
			const args=call.fields.map(f=>result.insert.slice(f.from,f.to));
			const indices=call.fields.flatMap((f,i)=>f.to>f.from?[i]:[]);
			return {...result,layout:{code:call.code,args,indices}};
		}
	}
	return result;
}

// Read the prefix up to the caret, even inside an unfinished group. Use the
// same head, compact defaults, index normalization and tokenizer as expansion.
function frames(text:string,templates:Templates,depth:number):ParameterFrame[]{
	if(depth>=maxCallDepth){return [];}
	const current=splitCall(text,templates,true);
	if(!current){return [];}
	const {parts,tail,t,code,nested}=current;
	// During flat entry the next outer slot does not exist yet. Keep the
	// active path inside the child until its final argument is followed by a space.
	if(!tail){
		for(let i=0;i<Math.min(parts.length-1,t.kind==="series"?1:t.count-1);i++){
			const part=parts[i];
			if(!head(part.raw,templates) || atomic(part.raw)){continue;}
			const raw=parts.slice(i).map(p=>p.raw).join(" ");
			const child=frames(raw,templates,depth+1);
			if(child.length){return [{code:t.label,index:i,grouped:false,args:parts.slice(0,i).map(p=>p.raw),fragment:raw},...child];}
			break;
		}
	}
	const index=tail?Math.min(parts.length-1,t.count):parts.length-1;
	if(index>=t.count+Number(tail)){
		const last=namedTerms(text,templates)?.at(-1);
		return last?frames(last.text,templates,depth+1):[];
	}
	const raw=parts.slice(index).map(p=>p.raw).join(" ");
	const grouped=raw.startsWith("{");
	const path:ParameterFrame[]=[{code:t.label,index,grouped,args:parts.slice(0,index).map(p=>p.raw),fragment:raw,head:t.label===code?undefined:code}];
	if(grouped && !fields(raw)){
		const active=operands(raw,true)?.at(-1);
		if(active){path.push(...frames(active.text,templates,depth+1));}
	}else if(nested || (tail && index===t.count && !grouped)){
		path.push(...frames(raw,templates,depth+1));
	}
	return path;
}

export function parameterPath(before:string,templates:Templates,row?:Row){
	if(!templates.size || !before.includes(" ") || before.endsWith("  ")){return [];}
	// A closed earlier call must not hide the active term on the right.
	const line=before.slice(-maxInput);
	let offset=0;
	const openings:number[]=[];
	for(const token of line.matchAll(/\\(?:[a-zA-Z]+|.)|[{}()=+\-]/g)){
		const ch=token[0];
		if(ch==="{" || ch==="("){openings.push(token.index);}
		else if(ch==="}" || ch===")"){openings.pop();}
		else if("=+-".includes(ch) && !openings.length && callAt(line,token.index+1,templates)!==undefined){
			offset=token.index+1;
		}
	}
	for(const open of openings){
		if(line[open]==="(" && callAt(line,open+1,templates)!==undefined){offset=open+1;}
	}
	const tail=line.slice(offset);
	for(const match of tail.matchAll(headPattern)){
		if(!offset && before.length>maxInput && !match.index){continue;}
		const path=frames(tail.slice(match.index),templates,0);
		if(path.length){
			if(copySlot.test(tail.slice(match.index))){
				let origin=priorSource(line.slice(0,offset+match.index).split("\n").at(-1)!,templates,row);
				for(const frame of path){
					const values=priorValues(frame.code,origin);
					frame.inherited=values;
					frame.copied=frame.args.flatMap((a,i)=>a==="." && values?.[i]!==undefined?[i]:[]);
					origin=values?.[frame.index];
					frame.args=frame.args.map((a,i)=>a==="."?values?.[i]??a:a);
				}
			}
			// Only resolve the field used as evidence, and never turn the
			// letters in an unfinished template name into variable choices.
			const current=path.at(-1)!;
			// A preceding sibling or the other side of an equation may
			// contain holes that are no longer on the active call stack.
			if(line.includes("?") && line.endsWith(current.fragment)){
				const prior=line.slice(0,line.length-current.fragment.length);
				if(!/\\(?:text\w*|verb|operatorname)\b/.test(prior)){
					current.earlierBlanks=prior.match(/(?<= |\?)\?(?=[? }\)+=\-]|$)/g)?.length??0;
				}
			}
			const id=parameterRoles.get(current.code+"."+current.index)?.source;
			if(id!==undefined && !current.grouped){
				const raw=current.args[id]??"";
				const body=raw.startsWith("{") && raw.endsWith("}")?raw.slice(1,-1).trim():raw.includes(" ")?raw:"";
				if(body && head(body.split(" ")[0],templates)){
					const child=body.length<=192?call(body,0,templates,withGroups(templates,notation,false),1):undefined;
					current.resolvedArgs=current.args.slice();
					current.resolvedArgs[id]=child && !child.missing && !child.tabstops.length?child.insert:"";
				}
			}
			const parent=path[0].code==="binom" && nativeSum(tail.slice(0,match.index));
			return parent?[parent,...path]:path;
		}
	}
	return [];
}

// In a grouped bound, parse each complete top-level term. Leave literal
// TeX arguments, escaped operators and parenthesized subexpressions intact.
function groupedTerms(text:string,v:Vocabulary){
	let depth=0,from=0,insert="",missing=0;
	const dots:Dot[]=[];
	for(let n=0;n<=text.length;n++){
		const c=text[n];
		if(c==="\\" && n+1<text.length){n++;continue;}
		if(c==="{" || c==="(" || c==="["){depth++;continue;}
		if(c==="}" || c===")" || c==="]"){depth--;continue;}
		if(depth || (c!==undefined && !"+-=*/<>,".includes(c))){continue;}
		const raw=text.slice(from,n),term=raw.trim();
		if(c==="*" && v.scripts.has(text[n-1]) && parseNotation(raw+c,v)?.insert.endsWith("{*}")){continue;}
		if(c==="," && /[A-Za-z0-9*\\]/.test(text[n+1]??"") && canContinueIndex(raw,v)){continue;}
		const parsed=parseNotation(term,v);
		// A space also separates two fully scripted factors, for example
		// \Delta jfus Hjm,i k*. Keep TeX commands and names indivisible.
		if(parsed?.start && term[parsed.start-1]===" " && !parsed.missing && !/^[_^]/.test(parsed.insert)){
			const first=parseNotation(term.slice(0,parsed.start).trimEnd(),v);
			if(first?.start===0 && !first.missing && !/^[_^]/.test(first.insert)){
				const base=from+raw.indexOf(term);
				insert+=raw.replace(term,()=>first.insert+parsed.insert)+(c??"");
				dots.push(...first.dots.map(d=>({...d,offset:base+d.offset})),
					...parsed.dots.map(d=>({...d,offset:base+parsed.start+d.offset})));
				from=n+1;
				continue;
			}
		}
		// In an explicit group, separate factors only at a typed space.
		// Do not guess whether a run of letters denotes a product.
		if(parsed?.start!==0 && /^(?:[A-Za-z0-9]+ +)+[A-Za-z0-9]+$/.test(term)){
			const factors=term.split(/( +)/);
			let offset=from+raw.indexOf(term);
			const rendered=factors.map(factor=>{
				const part=parseNotation(factor,v),base=offset;
				offset+=factor.length;
				if(!part || part.start || part.missing || /^[_^]/.test(part.insert)){return factor;}
				dots.push(...part.dots.map(d=>({...d,offset:base+d.offset})));
				return part.insert;
			});
			insert+=raw.replace(term,()=>rendered.join(""))+(c??"");
			from=n+1;
			continue;
		}
		if(parsed && (parsed.start===0 || term.slice(0,parsed.start).trimEnd().endsWith("}")) && !/^[_^]/.test(parsed.insert)){
			const start=from+raw.indexOf(term)+parsed.start;
			insert+=text.slice(from,start)+parsed.insert+text.slice(start+term.length-parsed.start,n);
			dots.push(...parsed.dots.map(d=>({...d,offset:start+d.offset})));
			missing+=parsed.missing;
		}else{insert+=raw;}
		insert+=c??"";
		from=n+1;
	}
	return {insert,dots,missing};
}

// A multi-term argument must retain its scope after the input braces go away.
export function compoundArgument(value:string){
	let depth=0;
	for(const [token] of value.matchAll(/\\(?:[a-zA-Z]+|.)|[{}()[\]+=*/,-]/g)){
		if("({[".includes(token)){depth++;}
		else if(")}]".includes(token)){depth--;}
		else if(!depth && (token.length===1 || /^\\(?:pm|mp|times|cdot|div)$/.test(token))){return true;}
	}
	return false;
}

// A bare grouped template opens its fields. A compact sum or limit
// already has bounds and needs only the expression that follows.
function asCall(text:string,templates:Templates){
	const op=head(text,templates);
	if(!op){return text;}
	const {kind,count}=op.template;
	return text+((kind==="limit" || kind==="index") && op.preset.length===count?" ?":" ");
}

// Split only adjacent explicit groups, never the braces of a TeX macro.
// Hints can read the last unfinished operand without expanding its siblings.
function operands(raw:string,partial=false){
	const parts:{at:number;text:string;separator:string}[]=[];
	let at=0;
	while(at<raw.length){
		if(raw[at]!=="{"){return;}
		let level=1,end=at+1;
		for(;end<raw.length && level;end++){
			if(raw[end]==="\\"){end++;continue;}
			if(raw[end]==="{"){level++;}
			if(raw[end]==="}"){level--;}
		}
		if(level && !partial){return;}
		const separator=/^[+\-=* ]?/.exec(raw.slice(end))![0];
		parts.push({at:at+1,text:raw.slice(at+1,level?end:end-1),separator});
		at=end+separator.length;
	}
	return parts;
}

export function callAt(text:string,at:number,templates:Templates){
	const name=/^ *([A-Za-z][A-Za-z0-9]*) /.exec(text.slice(at));
	if(name && head(name[1],templates)){return at+name[0].indexOf(name[1]);}
}

// Within a delimited argument, a second named call disambiguates a
// sum/difference from arithmetic in the preceding call's last argument.
function namedTerms(text:string,templates:Templates){
	const parts:NonNullable<ReturnType<typeof operands>>=[];
	let at=0,level=0;
	for(const token of text.matchAll(/\\(?:[a-zA-Z]+|.)|[{}()[\]+-]/g)){
		const ch=token[0];
		if("({[".includes(ch)){level++;}
		else if(")}]".includes(ch)){level--;}
		else if(!level && (ch==="+" || ch==="-")){
			const next=token.index+1;
			const name=callAt(text,next,templates);
			if(name===undefined){continue;}
			parts.push({at,text:text.slice(at,token.index).trimEnd(),separator:ch});
			at=name;
		}
	}
	if(!level && parts.length){
		parts.push({at,text:text.slice(at),separator:""});
		return parts;
	}
}

function sequence(parts:NonNullable<ReturnType<typeof operands>>,start:number,templates:Templates,v:Vocabulary,depth:number,parent?:ParameterFrame){
	const values:(string|Parsed)[]=[],dots:Dot[]=[];
	for(const part of parts){
		const child=call(asCall(part.text,templates),start+part.at,templates,v,depth,parent);
		if(!child || child.missing){return;}
		values.push(child,part.separator);
		dots.push(...child.dots);
	}
	return {...combine(values),dots,missing:0};
}

// Each occurrence has its own fields, even for two identical calls.
// Native links within an occurrence survive, with just one final exit.
export function combine(values:(string|(ResultInsert & {layout?:ParameterLayout}))[]){
	let insert="";
	const tabstops:TabstopSpec[]=[],owners:Slot[]=[];
	const shared=new Map<number,number>();
	let next=0;
	for(const child of values){
		if(typeof child==="string"){insert+=child;continue;}
		const ids=new Map<number,number>();
		for(const [i,stop] of child.tabstops.slice(0,-1).entries()){
			const id=stop.index[0];
			const group=stop.link?shared:ids,key=stop.link??id;
			if(!group.has(key)){group.set(key,next++);}
			tabstops.push({...stop,index:[group.get(key)!],from:insert.length+stop.from,to:insert.length+stop.to});
			owners.push(owner(child.layout,i));
		}
		insert+=child.insert;
	}
	if(tabstops.length){tabstops.push({index:[next],from:insert.length,to:insert.length});}
	return {insert,tabstops,layout:mixed(owners)};
}

// Explicit labels are local to one expansion. Anonymous ? still belongs
// to its own parameter and keeps the template's original default.
export function linkedValue(value:string):ResultInsert|undefined{
	if(!/\?[1-9]/.test(value) || /\\(?:text\w*|operatorname|mathrm|label|url)\b/.test(value)){return;}
	const tabstops:TabstopSpec[]=[];
	let insert="",end=0;
	const ids=new Map<number,number>();
	for(const m of value.matchAll(/\?([1-9])(?!\d)/g)){
		if(value!==m[0] && !(/[_^]\{(?:(?:[a-zA-Z0-9]+|\?[1-9]),)*$/.test(value.slice(0,m.index)) &&
			/^(?:,(?:[a-zA-Z0-9]+|\?[1-9]))*\}/.test(value.slice(m.index+2)))){return;}
		insert+=value.slice(end,m.index);
		const link=Number(m[1]);
		if(!ids.has(link)){ids.set(link,ids.size);}
		tabstops.push({from:insert.length,to:insert.length,index:[ids.get(link)!],link});
		end=m.index+2;
	}
	if(!tabstops.length){return;}
	insert+=value.slice(end);
	tabstops.push({from:insert.length,to:insert.length,index:[ids.size]});
	return {insert,tabstops};
}

// Wrappers and repeated scripts can reorder the rendered groups. Use
// collision-free local references until rendering is complete, then build
// offsets in output order. No reference is ever inserted in the document.
export function scriptInput(text:string,templates:Templates,v:Vocabulary,inside=false,depth=0){
	const children=new Map<string,Parsed>();
	const plain=parseNotation(text,!text.includes("{") || /[\uE000-\uE0FF]/.test(text)?v:{...v,resolveGroup(value){
		const nested=call(asCall(value,templates),0,templates,v,depth+1);
		if(!nested || nested.missing){return groupedTerms(value,v).insert;}
		if(!nested.tabstops.length){return nested.insert.trimEnd();}
		if(children.size>=256){return value;}
		const key=String.fromCharCode(0xE000+children.size);
		children.set(key,nested);
		return key;
	}},inside);
	if(!plain){return;}
	// A detached pair has no base. Keep it literal; inherited edits use
	// siblingScript with an actual prior operand and remain available.
	if(!inside && /^[jk]{2}$/.test(text.slice(plain.start)) &&
		(!plain.start || /[=+(,;{-]/.test(text[plain.start-1]))){return;}
	if(!children.size){
		const fields=linkedValue(plain.insert);
		return {...plain,tabstops:fields?.tabstops??[],insert:fields?.insert??plain.insert,safe:!fields && plain.safe,layout:undefined};
	}
	const parts=plain.insert.split(/([\uE000-\uE0FF])/).map(part=>children.get(part)??linkedValue(part)??part);
	const result=combine(parts);
	if(result.insert.length>4096 || result.tabstops.length>97){return;}
	return {...plain,...result,safe:plain.safe && !result.tabstops.length};
}

function owner(layout:ParameterLayout|undefined,i:number):Slot{
	return layout?.owners?.[i]??{trail:layout?.trail,layout:layout??{code:"",args:[],indices:[]},index:layout?.indices[i]??i};
}
// Display ancestry never changes semantic inference or Tab ownership.
export function fieldTrail(layout:ParameterLayout,pos:number):FieldRole[]{
	const slot=owner(layout,pos);
	return [...slot.trail??[],{code:slot.layout.code,index:slot.index}].filter(f=>f.code);
}

function mixed(owners:Slot[]):ParameterLayout{
	return {code:"",args:[],indices:owners.map((_,i)=>i),owners};
}

// A bare replacement script is otherwise invalid as an argument. Only
// inherit a single atom with the same side already written. Braced input
// always keeps its literal meaning.
function referenceIndex(code:string,index:number){
	if(code==="frac" && index===1){return 0;}
	const shape=gridShape(code);
	if(!shape || index<1 || index>=shape.rows*shape.cols){return;}
	// Stay within the row, except at the first column. Cases always
	// inherit from the same column, never from the adjacent condition.
	if(!shape.cases && index%shape.cols){return index-1;}
	if(index>=shape.cols){return index-shape.cols;}
}

export function inheritedScript(frame:ParameterFrame,v:Vocabulary):string|undefined{
	const {code,index,args,fragment}=frame;
	if(frame.grouped || !/^[jk]/.test(fragment)){return;}
	const ref=referenceIndex(code,index);
	if(ref===undefined){return;}
	let target=args[ref];
	if(!target){return;}
	if(/^[jk][a-zA-Z0-9*]/.test(target)){
		const expanded=inheritedScript({...frame,index:ref,fragment:target},v);
		if(expanded){target=expanded;}
	}
	if(target.startsWith("{") && target.endsWith("}")){target=target.slice(1,-1);}
	const parsed=parseNotation(target,v);
	if(parsed?.start===0 && !parsed.missing && !/^[_^]/.test(parsed.insert)){target=parsed.insert;}
	return siblingScript(target,fragment,v);
}

function siblingScript(target:string,modifier:string,v:Vocabulary){
	if(!/^[jk][a-zA-Z0-9*]+(?:,[a-zA-Z0-9]+)*$/.test(modifier)){return;}
	const obj=readObject(target,0,target.length);
	if(!obj || obj.to!==target.length || obj.fields.length || !obj.scripts.length){return;}
	const parsed=parseNotation(modifier,v);
	if(!parsed || parsed.start || !/^[_^]\{[^{}]+\}$/.test(parsed.insert)){return;}
	for(const field of obj.scripts){
		const from=field.from-(target[field.from-1]==="{"?2:1);
		if(target[from]!==parsed.insert[0]){continue;}
		return target.slice(0,from)+parsed.insert+target.slice(field.to+(target[field.from-1]==="{"?1:0));
	}
}

type Operand={index:number;body:ResultInsert & {layout?:ParameterLayout}};

export function bindOperand(text:string,templates:Templates,v:Vocabulary,operand:Operand){
	return call(text,0,templates,v,0,undefined,undefined,operand);
}

function call(text:string,start:number,templates:Templates,v:Vocabulary,depth:number,parent?:ParameterFrame,previous?:string,operand?:Operand):Parsed|undefined{
	if(depth>=maxCallDepth){return;}
	const current=splitCall(text,templates);
	if(!current){return;}
	const {t,code,gap,parts,tail,nested}=current;
	if(t.kind==="series"){v={...v,series:true,runningIndex:code==="iseq"?"i":undefined};}
	const inherited=t.kind==="pattern"
		?Array.from({length:t.count},(_,id)=>{
			const f=t.tabstops.find(s=>s.index[0]===id)!;
			return t.insert.slice(f.from,f.to);
		}):copySlot.test(text)?priorValues(t.label,previous):undefined;
	if(tail && parts.length>t.count+1){
		const rest=parts.splice(t.count);
		const raw=rest.map(f=>f.raw).join(" ");
		if(!head(rest[0].raw,templates) && parseNotation(raw,v)?.start!==0 &&
			!rest.every(f=>f.raw.startsWith("{") && f.raw.endsWith("}"))){return;}
		parts.push({raw,at:rest[0].at});
	}
	if(parts.length>t.count+Number(tail)){
		const terms=depth>0 && namedTerms(text,templates);
		const row=terms && sequence(terms,start,templates,v,depth+1,parent);
		if(row){return {...row,start,code,additive:true,safe:!row.tabstops.length};}
		return;
	}
	// A one-sided limit can include a grouped expression or an editable target.
	const target=t.kind==="limit"?parts[1]:undefined;
	const direction=target?.raw.match(/^.+([+-])$/)?.[1];
	if(direction && target){target.raw=target.raw.slice(0,-1);}
	if(operand && parts[operand.index]?.raw!=="?"){return;}
	const values:((ResultInsert & {layout?:ParameterLayout})|undefined)[]=[];
	const dots:Dot[]=[];
	let missing=0;
	for(const [index,{raw,at}] of parts.entries()){
		if(operand?.index===index){values.push(operand.body);continue;}
		const runningIndex=tail && index===t.count?boundName(t.label,values[0]?.insert??""):v.runningIndex;
		const variable=differential(raw,t.label,index);
		if(variable){values.push({insert:variable,tabstops:[]});continue;}
		if(objectToken.test(raw)){
			const prior=values.at(-1);
			const local=index===0?v.enclosing??v.previous:prior && !prior.tabstops.length?prior.insert:undefined;
			let value=resolveObject(raw,local,v.previous,templates,v);
			if(!value || missing){return;}
			const slot=t.tabstops.find(s=>s.index[0]===index);
			if(t.kind!=="grid" && (!slot || t.insert[slot.from-1]!=="{") && compoundArgument(value.insert)){
				value=combine(["\\left(",value,"\\right)"]);
			}
			values.push(value);
			continue;
		}
		if(referenceToken.test(raw)){
			const value=argumentReference(raw,t.label,index,values.map(f=>f && !f.tabstops.length?f.insert:undefined),v.enclosing);
			if(!value || missing){return;}
			values.push({insert:value,tabstops:[]});
			continue;
		}
		const linked=raw.includes("?")?linkedValue(raw):undefined;
		if(linked && (raw.startsWith("?") || !raw.startsWith("{") && atomic(raw.replace(/\?[1-9]/g,"1")))){
			values.push(linked);
			continue;
		}
		if(raw==="."){
			const prior=inherited?.[index];
			if(prior===undefined || (!prior && !(t.kind==="index" && index===1))){return;}
			values.push({insert:prior,tabstops:[]});
			continue;
		}
		if(t.kind==="index" && index===1 && raw==="{}"){
			values.push({insert:"",tabstops:[]});
			continue;
		}
		if(t.kind==="series" && index===2){
			values.push({insert:raw,tabstops:[]});
			continue;
		}
		if(raw==="?"){
			if(index===t.count && tail){
				values.push({insert:"",layout:{code:t.label,args:values.map(v=>v?.insert),indices:[index]},tabstops:[{index:[0],from:0,to:0},{index:[1],from:0,to:0}]});
				continue;
			}
			if(index>=t.count){return;}
			values.push(undefined);
			continue;
		}
		const grouped=raw.startsWith("{") && raw.endsWith("}");
		const content=grouped?raw.slice(1,-1):raw;
		const key=(!grouped && raw.includes("@") && boundScript(raw,runningIndex)) || content.trim();
		if(!key.trim() || /[\r\n$%&#]/.test(key) || /\\(?:begin|end|input|include|def|require|label|tag)\b/.test(key)){return;}
		const offset=start+gap+1+at+Number(grouped)+content.indexOf(key);
		const short=compact(key,templates);
		const implicit=current.implicitSlots.has(index) || nested && index===t.count-1;
		const unfinished=(implicit || index===t.count) && text.endsWith(" ") && head(key,templates);
		const nestedKey=grouped?asCall(key,templates):unfinished?key+" ":key;
		const bound=t.kind==="index" && index===t.count
			?{code,index,args:parts.slice(0,index).map(p=>p.raw),grouped:false,fragment:""}:undefined;
		const terms=grouped?operands(raw):undefined;
		if(grouped && !terms){return;}
		const multiple=terms && terms.length>1;
		const prior=values.at(-1);
		const childV=key.includes("@")?{...v,runningIndex,enclosing:index===0?v.enclosing:
			!missing && prior && !prior.tabstops.length?prior.insert:undefined}:v;
		const inner=multiple?sequence(terms,start+gap+1+at,templates,childV,depth+1,bound)
			:short || grouped || implicit || index===t.count?call(short??nestedKey,offset,templates,childV,depth+1,bound,inherited?.[index]):undefined;
		if(!inner && (multiple || implicit || (grouped && head(key.split(" ")[0],templates)))){return;}
		const script=inner?undefined:scriptInput(key,templates,childV,false,depth);
		let value=key;
		if(inner){
			// Keep a sum inside the scope of an unbraced operator.
			const slot=t.tabstops.find(s=>s.index[0]===index);
			const wrap="additive" in inner && inner.additive && t.kind!=="grid" &&
				(!slot || t.insert[slot.from-1]!=="{" || t.insert[slot.to]!=="}");
			values.push(wrap?combine(["\\left(",inner,"\\right)"]):inner);
			dots.push(...inner.dots);missing+=inner.missing;
			continue;
		}else if(script?.start===0 && !/^[_^]/.test(script.insert)){
			value=script.insert;
			dots.push(...script.dots.map(d=>({...d,offset:d.offset+offset})));
			missing+=script.missing;
			if(script.tabstops.length){values.push(script);continue;}
		}else if(/^[+-]?oo$/.test(key)){value=key.replace("oo","\\infty");}
		else if(grouped){
			const terms=groupedTerms(key,v);
			value=terms.insert;
			dots.push(...terms.dots.map(d=>({...d,offset:offset+d.offset})));
			missing+=terms.missing;
		}else if(v.series && key.includes("?") && atomic(key.replace("?","1"))){
			// Validate the exact marker position after composing the whole term.
			value=key;
		}else if(!atomic(key) && /^[jk][a-zA-Z0-9*]/.test(key)){
			const ref=referenceIndex(t.label,index);
			const source=ref===undefined?undefined:values[ref];
			const inherited=source && !source.tabstops.length && siblingScript(source.insert,key,v);
			if(!inherited && (t.kind==="grid" || index>0 && !source || !/^[jk]{2}$/.test(key))){return;}
			value=inherited||key;
		}else if(!atomic(key) && !(t.kind==="grid" && /^[A-Za-z][<>]=?-?\d+(?:\.\d+)?$/.test(key))){return;}
		// A power already present on the differentiation variable must
		// be grouped before the template adds its own order.
		if(index===1 && ((t.kind==="logarithm" || direction) && compoundArgument(value) || direction && value.includes("^"))){
			value="\\left("+value+"\\right)";
		}
		if(index===t.count-1 && t.kind==="order" &&
			(value.includes("^") || /^[a-zA-Z0-9]+[+-]/.test(value))){
			value="\\left("+value+"\\right)";
		}
		values.push(linkedValue(value)??{insert:value,tabstops:[]});
	}
	if(t.kind==="series"){
		if(!values[0] || missing || values.slice(1).some(value=>!value || value.tabstops.length)){return;}
		const slots=values[0].tabstops.slice(0,-1);
		if(slots.length && (!parts[0].raw.includes("?") || new Set(slots.map(s=>s.index[0])).size!==1)){return;}
		const row=seriesInput(code,values[0].insert,values[1]?.insert,values[2]?.insert,slots);
		if(!row || row.insert.length>4096){return;}
		return {...row,start,code,dots,missing,safe:!row.tabstops.length};
	}
	if(t.kind!=="grid" && values.length===1 && t.count>1 && !values[0] && !text.endsWith(" ")){return;}
	// Only omitted fields may receive a new default. Explicit ? keeps the
	// original template, and every proposed value remains a live Tab stop.
	const advice=v.contextual!==false && values.length<t.count && values.every(value=>value && !value.tabstops.length)
		?advise(t.label,values.length,values.map(value=>value!.insert),parent && boundName(parent.code,parent.args[0])):undefined;
	const result=bind(t,values,direction,advice?.preferred);
	if(result.insert.length>4096 || result.tabstops.length>97){return;}
	if(t.kind==="logarithm" && values[0] && !values[0].tabstops.length){
		const base=values[0].insert;
		const command=base==="e"?"\\ln":base==="10"?"\\lg":undefined;
		const prefix="\\log_{"+base+"}";
		if(command && result.insert.startsWith(prefix)){
			const shift=command.length-prefix.length;
			result.insert=command+result.insert.slice(prefix.length);
			result.tabstops=result.tabstops.map(s=>({...s,from:s.from+shift,to:s.to+shift}));
		}
	}
	// Keep the owning frame of each stop even across sibling calls.
	let fields:ParameterLayout|undefined;
	if(result.tabstops.length){
		const local={...layout(t,values.map(v=>v?.insert)),parent};
		const owners:Slot[]=[];
		// Describe embedded arguments relative to the next outer field.
		// These distances survive nesting, earlier edits and sibling calls.
		const children:ChildRange[]=[];
		for(const stop of t.tabstops){
			const id=stop.index[0],child=values[id];
			if(child){
				const count=child.tabstops.length-1;
				if(count>0){
					children.push({arg:id,back:owners.length,count,left:child.tabstops[0].from,
						right:child.insert.length-child.tabstops[count-1].to});
				}
				for(let i=0;i<count;i++){
					const slot=owner(child.layout,i);
					owners.push({...slot,trail:[{code:t.label,index:id},...slot.trail??[]]});
				}
			}else if(id<t.count){
				owners.push({layout:local,index:id,children:children.map(c=>({...c,back:owners.length-c.back}))});
			}
		}
		const first=owners[0];
		fields=first && owners.every(o=>o.layout===first.layout)
			?{...first.layout,trail:first.trail}:mixed(owners);
	}
	return {...result,layout:fields,code,start,dots,missing,safe:!result.tabstops.length && !missing && !inherited && !text.includes("@")};
}

// Use the same complete templates inside an explicit script group.
export function withGroups(templates:Templates,v:Vocabulary,contextual=true):Vocabulary{
	v={...v,contextual};
	return {...v,resolveGroup(text){
		const nested=call(text,0,templates,v,1);
		if(nested && !nested.tabstops.length && !nested.missing){return nested.insert.trimEnd();}
		return groupedTerms(text,v).insert;
	}};
}

export function parseParameters(before:string,templates:Templates,v:Vocabulary):Parsed|undefined{
	if(!templates.size || (!before.includes(" ") && !before.includes("@") && !/\d[a-zA-Z]{2}$/.test(before))){return;}
	const from=Math.max(0,before.length-maxInput);
	const tail=before.slice(from);
	const rowStart=v.row && tail.startsWith(v.row.prefix) && objectToken.test(tail.slice(v.row.prefix.length))?v.row.prefix.length:0;
	const objects=rowStart || /(?:^|[ =+,;\-{])@[a-z:?]/.test(tail);
	if(objects){
		const match=/(?:^|[=+,;\-] *)@(?=[a-z:?])/.exec(tail);
		const start=rowStart || (match?match.index+match[0].length-1:undefined);
		if(start!==undefined){
			const raw=tail.slice(start);
			const previous=start?objectSource(tail.slice(0,start),templates,v.row):v.previous;
			const value=resolveObject(raw,v.enclosing??previous,previous,templates,v);
			if(value){return {code:"",...value,dots:[],start:from+start,missing:0,safe:false};}
			if(!start){return;}
		}
		// An unfinished replacement owns its contents. Wait for the closing
		// brace (including an editor-paired one) before expanding a suffix.
		const edit=/@(?:[a-z]+\.)*[a-z]*:[a-z]+\{/g;
		for(const m of tail.matchAll(edit)){
			if(!readObject(tail,m.index+m[0].length-1,tail.length)){return;}
		}
	}
	const higher=tail.match(/(?<![a-zA-Z0-9_\\^.])[a-z]{2,12}(?:[2-9]|[1-9]\d)[a-zA-Z]{2}$/);
	for(const m of tail.matchAll(headPattern)){
		if(from && !m.index || tail[m.index-1]==="@"){continue;}
		const parent=m[0]==="binom"?nativeSum(tail.slice(0,m.index)):undefined;
		const phrase=tail.slice(m.index);
		const previous=copySlot.test(phrase)?(m.index?priorSource(tail.slice(0,m.index),templates,v.row):v.previous):undefined;
		const vocabulary=objects && m.index?{...v,previous:objectSource(tail.slice(0,m.index),templates,v.row)}:v;
		const result=call(phrase,from+m.index,templates,vocabulary,0,parent,previous);
		if(result){return result;}
	}
	if(higher && (!from || higher.index)){
		const phrase=compact(higher[0],templates);
		if(phrase){return call(phrase,before.length-higher[0].length,templates,v,0);}
	}
}
