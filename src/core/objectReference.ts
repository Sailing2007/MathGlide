import {callFields} from "./callFields";
import {atomEnd,readObject,type Span} from "./mathObjects";
import {complete} from "./reuse";

const roles:Record<string,string[]>={
	frac:["num","den"],binom:["num","den"],sqrt:["body"],root:["degree","body"],
	pd:["body","var"],dd:["body","var"],cpd:["body","var","fixed"],
	sum:["low","high","body"],prod:["low","high","body"],int:["low","high","body","var"]
};
const names=new Set([...Object.keys(roles),...Object.values(roles).flat(),"sub","sup"]);
export const objectToken=/^@(?:[a-z]+(?=\b)|:)/;
const unsafe=/[?@]|\\(?:text\w*|operatorname|verb|url|label|tag|begin|end|input|include|write|def|catcode|require|csname)\b|[+\-=*/]$/;
const binder=/\\(?:sum|prod|lim[a-z]*|o?i+nt|bigcup|bigcap|forall|exists)(?![A-Za-z])/;
function valid(value:string){
	return value.length<=512 && !unsafe.test(value) && complete(value);
}

// Stop descending a branch once it supplies the requested role. Two
// sibling matches require an explicit branch, even for identical values.
function locate(text:string,name:string):Span|undefined{
	if(!names.has(name)){return;}
	const hits:Span[]=[];
	let budget=192;
	function visit(from:number,to:number,depth:number){
		if(depth>12){budget=-1;return;}
		for(let at=from;at<to && hits.length<2;){
			if(--budget<0){return;}
			const obj=readObject(text,at,to);
			if(!obj){at=atomEnd(text,at,to);continue;}
			const head=text.slice(at,atomEnd(text,at,to));
			const operator=/^\\(?:int|sum|prod)$/.test(head);
			const end=operator?to:obj.to;
			const call=operator || obj.fields.length && head.startsWith("\\")?callFields(text.slice(at,end)):undefined;
			if(operator && !call){budget=-1;return;}
			const slots=call?.fields.map(s=>({from:at+s.from,to:at+s.to}))??obj.fields;
			const role=call?roles[call.code]?.indexOf(name)??-1:-1;
			if(call?.code===name){hits.push({from:at,to:end});}
			else if(role>=0 && slots[role]?.to>slots[role]?.from){hits.push(slots[role]);}
			else{
				const script=!operator && obj.scripts.find(f=>{
					const marker=text[f.from-(text[f.from-1]==="{"?2:1)];
					return name==="sub" && marker==="_" || name==="sup" && marker==="^";
				});
				if(script){hits.push(script);}
				else{
					for(const f of slots){visit(f.from,f.to,depth+1);}
					if(!operator){for(const f of obj.scripts){visit(f.from,f.to,depth+1);}}
				}
			}
			at=end;
		}
	}
	visit(0,text.length,0);
	if(budget>=0 && hits.length===1){return hits[0];}
}

// Work on a copy. Never replace letters inside control words or rename
// through a binding operator. Both operands must actually occur.
function swap(text:string,a:string,b:string){
	if(a===b || binder.test(text) || /\\(?:mathrm|mathbf|mathcal|mathbb|mathit|mathsf|mathtt|mbox|color)\b/.test(text)){return;}
	const seen=new Set<string>();
	const result=text.replace(/\\(?:[a-zA-Z]+|.)|[a-zA-Z]/g,token=>{
		if(token!==a && token!==b){return token;}
		seen.add(token);
		return token===a?b:a;
	});
	if(seen.size===2){return result;}
}

export function objectReference(raw:string,local:string|undefined,previous:string|undefined,
	expand:(value:string)=>string|undefined,compound:(value:string)=>boolean){
	if(!objectToken.test(raw) || raw.length>512){return;}
	const cut=raw.indexOf(":");
	const path=raw.slice(1,cut<0?undefined:cut).split(".");
	const prior=path[0]==="prev";
	if(prior || path[0]===""){path.shift();}
	let value=prior?previous:local;
	if(!value || !valid(value) || path.length>10){return;}
	for(const name of path){
		const field=locate(value,name);
		if(!field){return;}
		value=value.slice(field.from,field.to);
	}
	if(cut<0){return value;}
	const edit=raw.slice(cut+1);
	const pair=/^([a-zA-Z])~([a-zA-Z])$/.exec(edit);
	if(pair){return swap(value,pair[1],pair[2]);}
	const script=/^([jk])([a-zA-Z0-9*]+(?:,[a-zA-Z0-9]+)*)$/.exec(edit);
	const change=/^([a-z]+)\{(.+)\}$/.exec(edit);
	if(!script && !change){return;}
	const role=script?(script[1]==="j"?"sub":"sup"):change![1];
	if(!["num","den","body","var","fixed","low","high","degree","sub","sup"].includes(role)){return;}
	const slot=locate(value,role);
	if(!slot){return;}
	let replacement=script?.[2]??expand(change![2]);
	if(!replacement || !valid(replacement)){return;}
	if(role==="var" && !/^(?:[a-zA-Z]|\\[a-zA-Z]+)(?:_\{[a-zA-Z0-9,]+\})?$/.test(replacement)){return;}
	if(role==="body" && value[slot.from-1]!=="{" && compound(replacement)){replacement="("+replacement+")";}
	if((role==="sub" || role==="sup") && value[slot.from-1]!=="{"){replacement="{"+replacement+"}";}
	const result=value.slice(0,slot.from)+replacement+value.slice(slot.to);
	if(valid(result)){return result;}
}

// A live child may have been opened separately or as part of the same
// expansion. Read its enclosing fraction from current source in either case.
export function enclosingArgument(source:string,context:import("./context").CursorContext){
	for(const macro of context.macros){
		if(macro.command_start<(context.mathBounds?.inner_start??0) || !macro.closed ||
			!/^(?:[dt]?frac|binom|sqrt)$/.test(macro.name)){return;}
		if(!macro.argumentIndex){continue;}
		if(macro.argumentIndex!==1 || macro.outer_end-macro.command_start>1024){return;}
		const obj=readObject(source,macro.command_start,macro.outer_end);
		if(obj?.fields[1]?.from===macro.inner_start){
			const field=obj.fields[0];
			return source.slice(field.from,field.to);
		}
		return;
	}
}
