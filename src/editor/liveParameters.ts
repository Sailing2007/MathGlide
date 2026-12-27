import * as vscode from "vscode";
import type {Span} from "../core/mathObjects";
import type {Piece} from "../core/outward";
import type {ResultInsert} from "../core/nodes";
import type {ParameterFrame,ParameterLayout} from "../core/parameters";
import {combine,fieldTrail,maxCallDepth,maxInput,type FieldRole} from "../core/parameters";
import {nativeSum,indexStart} from "../core/parameterSemantics";

// VS Code owns navigation and selections. Track independent and explicitly linked
// arguments of active templates. Retain a bounded parent chain only
// while the entire nested edit stays inside a single argument.
export type InlineOperation={starts:Set<number>;text:string;from:number;preferred?:Span};

export class LiveParameters {
	private justFocused?:{from:number;focus:Span};
	rememberFocus(focus:Span){
		const field=this.fields.find(f=>f.from===this.editor.document.offsetAt(this.editor.selection.start));
		if(field && field.from===field.to){this.justFocused={from:field.from,focus};}
	}

	// An entire empty argument can temporarily hold an operation. Verify all
	// mirror selections before stripping the operation from the read-only plan.
	inline(editor:vscode.TextEditor):InlineOperation|undefined{
		if(this.containing(editor)!==this || !editor.selections.every(s=>s.isEmpty)){return;}
		const doc=editor.document,ends=new Set(editor.selections.map(s=>doc.offsetAt(s.active)));
		const slots=this.fields.filter(f=>ends.has(f.to));
		const first=slots[0];
		if(!first || slots.length!==ends.size || first.to-first.from<3 || first.to-first.from>maxInput ||
			first.link && this.fields.filter(f=>f.link===first.link).length!==slots.length){return;}
		const read=(f:typeof first)=>doc.getText(new vscode.Range(doc.positionAt(f.from),doc.positionAt(f.to)));
		const text=read(first);
		if(!text.startsWith("|>") || slots.some(f=>read(f)!==text)){return;}
		return {starts:new Set(slots.map(f=>f.from)),text:text.slice(2),from:first.from,
			preferred:this.justFocused?.from===first.from?this.justFocused.focus:undefined};
	}

	private readonly depth:number;
	private constructor(readonly editor:vscode.TextEditor,readonly start:number,private layout:ParameterLayout,private assist:boolean,
		private length:number,private fields:{from:number;to:number;index:number;link?:number;touched:boolean}[],private parent?:ParameterFrame,readonly outer?:LiveParameters){this.depth=(outer?.depth??0)+1;}

	// Native suggestions insert outside applyPlan. Only attach the exact,
	// single-line, unlinked result with its first selection still active.
	static template(editor:vscode.TextEditor,start:number,result:ResultInsert,outer?:LiveParameters){
		if(/[\r\n]/.test(result.insert) || editor.selections.length!==1 ||
			editor.document.getText().slice(start,start+result.insert.length)!==result.insert){return;}
		const fields=result.tabstops.slice(0,-1).map(({from,to,index})=>({
			from:start+from,to:start+to,index:index[0],touched:false
		}));
		if(!fields.length || fields.some((f,i)=>f.index!==i) || editor.document.offsetAt(editor.selection.start)!==fields[0].from ||
			editor.document.offsetAt(editor.selection.end)!==fields[0].to){return;}
		return new LiveParameters(editor,start,{code:"",args:[],indices:fields.map(f=>f.index)},true,result.insert.length,fields,undefined,outer && outer.depth<maxCallDepth?outer:undefined);
	}

	static begin(editor:vscode.TextEditor,start:number,result:ResultInsert,assist:boolean,layout?:ParameterLayout,outer?:LiveParameters){
		if(outer && outer.depth>=maxCallDepth){outer=undefined;}
		const slots=result.tabstops.slice(0,-1);
		if(slots.some(f=>f.link) && layout?.indices.length!==slots.length){
			layout={code:"",args:[],indices:slots.map((_,i)=>i)};
		}
		if(!layout || layout.indices.length!==slots.length ||
			new Set(result.tabstops.map(f=>f.link?"link"+f.from:f.index.join("."))).size!==result.tabstops.length){return;}
		const fields=slots.map(({from,to,link},i)=>({
			from:start+from,to:start+to,index:layout.indices[i],link,touched:false
		}));
		const parent=layout.parent??(layout.code==="binom"
			?nativeSum(editor.document.getText().slice(Math.max(0,start-257),start)):undefined);
		return new LiveParameters(editor,start,layout,assist,result.insert.length,fields,parent,outer);
	}

