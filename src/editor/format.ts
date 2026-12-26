import * as vscode from "vscode";
import { getConfig, isSupportedDocument } from "../config";
import { formatFormula, hasInlinePadding } from "../core/format";
import type { CursorContext, MathBounds } from "../core/context";
import { registerNeovim } from "./neovim";

type Editor = vscode.TextEditor;
type Pending = {editor:Editor; version:number; offset:number; bounds?:MathBounds};

export function needsInlineGap(doc:vscode.TextDocument,text:string){
	if(!["markdown","quarto","rmd"].includes(doc.languageId) || !/^[\p{L}\p{N}]/u.test(text)){return false;}
	const options=vscode.workspace.getConfiguration("ultraSnips",doc);
	return options.get("formatOnMathLeave",true) && options.get("spaceAfterInlineMath",true);
}

export function registerFormatter(
	scan:(doc:vscode.TextDocument, offset:number)=>CursorContext,
	format:(editor:Editor, edits:ReturnType<typeof formatFormula>)=>Promise<boolean>,
	exiting:(editor:Editor)=>boolean,
) {
	let pending:Pending|undefined;
	let timer:ReturnType<typeof setTimeout>|undefined;
	let applying=false;

	function reset(){
		if (timer) { clearTimeout(timer); }
		pending=undefined;
	}
	function enabled(doc:vscode.TextDocument) {
		return vscode.workspace.getConfiguration("ultraSnips",doc).get("formatOnMathLeave",true);
	}
	async function current(editor:Editor, offset=editor.document.offsetAt(editor.selection.active),separator=false) {
		const doc=editor.document;
		if (applying || !isSupportedDocument(doc) || editor.selections.length!==1 || !editor.selection.isEmpty) {return false;}
		const config=getConfig(doc);
		if (!config.enabled) {return false;}
		const ctx=scan(doc,offset);
		const bounds=ctx.mathBounds;
		if (!bounds?.closed || ctx.comment || ctx.kind==="codeBlock" || ctx.kind==="inlineCode") {return false;}
		const unit=editor.options.insertSpaces===false?"\t":" ".repeat(Math.min(8,Number(editor.options.tabSize)||2));
		const edits=formatFormula(doc.getText(),bounds,unit,config.bracketEnlargement.enabled?config.bracketEnlargement.triggers:[]);
		if(separator){edits.push({start:bounds.outer_end,end:bounds.outer_end,text:" "});}
		if (!edits.length) {return false;}
		reset();
		applying=true;
		try { return await format(editor,edits); }
		finally { applying=false; }
	}

	function schedule(){
		if (timer) {clearTimeout(timer);}
		const dirty=pending;
		if(!dirty) {return;}
		timer=setTimeout(()=>{
			const e=dirty.editor, doc=e.document;
			if (pending!==dirty || e!==vscode.window.activeTextEditor || doc.isClosed ||
				doc.version!==dirty.version || e.selections.length!==1 || !e.selection.isEmpty || !enabled(doc)) {return;}
			const bounds=dirty.bounds ?? scan(doc,dirty.offset).mathBounds;
			if (!bounds?.closed) { reset(); return; }
			dirty.bounds=bounds;
			const pos=doc.offsetAt(e.selection.active);
			if (pos>=bounds.outer_start && pos<bounds.outer_end) {return;}
			reset();
			void current(e,dirty.offset).catch(error=>console.error("MathGlide formatting",error));
		},100);
	}

	// A following keystroke can cancel the delayed leave handler. Finish
	// padding cleanup before Tab returns, even for a previously saved formula.
	async function onTabExit(editor:Editor,bounds:MathBounds) {
		const doc=editor.document;
		const dirty=pending?.editor===editor && pending.version===doc.version &&
			pending.offset>=bounds.inner_start && pending.offset<=bounds.inner_end;
		if(!enabled(doc)){return;}
		const source=doc.getText();
		const separator=bounds.delimiter==="$" && bounds.mode==="inlineMath" && bounds.closed &&
			doc.offsetAt(editor.selection.active)===bounds.outer_end &&
			needsInlineGap(doc,source.slice(bounds.outer_end,bounds.outer_end+2));
		if (dirty || separator || hasInlinePadding(source,bounds)) {
			await current(editor,bounds.inner_start,separator);
		}
	}
	const disposable=vscode.Disposable.from(
		vscode.commands.registerCommand("ultraSnips.format",()=> {
			const e=vscode.window.activeTextEditor;
			return e?current(e):false;
		}),
		registerNeovim(current),
		vscode.workspace.onDidChangeTextDocument(event=>{
			const editor=vscode.window.activeTextEditor;
			if(!editor || editor.document!==event.document || !event.contentChanges.length) {return;}
			// Tab may append a line after the closing delimiter. Keep the
			// pending formula instead of treating that newline as user input.
			if (exiting(editor) && pending?.editor===editor && event.reason===undefined) {
				pending.version=event.document.version;
				pending.offset=event.contentChanges.reduce((a,c)=>Math.min(a,c.rangeOffset),pending.offset);
				pending.bounds=undefined;
				schedule();
				return;
			}
			reset();
			const doc=event.document;
			if(applying || event.reason!==undefined || editor.selections.length!==1 ||
				!isSupportedDocument(doc) || !enabled(doc)) {return;}
			// Use the changed position, not the destination of a click or Tab.
			const change=event.contentChanges.reduce((first,item)=>item.rangeOffset<first.rangeOffset?item:first);
			if (change.text.length>32000) {return;}
			pending={editor,version:doc.version,offset:change.rangeOffset};
			schedule();
		}),
		vscode.window.onDidChangeTextEditorSelection(event=>{
			if(pending?.editor===event.textEditor) {schedule();}
		}),
		vscode.window.onDidChangeActiveTextEditor(reset),
		new vscode.Disposable(reset),
	);
	return Object.assign(disposable,{onTabExit});
}
