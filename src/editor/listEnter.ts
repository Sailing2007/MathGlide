import * as vscode from "vscode";
import { markdownContainer } from "../core/markdownBlock";
import type { CursorContext } from "../core/context";

// Look up the actual opening delimiter, not a list-like expression in the math.
export function afterListFormula(editor:vscode.TextEditor,context:CursorContext,scan:(position:number)=>CursorContext) {
	const doc=editor.document;
	const {line,character}=editor.selection.active;
	if(context.language!=="markdown" || !context.mode.text || !line ||
		editor.selections.length!==1 || !editor.selection.isEmpty) {return;}
	const row=doc.lineAt(line).text;
	if(character!==row.length) {return;}
	const close=doc.lineAt(line-1);
	if(!close.text.trimEnd().endsWith("$$")) {return;}
	const offset=doc.offsetAt(close.range.start)+close.text.trimEnd().length-2;
	const bounds=scan(offset).mathBounds;
	if(!bounds?.closed || bounds.delimiter!=="$$" || bounds.inner_end!==offset) {return;}
	const open=doc.positionAt(bounds.outer_start);
	if(open.line===line-1) {return;}
	const current=markdownContainer(row);
	if(current.list || !current.prefix) {return;}
	const opening=markdownContainer(doc.lineAt(open.line).text.slice(0,open.character));
	if(opening.prefix!==current.prefix) {return;}
	let marker=opening.marker;
	// The formula may be a continuation of prose rather than the first block.
	for(let i=open.line-1;!marker && i>=0 && i>=open.line-100;i--){
		const text=doc.lineAt(i).text;
		if(!text.trim()) {continue;}
		const parent=markdownContainer(text);
		if(parent.prefix!==current.prefix){return;}
		marker=parent.marker;
	}
	if(marker) {return {...marker,blank:current.index===row.length};}
}

export async function nextListItem(editor:vscode.TextEditor,plan:NonNullable<ReturnType<typeof afterListFormula>>) {
	const doc=editor.document;
	const pos=editor.selection.active;
	const {indent,symbol,gap,task,blank}=plan;
	const config=vscode.workspace.getConfiguration("markdown.extension.orderedList",doc);
	const ordered=/^\d/.test(symbol);
	const one=config.get<string>("marker","ordered")==="one";
	const digits=symbol.slice(0,-1);
	const number=Number(digits)+1;
	const withNumber=(n:number)=>String(n).padStart(digits.startsWith("0")?digits.length:1,"0")+symbol.slice(-1);
	const head=indent+(ordered?withNumber(one?1:number):symbol)+gap+task;
	const changed=await editor.edit(edit=>{
		if(blank){edit.replace(doc.lineAt(pos.line).range,head);}
		else {edit.insert(pos,"\n"+head);}
		if(!ordered || one || !config.get("autoRenumber",true)){return;}
		// Only shift the consecutive sibling run displaced by this insertion.
		let expected=number;
		for(let i=pos.line+1;i<doc.lineCount;i++){
			const text=doc.lineAt(i).text;
			if(!text.trim()){continue;}
			if(!text.startsWith(indent)){break;}
			const rest=text.slice(indent.length);
			if(/^[ \t]/.test(rest)){continue;}
			const sibling=/^(\d{1,9}[.)])(?:[ \t]|$)/.exec(rest);
			if(!sibling || sibling[1]!==withNumber(expected)){break;}
			edit.replace(new vscode.Range(i,indent.length,i,indent.length+sibling[1].length),withNumber(++expected));
		}
	});
	if(changed && vscode.window.activeTextEditor===editor){
		const target=new vscode.Position(pos.line+(blank?0:1),head.length);
		editor.selection=new vscode.Selection(target,target);
		editor.revealRange(editor.selection);
	}
}
