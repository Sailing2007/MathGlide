import {enclosingArgument,objectToken} from "../core/objectReference";
import {alignedRow,selectionSpans} from "../core/mathObjects";
import {outward,withReplay} from "../core/outward";
import {argumentReference,boundScript,differential} from "../core/argumentReference";
import {boundName} from "../core/parameterSemantics";
import {nextReference,patternTemplates} from "../core/patternInput";
import type {ResultInsert} from "../core/nodes";
import {precedingRow} from "../core/callFields";
import {expressionInput} from "../core/expressionInput";
import {objectSource,maxInput,scriptInput,parseParameters,withGroups,type ParameterFrame,type Templates} from "../core/parameters";
import * as vscode from "vscode";
import type { LatexSuiteConfig } from "../config";
import type { CursorContext } from "../core/context";
import { acceptsMath } from "../core/nearby";
import { outerLevel,hintPosition } from "../core/notation";
import { notation } from "../snippets/notation";

export function notationEnabled(config:LatexSuiteConfig){
	const options=config.snippets;
	return config.enabled && options.enabled && options.compactInput &&
		(!vscode.workspace.isTrusted || !(options.source.trim() || options.files.some(f=>f.trim())));
}

export function formulaInput(templates:Templates,source:string, context:CursorContext,config:LatexSuiteConfig, space=false,selectionStart?:number,fieldStart?:number,explicit=false,saved?:ResultInsert,field?:ParameterFrame,again?:string[]){
	if(!notationEnabled(config) || !acceptsMath(context)){return;}
	const from=context.mathBounds!.inner_start;
	const end=context.offset-(space?1:0);
	if(space && (source[end]!==" " || context.macros.length || context.environments.length ||
		context.innerMathBounds?.inner_start!==from || end-from>4096)){return;}
	const selected=selectionStart!==undefined;
	if(selected && (selectionStart<from || end-selectionStart>maxInput ||
		/[a-zA-Z0-9\\]/.test(source[selectionStart-1]??"") || /[a-zA-Z0-9]/.test(source[end]??""))){return;}
	// A postfix typed into a live field must never wrap the parent operator.
	const local=explicit && !selected?source.slice(Math.max(from,end-maxInput-1),end).split("\n").at(-1):undefined;
	let begin=selectionStart??Math.max(from,end-(local?.length??maxInput+1),fieldStart??from);
	const macro=context.macros[0];
	if(!selected && !space && !fieldStart && macro?.closed && macro.inner_start>begin &&
		objectToken.test(source.slice(macro.inner_start,end)) && enclosingArgument(source,context)!==undefined){
		begin=macro.inner_start;
	}
	const input=source.slice(begin,end);
	const text=!space && /\\[a-zA-Z]+ $/.test(input)?input.slice(0,-1):input;
	if(config.structureReuse && !space && /\b(?:use|same) /.test(text)){
		const env=context.environments[0];
		const rows=!selected && fieldStart===undefined && env?.closed && ["align","align*","aligned"].includes(env.name)
			?source.slice(Math.max(begin-2*maxInput-4,env.inner_start),begin).split(/\r?\n/).slice(-3,-1):undefined;
		templates=patternTemplates(templates,text,saved,rows);
	}
	const vocabulary=withReplay(templates,withGroups(templates,notation,config.contextualParameters),config.structureReuse?again:undefined);
	if(text.includes("@") && !space){
		vocabulary.row=precedingRow(source,context);
		if(/@[a-z:?]/.test(text)){vocabulary.enclosing=enclosingArgument(source,context);}
		const at=field?.origin??begin;
		if(config.structureReuse && text.includes("@next")){
			const pos=field?.origin??(selected?begin:begin+text.indexOf("@next"));
			vocabulary.next=nextReference(source.slice(Math.max(from,pos-maxInput,source.lastIndexOf("\n",pos-1)+1),pos),templates,vocabulary.row);
		}
		if(at>from && (field || selected)){
			const prefix=source.slice(Math.max(from,at-maxInput,source.lastIndexOf("\n",at-1)+1),at);
			vocabulary.previous=objectSource(prefix,templates,vocabulary.row);
		}
	}
	if(field && !selected && !space && fieldStart===begin && field.fragment===text){
		if(field.index){vocabulary.enclosing=field.args[field.index-1];}
		vocabulary.runningIndex=field.code==="iseq"?"i":field.index===2?boundName(field.code,field.args[0]??""):undefined;
		const value=differential(text,field.code,field.index)??argumentReference(text,field.code,field.index,field.args);
		if(value){return {start:begin,finish:end,insert:value,tabstops:[],dots:[],safe:false,missing:0};}
		const script=boundScript(text,vocabulary.runningIndex);
		if(script){
			const result=scriptInput(script,templates,vocabulary);
			if(result?.start===0){return {...result,start:begin,finish:end,dots:[]};}
		}
	}
	if(text.includes(" .") && fieldStart===undefined && !selected){vocabulary.row=precedingRow(source,context);}
	if(text.lastIndexOf("|>")>text.lastIndexOf("\n")){
		if(!space && (explicit || selected)){
			const row=!selected && context.environments[0]?.closed && /^(?:aligned|align\*?)$/.test(context.environments[0].name)
				?alignedRow(text.slice(0,text.indexOf("|>"))):undefined;
			const offset=row?.rhs?text.slice(0,text.indexOf("|>")).lastIndexOf(row.rhs):0;
			if(row && vocabulary.row){vocabulary.previous=vocabulary.row.source;}
			const plan=outward(text.slice(offset),templates,vocabulary,selected);
			if(plan){return {...plan,start:begin+offset+plan.start,finish:end};}
			// A command ending immediately before a native field's closing
			// brace can consume that field, never its parent or the next slot.
			if(!selected && source[end]==="}" && text.length<=maxInput){
				const target=selectionSpans(source,begin,Math.min(end+maxInput,context.mathBounds!.inner_end),end)
					.find(s=>s.to===end && s.from>begin && source[s.from-1]==="{" && s.from<begin+text.indexOf("|>"));
				if(target){
					const local=outward(source.slice(target.from,end),templates,vocabulary);
					if(local){return {...local,start:target.from+local.start,finish:end};}
				}
			}
		}
		return;
	}
	// Only take a closing brace if it completes a group inside the match.
	// A following outer template delimiter must remain in the document.
	function read(value:string){
		const params=parseParameters(value,templates,vocabulary);
		const script=scriptInput(value,templates,vocabulary,selected && source[begin-1]==="{");
		if(params && (!script || params.start<=script.start)){return {...params};}
		return script;
	}
	let result=read(text),finish=end;
	// Composite expansion is explicit. Keep completion, previews, automatic
	// commits and in-progress suffixes on the existing local parser.
	if((explicit || selected) && !space){
		const joined=expressionInput(text,templates,vocabulary,selected);
		if(joined && (!result || joined.start<result.start ||
			(joined.start===result.start && joined.insert!==result.insert))){
			result=joined;
		}
	}
	if(!space && !selected && source[end]==="}" && text.includes("{")){
		const closes=source.slice(end,end+12).match(/^}+/)?.[0]??"";
		for(let n=1;n<=closes.length;n++){
			const option=read(text+closes.slice(0,n));
			if(option && (!result || option.start<result.start ||
				(option.start===result.start && option.missing<result.missing))){
				result=option;finish=end+n;
			}
		}
	}
	if(!result || (selected && result.start!==0)){return;}
	if(result.insert.includes("\\begin{cases}") && context.mathBounds?.mode!=="blockMath"){return;}
	if(space && (!result.safe || result.missing || !outerLevel(source.slice(from,end)))){return;}
	result.start+=begin;
	for(const mark of result.dots){mark.offset+=begin;}
	return {...result,finish};
}