	change(event:vscode.TextDocumentChangeEvent){
		if(event.document!==this.editor.document || !event.contentChanges.length){return true;}
		if(event.reason || event.contentChanges.length>96 || (this.outer && !this.outer.change(event))){return false;}
		// All ranges in one VS Code event refer to the pre-edit document.
		for(const change of [...event.contentChanges].sort((a,b)=>b.rangeOffset-a.rangeOffset)){
			const {rangeOffset:start,rangeLength:length,text}=change;
			const pos=this.fields.findIndex(f=>f.from<=start && start+length<=f.to);
			if(pos<0 || /[\r\n$%&]/.test(text)){return false;}
			const delta=text.length-length;
			if(this.justFocused && this.fields[pos].from!==this.justFocused.from && !this.fields[pos].link){this.justFocused=undefined;}
			this.length+=delta;
			this.fields[pos].touched=true;
			for(let i=pos;i<this.fields.length;i++){
				if(i!==pos){this.fields[i].from+=delta;}
				this.fields[i].to+=delta;
			}
			if(this.fields[pos].to-this.fields[pos].from>maxInput){return false;}
		}
		return true;
	}

	containing(editor:vscode.TextEditor):LiveParameters|undefined{
		if(editor!==this.editor || editor.selections.length>96){return;}
		const fields=editor.selections.map(s=>{
			const start=editor.document.offsetAt(s.start),end=editor.document.offsetAt(s.end);
			return this.fields.find(f=>f.from<=start && end<=f.to);
		});
		if(fields.length===1){return fields[0]?this:this.outer?.containing(editor);}
		const link=fields[0]?.link;
		if(link && fields.every(f=>f?.link===link) && new Set(fields).size===fields.length &&
			this.fields.filter(f=>f.link===link).length===fields.length){return this;}
	}

	// Read edited text, not the original expansion. Splice pending child
	// fields into their parent's range before rebuilding a native session.
	snapshot(editor:vscode.TextEditor,source:string,inner?:(body:Piece)=>Piece|undefined,draft?:InlineOperation){
		if(this.containing(editor)!==this){return;}
		let child:{start:number;end:number;piece:Piece}|undefined;
		// Labels are scoped to one expansion. Keep distinct sessions
		// independent even after a previous reshape flattened their fields.
		const labels=new Set<number>();
		for(let live:LiveParameters|undefined=this;live;live=live.outer){
			for(const f of live.fields){if(f.link){labels.add(f.link);}}
		}
		let nextLink=Math.max(9,...labels);
		const assigned=new Set<number>();
		for(let live:LiveParameters|undefined=this;live;live=live.outer){
			const {start,length,fields,layout}=live,end=start+length;
			if(length>4096 || end>source.length){return;}
			let pos=start,found=false;
			const mirrors=new Map<number,{id:number;value:string}>();
			const parts:Parameters<typeof combine>[0]=[];
			const args=layout.args.slice();
			const value=(f:typeof fields[number])=>live===this && draft?.starts.has(f.from)?"":source.slice(f.from,f.to);
			for(const f of fields){args[f.index]=value(f);}
			for(const [i,f] of fields.entries()){
				if(f.from<pos || f.to<f.from || f.to>end){return;}
				parts.push(source.slice(pos,f.from));
				const insert=value(f);
				// A partial mirror update cannot be represented by a native snippet.
				let link:number|undefined;
				if(f.link){
					const mirror=mirrors.get(f.link);
					if(mirror && mirror.value!==insert){return;}
					link=mirror?.id??(assigned.has(f.link)?++nextLink:f.link);
					assigned.add(link);
					mirrors.set(f.link,{id:link,value:insert});
				}
				if(child && f.from<=child.start && child.end<=f.to){
					parts.push(source.slice(f.from,child.start),child.piece,source.slice(child.end,f.to));
					found=true;
				}else if(link || !insert || !f.touched){
					const to=insert.length;
					const owner=layout.owners?.[i];
					parts.push({insert,tabstops:[{from:0,to,index:[0],link},{from:to,to,index:[1]}],
						layout:{...layout,args,indices:[f.index],owners:owner?[{...owner,children:undefined}]:undefined}});
				}else{parts.push(insert);}
				pos=f.to;
			}
			if(child && !found){return;}
			parts.push(source.slice(pos,end));
			const original=combine(parts);
			const piece=inner && live===this?inner(original):original;
			if(!piece || piece.insert.length>4096 || piece.tabstops.length>97){return;}
			child={start,end,piece};
		}
		return child;
	}

