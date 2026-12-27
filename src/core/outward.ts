import {locate} from "./objectReference";
import {editLayer,parentheses,supplyBounds} from "./layers";
import {boundScript} from "./argumentReference";
import {readObject} from "./mathObjects";
import type {ResultInsert} from "./nodes";
import {resolveObject,linkedValue,fields,bindOperand,templateLayout,combine,compoundArgument,maxCallDepth,maxInput,parseParameters,scriptInput,type ParameterLayout,type Templates,type Vocabulary} from "./parameters";
import {outerLevel} from "./notation";
import {complete} from "./reuse";
import {expressionInput} from "./expressionInput";

export type Piece=ResultInsert & {layout?:ParameterLayout};

// Bind the operand as a child, never serialize its stops back into source.
export function wrap(body:Piece,stage:string,templates:Templates,v:Vocabulary){
	const parts=fields(stage);
	if(!parts?.length){return;}
	const [word,...args]=parts.map(p=>p.raw);
	const layout=templateLayout(word,templates);
	if(!layout || !/^(?:sqrt|frac|binom|pd|dd|int|indint|sum|prod|abs|norm)$/.test(layout.code) ||
		/[|%$#&]/.test(stage) || !outerLevel(stage)){return;}
	const index=word==="sum" || word==="prod";
	if(args.length && !index && !/^(?:frac|binom|int|indint|pd|dd)$/.test(layout.code)){return;}
	const scoped=/^(?:int|indint|sum|prod|pd|dd)$/.test(layout.code);
	const operand=scoped && compoundArgument(body.insert)?combine(["\\left(",body,"\\right)"]):body;
	const bounds=/^(?:int|sum|prod)$/.test(word)?["?","?"]:[];
	// Bounds can be decided after the body, in either order with dt.
	if(index || word==="int" && (args.length>1 || /^-?\d+$/.test(args[0]??""))){
		const variable=word==="int"?args.findIndex(a=>/^d[a-zA-Z]$/.test(a)):-1;
		const tail=variable<0?[]:args.splice(variable,1);
		if(args.length>2 || args.some(a=>!a)){return;}
		bounds.splice(0,args.length,...args);
		args.splice(0,args.length,...tail);
	}
	const call=[word,...bounds,"?",...args].join(" ");
	return bindOperand(call,templates,v,{index:layout.args.length+bounds.length,body:operand});
}

// Only self-contained operations elide the next pipe. Once a template
// can own arguments its entire remaining text belongs to that template.
function stages(steps:string[]){
	const result:string[]=[];
	for(const raw of steps){
		let rest=raw.trim();
		while(rest){
			const token=/^(sqrt|abs|norm|bounds|=|-|\(\)|[jk_^](?:\?[1-9]?|[A-Za-z0-9*,]+)) +/.exec(rest);
			if(!token){break;}
			result.push(token[1]);
			rest=rest.slice(token[0].length);
		}
		result.push(rest);
	}
	return result;
}

export function withReplay(templates:Templates,v:Vocabulary,steps?:string[]):Vocabulary{
	if(!steps?.length){return v;}
	const apply=(piece:Piece)=>compose(piece,steps,templates,{...v,again:undefined});
	return {...v,again:{steps,apply}};
}

export function outward(text:string,templates:Templates,v:Vocabulary,selected=false){
	if(text.length>maxInput || /[\r\n%$#&]|\\\\|\\(?:text\w*|begin|end|verb)\b/.test(text)){return;}
	const [left,...pipes]=text.split("|>");
	const steps=stages(pipes);
	if(!steps.length || steps.length>=maxCallDepth){return;}
	let start=0;
	if(!selected){
		for(const sep of left.matchAll(/=\s*/g)){
			if(outerLevel(left.slice(start,sep.index))){start=sep.index+sep[0].length;}
		}
	}
	const raw=left.slice(start).trimEnd();
	if(!raw || !outerLevel(raw) || /[|]|[+\-*/^_\\]$/.test(raw)){return;}
	// Resolve @ in the inner argument against the nearest enclosing
	// index, even though the operator was typed after its operand.
	for(const step of steps.flatMap(s=>s==="again" && v.again?stages(v.again.steps):[s])){
		const parts=fields(step.trim());
		if(!parts?.length){return;}
		const head=templateLayout(parts[0].raw,templates);
		if(head && (head.code==="sum" || head.code==="prod")){
			const lower=head.args[0]??parts[1]?.raw;
			v={...v,runningIndex:lower && (/^\d+$/.test(lower)?"i":/^([a-z])(?:\d+|=.+)$/.exec(lower)?.[1])};
			break;
		}
	}
	const parsed=parseParameters(raw,templates,v);
	const script=scriptInput(boundScript(raw,v.runningIndex)??raw,templates,v);
	const joined=expressionInput(raw,templates,v,true);
	let piece:Piece|undefined=[joined,parsed,script].find(p=>p?.start===0);
	if(!piece){
		if(/[?@]/.test(raw) || !complete(raw) || templates.has(raw.split(" ")[0]) && raw.includes(" ")){return;}
		piece={insert:raw,tabstops:[]};
	}
	const result=compose(piece,steps,templates,v);
	if(result){return {...result,start,dots:[],missing:0,safe:false};}
}

// A script added after the operand must apply to the whole expression.
// Keep an existing opposite script on the same base, group repeated sides.
function attachScript(body:Piece,step:string,templates:Templates,v:Vocabulary){
	const sign="j_".includes(step[0])?"_":"^";
	const raw=step.slice(1).trim() || "?";
	if(/[|%$&#\r\n]/.test(raw) || !outerLevel(raw)){return;}
	let field:Piece|undefined;
	if(raw==="?"){field={insert:"",tabstops:[{index:[0],from:0,to:0},{index:[1],from:0,to:0}]};}
	else if(/^\?[1-9]$/.test(raw)){field=linkedValue(raw);}
	else{
		const parsed=parseParameters(raw,templates,v);
		const script=scriptInput(raw,templates,v);
		const child=[parsed,script].find(p=>p?.start===0 && !p.missing && !/^[_^]/.test(p.insert));
		if(child){field=child;}
		else if(/^[a-zA-Z0-9*,]+$/.test(raw) || complete(raw) && /^(?:\\|\{|\()/.test(raw)){
			field={insert:raw,tabstops:[]};
		}
	}
	if(!field || !body.insert && !body.tabstops.length){return;}
	const obj=readObject(body.insert,0,body.insert.length);
	const group=body.insert && (obj?.to!==body.insert.length || obj.scripts.some(s=>
		body.insert[s.from-(body.insert[s.from-1]==="{"?2:1)]===sign));
	return combine([group?"\\left(":"",body,group?"\\right)":"",sign+"{",field,"}"]);
}

function namedLayer(body:Piece,path:string){
	let from=0,to=body.insert.length;
	const parts=path.split(".");
	if(parts.length>8){return;}
	for(const name of parts){
		const field=locate(body.insert.slice(from,to),name,false,true);
		if(!field){return;}
		to=from+field.to;
		from+=field.from;
	}
	return {from,to};
}

// Identical operations for explicit Tab and a focused, already bound object.
// Never reinterpret the operand's LaTeX as a new shorthand.
export function compose(body:Piece,steps:string[],templates:Templates,v:Vocabulary){
	steps=stages(steps);
	if(!steps.length || steps.length>=maxCallDepth){return;}
	for(const raw of steps){
		const step=raw.trim();
		let next:Piece|undefined;
		const named=/^\.([a-z]+(?:\.[a-z]+)*) +(.+)$/.exec(step);
		if(named){
			const span=namedLayer(body,named[1]);
			if(!span || named[2].startsWith(".") || stages([named[2]]).some(s=>s.startsWith("."))){return;}
			next=editLayer(body,span,child=>compose(child,[named[2]],templates,v));
		}else if(step==="again"){
			next=v.again?.apply(body);
		}else if(step.startsWith(":")){
			if(body.tabstops.length){return;}
			next=resolveObject("@"+step,body.insert,undefined,templates,v);
		}else if(/^[jk_^](?:$|[ ?{]|[A-Za-z0-9*,]+$)/.test(step)){
			next=attachScript(body,step,templates,v);
		}else if(step==="="){
			if(!/^\\(?:frac|binom|sum|prod)[_{]/.test(body.insert)){return;}
			next=changeForm(body);
		}else if(step==="-"){
			if(body.insert.startsWith("\\sqrt{")){next=changeForm(body);}
			else if(body.insert.startsWith("\\left(") && body.insert.endsWith("\\right)") &&
				readObject(body.insert,0,body.insert.length)?.to===body.insert.length){next=parentheses(body);}
		}else if(step==="()"){next=parentheses(body);}
		else if(step==="bounds"){next=supplyBounds(body);}
		else{next=wrap(body,step,templates,v);}
		if(!next || next.insert.length>4096 || next.tabstops.length>97){return;}
		body=next;
	}
	return body;
}

// A change of notation replaces just the head. A radical can be
// removed only when its entire radicand survives, including empty stops.
export function changeForm(body:Piece):Piece|undefined{
	const {insert,tabstops}=body;
	const head=/^\\(frac|binom|sqrt|sum|prod)(?=[{_^])/.exec(insert);
	if(!head){return;}
	const code=head[1] as "frac"|"binom"|"sqrt"|"sum"|"prod";
	const next={frac:"binom",binom:"frac",sum:"prod",prod:"sum",sqrt:""}[code];
	const unwrap=code==="sqrt";
	if(unwrap && (!insert.startsWith("\\sqrt{") || !insert.endsWith("}"))){return;}
	if(code==="frac" || code==="binom"){
		const obj=readObject(insert,0,insert.length);
		if(!obj || obj.to!==insert.length){return;}
	}
	const shift=unwrap?-6:next.length-code.length;
	const text=unwrap?insert.slice(6,-1):"\\"+next+insert.slice(head[0].length);
	if(!text || unwrap && !outerLevel(text) || tabstops.slice(0,-1).some(f=>f.from+shift<0 || f.to+shift>text.length)){return;}
	const stops=tabstops.map((f,i)=>i===tabstops.length-1?{...f,from:text.length,to:text.length}:
		{...f,from:f.from+shift,to:f.to+shift});
	const layout=body.layout;
	const roles=layout?.owners?.map(o=>{
		const [outer,...rest]=o.trail??[];
		if(outer?.code===code){return {...o,trail:next?[{...outer,code:next},...rest]:rest};}
		return !outer && o.layout.code===code?{...o,layout:{...o.layout,code:next}}:o;
	});
	return {insert:text,tabstops:stops,layout:layout && {...layout,owners:roles,code:layout.code===code?next:layout.code}};
}
