# Allergology-SYSU

中山大学变态反应学教研室平台前台的本地复现，可离线运行：不需要登录，也不需要访问原站。

## 快速开始

需要 Node.js 18+（开发使用 Node 24），无第三方依赖。

```powershell
npm start
```

打开 <http://127.0.0.1:8090/hoshealth>。

Windows 下也可以使用批处理脚本：

```bat
start.bat   :: 自动解压缺失的课程媒体，然后后台启动；PID 写入 .server.pid
stop.bat    :: 停止服务
```

课程视频与 PDF 以 3 MB 左右的分卷 ZIP 保存在 `mirror/filestore/<id>/`，原始 mp4/pdf 被
`.gitignore` 排除。新克隆的仓库双击 `start.bat` 时会用 Bandizip（`bz`）或 7-Zip
自动解压缺失的 mp4/pdf；已存在的文件不会覆盖。

默认监听 `127.0.0.1:8090`，可用 `HOST` / `PORT` 环境变量覆盖。

## 功能

- **教师风采**：中/英各 28 位教师，卡片弹层、`/hoshealth/teacher/{id}` 深链接与浏览器历史。
- **全部栏目**：视频、教案、案例、教师风采、课表、科普，以及“所有”聚合列表。
- **内容详情**：正文、图集、附件 PDF 预览（本地 cmap）、点赞/收藏/评论/下载/播放。
- **首页与搜索**：banner、首页楼层、站内搜索、中英文切换（`lang` 参数或 `Accept-Language`）。
- **论坛**：帖子列表/详情/回复、发帖与编辑、点赞、收藏、我的帖子/回复/点赞/收藏。
- **个人中心**：资料、头像、认证身份、收藏、我的评论、课程评价、代发/代评论授权。
- **智慧课堂**：概览、课程、课表、消息、学习资源、小组等页面。
- **自动登录**：本地页面使用固定的离线身份，不需要微信登录。

## 目录结构

```
server.js                 本地 HTTP 服务：静态镜像 + 兼容原 API 的 JSON 后端
mirror/                   与线上 URL 路径一致的静态资源
  pages/                  页面快照
  static/                 CSS / JS / 图片 / PDF cmap
  filestore/              课程视频与 PDF（分卷 ZIP 入库，原始媒体本地保留）
data/                     本地数据
  categories.*.json       分类（中/英）
  contents.*.json         内容列表（中/英）
  content/                {contentId}.{lang}.json 内容详情
  comments/               评论
  bbs/                    论坛帖子与回复
  auth/                   登录态数据（已匿名化，已 gitignore）
  api/                    首页楼层与 banner
tools/                    维护、拼装、检查与页面审计脚本
state/                    运行状态（已 gitignore）
```

## 本地实现说明与限制

- **数据是快照**：不会与原站同步；点赞、评论、发帖等写入只保存在 `state/state.json`。
- **管理后台未复现**：`/login` 只是 RuoYi 登录页镜像；验证码为静态占位图，
  提交登录会提示本地版本未包含管理后台。
- **AI 助手**：`/api/hoshealth/ai/*` 返回本地占位结果，不接入真实模型。
- **资源缺失**：两处图片在原站本身不可用，本地使用 1×1 占位图；文件 id 47
  （`3.4 成人支气管哮喘.mp4`）在数据源中已丢失，无法提供，其余 25 个课程文件可用。
- **PDF 预览**：`pdfh5.js` / `hos-pdf-preview.js` 中硬编码的第三方 cmap 地址由
  `server.js` 在响应时改写为本地路径，因此 PDF 预览完全离线可用。
