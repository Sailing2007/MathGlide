import {frameAdvice} from "../core/parameterSemantics";
import {notation} from "../snippets/notation";
import {english} from "../snippets/english";
import {optionalHints,optionalFirst} from "../snippets/forms";
import * as vscode from "vscode";
import type {ParameterFrame} from "../core/parameters";
import {parameterLabels} from "../snippets/parameterLabels";

export type HintMode="auto"|"statusBar"|"off";
const gap="\u00a0\u00a0";

function cell(frame:ParameterFrame){
	const shape=/^(mat|pmat|det|cases)([1-9])(?:x([1-9]))?$/.exec(frame.code);
	if(!shape){return;}
	const cases=shape[1]==="cases",cols=cases?2:Number(shape[3]??shape[2]);
	const row=1+Math.floor(frame.index/cols),col=1+frame.index%cols;
	if(cases){return row+" · "+(vscode.env.language.startsWith("zh")?(col===1?"表达式":"条件"):(col===1?"value":"condition"));}
	return row+","+col;
}

function caption(path:ParameterFrame[],contextual:boolean){
	const current=path.at(-1);
	if(!current){return;}
	const position=cell(current);
	if(position){return [current.code+gap,"["+position+"]",""];}
	const names=parameterLabels.get(current.code);
	if(!names?.[current.index]){return;}
	const advice=contextual && !current.fragment?frameAdvice(path,notation):undefined;
	const values=advice?.bound?[advice.bound]:advice?.choices.slice(0,3)??[];
	const suggestion=values.length?" · "+values.join(" / "):"";
	const parent=path.at(-2);
	const context=parent?(parent.head??parent.code)+"·"+(cell(parent)??parameterLabels.get(parent.code)?.[parent.index]??"")+" › ":"";
	const before=names.slice(0,current.index);
	const after=names.slice(current.index+1);
	const optional=optionalHints.get(current.code);
	if(optional){after.push("("+optional+")");}
	const first=optionalFirst.get(current.code);
	if(!current.index && first){before.push("("+first+")");}
	return [context+(current.head??current.code)+gap+(before.length?before.join(gap)+gap:""),
		"["+names[current.index]+suggestion+"]",after.length?gap+after.join(gap):""];
}

// Keep suggestions and Tab independent. Decorations are attached to the
// physical end of the line, never between the caret and the next character.
export class ParameterHints {
	private readonly parts=[false,true,false].map(active=>vscode.window.createTextEditorDecorationType({
		after:{color:new vscode.ThemeColor(active?"editorLightBulb.foreground":"descriptionForeground"),
			fontWeight:active?"bold":"normal"}
	}));
	private readonly status=vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left,99);
	private previous?:vscode.TextEditor;
	private key="";
	dispose(){
		for(const part of this.parts){part.dispose();}
		this.status.dispose();
	}
	show(editor:vscode.TextEditor|undefined,path:ParameterFrame[],mode:HintMode,hasDots:boolean,contextual:boolean){
		const parts=caption(path,contextual);
		const pieces=vscode.env.language.startsWith("zh")?parts:parts?.map(english);
		const caret=editor?.selection.active;
		const line=editor && caret && pieces?editor.document.lineAt(caret.line):undefined;
		const status=mode==="statusBar" || hasDots || !!(line && caret &&
			(line.text.length-caret.character>16 || line.text.replace(/[^\x00-\x7f]/g,"xx").length>48));
		const key=pieces && line?[editor?.document.version,caret?.line,status,...pieces].join("|"):"";
		if(this.previous===editor && key===this.key){return;}
		if(this.previous && (!pieces || status || this.previous!==editor)){
			for(const part of this.parts){this.previous.setDecorations(part,[]);}
		}
		this.previous=pieces?editor:undefined;
		this.key=key;
		if(status && pieces && editor){
			this.status.text=pieces.join("");
			this.status.show();
			return;
		}
		this.status.hide();
		if(!pieces || !editor || !line){return;}
		const range=new vscode.Range(line.range.end,line.range.end);
		pieces[0]=gap+"\u00a0"+pieces[0];
		this.parts.forEach((part,n)=>editor.setDecorations(part,pieces[n]?[{
			range,renderOptions:{after:{contentText:pieces[n]}}
		}]:[]));
	}
}
