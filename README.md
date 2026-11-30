# NodeLoc Desktop

NodeLoc Desktop 是 NodeLoc 的开源社区项目，为社区成员提供 Windows、Linux 和 macOS 桌面客户端。你可以用已有的 NodeLoc 账号浏览常去节点、发帖、参与聊天，并在桌面接收回复和私信通知。

[访问 NodeLoc 社区](https://www.nodeloc.com/) · [下载桌面客户端](https://github.com/nodeloc/nodeloc-desktop/releases/latest) · [反馈问题](https://github.com/nodeloc/nodeloc-desktop/issues)

## 安装与登录

打开上方的下载页，在 **Assets** 中选择适合你电脑的安装包。

| 平台 | 安装方式 |
| --- | --- |
| Windows 10/11 x64 | 运行 `NodeLoc-Desktop-Setup-<版本号>.exe`。 |
| Linux x64 | Debian/Ubuntu 系统可安装 `.deb` 包。也可以为 `.AppImage` 文件添加执行权限后直接运行。 |
| macOS | Apple 芯片选择 `arm64`，Intel 芯片选择 `x64`。打开 `.dmg` 或解压 `.zip` 后，将 NodeLoc 拖入「应用程序」。 |

启动 NodeLoc，点击登录，在系统浏览器中使用社区账号完成授权。允许浏览器打开 NodeLoc 后即可回到桌面端。如果浏览器未能自动返回，可将 `nodeloc://auth` 链接粘贴到客户端登录窗口。

各平台通过新版安装包手动更新。从 v0.1.0 升级到 v0.2.0 或更新版本后，请重新登录一次以连接社区的新后端。

## 社区功能

- **浏览与阅读**　从首页进入常去节点，按卡片、紧凑或标题样式浏览主题。阅读长帖时可在右上角切换默认宽度和全宽，悬停头像、节点或标签即可查看详情。
- **发帖与互动**　用 Markdown 撰写主题和回复，预览、上传附件或保存草稿。在正文或回复框中按 `Ctrl+V`（macOS 用 `⌘+V`）可粘贴并上传剪贴板中的图片。发起投票或交易时，在正文下方填写选项或交易信息。帖子支持赞踩、收藏、打赏和举报。
- **聊天与通知**　在频道或私信中收发消息，通过收件箱、未读角标和系统通知查看新动态。
- **桌面与外观**　沿用账号的浅色和深色配色方案，可分别自定义背景、文字和强调色。按 `Ctrl+K` 快速切换节点、主题和聊天，按 `?` 查看快捷键。
- **节点管理**　有相应权限的成员可以在应用内处理审核队列、管理成员和查看日志。

## 参与项目

遇到问题或有功能建议，欢迎到本仓库讨论。报告问题时，附上客户端版本、操作系统版本和复现步骤，方便其他成员验证。代码修复和文档改进都欢迎提交 Pull Request。[提交或查看 Issue](https://github.com/nodeloc/nodeloc-desktop/issues) · [查看 Pull Requests](https://github.com/nodeloc/nodeloc-desktop/pulls)

## 开发

客户端使用 Electron、React 和 TypeScript，通过 `/api/v1` 接入 NodeLoc 自研后端。接口调用示例和桌面端需求都能在本仓库查阅。[API 客户端](src/main/api/) · [桌面端需求](docs/requirements.md)

准备 Node.js 22.22.0 或更高版本，在仓库根目录运行以下命令。

```sh
npm ci
npm run dev
```

| 命令 | 用途 |
| --- | --- |
| `npm run typecheck` | 检查主进程和渲染进程的类型 |
| `npm run test:desk-reader` | 运行主题阅读和发帖交互测试 |
| `npm run build` | 构建应用到 `out/` |
| `npm run package` | 生成 Windows x64 安装包到 `release/<版本号>/` |
| `npm run package:linux` | 在 Linux 上生成 x64 的 AppImage 和 DEB |
| `npm run package:mac -- --arm64` | 在 macOS 上生成 Apple 芯片的 DMG，Intel 芯片用 `--x64` |

安装包输出到 `release/<版本号>/`。Windows 安装器使用项目内的 `invox/` 源码构建，需要 Visual Studio 2022 C++ Build Tools（含 v143 工具集和 ATL）和 7-Zip。`npm run package:nsis` 可生成 NSIS 安装包。

如果启动时报 `Cannot read properties of undefined (reading 'isPackaged')`，请检查终端是否继承了 `ELECTRON_RUN_AS_NODE=1`。可以在当前 PowerShell 窗口清除该变量后重新启动。

```powershell
Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
npm run dev
```

在 Windows 上调试 `nodeloc://auth` 授权回调时，可在启动前设置协议注册开关。

```powershell
$env:NODELOC_REGISTER_PROTOCOL = '1'
npm run dev
```

## 目录

```
src/
  main/        主进程：窗口、托盘、单实例、深链、IPC、NodeLoc v1 客户端与请求调度
  preload/     contextBridge，向渲染进程暴露 window.nodeloc
  shared/      主进程与渲染进程共用的类型和常量（IPC 契约、API 错误、站点地址）
  renderer/    React 界面
    src/
      api/         IPC 请求封装、TanStack Query、接口与界面类型
      components/  基础组件（按钮、头像、骨架屏、空状态、Toast、品牌加载动画）
      features/    功能模块（feed、vote、gallery…）
      layout/      三栏布局：标题栏、节点栏、侧栏、详情面板
      i18n/        文案（zh-CN 为源，en 为译文）
      styles/      桌面端浅色与深色设计令牌
resources/     应用与托盘图标
```

## 开发约定

- 渲染进程通过 `window.nodeloc.api.request()` 将社区 API 请求交给主进程。主进程使用 PKCE 换取会话，并通过系统加密服务保存 Bearer 令牌。
- 渲染进程启用沙箱和上下文隔离，通过预加载脚本提供的接口调用桌面功能。
- 用户可见文案走 i18n，API 错误按 `kind` 分类，由界面翻译为相应提示。调整视觉样式时，请核对浅色和深色主题。

## 许可证

NodeLoc Desktop 使用 [MIT License](LICENSE) 发布。`invox/` 及其他目录中包含的第三方组件继续适用其各自附带的许可证。
