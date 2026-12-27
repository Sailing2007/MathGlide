import * as vscode from "vscode";
import {focusPlan,focusRequest} from "../core/focus";
import type {Span} from "../core/mathObjects";
import type {Piece} from "../core/outward";
import type {Templates,Vocabulary} from "../core/parameters";

// The transient input never replaces the selection or enters a mirror.
export async function focusedInput(editor:vscode.TextEditor,start:number,piece:Piece,path:Span[],
	templates:Templates,v:Vocabulary,current:()=>boolean,direct?:string){
	const parse=(value:string)=>focusPlan(piece,path,value,templates,v);
	if(direct!==undefined){return parse(direct);}
	const zh=vscode.env.language.startsWith("zh");
	const mark=vscode.window.createTextEditorDecorationType({
		backgroundColor:new vscode.ThemeColor("editor.rangeHighlightBackground"),
		border:"1px solid",borderColor:new vscode.ThemeColor("editor.selectionHighlightBorder")
	});
	function highlight(range:Span){
		editor.setDecorations(mark,[new vscode.Range(editor.document.positionAt(start+range.from),
			editor.document.positionAt(start+range.to))]);
	}
	try{
		highlight(path[0]);
		const value=await vscode.window.showInputBox({
			title:zh?"组合当前数学结构":"Compose at math focus",
			placeHolder:"sqrt |> int dt 0 1",
			prompt:zh?".. 外一层   = 换形   - 拆包装   () 括号   bounds 补界":".. parent   = switch   - unwrap   () parentheses   bounds add limits",
			validateInput(input){
				if(!current()){return zh?"公式已改变":"Expression changed";}
				const result=parse(input);
				const request=focusRequest(input);
				const target=request && path[request.depth];
				if(!target){return zh?"已到最外层":"Already at the outermost layer";}
				highlight(target);
				const before=piece.insert.slice(target.from,target.to);
				if(!result && request.rest){return zh?"此层无法应用该操作":"No valid operation at this layer";}
				const message=result?result.plan.tabstops.slice(0,-1).reduceRight((s,f)=>
					f.from===f.to?s.slice(0,f.from)+"□"+(f.link??"")+s.slice(f.to):s,result.plan.insert):before;
				return {message:message.slice(0,240),severity:vscode.InputBoxValidationSeverity.Info};
			}
		});
		if(value && current()){return parse(value);}
	}finally{mark.dispose();}
}

// Keep the current argument when a reshape rebuilds earlier, already
// filled mirrors. Check every selection before each native navigation.
export async function resumeField(editor:vscode.TextEditor,start:number,plan:Piece,index:number,current:()=>boolean){
	const doc=editor.document,slots=plan.tabstops.slice(0,-1);
	for(let i=0;i<index;i++){
		if(!current()){return;}
		const group=slots.filter(f=>f.index[0]===i);
		if(!group.length || group.length!==editor.selections.length || !editor.selections.every(s=>
			group.some(f=>start+f.from===doc.offsetAt(s.start) && start+f.to===doc.offsetAt(s.end)))){return;}
		await vscode.commands.executeCommand("jumpToNextSnippetPlaceholder");
	}
}
