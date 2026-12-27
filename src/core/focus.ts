import {callFields} from "./callFields";
import {editLayer,layers} from "./layers";
import {readObject,selectionSpans,type Span} from "./mathObjects";
import {compose,type Piece} from "./outward";
import {maxCallDepth,maxInput,type Templates,type Vocabulary} from "./parameters";
import {complete,replayableRange} from "./reuse";

// Reopened source has no snippet session. Keep the enclosing object so a
// parent request never has to search through unrelated terms or lines.
export function focusScope(source:string,bounds:Span,cursor:number){
	const from=Math.max(bounds.from,source.lastIndexOf("\n",cursor-1)+1);
	const newline=source.indexOf("\n",cursor);
	const to=Math.min(bounds.to,newline<0?source.length:newline);
	if(to-from>4096){return;}
	const line=source.slice(from,to);
	if(callFields(line) && /^\\(?:int|sum|prod)_/.test(line)){return {from,to};}
	const spans=selectionSpans(source,from,to,cursor);
	return spans.reverse().find(s=>{
		const text=source.slice(s.from,s.to);
		if(!complete(text) || !replayableRange(source,s) || /^[_^]/.test(source[s.from-1]??"")){return false;}
		const obj=readObject(text,0,text.length);
		return obj?.to===text.length && !/^(?:\{|\\(?:sum|prod|int|lim)(?![A-Za-z]))/.test(text);
	});
}

export function focusPath(piece:Piece,cursor:number,preferred?:Span){
	const root={from:0,to:piece.insert.length};
	// Native snippets may move the primary caret to the first mirror after
	// insertion. Order the path around the edited object in that case.
	const candidates=[...layers(piece,preferred?.from??cursor),root];
	const path:Span[]=[];
	for(const s of candidates){
		const child=path.at(-1)??preferred??{from:cursor,to:cursor};
		if(s.from<=child.from && child.to<=s.to){path.push(s);}
	}
	return path;
}

// New ?n occurrences in a wrapper must share the live value before the
// native snippet is built. VS Code cannot mirror unequal initial values.
function seedMirrors(before:Piece,after:Piece):Piece|undefined{
	const values=new Map<number,string>();
	for(const slot of before.tabstops){
		if(slot.link && slot.from<slot.to){values.set(slot.link,before.insert.slice(slot.from,slot.to));}
	}
	if(!values.size){return after;}
	let insert="",pos=0;
	const tabstops=[];
	for(const slot of after.tabstops){
		const value=slot.link?values.get(slot.link):undefined;
		const previous=after.insert.slice(slot.from,slot.to);
		if(slot.from<pos || value && previous && value!==previous){return;}
		insert+=after.insert.slice(pos,slot.from);
		const from=insert.length;
		insert+=value??previous;
		tabstops.push({...slot,from,to:insert.length});
		pos=slot.to;
	}
	return {...after,insert:insert+after.insert.slice(pos),tabstops};
}

export function focusRequest(input:string){
	if(input.length>maxInput || /[\r\n%$#&]/.test(input)){return;}
	let rest=input.trim().replace(/^\|>\s*/,""),depth=0;
	while(rest.startsWith("..")){
		if(++depth>=maxCallDepth){return;}
		rest=rest.slice(2).trimStart();
	}
	return {depth,rest};
}

export function focusPlan(piece:Piece,path:Span[],input:string,templates:Templates,v:Vocabulary){
	const request=focusRequest(input);
	if(!request){return;}
	const {depth,rest}=request;
	const range=path[depth];
	if(!range){return;}
	const steps=rest.replace(/^\|>\s*/,"").split("|>");
	if(steps.length>=maxCallDepth || steps.some(s=>!s.trim())){return;}
	function transform(child:Piece){
		return compose(child,steps,templates,v);
	}
	const composed=range.from===0 && range.to===piece.insert.length?transform(piece):editLayer(piece,range,transform);
	const plan=composed && seedMirrors(piece,composed);
	if(!plan || plan.insert===piece.insert || plan.insert.length>4096 || plan.tabstops.length>97){return;}
	const focus={from:range.from,to:range.to+plan.insert.length-piece.insert.length};
	return {plan,focus,range,steps};
}
