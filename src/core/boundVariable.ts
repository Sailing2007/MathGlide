import {callFields,derivativeInfo} from "./callFields";
import {atomEnd,readObject,type Span} from "./mathObjects";

// The declaration and body share a name. Bounds are outside the scope.
// Never walk through an unrecognised binder or a text/style argument.
function binding(text:string){
	const call=callFields(text);
	if(!call){return;}
	const [lower,,body,variable]=call.fields;
	if(!body){return;}
	if(call.code==="int" && variable.to-variable.from===1){return {variable,body,limits:[lower,call.fields[1]]};}
	if((call.code==="sum" || call.code==="prod") && /^[a-zA-Z]\s*=/.test(text.slice(lower.from,lower.to))){
		return {variable:{from:lower.from,to:lower.from+1},body,limits:[{from:lower.from+1,to:lower.to},call.fields[1]]};
	}
}

export function boundVariable(text:string,target?:string,role="var"){
	const call=derivativeInfo(text)??callFields(text);
	if(!call){return;}
	const derivative=["pd","dd","cpd"].includes(call.code);
	const position=role==="fixed"?2:1;
	const top=derivative?{variable:call.fields[position],body:call.fields[0]}:binding(text);
	if(!top?.variable || top.variable.to-top.variable.from!==1){return;}
	const other=derivative && call.fields[position===1?2:1];
	if(target!==undefined && !/^[a-zA-Z]$/.test(target)){return;}
	const old=text[top.variable.from];
	if(!/^[a-zA-Z]$/.test(old)){return;}
	if(other){
		const fixed=text.slice(other.from,other.to);
		if(fixed.includes(old) || target && fixed.includes(target)){return;}
	}
	const hits:Span[]=[top.variable];
	let budget=256;
	function scan(from:number,to:number,depth:number):boolean{
		if(depth>14){return false;}
		for(let i=from;i<to;){
			if(--budget<0){return false;}
			const end=atomEnd(text,i,to),token=text.slice(i,end);
			if(/^\\(?:int|sum|prod)$/.test(token)){
				const inner=binding(text.slice(i,to));
				if(!inner){return false;}
				const name=text[i+inner.variable.from];
				// Inner limits may still refer to the outer variable.
				for(const limit of inner.limits){
					if(!scan(i+limit.from,i+limit.to,depth+1)){return false;}
				}
				if(name===old){return true;}
				if(name===target){return false;}
				return scan(i+inner.body.from,i+inner.body.to,depth+1);
			}
			if(/^\\[a-zA-Z]/.test(token) &&
				!/^\\(?:[dt]?frac|sqrt|left|right|sin|cos|tan|ln|log|exp|cdot|times|pm|partial|pi|alpha|beta|gamma|theta|sigma|infty)$/.test(token)){return false;}
			if(token===old){hits.push({from:i,to:end});}
			else if(token===target){return false;}
			if("({[".includes(token)){
				const inner=readObject(text,i,to)?.fields[0];
				if(!inner || !scan(inner.from,inner.to,depth+1)){return false;}
				i=inner.to+1;
			}else{i=end;}
		}
		return true;
	}
	if(!scan(top.body.from,top.body.to,0) || hits.length>64){return;}
	return hits.sort((a,b)=>a.from-b.from);
}
