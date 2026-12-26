// Translate only built-in UI labels. User input and LaTeX stay untouched.
const labels: Record<string,string> = {
  "首项":"first term","末指标":"last index","分隔符":"separator",
  "公式结构":"Formula structure","分式与根式":"Fractions and roots","符号与运算":"Symbols and operators",
  "关系与运算":"Relations and operations","极限与箭头":"Limits and arrows","趋于与收敛":"Convergence",
  "希腊字母":"Greek letters","映射与推理":"Maps and implications","概率统计":"Probability and statistics",
  "概率分布":"Distributions","括号与标注":"Delimiters and annotations","上下标与修饰":"Scripts and accents",
  "初等函数":"Elementary functions","写作与排版":"Writing and layout","对齐与分段":"Alignment and cases",
  "集合与映射":"Sets and maps","逻辑与证明":"Logic and proofs","线性代数":"Linear algebra",
  "同构与代数结构":"Algebraic structures","代数与几何":"Algebra and geometry","物理与化学":"Physics and chemistry",
  "单位与化学":"Units and chemistry","统计量与概率":"Statistics and probability","向量与线性映射":"Vectors and linear maps",
  "字体与文字":"Fonts and text","计算机科学":"Computer science","物理与场论":"Physics and fields",
  "常用符号":"Common symbols","微积分":"Calculus","分析与拓扑":"Analysis and topology","表格与文档":"Tables and documents",
  "微分与导数":"Differentiation","向量分析":"Vector calculus","矩阵与行列式":"Matrices and determinants",
  "公式入口":"Math environments","积分":"Integrals","图表":"diagrams","标题":"headings","求和与级数":"Sums and series",
  "数学间距":"Math spacing","其他片段":"Other snippets","分段填参":"Parameters","省键写法":"Short forms",
  "次数":"degree","成功率":"probability","上项":"top","下项":"bottom","下限":"lower","上限":"upper",
  "运算项":"operand","左态":"bra","右态":"ket","变量":"variable","条件":"condition","区域":"region",
  "向量场":"field","微分量":"differential","分子":"numerator","分母":"denominator","左项":"left","右项":"right","外函数":"outer","内函数":"inner",
  "序列":"sequence","方式":"mode","极限":"limit","变量一":"x","变量二":"y","变量三":"z","函数":"function",
  "固定量":"constant","事件":"event","阶数":"order","表达式":"expression","取值":"point",
  "自由度一":"df1","自由度二":"df2","函数名":"function","映射":"map","定义域":"domain","陪域":"codomain",
  "数一":"a","数二":"b","图":"graph","顶点集":"vertices","边集":"edges","至":"to","源对象":"source",
  "目标对象":"target","被积函数":"integrand","第二、三变量":"y z","第二变量":"y","变量二、三":"y z",
  "函数一":"f","函数二":"g","分布":"distribution ","趋向值":"target","左":"left","右":"right",
  "底数":"base","真数":"argument","方阵":"square","矩形":"rectangular","算符":"operator",
  "被除数":"dividend","模数":"modulus","均值":"mean","方差":"variance","向量":"vector","主体":"body",
  "标注":"label","因子":"factor","系数":"coefficient","子问题":"subproblem","附加项":"extra",
  "限制域":"domain","被开方数":"radicand","通项":"term","元素":"element","张量":"tensor",
  "上标":"superscript","下标":"subscript","左端点":"left","右端点":"right","数字可连续输入":"continue with digits"
};

export function english(text:string):string {
  return text.replace(/[\p{Script=Han}、]+/gu, word=>labels[word]??word).replaceAll("，",", ");
}
