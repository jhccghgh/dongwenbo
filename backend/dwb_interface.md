# 接口清单 · AI 小优（RAG）

> 学号：24002120307　姓名：董文博
> 更新时间：2026-11-26
> 基础地址：`http://localhost:8307`（兼容 `http://localhost:3000`、`http://localhost:8325`）
> 统一响应：`{ "code": 0, "msg": "ok", "data": { } }`，`code` 非 0 表示失败。

## 0. 错误码

| code | HTTP | 含义 |
| --- | --- | --- |
| 0 | 200 | 成功 |
| 4001 | 400 | 参数错误 |
| 4002 | 400 | 空输入 |
| 4003 | 400 | 单条消息超过 4000 字 |
| 4010 | 503 | 未配置 LLM_API_KEY |
| 4022 | 400 | 文件格式不支持或解析失败 |
| 4023 | 413 | 文件超过 10MB |
| 4040 | 404 | 接口 / 会话 / 文档不存在 |
| 4290 | 429 | 大模型调用频率超限 |
| 5001 | 502 | 大模型调用失败 |
| 5002 | 504 | 大模型请求超时 |
| 5000 | 500 | 服务器内部错误 |

---

## 1. 健康检查

`GET /api/health`

响应：

```json
{
  "code": 0,
  "msg": "ok",
  "data": {
    "ok": true,
    "app": "海尔智家 AI 小优",
    "student": { "id": "24002120307", "name": "董文博" },
    "model": "Qwen/Qwen2.5-7B-Instruct",
    "hasApiKey": true,
    "dataStore": "json",
    "kb": { "documents": 1, "chunks": 1 },
    "port": 8307,
    "uptime": 12,
    "time": "2026-11-26T08:51:29.610Z"
  }
}
```

---

## 2. 普通对话

`POST /api/ai/chat`

请求体（推荐：会话模式）：

```json
{
  "sessionId": "7a512951-4012-43b6-a51e-7968a65ef11e",
  "message": "夏天空调制冷设到多少度比较省电？",
  "useRag": true
}
```

兼容模式（无会话，直接传多轮消息）：

```json
{
  "messages": [
    { "role": "user", "content": "空调怎么用更省电？" }
  ],
  "useRag": true
}
```

响应：

```json
{
  "code": 0,
  "msg": "success",
  "data": {
    "sessionId": "7a512951-4012-43b6-a51e-7968a65ef11e",
    "reply": "建议将温度设定在 26℃ 左右……\n参考：《海尔空调使用与保养说明》第 1 段",
    "model": "Qwen/Qwen2.5-7B-Instruct",
    "references": [
      {
        "index": 1,
        "docId": "doc_mwxaul51b8p4",
        "docName": "haier_kongtiao_manual.txt",
        "chunkIndex": 1,
        "score": 0.056,
        "snippet": "海尔空调使用与保养说明……"
      }
    ],
    "usage": { "prompt_tokens": 730, "completion_tokens": 97, "total_tokens": 827 },
    "compressed": false,
    "elapsed": 2594
  }
}
```

说明：
- 传 `sessionId` 时，后端从数据库读取历史并把本条 `message` 追加进去；回答完成后自动落库。
- 历史超过 10 条时，较早消息压缩为摘要，保留最近 6 条。
- `useRag=false` 时跳过知识库检索。

---

## 3. 流式对话（SSE）

`POST /api/ai/chat/stream`

请求体同普通对话。

响应头：`Content-Type: text/event-stream; charset=utf-8`

事件序列：

```
event: meta
data: {"sessionId":"...","references":[...],"compressed":false,"model":"Qwen/Qwen2.5-7B-Instruct"}

event: delta
data: {"content":"建议"}

event: delta
data: {"content":"每两周"}

event: done
data: {"sessionId":"...","reply":"完整回答","model":"...","usage":{...},"references":[...],"elapsed":8213}

event: error
data: {"code":5001,"msg":"大模型调用失败"}
```

- 前端使用 `fetch` + `ReadableStream` 读取；点击「停止」时通过 `AbortController` 断开，后端同步中止上游请求。
- 中断时已生成的部分内容会以「（生成已中断）」写入会话，便于历史回放。

---

## 4. 会话管理

### 4.1 会话列表

`GET /api/ai/sessions`

```json
{
  "code": 0,
  "msg": "ok",
  "data": {
    "sessions": [
      {
        "id": "7a512951-4012-43b6-a51e-7968a65ef11e",
        "title": "夏天空调制冷设到多少度",
        "count": 4,
        "preview": "建议将温度设定在 26℃ 左右……",
        "createdAt": "2026-11-26T08:51:53.754Z",
        "updatedAt": "2026-11-26T08:52:10.000Z"
      }
    ]
  }
}
```

### 4.2 新建会话

`POST /api/ai/sessions`

```json
{ "title": "接口测试会话" }
```

响应 `data.session = { id, title, createdAt, updatedAt, messages: [] }`。

### 4.3 重命名会话

`PATCH /api/ai/sessions/:id`

```json
{ "title": "空调省电咨询" }
```

### 4.4 删除会话

`DELETE /api/ai/sessions/:id`

### 4.5 历史消息

`GET /api/ai/sessions/:id/messages`

```json
{
  "code": 0,
  "msg": "ok",
  "data": {
    "sessionId": "7a512951-4012-43b6-a51e-7968a65ef11e",
    "messages": [
      { "role": "user", "content": "夏天空调制冷设到多少度比较省电？", "createdAt": "2026-11-26T08:52:00.000Z" },
      { "role": "assistant", "content": "建议将温度设定在 26℃ 左右……", "createdAt": "2026-11-26T08:52:03.000Z" }
    ]
  }
}
```

