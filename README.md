# MathGlide

[![Verify](https://github.com/Sailing2007/MathGlide/actions/workflows/verify.yml/badge.svg?branch=main)](https://github.com/Sailing2007/MathGlide/actions/workflows/verify.yml)
[VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=zhengze.mathglide) · [简体中文](https://github.com/Sailing2007/MathGlide/blob/main/README.zh-CN.md)

Write and edit LaTeX in **Markdown, Quarto and LaTeX** files in VS Code.

Type `sum i=1 n aji/bji` inside a formula and press <kbd>Tab</kbd>.

```latex
\sum_{i=1}^{n} \frac{a_{i}}{b_{i}}
```

Keep typing at the end of the sum. You can also reopen the file, select a term and wrap it in a square root. MathGlide reads the LaTeX in your document, so the same edits work on handwritten and pasted formulas.

## Install

Search for `@id:zhengze.mathglide` in the Extensions view of desktop VS Code.

This guide covers **2.17** on `main`. If the Marketplace offers an earlier version, [build a VSIX from source](https://github.com/Sailing2007/MathGlide/blob/main/CONTRIBUTING.md#build-a-vsix).

## Write your first equation

Open a Markdown file and type `Let ` with a trailing space.

1. Type `mk` at a word boundary. MathGlide puts the cursor between two dollar signs.
2. Type `fr xjik2 rt yjj` and press <kbd>Tab</kbd>. Here `fr` takes two arguments. The second is itself a square root, `rt yjj`.
3. Type `+z`, press <kbd>Right</kbd> to leave math and type a period.

```markdown
Let $\frac{x_{i}^{2}}{\sqrt{y_{j}}}+z$.
```

Prefer to build a fraction as you go? Type `x`, press **Ctrl+/**, type `y+1` and press **Tab**. Continue with `+z` to get `\frac{x}{y+1}+z`. With the built-in snippets, `x/y` followed by **Tab** also works. Use **Alt+/** for a literal slash or disable `ultraSnips.autoFraction.enabled`.

Press **Tab** after the last term of display math to move past the closing `$$`, even on the next line. Inside brackets or `\boxed{…}`, press **Tab** to leave the current pair first. For example, pressing **Tab** just after `x` in `\left(x\,\right)` skips the spacing command and the closing delimiter. In Markdown math, typing `x<[y]` removes the editor’s automatic `>` and keeps existing comparisons intact.

At a text boundary, `mk` opens inline math automatically. On a blank line, `dm` opens display math. Disable `ultraSnips.autoMathEntry` to require **Tab**. Press **Shift+Tab** just after the closing delimiter to return to the formula.

### From a fraction back to prose

Type `;m0I/2;pr` in inline math and press **Tab** to finish the denominator. The result is `\frac{\mu_{0}I}{2\pi r}`. Press **Tab** again at the closing `$` to return to prose.

- Alternatively, type `fr ;mj0I 2;pr` and press **Tab**. The numeric index ends at `0`. To include `I` in the index, write `;mj{0I}`.
- Append `hat`, `bar`, `ddot`, `avec` or `vv` to one letter. For example, `xhat` gives `\hat{x}` and `;avv` gives `\boldsymbol{\alpha}`.
- `x12` becomes `x_{12}` automatically. Type primes directly. After `f'(x)`, pressing `/` uses the entire derivative as the numerator. Both `sq(x)` and `rt(x)` produce a square root. Plain `sq` followed by **Tab** still gives `\square`.
- For a square root in the numerator, type `rt x` and press **Ctrl+/** to start the denominator.

## Shorthand

Use spaces to separate arguments. Press **Tab** to expand.

| Input | LaTeX |
| --- | --- |
| `xjik2` | `x_{i}^{2}` |
| `;;a+b=g` | `\alpha+\beta=\gamma` |
| `sqrt 3 x` | `\sqrt[3]{x}` |
| `prob A B` | `\Pr\left(A\mid B\right)` |
| `int 0 1 dt/1+t^2` | `\int_{0}^{1} \frac{dt}{1+t^2}` |
| `pm a b c d` | `\begin{pmatrix} a & b \\ c & d \end{pmatrix}` |

Run **MathGlide: Find snippet** from the Command Palette to search by name. For an empty fraction, type `//` to start in the numerator. Move between fields with **Tab** and **Shift+Tab**. Tab also expands common codes inside fields. Press **Ctrl+;** to request expansion explicitly, including when the suggestion list is visible.

### Write a derivation across rows

Start on a blank line. Press **Tab** after each group. Type `(nablaxxF)` without spaces. The **Tab** after `;m` moves to the next row even if the symbol is still expanding.

```text
chain2   iint   S   (nablaxxF)   A   ;m   y
```

`chain2` starts a two-line derivation. The status bar shows the region, integrand and differential for `iint`. Pressing Tab after `A` moves directly to the right of the first equals sign. Fill the two remaining fields to leave the display.

```latex
$$
\begin{aligned}
\iint_{S} (\nabla \times F)\mathrm{d}A &= \mu \\
&= y
\end{aligned}
$$
```

Use `nabla` for the operator alone, `grad` for a gradient with an editable function, or `curl` for a curl with a vector field. For a cross product, `xx` expands automatically after `nabla` or a single bold vector. On its own, use `xx` and **Tab**.

Type `F=q(E+vxxB)`, `E=-nabla(V)` or `xdot+xddot` without Tab. After a single letter, `xx` waits for an uppercase variable, Greek shortcut or opening parenthesis. Existing triggers such as `tdot`, `qdot`, `odot` and `vdots` keep their meanings. Use `dt` and **Tab** for an explicit dot accent.

### One argument per line

In inline or display math, type `sum`. Press **Tab** to open the snippet or **Enter** to fill arguments on separate lines. Follow the active argument in the status bar. The blank line below omits the upper limit. Press **Tab** after the last line.

```latex
sum
i<j

(\sigma_{j}-\sigma_{i})^{2}
```

This produces `\sum_{i<j} (\sigma_{j}-\sigma_{i})^{2}`. The single-line equivalent is `sum i<j {} (\sigma_{j}-\sigma_{i})^{2}`. Either limit of a sum or integral may be empty.

For `chain2`, enter the initial expression followed by the two right-hand sides. Spaces inside each line are preserved.

```latex
chain2
ujd
\frac{1}{2}\sum_{i} s_{i}e_{i}
\frac{1}{4G}\sum_{i}(\sigma_{i}-\sigma_{m})^{2}
```

Press **Tab** to create two aligned rows starting with `u_{d}`. Undo once to recover the original lines. A nested `fr` on its own line takes the next two lines as numerator and denominator. With compact input enabled, supported built-ins show an **Enter** hint in the status bar.

Try `fr`, **Enter**, `x`, **Tab** after an equals sign. The cursor lands in the denominator. Continue with `rt`, **Tab**, `y`, **Tab** for `\frac{x}{\sqrt{y}}`. You can edit an earlier line before committing. Later arguments are included. In a numerator, **Tab** steps over a closing parenthesis or square bracket before advancing.

**The current line gets the first Tab.** Type `fr`, **Enter**, `xji`, **Tab**. Only `xji` expands to `x_{i}`. Continue the numerator with `+y`, then press **Enter** for another line or **Tab** to open the fraction at the denominator.

Type `A sin kx+B cos kx` for a wave function. A space after `sin` or `cos` adds the backslash and leaves `kx` intact. After `\sigma`, type ` js` and press **Tab** for `\sigma_{s}`.

### Markdown tables

Tables work without a separate extension. On a blank line, `table` and **Tab** give you three columns and two data rows. For a custom size, type `table1x2` and press **Tab**. Fill both headers, then the two data cells. When you return, **Tab** and **Shift+Tab** skip the separator row and align columns. **Tab** in the last cell appends a row. Math inside a cell retains its own shortcuts.

Press **Ctrl+Alt+J** in a text cell to format the table, insert or move columns, or change alignment. To convert CSV or TSV, select whole lines including the header and press the same shortcut. Use rectangular data with no multiline fields.

Right-click and choose **MathGlide · Markdown Table** or search the Command Palette for **MathGlide Table**. **Format All Tables** skips code blocks and can be undone in one step. To keep manual spacing, choose **Next Cell without Formatting** or **Previous Cell without Formatting**, or disable `ultraSnips.table.formatOnTab`.

### Writing nested expressions

In Markdown or Quarto, type `fr rt x y` inside `$…$` and press **→** to return to prose. When the status bar shows the right arrow, leaving the formula also writes `\frac{\sqrt{x}}{y}`. Type `fr rt x y=rt z` to expand both sides at once. Press **Ctrl+Shift+L** just after the closing dollar to go back inside.

- To continue outside the fraction with `+z`, press **Tab** first. In `fr x y+z`, the entire `y+z` belongs to the denominator.
- In a numerator field, type `rt x` and press **Tab** once to expand the root and move to the denominator. Use `rt(x)+z` to keep writing in the numerator.
- Exit expansion applies to complete calls typed in place. Use **Tab** for pasted input, missing fields and vocabulary-specific forms such as `sum k0 oo ajk`.

Type `fr(rt(x+1),fr(a,b))+z` straight through in math mode, without spaces or **Tab**.

```latex
\frac{\sqrt{x+1}}{\frac{a}{b}}+z
```

Commas separate arguments at the same level. The outer closing parenthesis commits the whole expression, so `f(a,b)` stays together in `fr(f(a,b),y)`. This works with `fr(x,y)`, `rt(x)`, `sum(i=1,n,x)` and `int(0,1,x)`. The status bar shows the current argument.

To fill one field at a time, type `fr` **Tab** `rt` **Tab** `x`.

- Press **Tab** to go straight to the denominator. Type `y` and press **Tab** to continue outside the fraction.
- Press **→** to leave just the root. Type `+z` in the numerator, then press **Tab** for the denominator.

After reopening the file, **Tab** still advances at the end of a root or fraction field. Matching abbreviations expand first. Use **Ctrl+L** to move explicitly and **Ctrl+Shift+L** to go back.

### Which codes expand automatically?

Keep typing through operators and function calls. In an active snippet, **Tab** after an automatic symbol moves to the next field.

| Type without Tab or spaces | LaTeX |
| --- | --- |
| `sin(x)sr+cos(x)sr<=1` | `\sin(x)^{2}+\cos(x)^{2}\le 1` |
| `(x+y)cb` | `(x+y)^{3}` |
| `(nablaxxBvv)**Svv` | `(\nabla \times \boldsymbol{B})\cdot \boldsymbol{S}` |
| `Bvv1sr+;a2cb+Ainvs` | `\boldsymbol{B}_{1}^{2}+\alpha_{2}^{3}+A^{-1}` |
| `(x1+;a2).rt.box` | `\boxed{\sqrt{(x_{1}+\alpha_{2})}}` |

Chain an accent, a numeric subscript and a power in that order. Use `sr`, `cb` or `invs` for powers 2, 3 or −1. Inside inline math, type `fr rt x1sr ;a2sr` and press **Right** to get `\frac{\sqrt{x_{1}^{2}}}{\alpha_{2}^{2}}` and return to prose.

To edit existing math, put the cursor just after a complete term. Type `.rt` for a root, `.box` for a box, or `.bar`, `.hat` or `.vv` for an overline, hat or bold vector. `a+b.box` boxes only `b`. Use `(a+b).box` to box the whole sum.

**To widen the scope**, type a second dot. `a+b..box` produces `\boxed{a+b}` without selecting the sum or inserting parentheses. The same applies to `..rt`, `..hat`, `..bar` and `..vv`. The range runs from the start of the current argument, cell or right-hand side to the cursor.

Pause after `.` or `..` to see the target and available edits in the status bar. In an empty alignment cell, the status bar suggests edits based on the cell above.

| Type continuously | LaTeX |
| --- | --- |
| `v=v1sr.sum3..rt` | `v=\sqrt{v_{1}^{2}+v_{2}^{2}+v_{3}^{2}}` |
| `W=F1s1.sum3` | `W=F_{1}s_{1}+F_{2}s_{2}+F_{3}s_{3}` |
| Append `.sum2` to `E_x^{2}` | `E_x^{2}+E_y^{2}` |

`.sum2` and `.sum3` repeat the last term. Its subscripts must all be `1` or all be `x`. They advance through numbers or coordinate axes. Mixed indices, integrals and terms following a minus sign are left alone.

The opening parenthesis triggers functions such as `sin`, `log` and `exp`. Search shows **Auto**, the required context, or **Manual**. With the built-in snippets, typing `**` in math gives `\cdot`. Greek codes such as `;m` and `;;f` give `\mu` and `\varphi`. Undo once to restore the original input. Pasted strings stay literal. Inside a pending argument, a Greek command may temporarily end in `{}` to separate it from the next letter. Turn off `ultraSnips.autoSymbols` to disable automatic symbols and parenthesized calls.

Type `Bvv**Svv` straight through to get `\boldsymbol{B}\cdot \boldsymbol{S}`. The `vv` suffix expands after a single letter. On its own, `vv` followed by **Tab** opens an empty vector field.

For circulation, use `cint` or build the integrand inside `oint`. Press **Tab** after each group below. Type `Bvv**dvec` as one group.

```text
oint   S   Bvv**dvec   S
```

This produces `\oint_{S} \boldsymbol{B}\cdot \mathrm{d}\boldsymbol{S}`.

### Continue from the row above

Type at the start of an empty cell in `aligned`, `align` or `split`. MathGlide reads the source in the cell immediately above and keeps the current row’s relation sign. This also works after reopening the file.

| Cell above | Type | Result |
| --- | --- | --- |
| `F_1 s_1` | `.up` | `F_1 s_1` |
| `F_1 s_1` | `.u2` | `F_2 s_2` |
| `\frac{U^2}{R}` | `.ud(R1+R2)` | `\frac{U^2}{R_{1}+R_{2}}` |
| `\frac{U^2}{R}` | `.un(Vsr)` | `\frac{V^{2}}{R}` |
| `2mg(h_1-h_2)` | `.uc(3)` | `3mg(h_1-h_2)` |

Use `.un` for the numerator and `.ud` for the denominator of a single outermost fraction. Use `.uc` to replace the leading number, variable or fraction in a product, including an attached leading sign. Nested calls such as `fr` and `rt` expand with the replacement when you close the outer parentheses. Ambiguous targets leave the input unchanged.

Replace `2` in `.u2` with any single digit or `x`, `y`, `z`. Reindexing requires matching subscripts. Use `.up` to copy mixed indices unchanged.

### Return to a matrix or piecewise function

In an empty `bmatrix`, press **a Tab b Enter c Tab d Shift+Enter** to write two rows and leave the matrix. Outside an active snippet, **Tab** at a cell end prefers existing cells. At the end of the first row or a shorter new row, it adds `&`. **Enter** starts a row and **Shift+Enter** leaves the environment.

In display math, type `mat2x3` and press **Tab** for two rows and three columns. Use `pmat2` for a square matrix in parentheses, `det2` for a determinant, `cases2` for a piecewise function and `align2` for two equations. Type `mat2` or `cases2` on the right of an equation and press **Tab** to nest it.

After reopening a file or pressing Esc to end a snippet, you can keep filling the original LaTeX.

- At a cell boundary, **Tab / Shift+Tab** moves forward or back. Tab expands a matching code first. The status bar identifies the row and column or the expression and condition in a case.
- **Ctrl+L / Ctrl+Shift+L** moves through the structure. Press **Ctrl+Shift+L** after `\end{...}` to return to the last cell. This also works after the closing `$$` when the environment ends the display.
- **Ctrl+O / Ctrl+Shift+O** jumps to the next or previous empty field, including blank cells in nested matrices and empty fraction arguments.

## Edit an existing formula

Select `a+b` in `$a+b=c$` and press **Ctrl+R** to get `$\sqrt{a+b}=c$`. For a larger edit, press **Ctrl+Alt+J**. Use **Right** to widen the range, **Left** to step back and **Space** to combine actions. **Enter** applies the preview. **Esc** cancels it.

Select a complete math expression and press **Ctrl+Alt+J**, then **Shift+U** for an underbrace, **Shift+O** for an overbrace, **Shift+B** for a box or **Shift+C** for cancellation (requires the `cancel` package). Type a brace label and press **Tab** to continue. Lowercase letters still search. Enable `ultraSnips.selectionShortcuts` to skip **Ctrl+Alt+J**. It defaults to off so uppercase variables can replace selections.

Type `ubr` in the preview and press **Enter**. The selection becomes `\underbrace{a+b}_{}` with the cursor in the empty label. Type `n`, then **Tab** to continue. Use `obr` for an overbrace, `box` for a box or `can` for a cancellation mark (requires the `cancel` package in LaTeX). With no selection these actions wrap the whole recognized equation, stopping at row or column boundaries. Use `unbox` or `uncancel` to remove an outer box or cancellation mark from the equation.

Search for `size` to toggle sizing for parentheses or square brackets. MathGlide turns `(\frac{x}{y})` into `\left(\frac{x}{y}\right)` as you **Tab** out. To disable this, turn off `ultraSnips.bracketEnlargement.enabled` (requires the built-in library and Tab out). Only the pair you leave changes. Set `triggers` to recognized command names and `insertSpaces` to add inner spaces.

| Action | Keys |
| --- | --- |
| Start inline or display math | **Ctrl+M** or `mk`, `dm` on a blank line |
| Advance through a formula or leave inline math at its end | **Ctrl+L** |
| Find the next empty argument | **Ctrl+O** |
| Move in reverse | Add **Shift** to either movement |
| Unwrap a square root or switch between a fraction and a binomial | **Ctrl+.** |
| Toggle slash fractions for this window | **Ctrl+Shift+/**. **Alt+/** inserts a literal slash in either mode |

On macOS, Ctrl means Control. With VSCode Neovim in Insert mode, use **Ctrl+Alt** (Control+Option on Mac) with M, J, R, L and O.

### Keep editing

- Press **Ctrl+.** after `\left(x+y\right)` to get `\left[x+y\right]`. Press it again to switch back. Plain parentheses and square brackets work too.
- In `\sqrt[3]{x}`, press **Ctrl+L** after 3 to reach the end of x. Type `+y` and press **Ctrl+L** to leave the root.
- At the end of a cell in `matrix`, `pmatrix`, `bmatrix` or `cases`, press **Ctrl+L** to reach the end of the next cell. **Ctrl+Shift+L** goes back. Inside a fraction, movement stays local first.
- Type `(a_1+b_1)+@2 3` and press **Tab** to get `(a_1+b_1)+(a_2+b_2)+(a_3+b_3)`. The parentheses define the group to copy.

## Settings

Search Settings for `@ext:zhengze.mathglide`.

- `ultraSnips.parameterHints` shows the current argument in the status bar. Set it to `off` to hide hints.
- `ultraSnips.spaceAfterInlineMath` separates adjacent Han characters and inline math in Markdown and Quarto. It also handles phrases typed or retyped immediately after the closing delimiter.
- `ultraSnips.snippets.files` sets a custom collection in place of bundled triggers. Review these files before trusting them. They can run JavaScript. Restricted Mode uses the bundled collection.

## Contributing

[Report a bug](https://github.com/Sailing2007/MathGlide/issues/new) with the starting text, cursor position and keys you pressed. See the [contributing guide](https://github.com/Sailing2007/MathGlide/blob/main/CONTRIBUTING.md) to run the extension and tests.

[MIT](https://github.com/Sailing2007/MathGlide/blob/main/LICENSE) · Adapted from [Obsidian LaTeX Suite](https://github.com/artisticat1/obsidian-latex-suite). See [upstream credits](https://github.com/Sailing2007/MathGlide/blob/main/UPSTREAM.md) and [third-party notices](https://github.com/Sailing2007/MathGlide/blob/main/THIRD_PARTY_NOTICES.md).
