// Names follow the template's Tab order. Linked fields have a single name.
export const parameterLabels=new Map<string,string[]>();
for(const [codes,labels] of [
	["grad lap","函数"],["divg curl unitv","向量场"],["sb","下标"],["sp","上标"],
	["ft lt","函数 变量"],["mfrac","分子 分母"],["gets","变量 值"],
	["qty","数值 单位"],["sci","系数 指数"],["ion","元素 电荷"],["isot","质量数 原子序数 元素"],
	["unit","单位"],["txt","正文"],["op","算子"],["argmin argmax","变量"],
	["dmat pdmat","对角项一 对角项二 对角项三"],["ivec pivec rvec prvec","分量一 分量二 分量三"],
	["smx","向量 指标 下限 上限 求和指标"],
	["seq iseq","首项 末指标 分隔符"],["frac","分子 分母"],["prob","事件"],["ev dif part","变量"],["set","元素"],["norm","向量"],["sqrt","被开方数"],
	["sum","下限 上限 通项"],["prod","下限 上限 因子"],
	["bwd bvee bopl bten coprod bsqu","下限 上限 运算项"],
	["lim liminf limsup","变量 趋向值 表达式"],
	["int","下限 上限 被积函数 变量"],["fint","下限 上限 函数名 变量"],
	["indint","被积函数 变量"],["iint iiint lint","区域 被积函数 微分量"],
	["ixy","区域 被积函数 变量一 变量二"],["ixyz","区域 被积函数 变量一 变量二 变量三"],
	["oint oiint oiiint","区域 被积函数"],["vlint flux cflux cint","区域 向量场 微分量"],
	["pd dd fder","函数 变量"],["pdn ddn","阶数 函数 变量"],
	["mpd","函数 变量一 变量二"],["cpd","函数 变量 固定量"],["evald","函数 变量 取值"],
	["eval","表达式 下限 上限"],["log","底数 真数"],["root","次数 被开方数"],
	["binom","上项 下项"],["inner outer comm poisson","左项 右项"],
	["braket","左态 右态"],["mel","左态 算符 右态"],["pnorm","向量 阶数"],
	["setb","元素 条件"],["restr","函数 限制域"],["fmap","映射 定义域 陪域"],
	["comp","外函数 内函数"],["hom","源对象 目标对象"],["gcd lcm","数一 数二"],
	["mod","被除数 模数"],["oset uset","标注 主体"],["obr ubr","主体 标注"],
	["jac","函数一 函数二 变量一 变量二"],["gdef","图 顶点集 边集"],["tens","张量 上标 下标"],
	["recur","函数 变量 系数 子问题 附加项"],["cov mi","变量一 变量二"],
	["cprob","事件 条件"],["cev","变量 条件"],["ndist","均值 方差"],["bdist","次数 成功率"],
	["udist","左端点 右端点"],["fdist","自由度一 自由度二"],["conv","序列 方式 极限"],
	["kl","分布P 分布Q"],["ser","下限 通项"]
]){
	for(const code of codes.split(" ")){parameterLabels.set(code,labels.split(" "));}
}
