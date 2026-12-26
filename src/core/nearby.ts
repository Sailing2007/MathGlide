import { readObject, partialFields, alignedRow } from "./mathObjects";
import type { CursorContext } from "./context";

export function acceptsMath(context:CursorContext){
	const m=context.mode;
	return !!context.mathBounds && !m.textEnv && !m.snippetlessEnv && !m.comment &&
		!context.macros.some(a=>["ce","pu","text","operatorname","label","url"].includes(a.name));
}

// Fast path for flat terms. Never evaluate commands or persist document text.
const group=String.raw`\{[^{}$%&#\r\n]{1,48}\}`;
const script=String.raw`[_^](?:${group}|\\[a-zA-Z]+|[a-zA-Z0-9])`;
const atom=String.raw`(?:\\(?:boldsymbol|vec|overline|hat|widehat|widetilde|mathcal|mathbb|mathbf|sqrt)${group}|\\frac${group}${group}|\\[a-zA-Z]+|[a-zA-Z])`;
const term=new RegExp(String.raw`(?<![a-zA-Z\\])${atom}(?:${script}){0,2}`,"g");
const simple=/^(?:[a-zA-Z]|\\[a-zA-Z]+)$/;

// Keep source order for ties, including an earlier occurrence of a repeated
// value. Most queries need only the nearest dozen successful scope checks.
const radius=8192;
const outsidePenalty=radius+1;
type Candidate={value:string;pos:number;distance:number};
function nearest(matches:Candidate[],at:(offset:number)=>CursorContext,local:Set<string>){
	const best=new Map<string,number>();
	const valid=(m:Candidate)=>{
		const context=at(m.pos);
		return acceptsMath(context) && m.pos+m.value.length<=context.mathBounds!.inner_end;
	};
	const ordered=matches.slice().sort((a,b)=>a.distance-b.distance);
	let cutoff=Infinity;
	const distances=new Set<number>();
	let ties=false;
	for(const m of ordered){
		if(m.distance>cutoff){break;}
		if(best.has(m.value) || !valid(m)){continue;}
		if(distances.has(m.distance)){ties=true;}
		distances.add(m.distance);
		best.set(m.value,m.distance);
		if(m.distance<outsidePenalty){local.add(m.value);}
		if(best.size===12){cutoff=m.distance;}
	}
	if(!ties){return [...best.keys()];}
	const first=new Set<string>();
	for(const m of matches){
		if(best.has(m.value) && !first.has(m.value) && valid(m)){first.add(m.value);}
	}
	return [...first].sort((a,b)=>best.get(a)!-best.get(b)!).slice(0,12);
}

