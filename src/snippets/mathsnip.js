// MathGlide — built-in MathSnip collection. Edit this file and rebuild.
// Codes: ;letter = Greek; symbolic operators = auto; short postfix = auto;
// named structures = Tab. Numeric structures: mat4, mat2x3, align5.
// A = auto; m = math; M = display math; t = ordinary text; r = regex.
// Uses documented latex-suite node API, not VSCode's native snippet grammar.
const ls = require("latex-suite");
const T = (s) => ls.text_node(s);
const P = (index, value = "") => ls.tabstop_node(index, value);
const nodes = (parts) => parts.map(x => typeof x === "string" ? T(x) : x);
const snippets = [];
let catalogGroup;
const excludedMacros = ["ce", "pu"];
const escapeRegex = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Prevent manual keyword matches inside longer words or raw LaTeX commands.
const boundary = String.raw`(?<![A-Za-z0-9_\\])`;
// One manual trigger per template. Full names remain searchable.
const shortCodes = new Map(Object.entries({
    cal:"cc",mbf:"bf",
    levicivita:"lcv",lineint:"lint",vlineint:"vlint",circulation:"cint",fourier:"ft",
    laplace:"lt",matelem:"mel",tensor:"tens",angstrom:"angst",isotope:"isot",
    compose:"comp",entropy:"ent",mutinfo:"mi",softmax:"smx",graphdef:"gdef",
    logtwo:"log2",bigOmega:"bigOm",bigTheta:"bigTh",smallomega:"lom",smallo:"lo",
    assign:"gets",iintxy:"ixy",iiintxyz:"ixyz",expdist:"edist",diagmat:"dmat",
    pdiagmat:"pdmat",ellmat:"emat",pellmat:"pemat",under:"ul",roman:"rm",
    downar:"dnar",square:"sq",models:"mdl",series:"ser",
    wedge:"wd", bigwedge:"bwd", bigvee:"bvee",
    otimes:"ox", oplus:"opl", bigotimes:"bten", bigoplus:"bopl",
    setminus:"setm", bigcup:"bcup", bigcap:"bcap", divsign:"div",
    arcsin:"asin", arccos:"acos", arctan:"atan", therefore:"thus", because:"bec",
    overbrace:"obr", underbrace:"ubr", overset:"oset", underset:"uset",
    vellipsis:"vdots", dellipsis:"ddots", hplanck:"hpl", kdelta:"kd", ddelta:"ddel",
    thinspace:"thin", medspace:"med", thickspace:"thick", negthinspace:"negsp",
    triangle:"tri", angle:"angl", diamond:"dia", dagger:"dag",
    subset:"subs", nsubset:"nsub", supsetneq:"psup",
    hookrightarrow:"hook", leftrightarrows:"lra",
    longrightarrow:"larr", twoheadrightarrow:"surj",
    checkmark:"check", bullet:"bul",
    lesssim:"lsim", gtrsim:"gsim", bigsqcup:"bsqu", triangleq:"defeq", triangleleft:"tnl", triangleright:"tnr",
    preceq:"preq", succeq:"sueq",
    nsupseteq:"nsup",
    nparallel:"npar", nvdash:"nvd", nvDash:"nmod",
    sqsubseteq:"sqsub", sqsupseteq:"sqsup",
    circledast:"cast", boxtimes:"bxt",
    longleftarrow:"llarr", longleftrightarrow:"llr", rightsquigarrow:"squig",
    rightharpoonup:"harp"
}));
// A layout contributes a searchable meaning and optional fields to its owner.
// It never creates a regex, a completion candidate or a separate trigger.
function layout(owner,code,parts,description){
    snippets.push({owner,catalogGroup,description:code+" | "+description,replacement:nodes(parts)});
}
function keyword(code, parts, description, mode = "m") {
    snippets.push({catalogGroup,
        trigger: new RegExp(boundary + escapeRegex(shortCodes.get(code)||code) + "$"),
        replacement: nodes(parts), options: mode + "r", priority: 20,
        description: code + " | " + description,
        keepTrailingSpace: ("det part quad qquad bigwedge bigvee bigoplus bigotimes divsign xx iff inn nin sub cup cap all exi prop nabla dots dotsc "
            + "psub supset nsubset and or neg equil ll gg cong simeq equiv perp para circ mapsto lto upar downar "
            + "oplus otimes setminus therefore because vdash models indep").split(" ").includes(code),
        excludedMacros
    });
}
function rule(trigger, replacement, options, description, priority = 50) {
    snippets.push({catalogGroup,trigger, replacement, options, description, priority, excludedMacros});
}
const rowBreak = " " + "\\\\" + "\n";

catalogGroup = "写作与排版/公式入口";
// 01 | Entry — no automatic expansion in ordinary prose.
// A formula entry must not keep an active placeholder session. The upstream
// port uses a single final cursor ($0) inside the formula; tab-out handles exit.
rule(new RegExp(boundary + "mk$"), "$$0$", "tr", "mk | Inline Math / 行内公式", 30);
rule(/(?:^|(?<=\n))([ \t]*)dm$/, match => match[1] + "$$\n" + match[1] + "$0\n" + match[1] + "$$",
    "tr", "dm | Display Math / 空行独立公式", 30);
snippets.at(-1).lineBlock=true;

catalogGroup = "符号与运算/希腊字母";
// 02 | Greek — one ; key per symbol; ;; for variants; no @ aliases.
const greek = [
    [";;e", "\\varepsilon ", "希腊字母 艾普西隆变体 / varepsilon"],
    [";;f", "\\varphi ", "希腊字母 斐变体 / varphi"],
    [";;k", "\\varkappa ", "卡帕变体 / varkappa"],
    [";;p", "\\varpi ", "圆周率字母变体 / varpi"],
    [";;q", "\\vartheta ", "希腊字母 西塔变体 / vartheta"],
    [";;r", "\\varrho ", "希腊字母 柔变体 / varrho"],
    [";;s", "\\varsigma ", "词尾 sigma 变体 / varsigma"],
    [";D", "\\Delta ", "希腊字母 大写 德尔塔 / Delta"],
    [";F", "\\Phi ", "希腊字母 大写 斐 / Phi"],
    [";G", "\\Gamma ", "希腊字母 大写 伽马 / Gamma"],
    [";L", "\\Lambda ", "希腊字母 大写 兰姆达 / Lambda"],
    [";P", "\\Pi ", "希腊字母 大写 派 / Pi"],
    [";Q", "\\Theta ", "希腊字母 大写 西塔 / Theta"],
    [";S", "\\Sigma ", "希腊字母 大写 西格玛 / Sigma"],
    [";U", "\\Upsilon ", "希腊字母 大写 宇普西隆 / Upsilon"],
    [";W", "\\Omega ", "希腊字母 大写 欧米伽 / Omega"],
    [";X", "\\Xi ", "希腊字母 大写 克西 / Xi"],
    [";Y", "\\Psi ", "希腊字母 大写 普西 / Psi"],
    [";a", "\\alpha ", "希腊字母 阿尔法 / alpha"],
    [";b", "\\beta ", "希腊字母 贝塔 / beta"],
    [";c", "\\chi ", "希腊字母 卡伊 / chi"],
    [";d", "\\delta ", "希腊字母 德尔塔 / delta"],
    [";e", "\\epsilon ", "希腊字母 艾普西隆 / epsilon"],
    [";f", "\\phi ", "希腊字母 斐 / phi"],
    [";g", "\\gamma ", "希腊字母 伽马 / gamma"],
    [";h", "\\eta ", "希腊字母 伊塔 / eta"],
    [";i", "\\iota ", "希腊字母 约塔 / iota"],
    [";k", "\\kappa ", "希腊字母 卡帕 / kappa"],
    [";l", "\\lambda ", "希腊字母 兰姆达 / lambda"],
    [";m", "\\mu ", "希腊字母 缪 / mu"],
    [";n", "\\nu ", "希腊字母 纽 / nu"],
    [";p", "\\pi ", "希腊字母 派 / pi"],
    [";q", "\\theta ", "希腊字母 西塔 / theta"],
    [";r", "\\rho ", "希腊字母 柔 / rho"],
    [";s", "\\sigma ", "希腊字母 西格玛 / sigma"],
    [";t", "\\tau ", "希腊字母 陶 / tau"],
    [";u", "\\upsilon ", "希腊字母 宇普西隆 / upsilon"],
    [";w", "\\omega ", "希腊字母 欧米伽 / omega"],
    [";x", "\\xi ", "希腊字母 克西 / xi"],
    [";y", "\\psi ", "希腊字母 普西 / psi"],
    [";z", "\\zeta ", "希腊字母 泽塔 / zeta"],
];
for (const [code, result, description] of greek) {
    rule(code, result, "mA", code + " | " + description, 100 + code.length);
}

catalogGroup = "符号与运算/关系与运算";
// 03 | Operators — punctuation only. Longest matching operator wins.
const operators = [
    ["!=", "\\ne ", "不等于 / not equal"],
    ["**", "\\cdot ", "居中乘点 / 点积符号 / center dot"],
    ["+-", "\\pm ", "正负 / plus minus"],
    ["-+", "\\mp ", "负正 / minus plus"],
    ["->", "\\to ", "趋于 / 右箭头 / right arrow / tends to"],
    ["<->", "\\leftrightarrow ", "双向箭头 / left-right arrow"],
    ["<=", "\\le ", "小于等于 / less or equal"],
    ["=>", "\\Rightarrow ", "推出 / implies"],
    [">=", "\\ge ", "大于等于 / greater or equal"],
    ["~=", "\\approx ", "约等于 / approximately"],
];
for (const [code, result, description] of operators) {
    rule(code, result, "mA", code + " | " + description, 100 + code.length);
}

catalogGroup = "公式结构/上下标与修饰";
// 04 | Postfixes — restrict to a single Latin variable, number, closing bracket,
// or a completed Greek control word. Capture the base rather than changing it.
const greekNames = greek.map(x => x[1].trim().replace(/^\\/, "")).join("|");
const greekBase = String.raw`\\(?:${greekNames})[ \t]*`;
const latinBase = boundary + "[A-Za-z]";
const numericBase = boundary + "[0-9]+";
// A native single-token subscript is already complete. Allow x_isr
// without starting a placeholder or interpreting arbitrary letter pairs.
const compactEnabled=typeof compactInput==="undefined" || compactInput;
const indexedAtom=String.raw`(?:${latinBase}|${greekBase}|[}\])])_[A-Za-z0-9]`;
const postfixBase = `${latinBase}|${numericBase}|${greekBase}|[}\\])']`;
for (const [code, suffix, desc] of [
    ["sr", "^{2}", "Square / 平方"],
    ["cb", "^{3}", "Cube / 立方"],
    ["invs", "^{-1}", "Inverse power / 负一次幂"],
    ["sp", "^", "Superscript / 上标"],
    ["sb", "_", "Subscript / 下标"],
]) {
    // Automatic expansion needs a safe base. Explicit Tab only replaces
    // the typed suffix, so it never edits across a parent placeholder.
    const tail = code === "sp" || code === "sb"
        ? [suffix + "{", P(0), "}", P(1)] : [suffix];
    const base="("+(compactEnabled && code!=="sb" ? indexedAtom+"|" : "")+postfixBase+")";
    rule(new RegExp(base + code + "$"), match =>
        nodes([match[1].trimEnd(), ...tail]), "mrA", code + " | " + desc, 60);
    keyword(code, tail, desc);
}

// Explicit commit also accepts all digits typed before Tab.
// mat4, mat2x3, pd2, chi2, xnn, and normal control words stay untouched.
const indexedOperators="sum prod bwd bvee bopl bten coprod bsqu";
const indexedBase = `(${latinBase}|${greekBase})`;
const separatedIndex=compactEnabled?"(?<!"+boundary+"(?:"+indexedOperators.replaceAll(" ","|")+") [a-z])":"";
const separatedScript=compactEnabled?String.raw`(?<!(?:[A-Za-z0-9}\])'] |[A-Za-z0-9]\{)[jk])`:"";
rule(new RegExp(indexedBase + separatedIndex + separatedScript + "([0-9])$"), m => m[1].trimEnd() + "_{" + m[2] + "}",
    "mrA", "x1 | Automatic single-symbol subscript / 单符号数字下标", 55);
rule(new RegExp(indexedBase + separatedIndex + separatedScript + "([0-9]{2,})$"), m => m[1].trimEnd() + "_{" + m[2] + "}",
    "mr", "x12 | Multi-digit subscript / 多位数字下标", 55);
rule(new RegExp(indexedBase + String.raw`_\{([0-9]+)\}([0-9])$`), m => m[1].trimEnd() + "_{" + m[2] + m[3] + "}",
    "mrA", "x12 | Continue numeric subscript / 连续数字下标", 56);

// One canonical code for each accent. Auto after a standalone symbol; the
// identical code alone + Tab opens a fillable wrapper for complex expressions.
// vv = bold vector; avec = arrow vector; bar = overline.
const postfixAccents=new Set(["wt","wh","til"]);
const accents = [
    ["wt", "widetilde", "宽波浪线 / wide tilde", "xwt 长波浪 上波浪线 整段加波浪 字母上方波浪 多字符波浪 宽波形符"],
    ["wh", "widehat", "宽帽 / wide hat", "xwh 长帽子 宽尖帽 多字符戴帽 整段帽子"],
    ["til", "tilde", "短波浪线 / tilde", "xtil 字母上波浪 小波浪 顶部波浪 单字母波浪 上面加波浪号"],
    ["utl", "utilde", "下波浪线 / under tilde", "公式下面画波浪线 波浪下划线 底部波浪"],
    ["ck", "check", "倒帽 / check accent", "反帽 小倒帽 字母上小勾"],
    ["wck", "widecheck", "宽倒帽 / wide check", "长倒帽 整段倒帽 上倒帽 宽反帽 宽勾"],
    ["mac", "bar", "短横线 / macron", "上方加短横 字母上方短横 短上划线 短横帽 单字母横线"],
    ["ac", "acute", "锐音符 / acute", "右上撇 右斜重音"],
    ["grv", "grave", "钝音符 / grave", "左上撇 左斜重音"],
    ["brv", "breve", "短音符 / breve", "上小碗 小弧 凹弧 帽子向上弯"],
    ["ring", "mathring", "顶部圆圈 / ring above", "上空心圆 字母顶圈 头顶圆环"],
    ["tdot", "dddot", "三点导数 / triple dot", "上方三点 三阶时间导数"],
    ["qdot", "ddddot", "四点导数 / quadruple dot", "四阶时间导数 上方四点"],
    ["ora", "overrightarrow", "上右箭头 / over right arrow", "长向量箭头 线段向量 向量AB"],
    ["ola", "overleftarrow", "上左箭头 / over left arrow", "顶部向左箭头"],
    ["olr", "overleftrightarrow", "上双向箭头 / over bidirectional arrow", "直线AB 上左右箭头"],
    ["ura", "underrightarrow", "下右箭头 / under right arrow", "底部向右箭头"],
    ["ula", "underleftarrow", "下左箭头 / under left arrow", "底部向左箭头"],
    ["ulr", "underleftrightarrow", "下双向箭头 / under bidirectional arrow", "下左右箭头"],
    ["olh", "overleftharpoon", "上左半箭头 / over left harpoon", "上左鱼叉"],
    ["orh", "overrightharpoon", "上右半箭头 / over right harpoon", "上右鱼叉"],
    ["og", "overgroup", "上弧线 / overgroup", "圆弧 上面一段弧 弧AB 顶弧 上弧帽"],
    ["ug", "undergroup", "下弧线 / undergroup", "底弧 下弧帽"],
    ["ols", "overlinesegment", "上线段 / over line segment", "上横两端竖"],
    ["uls", "underlinesegment", "下线段 / under line segment", "下横两端竖"],
    ["obk", "overbracket", "上方括号 / overbracket", "上横方括号 上方直角括号 上方括起"],
    ["ubk", "underbracket", "下方括号 / underbracket", "下横方括号 下方直角括号 下方括起"],
    ["can", "cancel", "斜线划消 / cancel", "分子分母约掉 约掉 消项 对角删除 右上斜杠"],
    ["bcan", "bcancel", "反向划消 / back cancel", "左上右下划掉 左上斜杠 反斜线消去"],
    ["xcan", "xcancel", "交叉划消 / cross cancel", "交叉删除 打叉消去"],
];
for (const [code, macro, description] of [
    ...accents.filter(([code])=>postfixAccents.has(code)),
    ["vv", "boldsymbol", "Bold Vector / 粗体向量"],
    ["avec", "vec", "Arrow Vector / 箭头向量"],
    ["hat", "hat", "Hat / 帽号"],
    ["bar", "overline", "Overline / 上横线"],
    ["dt", "dot", "Time Derivative / 一阶点记号"],
    ["ddot", "ddot", "Second Time Derivative / 二阶点记号"],
]) {
    const captured = `(${latinBase}|${greekBase})('*)`;
    rule(new RegExp(captured + code + "$"), m => "\\" + macro + "{" + m[1].trimEnd() + "}" + m[2],
        "mrA", code + " | " + description, 70 + code.length);
    keyword(code, ["\\" + macro + "{", P(0), "}", P(1)], description);
}

