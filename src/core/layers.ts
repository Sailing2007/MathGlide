import {callFields} from "./callFields";
import {atomEnd,readObject,type Span} from "./mathObjects";
import {combine,maxCallDepth,type ParameterLayout} from "./parameters";
import type {Piece} from "./outward";

// Discover ranges only on request. Do not depend on how many times Tab
// was used, or search for matching substrings in neighbouring fields.
export function layers(piece:Piece,cursor:number){
	const text=piece.insert;
	const found:Span[]=[];
	let budget=256;
	function visit(from:number,to:number,depth:number){
		if(depth>=maxCallDepth || from>=to || --budget<0){return;}
		const value=text.slice(from,to);
		if(/^\\(?:int|sum|prod)(?![a-zA-Z])/.test(value)){
			const call=callFields(value,true);
			if(call && (call.code==="int" || call.fields.length>=3)){
				add(from,to);
				for(const field of call.fields){visit(from+field.from,from+field.to,depth+1);}
				return;
			}
		}
		for(let at=from;at<to && --budget>=0;){
			const obj=readObject(text,at,to);
			if(!obj){at=atomEnd(text,at,to);continue;}
			if(obj.fields.length || obj.scripts.length){
				if(text[at]!=="{" && !/^\\(?:int|sum|prod|lim)(?![a-zA-Z])/.test(text.slice(at,obj.to))){add(at,obj.to);}
				for(const f of [...obj.fields,...obj.scripts]){visit(f.from,f.to,depth+1);}
			}
			at=obj.to;
		}
	}
	function add(from:number,to:number){
		if((from===0 && to===text.length) || piece.tabstops.slice(0,-1).some(f=>
			f.from<from && from<f.to || f.from<to && to<f.to)){return;}
		found.push({from,to});
	}
	if(text.length<=4096 && !/\\(?:text\w*|operatorname|verb|begin|end|url|label)\b/.test(text)){
		visit(0,text.length,0);
	}
	const score=(s:Span)=>s.from<=cursor && cursor<=s.to?s.to-s.from:4097+s.from;
	return found.sort((a,b)=>score(a)-score(b));
}

// Split at object edges, retaining mirror identities across the cut.
// A zero-width field immediately outside the object belongs to its parent.
export function editLayer(body:Piece,span:Span,edit:(child:Piece)=>Piece|undefined){
	const {insert,layout}=body,slots=body.tabstops.slice(0,-1);
	const {from,to}=span;
	if(from<0 || to>insert.length || from>to){return;}
	let first=0,last=slots.length;
	if(from===to){
		first=slots.findIndex(f=>f.from===from && f.to===to);
		if(first<0 || slots[first+1]?.from===from){return;}
		last=first+1;
	}else{
		while(first<last && slots[first].to<=from){first++;}
	}
	const endsInVariable=insert.slice(from,to).endsWith("\\mathrm{d}");
	while(from!==to && last>first && slots[last-1].from>=to && !(endsInVariable && slots[last-1].to===to)){last--;}
	if(slots.slice(first,last).some(s=>s.from<from || s.to>to)){return;}
	function part(a:number,b:number,i:number,j:number):Piece{
		const tabstops=slots.slice(i,j).map(s=>({...s,from:s.from-a,to:s.to-a}));
		if(tabstops.length){tabstops.push({from:b-a,to:b-a,index:[slots.length]});}
		const fields:ParameterLayout|undefined=layout && {...layout,indices:layout.indices.slice(i,j),
			owners:layout.owners?.slice(i,j).map(o=>({...o,children:undefined}))};
		return {insert:insert.slice(a,b),tabstops,layout:fields};
	}
	const child=edit(part(from,to,first,last));
	if(!child){return;}
	const result=combine([part(0,from,0,first),child,part(to,insert.length,last,slots.length)]);
	if(result.insert.length<=4096 && result.tabstops.length<=97){return result;}
}

// Insert only missing bound delimiters. The original argument and all
// its fields keep their positions relative to each other.
export function supplyBounds(body:Piece){
	const head=/^\\(int|sum|prod)(?![a-zA-Z])/.exec(body.insert);
	if(!head){return;}
	const call=callFields(body.insert,true);
	if(!call){return;}
	const integral=head[1]==="int";
	if(integral?call.fields.length!==2:call.fields[1].from!==call.fields[1].to ||
		body.insert.slice(call.fields[1].from-2,call.fields[1].from)==="^{"){return;}
	const pos=integral?head[0].length:call.fields[1].from;
	const text=integral?"_{}^{}":"^{}";
	if(body.tabstops.slice(0,-1).some(f=>f.from<pos && pos<f.to)){return;}
	const indices=integral?[0,1]:[1];
	const bounds={insert:text,layout:{code:head[1],args:[],indices},tabstops:[
		...indices.map((_,i)=>({from:2+3*i,to:2+3*i,index:[i]})),
		{from:text.length,to:text.length,index:[indices.length]}
	]};
	return editLayer(body,{from:0,to:pos},head=>combine([head,bounds]));
}

export function parentheses(body:Piece){
	const text=body.insert;
	if(text.startsWith("\\left(") && text.endsWith("\\right)") && readObject(text,0,text.length)?.to===text.length){
		const insert=text.slice(6,-7);
		if(!insert || body.tabstops.slice(0,-1).some(f=>f.from<6 || f.to>text.length-7)){return;}
		return {...body,insert,tabstops:body.tabstops.map((s,i)=>i===body.tabstops.length-1?
			{...s,from:insert.length,to:insert.length}:{...s,from:s.from-6,to:s.to-6})};
	}
	return combine(["\\left(",body,"\\right)"]);
}
