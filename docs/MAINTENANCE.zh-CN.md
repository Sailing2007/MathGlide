# 一份源码，按自己的节奏发布

日常只打开 MathGlide 这个仓库。它生成的 VSIX 既能给自己试用，也能在确认稳定后原样上传。扩展 ID 固定为 `zhengze.mathglide`，设置沿用 `ultraSnips.*`。不要同时启用另一份旧扩展。

## 平时只需告诉维护助手

- “在 MathGlide 正式仓库修复这个问题，测好后装到本机，暂时不推送。”
- “把这批改动推到 GitHub，不发商店。”
- “把当前稳定版打包，给我 VSIX 和测试结果。” 需要代发时另行明确版本和发布目标。

## 第一次在新电脑上使用

只使用插件可以直接装 [商店版](https://marketplace.visualstudio.com/items?itemName=zhengze.mathglide)。开发时安装 Git、Node.js 24 和 VS Code。在命令面板运行 Shell Command: Install 'code' command in PATH，然后执行以下命令。

```sh
git clone https://github.com/Sailing2007/MathGlide.git
cd MathGlide
npm ci --ignore-scripts
```

## 本机抢先试用

在仓库根目录打开终端。只想临时试验时按 F5，新的扩展开发窗口会使用当前源码。想在日常窗口用最新版时运行 `npm run dev:install`。它会检查、打包、覆盖安装同一 ID。保存笔记后运行 Developer: Reload Window。每次源码变化都要重新构建安装。它不会推送或发布。

一个开发周期开始时，若当前版本已在商店发布，执行一次 `npm version patch --no-git-tag-version`，例如从 1.3.30 到 1.3.31。之后可反复试用 1.3.31，直到稳定。需要回退时，在扩展管理页选择 Install Another Version，或重新安装上次保存的稳定 VSIX。

## 选择何时共享源码

运行 `git status` 和 `git diff` 检查改动，VS Code 源代码管理里只暂存打算公开的文件。填写说明并提交，再运行 `git push origin main`。提交只保存在本机，推送才会更新公开仓库。GitHub Actions 会自动检查 main 和拉取请求。没有定时上传，也不需要维护另一份发布源码。

## 选择何时更新商店

1. 确认版本高于商店，改动已经提交。运行 `npm run release:local`。本机需有 macOS 桌面版 VS Code 和 code 命令。涉及键位时，按需运行 `node scripts/test-vsix.js --markdown`、`--neovim`、`--visual`，需要相应扩展和 Neovim。
2. 试用根目录的 `mathglide-版本号.vsix`，确认功能与说明。把测试过的提交推上 GitHub，查看 [自动检查](https://github.com/Sailing2007/MathGlide/actions)。
3. 打开 [Marketplace 管理页](https://marketplace.visualstudio.com/manage)，选择 zhengze，在已有 MathGlide 旁选择 Update，上传刚测试过的 VSIX。不要新建扩展。检查公开页版本、源码链接和安装情况。
4. 在对应提交上记录版本。以 1.3.30 为例，执行 `git tag v1.3.30` 和 `git push origin v1.3.30`。每个版本只标一次。标签和手动 Run workflow 会生成可下载的构建产物，不会自动发布。若下载的是 ZIP，先解压再取出 VSIX。
5. 已发布版本出现问题时，从对应标签检查差异，修复后用更高版本发布。保留上一次稳定 VSIX 以便本机快速恢复。

## 页面分工

GitHub 的 README、中文指南和速查表随推送更新。商店详情来自安装包中的 README.md 和 package.json，修改这些内容需要发布更高版本才会同步。单独更新链接指向的 GitHub 长文无需发布。仓库地址、问题反馈、主页分别由 repository、bugs、homepage 提供。保留 LICENSE、UPSTREAM.md 与 THIRD_PARTY_NOTICES.md。

更多细节见 [VS Code 官方发布说明](https://code.visualstudio.com/api/working-with-extensions/publishing-extension)。
