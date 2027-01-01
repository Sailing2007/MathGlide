# MathGlide 维护交接

让用户在桌面 VS Code 的 Markdown、Quarto、LaTeX 中以更少的击键、换手和光标移动写出可编辑的标准 LaTeX。判断改动要看完整输入过程，兼顾误触、可发现性、撤销和继续编辑。与维护者用中文沟通，说明实际按键和结果。

先看 `git status -sb`、最近提交和本次请求。只维护 [Sailing2007/MathGlide](https://github.com/Sailing2007/MathGlide) 这一套源码。保留扩展 ID `zhengze.mathglide` 与 `ultraSnips.*` 命令、设置，避免破坏用户配置。勿同时启用旧扩展。保留 [上游说明](UPSTREAM.md)、[许可证](LICENSE) 和 [第三方声明](THIRD_PARTY_NOTICES.md)。

**主动维护本文件**。每次交付前检查是否有已确认、会影响后续开发的重要设计决策或开发原则变更。如有，随本次改动主动更新对应条目，简述原因，无需等待提醒。优先替换过时内容、合并重复规则。细节引用源码、指南或测试，不追加逐次更新记录。

## 维护原则

- 五小时额度剩 2% 时暂停，说明已做改动、验证进度和下一步，留给下一轮继续。长任务分段核对剩余额度。
- 仓库只维护当前正式插件。旧实现从 Git 历史找回。不要保留并行引擎、旧版专属测试、研究原型、个人笔记、日志或安装包。当前原包只在本机 Current 中保留一份。
- [唯一入口](src/reforge/extension.cjs)负责按键和上下文。共享词库和解析器由 [library.cjs](src/reforge/library.cjs) 调用。[括号调用](src/reforge/calls.cjs)只在连续键入、参数齐全并闭合外层后整组展开，复用内置结构和自动符号开关。[空格填参](src/reforge/notation.cjs)只在核实连续输入和完整参数后随行内退出或参数前进提交，不靠停顿或加减号推断边界。[逐行填参](src/reforge/modules.cjs)允许闭合行内和独立公式内接续已有表达式。Tab 优先就地展开当前行末的下标和普通短写，无局部展开时再提交整组。保留光标后的已写参数，未填尾项复用内置顺序停点。多行布局只在独立公式内展开，空行只省略上下限。提示跟随跨行嵌套参数。正文 mk、空行 dm 默认自动进入，须保护后续英文单词，禁止对自定义词库生效。其他结构和自定义短写显式展开。[自动符号](src/reforge/symbols.cjs)限于内置静态词条、数字下标及[后缀组合](src/reforge/postfix.cjs)，按词界、运算符和函数左括号判定，搜索标记与实际开关共用同一张表。保护未提交的填参调用，连续输入的前缀和紧邻模板一起提交。Tab 可在行首和紧邻公式的正文预先接收，执行时必须复核当前源码，禁止据此启用数学缩写。参数内 Tab 按当前源码判断，自动符号与前进共用一次 Tab，模板优先展开，其他输入保留原生跳转。参数提示、范围和短消息共用底栏，避免与诊断冲突。自定义词库替代内置触发器，受限工作区禁止执行自定义代码。
- 内置词库默认用 / 建分式，Alt+/ 保留字面斜线。具名填参内的斜线留给参数解析器。希腊字母和数字下标共用[定界规则](src/reforge/greek.cjs)，不能因停顿或分母抢先而改变数字后的字母归属。Tab 优先展开。参数内紧邻的右圆括号、右方括号逐层退出，再前进到下一参数。独立公式只跨过末尾空白。Shift+Tab 仅在确认紧邻公式出口或格末时接管，保留片段和正文缩进。Markdown 尖括号只移除本次配对产生的右符号。
- [结构标注与括号大小](src/reforge/wrappers.cjs)复用预览和事务。选区只允许完整结构，无选区才可标注整式。预览统一用 Ctrl+Alt+J，保留编辑器的 Ctrl+J。大写单键默认只在选区菜单首页生效，编辑器直用须显式开启并保护片段、输入法与 Neovim 模式。底栏按实际可用的选区动作、后缀范围和上一行目标提示，禁止另设宽松判定。单点改紧邻的完整操作数，双点扩大到本参数或格内的当前等式侧。[跨行复用](src/reforge/copies.cjs)只读同环境上一行同列，保留当前关系符，不跨空行查找。.un 和 .ud 只改唯一最外层分式，.uc 只改乘积首因子。重入时先核实短写提交结果，再换格、换行或退出，避免移动抢先。分量求和只复制末尾下标一致的正项，复用 copies.cjs 的下标位置，先按待提交的符号与调用读取结构，再映射回原文一次提交。自动放大默认开启，只在 Tab 确认跨越普通右括号时检查本层内的完整命令。替换内部的单光标落点用原生片段随文本提交，避免继续输入落在旧偏移。
- [Markdown 表格](src/reforge/table.cjs)只在片段外的矩形表格正文格接管移动，跳过分隔行，默认换格整理当前表，格内数学保留数学键位。全文整理和选区转换需显式命令，保护原文与撤销。
- [中文间距](src/reforge/spacing.cjs)复用当前光标的行内公式边界，前后共用 ultraSnips.spaceAfterInlineMath。只补刚编辑公式前的汉字间距和紧跟行内结束符新输入或重打的中文间距。整词上屏和分段提交都核对编辑边界，不按字数设限。保护输入法组合、标点、撤销和已有文档，不做全文整理。与 Tab 重试共用提交，避免竞争。
- VS Code 提供实时选区与公式分类，第三方集成可用 `ultraSnips.reforge.inputContext` 读取。Neovim 负责输入法策略与切换，避免双重控制。验证时区分干净配置和真实用户配置，插入模式下不能假设 Neovim 的光标已同步。
- [结构读取](src/reforge/read.cjs)识别成对分隔符和根指数。[模板停点](src/reforge/routes.cjs)从内置静态模板恢复参数顺序，只授权移动，不能据此改写源码。[多行环境](src/reforge/layout.cjs)按当前源码恢复格子和空位，供移动、提示和格内编辑共用。重入后格末 Tab 优先展开、再走已有格。自由填写只在首行末尾或短行末尾追加列。按嵌套层判断边界，保留原始源码。根指数不可在改型时无声丢失。无关的具名宏声明不应阻断整篇编辑，重定义、未知调用和无法配对的结构仍保守拒绝。
- [嵌套参数](src/reforge/fields.cjs)只在外层后续源码逐字匹配时合并顺序停点，防止插入子模板时丢失等号右侧和下一行。只保留外层出口，Tab 前进到下一实际参数。离开模板会话后仅在源码能确认参数末尾时恢复前进。避免先选区再异步插入。
- [事务](src/reforge/transaction.cjs)按操作时的源码、选区、文档版本提交。分母先到时，Tab 立即确定边界。分式或根号插入被拒绝时，按实际收到的 Tab 和核实过的单键追加恢复空参数，不能从最终字符串猜测嵌套。格末和嵌套结构须核对完整右侧源码，不能套用跨行内结束符的重试。仅在宿主明确拒绝后，逐次核实单处追加、原操作数及光标，再计划一次。未知结果、撤销、替换、多选、切换编辑器不重放。详见[架构](docs/ARCHITECTURE.zh-CN.md)与[输入语言](docs/INPUT_LANGUAGE.zh-CN.md)。
- 维护 [中](README.zh-CN.md)英文指南及 package.nls*.json。保留扩展 ID 和可用命令别名，停用设置须明确标记。首页面向首次使用者，贡献指南面向外部开发者。只说明已验证的能力，不在公开指南中加入个人维护流程。

## 验证与交付

- Node.js 24，首次 npm ci --ignore-scripts。npm run verify 检查新版、共享单测、检索、类型、lint 和打包。输入变动跑 npm run release:local 及 node scripts/reforge/desktop.cjs tables bridge bridge-vim modules modules-vim natural natural-vim derive derive-vim chain chain-vim wrappers wrappers-vim first-tab materials phrases suite writing compose cold handoff structures flow hybrid search catalog aligned layouts regression continuation stress spacing。另用 burst 对照 5 和 10 毫秒极限输入，单独报告失焦与失败。按需跑 library、lint、combined、first-tab-vim、aligned-vim、layouts-vim。核对源码和光标，说明未验证和偏差。
- 本机与公开 main 默认同步，当前指令优先。破坏兼容性用 major，兼容新增用 minor，修复用 patch。每次安装只执行一次 npm version <级别> --no-git-tag-version。核对差异和待推提交，仅提交本次文件及版本锁。干净工作区运行 npm run dev:sync，核对本机、原包和远端，提醒保存后重载。若仅推送失败，核对后只重试推送。纯文档可直接提交推送。
- 商店只在维护者明确要求时发布。核对商店版本、已装版本和唯一 Current/mathglide.vsix，只上传试用一致且高于商店的原包，不临时重打包。CI 不发布。