// The contextual planner distinguishes xdot from tdot, qdot and vdots.
keyword("dot", ["\\dot{",P(0),"}",P(1)], "Time derivative / 一阶时间导数");
for(const [code,macro,description] of accents){
    if(!postfixAccents.has(code)) keyword(code,["\\"+macro+"{",P(0),"}",P(1)],description);
}

catalogGroup = "线性代数/矩阵与行列式";
// 05 | Exact-size matrices — prefix first, dimensions last. Tab only.
// matN / pmatN / detN: square. matRxC / pmatRxC: non-square.
// All numeric sizes 1–9, no rectangular determinant.
// All matrix templates share the same row-major traversal. Only a call
// to field() creates a Tab stop. Fixed constants and ellipses are skipped.
function grid(env, rows, columns, element) {
    let k=0;
    const field = (value="") => P(k++,value);
    const parts = ["\\begin{"+env+"}"+(rows.length>1?"\n":"")];
    rows.forEach((r,i)=>{
        if(i) parts.push(rowBreak);
        columns.forEach((c,j)=>{
            if(j) parts.push(" & ");
            if(r==="…" || c==="…") parts.push(r==="…" ? (c==="…"?"\\ddots":"\\vdots") : "\\cdots");
            else parts.push(element(r,c,field));
        });
    });
    // TeX ignores the space before \end. VS Code uses it to pair the last parenthesis.
    parts.push((rows.length>1?"\n":" ")+"\\end{"+env+"}",P(k));
    return parts;
}
function matrix(rows, cols, env) {
    const axis = n => Array.from({length:n},(_,i)=>i+1);
    return nodes(grid(env,axis(rows),axis(cols),(_r,_c,field)=>field()));
}
for (const [code, env, desc] of [["mat", "bmatrix", "Bracket matrix"], ["pmat", "pmatrix", "Parenthesized matrix"], ["det", "vmatrix", "Determinant"]]) {
    rule(new RegExp(boundary + code + "([1-9])$"), m => matrix(+m[1], +m[1], env),
        "mr", code + "N | " + (code==="det"?"行列式":code==="mat"?"方括号矩阵":"圆括号矩阵") + " / " + desc, 40);
    if(compactEnabled) snippets.at(-1).parameterKind="grid:"+env;
    if (code !== "det") rule(new RegExp(boundary + code + "([1-9])x([1-9])$"), m => +m[1] === +m[2] ? false : matrix(+m[1], +m[2], env),
        "mr", code + "RxC | " + (code==="mat"?"方括号矩形矩阵":"圆括号矩形矩阵") + " / Rectangular matrix", 40);
}

catalogGroup = "写作与排版/对齐与分段";
// 06 | Multiline — use alignN, chainN, gatherN, afN, casesN.
// Enter from a blank text line (auto inserts $$), or inside display math.
function multiline(n, env, layout, display, indent = "") {
    let k = 0;
    const parts = [display ? indent + "$$\n" + indent + "\\begin{" + env + "}\n" : "\\begin{" + env + "}\n"];
    for (let r = 0; r < n; r++) {
        if (layout !== "chain" || r === 0) parts.push(P(k++));
        if (["equal", "chain", "cases"].includes(layout)) {
            parts.push(layout === "cases" ? " & " : layout === "chain" && r > 0 ? "&= " : " &= ", P(k++));
        }
        if (r < n - 1) parts.push(rowBreak);
    }
    parts.push("\n\\end{" + env + "}", ...(display ? ["\n" + indent + "$$"] : []), P(k));
    return nodes(parts);
}
for (const [code, env, layout, desc] of [
    ["align", "aligned", "equal", "Aligned equations / 多条等式"],
    ["chain", "aligned", "chain", "Equality chain / 连续推导"],
    ["gather", "gathered", "free", "Gathered equations / 居中公式"],
    ["af", "aligned", "free", "Custom alignment / 自由对齐"],
    ["cases", "cases", "cases", "Piecewise cases / 分段函数"],
]) {
    rule(new RegExp(boundary + code + "([1-9])$"), m => multiline(+m[1], env, layout, false),
        "Mr", code + "N | " + desc, 40);
    if(compactEnabled && code==="cases") snippets.at(-1).parameterKind="grid:cases";
    rule(new RegExp("(?:^|(?<=\\n))([ \\t]*)" + code + "([1-9])$"), m => multiline(+m[2], env, layout, true, m[1]),
        "tr", code + "N | " + desc + " (new display block)", 40);
    snippets.at(-1).lineBlock=true;
}

// 07 | Fixed and linked templates migrated from MathSnip v8.
// Every P(index, default) is a tabstop; repeated indices are linked.
// First index is 0. The last index is the exit position.

catalogGroup = "公式结构/分式与根式";
// 02 Algebra
keyword("frac", ["\\frac{", P(0), "}{", P(1), "}", P(2)], "分式分段填参 / Fraction with arguments");
keyword("mfrac", ["\\frac{\n  ", P(0), "\n}{\n  ", P(1), "\n}", P(2)], "多行源码分数 / Multiline Fraction (m = multiline)", "M");
keyword("sqrt", ["\\sqrt{", P(0), "}", P(1)], "平方根 / Square Root");
layout("sqrt","root", ["\\sqrt[", P(0,"n"), "]{", P(1), "}", P(2)], "n 次根 / Nth Root");

catalogGroup = "符号与运算/常用符号";
// 04 Symbols
keyword("iff", ["\\Leftrightarrow "], "当且仅当 / 逻辑等价 / if and only if");
keyword("xx", ["\\times "], "乘号 / 叉乘 / 笛卡尔积 / times / cross product / Cartesian product");
keyword("oo", ["\\infty "], "无穷 / infinity");
keyword("inn", ["\\in "], "属于 / in");
keyword("nin", ["\\notin "], "不属于 / not in");
keyword("sub", ["\\subseteq "], "子集或等于 / subset or equal");
keyword("cup", ["\\cup "], "并集 / union");
keyword("cap", ["\\cap "], "交集 / intersection");
keyword("all", ["\\forall "], "任意 / for all");
keyword("exi", ["\\exists "], "存在 / exists");
keyword("prop", ["\\propto "], "正比 / proportional");
keyword("nabla", ["\\nabla "], "Nabla 算子 / nabla");
keyword("dots", ["\\ldots "], "省略号 / low dots");
keyword("dotsc", ["\\cdots "], "居中省略号 / center dots");
keyword("perp", ["\\perp "], "垂直 / perpendicular");
keyword("para", ["\\parallel "], "平行 / parallel");
keyword("sin", ["\\sin "], "正弦 / sine");
keyword("cos", ["\\cos "], "余弦 / cosine");
keyword("tan", ["\\tan "], "正切 / tangent");
keyword("ln", ["\\ln "], "自然对数 / natural logarithm");
keyword("log", ["\\log "], "对数 / logarithm");
keyword("exp", ["\\exp "], "指数函数 / exponential");
keyword("min", ["\\min "], "最小值 / minimum");
keyword("max", ["\\max "], "最大值 / maximum");
keyword("equiv", ["\\equiv "], "恒等 / 同余 / equivalent / congruent");
// Literal tilde is a TeX nonbreaking space. Require explicit Tab so ~= still wins.
rule(/(?<![\\~])~$/, "\\sim ", "mr", "~ | 服从分布 ∼ / distributed as / 相似、渐近等价 / Tilde", 30);
keyword("xsim", ["\\overset{", P(0), "}{\\sim}", P(1)], "带上标的分布符号 / Annotated sim (x as in xrightarrow)");
keyword("simeq", ["\\simeq "], "近似相等 / approximately equal");
keyword("cong", ["\\cong "], "同构、全等 ≅ / Isomorphic / congruent");
keyword("ll", ["\\ll "], "远小于 / much less than");
keyword("gg", ["\\gg "], "远大于 / much greater than");
keyword("nsubset", ["\\nsubseteq "], "不满足子集或等于关系 / not a subset or equal");
keyword("psub", ["\\subsetneq "], "真子集 / proper subset");
keyword("sups", ["\\supset "], "超集符号 ⊃ / Superset");
snippets.at(-1).keepTrailingSpace=true;
keyword("supset", ["\\supseteq "], "超集或等于 / superset or equal");
keyword("empty", ["\\varnothing "], "空集 / empty set");
keyword("setminus", ["\\setminus "], "集合差 / set difference");
keyword("bigcup", ["\\bigcup "], "多集合并集 / indexed union");
keyword("bigcap", ["\\bigcap "], "多集合交集 / indexed intersection");
keyword("and", ["\\land "], "逻辑与 ∧ / logical and");
keyword("or", ["\\lor "], "逻辑或 ∨ / logical or");
keyword("neg", ["\\neg "], "逻辑非 / logical negation");
keyword("nexi", ["\\nexists "], "不存在 / does not exist");
keyword("mapsto", ["\\mapsto "], "映射到 / maps to");
keyword("lto", ["\\leftarrow "], "左箭头 / left arrow");
keyword("limpl", ["\\Leftarrow "], "反向推出 / left implication");
keyword("upar", ["\\uparrow "], "上箭头 / up arrow");
keyword("downar", ["\\downarrow "], "下箭头 / down arrow");
keyword("divsign", ["\\div "], "除号 / division sign");
keyword("circ", ["\\circ "], "复合运算 / 圆圈符号 / composition / circle");
keyword("otimes", ["\\otimes "], "张量积 / tensor product");
keyword("oplus", ["\\oplus "], "直和 / 异或（按上下文） / direct sum / exclusive OR (context dependent)");
keyword("arcsin", ["\\arcsin "], "反正弦 / inverse sine");
keyword("arccos", ["\\arccos "], "反余弦 / inverse cosine");
keyword("arctan", ["\\arctan "], "反正切 / inverse tangent");
keyword("cot", ["\\cot "], "余切 / cotangent");
keyword("sec", ["\\sec "], "正割 / secant");
keyword("csc", ["\\csc "], "余割 / cosecant");
keyword("sinh", ["\\sinh "], "双曲正弦 / hyperbolic sine");
keyword("cosh", ["\\cosh "], "双曲余弦 / hyperbolic cosine");
keyword("tanh", ["\\tanh "], "双曲正切 / hyperbolic tangent");
keyword("sup", ["\\sup "], "上确界 / supremum");
keyword("inf", ["\\inf "], "下确界 / infimum");
keyword("ell", ["\\ell "], "手写体小写 l / script ell");
keyword("vellipsis", ["\\vdots "], "竖省略号 / vertical dots");
keyword("dellipsis", ["\\ddots "], "斜排省略号 斜省略号 / diagonal dots");
keyword("hplanck", ["\\hbar "], "约化普朗克常数 / reduced Planck constant");
keyword("NN", ["\\mathbb{N}"], "自然数 / natural numbers");
keyword("RR", ["\\mathbb{R}"], "实数 / real numbers");
keyword("ZZ", ["\\mathbb{Z}"], "整数 / integers");
keyword("CC", ["\\mathbb{C}"], "复数 / complex numbers");
keyword("QQ", ["\\mathbb{Q}"], "有理数 / rational numbers");
keyword("seq", [P(0,"1"), ",", P(1,"2"), ",\\ldots,", P(2,"n"), P(3)], "数列 / Sequence / 带省略号的序列");
keyword("iseq", [P(0,"a_{1}"), ",", P(1,"a_{2}"), ",\\ldots,", P(2,"a_{n}"), P(3)], "带下标数列 / Indexed sequence / 带下标的省略序列");

