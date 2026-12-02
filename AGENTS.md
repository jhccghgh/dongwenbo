# AGENTS.md · 工程约定

> 项目：海尔智家 App + AI 小优（RAG）
> 学号：24002120307　姓名：董文博
> 本文件用于约定协作方式与代码规范，任何人（含 AI 助手）修改项目前应先阅读。

## 1. 目录规范

```
frontend/   前端页面与资源，仅原生 HTML / CSS / JavaScript
backend/    Node.js + Express 中间层与数据访问
```

- 前端不得引入 Vue、React、jQuery、Bootstrap、Tailwind 等框架或 CDN 资源。
- 所有前端资源（图片、字体、样式、脚本）必须存放在 `frontend/` 内并使用相对路径引用。
- 新增页面必须放入 `frontend/`，并在 `frontend/index.html` 中提供入口，任意页面互跳不超过两次点击。
- 后端运行时数据默认写入 `backend/data/`，不得提交到 Git；当前项目启用 MySQL 8.0 的 `haier_ai` 库，连接失败时自动回退该目录。

## 2. 密钥规范

- API Key、数据库密码只允许写入 `backend/.env`。
- `.env` 已在 `.gitignore` 中排除，严禁提交、截图或打印到终端/日志/前端。
- 前端只能请求后端接口，禁止直连大模型服务，禁止在 JS 中出现 `sk-` 开头的密钥。
- `.env.example` 只放占位符，不放真实凭据。

## 3. 后端接口规范

- 所有接口统一以 `/api/` 为前缀，AI 对话固定为 `POST /api/ai/chat`。
- 统一响应结构：

```json
{ "code": 0, "msg": "ok", "data": { } }
```

- `code` 约定：`0` 成功；`4001` 参数错误；`4002` 空输入；`4003` 输入超长；`4022` 文件格式错误；`4023` 文件过大；`4010` 未配置 Key；`4040` 资源不存在；`4290` 频率超限；`5001` 大模型调用失败；`5002` 超时；`5000` 服务器异常。
- 跨域：允许所有来源（`cors()`）。
- 超时：大模型请求默认 90 秒，超时返回 `5002`。
- 流式：`Content-Type: text/event-stream`，逐块 `res.write()` 推送，事件为 `meta` / `delta` / `done` / `error`。
- 服务端必须把请求体与响应体打印到终端，便于取证；日志中不得包含密钥。
- 端口固定 `8307`（学号 24002120307 后三位为 307），`3000`/`8325` 仅作兼容。

## 4. 前端交互规范

- JavaScript 效果不少于 6 个（轮播图、tab 选项卡、滚动监听、本地存储、表单校验、搜索过滤等，至少覆盖其中 3 种），每个效果需在报告中说明用途与触发方式。
- 动画不少于 3 处（canvas、transition、animation 至少覆盖 2 种），报告标注触发条件、时长、缓动方式。
- 聊天气泡区分用户与模型；输入框 Enter 发送、Shift+Enter 换行。
- 发送中显示加载状态并可中断；模型回复支持 Markdown 与代码块渲染。
- 所有请求与响应必须输出到浏览器控制台（`console.log` / `console.error`）。
- 知识库页需展示文件列表、上传进度、解析状态与删除操作。
- 禁止直接操作 `innerHTML` 插入未转义的用户输入；Markdown 渲染前必须做 HTML 转义。
- 页面文字一律由 HTML/CSS 实现，不得用带文字的截图充当页面图片；详情页必须通过 URL 传参（`detail.html?id=3`）加载数据。

## 5. 提示词与工程记录

- 每次向 AI 发出开发指令后，在 `yuanlei_prompt.md` 追加：`时间 | 提示词全文 | 大模型名称 | 产出与修改`。
- 接口变更同步更新 `backend/yuan_interface.md`。
- 数据库变更同步更新 `backend/yuan_database.md`（建表 SQL、字段说明、测试数据）。
- 提示词需包含：角色、任务、约束、输出格式、少样本示例；记录不少于 10 条。

## 6. 测试与提交

- 至少覆盖：正常输入、空输入、超长输入、特殊字符、快速连发、网络中断/超时。
- 在 Chrome / Edge 与多个视口宽度下检查页面。
- 提交前执行安全检查：确认 `backend/.env`、`backend/data/`、`node_modules/` 未被跟踪，前端无密钥。
- 未经项目负责人明确要求，不得执行 `git commit` / `git push`。

## 7. 发布与提交物

- 发布二选一：① Git 发布（GitHub/Gitee 公开，提交 ≥3 次且按功能分批、message 规范）；② 网络平台发布（前后端与数据均可在线访问）。本项目两者均已具备：
  - Git：`https://gitee.com/neusoft_wangyao_jsj/dwb00211`（main 分支）
  - 在线：`https://37n8yrav2cemrdnvqnc.traesite.cn`
- 发布链接必须写入 README.md 与项目报告。
- 提交物命名：`24002120307-董文博.zip / -prompt.md / -interface.md / -database.md / -database.sql / -.mp4 / -.pdf 与 .docx`；源码包不含 node_modules 与 .env。
- 演示视频：MP4、1–3 分钟、本人出镜或语音，含项目介绍、功能演示、技术亮点、AI 使用说明。
