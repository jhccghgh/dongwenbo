# 海尔智家 App 模仿网站 · LLM 应用设计

> 高级网页设计 I · 综合设计性实验
> 学号：24002120307　姓名：董文博
> 选题：海尔智家（智慧家庭手机 App）+ 知识库问答（RAG）

---

## 一、项目介绍

本项目模仿「海尔智家」手机 App，使用 **原生 HTML + CSS + JavaScript** 编写前端，并用 **Node.js + Express** 搭建中间层调用真实大模型 API。AI 小优支持多轮对话、历史压缩、流式输出、会话管理与 RAG 知识库问答。

- 前端页面：**14 个**（首页 / 栏目页 / 商品详情 / 设备详情 / 登录注册 / 个人中心 / 后台管理等）
- 不引入任何第三方框架、UI 库与 CDN，图片、CSS、JS、字体均为本地资源（ECharts 本地文件用于后台仪表盘）
- API Key 只保存在 `backend/.env`，前端与提交内容中不出现密钥
- 后端端口按指导书固定为 **8307**（学号 24002120307 后三位为 307），同时兼容监听 **3000/8325**
- 业务数据接口：用户注册/登录（密码加盐哈希）、商品列表/详情/搜索、服务列表、后台三实体增删改查（token 鉴权）、仪表盘统计

## 二、技术架构

| 层次 | 技术 | 说明 |
| --- | --- | --- |
| 表现层 | 原生 HTML5 / CSS3 / JavaScript | 页面渲染、气泡与 Markdown、fetch/SSE 调用后端 |
| 中间层 | Node.js 24 + Express + dotenv | Key 保管、跨域、统一响应、日志、转发大模型 |
| 模型服务 | 硅基流动 SiliconFlow（OpenAI 兼容） | 对话 `Qwen/Qwen2.5-7B-Instruct`，向量 `BAAI/bge-m3` |
| 数据层 | MySQL 8.0（当前启用）/ JSON 文件（自动回退） | 会话、消息、知识库文档与向量持久化 |

## 三、目录结构

```
haier_app/
├── frontend/                  # 前端（原生 HTML/CSS/JS）
│   ├── index.html             # 首页（智家）
│   ├── ai.html                # AI 小优（对话 + 会话 + 知识库）
│   ├── service.html / mall.html / mine.html / ...
│   ├── css/                   # 公共与页面样式（ai.css 含对话/Markdown/抽屉样式）
│   ├── js/ai-chat.js          # 小优前端逻辑（SSE、Markdown、会话、上传进度）
│   ├── assets/ mock/ font_... # 本地资源与 mock 数据
├── backend/                   # 后端中间层
│   ├── server.js              # 入口：跨域、日志、统一响应、静态托管
│   ├── routes/
│   │   ├── ai.js              # /api/ai/chat、/api/ai/chat/stream
│   │   ├── sessions.js        # /api/ai/sessions 会话与历史
│   │   └── kb.js              # /api/ai/kb 知识库上传/列表/删除
│   ├── lib/
│   │   ├── config.js          # 读取 .env
│   │   ├── llm.js             # 提示词、历史压缩、普通/流式调用
│   │   ├── rag.js             # 解析、切分、向量 + TF-IDF 混合检索
│   │   ├── embeddings.js      # /embeddings 向量化
│   │   ├── store.js           # JSON 兜底存储（kb.json / sessions.json）
│   │   ├── db.js              # MySQL 8.0 适配（可选）
│   │   └── repo.js            # 数据层选择（MySQL → JSON 自动回退）
│   ├── data/                  # 运行时数据（已 gitignore）
│   ├── yuan_interface.md      # 接口清单
│   ├── yuan_database.md       # 建表 SQL 与测试数据
│   ├── .env.example           # 环境变量模板
│   └── package.json
├── AGENTS.md                  # 工程约定（目录、密钥、接口、日志）
├── yuanlei_prompt.md          # 提示词与开发指令记录
└── README.md
```

## 四、运行步骤

### 1. 启动后端

```bash
cd backend
npm install
# 首次运行：复制 .env.example 为 .env，填写 LLM_API_KEY
npm start
```

启动成功后：

- AI 页面：`http://localhost:8307/ai.html`
- 健康检查：`http://localhost:8307/api/health`
- 兼容地址：`http://localhost:3000/ai.html`（LEGACY_PORTS 可配置）

### 2. 前端调试（可选）

若用 VS Code Live Server（如 5500 端口）打开页面，`js/ai-chat.js` 会自动探测 `8307` / `8325` / `3000` 后端并跨域请求。不要直接双击 `file://` 打开。

### 3. MySQL 数据层（当前已启用）

项目当前连接本机 MySQL 8.0 的 `haier_ai` 库，会话、消息、知识库文档与向量均已入库；连接失败时服务会自动回退 JSON 文件存储，不影响演示。

