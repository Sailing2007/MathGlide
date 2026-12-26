import {createHmac,randomBytes} from "node:crypto";
import type {CursorContext} from "./context";
import {acceptsMath} from "./nearby";

type Count={weight:number;time:number;step:number};
const halfLife=15*60*1000;

// One instance per extension host. Never keep a reverse lookup, document
// identity or event log. Completion commands carry only an opaque key.
export class SuggestionRanking {
	private readonly counts=new Map<string,Count>();
	private salt=randomBytes(32);
	private generation=0;
	private step=0;

	constructor(private now:()=>number=Date.now){}

	clear(){
		this.counts.clear();
		this.salt=randomBytes(32);
		this.generation++;
		this.step=0;
	}

	key(group:string,value:string){
		return this.generation+"."+createHmac("sha256",this.salt).update(group+"\0"+value).digest("hex");
	}

	private weight(key:string,time:number){
		const entry=this.counts.get(key);
		if(!entry){return 0;}
		const age=Math.max(0,time-entry.time)/halfLife+(this.step-entry.step)/12;
		return age>=8?0:entry.weight*2**(-age);
	}

	score(group:string,value:string){
		return this.counts.size?this.weight(this.key(group,value),this.now()):0;
	}

	accept(key:unknown){
		// Ignore delayed accepts from a list opened before a reset.
		if(typeof key!=="string" || !key.startsWith(this.generation+".") || !/^\d+\.[a-f0-9]{64}$/.test(key)){return;}
		const time=this.now();
		this.step++;
		const weight=Math.min(4,this.weight(key,time)+1.5);
		this.counts.delete(key);
		this.counts.set(key,{time,step:this.step,weight});
		if(this.counts.size>96){this.counts.delete(this.counts.keys().next().value!);}
	}
}

// Rank only eligible templates. A literal match beats a command already in
// this equation, which beats recent usage. Stable ties retain catalog order.
export function rankTemplates<T extends {label:string;preview:string}>(entries:T[],query:string,
	ranking:SuggestionRanking,source:string,start:number,context:CursorContext,at:(offset:number)=>CursorContext){
	if(entries.length<2){return entries;}
	const from=Math.max(context.innerMathBounds?.inner_start??start,start-1024);
	const formula=source.slice(from,start);
	const commands=new Set<string>();
	for(const match of [...formula.matchAll(/\\[a-zA-Z]+/g)].slice(-24)){
		const scope=at(from+match.index);
		if(acceptsMath(scope) && scope.innerMathBounds?.inner_start===context.innerMathBounds?.inner_start){
			commands.add(match[0]);
		}
	}
	const scored=entries.map(item=>{
		const command=item.preview.match(/^\\[a-zA-Z]+/)?.[0];
		const exact=item.label===query?2:command==="\\"+query?1:0;
		const local=command && commands.has(command);
		return {item,score:exact*16+(local?6:0)+ranking.score("template",item.label)};
	});
	return scored.sort((a,b)=>b.score-a.score).map(x=>x.item);
}