	// Parsing boundaries are structural, even with suggestions disabled.
	startFor(editor:vscode.TextEditor){
		if(editor!==this.editor || editor.selections.length!==1){return;}
		const offset=editor.document.offsetAt(editor.selection.active);
		return this.fields.find(f=>f.from<=offset && offset<=f.to)?.from;
	}

	// Hints follow the whole field, including edits in its middle and
	// users who turned off suggested values. Never widen completion scope.
	focus(editor:vscode.TextEditor):{trail:FieldRole[];from:number;to:number;step:number;total:number;next?:FieldRole}|undefined{
		if(editor!==this.editor || editor.selections.length!==1){return;}
		const start=editor.document.offsetAt(editor.selection.start),end=editor.document.offsetAt(editor.selection.end);
		const pos=this.fields.findIndex(f=>f.from<=start && end<=f.to);
		if(pos<0){return;}
		const trail=fieldTrail(this.layout,pos);
		if(!trail.length){return;}
		const parent=this.outer?.focus(editor);
		const {from,to}=this.fields[pos];
		return {trail:[...parent?.trail??[],...trail],from,to,step:pos+1,total:this.fields.length,
			next:pos+1<this.fields.length?fieldTrail(this.layout,pos+1).at(-1):parent?.next};
	}

	current(editor?:vscode.TextEditor,explicit=false){
		if(!this.assist && !explicit || !editor || editor!==this.editor || editor.selections.length!==1){return;}
		const {document:doc,selection}=editor;
		const end=doc.offsetAt(selection.end),start=doc.offsetAt(selection.start);
		const field=this.fields.find(f=>f.to===end && (selection.isEmpty || f.from===start));
		if(!field){return;}
		const source=doc.getText();
		const {from}=field;
		const owner=this.layout.owners?.[field.index];
		const index=owner?.index??field.index,layout=owner?.layout??this.layout;
		const args=layout.args.slice(0,index).map(value=>value??"");
		for(const f of this.fields){
			const slot=this.layout.owners?.[f.index];
			if(slot?.layout!==owner?.layout){continue;}
			const id=slot?.index??f.index;
			if(id<index){args[id]=source.slice(f.from,f.to);}
		}
		let fromChild=false;
		for(const child of owner?.children??[]){
			const first=field.index-child.back,last=first+child.count-1;
			if(first<0 || last>=field.index || child.arg>=index){continue;}
			args[child.arg]=source.slice(this.fields[first].from-child.left,this.fields[last].to+child.right);
			if(last===field.index-1 && child.arg===index-1){fromChild=true;}
		}
		const fragment=selection.isEmpty?source.slice(from,end):"";
		let root:LiveParameters=this;
		while(root.outer){root=root.outer;}
		const frame:ParameterFrame={code:layout.code,index,args,fragment,grouped:false,origin:root.start};
		const parent=layout.parent??this.parent;
		const path=parent?[parent,frame]:[frame];
		const lower=index===0 && (frame.code==="sum" || frame.code==="prod")?indexStart(fragment):fragment;
		return {path,from,end,index,fromChild,selected:!selection.isEmpty,lower:lower!==fragment?lower:undefined,
			hasNext:field!==this.fields.at(-1),untouched:!field.touched && index>=layout.args.length};
	}
}
