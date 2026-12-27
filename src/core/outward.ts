import {parentheses,supplyBounds} from "./layers";
import {boundScript} from "./argumentReference";
import {readObject} from "./mathObjects";
import type {ResultInsert} from "./nodes";
import {fields,bindOperand,templateLayout,combine,compoundArgument,maxCallDepth,maxInput,parseParameters,scriptInput,type ParameterLayout,type Templates,type Vocabulary} from "./parameters";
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

export function outward(text:string,templates:Templates,v:Vocabulary,selected=false){
	if(text.length>maxInput || /[\r\n%$#&]|\\\\|\\(?:text\w*|begin|end|verb)\b/.test(text)){return;}
	const [left,...steps]=text.split("|>");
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
	for(const step of steps){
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

// Identical operations for explicit Tab and a focused, already bound object.
// Never reinterpret the operand's LaTeX as a new shorthand.
export function compose(body:Piece,steps:string[],templates:Templates,v:Vocabulary){
	for(const raw of steps){
		const step=raw.trim();
		let next:Piece|undefined;
		if(step==="="){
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
