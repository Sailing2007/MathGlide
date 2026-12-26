import * as vscode from "vscode";
import {seriesSeparators} from "../core/indexedSeries";
import {fieldEdit,visitValues,type FieldEdit,fieldTarget,refreshGroup,type FieldGroup} from "../core/mathFields";
import type {Span} from "../core/mathObjects";
import {acceptsMath} from "../core/nearby";
import type {CursorContext} from "../core/context";

const zh=vscode.env.language.startsWith("zh");
function select(editor:vscode.TextEditor,field:Span){
	return new vscode.Selection(editor.document.positionAt(field.from),editor.document.positionAt(field.to));
}

// Revisit through ordinary selections. No replacement edit, clipboard or
// snippet insertion is needed just to move through a saved expression.
export class FieldVisits {
	private hint?:vscode.Disposable;
	private show(index:number,count:number){
		this.hint?.dispose();
		const keys=zh?"Tab 下一项 · Shift+Tab 上一项 · Esc 结束":"Tab next · Shift+Tab previous · Esc finish";
		this.hint=vscode.window.setStatusBarMessage("MathGlide  "+(index+1)+"/"+count+"  "+keys);
	}
	private visit?:{editor:vscode.TextEditor;group:FieldGroup;index:number;version:number;hints:boolean;before?:string[];commit?:(edit:FieldEdit)=>void};
	stop(collapse=false){
		if(!this.visit){return;}
		const {editor}=this.visit;
		const collapseHere=collapse && this.currentSelectionInside(editor);
		this.visit=undefined;
		this.hint?.dispose();
		this.hint=undefined;
		void vscode.commands.executeCommand("setContext","ultraSnips.visiting",false);
		if(collapseHere && editor===vscode.window.activeTextEditor){
			editor.selection=new vscode.Selection(editor.selection.active,editor.selection.active);
		}
	}
	begin(editor:vscode.TextEditor,at:(offset:number)=>CursorContext,batch:boolean,hints:boolean,commit?:(edit:FieldEdit)=>void){
		this.stop();
		const {document:doc,selection}=editor;
		const from=doc.offsetAt(selection.start),to=doc.offsetAt(selection.end);
		const context=at(from),bounds=context.innerMathBounds;
		if(!bounds?.closed || !acceptsMath(context) || to>bounds.inner_end){return;}
		if(batch && to-from<=1 && bounds.inner_end-bounds.inner_start<=512){
			const base=bounds.inner_start;
			const separators=seriesSeparators(doc.getText().slice(base,bounds.inner_end),from-base);
			if(separators && (from===to || separators.includes(from-base)) && separators.every(i=>acceptsMath(at(base+i)))){
				editor.selections=separators.map(i=>select(editor,{from:base+i,to:base+i+1}));
				return;
			}
		}
		const target=fieldTarget(doc.getText(),{from:bounds.inner_start,to:bounds.inner_end},{from,to});
		if(!target){
			vscode.window.setStatusBarMessage(zh?"请把光标放在完整的公式参数中":"Place the caret in a complete math argument",3000);
			return;
		}
		const {group,index,matches}=target;
		if(batch){
			if(matches.length<2 || matches.length>128 || !matches.every(f=>acceptsMath(at(f.from)))){
				vscode.window.setStatusBarMessage(zh?"未找到可一起修改的同层参数":"No matching arguments at this level",3000);
				return;
			}
			const active=group.fields[index];
			editor.selections=[active,...matches.filter(m=>m!==active)].map(f=>select(editor,f));
			return;
		}
		this.visit={editor,group,index,version:doc.version,hints,commit,before:commit?visitValues(doc.getText(),group):undefined};
		if(hints){this.show(index,group.fields.length);}
		void vscode.commands.executeCommand("setContext","ultraSnips.visiting",true);
		editor.selection=select(editor,group.fields[index]);
	}
	change(event:vscode.TextDocumentChangeEvent){
		const visit=this.visit;
		if(!visit || visit.editor.document!==event.document || !event.contentChanges.length){return;}
		const {group,index}=visit,field=group.fields[index];
		if(event.reason!==undefined || event.contentChanges.some(c=>
			c.rangeOffset<field.from || c.rangeOffset+c.rangeLength>field.to || /[\r\n]/.test(c.text))){
			this.stop();
			return;
		}
		const delta=event.contentChanges.reduce((d,c)=>d+c.text.length-c.rangeLength,0);
		field.to+=delta;
		group.to+=delta;
		for(const later of group.fields.slice(index+1)){later.from+=delta;later.to+=delta;}
		visit.version=event.document.version;
	}
	selectionChanged(event:vscode.TextEditorSelectionChangeEvent){
		const visit=this.visit;
		if(!visit || visit.editor!==event.textEditor){return;}
		if(event.kind===vscode.TextEditorSelectionChangeKind.Mouse ||
			event.kind===vscode.TextEditorSelectionChangeKind.Keyboard){
			this.current(event.textEditor);
			return;
		}
		// VS Code may echo an earlier programmatic selection after a fast
		// forward/backward jump. Check the settled caret, not that snapshot.
		const index=visit.index,version=visit.version;
		setTimeout(()=>{
			if(this.visit===visit && visit.index===index && visit.version===version){
				this.current(event.textEditor);
			}
		},30);
	}
	private currentSelectionInside(editor:vscode.TextEditor){
		const visit=this.visit;
		if(!visit || visit.editor!==editor){return false;}
		const {document:doc,selection}=editor;
		const field=visit.group.fields[visit.index];
		return editor.selections.length===1 && doc.version===visit.version &&
			doc.offsetAt(selection.start)>=field.from && doc.offsetAt(selection.end)<=field.to;
	}
	private current(editor:vscode.TextEditor){
		if(this.currentSelectionInside(editor)){return true;}
		if(this.visit?.editor===editor){this.stop();}
		return false;
	}
	move(editor:vscode.TextEditor,direction:1|-1){
		const visit=this.visit;
		if(!visit || !this.current(editor)){return false;}
		const {group}=visit;
		if(!refreshGroup(editor.document.getText(),group)){
			this.stop();
			return false;
		}
		visit.index=Math.max(0,visit.index+direction);
		const field=group.fields[visit.index];
		if(!field){
			if(visit.before && visit.commit){
				const edit=fieldEdit(group,visit.before,visitValues(editor.document.getText(),group));
				if(edit){visit.commit(edit);}
			}
			this.stop();
		}
		else if(visit.hints){this.show(visit.index,group.fields.length);}
		editor.selection=select(editor,field??{from:group.to,to:group.to});
		editor.revealRange(editor.selection,vscode.TextEditorRevealType.InCenterIfOutsideViewport);
		return true;
	}
}
