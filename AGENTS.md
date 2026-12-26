# MathGlide 维护交接

让用户在桌面 VS Code 的 Markdown、Quarto、LaTeX 中以更少的击键、换手和光标移动写出可编辑的标准 LaTeX。判断改动要看完整输入过程，兼顾误触、可发现性、撤销和继续编辑。与维护者用中文沟通，说明实际按键和结果。

先看 `git status -sb`、最近提交和本次请求。只维护 [Sailing2007/MathGlide](https://github.com/Sailing2007/MathGlide) 这一套源码。保留扩展 ID `zhengze.mathglide` 与 `ultraSnips.*` 命令、设置，避免破坏用户配置。勿同时启用旧扩展。保留 [上游说明](UPSTREAM.md)、[许可证](LICENSE) 和 [第三方声明](THIRD_PARTY_NOTICES.md)。

**主动维护本文件**。每次交付前检查是否有已确认、会影响后续开发的重要设计决策或开发原则变更。如有，随本次改动主动更新对应条目，简述原因，无需等待提醒。优先替换过时内容、合并重复规则。细节引用源码、指南或测试，不追加逐次更新记录。

## 已实现的分工与约束

完整用法见 [中文指南](README.zh-CN.md) 和 [英文指南](README.md)，目录见 [贡献指南](CONTRIBUTING.md)。改动先定位责任层。

- **编辑事务**。从 `package.json` 的按键条件和 `src/extension.ts` 的 `LatexSuiteController` 追踪事件。纯解析和变换放在 `src/core/`，VS Code 的选区、装饰、补全和按键适配放在 `src/editor/`。异步编辑后核对活动编辑器、文档版本、选区和配置，防止快速输入时旧结果移错光标。
- **上下文与语法**。先查 `context.ts`、`notation.ts`、`parameters.ts`（均在 `src/core/`）。数学短写在分子、指数、框内等合法数学位置均应生效，避开正文、普通代码和 TeX 文本参数。单空格分段，花括号嵌套，保留小数点。可识别的末项模板允许省去外层分组。相邻子模板按明确的花括号边界组合，组内加减连接的具名调用共用切分规则，保留积分和求和的作用域。跨项展开仅在显式 Tab 时由 `expressionInput.ts` 处理当前行或选区，先保留完整参数内的算式。上下标和带参数的矩阵、分段函数共用子字段绑定。按尺寸只构造已声明的表格布局，勿在输入或提示时执行动态替换函数。嵌套时保留各字段所属模板和原始参数序号，只合并出口。外层参数推断从已编辑的子字段回读，勿使用展开前的空骨架。参数依赖按变体的 Tab 顺序在 `src/snippets/parameterRoles.ts` 声明，展开、提示、补全共用 `parameterSemantics.ts`。只为省略项预选可覆盖的默认值，尊重显式值与 `?`。前文证据只用于本次候选排序。Tab 可确认整串或完整选区。双空格只提交最外层已完整且无待填字段的组合。虚拟右括号和参数提示不得遮挡方块光标或写入源码。
- **已有公式的编辑**。先用上下文判域，再由 `src/core/mathObjects.ts` 按需读取局部源码范围，供原生扩大选区和附近改写共用。手写、粘贴和重开文档都要可用，勿依赖历史停点。参数角色和差异由 `mathFields.ts` 识别。重访仅在显式启动后接管 Tab，使用原生选区，跳位前核对实时范围，见 `src/editor/fieldVisits.ts`。批量改写先选同层、同角色、同源码参数。仅在空右侧或已完成的末行提供手动推导候选。末行可补换行并沿用同一关系符及右侧，勿抢 Enter。优先复用完全匹配右侧的手选模板，跨关系符不推断变化，不代填下一步。仅对两例中同层、同作用域、同起止值的简单花括号下标提供明确标注的联动。见 `scripts/fixtures/derivations.cjs`。
- **参数补全**。整串与逐项 Tab 共用 `parameterSemantics.ts` 和 `parameterRoles.ts`。预设、部分绑定及嵌套后按原参数编号判断，见 `parameters.ts` 和 `editor/liveParameters.ts`。只预选未填且未改过的值，保护 `?` 和手填值。完整短写恰好填满一项且还有下一项时才合并展开和跳位。逐项输入时，后缀回读不得跨越当前字段起点，关闭参数建议仍需保护边界。归属不明时交还原生占位符。显示用 `fieldTrail` 保留从矩阵格到内层参数的路径，不改变补全推断的父级或原始编号。参数提示独立于建议开关，只在范围可核实时高亮。短写预览见 `parameterGuide.ts`，仅在长组合闭合时复用 Tab 计划。判断候选用已完成的子式，勿把模板名称当成变量。继承上下标时矩阵同行向左、行首向上，分段只看上行同列，整串和逐项都要保护显式值。
- **跳位**。检查 `runContextualTab`、`nestedTab`、`src/core/mathStops.ts`。Tab 先按实时文本尝试展开，再处理局部括号、字段和出口。分子内的自动配对先跳出，分母光标落在花括号内。遇到伸缩括号先停在整段 `\right)` 前，再跳出。合并重复停点，编辑后更新偏移，保留 Shift+Tab 回访与刚退出公式时返回的能力。
- **分数和序列**。`frac` 用于参数式组合，`//` 建空分数，普通公式的 `/` 回读同层分子，遇分隔符截止，微分符号随变量进入分子。分母里可继续的上下标短写优先保留英文逗号。外层展开用到分子右括号时，落入相邻空分母，见 `scripts/fixtures/thermo.cjs`。兼顾 `1/2,1/2`、连分数和指数。矩阵、向量单元格保留斜除法，`a//` 建分式。保留首项推导和逐项填写两条路径，见 `src/core/indexedSeries.ts`。
- **排版与键位**。只整理当前适合处理的公式，避免重复间距和行内公式边缘空白。Tab 退出行内公式时及时整理，右侧未知则等紧接的文字或数字再补间距，标点和行尾不补。离开公式无需 Neovim，退出 Insert 整理是可选集成。保留列表缩进、公式下方 Enter 续项和后续标题。无匹配时交还原键位，勿抢占 Neovim Normal/Visual 组合键或 Markdown 列表操作。
- **结构复用**。见 `src/core/reuse.ts` 与 `src/editor/structureReuse.ts`。手选模板与最近三项结构操作分开保存在打开文档的内存中，勿混入偏好计数。只记录可验证的后缀修饰和按 Tab 结束重访时的简单参数差异。重放差异先核对全部字段角色及各改动项的旧值，手动补全至多展示两项。保留嵌套、对齐和未选源码，同名项仅在显式选择联动时共用停点。重放须显式触发，不能抢占长短写或正在填写的参数。只合并通向确定空参数的出口。
- **个性化排序**。见 `src/core/suggestionRanking.ts`。仅在模板成功展开或原生补全被接受后更新窗口内的有限衰减计数，禁用和清除时使旧候选失效。勿保留公式原文、路径或按键序列。只重排合法候选，保护当前参数、精确匹配及当前公式，检索仅在同分时参考偏好。
- **词库与检索**。`src/snippetRepository.ts` 加载词库，受限工作区跳过用户 JavaScript。内置定义、参数及同义词放 `src/snippets/`。优先组合已有模板，每种用途保留一个简短可记的主写法，旧名仅供搜索。修改时联查 `forms.ts`、`parameterLabels.ts`、`src/core/catalog.ts` 和 `src/editor/picker.ts`。先排序再按概念合并，保留参数顺序、可复制示例和少量相关项。避免同义词墙、重复示例、强制打开搜索、常驻预览或持久记录输入历史。

## 验证与交付

- Node.js 24，首次运行 `npm ci --ignore-scripts`。F5 调试，`npm run compile` 构建。用 `npm run test:unit`、`npm run check:search` 定向检查，`npm test` 跑 VS Code 集成测试。优先在 [单测](src/test/unit) 或 [按键场景](scripts/fixtures) 补最小回归例，覆盖相邻场景、误触和光标位置，避免堆重复用例。
- `npm run verify` 跑单测、检索、类型、lint、生产打包和包内容检查。改输入行为时用 `npm run release:local`，它包含 verify 和隔离安装、受限模式测试，不发布。默认需 macOS 桌面 VS Code 和 `code`。按需运行 `node scripts/test-vsix.js --markdown`，或换成 `--neovim`、`--visual`，需对应扩展及相应环境。安装后测试原包可显式传 `Current/mathglide.vsix`。
- **日常开发**。遵循[维护说明](docs/MAINTENANCE.zh-CN.md)和 [安装脚本](scripts/install.js)。维护者已同意在本人 Mac 的正式仓库默认更新本机和公开 main，本次指令优先。每个新安装版只升一次 `npm version patch --no-git-tag-version`。检查差异与待推提交，只提交本次文件及版本锁文件。工作区干净后运行 `npm run dev:sync`，依次验证、安装、替换当前原包、推送。核对已装版本、原包和远端提交，提醒保存后重载窗口。若只推送失败，核对远端后仅重试推送。仅本机用 `npm run dev:install`。纯仓库文档可单独提交推送，无需升版安装。勿提交私人内容、凭据、日志或构建产物。
- **稳定版**。由维护者试用满意后明确指定发布。先核对商店版本、已装版本和唯一的 `Current/mathglide.vsix`。仅上传高于商店且与本机试用一致的原包，缺失或不符时停下核对。勿临时重打包、定时发布或维护试用档案。Verifying 仅表示已提交。[CI](.github/workflows/verify.yml) 不发布商店。

## 范围与待确认事项

英文首页和简体中文指南独立维护，面向用户的改动同步两份说明及相关 `package.nls*.json`。搜索词与界面语言分离，西、法、德、日语目前只覆盖部分概念（`src/snippets/searchNames.ts`）。更多语言尚未确定。当前没有 CHANGELOG，版本变化查 `git log`。未确认的需求、未复现的故障和未运行的测试要明确标注，勿把历史反馈直接列为现存缺陷。
