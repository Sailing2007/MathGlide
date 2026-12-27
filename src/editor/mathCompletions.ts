import {withReplay} from "../core/outward";
import {enclosingArgument} from "../core/objectReference";
import {precedingRow} from "../core/callFields";
import {notation} from "../snippets/notation";
import {maxInput,objectSource,parseParameters,withGroups} from "../core/parameters";
import {predictNext,nextReference,seriesContinuation,siblingPattern} from "../core/patternInput";
import {lastSteps,replayTarget,replayEdit,type Memory} from "./structureReuse";
import {displayOnly,preview as templatePreview} from "../core/reuse";
import {rankTemplates,type SuggestionRanking} from "../core/suggestionRanking";
import {contextualSuggestions} from "../core/contextSuggestions";
import type {LiveParameters} from "./liveParameters";
import {parameterPath,type Templates} from "../core/parameters";
import {applyFieldEdit,changePattern} from "../core/mathFields";
import * as vscode from "vscode";
import { acceptsMath, derivation, nearbyTerms, editableTerm, termCommands } from "../core/nearby";
import { catalog, shortMeaning } from "../core/catalog";
import { canMatchAnySnippet, matchSnippet } from "../core/snippets";
import { toVscodeSnippet } from "../core/vscodeSnippet";
import type { CursorContext } from "../core/context";
import type { SnippetBundle } from "../snippetRepository";

// Only static templates can appear in suggestions. Browsing never executes
// a replacement function from the user's snippet files.
const en=!vscode.env.language.toLowerCase().startsWith("zh");
const cache=new WeakMap<SnippetBundle,ReturnType<typeof index>>();
function index(bundle:SnippetBundle){
	const entries=catalog(bundle.snippets,false);
	const templates=new Map<string,SnippetBundle["snippets"][number]>();
	for(const s of bundle.snippets){
		const name=s.description.split(" | ")[0];
		if(typeof s.source.replacement!=="function" && !templates.has(name)){templates.set(name,s);}
	}
	return {entries,templates};
}

