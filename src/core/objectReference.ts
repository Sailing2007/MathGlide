import {boundVariable} from "./boundVariable";
import type {ResultInsert} from "./nodes";
import {callFields,derivativeInfo} from "./callFields";
import {atomEnd,readObject,type Span} from "./mathObjects";
import {complete} from "./reuse";

const roles:Record<string,string[]>={
	frac:["num","den"],binom:["num","den"],sqrt:["body"],root:["degree","body"],
	pd:["body","var"],dd:["body","var"],cpd:["body","var","fixed"],
	sum:["low","high","body"],prod:["low","high","body"],int:["low","high","body","var"]
};
const names=new Set([...Object.keys(roles),...Object.values(roles).flat(),"sub","sup"]);
export const objectToken=/^@(?:[a-z]+(?=\b)|:|\?$)/;
const unsafe=/[?@]|\\(?:text\w*|operatorname|verb|url|label|tag|begin|end|input|include|write|def|catcode|require|csname)\b|[+\-=*/]$/;
const binder=/\\(?:sum|prod|lim[a-z]*|o?i+nt|bigcup|bigcap|forall|exists)(?![A-Za-z])/;
function valid(value:string){
	return value.length<=512 && !unsafe.test(value) && complete(value);
}

// Stop descending a branch once it supplies the requested role. Two
// sibling matches require an explicit branch, even for identical values.
export function locate(text:string,name:string,scope=false,holes=false):Span|undefined{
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
			const call=operator || obj.fields.length && head.startsWith("\\")?derivativeInfo(text.slice(at,end))??callFields(text.slice(at,end),holes):undefined;
			if(operator && !call){budget=-1;return;}
			const slots=call?.fields.map(s=>({from:at+s.from,to:at+s.to}))??obj.fields;
			const role=call?roles[call.code]?.indexOf(name)??-1:-1;
			const indexed=name==="var" && (call?.code==="sum" || call?.code==="prod") &&
				/^[a-zA-Z]\s*=/.test(text.slice(slots[0].from,slots[0].to));
			if(scope && (role>=0 || indexed)){hits.push({from:at,to:end});}
			else if(indexed){hits.push({from:slots[0].from,to:slots[0].from+1});}
			else if(call?.code===name){hits.push({from:at,to:end});}
			else if(!scope && role>=0 && slots[role] && (slots[role].to>slots[role].from || holes && text[slots[role].from-1]==="{")){hits.push(slots[role]);}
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

function stops(insert:string,fields:Span[],linked=false):ResultInsert|undefined{
	if(!fields.length || fields.length>64){return;}
	// A later multi-token edit must stay inside the script.
	let offset=0;
	const tabstops=fields.map((f,i)=>{
		let from=f.from+offset,to=f.to+offset;
		if(!linked && /[_^]/.test(insert[from-1]??"")){
			insert=insert.slice(0,from)+"{"+insert.slice(from,to)+"}"+insert.slice(to);
			from++;to++;offset+=2;
		}
		return {from,to,index:[linked?0:i]};
	});
	tabstops.push({from:insert.length,to:insert.length,index:[linked?1:fields.length]});
	return {insert,tabstops};
}

function reopen(insert:string){
	const call=derivativeInfo(insert)??callFields(insert);
	if(call){return stops(insert,call.fields.filter(f=>f.to>f.from));}
	const obj=readObject(insert,0,insert.length);
	const fields=obj?.to===insert.length?[...obj.fields,...obj.scripts]:[];
	return stops(insert,fields.length?fields:[{from:0,to:insert.length}]);
}

// Colons in a grouped replacement belong to the replacement. A plan
// either resolves completely or the caller leaves the input untouched.
function modifications(raw:string){
	const result:string[]=[];
	let depth=0,from=0;
	for(const m of raw.matchAll(/\\.|[{}:]/g)){
		if(m[0]==="{"){depth++;}
		if(m[0]==="}" && --depth<0){return;}
		if(!depth && m[0]===":"){
			result.push(raw.slice(from,m.index));
			from=m.index+1;
		}
	}
	result.push(raw.slice(from));
	if(!depth && result.length<=8 && result.every(Boolean)){return result;}
}

// Change both markers of a single pure derivative. A power on the
// variable alone is not evidence for an order.
function shiftOrder(value:string,delta:number){
	let result:string|undefined;
	for(const m of value.matchAll(/\\frac\{/g)){
		const obj=readObject(value,m.index,value.length);
		if(!obj){return;}
		const derivative=derivativeInfo(value.slice(m.index,obj.to));
		if(!derivative){continue;}
		const order=derivative.order+delta;
		if(result || order<1 || order>99){return;}
		const next=order===1?"":"^{"+order+"}";
		result=derivative.powers.reduceRight((s,f)=>s.slice(0,m.index+f.from)+next+s.slice(m.index+f.to),value);
	}
	return result;
}

export function objectReference(raw:string,local:string|undefined,previous:string|undefined,
	expand:(value:string)=>string|undefined,compound:(value:string)=>boolean,repeat?:(body:ResultInsert)=>ResultInsert|undefined):ResultInsert|undefined{
	if(!objectToken.test(raw) || raw.length>512){return;}
	const editable=raw.endsWith("?");
	if(editable){raw=raw.slice(0,-1);}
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
	if(cut<0){return editable?reopen(value):{insert:value,tabstops:[]};}
	const edits=modifications(raw.slice(cut+1));
	if(!edits){return;}
	for(const [i,edit] of edits.entries()){
		const last=i===edits.length-1;
		const result:ResultInsert|undefined=edit==="again" && !(last && editable)?
			repeat?.({insert:value,tabstops:[]}):change(value,edit,last && editable,expand,compound);
		if(!result || !valid(result.insert) || !last && result.tabstops.length){return;}
		if(last){return result;}
		value=result.insert;
	}
}

function change(value:string,edit:string,editable:boolean,expand:(value:string)=>string|undefined,
	compound:(value:string)=>boolean):ResultInsert|undefined{
	const delta=/^(order|sub|sup|low|high)([+-][1-9]\d?)$/.exec(edit);
	if(delta && !editable){
		if(delta[1]==="order"){
			const insert=shiftOrder(value,Number(delta[2]));
			return insert?{insert,tabstops:[]}:undefined;
		}
		const slot=locate(value,delta[1]);
		if(!slot){return;}
		const old=value.slice(slot.from,slot.to);
		if(!/^(?:0|[1-9]\d{0,3})$/.test(old)){return;}
		const n=Number(old)+Number(delta[2]);
		if(n<0 || n>9999){return;}
		edit=delta[1]+"{"+n+"}";
	}
	const differential=/^d([a-zA-Z])$/.exec(edit);
	const rename=/^(var|fixed)\{([a-zA-Z])\}$/.exec(edit);
	const target=differential?.[1]??rename?.[2];
	const roleName=rename?.[1]??(differential?"var":edit);
	if((roleName==="var" || roleName==="fixed") && (editable && !target || !editable && target)){
		const scope=locate(value,roleName,true);
		if(!scope){return;}
		const object=value.slice(scope.from,scope.to);
		if(differential && !object.startsWith("\\int")){return;}
		const fields=boundVariable(object,target,roleName)?.map(f=>({
			from:f.from+scope.from,to:f.to+scope.from
		}));
		if(!fields){return;}
		if(!target){return stops(value,fields,true);}
		const insert=fields.reduceRight((s,f)=>s.slice(0,f.from)+target+s.slice(f.to),value);
		return {insert,tabstops:[]};
	}
	if(editable){
		const field=locate(value,edit);
		if(field){return stops(value,[field]);}
		return;
	}
	const pair=/^([a-zA-Z])~([a-zA-Z])$/.exec(edit);
	if(pair){
		const insert=swap(value,pair[1],pair[2]);
		return insert?{insert,tabstops:[]}:undefined;
	}
	const script=/^([jk])([a-zA-Z0-9*]+(?:,[a-zA-Z0-9]+)*)$/.exec(edit);
	const change=/^([a-z]+)\{(.+)\}$/.exec(edit);
	if(!script && !change){return;}
	const role=script?(script[1]==="j"?"sub":"sup"):change![1];
	if(!["num","den","body","var","fixed","low","high","degree","sub","sup"].includes(role)){return;}
	const slot=locate(value,role);
	if(!slot){return;}
	let replacement=script?.[2]??expand(change![2]);
	if(!replacement || !valid(replacement)){return;}
	if(role==="var" && binder.test(value)){return;}
	if(role==="var" && !/^(?:[a-zA-Z]|\\[a-zA-Z]+)(?:_\{[a-zA-Z0-9,]+\})?$/.test(replacement)){return;}
	if(role==="body" && value[slot.from-1]!=="{" && compound(replacement)){replacement="("+replacement+")";}
	if((role==="sub" || role==="sup") && value[slot.from-1]!=="{"){replacement="{"+replacement+"}";}
	const result=value.slice(0,slot.from)+replacement+value.slice(slot.to);
	if(valid(result)){return {insert:result,tabstops:[]};}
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
