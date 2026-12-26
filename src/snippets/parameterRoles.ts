// Slots refer to the resolved variant and its Tab order, never UI labels.
// A suggested value is always an editable default, never a required type.
export type Role="variable"|"fixed"|"function"|"term"|"target"|"lower"|"upper"|"choose";
type Rule={role:Role;source?:number;exclude?:number;prefill?:boolean};
export const parameterRoles=new Map<string,Rule>();
function slots(codes:string,index:number,rule:Rule){
	for(const code of codes.split(" ")){parameterRoles.set(code+"."+index,rule);}
}
for(const [codes,source] of [["int",2],["indint pd dd cpd evald",0],["pdn ddn",1]] as const){
	slots(codes,source,{role:"function"});
	slots(codes,source+1,{role:"variable",source,prefill:true});
}
slots("mpd",0,{role:"function"});
slots("mpd",1,{role:"variable",source:0});
slots("mpd",2,{role:"variable",source:0,exclude:1,prefill:true});
slots("cpd",2,{role:"fixed",source:0,exclude:1,prefill:true});
slots("ixy ixyz",2,{role:"variable",source:1});
slots("ixy ixyz",3,{role:"variable",source:1,exclude:2});
slots("ixyz",4,{role:"variable",source:1,exclude:2});
slots("sum prod",0,{role:"lower"});
slots("sum prod",1,{role:"upper"});
slots("lim liminf limsup",1,{role:"target"});
slots("sum prod lim limsup liminf",2,{role:"term",source:0});
slots("binom",1,{role:"choose"});
