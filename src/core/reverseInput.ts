import {callFields} from "./callFields";
import {selectionSpans,type Span} from "./mathObjects";
import {outerLevel} from "./notation";
import {maxInput,maxCallDepth,parseParameters,scriptInput,withGroups,type Templates} from "./parameters";
import {notation} from "../snippets/notation";

// A sum of complete calls may itself be an argument. Do not split signs
// inside groups or an ordinary final argument like "frac 1 x-y".
function terms(text:string,native:boolean){
	const pieces:string[]=[];
	let depth=0,start=0;
	for(const m of text.matchAll(/\\(?:[A-Za-z]+|.)|[{}()[\]+-]/g)){
		const c=m[0];
		if("({[".includes(c)){depth++;}
		else if(")}]".includes(c)){depth--;}
		else if(!depth && (c==="+" || c==="-") &&
			(native?text[m.index+1]==="\\":/^[a-zA-Z][a-zA-Z0-9]+ /.test(text.slice(m.index+1)))){
			pieces.push(text.slice(start,m.index),c);
			start=m.index+1;
		}
	}
	if(start && pieces.length<=30){return [...pieces,text.slice(start)];}
}

// One complete local expression. No suffix expansion, implicit edits to
// neighbouring terms, dynamic replacements or live stops in the input box.
export function expandDraft(input:string,templates:Templates):string|undefined{
	if(!input || input.length>maxInput || /[\r\n$%&#?]|\\\\|\\(?:begin|end|text\w*|operatorname|tag|label|url|href|verb|input|include|def|write|catcode|csname|directlua|require)\b/.test(input) || !outerLevel(input)){return;}
	const pieces=terms(input,false);
	if(pieces){
		const values=pieces.map((s,i)=>i%2?s:expandDraft(s,templates));
		if(values.every(Boolean)){
			const joined=values.join("");
			if(joined.length<=maxInput){return joined;}
		}
		return;
	}
	const v=withGroups(templates,notation,false);
	const call=parseParameters(input,templates,v);
	const plan=call?.start===0?call:scriptInput(input,templates,v);
	if(plan?.start===0 && !plan.missing && !plan.tabstops.length && plan.insert.length<=maxInput &&
		!/[\r\n$%&#?]|\{\s*\}|\\(?:begin|end)\b/.test(plan.insert) && outerLevel(plan.insert)){return plan.insert;}
}

// Shorten from the leaves up. A spelling is usable only if the forward
// parser reproduces every byte, including spaces, braces and script order.
export function reverseInput(text:string,templates:Templates):string|undefined{
	if(text.length>maxInput || !text || /[\r\n$%&#?]/.test(text)){return;}
	let budget=48;
	function visit(value:string,depth:number):string|undefined{
		if(depth>=maxCallDepth || --budget<0){return;}
		const call=callFields(value);
		if(!call){
			const pieces=terms(value,true);
			if(pieces){
				const values=pieces.map((s,i)=>i%2?s:visit(s,depth+1));
				const draft=values.join("");
				if(values.every(Boolean) && expandDraft(draft,templates)===value){return draft;}
				return;
			}
			if(!/^[a-zA-Z](?:[_^]\{[a-zA-Z0-9*,]+\}){1,2}$/.test(value)){return;}
			const script=value.replace(/([_^])\{([^{}]+)\}/g,(_,sign,body)=>(sign==="_"?"j":"k")+body);
			if(expandDraft(script,templates)===value){return script;}
			return;
		}
		let head=call.code==="root"?"sqrt":call.code;
		const args=call.fields.map(({from,to})=>value.slice(from,to));
		if(head==="int" && /^\d$/.test(args[0]) && /^(?:\d|\\infty)$/.test(args[1])){
			head+=args.splice(0,2).join("").replace("\\infty","oo");
		}
		if((head==="sum" || head==="prod") && /^i=\d$/.test(args[0]) && /^[a-zA-Z0-9]$/.test(args[1])){
			head+=args[0].slice(-1)+args[1];args.splice(0,2);
		}
		const parts=args.map(arg=>{
			if(!arg){return "{}";}
			const child=visit(arg,depth+1);
			if(child){return child.includes(" ")?"{"+child+"}":child;}
			return /^(?:[a-zA-Z]|-?\d+(?:\.\d+)?|\\[a-zA-Z]+)$/.test(arg)?arg:"{"+arg+"}";
		});
		const draft=[head,...parts].join(" ");
		if(expandDraft(draft,templates)===value){return draft;}
	}
	return visit(text,0);
}

export function draftTarget(source:string,bounds:Span,selection:Span,templates:Templates){
	if(selection.from<bounds.from || selection.to>bounds.to || selection.to-selection.from>maxInput){return;}
	const spans=selection.from===selection.to?[...selectionSpans(source,bounds.from,bounds.to,selection.from),bounds]:[selection];
	for(const span of spans){
		if(span.to-span.from>maxInput){continue;}
		const text=source.slice(span.from,span.to);
		const draft=reverseInput(text,templates);
		if(draft){return {...span,draft,text};}
	}
}
