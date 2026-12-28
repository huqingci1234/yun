<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/brand/cloudvault-lockup-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="public/brand/cloudvault-lockup-light.svg">
    <img alt="CloudVault" src="public/brand/cloudvault-lockup-light.svg" width="520">
  </picture><br>
  <strong>基于 Cloudflare Workers + Neon 对象存储的开源私有云盘。</strong><br>
  把文件放在边缘节点，不用维护服务器，也不用运行数据库。
</p>

  <a href="https://github.com/zqs1qiwan/cloudvault/tags">
    <img src="docs/badges/release.svg" alt="最新版本">
  </a>
  &nbsp;
  <a href="https://github.com/zqs1qiwan/cloudvault">
    <img src="docs/badges/stars.svg" alt="GitHub stars">
  </a>
  &nbsp;
  <a href="LICENSE">
    <img src="docs/badges/license.svg" alt="MIT">
  </a>
  <br>
  <img src="docs/badges/platform.svg" alt="Cloudflare Workers + Neon Object Storage">
  <br>
  <a href="https://zqs1qiwan.github.io/cloudvault/">使用文档</a> ·
  <a href="https://zqs1qiwan.github.io/cloudvault/features/webdav">WebDAV</a> ·
  <strong>简体中文</strong> ·
  <a href="README.en.md">English</a>
</p>

CloudVault 是一个跑在 Cloudflare Workers + Neon 对象存储上的开源私有云盘。Worker 负责应用、登录、分享链接和 WebDAV，Neon 私有对象存储保存文件本体，KV 保存账号、站点设置和分享签名密钥。支持上传、整理、在线预览，发布带密码的分享链接或访客目录，也能把同一个文件库通过 WebDAV 挂载到电脑；界面中英双语，支持深色和浅色主题。

## 界面预览

以下截图来自真实演示实例：文件管理、公开访问、分享设置与单文件分享页。

<p align="center">
  <a href="docs/screenshots/dashboard-zh.png"><img src="docs/screenshots/dashboard-zh.png" alt="CloudVault 后台：文件网格、文件夹树、上传与分享入口" width="100%"></a>
</p>
<p align="center"><strong>文件管理</strong> · 文件网格、文件夹树、上传与分享入口。</p>

<p align="center">
  <a href="docs/screenshots/guest-zh.png"><img src="docs/screenshots/guest-zh-crop.png" alt="未登录的公开分享页：共享文件夹与文件列表" width="100%"></a>
</p>
<p align="center"><strong>公开分享页</strong> · 未登录即可浏览共享文件夹和公开文件。</p>

<p align="center">
  <a href="docs/screenshots/share-dialog-zh.png"><img src="docs/screenshots/share-dialog-zh-crop.png" alt="分享文件：密码与有效期设置" width="100%"></a>
</p>
<p align="center"><strong>分享设置</strong> · 为文件设置密码和有效期。</p>

<p align="center">
  <a href="docs/screenshots/share-page-zh.png"><img src="docs/screenshots/share-page-zh.png" alt="公开分享页：图片预览与下载按钮" width="100%"></a>
</p>
<p align="center"><strong>单文件分享页</strong> · 图片预览、下载与分享链接。</p>

## 高可用性

CloudVault 运行在 Cloudflare 的全球边缘网络上。基础设施可用性 **100% 继承 Cloudflare 的 SLA**，CloudVault 本身不额外承诺或降低这一标准：