catalogGroup = "微积分/微分与导数";
// 05 Calculus
keyword("int", ["\\int_{", P(0,"a"), "}^{", P(1,"b"), "} ", P(2), "\\mathrm{d}", P(3,"x"), P(4)], "定积分 / Definite Integral");
keyword("indint", ["\\int ", P(0), "\\mathrm{d}", P(1,"x"), P(2)], "不定积分 / Indefinite Integral");
keyword("fint", ["\\int_{", P(0,"a"), "}^{", P(1,"b"), "} ", P(2,"f"), "(", P(3,"x"), ")\\mathrm{d}", P(3,"x"), P(4)], "函数积分（变量联动） / Function Integral");
keyword("dd", ["\\frac{\\mathrm{d}", P(0,"f"), "}{\\mathrm{d}", P(1,"x"), "}", P(2)], "一阶常导数 / 导数 / First Ordinary Derivative (dd: d/dx)");
keyword("pd", ["\\frac{\\partial ", P(0,"f"), "}{\\partial ", P(1,"x"), "}", P(2)], "一阶偏导数 / First Partial Derivative (pd)");
layout("dd","dd2", [], "二阶常导数 / Second Ordinary Derivative (dd2)");
keyword("lim", ["\\lim_{", P(0,"x"), "\\to ", P(1,"0"), "} ", P(2)], "极限 / Limit");
keyword("sum", ["\\sum_{", P(0,"i=1"), "}^{", P(1,"n"), "} ", P(2)], "求和 ∑ / Summation");
keyword("prod", ["\\prod_{", P(0,"i=1"), "}^{", P(1,"n"), "} ", P(2)], "求积 ∏（连乘） / Product");
keyword("part", ["\\partial "], "偏导符号（∂） / 偏微分符号 / Partial Derivative Symbol (part: partial)");
keyword("dif", ["\\mathrm{d}"], "微分符号 / Differential symbol (dif: differential)");
layout("dif","diff", ["\\mathrm{d}", P(0,"G"), P(1)], "微分表达式 / Differential expression");
layout("part","pdiff", ["\\partial ", P(0,"G"), P(1)], "偏微分表达式 / Partial differential expression");
layout("pd","pd2", [], "二阶偏导数 / Second Partial Derivative");
keyword("mpd", ["\\frac{\\partial^{2} ", P(0,"f"), "}{\\partial ", P(1,"x"), "\\partial ", P(2,"y"), "}", P(3)], "混合偏导数 / Mixed Partial Derivative (mpd)");
layout("dd","ddn", ["\\frac{\\mathrm{d}^{", P(0,"n"), "}", P(1,"f"), "}{\\mathrm{d}", P(2,"x"), "^{", P(0,"n"), "}}", P(3)], "n 阶常导数 / Nth Ordinary Derivative (ddn)");
layout("pd","pdn", ["\\frac{\\partial^{", P(0,"n"), "} ", P(1,"f"), "}{\\partial ", P(2,"x"), "^{", P(0,"n"), "}}", P(3)], "n 阶偏导数 / Nth Partial Derivative (pdn)");
keyword("cpd", ["\\left(\\frac{\\partial ", P(0,"G"), "}{\\partial ", P(1,"T"), "}\\right)_{", P(2,"p"), "}", P(3)], "带固定变量条件的偏导数 / Constrained Partial Derivative (cpd)");
keyword("evald", ["\\left.\\frac{\\mathrm{d}", P(0,"f"), "}{\\mathrm{d}", P(1,"x"), "}\\right|_{", P(1,"x"), "=", P(2,"a"), "}", P(3)], "导数在指定点取值 / Derivative at a Point (evald)");
keyword("iint", ["\\iint_{", P(0,"D"), "} ", P(1), "\\mathrm{d}", P(2,"A"), P(3)], "二重积分（单个微分量） / Double Integral");
layout("iint","iintxy", ["\\iint_{", P(0,"D"), "} ", P(1), "\\mathrm{d}", P(2,"x"), "\\mathrm{d}", P(3,"y"), P(4)], "二重积分（坐标微分） / iint in coordinates");
keyword("iiint", ["\\iiint_{", P(0,"V"), "} ", P(1), "\\mathrm{d}", P(2,"V"), P(3)], "三重积分（单个微分量） / Triple Integral");
layout("iiint","iiintxyz", ["\\iiint_{", P(0,"V"), "} ", P(1), "\\mathrm{d}", P(2,"x"), "\\mathrm{d}", P(3,"y"), "\\mathrm{d}", P(4,"z"), P(5)], "三重积分（坐标微分） / iiint in coordinates");
keyword("oint", ["\\oint_{", P(0,"C"), "} ", P(1), P(2)], "闭合路径积分 / Closed Contour Integral");
keyword("oiint", ["\\oiint_{", P(0,"S"), "} ", P(1), P(2)], "闭合曲面积分（通用） / 闭合二重积分 / Closed Surface Integral / Double Contour Integral");
keyword("oiiint", ["\\oiiint_{", P(0,"V"), "} ", P(1), P(2)], "带圈三重积分（通用；按教材约定使用） / Triple Contour Integral");
keyword("grad", ["\\nabla ", P(0,"f"), P(1)], "梯度 / Gradient");
keyword("divg", ["\\nabla\\cdot ", P(0,"\\mathbf{F}"), P(1)], "散度 / Divergence (divg, custom mnemonic)");
keyword("curl", ["\\nabla\\times ", P(0,"\\mathbf{F}"), P(1)], "旋度 / Curl");
keyword("lap", ["\\nabla^{2} ", P(0,"f"), P(1)], "拉普拉斯算子 / Laplacian (lap)");
layout("lim","limr", [], "右极限 / Right-hand Limit");
layout("lim","liml", [], "左极限 / Left-hand Limit");

catalogGroup = "公式结构/括号与标注";
// 06 Structure
keyword("lr", ["\\left(", P(0), "\\right)", P(1)], "伸缩圆括号 / Left Right parentheses");
keyword("lrb", ["\\left[", P(0), "\\right]", P(1)], "伸缩方括号 / Left Right brackets");
keyword("abs", ["\\left|", P(0), "\\right|", P(1)], "绝对值 / 向量模长 / Absolute Value / Magnitude");
keyword("norm", ["\\left\\lVert ", P(0), "\\right\\rVert", P(1)], "范数 / Norm");
keyword("set", ["\\left\\{", P(0), "\\right\\}", P(1)], "集合 / Set");
keyword("ang", ["\\left\\langle ", P(0), "\\right\\rangle", P(1)], "内积 / 尖括号 / Angle Brackets");
keyword("box", ["\\boxed{", P(0), "}", P(1)], "公式加框 / Boxed");
keyword("unit", ["\\,\\mathrm{", P(0), "}", P(1)], "直立单位 / Upright Unit");
keyword("txt", ["\\text{", P(0), "}", P(1)], "公式内文字 / Text");
keyword("ev", ["\\operatorname{E}\\left[", P(0), "\\right]", P(1)], "期望 / Expected Value");
keyword("var", ["\\operatorname{Var}\\left(", P(0), "\\right)", P(1)], "方差 / Variance");
keyword("prob", ["\\Pr\\left(", P(0), "\\right)", P(1)], "概率 / Probability");
keyword("unitv", ["\\boldsymbol{e}_{", P(0,"r"), "}", P(1)], "单位向量 / 基矢记号 / Unit Vector (unit + vector)");
keyword("cov", ["\\operatorname{Cov}\\left(", P(0,"X"), ",", P(1,"Y"), "\\right)", P(2)], "协方差 / Covariance");
keyword("eval", ["\\left.", P(0), "\\right|_{", P(1,"a"), "}^{", P(2,"b"), "}", P(3)], "代入上下限 / Evaluation at Bounds");
keyword("floor", ["\\left\\lfloor ", P(0), "\\right\\rfloor", P(1)], "向下取整 / Floor");
keyword("ceil", ["\\left\\lceil ", P(0), "\\right\\rceil", P(1)], "向上取整 / Ceiling");
keyword("roman", ["\\mathrm{", P(0), "}", P(1)], "直立数学字符 / Roman Math");
keyword("mbf", ["\\mathbf{", P(0), "}", P(1)], "粗体拉丁数学字符 / Math Bold (Latin)");
keyword("cal", ["\\mathcal{", P(0), "}", P(1)], "花体数学字母 / Calligraphic");
keyword("bb", ["\\mathbb{", P(0), "}", P(1)], "黑板粗体 / Blackboard Bold");
keyword("op", ["\\operatorname{", P(0), "}", P(1)], "自定义算子名称 / Named Operator");
keyword("under", ["\\underline{", P(0), "}", P(1)], "下横线 / Underline");
keyword("real", ["\\operatorname{Re}\\left(", P(0), "\\right)", P(1)], "实部 / Real Part");
layout("img","imag", [], "虚部 / Imaginary Part");
keyword("tr", ["\\operatorname{tr}\\left(", P(0), "\\right)", P(1)], "矩阵迹 / Trace");
keyword("rank", ["\\operatorname{rank}\\left(", P(0), "\\right)", P(1)], "矩阵秩 / Rank");
keyword("ker", ["\\ker\\left(", P(0), "\\right)", P(1)], "核空间 / Kernel");
keyword("arg", ["\\arg\\left(", P(0), "\\right)", P(1)], "辐角 / Argument");
keyword("binom", ["\\binom{", P(0,"n"), "}{", P(1,"k"), "}", P(2)], "二项式系数 / Binomial Coefficient");
layout("log","logb", ["\\log_{", P(0,"b"), "} ", P(1,"x"), P(2)], "指定底数的对数 / Logarithm with Base");
keyword("overbrace", ["\\overbrace{", P(0), "}^{", P(1), "}", P(2)], "上花括号标注 / Overbrace");
keyword("underbrace", ["\\underbrace{", P(0), "}_{", P(1), "}", P(2)], "下花括号标注 / Underbrace");
keyword("overset", ["\\overset{", P(0), "}{", P(1), "}", P(2)], "符号上方标注 / Overset");
keyword("underset", ["\\underset{", P(0), "}{", P(1), "}", P(2)], "符号下方标注 / Underset");
keyword("trans", [P(0,"A"), "^{\\mathsf{T}}", P(1)], "转置 / Transpose");
keyword("inv", [P(0,"A"), "^{-1}", P(1)], "逆 / 倒数 / Inverse");
keyword("herm", [P(0,"A"), "^{\\dagger}", P(1)], "共轭转置 / Hermitian Transpose");

catalogGroup = "线性代数/矩阵与行列式";
// 08 Matrix
keyword("det", ["\\det "], "行列式 / Determinant / 行列式算子");
// An editable term owns its whole expression, including the default index.
// Ellipses and separators remain literal, so Tab visits only actual terms.
function indexedGrid(env, rows, columns, base) {
    return grid(env,rows,columns,(r,c,field)=>field(base+"_{"+[r,c].filter(Boolean).join(",")+"}"));
}
const indices = end=>["1","2","…",end];
for (const [prefix,env,shape] of [["","bmatrix","方括号"],["p","pmatrix","圆括号"]]) {
    keyword(prefix+"ivec",indexedGrid(env,indices("n"),[""],"x"),shape+"列向量 / Column vector / 带下标的省略列向量 / Indexed vector");
    keyword(prefix+"rvec",indexedGrid(env,[""],indices("n"),"x"),shape+"行向量 / Row vector / 带下标的省略行向量");
    keyword(prefix+"matk",indexedGrid(env,indices("k"),indices("k"),"a"),shape+" k 阶方阵 / Square matrix / 带省略号的方阵");
    keyword(prefix+"matmn",indexedGrid(env,indices("m"),indices("n"),"a"),shape+" m×n 矩阵 / Rectangular matrix / 带省略号的矩阵");
    const axis=indices("n");
    keyword(prefix+"ellmat",grid(env,axis,axis,(_r,_c,field)=>field()),shape+"自定义矩阵 / Matrix with ellipsis / 带省略号的自定义元素矩阵");
    keyword(prefix+"diagmat",grid(env,axis,axis,(r,c,field)=>r===c?field("d_{"+r+"}"):"0"),shape+"对角矩阵 / Diagonal matrix / 带省略号的对角矩阵");
    keyword(prefix+"idmat",grid(env,axis,axis,(r,c)=>r===c?"1":"0"),shape+"单位矩阵 / Identity matrix / 带省略号的单位矩阵");
}
keyword("detk",indexedGrid("vmatrix",indices("k"),indices("k"),"a"),"k 阶行列式 / Determinant / 带省略号的行列式");

catalogGroup = "概率统计/统计量与概率";
// 09 Probability
keyword("corr", ["\\operatorname{Corr}\\left(", P(0), "\\right)", P(1)], "相关系数 / Correlation");
keyword("sd", ["\\operatorname{SD}\\left(", P(0), "\\right)", P(1)], "标准差 / Standard Deviation");
keyword("ind", ["\\mathbf{1}_{\\{", P(0), "\\}}", P(1)], "示性函数 / Indicator Function");
keyword("argmin", ["\\operatorname*{arg\\,min}_{", P(0), "}", P(1)], "最小值取得点 / Argument of the Minimum (arg min)");
keyword("argmax", ["\\operatorname*{arg\\,max}_{", P(0), "}", P(1)], "最大值取得点 / Argument of the Maximum (arg max)");
layout("prob","cprob", ["\\Pr\\left(", P(0,"A"), "\\mid ", P(1,"B"), "\\right)", P(2)], "条件概率 / Conditional Probability");
layout("ev","cev", ["\\operatorname{E}\\left[", P(0,"X"), "\\mid ", P(1,"Y"), "\\right]", P(2)], "条件期望 / Conditional Expectation");
keyword("ndist", ["\\mathcal{N}\\left(", P(0,"\\mu"), ",", P(1,"\\sigma^{2}"), "\\right)", P(2)], "正态分布 / Normal Distribution");
keyword("bdist", ["\\operatorname{Bin}\\left(", P(0,"n"), ",", P(1,"p"), "\\right)", P(2)], "二项分布 / Binomial Distribution");
keyword("udist", ["\\operatorname{U}\\left(", P(0,"a"), ",", P(1,"b"), "\\right)", P(2)], "均匀分布 / Uniform Distribution");
keyword("poisd", ["\\operatorname{Pois}\\left(", P(0,"\\lambda"), "\\right)", P(1)], "泊松分布 / Poisson Distribution");
keyword("expdist", ["\\operatorname{Exp}\\left(", P(0,"\\lambda"), "\\right)", P(1)], "指数分布 / Exponential Distribution");
keyword("chi2", ["\\chi^{2}_{", P(0,"n"), "}", P(1)], "卡方分布 / Chi-squared Distribution");
keyword("tdist", ["t_{", P(0,"n"), "}", P(1)], "Student t 分布 / Student t Distribution");
keyword("fdist", ["F(", P(0,"m"), ",", P(1,"n"), ")", P(2)], "F 分布 / F Distribution");
keyword("mse", ["\\operatorname{MSE}\\left(", P(0), "\\right)", P(1)], "均方误差 / Mean Squared Error");
keyword("iid", ["\\overset{\\mathrm{i.i.d.}}{\\sim} "], "独立同分布 / i.i.d. / Independent and identically distributed");

catalogGroup = "物理与化学/单位与化学";
// 10 Science
// Unit suffixes are allowed directly after a numeral, e.g. 30deg and 25cel.
rule(/(?<![A-Za-z_\\])deg$/, "^{\\circ}", "mr", "deg | 角度符号 / Degree Sign (degree)", 20);
rule(/(?<![A-Za-z_\\])cel$/, "^{\\circ}\\mathrm{C}", "mr", "cel | 摄氏度符号 / Degrees Celsius", 20);
keyword("angstrom", ["\\mathring{\\mathrm{A}}"], "埃单位符号 / Angstrom");
keyword("sci", [P(0,"a"), "\\times 10^{", P(1,"n"), "}", P(2)], "科学记数法 / Scientific Notation");
keyword("qty", [P(0), "\\,\\mathrm{", P(1,"m"), "}", P(2)], "数值及直立单位 / Quantity with Unit");
keyword("rxn", ["\\xrightarrow{", P(0), "}", P(1)], "依条件趋于 / Labeled arrow / 带标注的右箭头、反应箭头 / Reaction arrow");
keyword("equil", ["\\rightleftharpoons "], "化学平衡双向箭头 / Equilibrium Arrow");
keyword("isotope", ["{}^{", P(0,"A"), "}_{", P(1,"Z"), "}\\mathrm{", P(2,"X"), "}", P(3)], "同位素核素记号 / Isotope Notation");
keyword("ion", ["\\mathrm{", P(0,"X"), "}^{", P(1,"+"), "}", P(2)], "离子及电荷 / Ion Notation");