```bash
cd backend
# 将 data/*.json 中的历史数据导入 MySQL（可重复执行，会先清空四张表）
node scripts/import-json.js
```

数据库配置在 `backend/.env` 的 `DB_ENABLED` 与 `DB_*` 变量中，表结构与测试数据见 [yuan_database.md](backend/yuan_database.md)。

## 五、接口清单

统一响应：`{ "code": 0, "msg": "ok", "data": { } }`，`code` 非 0 表示失败。

| 接口 | 方法 | 用途 |
| --- | --- | --- |
| `/api/health` | GET | 健康检查：模型、Key 是否配置、存储模式、知识库统计 |
| `/api/ai/chat` | POST | 普通对话（`sessionId` + `message`，或直接传 `messages`） |
| `/api/ai/chat/stream` | POST | SSE 流式对话：`meta` / `delta` / `done` / `error` |
| `/api/ai/sessions` | GET / POST | 会话列表 / 新建会话 |
| `/api/ai/sessions/:id` | PATCH / DELETE | 重命名 / 删除会话 |
| `/api/ai/sessions/:id/messages` | GET | 历史消息回放 |
| `/api/ai/kb/documents` | GET | 知识库文档列表 |
| `/api/ai/kb/upload` | POST | 上传 PDF / TXT / MD（≤10MB），解析、切分、向量化入库 |
| `/api/ai/kb/documents/:id` | DELETE | 删除文档 |

完整请求/响应示例见 [yuan_interface.md](backend/yuan_interface.md)。

## 六、环境变量（`backend/.env`）

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `LLM_API_KEY` | 是 | 大模型 API Key，只在后端读取 |
| `LLM_BASE_URL` | 否 | OpenAI 兼容地址，默认 `https://api.siliconflow.cn/v1` |
| `LLM_MODEL` | 否 | 对话模型，默认 `Qwen/Qwen2.5-7B-Instruct` |
| `LLM_TEMPERATURE` / `LLM_MAX_TOKENS` | 否 | 生成参数 |
| `LLM_TIMEOUT_MS` | 否 | 大模型请求超时，默认 90000 |
| `PORT` | 否 | 主端口，默认 8307（指导书要求，学号后三位 307） |
| `LEGACY_PORTS` | 否 | 兼容端口，默认 3000 |
| `EMBEDDING_ENABLED` / `EMBEDDING_MODEL` | 否 | 向量化开关与模型，默认 `BAAI/bge-m3` |
| `DB_ENABLED` 等 | 否 | MySQL 连接配置，当前 `DB_ENABLED=1`，数据库 `haier_ai` |

## 七、功能清单

1. 设备卡片渲染、空间筛选、电源开关、添加设备、详情页温度/风速控制
2. AI 小优真实大模型对话：多轮上下文、超过 10 条自动摘要压缩、Token 预算提示
3. 流式输出（SSE）：逐字显示，支持「停止生成」
4. Markdown 渲染：标题、列表、引用、行内代码、代码块与复制按钮
5. 会话管理：列表、新建、重命名、删除、历史加载
6. 知识库（RAG）：上传进度、解析状态、文档列表与删除；Top-K 检索并显示「参考来源」
7. 输入体验：Enter 发送、Shift+Enter 换行、空输入/超长输入提示
8. 全链路日志：浏览器控制台打印请求/响应，后端终端打印提示词与模型返回

## 八、测试要点

| 场景 | 预期 |
| --- | --- |
| 空输入发送 | 提示「请输入内容后再发送」，不发请求 |
| 超长输入（>4000 字） | 前端提示，后端返回 `code=4003` |
| 特殊字符 / 表情 | 正常显示，不破坏 HTML |
| 快速连发 | 发送中禁用发送，需等待或点击停止 |
| 网络中断 / 超时 | 统一错误提示；大模型超时返回 `code=5002` |
| 未配置 Key | `/api/health` 显示 `hasApiKey=false`，对话返回 `code=4010` |
| 密钥安全 | 前端源码与 Git 提交中无 Key，`.env` 被忽略 |

## 九、控制台取证

每次问答后端终端会打印：

- `================ 发送给 LLM 的提示词（主对话） ================`：system prompt、知识库资料、多轮消息；
- `================ LLM 返回内容（主对话） ================`：模型回复、模型名与 token 用量。

浏览器控制台会打印 `[小优][请求]`、`[小优][响应]`、`[流式响应]`，可作为报告截图依据。

## 十、Git 说明

```bash
git log --oneline   # 查看开发记录
```

提交前确认 `backend/.env` 与 `backend/data/` 未被跟踪，源码压缩包以「学号-姓名」命名。

## 十一、发布链接

- Git 仓库（Gitee 公开）：https://gitee.com/neusoft_wangyao_jsj/dwb00211 （main 分支）
- 在线访问（网络平台发布，前端+后端+数据均在线）：https://37n8yrav2cemrdnvqnc.traesite.cn