export class NotationHints {
	private readonly palette=[1,2,3].map(n=>new vscode.ThemeColor("editorBracketHighlight.foreground"+n));
	private readonly faintPalette=this.palette.map(color=>
		`color-mix(in srgb, var(--vscode-${color.id.replaceAll(".","-")}) 42%, transparent)`);
	private readonly colors=this.palette.map(color=>vscode.window.createTextEditorDecorationType({
		color,fontWeight:"bold"
	}));
	private readonly hints:vscode.TextEditorDecorationType[]=[];
	private shown=0;
	private previous?:vscode.TextEditor;
	dispose(){for(const d of [...this.colors,...this.hints]){d.dispose();}}
	show(editor?:vscode.TextEditor,parsed?:ReturnType<typeof formulaInput>){
		if(this.previous && (this.previous!==editor || !parsed?.dots.length)){
			for(const d of [...this.colors,...this.hints]){this.previous.setDecorations(d,[]);}
			this.previous=undefined;
			this.shown=0;
		}
		if(!editor || !parsed?.dots.length){return;}
		this.previous=editor;
		const at=(n:number)=>editor.document.positionAt(n);
		this.colors.forEach((style,n)=>editor.setDecorations(style,parsed.dots.filter(d=>d.depth%3===n)
			.map(d=>new vscode.Range(at(d.offset),at(d.offset+1)))));
		const open=parsed.dots.filter(d=>d.open).reverse();
		const caret=editor.selection.active;
		const cursor=editor.options.cursorStyle;
		const block=cursor!==vscode.TextEditorCursorStyle.Line && cursor!==vscode.TextEditorCursorStyle.LineThin;
		const {column,pad}=hintPosition(editor.document.lineAt(caret.line).text,caret.character,block);
		const anchor=caret.with({character:column});
		const range=new vscode.Range(anchor,anchor);
		// VS Code groups injected text at the caret into the width of a
		// block cursor. Anchor after its cell, in inside-out pairing order.
		const marks=open.map(d=>({contentText:"}",color:this.faintPalette[d.depth%this.faintPalette.length]}));
		if(pad && marks.length){marks.unshift({contentText:"\u00a0",color:this.faintPalette[0]});}
		for(let n=0;n<Math.max(marks.length,this.shown);n++){
			const style=this.hints[n]??=vscode.window.createTextEditorDecorationType({after:{}});
			editor.setDecorations(style,marks[n]?[{range,renderOptions:{after:marks[n]}}]:[]);
		}
		this.shown=marks.length;
	}
}