catalogGroup = "符号与运算/集合与映射";
// 11 Mathematics
layout("set","setb", ["\\left\\{", P(0,"x"), "\\mid ", P(1), "\\right\\}", P(2)], "集合描述法 / Set-builder Notation");
keyword("fmap", [P(0,"f"), ":", P(1,"A"), "\\to ", P(2,"B"), P(3)], "函数映射 / Function Mapping (f = function, map = mapping)");
keyword("restr", ["\\left.", P(0,"f"), "\\right|_{", P(1,"A"), "}", P(2)], "函数限制 / Restriction of a Function");
keyword("compose", [P(0,"f"), "\\circ ", P(1,"g"), P(2)], "函数复合 / Function Composition");
keyword("series", ["\\sum_{", P(0,"n=0"), "}^{\\infty} ", P(1,"a_{n}"), P(2)], "无穷级数 / Infinite Series");
keyword("liminf", ["\\liminf_{", P(0,"n"), "\\to ", P(1,"\\infty"), "} ", P(2)], "下极限 / Limit Inferior");
keyword("limsup", ["\\limsup_{", P(0,"n"), "\\to ", P(1,"\\infty"), "} ", P(2)], "上极限 / Limit Superior");
keyword("jac", ["\\frac{\\partial(", P(0,"u"), ",", P(1,"v"), ")}{\\partial(", P(2,"x"), ",", P(3,"y"), ")}", P(4)], "雅可比行列式 / Jacobian determinant");
keyword("inner", ["\\left\\langle ", P(0,"u"), ",", P(1,"v"), "\\right\\rangle", P(2)], "内积（双参数） / Inner Product (two arguments)");
layout("norm","pnorm", ["\\left\\lVert ", P(0,"x"), "\\right\\rVert_{", P(1,"p"), "}", P(2)], "带指标的范数 / Norm with Index (p-norm notation)");
keyword("span", ["\\operatorname{span}\\left(", P(0), "\\right)", P(1)], "线性张成空间 / Linear Span");
keyword("dim", ["\\dim ", P(0,"V"), P(1)], "空间维数 / Dimension");
keyword("diag", ["\\operatorname{diag}\\left(", P(0), "\\right)", P(1)], "对角矩阵算子记号 / Diagonal Matrix Operator");
keyword("pmod", ["\\pmod{", P(0,"m"), "}", P(1)], "同余模数 / Congruence Modulus");

catalogGroup = "物理与化学/物理与场论";
// 12 Physics
keyword("bra", ["\\left\\langle ", P(0,"\\psi"), "\\right|", P(1)], "左矢 / Bra (Dirac notation)");
keyword("ket", ["\\left|", P(0,"\\psi"), "\\right\\rangle", P(1)], "右矢 / Ket (Dirac notation)");
keyword("braket", ["\\left\\langle ", P(0,"\\phi"), "\\middle|", P(1,"\\psi"), "\\right\\rangle", P(2)], "狄拉克内积 / Bra-ket Inner Product");
keyword("outer", ["\\left|", P(0,"\\psi"), "\\right\\rangle\\left\\langle ", P(1,"\\phi"), "\\right|", P(2)], "狄拉克外积 / Outer Product (Dirac notation)");
keyword("matelem", ["\\left\\langle ", P(0,"\\phi"), "\\middle|", P(1,"\\hat{A}"), "\\middle|", P(2,"\\psi"), "\\right\\rangle", P(3)], "算符矩阵元 / Matrix Element (Dirac notation)");
keyword("comm", ["\\left[", P(0,"A"), ",", P(1,"B"), "\\right]", P(2)], "对易子 / Commutator");
keyword("poisson", ["\\left\\{", P(0,"f"), ",", P(1,"g"), "\\right\\}", P(2)], "泊松括号 / Poisson Bracket");
keyword("fder", ["\\frac{\\delta ", P(0,"F"), "}{\\delta ", P(1,"\\phi"), "}", P(2)], "泛函导数 / Functional Derivative (f = functional, der = derivative)");
keyword("tensor", [P(0,"T"), "^{", P(1,"i"), "}_{", P(2,"j"), "}", P(3)], "张量混合指标 / Tensor with Upper and Lower Indices");
keyword("kdelta", ["\\delta_{", P(0,"ij"), "}", P(1)], "克罗内克 delta / Kronecker Delta (k = Kronecker)");
keyword("ddelta", ["\\delta\\left(", P(0,"x"), "\\right)", P(1)], "狄拉克 delta 函数 / Dirac Delta (d = Dirac)");
keyword("levicivita", ["\\varepsilon_{", P(0,"ijk"), "}", P(1)], "列维-奇维塔符号 / Levi-Civita Symbol");
keyword("lineint", ["\\int_{", P(0,"C"), "} ", P(1), "\\mathrm{d}", P(2,"s"), P(3)], "线积分（标量弧长元） / Line Integral");
keyword("flux", ["\\iint_{", P(0,"S"), "} ", P(1,"\\boldsymbol{F}"), " \\cdot \\mathrm{d}\\boldsymbol{", P(2,"S"), "}", P(3)], "曲面通量 / 开放曲面矢量积分 / Flux Integral");
keyword("cflux", ["\\oiint_{", P(0,"S"), "} ", P(1,"\\boldsymbol{F}"), " \\cdot \\mathrm{d}\\boldsymbol{", P(2,"S"), "}", P(3)], "闭合曲面通量 / 高斯定律 / Closed Surface Flux (c = closed)");
keyword("vlineint", ["\\int_{", P(0,"C"), "} ", P(1,"\\boldsymbol{F}"), " \\cdot \\mathrm{d}\\boldsymbol{", P(2,"r"), "}", P(3)], "矢量线积分 / 功积分 / Vector Line Integral");
keyword("circulation", ["\\oint_{", P(0,"C"), "} ", P(1,"\\boldsymbol{F}"), " \\cdot \\mathrm{d}\\boldsymbol{", P(2,"l"), "}", P(3)], "环流 / 环量 / 闭合曲线矢量线积分 / Circulation Integral");
keyword("dvec", ["\\mathrm{d}\\boldsymbol{", P(0,"r"), "}", P(1)], "矢量微分 / 有向面积元 / 有向线元 / Vector Differential (d = differential)");
keyword("fourier", ["\\mathcal{F}\\left[", P(0,"f"), "\\right](", P(1,"\\omega"), ")", P(2)], "傅里叶变换记号 / Fourier Transform Notation");
keyword("laplace", ["\\mathcal{L}\\left[", P(0,"f"), "\\right](", P(1,"s"), ")", P(2)], "拉普拉斯变换记号 / Laplace Transform Notation");

catalogGroup = "计算机科学";
// 13 Computer Science
keyword("bigO", ["\\mathcal{O}\\left(", P(0,"n"), "\\right)", P(1)], "渐近上界（大 O） / Big O");
keyword("bigOmega", ["\\Omega\\left(", P(0,"n"), "\\right)", P(1)], "渐近下界（大 Omega） / Big Omega");
keyword("bigTheta", ["\\Theta\\left(", P(0,"n"), "\\right)", P(1)], "渐近紧界（大 Theta） / Big Theta");
keyword("smallo", ["o\\left(", P(0,"n"), "\\right)", P(1)], "严格较低阶（小 o） / Little o");
keyword("smallomega", ["\\omega\\left(", P(0,"n"), "\\right)", P(1)], "严格较高阶（小 omega） / Little omega");
layout("log","logtwo", [], "以 2 为底的对数 / Binary Logarithm");
keyword("mod", [P(0,"a"), "\\bmod ", P(1,"m"), P(2)], "模运算 / Modulo Operator");
keyword("assign", [P(0,"x"), "\\gets ", P(1), P(2)], "赋值箭头 / Assignment Arrow");
keyword("graphdef", [P(0,"G"), "=(", P(1,"V"), ",", P(2,"E"), ")", P(3)], "图的顶点与边集合 / Graph Definition");
keyword("entropy", ["H(", P(0,"X"), ")", P(1)], "熵记号（信息论） / Entropy Notation");
keyword("kl", ["D_{\\mathrm{KL}}\\left(", P(0,"P"), "\\middle\\Vert ", P(1,"Q"), "\\right)", P(2)], "KL 散度 / Kullback-Leibler Divergence (KL)");
keyword("mutinfo", ["I(", P(0,"X"), ";", P(1,"Y"), ")", P(2)], "互信息 / Mutual Information (mutual information)");
keyword("recur", [P(0,"T"), "(", P(1,"n"), ")=", P(2,"a"), P(0,"T"), "(", P(3,"n/b"), ")+", P(4,"f(n)"), P(5)], "递推关系（自由填写） / Recurrence Template");
keyword("softmax", ["\\frac{\\exp(", P(0,"z"), "_{", P(1,"i"), "})}{\\sum_{", P(2,"j=1"), "}^{", P(3,"K"), "}\\exp(", P(0,"z"), "_{", P(4,"j"), "})}", P(5)], "Softmax 分量 / Softmax Component");

catalogGroup = "符号与运算/逻辑与证明";
// 14 Proof
keyword("therefore", ["\\therefore "], "所以 / 因此 / Therefore");
keyword("because", ["\\because "], "因为 / Because");
keyword("vdash", ["\\vdash "], "句法推导符号 / Syntactic Entailment");
keyword("models", ["\\models "], "语义蕴涵符号 / Semantic Entailment");
keyword("top", ["\\top "], "真值 / 顶元素 / Top / Truth");
keyword("bot", ["\\bot "], "假值 / 底元素 / Bottom / Falsity");
keyword("conv", [P(0,"X_{n}"), "\\xrightarrow{", P(1,"\\mathrm{P}"), "}", P(2,"X"), P(3)], "带标注的收敛 / Convergence");
keyword("indep", ["\\perp\\!\\!\\!\\perp "], "概率独立符号 / Statistical Independence");

catalogGroup = "写作与排版/数学间距";
// Explicit layout choices stay manual. Routine differential spacing is formatted on leave.
keyword("quad", ["\\quad "], "一字宽间距 / Quad");
keyword("qquad", ["\\qquad "], "两字宽间距 / Double quad");
keyword("thinspace", ["\\,"], "小间距 / Thin space");
keyword("medspace", ["\\:"], "中间距 / Medium space");
keyword("thickspace", ["\\;"], "大间距 / Thick space");
keyword("negthinspace", ["\\!"], "负间距 / Negative thin space");

// Manual only. Operators keep a separator before the next control word or variable.
catalogGroup = "符号与运算/代数与几何";
const extraSymbols = [
    ["ncong","≇","不同构","Not isomorphic","非同构 不全等 not congruent"],
    ["nequiv","≢","不恒等","Not equivalent","不同余 不等价","not\\equiv"],
    ["nsim","≁","不相似","Not similar","不服从 非相似"],
    ["napprox","≉","不近似","Not approximately equal","不约等于","not\\approx"],
    ["nparallel","∦","不平行","Not parallel","非平行"],
    ["preceq","≼","偏序小于等于","Precedes or equals","半正定序 不后于"],
    ["succeq","≽","偏序大于等于","Succeeds or equals","半正定序 不先于"],
    ["lesssim","≲","小于或近似","Less than or similar","小于等于常数倍 估计 不超过"],
    ["gtrsim","≳","大于或近似","Greater than or similar","大于等于常数倍 估计"],
    ["triangleleft","◁","真正规子群","Proper normal subgroup","左三角 正规子群 正规子群于 左理想"],
    ["triangleright","▷","反向真正规子群","Reverse proper normal subgroup","右三角 右理想"],
    ["unlhd","⊴","正规子群","Normal subgroup","正规子群于 正规子群或相等 不变子群 理想 trianglelefteq"],
    ["unrhd","⊵","反向正规子群","Reverse normal subgroup","正规包含 trianglerighteq"],
    ["rtimes","⋊","右半直积","Right semidirect product","半直积 半直乘 群扩张"],
    ["ltimes","⋉","左半直积","Left semidirect product","半直积 半直乘"],
    ["nsupseteq","⊉","非超集","Not a superset","不包含 不是超集"],
    ["sqsubseteq","⊑","方形包含于","Square subset or equal","偏序 格论"],
    ["sqsupseteq","⊒","方形包含","Square superset or equal","偏序 格论"],
    ["sqcap","⊓","方交","Square cap","格论 下确界 meet"],
    ["sqcup","⊔","不交并","Disjoint union","无交并 方并 格论 上确界 join"],
    ["uplus","⊎","多重集并","Multiset union","不相交并 加号并"],
    ["amalg","⨿","余积","Coproduct","纤维余积 自由积 不交并"],
    ["oslash","⊘","圈除","Circled division","逐元素除法"],
    ["circledast","⊛","圈星","Circled asterisk","循环卷积"],
    ["boxtimes","⊠","方框乘","Box times","外张量积"],
    ["nvdash","⊬","不可推导","Not derivable","不能证明 语法不推出"],
    ["nvDash","⊭","不蕴涵","Does not entail","不满足 语义不推出"],
    ["longleftarrow","⟵","长左箭头","Long left arrow","长反向箭头"],
    ["longleftrightarrow","⟷","长双向箭头","Long bidirectional arrow","长左右箭头"],
    ["rightsquigarrow","⇝","波浪箭头","Squiggly arrow","波浪右箭头 导向"],
    ["rightharpoonup","⇀","弱收敛","Weak convergence","鱼叉箭头 半箭头 弱趋于"],
    ["aleph","ℵ","阿列夫","Aleph","基数 阿勒夫 可数无穷"],
    ["wp","℘","魏尔斯特拉斯函数","Weierstrass p","椭圆函数 花体p"],
    ["wedge","∧","楔积","Wedge","外积 外乘 楔乘 外代数 微分形式 exterior product"],
    ["vee","∨","析取符号","Vee","格上确界 并运算 join"],
    ["odot","⊙","圈点乘","Hadamard product","逐元素乘 哈达玛积 圈点"],
    ["ominus","⊖","圈减","Circled minus","直差 圆圈减号"],
    ["ast","∗","星号运算","Asterisk","卷积 convolution"],
    ["star","⋆","星形运算","Star","星积 Hodge 星算子"],
    ["bullet","∙","实心圆点","Bullet","黑点 大圆点"],
    ["diamond","⋄","菱形","Diamond","钻石"],
    ["dagger","†","剑号","Dagger","厄米共轭 匕首"],
    ["angle","∠","角","Angle","夹角 角度符号"],
    ["triangle","△","三角形","Triangle","三角符号 对称差"],
    ["square","□","空心方块","Square","证毕 方形 qed"],
    ["checkmark","✓","对勾","Check mark","勾号 正确"],
    ["mid","∣","整除","Divides","条件竖线 使得 竖杠"],
    ["nmid","∤","不整除","Does not divide","不能整除"],
    ["subset","⊂","子集符号","Subset","严格包含于 包含于"],
    ["supsetneq","⊋","真超集","Proper superset","真包含 严格包含"],
    ["prec","≺","先于","Precedes","偏序 严格小于"],
    ["succ","≻","后于","Succeeds","偏序 严格大于"],
    ["asymp","≍","同阶关系","Asymptotic order","渐近同阶 数量级"],
    ["triangleq","≜","定义等于","Defined as","定义为 定义号 三角等号"],
    ["hookrightarrow","↪","嵌入箭头","Injection","单射 嵌入 钩箭头"],
    ["twoheadrightarrow","↠","满射箭头","Surjection","双头箭头 满映射"],
    ["longrightarrow","⟶","长右箭头","Long right arrow","长箭头 趋向"],
    ["leftrightarrows","⇆","双向平行箭头","Opposing arrows","往返箭头"],
];
for (const [code,glyph,zh,en,,tex=code] of extraSymbols) {
    keyword(code,["\\"+tex+" "],zh+" "+glyph+" / "+en);
    snippets.at(-1).keepTrailingSpace=true;
}
for (const [code,zh,en] of [
    ["coprod","连余积","Indexed coproduct"],["bigsqcup","带指标不交并","Indexed disjoint union"],
    ["bigwedge","连楔积","Indexed wedge"],["bigvee","大析取","Indexed join"],
    ["bigoplus","带指标直和","Indexed direct sum"],["bigotimes","带指标张量积","Indexed tensor product"]
]) {
    keyword(code,["\\"+code+"_{",P(0,"i=1"),"}^{",P(1,"n"),"} ",P(2)],zh+" / "+en);
}
keyword("sgn",["\\operatorname{sgn}\\left(",P(0),"\\right)",P(1)],"符号函数 / Sign function");
keyword("lcm",["\\operatorname{lcm}\\left(",P(0,"a"),",",P(1,"b"),"\\right)",P(2)],"最小公倍数 / Least common multiple");
keyword("gcd",["\\gcd\\left(",P(0,"a"),",",P(1,"b"),"\\right)",P(2)],"最大公因数 / Greatest common divisor");

