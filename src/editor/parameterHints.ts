import {frameAdvice} from "../core/parameterSemantics";
import {notation} from "../snippets/notation";
import {english} from "../snippets/english";
import {optionalHints,optionalFirst} from "../snippets/forms";
import * as vscode from "vscode";
import type {LiveParameters} from "./liveParameters";
import {parameterGuide} from "../core/parameterGuide";
import {gridShape,type FieldRole,type ParameterFrame} from "../core/parameters";
import {parameterLabels} from "../snippets/parameterLabels";

export type HintMode="auto"|"statusBar"|"off";
const gap="\u00a0\u00a0";

type Focus=ReturnType<LiveParameters["focus"]>;
function cell(frame:FieldRole){
	const shape=gridShape(frame.code);
	if(!shape){return;}
	const {cases,cols}=shape;
	const row=1+Math.floor(frame.index/cols),col=1+frame.index%cols;
	if(cases){return row+" · "+(vscode.env.language.startsWith("zh")?(col===1?"表达式":"条件"):(col===1?"value":"condition"));}
	return row+","+col;
}

function role(field:FieldRole){
	const label=cell(field)??parameterLabels.get(field.code)?.[field.index];
	return (field.head??field.code)+(label?"·"+label:"");
}

function caption(path:ParameterFrame[],contextual:boolean,focus:Focus,typing:boolean){
	const current=path.at(-1);
	if(!current){return;}
	const position=cell(current);
	const parents=focus?(typing?[...focus.trail,...path.slice(0,-1)]:focus.trail.slice(0,-1)):path.slice(0,-1);
	const visible=parents.length>3?[role(parents[0]),"…",...parents.slice(-2).map(role)]:parents.map(role);
	const context=visible.length?visible.join(" › ")+" › ":"";
	const step=focus && focus.total>1?gap+focus.step+"/"+focus.total:"";
	const next=focus?.next && !typing?" → "+role(focus.next):"";
	const guide=parameterGuide(path,!!focus && !typing)!;
	const name=position??parameterLabels.get(current.code)?.[current.index];
	if(!name){return;}
	const advice=contextual && !current.fragment?frameAdvice(path,notation):undefined;
	const values=advice?.bound?[advice.bound]:advice?.choices.slice(0,3)??[];
	const suggestion=values.length?" · "+values.join(" / "):"";
	if(focus || position || path.length>1 || current.index || current.fragment){
		const before=guide.filled.length?guide.filled.join(" · ")+gap:"";
		const value=current.fragment?(guide.inherited?" ⇒ ":" ")+guide.active:suggestion;
		const ahead=guide.next.map(f=>{
			if(f.code!==current.code){return role(f);}
			const label=cell(f)??parameterLabels.get(f.code)?.[f.index];
			if(f.code==="seq" || f.code==="iseq"){return "("+label+" "+(f.index===1?"n":",")+")";}
			return label;
		}).join(" · ");
		const rest=guide.remaining>guide.next.length?" +"+(guide.remaining-guide.next.length):"";
		const holes=guide.holes?gap+"□×"+guide.holes:"";
		const suffix=ahead?" → "+ahead+rest:"";
		return [context+(current.head??current.code)+gap+before,"["+name+value+"]",holes+suffix+step+next];
	}
	const names=parameterLabels.get(current.code);
	if(!names?.[current.index]){return;}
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
	private readonly field=vscode.window.createTextEditorDecorationType({
		backgroundColor:new vscode.ThemeColor("editor.wordHighlightBackground"),
		rangeBehavior:vscode.DecorationRangeBehavior.ClosedClosed
	});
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
		this.field.dispose();
	}
	show(editor:vscode.TextEditor|undefined,path:ParameterFrame[],mode:HintMode,hasDots:boolean,contextual:boolean,focus:Focus,typing:boolean,outline?:string,continuation?:string){
		const parts=mode==="off"?undefined:continuation?[process.platform==="darwin"?"Ctrl+. → ":"Ctrl+Alt+. → ",continuation,""]:outline?["Tab → ",outline,""]:caption(path,contextual,focus,typing);
		const pieces=vscode.env.language.startsWith("zh")?parts:parts?.map(english);
		const caret=editor?.selection.active;
		const line=editor && caret && pieces?editor.document.lineAt(caret.line):undefined;
		const status=!!continuation || mode==="statusBar" || hasDots || !!(line && caret &&
			(line.text.length-caret.character>16 || (pieces?.join("").length??0)+line.text.length>86 || line.text.replace(/[^\x00-\x7f]/g,"xx").length>48));
		// A raw argument is only trustworthy when its literal suffix matches.
		// Preset or normalized arguments may have no range in the source.
		let highlight:vscode.Range|undefined;
		if(mode==="auto" && editor && caret && pieces && line){
			const fragment=typing && !outline?path.at(-1)?.fragment:undefined;
			if(fragment && line.text.slice(0,caret.character).endsWith(fragment)){
				highlight=new vscode.Range(caret.translate(0,-fragment.length),caret);
			}else if(!typing && focus && focus.from<focus.to){
				highlight=new vscode.Range(editor.document.positionAt(focus.from),editor.document.positionAt(focus.to));
			}
		}
		const key=pieces && line?[editor?.document.version,caret?.line,status,highlight?.start.character,
			highlight?.end.character,...pieces].join("|"):"";
		if(this.previous===editor && key===this.key){return;}
		if(this.previous && (!pieces || status || this.previous!==editor)){
			for(const part of this.parts){this.previous.setDecorations(part,[]);}
		}
		if(this.previous && this.previous!==editor){this.previous.setDecorations(this.field,[]);}
		if(editor && (this.previous || pieces)){
			editor.setDecorations(this.field,highlight?[highlight]:[]);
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
