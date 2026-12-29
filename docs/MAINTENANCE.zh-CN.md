# MathGlide 日常维护

**GitHub 和自己的电脑用最新版。商店只在你觉得当前版本好用时更新。**

只维护 main 一条分支。每次开发换个版本号，可以跳号发布。没有试用日志、倒计时或自动发布。

## 平时用

打开 VS Code，照常写笔记。维护完成后保存文件，在命令面板运行 Developer: Reload Window，让新版本生效。扩展面板中搜索 `@id:zhengze.mathglide` 可以查看已安装版本。保持这个扩展的自动更新关闭。

主线默认启用 Reforge。在命令面板运行 **MathGlide 切换新版与经典版并重载窗口** 可以回退。命令会更新应用设置并重载当前窗口，其他窗口重载后采用同一设置。两个引擎共用一个扩展 ID。日常写作直接用常用窗口，无需独立试用启动器。

## 想发布时

1. 先确认现在用的这一版满意。如果还想再改点东西，发布前需要试用改好的新版本。
2. 在仓库的 **Current** 文件夹找到 **mathglide.vsix**。这个文件就是最近一次成功安装的原包。日常验证和 GitHub 自动检查不会覆盖它。
3. 打开 [Marketplace 管理页](https://marketplace.visualstudio.com/manage/publishers/zhengze)。在 MathGlide 旁点击 **… → Update**，选择上面的文件，点击 **Upload**。确认版本高于商店版，完成可能出现的人机验证。看到 Verifying 表示已提交。
4. 不用重新打包、切换分支或转换成商店版。下一次安装开发版会替换 Current 中的文件。如果想保留这一版，先把它复制到别处。

例如你从 1.3.32 用到 1.3.35，觉得 1.3.35 很好用，直接上传它。下一次开发到 1.3.36，商店仍停在 1.3.35。

## 自己动手改代码时

只在 [正式仓库](https://github.com/Sailing2007/MathGlide) 工作。在 VS Code 打开项目根目录，选择“终端 → 新建终端”。新电脑需要先安装 Git、Node.js 24 和 VS Code 的 code 命令，再运行一次 `npm ci --ignore-scripts`。

1. 改好源码后，运行 `npm version patch --no-git-tag-version`。它把版本末尾加一，每个开发版只做一次。
2. 点 VS Code 左侧“源代码管理”，检查改动，只暂存要公开的文件，包括 package.json 和 package-lock.json。写一句改动说明，点“提交”。这一步还在本机。
3. 运行 `npm run dev:sync`。它会检查、打包、安装、替换 Current 中的原包，并推送已提交的 main 到公开 GitHub。此命令不访问商店发布接口。若仅最后的推送失败，检查网络和远端后用 `git push origin main` 重试，无需再加版本。
4. 保存笔记并重载窗口。开始日常使用。

只改网页文档时可直接提交、推送，省去本机安装。GitHub 立即显示新文档。商店详情随下一次上传更新。只临时调试可按 F5。只试用本机版本可用 `npm run dev:install`。

## 让维护助手做时

直接描述要改什么。默认检查通过后同步本机和 GitHub。只有明确说“发布当前版本到商店”才上传 Current 中的原包。若当前文件缺失、版本不符或已经发布，先核对，不临时重打包冒充用过的版本。
