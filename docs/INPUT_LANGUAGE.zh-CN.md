# 输入语言约定

以[完整写作场景](../scripts/reforge/cases.json)核验击键、结果及后续光标。新增语法先检查普通字母、原生 LaTeX、嵌套参数和取消路径。

- [常用短写](../src/reforge/notation.cjs)用空格分参，按模板顺序读取子调用。`fr xjik2 rt yjj` 把第二项根号整体交给分母。空项使用原生停点，已填值按普通文本写入。
- [括号调用](../src/reforge/calls.cjs)与空格填参共用结构。只把同层逗号当作参数边界，等最外层闭合后合并内部自动符号。缺项、多项和未配对的结构不展开。
- [共享参数解析](../src/core/parameters.ts)区分省略、显式占位、空分组和继承。用花括号标记歧义边界。参数角色由[模板声明](../src/snippets/parameterRoles.ts)确定。引用和继承应保护明确输入的值，避免跨无关项猜测。
- [结构读取](../src/reforge/read.cjs)从当前源码识别局部层次。选中操作数时尊重完整选区。用 Control + L 前进，用 Control + O 找空参数。同一光标位置可能有两种意图。
- [操作预览](../src/reforge/menu.cjs)支持搜索、变更范围、继续组合与取消。确认前不改文档。常用任务保留直接按键，完整列表见[中文指南](../README.zh-CN.md)。