catalogGroup = "线性代数/同构与代数结构";
keyword("isoto",["\\overset{\\sim}{\\longrightarrow} "],"同构箭头 / Isomorphism arrow");
snippets.at(-1).keepTrailingSpace=true;
for (const [code,name,zh,en,terms,binary] of [
    ["hom","Hom","同态集","Homomorphisms","同态 同态映射 群同态 环同态 同态群 态射集 线性映射空间 morphism",true],
    ["end","End","自同态环","Endomorphisms","自同态 自映射 线性变换"],
    ["aut","Aut","自同构群","Automorphisms","自同构 自同构映射"],
    ["gal","Gal","伽罗瓦群","Galois group","伽罗华群 域扩张"],
    ["img","Im","映射的像","Image","像空间 值域 像集 range 列空间"],
    ["coker","coker","余核","Cokernel","余核空间 商空间"],
    ["ord","ord","元素的阶","Order","群元素阶 阶数"],
    ["charp","char","域的特征","Characteristic","环的特征 特征数 characteristic p"],
    ["spec","Spec","素谱","Prime spectrum","环谱 仿射概形"],
    ["gl","GL","一般线性群","General linear group","通用线性群 可逆矩阵群"],
    ["sl","SL","特殊线性群","Special linear group","行列式为一"],
    ["supp","supp","支撑集","Support","支集 支撑 函数支撑 分布支撑"],
    ["proj","proj","投影","Projection","正交投影 投影映射"],
    ["null","null","零空间","Null space","零化空间 nullspace"],
    ["cl","cl","闭包","Closure","拓扑闭包"],
    ["intr","int","内部","Interior","内点集 拓扑内部"],
    ["diam","diam","直径","Diameter","集合直径 度量空间"],
]){
    keyword(code,["\\operatorname{"+name+"}\\left(",P(0),...(binary?[",",P(1)]:[]),"\\right)",P(binary?2:1)],zh+" / "+en);
    snippets.at(-1).catalogTerms=terms;
}

