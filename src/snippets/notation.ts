// Reuse the spelling of the corresponding bundled snippets.
const wrappers=new Map<string,(body:string)=>string>();
for(const [code,command] of Object.entries({
	hat:"hat",bar:"overline",vv:"boldsymbol",wt:"widetilde",wh:"widehat",
	sqrt:"sqrt",box:"boxed",avec:"vec",til:"tilde",dt:"dot",ddot:"ddot",
	bf:"mathbf",bb:"mathbb",rm:"mathrm",ul:"underline"
})){
	wrappers.set(code,x=>"\\"+command+"{"+x+"}");
}
for(const [code,left,right] of [
	["abs","|","|"],["norm","\\lVert ","\\rVert"],
	["floor","\\lfloor ","\\rfloor"],["ceil","\\lceil ","\\rceil"]
]){
	wrappers.set(code,x=>"\\left"+left+x+"\\right"+right);
}

export const notation = {
	scripts: new Map([["j","_"],["k","^"]]),
	wrappers,
	reserved: new Set(["jac","kd","kdelta","ker","ket","kl","key","keep","join","jump","just","job","kind","king"])
};
