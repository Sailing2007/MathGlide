# MathGlide

**English** · [简体中文](https://github.com/Sailing2007/MathGlide/blob/main/README.zh-CN.md)

[Install for VS Code](https://marketplace.visualstudio.com/items?itemName=zhengze.mathglide) · [Source](https://github.com/Sailing2007/MathGlide) · [Report an issue](https://github.com/Sailing2007/MathGlide/issues) · [Contribute](https://github.com/Sailing2007/MathGlide/blob/main/CONTRIBUTING.md) · [MIT license](https://github.com/Sailing2007/MathGlide/blob/main/LICENSE)

## Reforge on main

The local build from main opens in **Reforge**. The Marketplace release still uses the Classic workflow documented below. Both use the extension ID `zhengze.mathglide`. After installing the local VSIX, save your files and run **Developer: Reload Window**. Use just one input engine per window.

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

**Compatibility.** Reforge prioritizes explicit input. Classic automatic replacements, live field suggestions, formatting, matrix navigation and saved edit replay are still being migrated. Use **MathGlide: Switch Reforge / Classic and Reload Window** after saving to switch in either direction. The application setting `ultraSnips.engine` accepts `reforge` or `classic`. Switching retains your existing settings and does not rewrite documents.

## Classic and Marketplace guide

Compose LaTeX as you write in Markdown, Quarto and LaTeX files. Type `x jij k2` and press **Tab** to get `x_{ij}^{2}`. Use the same gesture inside fractions, matrices and integrals. The output stays editable as plain LaTeX.

## Your first fraction

Open a Markdown file in desktop VS Code 1.137 or later. If you use VSCode Neovim, switch to Insert mode. Disable conflicting expansion shortcuts in other extensions.

1. On a blank line, type `dm` and press **Tab** for display math. Inside a sentence, use `im` instead.
2. Type `//`. The cursor moves into the numerator.
3. Type `x jij k2` and press **Tab** to expand. Press **Tab** again to reach the denominator.
4. Type `n` and press **Tab** to leave the fraction. The result is `\frac{x_{ij}^{2}}{n}`.

Press **Shift+Tab** to go back. You can also start inside an existing `$…$` or `$$…$$` expression.

## Find a symbol

Open the Command Palette with **Cmd+Shift+P** on macOS or **Ctrl+Shift+P** on Windows and Linux. Run **MathGlide: Find snippet**. Leave the box empty to browse by topic.

| Try searching for | What to look for |
| --- | --- |
| `conditional probability` | A ready-to-use example, `prob A B` |
| `partial derivative` | The template `pd` and its argument order |
| `vector norm` | The vector and optional order |
| `sigma`, `simga`, `∑` | Greek letters and summation |
| `logb` | The current spelling, `log`, with an example |
| `?integral` | Only templates with parameters |
| `short forms` | Compact shortcuts |

A row describes one concept. Move through the list to see an example in the title bar. Press **Enter** to copy the text at the start of a row. Use the copy button for the worked example. Browse **Related** for nearby ideas or **More matches** for less certain results.

Search accepts English, Chinese, symbols and LaTeX commands in either interface language. Common concepts also have Spanish, French, German and Japanese search terms. The interface follows VS Code and defaults to English outside Chinese locales.

Hover over `sum`, `sum1n` or `\sum` in math to check the argument order without leaving the editor.

### Reuse a nearby expression

If you have already written `\sigma_{i}`, type `sig` in another equation. Pick the expression from VS Code suggestions or choose **Edit** to replace its index. Press **Esc** to dismiss suggestions. To open them manually, press **Control+.** on macOS or **Ctrl+Alt+.** on Windows and Linux.

Suggestions start after two letters or a variable and underscore. MathGlide searches up to 8,192 characters on either side of the cursor and removes duplicates. A matching shortcut appears alongside the suggestion when available.

**Edit a fraction or constrained derivative.** With `\frac{x_{i}}{y_{j}}` nearby, type `fr`, open suggestions and choose **Edit** on the whole fraction to visit the numerator and denominator. After expanding `cpd G T p` with Tab, type `cpd` in another equation and press **Control+.** (Windows/Linux **Ctrl+Alt+.**). Choose **Edit** on the previous expression, type H over G, then press Tab to visit T and p. Tab alone still expands the shortcut.

**Continue a derivation.** In `aligned`, `align` or `align*`, try `a &= x_{i}+1 \\` followed by `b &= ` on the next line. Open suggestions manually and choose **Previous right-hand side** to insert `x_{i}+1`. Use one top-level `&=` per line and leave the current right side empty. Chained equalities, comments and unbalanced groups suppress this suggestion.

### Select parts of an existing equation

Place the caret after i in `\frac{x_{i}+1}{\sqrt{y}}`. Repeat VS Code’s **Expand Selection** to select i, `x_{i}`, `x_{i}+1` and the whole fraction. Typing z with the numerator selected preserves the denominator. This works on pasted or reopened equations too.

Press **Control+Shift+Command+Right** on macOS or **Shift+Alt+Right** on Windows/Linux. Use Left instead of Right to shrink. Other language extensions may contribute intermediate ranges.

**Extend the last row.** In the same environments, put the caret at the end of the last right-hand side. Press **Control+.** (Windows/Linux **Ctrl+Alt+.**) and pick **Continue**. The suggestion inserts the row break, a new `&= ` and a copy of the current right side. Enter and Tab keep their usual behavior.

Continuation also preserves relations such as `&\le`, `&\geq` and `&\approx`. When a denominator changes from `(k+10)` to `(k+11)`, **Edit changed fields** selects 11 on the new row for you to replace. A saved template matching the entire right-hand side takes priority. Changing the relation ends the comparison.

```latex
a &= x_{1}+y_{1} \\
  &= x_{2}+y_{2}
```

Choose **Continue · Edit with linked subscripts** and type 3 once to get `&= x_{3}+y_{3}`. Only simple braced subscripts that changed together from the same old value to the same new one in the same scope qualify. Choose **Continue · Reuse right-hand side** for a plain copy. If a row already exists, open suggestions on its empty right side. Multi-letter prefixes retain their usual suggestions. Add a trailing space to request continuation there.

### Revisit arguments and edit repeated expressions

Right-click inside an existing equation or search for MathGlide in the Command Palette.

- **Revisit Math Parameters** selects the current argument. In `\frac{x+1}{n}`, replace the numerator, press **Tab** to select n and **Shift+Tab** to go back. Tab after the last field exits. **Esc** ends the visit. Moving between fields leaves the source unchanged. Try roots, scripts and constrained derivatives too. The status bar shows progress unless parameter hints are off.
- **Select Matching Math Parameters** on the first i in `x_{i}+y_{i}+z^{i}` selects both subscripts. Check the selections, then type j to get `x_{j}+y_{j}+z^{i}`. Undo once to restore both. Matching uses the same literal value, role and brace style within one sibling group. Row breaks, cell delimiters and operators such as sums separate groups. Press Esc to dismiss multiple cursors.
- **Edit changed fields** appears in manual suggestions. In `aligned`, write `a &= x_{1}+b \\` and `b &= x_{2}+b \\` on separate lines. After `c &= `, press **Control+.** (Windows/Linux **Ctrl+Alt+.**), choose `x_{□}+b` and type 3 to get `x_{3}+b`. The square appears only in the preview. You can also expand `cpd G T p` and `cpd H T p`, then type `cpd` and open suggestions to change just the function.

MathGlide compares two compatible examples in this document and offers at most one temporary pattern. Fields stay independent unless you choose the linked subscripts suggestion. For nearby terms, **Edit** takes precedence when both choices have identical stops. Incomplete groups or unfamiliar macros may be skipped.

### Keep the structure and fill only what changes

Press **Ctrl+.** on macOS or **Ctrl+Alt+.** on Windows and Linux. With a selection, choose a scope. At a caret, open math suggestions.

1. In `\int_{0}^{1} \frac{\sqrt{x_{i}^{2}+1}}{1+t^{2}}\,\mathrm{d}t`, select `i` and the final `t` with multiple selections. Press the shortcut and choose the integral with two □ marks. The original stays intact.
2. In an empty equation in the same document, press the same shortcut, choose the temporary template and press **Enter**. Type `vk2` and press **Tab** to expand the index to `v^{2}` and select the final `t`. The denominator keeps its own `t`. To change both together, select both when saving and choose **Link selected symbols**.
3. Select a whole fraction to expose its numerator and denominator. Selections can span matrix cells. Insert multiline templates in display math. Templates support up to 16 selections and 2048 UTF-16 code units. Linked and multiline fields use native snippet navigation.

**Repeat a field change.** Run **Revisit Math Parameters** on the first `S` in `x_{i}^{S}+y_{j}^{S}`. Type `L` and press Tab to finish the visit. At the end of the second term, run **Replay last structural edit** to get `y_{j}^{L}`. Open suggestions manually to preview up to two applicable edits. Only simple changes such as single letters, short integers or paired indices are retained on Tab exit. Each changed field must have the same role, position and original value. The operation skips `y_{j}^{Q}`. Esc ends tracking without reverting your typing.

**Replay a modifier.** Expand `xk2` with **Tab**, then open suggestions after `y_{j}` to pick `y_{j}^{2}`. Select the entire sum `u+v` to replay as `\left(u+v\right)^{2}`. Select its terms separately and run **Replay last structural edit** to get `u^{2}+v^{2}`. Undo once to restore both. Replay recognizes specific postfix operations and keeps your saved template separate.

**Move straight to a blank.** With the caret marked by | in `\sqrt[3|]{}` or `x_{i|}^{}`, one **Tab** enters the empty radicand or exponent. Filled arguments keep their stops.

Each open document holds one explicit template and up to three recent reusable edits in memory. Run **Clear template and replay in this document**, close the document or disable the setting to discard them.

## Subscripts, superscripts and accents

Use `j` for a subscript and `k` for a superscript. One space starts a new segment. Braces group nested segments. Press **Tab** to expand the expression.

| Input | LaTeX | Rule |
| --- | --- | --- |
| `xjil` | `x_{il}` | A multi-letter index |
| `xjik2` | `x_{i}^{2}` | Change direction in a compact expression |
| `x jij ki` | `x_{ij}^{i}` | Only the first letter of each spaced segment sets its direction |
| `jik kal` | `_{ik}^{al}` | Append scripts to an existing expression |
| `x ji jl kn` | `x_{il}^{n}` | Merge segments at the same level |
| `x j(i+1) k(n-1)` | `x_{i+1}^{n-1}` | Group arithmetic |
| `x j{i jk}` | `x_{i_{k}}` | Nest a second index |
| `ji{jk} ka{kal}` | `_{i_{k}}^{a^{al}}` | Nest both scripts |
| `kL,*` | `^{L,*}` | Keep punctuation inside the script |
| `x j\alpha ki` | `x_{\alpha}^{i}` | Use a TeX command |
| `x ji bar kn` | `\overline{x_{i}}^{n}` | Apply an accent before the power |
| `ji{hat}` | `_{\hat{i}}` | Accent only the index |

### Control the scope

- **Continue a segment.** Use `x jikn` for `x_{ikn}`. The space before the segment keeps the interior `k` literal.
- **Close a group.** Matching colors indicate depth. Fainter virtual closing braces show what Tab will complete. Type `i ji{jj{jk` and press Tab to get `i_{i_{j_{k}}}`. Type a closing brace yourself to resume at the outer level.
- **Finish a complete expression.** At the outermost level, two spaces expand and leave one ordinary space. Use Tab inside parentheses, unfinished groups or template fields. Plain text, decimal points and `\text{…}` stay literal.
- **Work inside a field.** Type `xsb` to enter the subscript, then `y ji kn` and Tab for `x_{y_{i}^{n}}`. Press Tab again to leave. Use `sp` for superscripts.

### Expand a selection

In `s ji{jj{jk}}`, select just `jk` and press Tab. You get `s ji{jj{_{k}}}`. Press Tab again for `s_{i_{j_{k}}}`. Each step has its own undo. You can mix existing TeX with shortcuts, as in `x j{a_{i}+b} kn`. In Neovim modes that reserve Tab, run **MathGlide: Expand selected notation**.

### Combine modifiers

Modifiers apply from left to right. Compare `x norm k2`, the square of a norm, with `x k2 norm`, the norm of a square. Try `(a+b) abs sqrt` to take the square root of an absolute value.

| Purpose | Shortcuts |
| --- | --- |
| Absolute value, norm, floor, ceiling | `abs`, `norm`, `floor`, `ceil` |
| Hat, bar, tilde, wide hat, wide tilde | `hat`, `bar`, `til`, `wh`, `wt` |
| Vector arrow, bold vector, dot, double dot | `avec`, `vv`, `dt`, `ddot` |
| Underline, box, square root | `ul`, `box`, `sqrt` |
| Bold, blackboard bold, upright | `bf`, `bb`, `rm` |

## Templates with arguments

Type a shortcut and one space to see the arguments. The current field is highlighted. Press Tab at any point to fill the remaining fields interactively. Hints move to the status bar when space is tight.

| Input | Next step |
| --- | --- |
| `prob A` | Add ` B` to condition on B |
| `ev X` | Add ` Y` for conditional expectation |
| `norm x 2` | Give the norm an order |
| `set x {x>0}` | Include a set condition |
| `sqrt 3 x` | Take a cube root |
| `log e 3` | Expand to `\ln 3` |
| `log 10 x` | Expand to `\lg x` |
| `log 2 xji` | Expand to `\log_{2} x_{i}` |
| `log e {x+1}` | Group the argument as `\ln \left(x+1\right)` |

### Reuse a variable or bound

Separate arguments with spaces, or press **Tab** to open the template and fill one field at a time. Both paths use earlier arguments to suggest an omitted variable. The suggested value stays selected. Press **Tab** again to keep it or type over it. Explicit arguments take priority. Use `?` to keep the original placeholder and default.

| Type, then press Tab | Selected value |
| --- | --- |
| `int01 tk2` | t in the differential after `t^{2}` |
| `pd f(u)` | u as the differentiation variable |
| `cpd G(T,V) T` | V as the variable held constant |
| `sum1n binom n` | i as the lower entry of the binomial |
| `sum1n binom n ?` | k from the original template |

Try `int01` → **Tab** → `tk2` → **Tab**. You get `\int_{0}^{1} t^{2}\mathrm{d}t` with the final t selected. When one complete shortcut fills a field and another argument follows, the same **Tab** expands it and advances. Partial matches, unfinished groups and child placeholders keep you inside.

- `sum` → **Tab** → `k1` → **Tab** fills in `k=1` and selects the upper bound. This also works for products. Numeric subscripts still work elsewhere.
- `pd` → **Tab** → `f(t,u)` → **Tab** leaves x selected. Press **Control+.** (Windows/Linux **Ctrl+Alt+.**) and choose t or u with **Enter**. If you type your own variable, going back with **Shift+Tab** to change the function preserves your choice.

After `int01 f(t,u)` and a space, the hint lists both t and u. Type the variable or press **Control+.** (Windows/Linux **Ctrl+Alt+.**), choose with the arrow keys, press **Enter**, then **Tab** to expand.

If you wrote `f(t)` earlier, try `pd f` and a space, then open suggestions for t. Limits with the same variable and sums with the same starting index can reuse earlier targets and upper bounds. After `sumk1n a`, open suggestions for `a_{k}`. Typing `a_` directly after `\sum_{k=1}^{n}` can also suggest it.

Parameter suggestions check up to 4,096 preceding characters, favoring the current equation, then frequency, proximity and recent choices. Up to three values appear. Document frequencies are calculated per request. Stepwise assistance tracks only unambiguous single selections in the current built-in template. Disable `ultraSnips.contextualParameters` to restore fixed defaults, ordinary suggestions and separate Tab steps.

### Build a complex equation from scratch

**Spaces separate arguments, braces set scope and ? leaves a field open.** Use `frac` with two arguments. The usual `//` for an empty fraction and `/` after a numerator still work.

Three routes produce `\frac{\int_{0}^{1} \sqrt{1+t^{2}}\mathrm{d}t}{\sum_{i=1}^{n} a_{i}}`.

- **One pass.** Type `frac {int01 {sqrt {1+tk2}} t} {sum1n aji}` and press **Tab**.
- **Start with the structure.** Expand `frac {int01 {sqrt ?}} {sum1n}`. Type `1+t^{2}` in the radical. **Tab** selects the suggested differential variable t. **Tab** again enters the summand. Type `aji` and press **Tab**.
- **One field at a time.** Type `frac`, `int01` and `sqrt {1+tk2}`, pressing **Tab** after each. Accept the selected t with **Tab**, then expand `sum1n aji` in the denominator.

To multiply templates inside one argument, place their braced calls side by side. Expand this line with one **Tab**. The space in the exponent separates k from `xk2`.

```text
limnoo sumk1n {frac 1 n}{int01 {frac ek{-k xk2} {sqrt {1+xk2}}} x}
```

```latex
\lim_{n\to \infty} \sum_{k=1}^{n} \frac{1}{n}\int_{0}^{1} \frac{e^{-k x^{2}}}{\sqrt{1+x^{2}}}\mathrm{d}x
```

One expansion scans up to 512 UTF-16 code units and 10 levels of template calls. Build longer expressions in stages. Recursive calls support static templates with declared arguments and the following size-based layouts.

**Write only the changes.** A space separates arguments and braces group a child expression. Use `?` for a field to fill later, a standalone `.` to copy the corresponding argument from the adjacent matching structure, and `{}` to omit the upper bound of a sum or product. Press **Tab** to expand. Decimal points keep their ordinary meaning.

| Type | Result |
| --- | --- |
| `sum k {} ajk` | `\sum_{k} a_{k}`. With `sum k` the upper bound remains editable |
| `sum1n aji+sum . m .` | Reuse the lower bound and summand with a new upper bound |
| `pd f j+pd . k` | Two partial derivatives of f with respect to j and k |
| `int01 {frac 1 t} t+int . . {frac . u} u` | Copy both limits and the inner numerator. Supply the new denominator and integration variable |
| `int01 f t+int . . ? .` | Visit only the second integrand |
| `iseq Tk1` | `T^{1},T^{2},\ldots,T^{n}` with no punctuation stops |
| `iseq {frac 1 Tjm,i} n +` | Add fractions whose denominators run from `T_{m,1}` through `T_{m,n}` |
| `iseq Tk1 n ?` | Select all three commas. Type a semicolon once to replace them together |

**Write a nested expression in one pass.** For complete child calls with a clear argument count, enter the outer operator first. Press **Tab** once at the end.

| Type | Result |
| --- | --- |
| `int01 frac 1 sqrt x x` | `\int_{0}^{1} \frac{1}{\sqrt{x}}\mathrm{d}x` |
| `frac pd f x pd g y` | A partial derivative in each half of the fraction |
| `mat2 frac 1 t sqrt x pd f x 0` | A fraction, root, partial derivative and 0 in four cells |
| `int01 frac 1 ?1 ?1` | Fill the denominator and integration variable together |
| `frac aj?1,?2 bj?2,?1` | Fill i, advance and fill j to get `\frac{a_{i,j}}{b_{j,i}}` |
| `iseq {frac xj?1 yj?1} n +` | Both indices vary together through 1, 2 and n |

**Start inside and add layers later.** Append `|>` and a wrapper on the same line. Spaces around `|>` are optional. Type `frac 1 ?|>sqrt|>int01 t` and press **Tab** once for `\int_{0}^{1} \sqrt{\frac{1}{}}\mathrm{d}t` with the caret in the denominator. In `frac aj@ bj@+1 |> sqrt |> sumk1n`, both indices follow the k you supplied last. Select a smaller expression together with its wrappers to limit the range.

**Change a specific part as you write.** Press **Tab** once at the end of each line. A dot after `|>` targets a unique object or field. Spaces continue at that location. Another `|>` returns to the whole result. Chain self-contained operations with spaces and leave the remaining arguments to the final template.

| Input | Result |
| --- | --- |
| `frac x ?\|>.den sqrt` | Put a radical around the empty denominator and keep typing inside it |
| `frac ?1 ?1\|>.den sqrt k2` | Square the radical in the denominator and keep the two fields linked |
| `frac x y\|>sqrt\|>.frac =` | Switch the inner fraction to a binomial |
| `x+y\|>k frac 1 ?` | Raise the entire sum to a fractional power and fill its denominator |
| `frac aj@ bj@+1\|>sqrt sum k1 n` | Add a radical and a sum, using the later k for both indices |

**Reuse a sequence of changes.** In a new aligned row, type `@prev:dt:high+1` and press **Tab** to copy the previous integral, switch to t and increase the numeric upper limit by one. Use `@prev:again` in the next row to repeat the changes. Append `:den?` to select the inner denominator after applying changes. Only the last step can open fields.

Try `pd f x|>:order+1` and then `pd g y|>again`, pressing **Tab** each time. Each derivative goes up one order with its own function and variable. You can also replay on existing math with the replay command. Use `order` for recognized pure partial and ordinary derivatives. Use `low`, `high`, `sub` or `sup` for a unique nonnegative integer field. Relative edits accept steps such as `+1` and `-1`. With structure reuse enabled, completed operations stay in the open document’s memory. Operations with pending fields do not overwrite replay.

**Use j and k as variables.** A standalone `jk` stays literal. Use `j_i` or `k^j` for a single base, and `{jk}ji` to index the whole group. `xjk` still indexes x by k. A denominator can inherit an existing script, so use `frac xji {jk}` for a literal jk. Write `x_{ik2}` for a literal index ik2. The compact `xjik2` gives subscript i and superscript 2.

**Decide the bounds last.** Append `|>sum k1 n` to `frac aj@ bj@+1` for `\sum_{k=1}^{n} \frac{a_{k}}{b_{k+1}}`. For integrals, `x|>int dt 0 1` and `x|>int 0 1 dt` work equally well. After expansion, choose **Add missing bounds** for an indefinite integral or a sum or product with only a lower bound.

**Reshape from an empty field.** Type `frac 1 ?` and press **Tab**. In the empty denominator type `|>sqrt` and press **Tab** again. The result is `\sqrt{\frac{1}{}}` with the caret still in the denominator. Use `|>-` and Tab to remove the new radical. For a field with content, use the focus command below to avoid typing over the selected value.

**Compose at the caret.** Press **Control+;** on macOS or **Ctrl+Alt+;** elsewhere. Type an operation and press **Enter** to apply or **Esc** to cancel. Check the highlighted range. A complete selection sets the target. Otherwise the nearest enclosing structure is used, and consecutive edits follow the layer you just changed. Prefix `..` to move one layer outward, as in `.. -` to remove the square root around a fraction.

- Wrap with familiar forms such as `sqrt`, `frac y` or `sum k1 n`. Chain operations with `|>`. For example, `=|>sqrt` changes a fraction to a binomial and wraps it in a square root.
- `=` switches between fraction and binomial or sum and product. `-` removes one square root or pair of scalable round parentheses. `()` toggles those parentheses. `bounds` adds missing limits.
- In an empty independent or linked field, start with `|>` and press **Tab**. Try `|>=` to switch forms or `|>.. -` to unwrap the parent. Full input also accepts `frac 1 t|>=|>sqrt`. Ordinary `|x|>=` still gives a comparison.
- Expand `int01 {frac ?2 ?} ?2`, fill in t and run **Compose at Math Focus** with `frac ?2`. The new denominator joins the original numerator and differential in one editable group. Only matching explicit labels in the active session are linked.

**Change your mind after expansion.** Type `int01 {sqrt frac ?1 ?} ?1` and press **Tab**. Run **MathGlide · Reshape Math Expression**. Filter for `frac`, select the layer containing the fraction and choose `binom`. Type t once for the upper entry and the differential, then **Tab** and n for the lower entry. Switching back to a fraction keeps the link. You can also wrap a layer, remove a square root or toggle parentheses. Preview with the arrow keys and cancel with **Esc**.

Immediately after expansion, choose the entire expression or a recognized layer. For existing LaTeX, select a complete single-line expression. Linked fields live in the active editing session. Arbitrary multiple cursors and reopened source have no link identifiers.

**Continue a sequence.** Type `A_{1,2}x_{3}+A_{2,4}x_{5}+` to preview `A_{i,2i}x_{2i+1}`. Press **Control+.** on macOS or **Ctrl+Alt+.** elsewhere. Choose **Next term** for `A_{3,6}x_{7}` or choose `\cdots+A_{n,2n}x_{2n+1}` and replace all three occurrences of n at once. At least one numeric index must increase by one. Others can stay fixed or advance in small positive steps. Plus signs and commas both work. Check the preview since two examples can fit multiple rules.

Use `?1` through `?9` to link fields within one expansion. Visit groups in order of first appearance. Plain `?` fields remain independent. Keep braces around sums, limits, optional variants or incomplete child calls when their scope needs clarification, as in `frac {sum1n aji} {sqrt 3 x}`. A series can vary several occurrences of one numbered field.

**Reuse a nested expression by name.** Type `frac {sqrt frac x yji} @den:j2` and press **Tab**. This copies the inner denominator `y_{i}` into the outer denominator and changes only the copy to `y_{2}`. Or expand `frac ? ?`, then enter `sqrt frac x yji` → **Tab** → `@den:j2` → **Tab**. Type `@` and press **Control+.** (Windows/Linux **Ctrl+Alt+.**) for references with previews. Pick a name and optionally append an edit before Tab.

| Goal | Type and press Tab |
| --- | --- |
| Copy the integral in the previous argument and replace a nested denominator | `@int:den{sqrt t}` |
| Copy the previous argument’s fraction with a new denominator | `@frac:den{sqrt t}` |
| Copy the previous argument with x and y exchanged | `@:x~y` |
| Replace just the denominator in the previous right side | `@prev:den{sqrt t}` |
| Build a fraction from the previous denominator and numerator | `frac @prev.den @prev.num` |

`@prev` reads the adjacent term or, at the start of a right side in aligned, align or align*, the preceding row with the same relation. If two branches match, narrow the search with a path like `@num.den`. Swaps require two single letters present in the source and stop at binding operators such as sums and integrals. Copies are independent. Use `{@den}` for a literal argument.

**Edit related positions in the copy.** Type `frac {int01 xk2 x} @int:dt` and press **Tab**. The numerator keeps x. Both the power and the differential in the denominator change to t² and dt. To copy the entire previous argument, omit its name. In `frac {int01 sumk1n frac aj@ tk2 dt} @:dx` the four characters `@:dx` reuse the integral, sum and nested fraction. For an existing integral, use `@prev:dt`. After `@prev:`, press **Control+.** (Windows/Linux **Ctrl+Alt+.**) to see available edits.

| Goal | Type and press Tab |
| --- | --- |
| Reopen the preceding argument or previous right side with its values selected in turn | `@?` or `@prev?` |
| Select just the nested denominator in the copy | `@prev:den?` |
| Select the variable and the corresponding occurrences together | `@prev:var?` |
| Change the summation index and its uses to k | `@sum:var{k}` |
| Change the held variable p and the p in G(T,p) to V | `@cpd:fixed{V}` |

A question mark keeps the current value. Type to replace it or press Tab to skip it. Explicit renames handle single Latin letters, skip shadowed occurrences and stop on name conflicts. With linked selections you control the replacement, so check the ranges and the new name.

**Continue two examples.** Type `a_{1},a_{2},@next` and press **Tab** for the third term. If two consecutive right sides are `a_{1}/t^{2}` and `a_{2}/t^{4}`, use `@next` after the same relation on the next row for `a_{3}/t^{6}`. Use `@next?` to edit the prediction or `@next.den` to take only the denominator of a predicted fraction. Keep structure reuse enabled. At least one number must increase by one. Other changes must be positive steps of at most four. Check the status bar or manual suggestions before accepting.

**Reuse a value in this expression.** Type `@` and press **Tab** to copy the preceding argument. The first slot of a child can read the preceding outer argument. For earlier slots use `@1`, `@2`, etc. in the current call's original order, counting preset bounds. A copy is independent. Use `?1` for linked edits. A standalone dot still reads the preceding matching expression.

| Type | Result |
| --- | --- |
| `frac x sqrt @` | `\frac{x}{\sqrt{x}}` |
| `mat2 a b @2 @1` | b and a in the second row |
| `int01 frac 1 t @` | Use the single variable t in the integrand |
| `int01 frac 1 t-frac 1 u dt` | The differential closes the integral and groups the difference |
| `int01 sumk1n frac aj@ tk2 dt` | `\int_{0}^{1} \sum_{k=1}^{n} \frac{a_{k}}{t^{2}}\mathrm{d}t` |
| `iseq Aj@,@+1` | `A_{1,2},A_{2,3},\ldots,A_{n,n+1}` |
| `iseq frac aj@ bj@+1 n +` | Numerator indices 1, 2, n and denominator indices 2, 3, n+1 |

In a differentiation or integration variable slot, `@` requires a unique candidate. With several variables, enter one explicitly. An integral also accepts `dx` or `dt` as its last argument. In compact scripts, `@` reads the nearest sum, product, limit or indexed sequence variable. Sequence subscripts support integer offsets via `a_{i+1}` or `aj@+1`. Use `frac x {@}` for a literal at sign.

Try `frac` → **Tab** → `sqrt x` → **Tab** → `@` → **Tab** to copy the expanded root into the denominator. Or type `iseq` → **Tab** → `frac aj@ bj@+1` → **Tab** to generate the series with default commas.

**Return to existing LaTeX.** Place the caret in an object or select an expression and run **MathGlide · Edit as Math Notation…**. Edit the shorthand and check the LaTeX preview. **Enter** applies one edit and **Esc** cancels. Without a selection, MathGlide prefers the innermost recognized object. Only exact round trips qualify. Supported forms include common fractions, roots, scripts, derivatives, integrals, sums and adjacent calls joined by plus or minus. Finish all fields in a single line before confirming.

**Watch for a continuation.** After two matching terms and another separator, or at a matching aligned relation, look for a □ preview in the status bar. Open suggestions with **Control+.** on macOS or **Ctrl+Alt+.** elsewhere, or keep typing. No text is inserted automatically. Turn off `ultraSnips.nearbyHints` or parameter hints to hide the preview.

**Continue two examples.** Type `pd f x+pd g y+same h z` and press **Tab** to add the partial derivative of h with respect to z. With two existing LaTeX examples, open **Math suggestions** after the second plus sign and accept the □ preview to visit the differences. Use matching separators (`+`, `-`, comma or semicolon) at the same level. In an aligned environment, type `&= same h z` after two consecutive rows with the same relation.

**Choose what varies.** Select a and b separately in `\frac{a}{b}` and run **Save selections as template fields**. In this document, `sqrt {use x y}` expands to `\sqrt{\frac{x}{y}}`. Arguments follow source order. With `use . ?`, keep a and select b. A dot keeps the value from the second example for `same` or the saved selection for `use`. Both calls support nesting with single-line templates. Press Tab to expand. The status bar marks editable positions with □.

**Fill a series slot.** In `iseq {frac 1 T_{m,?}^{S}} n +`, only the second index varies. Move the question mark to the first index to vary that one instead. With the saved fraction, `iseq {use . ?}` varies the denominator through 1, 2 and n. Choose one independent slot per series. The separator remains a separate option.

Hints mark copied arguments with `↳`, the proposed value with `⇒`, blanks with `□`, omissions with `∅` and unresolved references with `×`. The previous term can be native LaTeX. In aligned derivations the preceding row must use the same relation. Only a complete matching structure supplies values. In a separately expanded outer template, contextual assistance also supports `.` followed by Tab. Changing one variable leaves other fields untouched.

On an outer comma of `a_{1,j},a_{2,j},\ldots,a_{n,j}` run **Select Matching Math Parameters** to select all three separators. This works with three matching top-level commas or semicolons around one ellipsis. After revisiting a partial derivative and changing its variable, open suggestions manually in an aligned derivation to preview that edit inside an integral or sum. A nested edit requires exactly one match.

Use `frac j k` for individual variables, `xjk` for a subscript and `frac {jk} T` to keep both letters. An extra native group preserves literal input in `frac {{xji}} k`.

**Write a whole equation or stop partway through.** In inline math, enter this line and press **Tab** once.

```text
log e frac xjikS kL=frac {\Delta_{fus}Hjm,i k*} R(frac 1 T-frac 1 Tjm,i)
```

```latex
\ln \frac{x_{i}^{S}}{x_{i}^{L}}=\frac{\Delta_{fus}H_{m,i}^{*}}{R}\left( \frac{1}{T}-\frac{1}{T_{m,i}} \right)
```

You can also press Tab after `=`, after `R` and after the closing parenthesis. When typing character by character, `;D jfus` saves a few keys. For a single symbol with a superscript, `kL` in the denominator copies the numerator and replaces its superscript. The same rule applies to subscripts. Use `{kL}` for literal text. Native groups such as `\frac{xji kS}{xji kL}` work too. Only an explicit Tab combines terms on the current line or in a selection. Inside an unfinished group, expand the last shortcut first.

**Keep your place.** Try `mat2 {int01 {frac ? n-frac 1 m} t} ? {sum1n aji} 1`. The hint follows the top left cell into the integrand and the numerator. It shows step 1/2 and the next cell. Type `t` and press Tab to go straight to the top right cell. Auto mode highlights the active argument and moves hints to the status bar on long lines. Set `ultraSnips.parameterHints` to `statusBar` for text alone or `off` to hide hints. Suggested values have a separate switch.

**Read the structure while typing.** After `mat2 {int01 {frac ? ` (including the trailing space), `[denominator]` marks the active field. `□×1` counts an earlier blank. `→ int·variable · mat2·1,2 +2` names the next two fields and counts the rest. Hints show at most two recent argument values. When a longer equation or sum closes and can expand in full, `Tab →` previews compact source. Continue typing to update it.

**Reuse scripts in a grid.** Type `mat2 xj1kS kL j2 kL` and press Tab, or expand `mat2 ? ? ? ?` and fill those four fields in order. The first row contains `x_{1}^{S}` and `x_{1}^{L}`, the second `x_{2}^{S}` and `x_{2}^{L}`. Reuse looks left within a row and up at the start of a row. Cases always look up in the same column. The `⇒` hint previews a replacement only when the single source symbol already has that script. Explicit values take precedence. Live fields use contextual parameter assistance, enabled by default.

**Leave fields inside powers, matrices and cases.** Group child calls with braces. **Tab** visits the unfilled fields in order.

| Input then Tab | Result |
| --- | --- |
| `ek{frac ? ?}` | Fill numerator and denominator in `e^{\frac{}{}}` |
| `mat2 {int01 ? t} ? {sum1n aji} 1` | Fill the integrand and top right cell. The bottom row contains the sum and 1 |
| `frac {det2 a b c d} {sqrt n}` | A two-by-two determinant over a square root |
| `cases2 {sum1n aji} x>0 0 {x\le0}` | Two value and condition pairs in display math |

Use `mat`, `pmat` or `det` with sizes from 1 to 9. Rectangular matrices accept sizes such as `mat2x3` or `pmat2x3`. With arguments, cells are filled in row order on one source line. Expanding the size alone keeps the original layout.

### Leave blanks and nest expressions

Use `?` for a field to fill later. Consecutive question marks reserve multiple fields. `prob ??` asks for the event and condition. In `pd ? f x`, entering the order once updates both copies. With `int01 ? t` only the integrand remains.

A recognized template can take the final argument without enclosing braces. Type `sqrt sum1n aji` and press **Tab** for `\sqrt{\sum_{i=1}^{n} a_{i}}`. Use `sqrt 3 sum1n aji` for a cube root. With `norm sqrt pd f(u)`, one **Tab** wraps the derivative in a root and a norm, leaving u selected for editing.

Both `int01 sqrt tk2 t` and `int01 {sqrt tk2} t` work with a complete child expression. When filling fields individually, try `int01` → **Tab** → `sqrt` → **Tab** → `t` → **Tab** to leave the root. The next **Tab** selects t in the differential.

A space inside braces belongs to the inner expression. In `int 0 {sum 1 n aji} ? t`, the upper limit is a sum. When you leave the braces the hint returns to the integral. You can also keep written TeX, as in `int {\frac{1}{n}} {\sqrt{n+1}} f(t) t`.

| Input | LaTeX |
| --- | --- |
| `pd f xji` | `\frac{\partial f}{\partial x_{i}}` |
| `pd2fx` | `\frac{\partial^{2} f}{\partial x^{2}}` |
| `mpd f x y` | `\frac{\partial^{2} f}{\partial x\partial y}` |
| `dd 12 y t` | `\frac{\mathrm{d}^{12}y}{\mathrm{d}t^{12}}` |
| `binom n+1 k` | `\binom{n+1}{k}` |
| `sum1n aji k2` | `\sum_{i=1}^{n} a_{i}^{2}` |
| `prod k0 oo ajk` | `\prod_{k=0}^{\infty} a_{k}` |
| `lim x 0+` | `\lim_{x\to 0^{+}}` |
| `int01 tk2 t` | `\int_{0}^{1} t^{2}\mathrm{d}t` |
| `prob A B` | `\Pr\left(A\mid B\right)` |
| `limnoo sum1n aji` | `\lim_{n\to \infty} \sum_{i=1}^{n} a_{i}` |
| `sum1n binom n i` | `\sum_{i=1}^{n} \binom{n}{i}` |

### Compact forms

- **Derivatives.** `pdxy` differentiates x with respect to y. `ddxt` and `dd2xt` give the first and second ordinary derivatives. Put orders 2–99, `n` or `?` before the function. Use `pd {2} x` for a constant function.
- **Bounds.** `sum1n` and `prod1n` use i. In `sumk0oo`, k starts at zero and `oo` denotes infinity. Use `limx0`, `limnoo` or `lim x a-` for a left limit at a.
- **Integrals.** `int01` and `int0oo` move straight to the integrand. For an integral with just a region, expand `indint`, then `sb`. Use `iint D f x y` or `iiint V f x y z` for separate variables.
- **Fonts and suffixes.** `ccf` gives `\mathcal{F}`. `bfx`, `bbV` and `rmx` preserve case. Try `ABbar`, `xinv`, `Atrans` and `Aherm` for a bar, inverse, transpose and conjugate transpose. `tr` denotes the trace.

## Fractions and continued fractions

Type `//` to start empty or type `/` after an expression to use it as the numerator. In `a\partial x/`, the differential and x enter the numerator together and a stays outside. The same rule applies to `\mathrm{d}x`. Inside a script, `1/` uses just the 1. After a complete power, the whole power becomes the numerator.

- Type `1/2,1/2` for two adjacent fractions. A comma ends completed automatic denominators. Commas inside grouped arguments stay inside.
- In an unfinished compact script, a comma continues the index. Type `1/Tjm,i` and press **Tab** in the denominator for `\frac{1}{T_{m,i}}`. Expand the script first to use the comma as a fraction separator.
- Type `RT log e //`, then `xji kS` in the numerator. The first **Tab** expands the scripts. The second expands `\ln` and enters the empty denominator. For one pass use `RT log e frac {xji kS} {xji kL}`.
- Type `1/2+1/3+1/4` to build a continued fraction. To add separate fractions, press Tab after each denominator before typing the plus sign.
- For a literal slash in ordinary math, type a space before it. In matrix cells, `a/b` and `a/(b+c)` already preserve the slash. Use `a//` for a stacked fraction.

## Vectors, matrices and sequences

Expand `ivec` and fill just the first entry. With `X`, the remaining entries follow the indices 1, 2 and n. With `(X_{i}-\mu)/\sigma`, only the index changes. Tab out of any nested fraction or parentheses first. Each generated entry stays editable.

Row vectors, diagonal matrices and indexed sequences (`iseq`) follow the same pattern. Try `i^2+1` in `seq` or `A_{i,j}` in a symbolic matrix. To fill cells individually, use `emat` or a fixed size such as `mat3x1`. To skip generation, press Tab while the default first entry is selected and return with Shift+Tab.

## Symbols and distributions

| Meaning | Shortcut |
| --- | --- |
| Wedge, big wedge | `wd`, `bwd` |
| Tensor product, indexed tensor product | `ox`, `bten` |
| Direct sum, indexed direct sum | `opl`, `bopl` |
| Divides, does not divide | `mid`, `nmid` |
| Set difference, union, intersection | `setm`, `bcup`, `bcap` |
| Overbrace, underbrace, overset, underset | `obr`, `ubr`, `oset`, `uset` |
| Embedding, surjection, defined as | `hook`, `surj`, `defeq` |
| Inverse sine, cosine, tangent | `asin`, `acos`, `atan` |
| Because, therefore | `bec`, `thus` |

Type `X~` then Tab for `X\sim`, followed by `ndist` for a normal distribution. Use `iid` for independent, identically distributed variables or `xsim` to write your own label. Use `rxn` for a labeled arrow and `conv` for a convergence statement. Some symbols require a compatible renderer or the LaTeX package `amssymb`.

## Navigate and resume writing

Tab first expands a pending shortcut. It then steps through nested fields and paired delimiters. In a numerator, Tab leaves an automatically paired parenthesis before moving to the denominator. At an enlarged delimiter, you can continue typing before the entire `\right)` or press Tab again to cross it.

Immediately after leaving math, press **Shift+Tab** to return. Moving elsewhere or typing resumes the editor's normal behavior. Within the same equation, you can revisit previous fields in source order. Edits move their positions. Up to 2,048 positions per open document are kept in memory until you close the document or reload the window.

When you leave a display equation, MathGlide reuses an empty line or inserts a line before the next paragraph or heading. It preserves list indentation. In a list continuation below a formula, Enter starts the next item.

## Markdown, Quarto and LaTeX structures

Type a shortcut on a blank line and press Tab.

| Input | Result |
| --- | --- |
| `h1` through `h6` | Markdown or Quarto heading |
| `align2`, `cases2`, `chain2`, `gather2`, `af2` | Two lines of math. Replace 2 with a digit from 1 to 9 |
| `table`, `table3x2` | A table with a header. The dimensions specify data rows and columns |
| `code`, `fold` | Markdown code fence or collapsible section |
| `flow`, `seqd`, `mind` | Mermaid flowchart, sequence diagram or mind map |
| `fig`, `enum`, `item` | LaTeX figure, ordered list or unordered list |

Mermaid previews require renderer support. Load `graphicx` for figures. In LaTeX, `table` creates a `tabular` environment. With Markdown All in One, bind list Tab to `ultraSnips.tab` with `{"markdownList":true}` to fall back to indentation when there is no expansion or math stop.

## Formatting

Run **MathGlide: Format current equation** or move out of a closed equation after editing it. Merely browsing an equation does not trigger formatting. A single undo reverses a formatting pass.

Formatting adjusts operator spacing, indentation, alignment and scalable delimiters. It preserves explicitly sized delimiters and skips uncertain regions such as unclosed math or TeX comments. For example, `\int f(x)\mathrm{d}x` becomes `\int f(x)\,\mathrm{d}x`. Existing spacing is preserved. For manual spacing use `quad`, `qquad`, `thin`, `med`, `thick` or `negsp`.

## Settings and privacy

Search VS Code settings for `ultraSnips`. The original configuration keys remain valid.

| Setting | Effect |
| --- | --- |
| `ultraSnips.doubleSpace` | Confirm a complete expression with two spaces |
| `ultraSnips.spaceAfterInlineMath` | When formatting on exit, separate inline `$…$` from existing or newly typed letters and digits after Tab in Markdown and Quarto. No gap before punctuation, whitespace or a line break. |
| `ultraSnips.snippets.compactInput` | Enable composed scripts, templates and suffixes |
| `ultraSnips.contextualParameters` | Suggest parameter values and editable defaults from context |
| `ultraSnips.parameterHints` | Choose `auto`, `statusBar` or `off` |
| `ultraSnips.structureReuse` | Enable continuation from two examples, selection templates and structural replay (on by default) |
| `ultraSnips.personalizedSuggestions` | Rank suggestions by current math, recent templates and accepted completions (on by default) |
| `ultraSnips.nearbyHints` | Show suggestions automatically |
| `ultraSnips.formatOnMathLeave` | Format on leaving math |
| `ultraSnips.formatOnInsertLeave` | Format when leaving Insert mode with VSCode Neovim in a trusted workspace |

### Put frequent choices first

Use **Control+.** (Windows/Linux **Ctrl+Alt+.**) and press **Enter** if the first suggestion fits.

- After using `cosh`, try `co`. The current equation takes priority if you already wrote `\cos` in it. An exact `cos` still wins.
- Type `pd f(u,t)` and a space, then accept `u` from suggestions. Next time you type `int01 f(t,u)` and a space, look for `u` ahead of `t`. Ranking can only promote eligible choices.
- Nearby terms favor the current equation and distinguish plain insertion from editable fields. In snippet search, recent usage only breaks ties.

Ranking runs offline. Successful template expansions and accepted suggestions update at most 96 salted identifiers with decaying counts in this window's memory. Browsing and dismissing suggestions have no effect. Preferences contain no formula text, file paths or keystroke sequences. Ranking never confirms or edits a formula for you.

Run **MathGlide: Clear suggestion preferences** from the Command Palette to reset. Disabling `ultraSnips.personalizedSuggestions` or reloading the window also clears preferences. Parameter inference has its own switch.

### Custom snippets

Setting `ultraSnips.snippets.files` or `ultraSnips.snippets.source` replaces the built-in library. Use `catalogGroup` for the category path, `catalogTerms` for synonyms and `catalogRelated` for related shortcuts. Custom sources execute JavaScript. Load only trusted code. Restricted Mode skips external sources and uses the built-in library.

[Upstream credits](https://github.com/Sailing2007/MathGlide/blob/main/UPSTREAM.md) · [Third-party notices](https://github.com/Sailing2007/MathGlide/blob/main/THIRD_PARTY_NOTICES.md)