// Search vocabulary belongs to this collection, independently of trigger rules.
const topics = {
    "线性代数/同构与代数结构": "cong ncong triangleleft triangleright unlhd unrhd rtimes ltimes amalg coprod",
    "微积分/分析与拓扑": "cl intr diam supp",
    "符号与运算/关系与运算": "nequiv nsim napprox nparallel preceq succeq lesssim gtrsim",
    "概率统计/概率分布": "~ xsim iid ndist bdist udist poisd expdist chi2 tdist fdist",
    "概率统计/统计量与概率": "ev var prob cov indep",
    "极限与箭头/趋于与收敛": "-> rxn conv lim limr liml liminf limsup",
    "极限与箭头/映射与推理": "=> <-> iff lto limpl upar downar mapsto fmap longleftarrow longleftrightarrow rightsquigarrow rightharpoonup hookrightarrow twoheadrightarrow longrightarrow",
    "微积分/积分": "int indint fint iint iintxy iiint iiintxyz oint oiint oiiint lineint",
    "微积分/向量分析": "grad divg curl lap nabla jac",
    "微积分/求和与级数": "sum prod series seq iseq",
    "线性代数/向量与线性映射": "vv avec unitv trans inv herm tr rank ker span dim diag inner img coker proj null",
    "符号与运算/初等函数": "sin cos tan arcsin arccos arctan cot sec csc sinh cosh tanh ln log exp logb min max sup inf",
    "符号与运算/集合与映射": "inn nin sub cup cap nsubset psub supset sups empty setminus bigcup bigcap NN RR ZZ CC QQ set nsupseteq sqsubseteq sqsupseteq sqcap sqcup uplus bigsqcup aleph",
    "符号与运算/逻辑与证明": "all exi and or neg nexi vdash models nvdash nvDash",
    "写作与排版/字体与文字": "roman mbf cal bb txt op",
};
const vocabulary = {
    ...Object.fromEntries(accents.map(([code,macro,,terms])=>[code,macro+" "+terms])),
    ell:"ℓ 手写l 花体l", arcsin:"sin逆函数 反正弦函数", arccos:"cos逆函数 反余弦函数", arctan:"tan逆函数 反正切函数",
    isoto:"同构箭头 同构映射 带波浪线箭头 同构到 iso arrow",
    ker:"核 核空间 映射的核 kernel", coprod:"连余积 大余积 ∐", bigsqcup:"大不交并 大方并 ⨆",
    ang:"avg 尖括号平均 系综平均 average", poisson:"anticomm 反对易子 anticommutator",
    equil:"⇌ 可逆箭头 化学平衡 可逆反应 双向反应 rightleftharpoons", hplanck:"ℏ hbar 普朗克常量",
    ...Object.fromEntries(extraSymbols.map(([code,glyph,zh,en,terms])=>[code,[glyph,zh,terms].join(" ")])),
    bigwedge:"⋀ 大楔积 连外积 大合取", bigvee:"⋁ 连析取", bigoplus:"⨁ 大直和", bigotimes:"⨂ 大张量积",
    gcd:"最大公约数 互质", lcm:"最小公倍数", sgn:"正负号 signum",
    matRxC:"自定义行数 列数 矩阵向量 列向量 行向量 mat3x1 mat1x3", pmatRxC:"行向量 列向量 pmat3x1 pmat1x3",
    ivec:"分式 斜除法 列向量 省略号 矩阵 逐项 算式 column indexed vector", rvec:"分式 斜除法 行向量 省略号 矩阵 逐项 算式",
    iseq:"省略号 逐项 算式 数列 sequence", seq:"省略号 逐项 数列 sequence",
    "->":"→ 单箭头 向右箭头 逼近 趋近 走向 趋向 趋于 接近 指向 收敛 极限 推出 导向 右箭头 approach tends to rightarrow limit converge",
    "=>":"⇒ 蕴涵 向右双箭头 双线右箭头 双线箭头 蕴含 推出 可得 因此 所以 推导 得出 充分条件 implies implication entails",
    "<->":"↔ 左右箭头 double arrow 双箭头 双向 等价 互推", iff:"⇔ 双线双向箭头 双向双箭头 等价于 等价箭头 双向蕴含 充要条件 互推 双向推出 等价",
    rxn:"⟶ 条件 箭头 条件趋于 依条件趋于 带条件趋于 趋近 逼近 依概率收敛 收敛于 依分布收敛 极限 箭头上标 带字箭头 箭头上加字 带标注箭头 箭头上写字 长箭头 条件反应 化学反应 reaction condition convergence tends to annotated arrow",
    conv:"收敛于 依概率收敛 依分布收敛 随机变量 趋于 带条件趋于 概率极限 convergence in probability distribution",
    lim:"逼近 趋于 趋近 取极限 x趋于无穷 趋于无穷 limit", limr:"从右侧趋于 右极限", liml:"从左侧趋于 左极限",
    "~=":"≈ 近似 近似等于 大约等于 逼近 approximation",
    "~":"∼ sim 波浪号 波浪线 分布 服从 满足分布 服从某分布 随机变量 服从分布 随机变量服从分布 随机变量满足分布 符合分布 概率分布 波浪号 相似 渐近等价 distributed as follows distribution tilde asymptotic equivalence",
    xsim:"~ 上方标注 上面写字 上标 标记 自定义 带条件 服从分布 随机变量 独立同分布 iid i.i.d. annotated distribution",
    iid:"服从分布 独立且同分布 独立同分布 随机变量 同分布 独立同分布抽样 i.i.d iid sample",
    ndist:"高斯 高斯分布 正态 Gaussian normal", bdist:"二项 Bernoulli trials", poisd:"泊松 Poisson",
    ev:"数学期望 平均值 均值 expectation mean", var:"方差 variance", sd:"标准差 standard deviation",
    prob:"概率 事件 几率 probability", cprob:"给定条件 概率 conditional probability",
    sp:"指数 次方 幂 上标 ^ power exponent", sb:"脚标 下标 索引 _ index subscript",
    sr:"二次方 平方 ²", cb:"三次方 立方 ³", sqrt:"√ genhao 开根号 开平方 根式", root:"开方 开根号 根式",
    dd:"对谁求导 对x求导 求导数 导函数 qiudao 导数 求导 微分 一阶导数 常微分 derivative", pd:"对x求偏导 一阶偏导 偏导 求偏导 偏微分 ∂", part:"∂ 偏导符号 partial",
    int:"∫ 上下限 定积分 integral jifen", indint:"∫ 无上下限 原函数 积分 indefinite", iint:"∬ surfaceint 曲面积分 二重 面积分 surface integral", iiint:"∭ 三重 体积分",
    grad:"梯度 ∇ 向量微分 nabla del gradient tidu", divg:"散度 ∇ 点乘 nabla divergence", curl:"旋度 ∇ 叉乘 nabla", lap:"拉普拉斯算子 拉氏算符 Δ delta laplacian",
    inn:"∈ 元素 属于 是集合的元素 属于集合", nin:"∉ 不属于", cup:"∪ 并集", cap:"∩ 交集", sub:"⊆ 包含于 子集 包含于或等于", empty:"∅ 空集 空集合 空心集 空集合斜杠",
    therefore:"∴ 所以 故", because:"∵ 因为",
    mapsto:"↦ 映射到 映到 对应到 带竖线箭头", lto:"← 向左", upar:"↑ 上升", downar:"↓ 下降", nabla:"∇ 梯度 劈形算符 倒三角 倒三角形 倒置三角形 哈密顿算子 纳布拉 算子 del",
    NN:"ℕ 自然数", RR:"ℝ 实数", ZZ:"ℤ 整数", CC:"ℂ 复数", QQ:"ℚ 有理数",
    "+-":"± 正负", "-+":"∓ 负正", divsign:"÷ 除以 除法", perp:"⊥ 正交", para:"∥ 平行", equiv:"≡ 恒等 同余 恒等于 三条横线 三横 三道杠 三个横杠 三个横线 三个等号", prop:"∝ 成正比",
    "!=":"≠ 不等于", "<=":"≤ 小于号下面横线 小于或等于 小于等于 不大于 至多", ">=":"≥ 大于号下面横线 大于或等于 大于等于 不小于 至少",
    "**":"· ⋅ 中间一个点 点乘 内积 点积 乘法 dot product", xx:"× 直积 笛卡儿积 直乘 乘法 向量积 叉积 cross product",
    oo:"∞ 无穷大 无限 正无穷 横着的八 横着的8 躺着的8 横八 横过来8 横过来八 横着8 横着八 躺着8 无穷远 infinity wuqiong",
    sum:"∑ Σ σ sigma 大sigma 大Σ 大σ 西格玛 大西格玛 西格马 大西格马 求和符号 求和号 求和 求和公式 累加 求总和 加总 连加 summation bigsigma qiuhe",
    prod:"∏ Π π pi 大pi 大派 大π 大Π 派 求积符号 求积号 连乘号 求积 连乘 累乘 连乘积 乘积 product bigpi qiuji liancheng",
    det:"行列式 矩阵求det 矩阵行列式 矩阵的行列式 求行列式 行列式符号 determinant hanglieshi",
    vv:"向量 矢量 加粗 黑体 粗体向量 bold vector xiangliang", unitv:"单位向量 单位矢量 基向量", inner:"向量内积 数量积 点乘 dot", abs:"card 集合基数 cardinality 绝对值 模长 大小 absolute value", norm:"范数 长度 双竖线 两个竖线 两条竖线 双竖杠 双模",
    mk:"行内数学 内联 行间文字 inline math", dm:"块级公式 行间公式 独立公式 display math",
    alignN:"多行 对齐 等号 方程组 aligned", casesN:"分段函数 分类讨论 大括号 cases",
    matN:"方阵 方括号 矩阵 bmatrix", pmatN:"圆括号 方阵 pmatrix", detN:"行列式 determinant vmatrix",
    series:"无穷求和 无限求和 级数求和 sigma级数", binom:"组合数 二项式系数 从n选k n选k choose combination",
    all:"∀ 任给 任意的 所有 对所有 对任意 对于任意 全称量词 倒A 倒过来A 倒着A 倒置A 翻转A 任取 forall",
    exi:"∃ 存在量词 至少一个 存在一个 反E 反过来E 镜像E 倒着E 存在性 exists", nexi:"∄ 不存在 没有",
    and:"逻辑与 ∧ 且 并且 同时 合取 与门 逻辑且", or:"逻辑或 ∨ 或 或者 析取 逻辑或", neg:"¬ 否定 取反 非",
    ll:"≪ 远小于 远远小于 <<", gg:"≫ 远大于 远远大于 >>", cong:"≅ 同构 同构于 同构符号 等号上波浪线 等号上面波浪线 上面波浪下面等号 上面波浪线下面等号 波浪线下面等号 波浪等号 群同构 环同构 线性同构 全等 全等于 iso isomorphism isomorphic congruence tonggou", simeq:"≃ 近似 相似 同伦等价 homotopy equivalence",
    psub:"⊊ 真子集 严格包含于 真包含于", sups:"⊃ 严格包含 真包含 超集符号", supset:"⊇ 包含 超集 包含或等于", nsubset:"⊈ 不包含于",
    setminus:"∖ 差集 去掉 集合减法", bigcup:"⋃ 大并集 并起来 广义并", bigcap:"⋂ 大交集 广义交",
    set:"大括号 花括号 集合括号 左右大括号", setb:"集合描述法 满足条件 使得 竖线",
    lr:"小括号 圆括号 长括号 左右括号 自动大小 自适应括号", lrb:"中括号 方括号 方框括号",
    ceil:"⌈ ⌉ 上取整 向上取整 天花板", floor:"⌊ ⌋ 下取整 向下取整 地板 高斯括号",
    circ:"∘ 小圆圈 函数复合", oplus:"⊕ 圆圈里面一个加号 圆圈加号 加号外面一个圈 圈里加号 圈加 直和 异或", otimes:"⊗ 圆圈乘号 圈里叉 圈叉乘 圈乘 圈叉 张量积 克罗内克积",
    dots:"… ... 三个点 三点 横省略号", dotsc:"⋯ 中间三个点 水平省略号", vellipsis:"⋮ 竖省略号 竖着三个点", dellipsis:"⋱ 对角省略号 斜着三个点",
    bar:"上划线 顶上横线 上面横线 上面加横线 一横 平均值 共轭", hat:"帽子 戴帽 上面帽 上面加帽 估计量", avec:"向量箭头 上面箭头 上面加箭头 矢量 箭头向量",
    dt:"上面加点 头上一点 时间导数", ddot:"上面两点 二阶时间导数", overset:"上面写字 正上方 标注", underset:"下面写字 正下方 标注",
    underbrace:"下面大括号 下括号 注释", overbrace:"上面大括号 上括号 注释", box:"框起来 加框 方框",
    cal:"花体 手写体 书法体", bb:"双线体 空心字母 黑板体", mbf:"粗体 加粗 黑体", roman:"直立体 正体", txt:"公式里写字 文字 中文 文本",
    trans:"转置 矩阵转置 转置矩阵 上标T transpose zhuanzhi", inv:"逆矩阵 矩阵求逆 求逆 负一次方 inverse",
    herm:"共轭转置 厄米共轭 伴随 dagger", rank:"矩阵的秩 求秩 矩阵秩", tr:"矩阵的迹 求迹 对角线之和 trace",
    idmat:"单位矩阵 单位阵 identity", diagmat:"对角阵 对角矩阵", jac:"雅各比 雅可比 雅克比 jacobian",
    dd2:"二阶导 二次求导 二阶导数", pd2:"二阶偏导 二次偏导", mpd:"混合求导 交叉偏导", dif:"微分d 直立d 正体d dx",
    oint:"∮ 环路积分 围道积分 闭合曲线积分 带圈积分", oiint:"∯ 闭合曲面积分", oiiint:"∰ 闭合体积分",
    lineint:"曲线积分 路径积分 线积分", limsup:"上极限", liminf:"下极限", sup:"最小上界 上确界", inf:"最大下界 下确界",
    cev:"条件期望 条件均值", cov:"协方差 covariance", corr:"相关系数 correlation", indep:"独立 相互独立 双垂直 互相独立", ind:"指示函数 指标函数 示性函数 indicator",
    chi2:"卡方 卡方分布 chi square", udist:"均匀分布 uniform", expdist:"指数分布 exponential",
    quad:"空格 间隔 留白", qquad:"空格 加宽 留白", thinspace:"薄空格 小空格 微小间距",
};
const symbols = {
    alpha:"α",beta:"β",gamma:"γ",delta:"δ",epsilon:"ϵ",varepsilon:"ε",zeta:"ζ",eta:"η",theta:"θ",vartheta:"ϑ",
    iota:"ι",kappa:"κ",varkappa:"ϰ",lambda:"λ",mu:"μ",nu:"ν",xi:"ξ",pi:"π",varpi:"ϖ",rho:"ρ",varrho:"ϱ",
    sigma:"σ",varsigma:"ς",tau:"τ",upsilon:"υ",phi:"ϕ",varphi:"φ",chi:"χ",psi:"ψ",omega:"ω",
    Gamma:"Γ",Delta:"Δ",Theta:"Θ",Lambda:"Λ",Xi:"Ξ",Pi:"Π",Sigma:"Σ",Upsilon:"Υ",Phi:"Φ",Psi:"Ψ",Omega:"Ω",
};
const readings = {
    alpha:"阿尔发 阿法", beta:"贝他 贝塔", gamma:"伽玛 伽马", delta:"德尔塔 戴尔塔 德塔",
    epsilon:"埃普西隆 伊普西龙 艾普西龙 艾普西隆", theta:"西塔 希塔 塞塔 西达", lambda:"拉姆达 兰姆达 兰布达 拉姆德",
    mu:"缪 谬 米尤 miu", pi:"派 拍", rho:"柔 肉 罗", sigma:"西格玛 西格马 西格麻 希格玛",
    phi:"斐 菲 法伊 fai", psi:"普西 普赛 赛", omega:"欧米伽 欧米茄 欧姆 欧米嘎", xi:"克西 克赛", chi:"卡方 卡伊",
};
// Closely related entries are a discovery aid, never additional triggers.
const families = [
    "wt til utl ~", "wh hat wck ck", "mac bar under", "dt ddot tdot qdot", "ac grv brv ring",
    "ora avec ola olr", "ura ula ulr", "olh orh", "og ug ols uls", "obk ubk overbrace underbrace", "can bcan xcan",
    "cong isoto ncong hom", "hom end aut gal", "ker img coker null", "ord charp spec",
    "triangleleft unlhd triangleright unrhd", "rtimes ltimes otimes", "prec preceq succ succeq", "lesssim gtrsim ~=",
    "sqcup bigsqcup uplus amalg", "sqcap sqcup sqsubseteq sqsupseteq", "supset nsupseteq supsetneq sups",
    "vdash nvdash models nvDash", "cl intr diam", "equiv nequiv cong", "~ nsim simeq", "para nparallel", "~= napprox",
    "longleftarrow longrightarrow longleftrightarrow", "rightharpoonup conv rightsquigarrow",
    "wedge bigwedge xx otimes outer", "vee bigvee or", "wedge and vee", "odot otimes oplus ominus",
    "bigotimes otimes bigoplus oplus", "ast star bullet diamond", "angle triangle square", "dagger herm",
    "mid nmid gcd lcm", "subset sub psub nsubset", "supsetneq supset", "prec succ ll gg",
    "triangleq equiv assign", "hookrightarrow twoheadrightarrow mapsto", "longrightarrow -> rxn", "leftrightarrows equil",
    "log exp ln logb logtwo", "pnorm norm inner", "lim liminf limsup conv", "sum prod series", "sum ;S ;s", "prod ;P ;p", "prod ** xx",
    "<= >= != ~=", "ll gg <= >=", "equiv cong ~= simeq", "perp para ang", "inner ** xx outer", "inv trans herm",
    ...Object.keys(symbols).filter(n=>n===n.toLowerCase() && !n.startsWith("var"))
        .map(n=>greek.filter(([,tex])=>tex.trim().slice(1).replace(/^var/,"").toLowerCase()===n)
            .map(([code])=>code).join(" ")),
    "seq iseq dots dotsc", "dots dotsc vellipsis dellipsis",
    "ivec rvec pivec prvec", "matRxC ivec rvec", "pmatRxC pivec prvec", "matN matRxC ellmat matk matmn", "pmatN pmatRxC pellmat pmatk pmatmn",
    "matk matmn ellmat detk", "diagmat idmat pdiagmat pidmat", "det detN detk", "detN detk ellmat", "det tr rank inv", ";s ;S sum ;;s", ";p ;P prod ;;p", "nabla grad divg curl lap",
    "seq rvec ivec ellmat", "// mfrac divsign ivec", "~ xsim iid ndist", "rxn conv -> =>", "lim liml limr rxn",
    "ndist bdist udist poisd expdist", "ev var sd cov", "prob cprob cev ev",
    "grad divg curl lap", "dd pd dd2 pd2", "int indint fint iint", "iint iiint iintxy iiintxyz",
    "sqrt root sp sr", "sp sb sr cb", "vv avec unitv", "abs norm ang",
    "all exi nexi", "and or neg iff", "inn nin sub psub", "cup cap bigcup bigcap", "empty set setb setminus",
    "lr lrb set ang", "ceil floor", "hat bar avec dt ddot", "overset underset overbrace underbrace", "bb cal mbf roman txt",
    "trans inv herm rank tr", "dd dif diff ddn", "pd part pdiff mpd pdn", "int oint oiint oiiint", "sup inf limsup liminf",
    "cov corr indep", "cprob cev prob", "sum series lim", "** xx otimes", "oo lim series", ";D ;d lap", ";m ev", ";s sd var",
    "gl sl det", "amalg coprod prod",
    // Neighbours answer a different question: inverse, companion, or next step.
    "+- -+", "sin arcsin cos tan", "cos arccos sin tan", "tan arctan cot", "sec csc cot",
    "sinh cosh tanh", "sin sinh", "cos cosh", "tan tanh", "min max argmin argmax", "sup max inf min",
    "upar downar", "<-> iff limpl =>", "lto longrightarrow ->", "fmap mapsto compose restr", "compose circ",
    "NN ZZ QQ", "QQ RR CC", "CC real imag", "real imag arg",
    "aleph NN empty", "pmod mod equiv", "therefore because =>", "top bot neg", "ind prob ev", "binom bdist prob",
    "mse var ev", "chi2 tdist fdist", "chi2 ndist", "sgn abs", "asymp ~= simeq", "prop ~=",
    "bigO smallo bigTheta bigOmega", "bigOmega smallomega bigTheta", "entropy mutinfo kl", "entropy logtwo",
    "recur bigO", "graphdef mapsto", "softmax exp sum", "proj inner norm", "span dim rank", "diag diagmat tr",
    "bra ket braket matelem", "braket inner outer", "comm poisson", "fder pd diff", "cpd pd mpd", "evald eval dd",
    "lineint vlineint circulation", "circulation flux cflux", "dvec vlineint flux", "fourier laplace", "kdelta ddelta levicivita tensor",
    "jac grad det", "unit qty sci", "deg cel unit", "angstrom unit", "ion isotope equil", "thinspace negthinspace thickspace",
    "op roman txt", "box overbrace underbrace", "x1 x12 sb", "alignN afN", "supp cl intr", "oslash otimes bigotimes",
    "boxtimes otimes circledast", "hplanck bra ket", "alignN chainN gatherN casesN", "mk dm alignN", "quad qquad thinspace medspace",
].map(family=>family.split(" "));
const byTopic = new Map(Object.entries(topics).flatMap(([topic, codes]) => codes.split(" ").map(code => [code,topic])));
for (const item of snippets) {
    const code = item.description.split(" | ")[0];
    const key = code;
    if (operators.some(([trigger])=>trigger===code)) item.keepTrailingSpace = true;
    item.catalogRelated = families.filter(f=>f.includes(key)).flat().filter(other=>other!==key).join(" ");
    item.indexedSeries = /^(?:i?seq|p?(?:ivec|rvec|matk|matmn|diagmat)|detk)$/.test(code);
    item.catalogGroup = byTopic.get(code) || item.catalogGroup;
    item.catalogTerms = vocabulary[code] || item.catalogTerms || "";
    if (item.indexedSeries) item.catalogTerms += " 通式 自动填充 下标联动 index pattern";
    if (code.startsWith(";") && typeof item.replacement === "string") {
        const name = item.replacement.trim().slice(1);
        const base = name.replace(/^var/,"").toLowerCase();
        const prefix = code.startsWith(";;") ? "变体" : /^[A-Z]/.test(name) ? "大写" : "小写";
        const names = [base,...(readings[base] || "").split(" ").filter(Boolean)];
        const shortPrefix = !code.startsWith(";;") && name!=="Sigma" && name!=="Pi";
        item.catalogTerms = [symbols[name],...(code.startsWith(";;")?[]:names),...names.map(n=>prefix+n),...(shortPrefix?names.map(n=>prefix[0]+n):[])].join(" ");
        if (name==="pi") item.catalogTerms += " 圆周率 小π";
        if (name==="Delta") item.catalogTerms += " 三角形 正三角 增量 变化量";
        if (name==="sigma") item.catalogTerms += " 标准差符号";
        if (name==="mu") item.catalogTerms += " 均值符号 微米";
    }
    if (shortCodes.has(code)) {
        const short=shortCodes.get(code);
        item.description=short+item.description.slice(code.length);
        item.catalogTerms+=" "+code+" "+short;
    }
    item.catalogRelated=item.catalogRelated.split(" ").map(name=>shortCodes.get(name)||name).join(" ");
    if (code === "~") {
        item.keepTrailingSpace = true;
    }
}
// Discovery cues describe shape, reading and use. They never register triggers.
const cues = {
    "-+":"上减下加 负正 先减后加", "+-":"上加下减 先加后减 正负误差 加减号",
    "!=":"等号斜杠 等号划掉 等号划一道 不相等", "**":"乘法中点 小圆点 标量积 乘号小点",
    "<=":"小于带横 小于下横 小于号底线 不超过", ">=":"大于带横 大于下横 大于号底线 不低于",
    "~=":"双波浪 两条波浪线 两道波浪 差不多相等", gsim:"大于下波浪", lsim:"小于下波浪",
    napprox:"双波浪斜杠 波浪划掉", nequiv:"三横斜杠 三横划掉", npar:"双竖斜杠 平行划掉",
    nsim:"波浪斜杠 单波浪划掉 波浪线加斜线", preq:"弯小于等于 小于弧线下横", sueq:"弯大于等于 大于弧线下横",
    "->":"从左往右 指向右 单线右箭头 映射箭头 趋近于",
    conv:"随机变量 按概率 按分布 弱收敛 概率趋近 依概率趋于", lim:"趋近无限大 n趋于无穷 走到无穷 n趋向正无穷",
    liminf:"极限下横 极限下划线 尾部下确界", limsup:"极限上横 极限上划线 尾部上确界",
    liml:"负方向 左侧靠近 左边逼近 左边趋近 减号极限", limr:"正方向 右侧靠近 右边逼近 右边趋近 加号极限",
    rxn:"箭头填字 箭头标条件 箭头上写东西 右箭头上方文字 箭头顶上 标注箭头",
    "<->":"两头箭头 两端箭头 左右互指 双向单线", "=>":"两条线向右 推理箭头 蕴含关系",
    downar:"向下指 ↓ 下降箭头 递减趋向", upar:"向上指 ↑ 上升箭头 递增趋向",
    fmap:"定义域 到达域 值域 函数从A到B A到B映射 f:A", harp:"半个右箭头 单边箭头 半箭头 单向鱼叉",
    hook:"右箭头左钩 钩子箭头 包含映射 单射箭头", iff:"两头双线 两头双线箭头 双线两头箭头 互相推出 左右推出 双向等价 充分必要",
    larr:"长单向箭头 右长箭头 拉长右箭头", limpl:"⇐ 双线左箭头 向左双线箭头 向左推出 必要条件",
    llarr:"向左长箭头 加长左箭头", llr:"左右长箭头 两头长箭头", lto:"向左指 单线左箭头",
    mapsto:"箭头左端竖线 左竖右箭头 元素对应 箭头起点一竖", squig:"曲线箭头 弯曲箭头 弯弯曲曲箭头 弯箭头 波形箭头",
    surj:"双尖头 向右两尖 右双头箭头 两头朝右 两个箭头尖 右边双箭头 双箭头头",
    ";;e":"反3 反写三 手写反向3 卷曲epsilon", ";;f":"卷曲斐 弯曲phi 开口圆穿竖 圆中竖",
    ";;k":"花体卡帕 弯曲k", ";;p":"欧米伽带帽 弯曲派", ";;q":"卷曲西塔 手写theta",
    ";;r":"p带尾巴 弯尾rho", ";;s":"最后西格玛 词末sigma 末尾西格马",
    ";a":"显著性水平 第一类错误 透明度 角度alpha", ";b":"回归系数 第二类错误 速度比",
    ";c":"卡方字母 交叉x 卡方希腊字母", ";d":"微小变化量 小增量 微扰 狄拉克字母",
    ";D":"两值之差 物理量之差 差值 改变量 大写三角 变化量三角 有限差分", ";e":"误差 极小量 任意小正数 精度 介电常数",
    ";f":"圆穿竖 圆中竖 圆圈中竖 相位角 欧拉函数", ";F":"标准正态分布函数 磁通量 大写圆圈中竖",
    ";g":"洛伦兹因子 光子 伽马射线", ";G":"直角字母 阶乘推广 伽马函数 大写直角",
    ";h":"效率 黏度 粘度 学习率", ";i":"希腊i 小写i", ";k":"曲率 热导率 条件数",
    ";l":"特征值 特征根 波长 泊松参数 乘子 拉格朗日乘数", ";L":"大写倒V 屋顶字母 宇宙常数",
    ";m":"总体均值 正态分布均值 正态均值 期望字母 摩擦系数 微前缀", ";n":"自由度 频率 小写v 中微子",
    ";p":"圆周长直径比 周长除直径 圆周率常数", ";P":"门框 两腿上横 大写门形",
    ";q":"圆圈中横 椭圆中横 角度参数 未知参数", ";Q":"大写椭圆中横 大写圆圈中横",
    ";r":"密度 相关系数字母 电阻率 像p", ";s":"总体标准差 正态标准差 应力",
    ";S":"求和字母 协方差矩阵 大写求和", ";t":"时间常数 力矩 剪应力",
    ";u":"希腊u 小写u", ";U":"大写Y 希腊Y", ";w":"角频率 角速度 角速率 小写w",
    ";W":"欧姆 欧姆单位 电阻单位 样本空间 马蹄形", ";x":"三道弯 弯曲三横",
    ";X":"分开三横 大写三横 三条横线字母", ";y":"波函数 量子态 三叉戟", ";Y":"大写三叉戟 大写波函数",
    ";z":"黎曼函数 黎曼猜想 阻尼比",
    "~":"遵循分布 服从于 单波浪 随机变量分布", bdist:"独立试验 成功次数 抛硬币 正面次数 n次试验 伯努利和",
    chi2:"标准正态平方和 自由度 卡方检验", expdist:"等待时间 事件间隔 无记忆性 寿命",
    fdist:"样本方差比 方差分析 卡方比", iid:"独立且分布相同 同分布独立 每次抽样相同",
    ndist:"钟形曲线 钟形分布 正态曲线 高斯钟形 正态密度", poisd:"单位时间 事件次数 稀有事件 事件计数 到达次数",
    tdist:"小样本 均值检验 学生分布 student", udist:"等可能 均匀抽取 区间等概率 一样可能 矩形分布",
    xsim:"波浪上写字 波浪带字 波浪标注 分布上方写字",
    argmax:"最大值对应参数 使函数最大 最大的x 最优解 极大点", argmin:"最小值对应参数 使函数最小 损失最小 目标函数最小 极小点 最优自变量",
    cev:"已知Y 条件下均值 给定Y求X平均", corr:"相关程度 线性相关 标准化协方差 皮尔逊",
    cov:"一起变化 共同变化 两变量协同 二阶混合中心矩", cprob:"已知发生 已知B求A 给定事件 前提下概率 概率中间竖线",
    ev:"随机变量平均 理论平均 概率加权平均 总体平均", ind:"条件成立为1 否则0 取值01 0或1 零一函数 真假函数 事件指示",
    indep:"互不影响 随机变量无关 独立于 双垂直符号", mse:"预测误差 平方平均 平均平方误差 均方损失",
    prob:"发生可能性 事件发生 P括号", sd:"方差开根 方差平方根 方差开平方", var:"偏离均值 平方偏差 二阶中心矩 离散程度 平方期望",
    abs:"单竖包住 两边单竖 两边一竖 数两边竖 单竖杠 取模 去掉正负 正数距离", ang:"一对尖括号 两头尖 左右尖括号 平均括号",
    arg:"复数角度 相位 相角", binom:"上下两数 无分数线 没有横线 排列组合 选取方法 杨辉三角",
    box:"套框 结果加框 方框包住 圈个框 突出答案", ceil:"上角下开口 上半截括号 上有角下面没角 上方有角 向上舍入 只留上边",
    floor:"下角上开口 下半截括号 下方有角 向下舍入 只留下面 去小数",
    eval:"积分右竖 右边竖线 上下限代入 牛顿莱布尼茨 原函数求差", imag:"取虚部 复数虚数部分",
    lr:"随高度 圆括号变大 分数外面括号 成对圆括号", lrb:"随高度 成对方括号 方括号变大",
    norm:"两边双竖 左右双线 两边两条竖线 向量长度 向量模", obr:"上花括号 分组说明 上括号解释",
    ubr:"下花括号 分组说明 下括号解释", oset:"正上方放符号 上面叠字 头顶注释",
    uset:"下方注释 正下方加字 下方叠字", real:"取实部 复数实数部分", under:"下划线 下面划线 底部横线",
    unit:"单位正体 单位不斜 计量单位",
    acos:"余弦求角 cos反函数", asin:"正弦求角 sin反函数", atan:"正切求角 tan反函数",
    cos:"邻边斜边比 邻边除斜边", cosh:"双曲余弦 悬链线", cot:"正切倒数 邻边对边比",
    csc:"正弦倒数 斜边除对边", exp:"e的幂 自然指数 指数函数 e次方", inf:"最大下界 下界最大",
    ln:"以e为底 自然底数", log:"取对数 对数函数", logb:"常用对数 自然对数 十进制对数 十进制 以10为底 lg 指定底数 自定义底 对数底数 换底",
    max:"最大数 选最大 取最大", min:"最小数 选最小 取最小", sec:"余弦倒数 斜边除邻边",
    sin:"对边斜边比 对边除斜边", sinh:"双曲正弦", sup:"上界最小", tan:"对边比邻边 对边邻边比 对边除邻边",
    tanh:"双曲激活 双曲正切 激活函数",
    aleph:"无限集合大小 无穷基数", bcap:"多个集合交 连交 任意交", bcup:"多个集合并 连并 任意并 合起来",
    bsqu:"方并下标 大方形并", cap:"共有部分 重叠部分 同时发生 公共元素 倒U", cup:"集合合并 或者发生 至少一个发生 U形",
    CC:"双线C 空心C 复数域", NN:"空心N 双线N 正整数集", QQ:"分数集合 分数组成 比值 有理数域 空心Q",
    RR:"空心R 空心大写R 双线R 实数域 实数集", ZZ:"空心Z 双线Z 黑板粗体Z 整数环",
    compose:"先g后f 先算g再算f 嵌套函数", empty:"没有元素 什么都没有 啥都没有 没有东西 空无一物 空的集合",
    inn:"是其中元素 元素在集合里 属于号", nin:"不是元素 不在集合里面 属于斜杠",
    nsub:"不是子集 子集划掉", nsup:"不完全包含 超集划掉", pmod:"同余后括号 模几 模数括号",
    pnorm:"范数下标 范数右下p lp范数 p范数", psub:"子集不相等 包含于但不等于 子集下不等号",
    restr:"限制定义域 只在集合 函数限制到", set:"集合外面 成对花括号", setb:"集合中间竖线 集合条件 集合构造",
    setm:"集合去掉 扣掉 剔除 相对补集 反斜线", sqcap:"倒方形U 倒方U 方形交", sqcup:"方形并 方U 无重叠合并",
    sqsub:"方形子集下横", sqsup:"方形超集下加横 超集下横", sub:"横躺U下横 子集下横 包含等于",
    sups:"开口向左 反子集 横躺U向左", supset:"超集下加横 超集下横 反向包含等于", uplus:"并集加号 U中加",
    afN:"alignfree alignfreeN 自由指定对齐点 手动对齐位置 自选对齐点 每行对齐位置", alignN:"多行等号对齐 等号排一列 方程联立 上下对齐",
    casesN:"左花括号 多行条件 分情况 只有左括号 分段表达式", chainN:"下一行等号 连等式 连等推导 等式换行",
    gatherN:"多行各自居中 多个公式居中 不对齐",
    all:"无论哪个 不管取哪个 对一切 随便取", and:"倒V 尖朝上 并且成立", or:"正V 逻辑V 任一成立",
    bec:"上两点下一点 倒三角三点 理由", thus:"上一点下两点 正三角三点 结论",
    bot:"⊥ 倒T 假命题 矛盾", top:"⊤ 正T 真命题 恒真", exi:"能找到 至少有一个 反写E",
    models:"⊨ 左竖右双横 语义推出 满足关系", neg:"逻辑非 拐角 非命题", nexi:"反E划掉 存在斜杠 找不到",
    nmod:"语义推不出 不满足关系", nvd:"无法证明 公理推不出", vdash:"⊢ 竖向右横 左竖右横 一竖一横 公理推导 可证",
    amalg:"两个U 粘在一起 双U 粘合", aut:"自身同构 自己到自己同构", charp:"域特征 1相加为零",
    cong:"上波浪下等号 波浪线加等号", coprod:"倒乘积 倒大派 大余直和", end:"自身同态 自己到自己同态",
    gal:"域扩张自同构群", gl:"所有可逆矩阵 可逆线性变换群", hom:"所有同态 A到B同态 A到B映射集 同态空间",
    isoto:"箭头上波浪线 波浪标记箭头", ltimes:"左竖叉 叉左竖", rtimes:"右竖叉 叉右竖",
    ncong:"同构斜杠 全等划掉", ord:"幂回单位元 几次方单位元", sl:"行列式等于1 矩阵群",
    spec:"素理想集合", tnl:"左指空心三角 左三角", tnr:"右指空心三角 右三角",
    unlhd:"左三角下横", unrhd:"右三角下横",
    angl:"两射线夹角 角的标记", ast:"米字星 键盘星号", asymp:"相同数量级 渐近可比",
    bopl:"多空间直和 连直和", bten:"多个张量积 连张量积", bul:"实心黑圆 黑点项目",
    bvee:"大逻辑或 大V", bwd:"多个外积 大倒V", bxt:"方框叉 方框乘号", cast:"圈中星 星号套圈",
    check:"打勾 勾选", dag:"十字架 上标十字", defeq:"等号上三角 三角下等号 定义成",
    dia:"空心菱形 旋转方框", gcd:"共同因子 最大公因子 公约数", lcm:"共同倍数 最小正公倍数",
    lra:"反向平行箭头 两根反向箭头 一来一回 两箭头相反 方向相反", mid:"能被整除 除尽 单竖线", nmid:"竖线斜杠 整除划掉",
    odot:"圆心点 圈中点 圈里黑点 点套圈", ominus:"圈中横 圈内横杠 减号套圈 圈中减", oslash:"圈中斜杠 除法套圈",
    prec:"弯小于 左尖弧形", succ:"弯大于 右尖弧形", psup:"包含但不等于 超集下不等号",
    sgn:"正负判断 正一负一 取符号", square:"证明结束 证毕框 小方框", star:"五角星",
    subs:"向右开口 扁U 横躺U向右", tri:"空心正三角 朝上三角", vee:"格并 取并",
    wd:"微分形式相乘 反对称积", wp:"花体p 手写p",
    angstrom:"Å A上圆圈 原子长度单位", cel:"℃ celsius 温度 圆圈C 度C", deg:"° 右上小圆 角度单位",
    equil:"反应双向箭头 两个半箭头 化学可逆", ion:"元素电荷 右上正负 带电",
    isotope:"元素左上下 质量数 原子序数", qty:"数字带单位 物理量 数字单位间距", sci:"乘十次方 10的幂 十进制指数",
    assign:"变量赋值 算法左箭头 给变量值", bigO:"算法复杂度 时间复杂度 空间复杂度 上限",
    bigOmega:"复杂度下限 最低增长", bigTheta:"复杂度上下界相同 精确增长",
    entropy:"信息不确定性 香农 信息量", graphdef:"图论 点边集合 顶点边 G=(V,E)",
    kl:"分布差异 相对熵 分布距离", logtwo:"二进制对数 二为底 log2", mod:"取余数 除法余数 求余",
    mutinfo:"共享信息 信息共享 变量依赖", recur:"分治算法 递归式 主定理 T(n)",
    smallo:"高阶无穷小 增长更慢", smallomega:"增长严格更快 低阶无穷小", softmax:"分数归一化 分类概率 指数归一化",
    avec:"字母顶箭头 头顶右箭头 上向右箭头", coker:"陪域除以像 商掉像", diag:"diag括号 对角算子",
    dim:"基向量个数 基底大小 空间维数", herm:"转置后共轭 共轭再转置",
    img:"输出集合 所有输出", inner:"向量点积 两向量乘积 标量积", inv:"右上负一 矩阵负一次",
    ker:"映到零 被映成0 零原像", null:"齐次解空间 Ax=0 零解空间", proj:"投到子空间 分量投影",
    rank:"无关列数 独立行数 最大线性无关组", span:"线性组合 张成空间 生成空间",
    tr:"对角元素求和 主对角相加 斜对角和", trans:"行列互换 行变列 横竖对调 矩阵右上T",
    unitv:"长度为1 归一化向量 方向单位", vv:"字母加粗向量 黑体向量",
    bar:"顶横 上短横 短横 字母上横 x上横 样本均值", cb:"三次幂 立方幂", sr:"二次幂 自乘",
    dt:"顶一点 字母上点 x上点", ddot:"顶两点 字母上两点", hat:"字母上帽 小帽子 尖帽",
    sb:"右下角 底下小字", sp:"右上角 上面小字", x1:"字母后数字 数字自动下沉", x12:"多位数字 右下连续数字",
    bb:"空心体 双线字母", cal:"手写字母 弯曲字体 弯弯手写", mbf:"公式加粗 公式字变粗 变粗", op:"自定义函数名 正体算子",
    roman:"字母不斜 不倾斜 直立字母 取消斜体", txt:"数学模式插文字 公式里中文 一段文字",
    bra:"左尖右竖", ket:"左竖右尖", braket:"尖括号中竖 两尖中竖 态重叠", cflux:"封闭面 穿过闭合面 高斯定理",
    circulation:"闭合路径做功 环路做功", comm:"AB减BA AB-BA 不对易", ddel:"单位冲激 脉冲函数 点源",
    dvec:"位移微元 路径微元 dr", fder:"对函数求导 变分微商", flux:"穿过曲面 场穿过面积",
    fourier:"时域频域 频谱分析 傅立叶", kd:"下标相同 相同为1 离散单位 相等为1", laplace:"时域s域 复频域 拉氏变换",
    levicivita:"三下标 反对称 全反对称张量 置换符号", matelem:"量子态夹算符 夹心算符",
    outer:"右矢左矢 ketbra", poisson:"哈密顿力学 正则变量花括号", tensor:"同时上下标 混合上下指标",
    vlineint:"向量场沿曲线 路径做功",
    circ:"小空心圆 空心小圆点 复合运算符", ddots:"斜排省略号 斜省略号 左上右下三点 斜三点", div:"横线上下两点 上下点 除法符号",
    dots:"底部三点 靠下三点", dotsc:"居中三点 中心三点", ell:"手写小写L 长度字母",
    equiv:"三平行横线 等价恒等", gg:"两个大于号 双大于", ll:"两个小于号 双小于",
    hpl:"h穿横线 横穿h 横线穿过h h加横 约化普朗克常数 普朗克常数除以二派", oo:"横八 倒下的八 没有尽头",
    opl:"加号套圈 圈中加", ox:"叉套圈 圈中叉 圈中乘", para:"平行竖线 两根竖线 双竖", perp:"倒T 垂直 两线直角",
    prop:"横8缺口 横8右开口 无穷右开口 比例关系", simeq:"上波浪下直线 波浪下横 上上波浪下直线 波浪下横", vdots:"上下三点 三点竖排 竖三点", xx:"集合直积 乘法叉",
    cl:"极限点 并上聚点 最小闭集", diam:"最远距离 两点最大距离", intr:"集合内点 内点 最大开集", supp:"非零区域闭包",
    cpd:"固定不变 保持不变 偏导条件 热力学偏导", dd:"dy/dx dy除dx 常微商", dd2:"求导两次 连续两次求导",
    ddn:"任意阶导 高阶导", dif:"积分末尾 正体d", diff:"函数前d 函数前面写d 全微分", evald:"在某点导数 x=a处 求导点 指定位置求导",
    mpd:"两个变量分别求导 两个变量求偏导 先x后y 依次偏导", part:"弯d 卷曲d 偏d", pd:"多元函数 单变量求导",
    pd2:"同一变量 两次偏导", pdiff:"函数前面卷曲d 函数前弯d", pdn:"高阶偏导 任意阶偏导",
    curl:"倒三角叉乘 旋转场", divg:"倒三角点乘 源汇", grad:"最大上升方向 最陡 导数向量", jac:"换元 偏导行列式",
    lap:"倒三角平方 二阶偏导和", nabla:"向下三角 空心倒三角 倒空心三角 向量微分算子",
    det:"矩阵前det 取行列式", detk:"竖线矩阵带点 省略号行列式", detN:"竖线方阵 两边竖线矩阵",
    dm:"另起一行 单独一行 独占一行 独立数学 双美元", mk:"文字中间插数学 正文中公式 行内公式 单美元",
    fint:"变量同步 积分联动 dx同步", iiint:"三个积分号 三连积分", iiintxyz:"xyz积分 三个变量",
    iint:"两个积分号 双积分", iintxy:"xy积分 两变量", indint:"无界限 不带限 没有上下限 单积分号",
    int:"从a到b 带界 积分上下界", lineint:"沿曲线 路径积分", oiiint:"三积分中套圈 三积分带圈", oiint:"双积分带圈",
    oint:"积分中带圈 单积分带圈 圈积分 闭合路径", iseq:"a1到an 下标序列", prod:"因子相乘 乘在一起 一直乘 连续相乘 所有项相乘 乘起来",
    seq:"1写到n 1到n 省略中间", series:"加到无穷 求和上限无穷", sum:"连续相加 一串相加 i到n 从1加到n 累计",
    med:"中等间距 中等留白", negsp:"负空格 靠近 挤紧 挤近 字符靠近 缩小间距", qquad:"空两格 两个大空格",
    quad:"空一格 大空格", thick:"宽间距 加宽一点", thin:"小空隙 公式加空隙 一点空格 窄间距",
    mfrac:"分子分母分行 换行分式", root:"开三次方 立方根 任意次方根 n次根", sqrt:"根号 开二次方 平方根 二次根式"
};
const matrixHints = {
    diagmat:"对角线上填数 非对角为零", idmat:"主对角全1 斜线为1 其余为零",
    ellmat:"自填点阵 自定义省略号", matk:"省略号方阵 k行k列", matmn:"m行n列 省略矩形阵",
    matN:"方阵 三行三列 三阶方阵 正方形", matRxC:"行列不同 两行三列 长方形 非方阵",
    ivec:"竖排 一列数 竖着写 x1到xn 竖三点 列向量", rvec:"横排 一行数 一排数 一排三点 横着放一排 横着写 横三点 行向量"
};
for(const [code,terms] of Object.entries(matrixHints)){
    cues[code]="方括号 中括号 矩阵 "+terms;
    cues["p"+code]="圆括号 小括号 矩阵 "+terms;
}
const originalNames=new Map([...shortCodes].map(([full,short])=>[short,full]));
for(const item of snippets){
    const label=item.description.split(" | ")[0];
    const key=cues[label]?label:originalNames.get(label);
    if(cues[key]) item.catalogTerms+=" "+cues[key];
}