export function nearbyTerms(source:string,cursor:number,at:(offset:number)=>CursorContext,newField=false,preference?:(value:string)=>number){
	const from=Math.max(0,cursor-radius);
	const text=source.slice(from,cursor+radius);
	const prefix=newField?"":text.slice(0,cursor-from).match(/(?:\\[A-Za-z]+ ?|[A-Za-z]+)_?$/)?.[0]??"";
	const start=cursor-prefix.length;
	const needle=prefix.replace(/^\\/,"").replace(" ","");
	const matches:Candidate[]=[];
	const bounds=preference?at(cursor).innerMathBounds:undefined;
	const local=new Set<string>();
	for(const match of text.matchAll(term)){
		let value=match[0];
		const pos=from+match.index;
		const partial=needle==="cpd" && value==="\\left";
		const tail=match.index+value.length;
		const nameStart=match.index+Number(value.startsWith("\\"));
		if(!partial && !text.startsWith(needle,nameStart)){continue;}
		// The flat scanner stops at the command or base of a nested group.
		if(partial || (simple.test(value) && /^(?:\{|\[|[_^]\{)/.test(text.slice(tail,tail+2)))){
			const obj=readObject(text,match.index,Math.min(text.length,match.index+192));
			if(!obj || obj.fields.some(f=>f.to===f.from) || obj.scripts.some(f=>f.to===f.from)){continue;}
			if(partial && !partialFields(text,obj)){continue;}
			value=text.slice(match.index,obj.to);
		}
		if(!partial && match.index+value.length<nameStart+needle.length){continue;}
		if(simple.test(value) || (pos<=cursor && pos+value.length>start) ||
			/[\r\n$%&#]|\\(?:text|begin|end|label|url|input|include|def|write|href|html|operatorname|ce|pu)\b|\\\\/.test(value)){continue;}
		// Keep same-equation candidates inside the shortlist even when
		// another equation is closer on the other side of a delimiter.
		const inside=bounds && pos>=bounds.inner_start && pos+value.length<=bounds.inner_end;
		matches.push({value,pos,distance:Math.abs(cursor-pos)+(bounds && !inside?outsidePenalty:0)});
	}
	const items=nearest(matches,at,local);
	if(preference){
		const scores=new Map(items.map(value=>[value,(local.has(value)?6:0)+preference(value)]));
		items.sort((a,b)=>scores.get(b)!-scores.get(a)!);
	}
	return {start,items};
}

// Convert a nearby expression into transient fields without adding a trigger.
export function editableTerm(insert:string){
	const nested=insert.startsWith("\\left") || /\{[^{}]*\{/.test(insert);
	if(!nested){insert=insert.replace(/([_^])(\\[A-Za-z]+|[a-zA-Z0-9])/g,"$1{$2}");}
	const obj=readObject(insert,0,insert.length);
	const ranges: {from:number;to:number}[]=[];
	if(nested && obj && obj.to===insert.length){
		ranges.push(...(partialFields(insert,obj)??(obj.scripts.length?obj.scripts:obj.fields)));
	}else{
		// Preserve the existing preference for indices in flat terms such as a_i/b_j.
		for(const m of insert.matchAll(/[_^]\{([^{}]+)\}/g)){
			ranges.push({from:m.index+2,to:m.index+2+m[1].length});
		}
		if(!ranges.length){
			for(const m of insert.matchAll(/\{([^{}]+)\}/g)){
				ranges.push({from:m.index+1,to:m.index+1+m[1].length});
			}
		}
	}
	if(ranges.length){ranges.push({from:insert.length,to:insert.length});}
	return {insert,tabstops:ranges.map((r,i)=>({...r,index:[i]}))};
}

export function termCommands(value:string){
	const commands=value.match(/\\[A-Za-z]+/g)??[];
	return [...new Set([...commands,...(value.match(/[_^]/g)??[])])];
}

// Manual completion can reuse the same examples in an empty cell or
// extend a finished final row. Never insert a row ahead of existing work.
export function derivation(source:string,context:CursorContext){
	const env=context.environments[0],cursor=context.offset;
	if(!acceptsMath(context) || context.macros.length || !env?.closed ||
		!["align","align*","aligned"].includes(env.name)){return;}
	let line=source.lastIndexOf("\n",cursor-1)+1;
	if(line<=env.inner_start || cursor-line>1024 || cursor>env.inner_end){return;}
	const current=source.slice(line,cursor);
	const parsed=alignedRow(current);
	if(!parsed){return;}
	const {rhs:right,relation}=parsed;
	const append=right!=="";
	const examples:string[]=[];
	if(append){
		if(env.inner_end-cursor>1024 || !/^\s*$/.test(source.slice(cursor,env.inner_end)) ||
			/^\s*>/.test(current) || /[+*/=^_,&\\-]$|\{\s*\}/.test(right)){return;}
		examples.push(right);
	}else{
		const next=source.indexOf("\n",cursor);
		const tail=source.slice(cursor,Math.min(env.inner_end,next<0?source.length:next));
		if(!/^\s*(?:\\\\)?\s*$/.test(tail)){return;}
	}
	while(examples.length<2){
		const start=Math.max(env.inner_start,source.lastIndexOf("\n",line-2)+1);
		if(line<=start || line-start>1024){break;}
		const row=source.slice(start,line-1).trimEnd();
		if(!row.endsWith("\\\\")){break;}
		const prior=alignedRow(row.slice(0,-2));
		if(!prior?.rhs || prior.relation!==relation || /[+*/=^_,&\\-]$|\{\s*\}/.test(prior.rhs)){break;}
		examples.push(prior.rhs);
		line=start;
	}
	if(examples.length){return {append,rhs:examples[0],prior:examples[1],...(relation==="="?{}:{relation})};}
}

export function previousRight(source:string,context:CursorContext,rows:1|2=1){
	const chain=derivation(source,context);
	if(chain && !chain.append){return rows===1?chain.rhs:chain.prior;}
}