- **Workers**：99.99% SLO，见 [Cloudflare Workers SLA](https://www.cloudflare.com/workers-service-level-agreement/)。
- **Business 及合约客户**：Cloudflare 合同中的 100% uptime SLA 同样适用，见 [Workers 计划](https://workers.cloudflare.com/plans)。

## 主要功能

- **文件与文件夹** —— 拖拽上传、多级文件夹、重命名、移动、删除、批量打包 ZIP 下载。
- **分享链接** —— 支持密码保护和有效期，公开地址简洁易读。
- **访客访问** —— 整个文件夹开放给访客，也可单独排除某个子文件夹。
- **WebDAV** —— 用 rclone、Finder、资源管理器或 Cyberduck 挂载为网络硬盘。
- **在线预览** —— 图片、视频、音频、PDF、Markdown 和代码直接在浏览器中打开。
- **双主题、双语言** —— 深色 / 浅色模式，中文 / 英文一键切换。
- **边缘原生** —— 一个 Worker、一个 Neon 对象存储桶、一个 KV 命名空间；不需要虚拟机或 SQL 数据库。
- **默认私有** —— 所有账号共用一个文件库，没有公开注册入口。
- **品牌定制** —— 在后台修改站点名称、Logo 和站点图标。

## 工作原理

| 组件 | 职责 |
| --- | --- |
| Cloudflare Worker | 应用、登录、分享链接、WebDAV |
| Neon Object Storage | 文件本体 |
| KV | 账号、站点设置、分享签名密钥 |

## 安全

- 密码使用 PBKDF2 哈希；会话使用签名后的 HttpOnly Cookie。
- 登录尝试有频率限制；分享链接可设置密码和有效期。
- 需要额外防护时，可以把 `/admin` 放在 Cloudflare Access 后面。

## 部署

### 一键部署

当前版本使用 Neon 对象存储，不能使用上游仓库原有的 R2 一键部署模板。请按下面的手动步骤部署。

### 手动部署

**环境要求：** Node.js 20.19+、Wrangler 4+、Cloudflare Workers 账号，以及已创建私有桶的 Neon 项目。

```bash
git clone https://github.com/zqs1qiwan/cloudvault.git
cd cloudvault
npm install
```

在 Neon 控制台创建私有对象存储桶 `cloudvault-files` 并创建同时具有 `storage:read` 和 `storage:write` 权限的凭据；在 Cloudflare 创建 KV 命名空间：

```bash
wrangler kv namespace create VAULT_KV
```

复制配置模板，填入 KV 命名空间 ID，并设置 Neon 的 endpoint、bucket 和 region：

```bash
cp wrangler.example.jsonc wrangler.jsonc
```

部署：

```bash
npm run deploy
```

打开 Workers 域名后会自动跳转到 `/setup`，创建第一个管理员账号即可。账号创建成功后，该页面会自动失效。

不需要 `ADMIN_PASSWORD` 之类的部署密钥。`SESSION_SECRET` 也是可选的：分享链接的签名密钥会在首次使用时自动生成并存入 KV。

## 使用方法

- 在 `/login` 登录，后台地址是 `/admin`。
- 拖拽文件到窗口即可上传，也可以点击 **上传**；用 **新建文件夹** 创建目录。
- 右键文件或文件夹，可以分享、重命名、移动或删除。
- 在 **设置** 中开启 **启用访客页面**，共享文件就会出现在首页。
- 分享链接形如 `/s/<token>`，也支持 `/TVBOX/app.apk` 这样的简洁地址。
- WebDAV 地址为 `/dav/`，账号密码与网页登录相同。

点击页头右上角的 **EN / 中文** 即可切换语言，选择会保存在当前设备。

## 配置

站点名称、Logo 地址、访客页面和登录按钮都在后台的 **设置** 中管理。

账号在 **用户** 中管理：

- `admin` —— 文件、分享、WebDAV、站点设置和账号管理。
- `user` —— 文件、分享和 WebDAV。

所有账号共用一个文件库。最后一个管理员不能被降级或删除。

## 本地开发

```bash
npm run dev
```

打开 `http://127.0.0.1:8787/setup` 完成首次初始化。不需要 `.dev.vars` 文件。

## 参与贡献

欢迎提交 Issue 和 Pull Request。开始前请阅读 [贡献指南](CONTRIBUTING.md)；安全问题请按 [安全策略](SECURITY.md) 私下报告，不要开公开 Issue。提交 PR 前请先运行：

```bash
npm run check
```

## 相关链接

- [使用文档](https://zqs1qiwan.github.io/cloudvault/)
- [快速开始](https://zqs1qiwan.github.io/cloudvault/guide/quick-start)
- [WebDAV 指南](https://zqs1qiwan.github.io/cloudvault/features/webdav)
- [常见问题](https://zqs1qiwan.github.io/cloudvault/help/faq)
- [更新日志](https://zqs1qiwan.github.io/cloudvault/help/changelog)

## 交流群

- QQ 群：571111598
- QQ 群：956979768

## Spider JSON 资源入口

统一 JSON 索引：[spider/index.json](spider/index.json)

原始 JSON 地址：  
https://raw.githubusercontent.com/huqingci1234/yun/neon-final/spider/index.json

本目录包含 Spider 来源索引、目录 JSON API、容器构建和多平台部署配置。第三方 Spider 的搜索/详情/网盘解析/播放功能仍须逐个完成许可证核验、适配和运行测试后开放；未明确授权的代码不会直接打包再分发。

### 固定入口

- 静态索引（稳定地址）：https://raw.githubusercontent.com/huqingci1234/yun/neon-final/spider/index.json
- API 目录：`/v1/index`
- 健康检查：`/health`

### 自动化

- Spider API CI：JSON 校验、Python 编译、接口测试。
- GHCR：自动构建并发布 amd64/arm64 容器。
- Render：提供 Blueprint 与自动部署工作流（首次创建服务并配置 `RENDER_DEPLOY_HOOK` 后生效）。
- Fly.io：提供部署配置与工作流（需创建应用并配置 `FLY_API_TOKEN` 后生效）。

GitHub Actions 的定时工作流只会从仓库默认分支触发；为保持 `main` 不动，当前分支的上游同步工作流使用 push / 手动触发。要启用真正的每日定时同步，需要将调度入口放到默认分支，或另接外部定时器。

本项目采用 [MIT 许可证](LICENSE)。