---

## 5. 知识库（RAG）

### 5.1 文档列表

`GET /api/ai/kb/documents`

```json
{
  "code": 0,
  "msg": "ok",
  "data": {
    "documents": [
      {
        "id": "doc_mwxaul51b8p4",
        "name": "haier_kongtiao_manual.txt",
        "type": "txt",
        "size": 1280,
        "chars": 423,
        "status": "ready",
        "chunks": 1,
        "createdAt": "2026-11-25T10:20:00.000Z"
      }
    ]
  }
}
```

`status`：`ready` 已就绪 / `parsing` 解析中 / `failed` 解析失败。

### 5.2 上传文档

`POST /api/ai/kb/upload`

`multipart/form-data`，字段名 `file`；支持 `.pdf` / `.txt` / `.md`，≤10MB。

响应：

```json
{
  "code": 0,
  "msg": "上传并解析成功",
  "data": {
    "document": {
      "id": "doc_xxx",
      "name": "说明书.pdf",
      "type": "pdf",
      "size": 204800,
      "chars": 5210,
      "status": "ready",
      "chunks": 12,
      "createdAt": "2026-11-26T09:00:00.000Z"
    },
    "vectorized": true,
    "preview": "海尔空调使用与保养说明……"
  }
}
```

- 上传后先解析文本，按 520 字切分（重叠 80 字），再调用 `BAAI/bge-m3` 生成向量并入库。
- 向量化失败时 `vectorized=false`，检索自动回退 TF-IDF。

### 5.3 删除文档

`DELETE /api/ai/kb/documents/:id`

```json
{ "code": 0, "msg": "文档已删除", "data": { "id": "doc_xxx" } }
```

---

## 6. 兼容旧接口

| 旧接口 | 等价新接口 |
| --- | --- |
| `POST /api/chat` | `POST /api/ai/chat` |
| `POST /api/chat/stream` | `POST /api/ai/chat/stream` |
| `GET /api/kb/documents` | `GET /api/ai/kb/documents` |
| `POST /api/kb/upload` | `POST /api/ai/kb/upload` |
| `DELETE /api/kb/documents/:id` | `DELETE /api/ai/kb/documents/:id` |

---

## 7. 命令行测试示例

```bash
# 健康检查
curl http://localhost:8307/api/health

# 普通对话（Windows PowerShell 建议把 JSON 写入文件后 --data-binary "@body.json"）
curl -X POST http://localhost:8307/api/ai/chat \
  -H "Content-Type: application/json" \
  -d '{"message":"空调怎么用更省电？","useRag":true}'

# 流式对话
curl -N -X POST http://localhost:8307/api/ai/chat/stream \
  -H "Content-Type: application/json" \
  -d '{"message":"过滤网多久清洗一次？","useRag":true}'

# 上传文档
curl -F "file=@haier_kongtiao_manual.txt" http://localhost:8307/api/ai/kb/upload
```

---

## 10. 用户接口（2026-11-28 新增）

`POST /api/user/register` —— 注册（手机号唯一，密码服务端加盐哈希存储）

请求：`{ "phone": "15912348835", "code": "888888", "password": "haier123", "confirmPassword": "haier123" }`
（课程演示无法接入真实短信，验证码固定为 888888）

响应：

```json
{ "code": 0, "msg": "注册成功", "data": { "token": "48位十六进制", "user": { "id": 1, "phone": "15912348835", "name": "用户8835", "createdAt": "..." } } }
```

`POST /api/user/login` —— 登录（密码登录或演示验证码登录），返回 token 与用户信息

请求：`{ "phone": "15912348835", "password": "haier123" }` 或 `{ "phone": "15912348835", "code": "888888" }`

`GET /api/user/profile` —— 个人资料，请求头需携带 `Authorization: Bearer <token>`，未登录返回 401。

## 11. 内容接口（2026-11-28 新增）

| 接口 | 方法 | 示例 | 说明 |
| --- | --- | --- | --- |
| 首页聚合 | GET | `/api/home` | 天气/耗材/banner/推荐商品 |
| 商品列表 | GET | `/api/products/list?page=1&size=10&category=空调` | 分页，返回 total 与 list |
| 商品搜索 | GET | `/api/products/search?kw=冰箱&page=1` | 关键词过滤并分页 |
| 商品详情 | GET | `/api/products/detail?id=2` | 按 id 返回单条完整数据 |
| 服务列表 | GET | `/api/services/list?size=50` | 服务页卡片数据，按 grp 分组 |

## 12. 后台管理接口（2026-11-28 新增，全部需携带 token）

鉴权：请求头 `Authorization: Bearer <token>`；未登录/过期返回 `{ "code": 4001, "msg": "未登录或登录已过期" }`，HTTP 401。

| 实体 | 列表 | 新增 | 修改 | 删除 |
| --- | --- | --- | --- | --- |
| 商品 | GET `/api/admin/products?page=1&size=6&kw=冰箱` | POST `/api/admin/products` | PUT `/api/admin/products/3` | DELETE `/api/admin/products/3` |
| 设备 | GET `/api/admin/devices?page=1&size=6&kw=空调` | POST `/api/admin/devices` | PUT `/api/admin/devices/3` | DELETE `/api/admin/devices/3` |
| 用户 | GET `/api/admin/users?page=1&size=6&kw=8835` | POST `/api/admin/users` | PUT `/api/admin/users/3` | DELETE `/api/admin/users/3` |

统计：`GET /api/admin/stat/overview` —— 仪表盘数据（统计卡片、各分类商品数量、近7天注册用户、设备状态分布），图表由该接口真实数据驱动。