export function mathCompletions(doc:vscode.TextDocument,pos:vscode.Position,source:string,
	at:(offset:number)=>CursorContext,bundle:SnippetBundle,manual:boolean,parameters?:Templates,live?:ReturnType<LiveParameters["current"]>,ranking?:SuggestionRanking,memory?:Memory,structureReuse=true){
	const end=doc.offsetAt(pos), context=at(end);
	if(!acceptsMath(context)){return;}
	const before=source.slice(0,end);
	// Offer only names that resolve under the same binder as Tab. Keep
	// the token editable so a modifier can still be appended after choosing.
	if(manual && parameters && !live?.selected){
		const floor=live?.from??context.macros[0]?.inner_start??context.mathBounds!.inner_start;
		const start=Math.max(floor,before.lastIndexOf("\n")+1);
		const input=before.slice(start);
		const token=/(?:^|[ =+,;\-])(@(?:[a-z]+\.)*[a-z]*(?::[a-z]*)?)$/.exec(input)?.[1];
		if(token && input.length<=maxInput){
			const frame=live?.path.at(-1);
			const v=withReplay(parameters,withGroups(parameters,notation),lastSteps(memory));
			v.enclosing=frame?.index?frame.args[frame.index-1]:enclosingArgument(source,context);
			v.row=precedingRow(source,context);
			if(frame?.origin!==undefined){
				const at=frame.origin;
				v.previous=objectSource(source.slice(Math.max(at-maxInput,context.mathBounds!.inner_start,
					source.lastIndexOf("\n",at-1)+1),at),parameters,v.row);
			}
			if(structureReuse){
				const pos=frame?.origin??end-token.length;
				v.next=nextReference(source.slice(Math.max(context.mathBounds!.inner_start,pos-maxInput,source.lastIndexOf("\n",pos-1)+1),pos),parameters,v.row);
			}
			const options:vscode.CompletionItem[]=[];
			const edit=token.includes(":");
			const root=token.slice(0,Math.max(1,token.lastIndexOf(edit?":":".")+1));
			const names=edit?["again","var?","den?","num?","body?","fixed?","low?","high?","sub?","sup?","degree?"]:
				["next","num","den","body","var","frac","sqrt","prev","sub","sup","low","high","int","sum","prod","pd","dd","cpd","fixed","degree","binom","root"];
			for(const name of names){
				const label=root+name;
				if(!label.startsWith(token)){continue;}
				const result=parseParameters(input.slice(0,-token.length)+label,parameters,v);
				if(!result){continue;}
				const item=new vscode.CompletionItem({label,description:templatePreview(result).slice(0,100)},vscode.CompletionItemKind.Reference);
				item.range=new vscode.Range(doc.positionAt(end-token.length),pos);
				item.insertText=label;
				item.sortText="0"+options.length;
				options.push(item);
				if(options.length>=6){break;}
			}
			if(options.length){return new vscode.CompletionList(options,true);}
		}
	}
	const scope={mode:context.mode,scopes:context.latexStack};
	if(!manual && canMatchAnySnippet(bundle.snippets,{...scope,before,automatic:false})){return;}
	// A control word can own its trailing space in normal TeX. In compact
	// notation the same space starts the next parameter. Keep the prior one.
	const newField=manual && parameters && /\\[A-Za-z]+ $/.test(before.slice(-257)) &&
		parameterPath(before.slice(Math.max(context.innerMathBounds!.inner_start,end-257)),parameters).at(-1)?.fragment==="";
	const selected=live?.selected;
	const preferEdit=new Set<string>();
	const {start,items}=nearbyTerms(source,selected?live.from:end,at,selected || newField,ranking?value=>{
		const copy=ranking.score("nearby",value),edit=ranking.score("edit",value);
		if(edit>copy){preferEdit.add(value);}
		return Math.max(copy,edit);
	}:undefined);
	const prefix=selected?"":source.slice(start,end);
	const query=prefix.replace(/^\\/,"").trim();
	if(!manual && query.length<2){return;}
	const data=cache.get(bundle)??index(bundle);
	cache.set(bundle,data);
	const {entries,templates}=data;
	const range=new vscode.Range(doc.positionAt(selected?live.from:start),selected?doc.positionAt(live.end):pos);
	const results:vscode.CompletionItem[]=[];
	const add=(label:string,detail:string,insert:string|vscode.SnippetString,filter:string,group?:string,value=label)=>{
		const item=new vscode.CompletionItem({label,description:detail},
			typeof insert==="string"?vscode.CompletionItemKind.Variable:vscode.CompletionItemKind.Snippet);
		item.range=range;
		item.filterText=selected?doc.getText(range)+filter:filter;
		item.sortText="0"+String(results.length).padStart(2,"0");
		item.insertText=insert;
		if(ranking && group){
			item.command={command:"ultraSnips.internal.acceptSuggestion",title:"",arguments:[ranking.key(group,value)]};
		}
		results.push(item);
	};
	const semantic=parameters && contextualSuggestions(source,context,prefix,parameters,at,manual,live?.path,ranking);
	if(semantic){
		const labels={
			variable:["Variable","变量"],fixed:["Held constant","固定量"],choose:["Index","指标"],term:["Indexed term","通项"],
			function:["Nearby function","附近函数"],lower:["Lower bound","下限"],upper:["Upper bound","上限"],target:["Limit target","趋向值"]
		};
		for(const value of semantic.items){add(value,labels[semantic.role][en?0:1],value,prefix+value,semantic.role);}
	}
	const chain=manual && !selected && !semantic && (query.length<=1 || source[end-1]===" ")?derivation(source,context):undefined;
	if(manual && structureReuse && !chain && !prefix && !live && !semantic && /[+,;\-]\s*$/.test(before.slice(-12))){
		const line=source.slice(Math.max(end-513,context.innerMathBounds!.inner_start),end).split("\n").at(-1)!;
		const series=seriesContinuation(line);
		if(series){
			add(series.insert,(en?"General term · ":"通项 · ")+series.term,new vscode.SnippetString(toVscodeSnippet(series)),series.insert);
			add(series.next,en?"Next term":"下一项",series.next,series.next);
		}
		if(!series && parameters){
			const next=nextReference(line,parameters);
			if(next){add(next,en?"Next term":"下一项",next,next);}
		}
		const pattern=siblingPattern(line);
		if(pattern){
			const label=templatePreview(pattern);
			add(label,en?"Repeat two examples":"沿用前两项结构",new vscode.SnippetString(toVscodeSnippet(pattern)),label);
		}
	}
	const previous=chain && !chain.append?chain.rhs:undefined;
	const patternBase=chain?.rhs??items[0];
	const pinned=chain && memory?.saved?.insert===chain.rhs?memory.saved:undefined;
	if(pinned && chain){
		const label=templatePreview(pinned),body=new vscode.SnippetString(toVscodeSnippet(pinned));
		const action=en?"Edit selected fields":"填写已选参数";
		if(chain.append){continueRow(label,body,action);}
		else{add(label,action,body,prefix+chain.rhs);}
	}
	// A matching edit is a previewable alternative on an explicit
	// derivation request. Never apply it on Enter or when typing a term.
	if(chain && !pinned && memory?.recent){
		for(const op of memory.recent){
			if("insert" in op){continue;}
			const changed="steps" in op?replayEdit(op,chain.rhs,{from:0,to:chain.rhs.length},parameters):applyFieldEdit(op,chain.rhs);
			if(!changed){continue;}
			const action=(en?"Replay · ":"重放 · ")+("steps" in op?op.steps.join(" |> "):op.changes.map(c=>c.before+" → "+c.after).join(" · "));
			if(chain.append){continueRow(changed,new vscode.SnippetString().appendText(changed),action);}
			else{add(changed,action,changed,prefix+changed);}
			break;
		}
	}
	const examples=chain?[chain.prior]:items.slice(1);
	if(!pinned && manual && patternBase && (chain || prefix)){
		const edit=editableTerm(patternBase);
		for(const example of examples){
			if(!example){continue;}
			const pattern=changePattern(patternBase,example,!!chain);
			if(!pattern){continue;}
			if(!chain && pattern.tabstops.length===edit.tabstops.length &&
				pattern.tabstops.every((p,i)=>p.from===edit.tabstops[i].from && p.to===edit.tabstops[i].to)){break;}
			const stops=pattern.tabstops.slice(0,-1);
			const preview=stops.reduceRight((text,f)=>text.slice(0,f.from)+"□"+text.slice(f.to),patternBase);
			const linked=new Set(stops.map(s=>s.index[0])).size<stops.length;
			const detail=linked?(en?"Edit with linked subscripts":"联动修改下标"):(en?"Edit changed fields":"只改变化项");
			const body=new vscode.SnippetString(toVscodeSnippet(pattern));
			if(chain?.append){continueRow(preview,body,detail);}
			else{add(preview,detail,body,prefix+patternBase);}
			break;
		}
	}
	if(chain?.prior && structureReuse && !pinned){
		const next=predictNext(chain.prior,chain.rhs);
		if(next){
			const action=en?"Next pattern · @next":"按规律续写 · @next";
			if(chain.append){continueRow(next,new vscode.SnippetString().appendText(next),action);}
			else{add(next,action,next,prefix+next);}
		}
	}
	if(previous){add(previous,en?"Previous right-hand side":chain?.relation?"上一行关系式右侧":"上一行等号右侧",previous,previous);}
	if(chain?.append){continueRow(chain.rhs,new vscode.SnippetString().appendText(chain.rhs),en?"Reuse right-hand side":"沿用右侧");}
	function continueRow(preview:string,body:vscode.SnippetString,action:string){
		const marker="&"+(chain?.relation??"=")+" ";
		const gap=source[end-1]===" "?"":" ";
		const snippet=new vscode.SnippetString().appendText(prefix+gap+"\\\\\n"+marker);
		snippet.value+=body.value;
		const label=marker+preview;
		const detail=(en?"Continue · ":"续行 · ")+action;
		// Share the native filter range with the other candidates. Echo its
		// exact text so the last variable survives replacement.
		add(label,detail,snippet,prefix+label);
		if(results.length===1){results[0].preselect=true;}
	}
	// Reuse is explicit. A typed command, active parameter or derivation
	// keeps its normal candidates and replacement range.
	if(manual && memory && !selected && context.innerMathBounds?.closed){
		const bounds=context.innerMathBounds;
		const obj=!live && !semantic && !chain && memory.recent?.length && (!prefix || /^[a-zA-Z]$/.test(prefix))
			?replayTarget(source,{from:bounds.inner_start,to:bounds.inner_end},end,memory.recent[0],parameters):undefined;
		if(memory.recent && obj && doc.positionAt(obj.from).line===pos.line && (!prefix || start===obj.from || (start>obj.from && source[obj.from]==="\\"))){
			const target=source.slice(obj.from,end);
			const seen=new Set<string>();
			for(const op of memory.recent){
				const insert=replayEdit(op,source,obj,parameters);
				if(!insert || seen.has(insert)){continue;}
				seen.add(insert);
				const label=op===memory.recent[0]?(en?"Replay last edit":"重放上次编辑"):(en?"Recent edit":"近期编辑");
				add(insert,label,insert,target+insert);
				results[results.length-1].range=new vscode.Range(doc.positionAt(obj.from),pos);
				if(seen.size===2){break;}
			}
		}
		if(memory.saved && !prefix && (!displayOnly(memory.saved) || context.mathBounds?.mode!=="inlineMath")){
			const label=templatePreview(memory.saved);
			add(label,en?"Temporary template":"临时模板",new vscode.SnippetString(toVscodeSnippet(memory.saved)),label);
			results[results.length-1].command={command:"ultraSnips.internal.templateInserted",title:"",arguments:[doc.version,end]};
		}
	}
	let offeredEdit=false;
	for(const value of items.slice(0,6-(semantic?.items.length??0))){
		if(value===prefix){continue;}
		const keys=termCommands(value).map(cmd=>entries.find(e=>e.preview===cmd || e.preview===cmd+"{□}□")?.label)
			.filter(Boolean).join(" ");
		const copy=()=>{if(value!==previous && !semantic?.items.includes(value)){add(value,keys,value,prefix+value,"nearby");}};
		const editFirst=!offeredEdit && preferEdit.has(value);
		if(!editFirst){copy();}
		if(!offeredEdit){
			offeredEdit=true;
			const fields=editableTerm(value);
			if(fields.tabstops.length){add(value+(en?"  ·  Edit":"  ·  改写"),en?"Tab between fields":"Tab 换字段",new vscode.SnippetString(toVscodeSnippet(fields)),prefix+value,"edit",value);}
		}
		if(editFirst){copy();}
	}
	if(query){
		const matches=entries.filter(e=>e.label.startsWith(query) || e.preview.startsWith("\\"+query));
		for(const e of ranking?rankTemplates(matches,query,ranking,source,start,context,at):matches){
			const snippet=templates.get(e.label);
			if(!snippet || snippet.source.lineBlock || snippet.source.indexedSeries){continue;}
			const hit=matchSnippet(snippet,{...scope,before:e.label});
			if(!hit || hit.replaceStart!==0){continue;}
			const result=hit.replacement;
			if(!result.insert || result.insert.includes("\n") || result.insert===prefix){continue;}
			const command=e.preview.match(/^\\[A-Za-z]+/)?.[0];
			const filter=e.label.startsWith(query)?e.label:command?.slice(1);
			add(command??e.label,e.label+" · "+shortMeaning(e.description,en),
				result.tabstops.length?new vscode.SnippetString(toVscodeSnippet(result)):result.insert,
				(prefix.startsWith("\\")?"\\":"")+(filter??query),"template",e.label);
			if(results.length>=10){break;}
		}
	}
	return results.length?new vscode.CompletionList(results,true):undefined;
}
