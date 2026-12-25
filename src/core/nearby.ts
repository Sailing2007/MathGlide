import type { CursorContext } from "./context";

export function acceptsMath(context:CursorContext){
	const m=context.mode;
	return !!context.mathBounds && !m.textEnv && !m.snippetlessEnv && !m.comment &&
		!context.macros.some(a=>["ce","pu","text","operatorname","label","url"].includes(a.name));
}

// Only simple closed terms. Never evaluate commands or persist document text.
const group=String.raw`\{[^{}$%&#\r\n]{1,48}\}`;
const script=String.raw`[_^](?:${group}|\\[a-zA-Z]+|[a-zA-Z0-9])`;
const atom=String.raw`(?:\\(?:boldsymbol|vec|overline|hat|widehat|widetilde|mathcal|mathbb|mathbf|sqrt)${group}|\\frac${group}${group}|\\[a-zA-Z]+|[a-zA-Z])`;
const term=new RegExp(String.raw`(?<![a-zA-Z\\])${atom}(?:${script}){0,2}`,"g");
const simple=/^(?:[a-zA-Z]|\\[a-zA-Z]+)$/;

export function nearbyTerms(source:string,cursor:number,at:(offset:number)=>CursorContext){
	const from=Math.max(0,cursor-8192);
	const text=source.slice(from,cursor+8192);
	const prefix=text.slice(0,cursor-from).match(/(?:\\[A-Za-z]+ ?|[A-Za-z]+)_?$/)?.[0]??"";
	const start=cursor-prefix.length;
	const needle=prefix.replace(/^\\/,"").replace(" ","");
	const best=new Map<string,number>();
	for(const match of text.matchAll(term)){
		const value=match[0], pos=from+match.index;
		if(simple.test(value) || (pos<=cursor && pos+value.length>start) ||
			!value.replace(/^\\/,"").startsWith(needle) || /\\(?:text|begin|end|label|url|input|include|def|write|href|html|operatorname|ce|pu)\b|\\\\/.test(value)){continue;}
		const distance=Math.abs(cursor-pos);
		if(distance>=(best.get(value)??Infinity)){continue;}
		const context=at(pos);
		if(!acceptsMath(context) || pos+value.length>context.mathBounds!.inner_end){continue;}
		best.set(value,distance);
	}
	return {start,items:[...best.keys()].sort((a,b)=>best.get(a)!-best.get(b)!).slice(0,12)};
}

// Convert a nearby expression into transient fields without adding a trigger.
export function editableTerm(insert:string){
	insert=insert.replace(/([_^])(\\[A-Za-z]+|[a-zA-Z0-9])/g,"$1{$2}");
	const fields=[...insert.matchAll(/([_^])(?:\{([^{}]+)\}|(\\[A-Za-z]+|[A-Za-z0-9]))/g)];
	const ranges=fields.length?fields.map(m=>{
		const from=m.index+(m[2]?2:1);
		return {from,to:from+(m[2]||m[3]).length};
	}):[...insert.matchAll(/\{([^{}]+)\}/g)].map(m=>({from:m.index+1,to:m.index+1+m[1].length}));
	if(ranges.length){ranges.push({from:insert.length,to:insert.length});}
	return {insert,tabstops:ranges.map((r,i)=>({...r,index:[i]}))};
}

export function termCommands(value:string){
	const commands=value.match(/\\[A-Za-z]+/g)??[];
	return [...new Set([...commands,...(value.match(/[_^]/g)??[])])];
}
