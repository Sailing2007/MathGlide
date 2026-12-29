# MathGlide 的编辑路径

[入口](../src/reforge/extension.cjs)注册一套命令，根据文档、选区和语言设置键位上下文。[上下文解析](../src/reforge/context.cjs)复用共享解析器，仅在能证明前文已闭合时裁剪。正文、代码、注释和 TeX 文本参数需要分别判断。

## 从输入到提交

1. [短写](../src/reforge/core.cjs)产生替换范围和文本片段，空参数映射到 VS Code 原生停点。[共享词库](../src/reforge/library.cjs)处理参数调用与自定义片段。受限工作区只加载内置定义。
2. [结构预览](../src/reforge/plan.cjs)从原始源码重算操作序列，最终只提交一次差异。移动和空位寻址分开。[底栏](../src/reforge/status.cjs)统一显示参数、范围与短消息。
3. [事务](../src/reforge/transaction.cjs)核对文档、版本、活动编辑器和选区。以 Tab 时的边界划分操作数与后续输入。如果首次编辑明确被拒绝，且后续只有逐次核实的连续追加，允许重算一次。结果未知时保留宿主内容。
4. [分母](../src/reforge/denominator.cjs)记录抢先到达的简单字符。按 Tab 即固定边界，等待原请求返回期间输入的 `+z` 留在分式外。移动、取消、撤销、换文档或改动原操作数使候选失效。

## 验证

[单元测试](../scripts/reforge/core.test.cjs)控制宿主响应次序。[工作台测试](../scripts/reforge/desktop.cjs)核对安装包中的按键路由、最终源码和光标。记录焦点和失败样本，分别报告合成按键与人工试写。
