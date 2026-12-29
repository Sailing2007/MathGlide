# MathGlide

[English](https://github.com/Sailing2007/MathGlide#readme) · **简体中文**

[商店](https://marketplace.visualstudio.com/items?itemName=zhengze.mathglide) · [源码](https://github.com/Sailing2007/MathGlide/tree/main/src) · [反馈](https://github.com/Sailing2007/MathGlide/issues) · [参与贡献](CONTRIBUTING.md) · [MIT 许可证](LICENSE)

## MathGlide 2

在桌面 VS Code 的 Markdown、Quarto 和 LaTeX 文件里写数学。短写经确认后变成可直接修改的标准 LaTeX。结构操作也能用于手写、粘贴或重新打开的公式。

### 写一段，再接着改

1. 在 Markdown 正文按 **Control + M** 或输入 `im` 后按 Tab。空行输入 `dm` 后按 Tab 可进入独立公式。
2. 写 `xjik2`，按 **Tab** 得到 `x_{i}^{2}`。按 **Control + /**，写 `y+1`，Tab 后接着写 `+z`。按 → 回正文，输入句号，得到 `$\frac{x_{i}^{2}}{y+1}+z$。`。
3. 已知完整结构时，直接输入 `fr xjik2 rt yjj` 再按 Tab。也可以试试 `prob A B`、`sqrt 3 x` 和 `x jij k2`。在命令面板搜索 **MathGlide 查询公式缩写** 可以查看词库。

| 想做什么 | 实际按键 |
| --- | --- |
| 建立空分式 | `//` 或 `fr` 后按 Tab |
| 片段内前进、回访、展开 | Tab、Shift + Tab、Control + 分号 |
| 包根号、拆根号或切换分式与二项式 | Control + R 包根号，Control + 句号拆除或改型 |
| 修改已有公式 | Control + J 预览，左右调范围，空格继续组合，回车提交，Esc 取消 |
| 前进或找空参数 | Control + L、Control + O，加 Shift 反向 |
| 当前窗口切换斜线建分式 | Control + Shift + /，开启后用 Option + / 输入字面斜线 |

使用 VSCode Neovim 时，进入 Insert 模式，M、J、R、L、O 用 **Control + Option 加字母**。参数与范围提示只看底栏。若建分式时分母字符先到，底栏会提示按 Tab 确认，Esc 取消。遇到编辑器提示文档已变化时，请先检查原文。

### 常用输入

在公式内输入下列短写，再按 Tab。空格分隔参数，缺少参数时可继续填写。

| 输入 | 结果 |
| --- | --- |
| `;;a+b=g` | `\alpha+\beta=\gamma` |
| `fr xjik2 rt yjj` | `\frac{x_{i}^{2}}{\sqrt{y_{j}}}` |
| `sqrt 3 x` | `\sqrt[3]{x}` |
| `prob A B` | `\Pr\left(A\mid B\right)` |

在设置中搜索 `@ext:zhengze.mathglide`。`ultraSnips.parameterHints` 设为 `off` 可关闭参数提示。自定义片段会替代内置触发器，仅在受信任工作区加载。片段可执行 JavaScript，请先检查来源。

### 安装与升级

主线使用 Reforge，扩展 ID 仍为 `zhengze.mathglide`。从源码安装请参阅[维护说明](docs/MAINTENANCE.zh-CN.md)。安装后保存文件，运行 **Developer: Reload Window**。商店版本可能落后于仓库。

从 1.x 升级后，请用 Tab 显式展开。默认保留字面斜线。自动排版、矩阵专用跳位和操作重放当前不可用。若自定义键位依赖旧的上下文条件，请在键盘快捷方式中搜索 MathGlide 核对。文档无需转换。
