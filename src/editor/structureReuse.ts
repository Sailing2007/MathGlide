import {draftTarget,expandDraft} from "../core/reverseInput";
import {fields,withGroups,type Templates} from "../core/parameters";
import {notation} from "../snippets/notation";
import {compose} from "../core/outward";
import * as vscode from "vscode";
import {precedingCall} from "../core/callFields";
import {applyFieldEdit,type FieldEdit} from "../core/mathFields";
import {captureScopes,displayOnly,linkSelected,postfixTemplate,precedingObject,preview,replayableRange,replaySelection} from "../core/reuse";
import {acceptsMath} from "../core/nearby";
import type {CursorContext} from "../core/context";
import type {ResultInsert} from "../core/nodes";
import {toVscodeSnippet} from "../core/vscodeSnippet";

const zh=vscode.env.language.startsWith("zh");
type Operation=ResultInsert|FieldEdit|{steps:string[]};
export type Memory={saved?:ResultInsert;recent?:Operation[]};
export function lastSteps(memory?:Memory){
	const op=memory?.recent?.[0];
	if(op && "steps" in op){return op.steps;}
}

// Save only explicit operations, never the operand, previous row or selection.
// A source-dependent argument, unfinished edit or replay is not a new recipe.
function stepsFor(raw:string){
	const [left,...pipe]=raw.split("|>");
	const match=/(?:^|[ =+,;\-])@(?:[a-z]+\.)*[a-z]*(:.+)$/.exec(left.trimEnd());
	const steps=pipe.map(s=>s.trim());
	if(match && fields(match[1])?.length===1){steps.unshift(match[1]);}
	if(steps.length && steps.length<=8 && steps.every(s=>s && s.length<=96 &&
		!/[\\?@%$&#\r\n|]|\bagain\b/.test(s) && !/(?:^| )\.(?: |$)/.test(s))){return steps;}
}

export function replayEdit(op:Operation,source:string,span:{from:number;to:number},templates?:Templates){
	if("steps" in op){
		if(!templates || !replayableRange(source,span)){return;}
		const insert=source.slice(span.from,span.to);
		const result=compose({insert,tabstops:[]},op.steps,templates,withGroups(templates,notation,false));
		if(result && !result.tabstops.length && result.insert!==insert){return result.insert;}
		return;
	}
	if("changes" in op){
		if(replayableRange(source,span)){return applyFieldEdit(op,source.slice(span.from,span.to));}
		return;
	}
	return replaySelection(op,source,span);
}
export function replayTarget(source:string,bounds:{from:number;to:number},end:number,op:Operation|undefined,templates?:Templates){
	if(op && ("changes" in op || "steps" in op) && end-bounds.from<=512){
		const start=precedingCall(source.slice(bounds.from,end));
		if(start!==undefined){
			const span={from:bounds.from+start,to:end};
			if(replayEdit(op,source,span,templates)){return span;}
		}
	}
	return precedingObject(source,bounds,end);
}

type Choice=vscode.QuickPickItem & {save?:ResultInsert;edits?:string[]};
export type ReuseAction="draft"|"choose"|"capture"|"replay"|"insert"|"clear";

// Explicit templates and a bounded edit history live separately. Neither
// travels across documents, the clipboard, extension storage or telemetry.
export class StructureReuse {
	private records=new WeakMap<vscode.TextDocument,Memory>();
	get(doc:vscode.TextDocument){return this.records.get(doc);}
	close(doc:vscode.TextDocument){this.records.delete(doc);}
	reset(){this.records=new WeakMap();}

	remember(doc:vscode.TextDocument,raw:string,insert:string){
		const steps=stepsFor(raw);
		const last=steps?{steps}:postfixTemplate(raw,insert);
		if(last){this.record(doc,last);}
	}

	record(doc:vscode.TextDocument,op:Operation){
		const memory=this.get(doc);
		const recent=[op,...(memory?.recent??[]).filter(old=>JSON.stringify(old)!==JSON.stringify(op))].slice(0,3);
		this.records.set(doc,{...memory,recent});
	}

	async run(editor:vscode.TextEditor,action:ReuseAction,at:(offset:number)=>CursorContext,
		current:()=>boolean,edit:(apply:()=>Thenable<boolean>)=>Promise<boolean>,templates?:Templates){
		const doc=editor.document,source=doc.getText(),selections=editor.selections;
		const memory=this.get(doc);
		const say=(message:string)=>vscode.window.setStatusBarMessage("MathGlide  "+message,3500);
		if(action==="clear"){
			this.close(doc);
			say(zh?"已清除本文档的模板和重放":"Cleared this document’s template and replay");
			return;
		}
		if(selections.length>16){return;}
		const context=at(doc.offsetAt(editor.selection.start)),scope=context.mathBounds;
		if(!scope?.closed || !context.innerMathBounds?.closed || !acceptsMath(context)){return;}
		const bounds={from:scope.inner_start,to:scope.inner_end};
		const spans=selections.map(s=>({from:doc.offsetAt(s.start),to:doc.offsetAt(s.end)}));
		if(spans.some(s=>s.from<bounds.from || s.to>bounds.to || !acceptsMath(at(s.from)) || !acceptsMath(at(s.to)))){return;}
		if(action==="draft"){
			if(!templates || spans.length!==1){return;}
			const inner=context.innerMathBounds;
			const target=draftTarget(source,{from:inner.inner_start,to:inner.inner_end},spans[0],templates);
			if(!target){
				say(zh?"无法无损转换，请选中完整的分式、积分或上下标":"Select a complete fraction, integral or scripted term that can round-trip");
				return;
			}
			const draft=await vscode.window.showInputBox({
				title:zh?"用短写编辑公式":"Edit as math notation",
				value:target.draft,valueSelection:[target.draft.length,target.draft.length],
				prompt:zh?"Enter 确认 · Esc 保留原文":"Enter to apply · Esc to keep source",
				validateInput(input){
					const latex=expandDraft(input,templates);
					return latex?{message:latex,severity:vscode.InputBoxValidationSeverity.Info}
						:zh?"请填写完整的单个短写":"Complete one math expression";
				}
			});
			if(!draft || !current()){return;}
			const result=expandDraft(draft,templates);
			if(!result || target.text===result){return;}
			const range=new vscode.Range(doc.positionAt(target.from),doc.positionAt(target.to));
			return edit(()=>editor.edit(builder=>builder.replace(range,result)));
		}
		if(action==="insert"){
			if(!memory?.saved || (displayOnly(memory.saved) && scope.mode==="inlineMath") || selections.length!==1 || !editor.selection.isEmpty){return;}
			return edit(()=>editor.insertSnippet(new vscode.SnippetString(toVscodeSnippet(memory.saved!))));
		}
		const choices:Choice[]=[];
		if(action==="replay" && selections.length===1 && editor.selection.isEmpty){
			const obj=replayTarget(source,bounds,spans[0].to,memory?.recent?.[0],templates);
			if(!obj){return;}
			spans[0]=obj;
		}
		if(spans.some(s=>s.from===s.to)){return;}
		if(action!=="capture"){
			const recent=memory?.recent??[];
			const operations=action==="replay"?[recent[0]??memory?.saved]:[...recent,memory?.saved];
			for(const template of operations){
				if(!template || ("insert" in template && template.tabstops.length!==2)){continue;}
				const edits=spans.map(s=>replayEdit(template,source,s,templates));
				if(!edits.every((value):value is string=>!!value)){continue;}
				choices.push({label:edits[0],description:zh?"重放到选区":"Replay on selection",
					detail:"steps" in template?template.steps.join(" |> "):"changes" in template?template.changes.map(c=>c.before+" → "+c.after).join(" · "):preview(template),edits});
			}
		}
		if(action!=="replay"){
			const regions=[scope,...context.environments.slice(0,6)];
			const seen=new Set<string>();
			for(const region of regions){
				if(!region?.closed){continue;}
				const area=region===scope
					?{from:region.inner_start,to:region.inner_end}:{from:region.outer_start,to:region.outer_end};
				if(seen.has(area.from+":"+area.to)){continue;}
				seen.add(area.from+":"+area.to);
				for(const save of captureScopes(source,area,spans)){
					if(choices.some(c=>c.save?.insert===save.insert)){continue;}
					const label=preview(save),detail=save.insert.replace(/\s+/g," ");
					choices.push({label,description:zh?"记为临时模板":"Save temporary template",detail,save});
					const linked=spans.length>1 && linkSelected(save);
					if(linked){choices.push({label,description:zh?"同名选区联动":"Link selected symbols",detail,save:linked});}
				}
			}
		}
		if(!choices.length){
			say(zh?"请选择完整公式里的可变部分":"Select the variable parts of a complete formula");
			return;
		}
		const choice=action==="replay" || (action==="capture" && choices.length===1)?choices[0]:
			await vscode.window.showQuickPick(choices,{placeHolder:zh?"选择重放结果或模板范围 · □ 为待填项":"Choose a replay or template scope · □ marks a field"});
		if(!choice || !current() || memory!==this.get(doc)){return;}
		if(choice.save){
			this.records.set(doc,{...memory,saved:choice.save});
			say((zh?"已保存 · 在公式中调出补全  ":"Saved · open math suggestions to insert  ")+choice.label);
			return;
		}
		const values=choice.edits!;
		return edit(()=>editor.edit(builder=>spans.forEach((span,i)=>{
			builder.replace(new vscode.Range(doc.positionAt(span.from),doc.positionAt(span.to)),values[i]);
		})));
	}
}
