import {atomEnd,readObject,type Span} from "./mathObjects";
import {precedingTerm} from "./callFields";
import {outerLevel} from "./notation";
import {objectSource,copySlot,callAt,combine,maxCallDepth,maxInput,parseParameters,scriptInput,type Templates,type ParameterLayout} from "./parameters";
import type {ResultInsert} from "./nodes";

type Piece=ResultInsert & {layout?:ParameterLayout};
type Change=Span & {piece:Piece};

// Only explicit Tab may reach back across terms. Work on a balanced local
// region and leave an already written prefix outside the replacement.
export function expressionInput(text:string,templates:Templates,v:Parameters<typeof scriptInput>[2],selected=false){
	if(text.length>maxInput || /[\r\n%$&#]|\\\\|\\(?:text\w*|operatorname|url|href|label|tag|ce|pu|verb|begin|end|input|def)\b/.test(text) ||
		!/[=+()\\-]/.test(text) || !outerLevel(text)){return;}
	const changes:Change[]=[];
	let budget=96;
	function replace(from:number,to:number,piece:Piece){
		if(piece.insert!==text.slice(from,to)){changes.push({from,to,piece});}
	}
	function visit(from:number,to:number,depth:number){
		if(depth>=maxCallDepth || --budget<0){return;}
		while(from<to && text[from]===" "){from++;}
		while(to>from && text[to-1]===" "){to--;}
		if(from>=to){return;}
		const raw=text.slice(from,to);
		// A successful full call owns arithmetic in its arguments. In
		// particular frac 1 T-1 must not become a difference of terms.
		const lastChange=changes.at(-1);
		const objects=/@[a-z:?]/.test(raw);
		const adjacent=(raw.includes(" .") || objects) && from?precedingTerm(text.slice(0,from)):undefined;
		const changed=adjacent && lastChange &&
			adjacent===text.slice(lastChange.from,lastChange.to) && /^ *[+=-] *$/.test(text.slice(lastChange.to,from));
		const previous=changed && !lastChange.piece.tabstops.length?lastChange.piece.insert.trimEnd():
			adjacent && objects?objectSource(text.slice(0,from),templates,v.row):adjacent;
		const call=parseParameters(raw,templates,adjacent?{...v,previous}:v);
		if(call?.start===0 && !call.missing && !/\\(?:[dt]?frac|sqrt)\s*[{[]/.test(raw)){
			replace(from,to,call);
			return;
		}
		const cuts:number[]=[],named:number[]=[],relations:number[]=[];
		const groups:Span[]=[];
		for(let i=from;i<to;){
			const ch=text[i];
			if(ch==="=" || ((ch==="+" || ch==="-") && i>from && !/[=+^-]/.test(text[i-1]) && (text[i-1]!==" " || text[i+1]===" "))){
				if(ch==="="){relations.push(i);}
				else if(callAt(raw,i+1-from,templates)!==undefined){named.push(i);}
				else{cuts.push(i);}
				i++;
				continue;
			}
			if(ch==="(" || ch==="[" || ch==="{" || ch==="\\"){
				const object=readObject(text,i,to);
				if(!object){return;}
				if(ch!=="{" || (i>from && /[_^]/.test(text[i-1]))){groups.push(...object.fields);}
				groups.push(...object.scripts.filter(s=>text[s.from-1]==="{"));
				i=object.to;
			}else{i=atomEnd(text,i,to);}
		}
		const boundaries=relations.length?relations:named.length?named:cuts;
		if(boundaries.length){
			let start=from;
			for(const cut of boundaries){
				visit(start,cut,depth+1);
				start=cut+1;
			}
			visit(start,to,depth+1);
			return;
		}
		const script=scriptInput(raw,templates,v);
		if(script && (script.safe || selected || script.tabstops.length || /^\w[jk][A-Za-z0-9]+(?:,[A-Za-z0-9]+)+$/.test(raw)) && !script.missing && !/^[_^]/.test(script.insert) &&
			(!script.start || raw.slice(0,script.start).trimEnd().endsWith("}"))){
			replace(from+script.start,to,script);
			return;
		}
		if(!groups.length){
			if(call && !call.missing && /^[A-Za-z0-9\\ ]+$/.test(raw.slice(0,call.start))){
				replace(from+call.start,to,call);
			}
			return;
		}
		// A trailing product, e.g. frac A R(frac 1 T-frac 1 U).
		// Keep the group itself, including any explicit sizing commands.
		const last=groups.at(-1)!;
		if(text[last.from-1]==="(" && (last.to===to-1 || text.slice(last.to,to)==="\\right)")){
			const left=last.from-1;
			const end=text.slice(from,left).endsWith("\\left")?left-5:left;
			visit(from,end,depth+1);
			visit(last.from,last.to,depth+1);
			return;
		}
		const before=changes.length;
		for(const group of groups){visit(group.from,group.to,depth+1);}
		// A native argument can itself finish a pending outer call.
		// Reparse only if all its child fields are already complete.
		const children=changes.slice(before);
		if(children.some(c=>c.piece.tabstops.length)){return;}
		let normalized=raw;
		for(const c of children.reverse()){
			normalized=normalized.slice(0,c.from-from)+c.piece.insert+normalized.slice(c.to-from);
		}
		const outer=children.length?parseParameters(normalized,templates,v):call;
		if(outer?.start===0 && !outer.missing){
			changes.length=before;
			replace(from,to,outer);
		}
	}
	visit(0,text.length,0);
	if(!changes.length || budget<0){return;}
	const start=selected?0:changes[0].from;
	const parts:(string|Piece)[]=[];
	let at=start;
	for(const change of changes){
		if(change.from<at){return;}
		parts.push(text.slice(at,change.from),change.piece);
		at=change.to;
	}
	parts.push(text.slice(at));
	const result=combine(parts);
	if(copySlot.test(result.insert) || /(?:^|[ =+,;\-])@[a-z:?]/.test(result.insert) || result.insert.length>4096 || result.tabstops.length>97){return;}
	return {...result,start,missing:0,safe:false,dots:[]};
}