// Explicit Tab can bind the first fields of an existing template. Reuse its
// actual nodes so notation, linked fields and empty remaining slots stay in sync.
function bindFields(parts,values) {
    const out=[];
    const live=new Map();
    for(const node of parts) {
        const index=node.tabstops[0]?.index[0];
        if(index===undefined){out.push(node);continue;}
        if(index<values.length){out.push(T(values[index]));continue;}
        if(!live.has(index)) live.set(index,live.size);
        out.push(P(live.get(index),node.insert));
    }
    // A sole final exit needs no native snippet session or extra Tab.
    if(live.size===1 && out.at(-1)?.tabstops.length && !out.at(-1).insert) out.pop();
    return out;
}
if(compactEnabled){
    const prepared = new Map(snippets.filter(s=>Array.isArray(s.replacement))
        .map(s=>[s.description.split(" | ")[0],s]));
    function variant(code,pattern,values,example) {
        const base=prepared.get(code);
        base.catalogExamples=example;
        base.catalogTerms+=" 省键 快速输入 简写 "+example+(pattern.startsWith(boundary+"(")?" 后缀 先写变量":" 带参数 预填参数");
        // Existing literal triggers win, including ddel, ddot and pnorm.
        const candidate=new RegExp(pattern+"$");
        const reserved=[...prepared.keys()].filter(name=>candidate.test(name)).map(escapeRegex);
        const trigger=reserved.length ? new RegExp("(?!(?:"+reserved.join("|")+")$)"+pattern+"$") : candidate;
        snippets.push({...base,trigger,priority:21,
            replacement:m=>bindFields(base.replacement,values(m)),keepTrailingSpace:true});
    }
    // Single-letter styles. Calligraphic capitals are the portable mathcal set.
    for(const code of ["cc","bf","bb","rm"]){
        variant(code,boundary+code+"([A-Za-z])",m=>[code==="cc"?m[1].toUpperCase():m[1]],code+({cc:"f",bb:"V",bf:"x",rm:"x"})[code]);
    }
    const pair=m=>[m[1],m[2]];
    const upper=s=>s==="oo"?"\\infty":s;
    for(const code of ["pd","dd","binom"]){
        variant(code,boundary+code+"([A-Za-z])([A-Za-z])",pair,code+(code==="binom"?"nk":"fx"));
    }
    for(const code of ["sum","prod"]){
        variant(code,boundary+code+"([a-z]?)([01])([a-zA-Z]|oo)",m=>[(m[1]||"i")+"="+m[2],upper(m[3])],code+"1n");
    }
    variant("lim",boundary+"lim([a-zA-Z])([01]|oo)",m=>[m[1],upper(m[2])],"limx0 limnoo");
    variant("int",boundary+"int([0-9])([0-9]|oo)",m=>[m[1],upper(m[2])],"int01 int0oo");

    // Space-separated arguments follow each template's own tab order.
    // Only opt in fixed mathematical templates, never generators or prose.
    for(const code of ["seq","iseq"]){
        const base=prepared.get(code);
        base.catalogTerms+=" 分隔符 逗号 上标序列 separator comma powers";
        base.catalogExamples=code==="iseq"?"iseq Tk1|iseq xji n ?":"seq i n +";
    }
    const argumentExamples={
        frac:"frac 1 n",prob:"prob A",ev:"ev X",set:"set x",norm:"norm x",sqrt:"sqrt x",
        pd:"pd f xji|pd2fx|pd3fx",dd:"dd y t|dd2xt",mpd:"mpd f x y",
        sum:"sum k0 oo ajk|sum k {} ajk",prod:"prod 1 n aji",
        lim:"lim n oo ajn",int:"int01 ? t",fint:"fint 0 oo f t",binom:"binom n+1 k",
        inner:"inner xji yjj",cov:"cov Xji Yjj",
        eval:"eval xk2 0 1",conv:"conv Xjn P X",ndist:"ndist 0 1",
        bdist:"bdist n p",oset:"oset n =",uset:"uset 0 x",obr:"obr x n",ubr:"ubr a n",hom:"hom A B",indint:"indint tk2 t"
    };
    for(const [kind,names] of [
        ["index",indexedOperators],
        ["limit","lim liminf limsup"],
        ["bounds","int fint"],
        ["pair","pd dd binom"],
        ["order","pdn ddn"],
        ["logarithm","logb"],
        ["fields","frac prob ev set norm sqrt diff pdiff mpd cpd fder evald eval root inner outer braket comm poisson setb restr fmap comp hom gcd lcm mod pnorm oset uset obr ubr mel jac gdef tens recur indint iint iiint ixy ixyz oint oiint oiiint lint vlint flux cflux cint cov cprob cev ndist bdist udist fdist conv kl mi ser"]
    ]){
        for(const code of names.split(" ")){
            const base=prepared.get(code);
            base.parameterKind=kind;
            base.catalogTerms+=" 分段填参 空格分参 填参 带参数 分键参数 占位 留空 跳过参数";
            if(base.owner) continue;
            // Derive examples from live field defaults, counting mirrors once.
            const defaults=new Map();
            for(const node of base.replacement){
                const id=node.tabstops[0]?.index[0];
                if(id!==undefined) defaults.set(id,node.insert==="\\infty"?"oo":node.insert||"?");
            }
            const example=argumentExamples[code]||code+" "+[...defaults.values()].slice(0,-1).join(" ");
            base.catalogExamples=[...(base.catalogExamples?.split(" ")||[]),example].join("|");
            base.catalogTerms+=" "+example;
        }
    }

    // Only unambiguous, bounded operands. Leave complex groups to normal templates.
    // Reject partial matches inside words, TeX commands or a function argument.
    const symbol=String.raw`(?:[A-Za-z]|[A-Z]{2,4}|\\(?:${greekNames})[ \t]*|\\(?:boldsymbol|mathbf|vec|hat|overline)\{[A-Za-z]\})`;
    const atom=String.raw`${symbol}(?:_(?:\{[A-Za-z0-9]+\}|[A-Za-z0-9]))?`;
    // Space separates keystrokes. Consume just the gap when the user
    // confirms an attachment with Tab; never cross a line or a TeX space.
    const endOfAtom=String.raw`(?<=(?<![A-Za-z\\])[A-Za-z0-9])`;
    for(const code of ["sb","sp","sr","cb"]){
        snippets.push({...prepared.get(code),trigger:new RegExp(endOfAtom+" +"+code+"$"),priority:22});
    }
    // The first index may contain several letters. A switch to the other
    // dimension needs a non-empty value on both sides, so xjijk keeps ijk.
    for(const [code,down,up] of [["sb","j","k"],["sp","k","j"]]){
        const base=prepared.get(code);
        const first=code==="sb"?"_":"^";
        const second=first==="_"?"^":"_";
        const value="[A-Za-z0-9]{1,24}";
        const tail=down+"("+value+"?)(?:"+up+"("+value+"))?$";
        const suffix=m=>first+"{"+m[1]+"}"+(m[2]?second+"{"+m[2]+"}":"");
        base.catalogExamples=code==="sb"?"xjil xjik2 ji{jk}":"xkn xk2ji kL,* ka{kal}";
        base.catalogTerms+=" "+base.catalogExamples+" x"+down+"i 多字符 连续上下标 空格分隔 免Shift 快速上下标 "+(code==="sb"?"快速下标 单字母下标 下标平方":"快速上标 单字母上标");
        // Match the attached form only at an isolated math atom, not inside a command.
        snippets.push({...base,trigger:new RegExp(boundary+"("+symbol+")"+tail),priority:19,
            replacement:m=>m[1].trimEnd()+suffix(m.slice(1))});
    }
    for(const code of ["sb","sp"]){
        prepared.get(code).catalogTerms+=" 空格分键 局部展开 选中展开 分段 多指标 jij ki 上下标组合 双空格 花括号嵌套 大括号 复合指标 多重下标 ji{jk}";
    }
    prepared.get("sp").catalogTerms+=" 带星号 kL,* 星号上标";
    for(const code of ["norm","abs","floor","ceil","sqrt","hat","bar","vv","wt","wh","box","avec","til","dt","ddot","bf","bb","rm","ul"]){
        prepared.get(code).catalogTerms+=" 组合修饰 连续修饰 嵌套修饰 分键修饰";
    }
    const group=String.raw`\([A-Za-z0-9+*/^_.= -]{1,80}\)`;
    for(const code of ["inv","trans","herm","abs","norm","sqrt","box","bar","hat","vv","avec","wt","wh"]){
        variant(code,boundary+"("+atom+"|"+group+")"+code,m=>[m[1].trimEnd()],(code==="vv"?"B":["bar","hat","avec","wt","wh"].includes(code)?"AB":"x")+code);
    }
}
const active=snippets.filter(s=>!s.owner);
const owners=new Map(active.filter(s=>Array.isArray(s.replacement)).map(s=>[s.description.split(" | ")[0],s]));
for(const entry of snippets){
    if(!entry.owner) continue;
    const parent=owners.get(entry.owner);
    (parent.parameterVariants??=[]).push(entry);
}
module.exports = active;
