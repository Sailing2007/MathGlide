// One concept can have several templates. The first spelling is the public
// head; examples also give precise queries a directly usable answer.
export type Form={head:string;signature:string;examples:Record<string,string>;related:string[]};
export const forms=new Map<string,Form>();
function family(head:string,signature:string,examples:Record<string,string>,related:string){
	const form={head,signature,examples,related:related.split(" ")};
	for(const key of Object.keys(examples)){forms.set(key,form);}
}
family("log","底数 真数 · e→ln，10→lg",{log:"log 2 n",logb:"log 2 n",log2:"log 2 n",ln:"log e x"},"exp sqrt");
family("prob","事件 [条件]",{prob:"prob A B",cprob:"prob A B"},"ev indep bdist");
family("ev","变量 [条件]",{ev:"ev X Y",cev:"ev X Y"},"prob var cov");
family("norm","向量 [阶数]",{norm:"norm x 2",pnorm:"norm x p"},"abs inner unitv");
family("set","元素 [条件]",{set:"set x {x>0}",setb:"set x {x>0}"},"inn empty setm");
family("frac","分子 分母",{frac:"frac 1 n"},"// mfrac sqrt");
family("sqrt","[次数] 被开方数",{sqrt:"sqrt 3 x",root:"sqrt 3 x"},"sp sr abs");
family("dif","变量",{dif:"dif x",diff:"dif x"},"part dd int");
family("part","变量",{part:"part x",pdiff:"part x"},"dif pd grad");
family("pd","[阶数] 函数 变量",{pd:"pd f x",pd2:"pd 2 f x",pdn:"pd n f x"},"dd mpd cpd");
family("dd","[阶数] 函数 变量",{dd:"dd y t",dd2:"dd 2 y t",ddn:"dd n y t"},"pd evald dif");
family("lim","变量 趋向值 表达式 · − 左 / + 右",{lim:"lim n oo ajn",liml:"lim x a-",limr:"lim x a+"},"liminf limsup conv");
family("iint","区域 被积函数 微分量 [第二变量]",{iint:"iint D f A",ixy:"iint D f x y"},"int iiint flux");
family("iiint","区域 被积函数 微分量 [第二、三变量]",{iiint:"iiint V f V",ixyz:"iiint V f x y z"},"iint oiiint int");

// Keep the typed template when an exact shorter shortcut is useful.
export const targetedExamples=new Map([
	["lg","log 10 x"],["常用对数","log 10 x"],["以10为底","log 10 x"],["十进制对数","log 10 x"],
	["自然对数","log e x"],["以e为底","log e x"]
]);
export const optionalHints=new Map([
	["prob","条件"],["ev","条件"],["set","条件"],["norm","阶数"],
	["iint","变量二"],["iiint","变量二、三"]
]);

export const optionalFirst=new Map([["pd","阶数"],["dd","阶数"],["sqrt","次数"]]);

family("img","Im",{img:"img",imag:"img"},"real ker coker");

// Size and level are values of one parameter, not separate topics.
family("matN","mat3 方阵 · mat2x3 矩形",{matN:"mat3",matRxC:"mat2x3"},"pmatN detN ivec");
family("pmatN","pmat3 方阵 · pmat2x3 矩形",{pmatN:"pmat3",pmatRxC:"pmat2x3"},"matN detN pivec");
family("x1","数字可连续输入",{x1:"x1",x12:"x12"},"sb sp");
family("h1","h1 至 h6",{h1:"h1",h2:"h2",h3:"h3",h4:"h4",h5:"h5",h6:"h6"},"fold table code");

// A topic name should lead to the tools used to construct it first.
export const topics=new Map<string,string[]>([
	["vector norm",["norm"]],["partial derivative",["pd","part"]],["ordinary derivative",["dd"]],
	["double integral",["iint"]],["triple integral",["iiint"]],["right arrow",["->"]],
	["greater than or equal", [">="]],["less than or equal",["<="]],
	["derivative",["dd","pd"]],["integral",["int","indint","iint"]],["vector",["vv","ivec","rvec"]],
	["arrow",["->","rxn","<->"]],["distribution",["~","ndist","bdist"]],["brackets",["lr","lrb","set"]],
	["fraction",["//","mfrac"]],["probability",["prob"]],["logarithm",["log"]],["limit",["lim"]],
	["subscript",["sb"]],["superscript",["sp"]],["square root",["sqrt"]],["nth root",["root"]],
	["conditional probability",["cprob"]],["natural log",["ln"]],["left hand limit",["liml"]],["right hand limit",["limr"]],
	["矩阵",["matN","pmatN"]],["matrix",["matN","pmatN"]],["向量",["vv","ivec","rvec"]],
	["积分",["int","indint","iint"]],["导数",["dd","pd"]],["微分",["dif","part"]],
	["分数",["//","mfrac"]],["求和",["sum"]],["对数",["log"]],["极限",["lim"]],
	["集合",["set"]],["概率",["prob"]],["分布",["~","ndist","bdist"]],
	["上下标",["sb","sp"]],["箭头",["->","rxn","<->"]],["括号",["lr","lrb","set"]],
	["标题",["h1"]],["表格",["table"]],["mermaid",["flow","seqd","mind"]]
]);

// Topic-specific neighbours disambiguate a symbol with several meanings.
export const nextSteps=new Map<string,string[]>([
	["分布",["xsim","iid","poisd"]],["服从分布",["xsim","iid","ndist"]],["随机变量",["ndist","ev","var"]],
	["概率",["ev","indep","bdist"]],["正态分布",["~","sd","var"]],
	["矩阵",["detN","ivec","trans"]],["导数",["evald","mpd","grad"]],["积分",["eval","fint","oint"]],
	["求和",["prod","ser",";S"]],["方差",["sd","cov","ev"]]
]);
export const sizes=new Map(["af","align","cases","chain","det","gather"].map(head=>[head+"N",head+"2"]));

// Used only by the search box. Never resolve obsolete heads in editor input.
export function migratedQuery(label:string,head:string,args:string){
	if(label==="liml" || label==="limr"){return;}
	const fixed=label==="pd2" || label==="dd2" || label==="log2"?"2 ":"";
	return head+" "+fixed+args;
}
