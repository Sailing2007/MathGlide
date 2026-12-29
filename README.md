# MathGlide

**English** · [简体中文](https://github.com/Sailing2007/MathGlide/blob/main/README.zh-CN.md)

[Marketplace](https://marketplace.visualstudio.com/items?itemName=zhengze.mathglide) · [Source](https://github.com/Sailing2007/MathGlide) · [Report an issue](https://github.com/Sailing2007/MathGlide/issues) · [Contribute](https://github.com/Sailing2007/MathGlide/blob/main/CONTRIBUTING.md) · [MIT license](https://github.com/Sailing2007/MathGlide/blob/main/LICENSE)

## MathGlide 2

Write standard LaTeX in Markdown, Quarto and LaTeX files in desktop VS Code. Expand shorthand on demand and edit formulas you typed, pasted or reopened.

### Write and revise a formula

1. In Markdown, press **Ctrl+M** or type `im` and press Tab. On a blank line, `dm` and Tab starts a display equation.
2. Type `xjik2` and press **Tab** to get `x_{i}^{2}`. Press **Ctrl+/**, type `y+1`, press **Tab**, then type `+z`. Press **Right** and type a period. The result is `$\frac{x_{i}^{2}}{y+1}+z$.`.
3. For a single expansion use `fr xjik2 rt yjj` and Tab. Try `prob A B`, `sqrt 3 x` or `x jij k2` with Tab to use the shared vocabulary. Run **MathGlide: Find snippet** from the Command Palette to search it.

| Task | Keys |
| --- | --- |
| Empty fraction | `//` then Tab, or `fr` then Tab |
| Move between snippet fields or expand inside one | Tab / Shift+Tab, or Ctrl+; to expand |
| Wrap in a square root, unwrap it or change a fraction to a binomial | Ctrl+R, then Ctrl+. to unwrap or transform |
| Preview an edit to existing LaTeX | Ctrl+J, Left / Right to adjust range, Space to compose, Enter to apply, Esc to cancel |
| Move forward or find an empty argument | Ctrl+L or Ctrl+O. Add Shift to go back |
| Toggle slash fractions for this window | Ctrl+Shift+/. Use Alt+/ for a literal slash while enabled |

With VSCode Neovim in Insert mode use **Ctrl+Alt** (Control+Option on Mac) with M, J, R, L and O. The status bar shows parameter roles and previews. If a fraction cannot be inserted before the denominator arrives, Tab confirms the pending fraction and Esc cancels it. Check the source if the editor reports that the document changed.

### Common inputs

Inside math, type a row from the left column and press Tab. Spaces separate arguments. You can fill missing arguments after expansion.

| Input | LaTeX |
| --- | --- |
| `;;a+b=g` | `\alpha+\beta=\gamma` |
| `fr xjik2 rt yjj` | `\frac{x_{i}^{2}}{\sqrt{y_{j}}}` |
| `sqrt 3 x` | `\sqrt[3]{x}` |
| `prob A B` | `\Pr\left(A\mid B\right)` |

Search Settings for `@ext:zhengze.mathglide`. Set `ultraSnips.parameterHints` to `off` to hide parameter hints. Custom snippet collections replace bundled triggers in trusted workspaces. Review sources first because snippets can execute JavaScript.

### Installation and upgrades

The main branch uses Reforge under the same extension ID, `zhengze.mathglide`. See [Contributing](https://github.com/Sailing2007/MathGlide/blob/main/CONTRIBUTING.md) for local builds. Save your files and run **Developer: Reload Window** after installing. The Marketplace release may lag behind main.

When upgrading from 1.x, use Tab for explicit expansion. Slash is literal by default. Automatic formatting, matrix-specific navigation and edit replay are unavailable. Review custom keybindings that depend on earlier context keys in Keyboard Shortcuts. Existing documents need no conversion.
