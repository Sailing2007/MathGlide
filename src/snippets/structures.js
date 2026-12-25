// Block structures are explicit, line-start-only expansions. Rows count data rows.
const ls=require("latex-suite");
const T=ls.text_node, P=ls.tabstop_node;
const entries=[];
const short={"codeblock": "code", "flowchart": "flow", "sequence": "seqd", "mindmap": "mind", "figure": "fig", "enumerate": "enum", "itemize": "item", "details": "fold"};
function block(code,title,terms,body,related,group="表格与文档") {
    terms+=" "+code;
    code=short[code]||code;
    related=related.split(" ").map(k=>short[k]||k).join(" ");
    const size=code==="table" ? "(?:([1-9])x([1-9]))?" : "";
    entries.push({
        trigger:new RegExp("(?:^|(?<=\\n))( {0,3})"+code+size+"$"),
        options:"tr", lineBlock:isMarkdown, priority:35, description:code+" | "+title,
        catalogGroup:"写作与排版/"+group, catalogTerms:terms, catalogRelated:related,
        replacement:m=>{
            let n=0;
            const parts=body((value="")=>P(n++,value),+(m[2]||2),+(m[3]||3));
            return [T(m[1]),...parts.map(x=>typeof x==="string"?T(x):x),T("\n"),P(n)];
        }
    });
}
block("table","表格 / Table","行列 几行几列 画表 数据对照 二维数据 数据表 table2x3 表头 tabular markdown latex",
    (field,rows,cols)=>{
        const out=isMarkdown?[]:["\\begin{tabular}{","c".repeat(cols),"}\n\\hline\n"];
        for(let row=0;row<=rows;row++){
            if(isMarkdown) out.push("| ");
            for(let col=0;col<cols;col++){
                if(col) out.push(isMarkdown?" | ":" & ");
                out.push(field(!row?(isMarkdown?"列":"Col ")+(col+1):""));
            }
            out.push(isMarkdown?" |\n":" \\\\\n");
            if(!row) out.push(isMarkdown?"|"+ " --- |".repeat(cols)+"\n":"\\hline\n");
        }
        if(isMarkdown) out[out.length-1]=" |";
        else out.push("\\hline\n\\end{tabular}");
        return out;
    },isMarkdown?"codeblock flowchart":"figure enumerate");
if(isMarkdown){
    const fence=String.fromCharCode(96).repeat(3);
    block("codeblock","代码块 / Code block","三个反引号 代码高亮 贴代码 围栏 代码段 fenced code",f=>[fence,f("python"),"\n",f(),"\n",fence],"flowchart sequence mindmap");
    block("details","折叠区块 / Details","藏起来 隐藏段落 点击显示 隐藏答案 点开查看 点击展开 收起 折叠 内容 摘要 summary",f=>["<details>\n<summary>",f("标题"),"</summary>\n\n",f(),"\n\n</details>"],"codeblock table");
    const diagrams={
        flowchart:["流程图 / Flowchart","箭头连方块 判断条件 方块连线 画方框 决策树 连接步骤 流程 判断 分支 决策 graph TD",f=>["flowchart TD\n    A[\"",f("开始"),"\"] --> B{\"",f("条件"),"\"}\n    B -->|是| C[\"",f("结果一"),"\"]\n    B -->|否| D[\"",f("结果二"),"\"]"]],
        sequence:["时序图 / Sequence diagram","客户端服务端 来回消息 请求返回 顺序图 消息 交互 请求 响应",f=>["sequenceDiagram\n    participant A as ",f("客户端"),"\n    participant B as ",f("服务端"),"\n    A->>B: ",f("请求"),"\n    B-->>A: ",f("响应")]],
        mindmap:["思维导图 / Mind map","中心分支 树形结构 脑图 树状图 层级",f=>["mindmap\n  root((",f("主题"),"))\n    ",f("分支一"),"\n      ",f("子主题"),"\n    ",f("分支二")]]
    };
    for(const [code,[title,terms,body]] of Object.entries(diagrams)){
        block(code,title,"mermaid 图表 "+terms,f=>[fence+"mermaid\n",...body(f),"\n"+fence],
            Object.keys(diagrams).filter(k=>k!==code).join(" ")+" codeblock","Mermaid 图表");
    }
}else{
    block("figure","插图 / Figure","图片标题 配图 图片 图注 引用 graphicx includegraphics",f=>["\\begin{figure}[htbp]\n  \\centering\n  \\includegraphics[width=",f("0.8"),"\\linewidth]{",f("image"),"}\n  \\caption{",f(),"}\n  \\label{fig:",f(),"}\n\\end{figure}"],"table");
    for(const [env,title] of [["enumerate","有序列表 / Enumerate"],["itemize","无序列表 / Itemize"]]){
        block(env,title,"列表 条目 清单 list item "+(env==="enumerate"?"自动编号 序号 数字列表":"不带数字 项目符号 前面圆点"),f=>["\\begin{"+env+"}\n  \\item ",f(),"\n  \\item ",f(),"\n\\end{"+env+"}"],env==="enumerate"?"itemize":"enumerate");
    }
}
module.exports=entries;
