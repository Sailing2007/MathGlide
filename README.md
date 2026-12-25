# MathGlide

[中文使用指南](https://github.com/Sailing2007/MathGlide/blob/main/README.zh-CN.md) · [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=zhengze.mathglide) · [Source 源码](https://github.com/Sailing2007/MathGlide) · [Issues 反馈](https://github.com/Sailing2007/MathGlide/issues) · [Contributing 参与贡献](https://github.com/Sailing2007/MathGlide/blob/main/CONTRIBUTING.md)

Write LaTeX in Markdown, Quarto and LaTeX files in desktop VS Code. Compose an expression with short commands, move through its fields with Tab, and return with Shift+Tab. The result stays editable as ordinary LaTeX.

在 VS Code 中用短写组合公式，用 Tab 和 Shift+Tab 往返编辑。内置词库支持中英文检索，可离线使用，无需 Neovim。

## Try a fraction · 写一个分数

Open a Markdown file in VS Code 1.137 or later. If you use VSCode Neovim, enter Insert mode.

1. Type `dm` on a blank line and press **Tab** for display math. Use `im` for inline math.
2. Type `//` to start a fraction. The cursor moves to the numerator.
3. Type `x jij k2` and press **Tab** to expand. Press **Tab** again to reach the denominator.
4. Type `n` and press **Tab**. The result is `\frac{x_{ij}^{2}}{n}`. **Shift+Tab** takes you back.

在 Markdown 空行输入 `dm` 后按 Tab。连按两次 `/`，输入 `x jij k2`，按一次 Tab 展开，再按一次进入分母。填入 `n` 后按 Tab 离开。

## Find a symbol · 查符号

Run **MathGlide: 查询公式缩写 / Find snippet** from the Command Palette. Search by name, appearance, purpose, symbol or LaTeX command. Try `conditional probability`, `条件概率`, `∑` or `\sigma`. Type `?` to browse templates with parameters. Enter copies the selected shortcut. The copy button copies a worked example when available.

中英文可以混搜。输入 `?` 按主题浏览填参写法，回车复制当前短写，右侧按钮复制示例。公式中输入缩写再按空格，就能看到当前参数。

## Compose a formula · 组合公式

Type the input inside math and press **Tab**. Use spaces between arguments. Braces keep a complex argument together.

| Input | LaTeX | Meaning |
| --- | --- | --- |
| `xjil` | `x_{il}` | Subscript · 下标 |
| `x j{i jk}` | `x_{i_{k}}` | Nested index · 嵌套 |
| `x ji bar kn` | `\overline{x_{i}}^{n}` | Accent and exponent · 修饰与上标 |
| `log e 3` | `\ln 3` | Natural log · 自然对数 |
| `pd 2 f x` | `\frac{\partial^{2} f}{\partial x^{2}}` | Partial derivative · 偏导 |
| `sum1n` | `\sum_{i=1}^{n}` | Summation · 求和 |

Start with `prob A` for probability. Add a second argument for conditional probability, as in `prob A B`. A space after the shortcut shows the argument order. In nested expressions the hint follows the active argument. Use `ultraSnips.parameterHints` to move it to the status bar or turn it off.

## Editing and formatting · 编辑与排版

- Use **Tab** to expand, visit fields and exit delimiters. **Shift+Tab** moves back. Prefix suggestions can reuse formulas in the document.
- Run **MathGlide: 整理当前公式 / Format current equation** to tidy the current formula. Configure `ultraSnips.formatOnMathLeave` for automatic formatting or `ultraSnips.formatOnInsertLeave` with VSCode Neovim.
- In Markdown, try `table` for a table and `h1` through `h6` for headings. Search for `mermaid` to explore diagrams.
- Keep one extension handling the same expansion keys. Existing settings use the `ultraSnips.*` namespace.

## Privacy and workspace trust · 隐私与工作区信任

Built-in search and completion run locally. MathGlide does not save a keystroke history. Navigation stops live in memory while a document is open. Custom snippet files and inline sources execute JavaScript. Use only trusted sources. Restricted Mode skips external sources and uses the built-in library.

内置检索和补全在本机完成，不记录按键历史。自定义词库会执行 JavaScript，请只使用可信来源。受限模式使用内置词库。

[MIT license](https://github.com/Sailing2007/MathGlide/blob/main/LICENSE) · [Upstream credits](https://github.com/Sailing2007/MathGlide/blob/main/UPSTREAM.md) · [Third-party notices](https://github.com/Sailing2007/MathGlide/blob/main/THIRD_PARTY_NOTICES.md)
