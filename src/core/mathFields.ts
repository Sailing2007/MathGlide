import {callFields} from "./callFields";
import {atomEnd,partialFields,readObject,type ObjectRange,type Span} from "./mathObjects";
import type {ResultInsert} from "./nodes";

type Field=Span & {role:string};
export type FieldGroup=Span & {fields:Field[]};
const binder=/^\\(?:sum|prod|int|iint|iiint|lim|forall|exists)$/;
const unsafe=/[%$#\r\n]|\\\\|\\(?:text\w*|begin|end|label|url|href|operatorname|ce|pu|input|include|def|write|tag|html)\b/;

function namedGroup(text:string,from:number):FieldGroup|undefined{
	const call=callFields(text);
	if(!call || !["pd","dd","int","sum","prod"].includes(call.code)){return;}
	const fields=call.fields.flatMap((f,i)=>f.to>f.from?
		[{from:from+f.from,to:from+f.to,role:call.code+":"+i}]:[]);
	return {from,to:from+text.length,fields};
}

function parameters(s:string,obj:ObjectRange):Field[]{
	const partial=partialFields(s,obj);
	if(partial){return partial.map((field,i)=>({...field,role:"cpd:"+i}));}
	const head=s.slice(obj.from,atomEnd(s,obj.from,obj.to));
	if(head==="\\frac" && s.startsWith("\\",obj.fields[0]?.from)){
		const named=namedGroup(s.slice(obj.from,obj.to),obj.from);
		if(named){return named.fields;}
	}
	const fields:Field[]=[];
	// A bare brace group may belong to an unknown command.
	if(head!=="{"){
		for(const [i,f] of obj.fields.entries()){
			const slot=head==="\\sqrt" && s[f.from-1]==="{"?"body":String(i);
			fields.push({...f,role:head+":"+slot});
		}
	}
	for(const f of obj.scripts){
		const braced=s[f.from-1]==="{";
		const marker=s[f.from-(braced?2:1)];
		fields.push({...f,role:(binder.test(head)?head:"")+marker+(braced?"{}":"")});
	}
	return fields;
}

// Keep fields of different parent arguments in separate sibling lists.
// Logical rows, cells and binding operators also delimit a batch selection.
function siblings(s:string,range:Span){
	const groups:(FieldGroup & {scope:number})[]=[];
	let scope=0;
	for(let i=range.from;i<range.to;){
		const ch=s[i];
		if(ch==="%" || ch==="$" || "})]".includes(ch)){break;}
		const end=atomEnd(s,i,range.to);
		const head=s.slice(i,end);
		if(ch==="&" || head==="\\\\" || binder.test(head)){scope++;}
		if(/^\\(?:sum|prod|int)$/.test(head) && range.to-i<=512){
			const named=namedGroup(s.slice(i,range.to).trimEnd(),i);
			if(named){
				groups.push({...named,scope});
				i=named.to;
				continue;
			}
		}
		const obj=readObject(s,i,range.to);
		if(!obj && "{[(".includes(ch)){break;}
		if(obj && (obj.fields.length || obj.scripts.length)){
			const fields=parameters(s,obj);
			if(fields.length && !unsafe.test(s.slice(i,obj.to))){
				groups.push({from:i,to:obj.to,fields,scope});
			}
		}
		i=obj?.to??end;
	}
	return groups;
}

export function fieldTarget(s:string,bounds:Span,selection:Span){
	if(bounds.to-bounds.from>16384 || selection.from<bounds.from || selection.to>bounds.to){return;}
	let result;
	for(let depth=0;depth<24;depth++){
		const groups=siblings(s,bounds);
		const group=groups.find(g=>g.from<=selection.from && selection.to<=g.to);
		if(!group){break;}
		const index=group.fields.findIndex(f=>f.from<=selection.from && selection.to<=f.to);
		if(result && index<0){break;}
		const active=group.fields[index];
		const matches:Span[]=[];
		if(active && active.from<active.to){
			const text=s.slice(active.from,active.to);
			for(const candidate of groups){
				if(candidate.scope!==group.scope){continue;}
				for(const f of candidate.fields){
					if(f.role===active.role && s.slice(f.from,f.to)===text){matches.push(f);}
				}
			}
		}
		result={group,index:Math.max(0,index),matches};
		if(!active || (selection.from===active.from && selection.to===active.to)){break;}
		bounds=active;
	}
	return result;
}

// Compare literal source outside the fields. Descend only through
// matching layouts, keeping edits in the newest example independent.
type Difference=Span & {link?:object};
function differences(a:string,b:string,depth:number):Difference[]|undefined {
	if(depth>8 || unsafe.test(a) || unsafe.test(b)){return;}
	const left=siblings(a,{from:0,to:a.length}).flatMap(g=>g.fields.map(f=>({...f,scope:g.scope})));
	const right=siblings(b,{from:0,to:b.length}).flatMap(g=>g.fields);
	if(!left.length || left.length!==right.length){return;}
	let x=0,y=0;
	const delta:Difference[]=[];
	// Each recursion owns its links. Equal text across a numerator and
	// denominator, or across binding operators, is insufficient evidence.
	const links=new Map<string,object>();
	for(const [i,f] of left.entries()){
		const other=right[i];
		if(f.role!==other.role || a.slice(x,f.from)!==b.slice(y,other.from)){return;}
		const current=a.slice(f.from,f.to),previous=b.slice(other.from,other.to);
		if(!current || !previous){return;}
		if(current!==previous){
			const nested=differences(current,previous,depth+1)??indexChanges(f.role,current,previous);
			if(nested?.length){
				for(const part of nested){delta.push({...part,from:f.from+part.from,to:f.from+part.to});}
			}else{
				const part:Difference={from:f.from,to:f.to};
				if(f.role==="_{}" && /^[a-zA-Z0-9]+$/.test(previous) && /^[a-zA-Z0-9]+$/.test(current)){
					const key=f.scope+":"+previous+":"+current;
					if(!links.has(key)){links.set(key,{});}
					part.link=links.get(key);
				}
				delta.push(part);
			}
		}
		x=f.to;
		y=other.to;
	}
	return a.slice(x)===b.slice(y)?delta:undefined;
}

// Narrow a tuple index only if its punctuation and component count agree.
function indexChanges(role:string,a:string,b:string):Difference[]|undefined{
	const tuple=/^[a-zA-Z0-9]+(?:,\s*[a-zA-Z0-9]+)+$/;
	if(role!=="_{}" || !tuple.test(a) || !tuple.test(b) ||
		a.replace(/[a-zA-Z0-9]+/g,"#")!==b.replace(/[a-zA-Z0-9]+/g,"#")){return;}
	const old=b.split(/,\s*/);
	return [...a.matchAll(/[a-zA-Z0-9]+/g)].flatMap((m,i)=>old[i]===m[0]?[]:[{from:m.index,to:m.index+m[0].length}]);
}

// Preserve the surrounding expression in a changed bound such as k+12.
// Match whole numeric tokens only. Do not split macro names, decimal
// fractions, bare scripts, or guess the next value of a sequence.
function numericChanges(a:string,b:string):Difference[]|undefined{
	if(unsafe.test(a) || unsafe.test(b)){return;}
	const number=/(?<![._^0-9])\d+(?:\.\d+)?(?![.\d])/g;
	const left=[...a.matchAll(number)],right=[...b.matchAll(number)];
	if(!left.length || left.length!==right.length || a.replace(number,"#")!==b.replace(number,"#")){return;}
	return left.flatMap((m,i)=>m[0]===right[i][0]?[]:[{from:m.index,to:m.index+m[0].length}]);
}

export function changePattern(insert:string,example:string,linkIndices=false):ResultInsert|undefined {
	if(insert===example || insert.length>512 || example.length>512){return;}
	const scoped=differences(insert,example,0);
	const changes=linkIndices && !scoped?.some(c=>c.link)
		?numericChanges(insert,example)??scoped:scoped;
	if(!changes?.length || changes.length>8){return;}
	changes.push({from:insert.length,to:insert.length});
	const ids=new Map<object,number>();
	return {insert,tabstops:changes.map(change=>{
		const key=linkIndices && change.link?change.link:change;
		if(!ids.has(key)){ids.set(key,ids.size);}
		return {from:change.from,to:change.to,index:[ids.get(key)!]};
	})};
}

// Validate the original object after typing. Even if the new field contains
// another expression, Tab still belongs to the original set of siblings.
export function refreshGroup(source:string,group:FieldGroup){
	const obj=readObject(source,group.from,group.to);
	const text=source.slice(group.from,group.to);
	if(!obj || unsafe.test(text)){return;}
	const fields=namedGroup(text,group.from)?.fields??(obj.to===group.to?parameters(source,obj):undefined);
	if(!fields){return;}
	if(fields.length!==group.fields.length || fields.some((f,i)=>{
		const old=group.fields[i];
		return old.role!==f.role || old.from!==f.from || old.to!==f.to;
	})){return;}
	return fields;
}

// A visit records only explicitly committed, small scalar replacements.
// Unchanged fields and the surrounding expression never enter replay memory.
type Delta={index:number;before:string;after:string};
export type FieldEdit={roles:string[];changes:Delta[]};
const scalar=/^(?:[A-Za-z*]|-?\d{1,6}|[A-Za-z0-9],[A-Za-z0-9])$/;
export function visitValues(source:string,group:FieldGroup){
	return group.fields.map(f=>source.slice(f.from,f.to));
}

export function fieldEdit(group:FieldGroup,before:string[],after:string[]):FieldEdit|undefined{
	const roles=group.fields.map(f=>f.role);
	if(before.length!==roles.length || after.length!==roles.length ||
		!roles.every(r=>/^(?:[_^]\{\}|\\(?:[dt]?frac|binom):[01]|\\sqrt:body|(?:cpd|pd|dd|int|sum|prod):[0-3])$/.test(r))){return;}
	const changes:Delta[]=[];
	for(const [index,value] of before.entries()){
		if(value===after[index]){continue;}
		if(!scalar.test(value) || !scalar.test(after[index])){return;}
		changes.push({index,before:value,after:after[index]});
	}
	if(changes.length){return {roles,changes};}
}

// Descend only through known complete argument boundaries. A second
// possible destination makes the whole replay ambiguous.
export function applyFieldEdit(edit:FieldEdit,target:string){
	if(target.length>512 || unsafe.test(target)){return;}
	const matches:Field[][]=[];
	let budget=64;
	function visit(from:number,to:number,depth:number){
		if(--budget<0 || depth>8){budget=-1;return;}
		const obj=readObject(target,from,to);
		if(!obj){return;}
		const fields=namedGroup(target.slice(from,to),from)?.fields??(obj.to===to?parameters(target,obj):undefined);
		if(!fields?.length){return;}
		if(fields.length===edit.roles.length && fields.every((f,i)=>f.role===edit.roles[i])){
			if(edit.changes.every(c=>target.slice(fields[c.index].from,fields[c.index].to)===c.before)){matches.push(fields);}
			return;
		}
		for(const f of fields){
			if(f.to>f.from && !f.role.includes("_") && !f.role.includes("^")){visit(f.from,f.to,depth+1);}
		}
	}
	visit(0,target.length,0);
	if(budget<0 || matches.length!==1){return;}
	let result=target;
	for(const change of edit.changes.slice().reverse()){
		const {from,to}=matches[0][change.index];
		result=result.slice(0,from)+change.after+result.slice(to);
	}
	return result;
}
