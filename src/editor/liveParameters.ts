import * as vscode from "vscode";
import type {ResultInsert} from "../core/nodes";
import type {ParameterFrame,ParameterLayout} from "../core/parameters";
import {parameterRoles} from "../snippets/parameterRoles";
import {nativeSum,indexStart} from "../core/parameterSemantics";

// VS Code owns navigation and selections. Track only the simple, unlinked
// arguments of the last template, and abandon ambiguous edits immediately.
export class LiveParameters {
	private constructor(readonly editor:vscode.TextEditor,private layout:ParameterLayout,
		private fields:{from:number;to:number;index:number;touched:boolean}[],private parent?:ParameterFrame){}

	static begin(editor:vscode.TextEditor,start:number,result:ResultInsert,layout?:ParameterLayout){
		if(!layout || layout.indices.length+1!==result.tabstops.length ||
			new Set(layout.indices).size!==layout.indices.length ||
			!layout.indices.some(i=>parameterRoles.has(layout.code+"."+i))){return;}
		const fields=result.tabstops.slice(0,-1).map(({from,to},i)=>({
			from:start+from,to:start+to,index:layout.indices[i],touched:false
		}));
		const parent=layout.parent??(layout.code==="binom"
			?nativeSum(editor.document.getText().slice(Math.max(0,start-257),start)):undefined);
		return new LiveParameters(editor,layout,fields,parent);
	}

	change(event:vscode.TextDocumentChangeEvent){
		if(event.document!==this.editor.document || !event.contentChanges.length){return true;}
		if(event.reason || event.contentChanges.length!==1){return false;}
		const {rangeOffset:start,rangeLength:length,text}=event.contentChanges[0];
		const pos=this.fields.findIndex(f=>f.from<=start && start+length<=f.to);
		if(pos<0 || /[\r\n$%&]/.test(text)){return false;}
		const delta=text.length-length;
		this.fields[pos].touched=true;
		for(let i=pos;i<this.fields.length;i++){
			if(i!==pos){this.fields[i].from+=delta;}
			this.fields[i].to+=delta;
		}
		return this.fields[pos].to-this.fields[pos].from<=256;
	}

	contains(editor:vscode.TextEditor){
		if(editor!==this.editor || editor.selections.length!==1){return false;}
		const start=editor.document.offsetAt(editor.selection.start),end=editor.document.offsetAt(editor.selection.end);
		return this.fields.some(f=>f.from<=start && end<=f.to);
	}

	current(editor?:vscode.TextEditor){
		if(!editor || editor!==this.editor || editor.selections.length!==1){return;}
		const {document:doc,selection}=editor;
		const end=doc.offsetAt(selection.end),start=doc.offsetAt(selection.start);
		const field=this.fields.find(f=>f.to===end && (selection.isEmpty || f.from===start));
		if(!field){return;}
		const source=doc.getText();
		const {index,from}=field;
		const args=this.layout.args.slice(0,index).map(value=>value??"");
		for(const f of this.fields){
			if(f.index<index){args[f.index]=source.slice(f.from,f.to);}
		}
		const fragment=selection.isEmpty?source.slice(from,end):"";
		const frame={code:this.layout.code,index,args,fragment,grouped:false};
		const path=this.parent?[this.parent,frame]:[frame];
		const lower=index===0 && (frame.code==="sum" || frame.code==="prod")?indexStart(fragment):fragment;
		return {path,from,end,index,selected:!selection.isEmpty,lower:lower!==fragment?lower:undefined,
			hasNext:field!==this.fields.at(-1),untouched:!field.touched && index>=this.layout.args.length};
	}
}
