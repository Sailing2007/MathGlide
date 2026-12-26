import {parameterRoles,type Role} from "../snippets/parameterRoles";
import {GREEK_NAMES} from "./features";
import {parseNotation} from "./notation";
import type {ParameterFrame} from "./parameters";

const greek=new RegExp("^\\\\(?:"+GREEK_NAMES+")$");
const functions=/^\\(?:sin|cos|tan|cot|exp|ln|log|sqrt|frac|dfrac|tfrac|sinh|cosh|arctan|left|right)$/;
const symbol=/^(?:[A-Za-z]|\\[A-Za-z]+)(?:_(?:\{[A-Za-z0-9]+\}|[A-Za-z0-9]))?$/;
function ungroup(value:string){
	return value.startsWith("{") && value.endsWith("}")?value.slice(1,-1).trim():value;
}

// A lone f or y may name the function being differentiated. Do not use
// that as evidence for changing its variable. Never evaluate a TeX command.
export function variables(value:string){
	const names=new Set<string>();
	let strong=false;
	const text=ungroup(value);
	if(!text || text.length>192 || /[?%$&#=;\r\n]/.test(text)){return {names,strong};}
	for(const m of text.matchAll(/(\\[A-Za-z]+|[A-Za-z])(?:_(?:\{[A-Za-z0-9]+\}|[A-Za-z0-9]))?/g)){
		const word=m[1];
		if(functions.test(word)){continue;}
		if(word.startsWith("\\") && !greek.test(word)){return {names:new Set<string>(),strong:false};}
		const after=text.slice(m.index+m[0].length);
		if(/^[A-Za-z]$/.test(word) && /^\s*(?:\\left\s*)?\(/.test(after)){continue;}
		if((word==="e" && after.startsWith("^")) || word==="\\pi"){continue;}
		names.add(m[0]);
	}
	strong=names.size===1 && !/[_!]/.test(text) &&
		(/^(?:[A-Za-z]|\\[a-zA-Z]+)\s*(?:\\left)?\(/.test(text) ||
			/\^|\\(?:sqrt|frac|sin|cos|tan|ln|exp)\b/.test(text) || greek.test(text));
	return {names,strong};
}

export function nativeSum(prior:string):ParameterFrame|undefined{
	const match=/\\(sum|prod)_\{([a-zA-Z]=[^{}%$&\n]+)\}\^\{([^{}%$&\n]+)\}[ \t]*$/.exec(prior);
	if(match){return {code:match[1],args:match.slice(2),index:2,fragment:"",grouped:false};}
}

// In the lower bound of a sum/product, k1 is an index before it can
// be interpreted as a standalone superscript shortcut.
export function indexStart(raw:string){
	return raw.replace(/^([a-z])(-?\d+)$/,"$1=$2");
}

export function boundName(code:string,lower:string){
	const raw=ungroup(lower);
	if(code==="sum" || code==="prod"){return /^([a-zA-Z])=/.exec(raw)?.[1];}
	if(["lim","liminf","limsup"].includes(code) && symbol.test(raw)){return raw;}
}

export type Advice={role:Role;choices:string[];preferred?:string;bound?:string;functionName?:string;excluded?:string[]};
export function advise(code:string,index:number,args:readonly string[],parent?:string):Advice|undefined {
	const rule=parameterRoles.get(code+"."+index);
	if(!rule){return;}
	const {role,source,exclude}=rule;
	const input=source===undefined?"":args[source]??"";
	if(role==="variable" || role==="fixed"){
		const {names,strong}=variables(input);
		const excluded=exclude===undefined?[]:args.slice(exclude).map(ungroup);
		const pair=names.size===2 && excluded.length===1 && names.has(excluded[0]) && /^[a-zA-Z]\([a-zA-Z],[a-zA-Z]\)$/.test(input);
		for(const used of excluded){names.delete(used);}
		const functionName=/^[a-zA-Z]$/.test(input)?input:undefined;
		const choices=functionName && !["int","indint"].includes(code)?[]:[...names].slice(0,3);
		const certain=exclude===undefined?strong:pair;
		return {role,choices,functionName,excluded,preferred:certain && rule.prefill?choices[0]:undefined};
	}
	if(role==="choose" && parent){return {role,choices:[parent],preferred:parent};}
	if(role==="term"){return {role,choices:[],bound:boundName(code,input)};}
	return {role,choices:[]};
}

export function frameAdvice(path:ParameterFrame[],v:Parameters<typeof parseNotation>[1]){
	const current=path.at(-1);
	if(!current || current.grouped){return;}
	const parent=path.at(-2);
	const bound=parent && parent.index===2 && ["sum","prod"].includes(parent.code)?boundName(parent.code,parent.args[0]??""):undefined;
	if(!parameterRoles.has(current.code+"."+current.index)){return;}
	const args=(current.resolvedArgs??current.args).map(raw=>{
		const script=parseNotation(raw,v);
		return script?.start===0 && !script.missing?script.insert:raw;
	});
	return advise(current.code,current.index,args,bound);
}
