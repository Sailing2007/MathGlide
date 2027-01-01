# MathGlide

[![验证](https://github.com/Sailing2007/MathGlide/actions/workflows/verify.yml/badge.svg?branch=main)](https://github.com/Sailing2007/MathGlide/actions/workflows/verify.yml)
[VS Code 扩展商店](https://marketplace.visualstudio.com/items?itemName=zhengze.mathglide) · [English](README.md)

在 VS Code 的 **Markdown、Quarto 和 LaTeX** 文件中输入、修改数学公式。

在公式里写 `sum i=1 n aji/bji`，按一次 <kbd>Tab</kbd>。

```latex
\sum_{i=1}^{n} \frac{a_{i}}{b_{i}}
```

光标停在求和项后，可以接着推导。明天再打开文件，仍能选中一项加根号、改分母或找空参数。MathGlide 直接读取文档里的 LaTeX，手写和粘贴的公式也能改。

## 安装

在桌面版 VS Code 的扩展面板搜索 `@id:zhengze.mathglide` 并安装。

本页介绍 `main` 分支的 **2.17** 版。如果商店提供的版本较早，可以[从源码构建 VSIX](CONTRIBUTING.md#build-a-vsix)。

## 写出第一句话

打开 Markdown 文件，输入“已知”。

1. 在正文词界输入 `mk`，光标自动进入两个美元符号之间。
2. 输入 `fr xjik2 rt yjj`，按 <kbd>Tab</kbd>。`fr` 接受两个参数，第二个参数 `rt yjj` 本身是根式。
3. 输入 `+z`，按 <kbd>→</kbd> 回到正文，再输入“成立。”。

```markdown
已知 $\frac{x_{i}^{2}}{\sqrt{y_{j}}}+z$ 成立。
```

也可以边想边写。在公式里写 `x`，按 **Ctrl+/**，写 `y+1`，按 **Tab**，再接着写 `+z`，就得到 `\frac{x}{y+1}+z`。使用内置词库时，直接写 `x/y` 再按 **Tab** 也可以。**Alt+/** 输入字面斜线。关闭 `ultraSnips.autoFraction.enabled` 可恢复普通斜线。

在独立公式的最后一项后按 **Tab** 可以越过下一行的 `$$`。在括号或 `\boxed{…}` 内，先按 **Tab** 离开当前括号。例如在 `\left(x\,\right)` 的 `x` 后按 **Tab**，光标会越过间距命令和右括号。Markdown 公式中输入 `x<[y]` 时，MathGlide 会移除编辑器自动配对的 `>`，已有的比较符号保持原样。

正文词界的 `mk` 和空行的 `dm` 默认自动进入公式。关闭 `ultraSnips.autoMathEntry` 后需要按 **Tab**。刚离开公式时，按 **Shift+Tab** 可以从结束符后返回。

### 从物理量写到正文

在行内公式里输入 `;m0I/2;pr`，按 **Tab** 结束分母，得到 `\frac{\mu_{0}I}{2\pi r}`。再按 **Tab** 越过 `$`，继续打中文。比如在 `$n$` 的 `n` 后按 **Tab** 再打“且为”，得到 `$n$ 且为`。

- 也可以写 `fr ;mj0I 2;pr` 再按 **Tab**。数字下标到 `0` 为止，`I` 是乘因子。要把两者都放进下标，写 `;mj{0I}`。
- 在单字母后写 `hat`、`bar`、`ddot`、`avec` 或 `vv` 自动加记号。`xhat` 得到 `\hat{x}`，`;avv` 得到 `\boldsymbol{\alpha}`。
- `x12` 自动写成 `x_{12}`。导数直接写 `f'(x)`，接 `/` 时整个 `f'(x)` 是分子。`sq(x)` 和 `rt(x)` 都生成平方根。单独输入 `sq` 再按 **Tab** 仍得到 `\square`。
- 需要根式作分子时，输入 `rt x` 后按 **Ctrl+/**，直接填写分母。

## 常用短写

用空格分隔参数，按 **Tab** 展开。

| 输入 | LaTeX 源码 |
| --- | --- |
| `xjik2` | `x_{i}^{2}` |
| `;;a+b=g` | `\alpha+\beta=\gamma` |
| `sqrt 3 x` | `\sqrt[3]{x}` |
| `prob A B` | `\Pr\left(A\mid B\right)` |
| `int 0 1 dt/1+t^2` | `\int_{0}^{1} \frac{dt}{1+t^2}` |
| `pm a b c d` | `\begin{pmatrix} a & b \\ c & d \end{pmatrix}` |

忘了缩写时，打开命令面板，运行 **MathGlide 查询公式缩写**。想从空分式开始，直接输入 `//`，光标进入分子。用 **Tab** 和 **Shift+Tab** 在参数间移动。参数里的常用短写也可以按 **Tab** 展开。想明确展开当前短写，或补全列表挡住了 Tab，用 **Ctrl+;**。

### 连写多行推导

在空行依次输入下面各组，每组后按 **Tab**。`(nablaxxF)` 一口气输入。写完 `;m` 就可以按 **Tab** 进入下一行，无需等符号展开。

```text
chain2   iint   S   (nablaxxF)   A   ;m   y
```

`chain2` 建立两行推导。`iint` 的底栏提示依次列出区域、被积函数和微分量。填完 `A` 后，Tab 直接进入第一行等号右侧。再填两项，光标就会移到公式外。

```latex
$$
\begin{aligned}
\iint_{S} (\nabla \times F)\mathrm{d}A &= \mu \\
&= y
\end{aligned}
$$
```

`nabla` 只写算子，`grad` 带可替换的函数，`curl` 带叉乘和向量场。接在 `nabla` 或单字母粗体向量后时，`xx` 自动变成叉乘。单独写叉乘用 `xx` 后按 **Tab**。

试着连写 `F=q(E+vxxB)`、`E=-nabla(V)` 或 `xdot+xddot`，中途都不用按 Tab。单字母后的 `xx` 等到右侧出现大写变量、希腊短写或左括号才展开。已有的 `tdot`、`qdot`、`odot` 和 `vdots` 等保留原义，需要明确指定点记号时用 `dt` 加 **Tab**。

### 一行填一个参数

在行内或独立公式中输入 `sum`。按 **Tab** 可以直接打开模板，也可以按 **Enter** 逐行填参。底栏会显示正在填哪一项。下面的空行表示省略上限，写完最后一行按 **Tab**。

```latex
sum
i<j

(\sigma_{j}-\sigma_{i})^{2}
```

得到 `\sum_{i<j} (\sigma_{j}-\sigma_{i})^{2}`。单行也可以写 `sum i<j {} (\sigma_{j}-\sigma_{i})^{2}`。求和或积分的上下限都可以留空。

逐行写 `chain2` 时，依次填写起始式和两行右侧。每行内部可以保留 LaTeX 空格。

```latex
chain2
ujd
\frac{1}{2}\sum_{i} s_{i}e_{i}
\frac{1}{4G}\sum_{i}(\sigma_{i}-\sigma_{m})^{2}
```

最后按 **Tab** 得到左侧为 `u_{d}` 的两行 `aligned`。按一次撤销可恢复逐行输入。也可以单独用一行写 `fr`，接下来的两行就是分子和分母。逐行填参适用于底栏标有“Enter 逐行”的内置模板，需开启紧凑输入。

在等号后输入 `fr`、**Enter**、`x`、**Tab**，光标直接进入分母。接着输入 `rt`、**Tab**、`y`、**Tab**，得到 `\frac{x}{\sqrt{y}}`。提交前可以回到分子修改，下面已经写好的参数会一起展开。分子里还有右圆括号或右方括号时，**Tab** 先越过一层括号。

**当前行的短写优先。** 在 `fr` 后按 **Enter**，写 `xji` 再按 **Tab**，只把这一行改成 `x_{i}`。现在可以接着写 `+y`，按 **Enter** 逐行填写分母，也可以再按 **Tab** 打开分式，直接落在分母。

写波函数时直接输入 `A sin kx+B cos kx`。`sin` 和 `cos` 后的空格会补上反斜线，`kx` 保持原样。在 `\sigma` 后写 ` js` 再按 **Tab** 可得到 `\sigma_{s}`。

### Markdown 表格

无需其他表格插件。空行输入 `table` 按 **Tab** 默认生成三列、两行数据。要自定行列数，输入 `table1x2` 按 **Tab**，依次填两个表头和两个数据格。回到已有表格后，**Tab** 和 **Shift+Tab** 跳过分隔行并整理列宽，末格按 **Tab** 追加一行。格内的数学公式仍按公式规则编辑。

在普通单元格中按 **Ctrl+Alt+J** 可整理列宽、插入或移动列、设置对齐。也可整行选中含表头、各行列数相同的 CSV 或 TSV，按同一快捷键确认转换。仅处理简单的矩形表格，不支持跨行字段。

右键菜单的 **MathGlide · Markdown Table** 和命令面板的 **MathGlide 表格** 提供列操作及全文表格整理。全文整理会跳过代码块，按一次撤销可还原。要保留手写间距，可在命令面板使用“下一格（不整理）”或“上一格（不整理）”，也可关闭 `ultraSnips.table.formatOnTab`。

### 嵌套时怎么走？

在 Markdown 或 Quarto 的 `$…$` 中输入 `fr rt x y`，按 **→** 回到正文。看到底栏“退出并展开”时，这一步会同时写出 `\frac{\sqrt{x}}{y}`。连续写 `fr rt x y=rt z` 还能一次展开等号两边。按 **Ctrl+Shift+L** 可以从结束符后返回公式。

- 要在分式外接 `+z`，先按 **Tab** 确认分母。直接写 `fr x y+z` 会把 `y+z` 整体放进分母。
- 在分子框里输入 `rt x`，按一次 **Tab** 就能展开根号并进入分母。要留在分子里继续写，可以用 `rt(x)+z`。
- 只有连续键入的完整短写才会在退出时展开。粘贴、缺项和需要词库解释的写法（如 `sum k0 oo ajk`）仍用 **Tab**。

在公式里连续输入 `fr(rt(x+1),fr(a,b))+z`，不需要空格或 **Tab**。

```latex
\frac{\sqrt{x+1}}{\frac{a}{b}}+z
```

用逗号分隔同一层的参数。最外面的右括号闭合后，MathGlide 一次展开整组。`fr(f(a,b),y)` 中的 `f(a,b)` 仍是完整的分子。这种写法支持 `fr(x,y)`、`rt(x)`、`sum(i=1,n,x)` 和 `int(0,1,x)`。底栏显示当前参数。

也可以先开模板，再逐项填。输入 `fr` **Tab** `rt` **Tab** `x`，接下来有两种走法。

- 按 **Tab** 直接进分母，输入 `y` 再按 **Tab** 就能在分式外续写。
- 按 **→** 只出根号，输入 `+z` 留在分子里，再按 **Tab** 进分母。

重开文件后，在根号或分式的参数末尾也能按 **Tab** 前进。短写优先展开。用 **Ctrl+L** 明确移动，用 **Ctrl+Shift+L** 返回。

### 哪些短写会自动展开？

写符号和函数时直接继续输入。填模板时，自动符号后的 **Tab** 直接进入下一项。

| 连续输入，不按 Tab 和空格 | 得到的 LaTeX |
| --- | --- |
| `sin(x)sr+cos(x)sr<=1` | `\sin(x)^{2}+\cos(x)^{2}\le 1` |
| `(x+y)cb` | `(x+y)^{3}` |
| `(nablaxxBvv)**Svv` | `(\nabla \times \boldsymbol{B})\cdot \boldsymbol{S}` |
| `Bvv1sr+;a2cb+Ainvs` | `\boldsymbol{B}_{1}^{2}+\alpha_{2}^{3}+A^{-1}` |
| `(x1+;a2).rt.box` | `\boxed{\sqrt{(x_{1}+\alpha_{2})}}` |

按修饰符、数字下标、幂的顺序连写。`sr`、`cb`、`invs` 分别表示平方、立方、负一次幂。行内输入 `fr rt x1sr ;a2sr`，按 **→** 得到 `\frac{\sqrt{x_{1}^{2}}}{\alpha_{2}^{2}}` 并回到正文。

修改已有公式时，把光标放到完整结构后，输入 `.rt` 加根号，`.box` 加框，`.bar` 加横线，`.hat` 加帽，`.vv` 加粗为向量。`a+b.box` 只框住 `b`，`(a+b).box` 框住整个括号。

**连续推导**时，多打一个点就能扩大范围。`a+b..box` 得到 `\boxed{a+b}`，无需先选中或补括号。`..rt`、`..hat`、`..bar` 和 `..vv` 也适用。范围从当前参数、格子或等号右侧开始，到光标为止。

输入 `.` 或 `..` 后看底栏，确认即将改写的范围并查看可用操作。在对齐环境的空白格，底栏会根据上一行同列的内容提示复用方法。

| 连续输入 | 得到的 LaTeX |
| --- | --- |
| `v=v1sr.sum3..rt` | `v=\sqrt{v_{1}^{2}+v_{2}^{2}+v_{3}^{2}}` |
| `W=F1s1.sum3` | `W=F_{1}s_{1}+F_{2}s_{2}+F_{3}s_{3}` |
| 已有 `E_x^{2}`，接 `.sum2` | `E_x^{2}+E_y^{2}` |

`.sum2` 和 `.sum3` 复制最近一项。下标必须全是 `1` 或全是 `x`，分别按数字或坐标轴顺序展开。混合下标、积分和减号后的项保持原样。

`sin`、`log`、`exp` 等函数在输入左括号时展开。搜索结果会标出**自动**、触发条件或**手动**。使用内置词库时，在公式里键入 `**` 得到 `\cdot`，键入 `;m` 或 `;;f` 得到 `\mu` 或 `\varphi`。撤销一次就能恢复自动替换前的短写。粘贴整段文本时不自动改写。填参时希腊字母可以先展开，命令后的 `{}` 用于分隔字母，提交时会合并。关闭 `ultraSnips.autoSymbols` 可停用自动符号和括号调用。

一口气键入 `Bvv**Svv`，得到 `\boldsymbol{B}\cdot \boldsymbol{S}`。独立单字母后的 `vv` 自动展开。单独输入 `vv` 再按 **Tab**，可以打开空的向量参数。

写环流可以直接用 `cint`，也可以从 `oint` 开始。依次输入下面各组，每组后按 **Tab**。第三组 `Bvv**dvec` 连续输入。

```text
oint   S   Bvv**dvec   S
```

得到 `\oint_{S} \boldsymbol{B}\cdot \mathrm{d}\boldsymbol{S}`。

### 从上一行继续推导

在 `aligned`、`align` 或 `split` 的空白单元格开头输入以下短写。MathGlide 读取上一行同列的源码，保留本行的等号或关系符。重开文件后仍可使用。

| 上一行同列 | 输入 | 本行得到 |
| --- | --- | --- |
| `F_1 s_1` | `.up` | `F_1 s_1` |
| `F_1 s_1` | `.u2` | `F_2 s_2` |
| `\frac{U^2}{R}` | `.ud(R1+R2)` | `\frac{U^2}{R_{1}+R_{2}}` |
| `\frac{U^2}{R}` | `.un(Vsr)` | `\frac{V^{2}}{R}` |
| `2mg(h_1-h_2)` | `.uc(3)` | `3mg(h_1-h_2)` |

`.un` 改分子，`.ud` 改分母，只处理唯一的最外层分式。`.uc` 替换单个乘积的首因子，适用于数字、单个变量或分式，紧贴首因子的正负号一起替换。括号内可嵌套 `fr`、`rt` 等调用，闭合后一次提交。若有并列分式或目标不明确，短写保留原样。

`.u2` 中的 `2` 可以换成其他单个数字或 `x`、`y`、`z`。换下标要求原有下标一致。混合下标可用 `.up` 原样复制。

### 重新编辑矩阵和分段函数

在独立公式里输入 `mat2x3`，按 **Tab** 建立两行三列的矩阵。用 `pmat2` 写圆括号方阵，`det2` 写行列式，`cases2` 写两行分段函数，`align2` 写两行等式。可以直接在等号右侧继续输入 `mat2` 或 `cases2` 并按 **Tab**。

也可以从空的 `bmatrix` 环境开始。依次按 **a Tab b Enter c Tab d Shift+Enter**，写成两行两列并退出。没有活动模板时，格末的 **Tab** 优先跳到已有格，第一行末尾或新行列数不足时才补 `&`。**Enter** 在格末另起一行，**Shift+Enter** 跳到环境外。

保存后再打开文件，或按 Esc 结束模板，仍能从源码继续填写。

- **Tab / Shift+Tab** 在格末前进或后退。Tab 优先展开短写。底栏显示所在行、列或分段函数的“表达式 / 条件”。
- **Ctrl+L / Ctrl+Shift+L** 按结构前进或后退。在 `\end{...}` 后面按 **Ctrl+Shift+L** 回到末格。环境紧邻独立公式结尾时，从结束的 `$$` 后也能回来。
- **Ctrl+O / Ctrl+Shift+O** 跳到下一个或上一个空位，包含嵌套矩阵的空格和分式的空参数。

## 修改已有公式

在 `$a+b=c$` 中选中 `a+b`，按 **Ctrl+R**，得到 `$\sqrt{a+b}=c$`。需要组合多步操作时，按 **Ctrl+Alt+J** 打开预览。按 **→** 扩大范围，**←** 退回，**空格** 继续组合，**Enter** 一次提交，**Esc** 取消。

选中完整的数学表达式，打开 **Ctrl+Alt+J** 后直接按 **Shift+U** 下方标注、**Shift+O** 上方标注、**Shift+B** 加框或 **Shift+C** 划消（需要 `cancel` 宏包）。标注后直接写说明，按 **Tab** 退出。小写仍用于搜索。开启 `ultraSnips.selectionShortcuts` 后，选中即可直接使用这些键，省去 **Ctrl+Alt+J**。默认关闭，方便用大写变量替换选区。

在预览中输入 `ubr`，按 **Enter**，选中的 `a+b` 变成 `\underbrace{a+b}_{}`，光标落在空标注里。输入 `n` 后按 **Tab** 即可继续。用 `obr` 在上方标注，`box` 加框，`can` 划消（LaTeX 需加载 `cancel` 宏包）。未选中时，这些操作作用于可识别的整条公式，不跨行列分隔符。用 `unbox` 或 `uncancel` 拆掉整式外层的框或划消。

输入 `size` 可切换当前圆括号或方括号的大小。用 **Tab** 退出 `(\frac{x}{y})` 时直接得到 `\left(\frac{x}{y}\right)`。可关闭 `ultraSnips.bracketEnlargement.enabled`（需内置词库与 Tab 跳出）。每次只处理退出的这一层。`triggers` 指定可识别的完整命令，`insertSpaces` 控制是否补内侧空格。

| 操作 | 按键 |
| --- | --- |
| 插入行内公式 | **Ctrl+M** 或 `mk` |
| 插入独立公式 | 在空行输入 `dm` |
| 向前移动，到行内公式末尾时回到正文 | **Ctrl+L** |
| 找下一处空参数 | **Ctrl+O** |
| 反向移动 | 上述两种移动加 **Shift** |
| 拆根号，或切换分式与二项式 | **Ctrl+.** |
| 在当前窗口切换斜线建分式 | **Ctrl+Shift+/**，开关两种状态下都可用 **Alt+/** 输入斜线 |

macOS 的 Ctrl 指 Control 键。使用 VSCode Neovim 时，在 Insert 模式下用 **Ctrl+Alt**（Mac 上为 Control+Option）配合 M、J、R、L、O。

### 继续编辑结构

- 在 `\left(x+y\right)` 后按 **Ctrl+.**，得到 `\left[x+y\right]`。再按一次换回来，普通圆括号和方括号也适用。
- 在 `\sqrt[3]{x}` 的 3 后按 **Ctrl+L**，光标到 x 后。写 `+y`，再按 **Ctrl+L** 退出根式。
- 在 `matrix`、`pmatrix`、`bmatrix` 和 `cases` 的格尾按 **Ctrl+L** 到下一格末尾，**Ctrl+Shift+L** 反向。嵌套分式先在内部移动。
- 输入 `(a_1+b_1)+@2 3` 后按 **Tab**，得到 `(a_1+b_1)+(a_2+b_2)+(a_3+b_3)`。括号明确指定复制范围。

## 设置

在设置中搜索 `@ext:zhengze.mathglide`。

- `ultraSnips.parameterHints` 在底栏显示当前参数。设为 `off` 可关闭提示。
- `ultraSnips.spaceAfterInlineMath` 控制 Markdown 和 Quarto 中的中文间距。写完 `中文$x$` 会得到 `中文 $x$`。紧跟结束符输入中文词句或删除后重打也会补一格。标点、行尾和已有空格不会多补。
- `ultraSnips.snippets.files` 指定自定义词库，替代内置触发器。片段可执行 JavaScript，请先核查来源。受限工作区使用内置词库。

## 参与贡献

[反馈问题](https://github.com/Sailing2007/MathGlide/issues/new)时，请附上起始文本、光标位置和按键顺序。开发环境和测试方法见[贡献指南](CONTRIBUTING.md)。

[MIT 许可证](LICENSE) · 基于 [Obsidian LaTeX Suite](https://github.com/artisticat1/obsidian-latex-suite) 的部分功能开发。详见[上游说明](UPSTREAM.md)和[第三方声明](THIRD_PARTY_NOTICES.md)。
