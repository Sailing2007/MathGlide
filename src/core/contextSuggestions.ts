import type {SuggestionRanking} from "./suggestionRanking";
import type {CursorContext} from "./context";
import {acceptsMath} from "./nearby";
import {nativeSum,frameAdvice,variables,type Advice} from "./parameterSemantics";
import {parameterPath,type ParameterFrame,type Templates} from "./parameters";
import {notation} from "../snippets/notation";

type Role=Advice["role"];
type Suggestions={role:Role;items:string[]};

// Read only simple closed spellings accepted by the argument parser. Keep
// the original expression intact and never copy a macro body or a comment.
function earlierValues(source:string,context:CursorContext,frame:ParameterFrame,advice:Advice,at:(n:number)=>CursorContext,ranking?:SuggestionRanking){
	const cursor=context.offset;
	const start=Math.max(0,cursor-4096);
	const text=source.slice(start,cursor);
	const {role,functionName}=advice;
	let pattern:RegExp;
	switch(role){
		case "variable":
		case "fixed":
		case "function":
			if(role!=="function" && !functionName){return [];}
			pattern=/(?<![A-Za-z\\])[a-zA-Z]\((?:[A-Za-z]|\\[a-zA-Z]+)(?:,(?:[A-Za-z]|\\[a-zA-Z]+)){0,2}\)/g;break;
		case "target": pattern=/\\(lim|limsup|liminf)_\{([a-zA-Z])\s*\\to\s*(\\infty|[a-zA-Z]|[+-]?\d+(?:\.\d+)?)\}/g;break;
		case "lower":
		case "upper": pattern=/\\(sum|prod)_\{([a-zA-Z]=-?\d+)\}\^\{([a-zA-Z]|\\infty|\d+)\}/g;break;
		default:return [];
	}
	// Stable order breaks ties by recency. Same-formula evidence wins over
	// repetition elsewhere. All counts live only for this request.
	const limit=24;
	const scores=new Map<string,number>();
	for(const match of [...text.matchAll(pattern)].slice(-limit).reverse()){
		let candidates:string[];
		if(role==="function" || functionName){
			if(functionName && match[0][0]!==functionName){continue;}
			const {names}=variables(match[0]);
			if(!names.size){continue;}
			candidates=functionName?[...names].filter(name=>!advice.excluded?.includes(name)):[match[0]];
		}else{
			if(match[1]!==frame.code || (role!=="lower" && match[2]!==frame.args[0])){continue;}
			candidates=[role==="lower"?match[2]:match[3]];
		}
		const pos=start+match.index,scope=at(pos);
		if(!acceptsMath(scope) || !scope.innerMathBounds || pos+match[0].length>scope.innerMathBounds.inner_end){continue;}
		const local=scope.innerMathBounds.inner_start===context.innerMathBounds?.inner_start;
		for(const value of candidates){
			if(!value.replace(/^\\/,"").startsWith(frame.fragment.replace(/^\\/,""))){continue;}
			scores.set(value,(scores.get(value)??ranking?.score(role,value)??0)+(local?limit+5:1));
		}
	}
	return [...scores.keys()].sort((a,b)=>scores.get(b)!-scores.get(a)!).slice(0,3);
}

export function contextualSuggestions(source:string,context:CursorContext,prefix:string,templates:Templates,
	at:(offset:number)=>CursorContext,manual:boolean,live?:ParameterFrame[],ranking?:SuggestionRanking):Suggestions|undefined {
	if(!acceptsMath(context) || !context.innerMathBounds || (!manual && !prefix.endsWith("_"))){return;}
	const cursor=context.offset;
	const before=source.slice(Math.max(context.innerMathBounds.inner_start,cursor-257),cursor);
	// An inner shorthand takes precedence while typing inside an outer slot.
	const inner=parameterPath(live?.at(-1)?.fragment??before,templates);
	const path=inner.length || !live?inner:live;
	const frame=path.at(-1);
	const advice=frameAdvice(path,notation);
	if(frame && advice && frame.fragment===prefix && manual && advice.role!=="term"){
		const earlier=earlierValues(source,context,frame,advice,at,ranking);
		const items=earlier.length?earlier:advice.choices;
		if(!earlier.length && ranking){
			items.sort((a,b)=>ranking.score(advice.role,b)-ranking.score(advice.role,a));
		}
		const needle=prefix.replace(/^\\/,"");
		const hits=items.filter(value=>value!==prefix && value.replace(/^\\/,"").startsWith(needle));
		return hits.length?{role:advice.role,items:hits}:undefined;
	}
	// The explicit underscore is the only extra automatic trigger. A bare
	// base needs manual suggestions. Never overwrite an existing index.
	if(!/^(?:[a-zA-Z]|\\[a-zA-Z]+)_?$/.test(prefix) || /[A-Za-z0-9_{^]/.test(source[cursor]??"")){return;}
	const prior=before.slice(0,-prefix.length);
	const native=nativeSum(prior)?.args[0][0] ?? /\\(?:lim|limsup|liminf)_\{([a-zA-Z])\s*\\to[^{}%$&\n]+\}[ \t]*$/.exec(prior)?.[1];
	const index=frame?.fragment===prefix && advice?.role==="term"?advice.bound:native;
	if(!index){return;}
	return {role:"term",items:[prefix.replace(/_$/,"")+"_{"+index+"}"]};
}
