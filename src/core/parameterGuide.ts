import {gridShape,inheritedScript,type ParameterFrame,type FieldRole} from "./parameters";
import {parseNotation} from "./notation";
import {notation} from "../snippets/notation";
import {parameterLabels} from "../snippets/parameterLabels";

// Show source values, never execute a template or render TeX while typing.
// Bound both the number of visible slots and the length of any one value.
export function compactValue(raw:string){
	if(!raw || raw==="?"){return "□";}
	let value=raw.replace(/\s+/g," ").replace(/[\x00-\x1f$]/g,"").trim();
	if(value.startsWith("{") && value.endsWith("}")){value=value.slice(1,-1);}
	if(value.length<=24 && /^[A-Za-z][jk]/.test(value)){
		const parsed=parseNotation(value,notation);
		if(parsed?.start===0 && !parsed.missing && !/^[_^]/.test(parsed.insert)){value=parsed.insert;}
	}
	value=value.replace(/([_^])\{([a-zA-Z0-9*])\}/g,"$1$2").replaceAll("?","□");
	return value.length>16?value.slice(0,9)+"…"+value.slice(-5):value;
}

function arity(frame:FieldRole){
	const shape=gridShape(frame.code);
	return shape?shape.rows*shape.cols:parameterLabels.get(frame.code)?.length??0;
}

export function parameterGuide(path:ParameterFrame[],live=false){
	const current=path.at(-1);
	if(!current){return;}
	const {args,fragment}=current;
	const inherited=fragment==="."?current.inherited?.[current.index]:inheritedScript(current,notation);
	const active=fragment==="." && inherited===undefined?"×":inherited==="" || fragment==="{}"?"∅":compactValue(inherited??fragment);
	const filled=args.slice(-2).map((value,i)=>{
		const pos=Math.max(0,args.length-2)+i;
		const resolved=live?undefined:inheritedScript({...current,index:pos,fragment:value,grouped:false},notation);
		if(current.copied?.includes(pos)){return "↳"+(value?compactValue(value):"∅");}
		return value==="{}"?"∅":compactValue(resolved??value);
	});
	if(args.length>2){filled.unshift("…");}
	const next:FieldRole[]=[];
	let remaining=0,holes=live?0:current.earlierBlanks??0;
	if(!live){
		for(let n=path.length-1;n>=0;n--){
			const frame=path[n],count=arity(frame);
			if(current.earlierBlanks===undefined){
				for(const value of frame.args){holes+=value.match(/\?/g)?.length??0;}
			}
			remaining+=Math.max(0,count-frame.index-1);
			for(let i=frame.index+1;i<count && next.length<2;i++){next.push({code:frame.code,index:i});}
		}
	}
	return {filled,active,inherited:inherited!==undefined,next,remaining,holes};
}

// At the end of a balanced compound, show the same plan as explicit Tab.
// Keep braces on compound operands so that the preview cannot change scope.
export function concisePlan(value:string){
	if(value.length<24 || value.length>512 || /[\r\n$%&#]|\\(?:begin|text\w*|operatorname|verb|url|href)\b/.test(value)){return;}
	const compact=value.replace(/\\(?:left|right)(?![A-Za-z])/g,"").replace(/\\Delta(?![A-Za-z])/g,"Δ")
		.replace(/\\(ln|log|sin|cos|exp|sum|int|frac|sqrt)(?![A-Za-z])/g,"$1")
		.replace(/([_^])\{([a-zA-Z0-9*])\}/g,"$1$2").replace(/\s+/g," ");
	return compact.length>84?compact.slice(0,32)+" … "+compact.slice(-46):compact;
}
