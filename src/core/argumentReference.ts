import {outerLevel} from "./notation";
import {advise,boundName} from "./parameterSemantics";
import {parameterRoles} from "../snippets/parameterRoles";

// References only read complete, earlier fields. A locally ambiguous
// variable must not silently become the entire integrand or function.
export const referenceToken=/^@([1-9]\d?)?([+-]\d{1,3})?$/;
export function argumentReference(raw:string,code:string,index:number,args:readonly (string|undefined)[],outer?:string){
	const match=referenceToken.exec(raw);
	if(!match){return;}
	const rule=parameterRoles.get(code+"."+index);
	const id=match[1]?Number(match[1])-1:index-1;
	if(id>=index){return;}
	let value=id<0?outer:args[id];
	if(!match[1] && (rule?.role==="variable" || rule?.role==="fixed")){
		if(rule.source===undefined || !args[rule.source] || rule.exclude!==undefined && !args[rule.exclude]){return;}
		const values=args.map(x=>x??"");
		const advice=advise(code,index,values);
		value=advice?.choices.length===1?advice.choices[0]:undefined;
	}else if(!match[1] && rule?.role==="term"){
		value=boundName(code,args[0]??"");
	}
	if(!value || value.length>512 || /[?@%$&#\r\n]|\\\\|\{\s*\}|\\(?:begin|end|label|tag|text\w*|url|input|include|write|def)\b/.test(value) ||
		!outerLevel(value) || /[\\_^+\-=]$/.test(value)){return;}
	if(!match[2]){return value;}
	if(/^(?:[a-zA-Z]|\\[a-zA-Z]+|\d+)(?:[_^]\{[a-zA-Z0-9,]+\})*$/.test(value)){return value+match[2];}
}

// Only compact scripts can request the nearest operator's running index.
// Leave native TeX, grouped literals and arbitrary @ text untouched.
export function boundScript(raw:string,index?:string){
	if(!index || !/^[A-Za-z]$/.test(index)){return;}
	if(!raw.includes("@") || !/^[a-zA-Z][jk]/.test(raw)){return;}
	const parts=raw.slice(2).split(",");
	if(parts.length<=12 && parts.every(part=>/^(?:[A-Za-z0-9]+|@(?:[+-]\d{1,3})?)$/.test(part))){
		return raw.slice(0,2)+"{"+raw.slice(2).replaceAll("@",index)+"}";
	}
}

// A differential can close an integral in reading order. Only consume
// the d in its own variable slot, never in a function name or literal group.
export function differential(raw:string,code:string,index:number){
	if((code==="int" && index===3) || (code==="indint" && index===1)){
		return /^d([a-zA-Z])$/.exec(raw)?.[1];
	}
}
