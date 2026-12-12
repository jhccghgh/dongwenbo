// 学号：24002120307 姓名：董文博
// 时间：2026-11-26 创建，2026-12-12 增加知识库自动播种
// 本文件由大模型 DeepSeek-V4.1-Flash 辅助生成
// Express 中间层：API Key 保管、跨域、统一响应、请求/响应日志、静态托管前端

const path = require('path');
const express = require('express');
const cors = require('cors');
const multer = require('multer');

const config = require('./lib/config');
const repo = require('./lib/repo');
const llm = require('./lib/llm');
const store = require('./lib/store');
const { seedKbIfEmpty } = require('./lib/kb-seed');
const { ApiError, CODES, ok, sendError } = require('./lib/respond');

const aiRouter = require('./routes/ai');
const sessionsRouter = require('./routes/sessions');
const kbRouter = require('./routes/kb');
const userRouter = require('./routes/user');
const contentRouter = require('./routes/content');
const adminRouter = require('./routes/admin');

const app = express();
const startedAt = Date.now();

app.disable('x-powered-by');
app.use(cors());
app.use(express.json({ limit: '2mb' }));

// 请求日志：打印请求体，便于取证与调试（不含任何密钥）
app.use((req, res, next) => {
  if (!req.path.startsWith('/api')) return next();
  const time = new Date().toLocaleTimeString('zh-CN', { hour12: false });
  console.log(`\n[${time}] [请求] ${req.method} ${req.originalUrl}`);
  if (req.body && Object.keys(req.body).length) {
    const body = { ...req.body };
    ['apiKey', 'api_key', 'key', 'token', 'authorization'].forEach((field) => {
      if (body[field]) body[field] = '***';
    });
    const text = JSON.stringify(body);
    console.log('[请求体]', text.length > 4000 ? text.slice(0, 4000) + '…' : text);
  }
  next();
});

// 响应日志：打印统一响应体，便于与终端提示词日志对照
app.use((req, res, next) => {
  if (!req.path.startsWith('/api')) return next();
  const originalJson = res.json.bind(res);
  res.json = (body) => {
    const text = JSON.stringify(body);
    console.log(
      `[响应] ${req.method} ${req.originalUrl} → HTTP ${res.statusCode}｜${
        text.length > 2000 ? text.slice(0, 2000) + '…' : text
      }`
    );
    return originalJson(body);
  };
  next();
});

app.get('/api/health', async (req, res, next) => {
  try {
    const kb = await repo.get().kb.stats();
    ok(res, {
      ok: true,
      app: config.appName,
      student: config.student,
      model: llm.getConfig().model,
      hasApiKey: llm.isConfigured(),
      dataStore: repo.get().mode,
      kb,
      port: config.port,
      uptime: Math.round((Date.now() - startedAt) / 1000),
      time: new Date().toISOString()
    });
  } catch (err) {
    next(err);
  }
});

// 主接口：/api/ai/chat、/api/ai/chat/stream、/api/ai/sessions、/api/ai/kb/*
app.use('/api/ai', aiRouter);
app.use('/api/ai', sessionsRouter);
app.use('/api/ai', kbRouter);

// 用户与内容接口：/api/user/*、/api/home、/api/products/*、/api/services/*
app.use('/api/user', userRouter);
app.use('/api', contentRouter);

// 后台管理接口（需登录）：/api/admin/*
app.use('/api/admin', adminRouter);

// 兼容旧路径：/api/chat、/api/kb/*
app.use('/api', aiRouter);
app.use('/api', kbRouter);

app.use('/api', (req, res) => {
  sendError(res, new ApiError(CODES.NOT_FOUND, `接口不存在：${req.method} ${req.originalUrl}`, 404));
});

// 根路径进入登录页（已登录用户由 login.html 前端脚本自动跳转首页）
app.get('/', (req, res) => res.redirect('/login.html'));

// 前端静态托管：frontend/index.html、frontend/ai.html 等
app.use(
  express.static(config.frontendDir, {
    dotfiles: 'deny',
    index: 'index.html',
    maxAge: 0
  })
);

app.use((req, res, next) => {
  if (req.path.startsWith('/api')) return next();
  res
    .status(404)
    .type('text/plain; charset=utf-8')
    .send('页面不存在，请访问 http://localhost:' + config.port + '/index.html');
});

app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return sendError(
        res,
        new ApiError(
          CODES.FILE_TOO_LARGE,
          `文件超过 ${Math.round(config.limits.maxFileSize / 1024 / 1024)}MB 限制`,
          413
        )
      );
    }
    return sendError(res, new ApiError(CODES.BAD_REQUEST, '文件上传失败：' + err.message, 400));
  }

  // JSON 解析失败 / 请求体过大：归入参数错误，避免误报 5000
  if (err.type === 'entity.parse.failed' || (err instanceof SyntaxError && err.status === 400)) {
    return sendError(res, new ApiError(CODES.BAD_REQUEST, '请求体不是合法的 JSON', 400));
  }
  if (err.type === 'entity.too.large') {
    return sendError(res, new ApiError(CODES.FILE_TOO_LARGE, '请求体超过 2MB 限制', 413));
  }

  if (!(err instanceof ApiError)) console.error('[服务异常]', err);
  sendError(res, err);
});

function listen(port) {
  return new Promise((resolve) => {
    const server = app.listen(port, () => {
      console.log(`[服务] 已监听 http://localhost:${port}`);
      resolve(server);
    });
    server.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        console.warn(`[服务] 端口 ${port} 已被占用，跳过监听`);
      } else {
        console.warn(`[服务] 监听端口 ${port} 失败：${err.message}`);
      }
      resolve(null);
    });
  });
}

async function start() {
  store.ensureDirs();
  const repositories = await repo.init();

  console.log('\n==================================================');
  console.log(` ${config.appName}（RAG）后端启动中`);
  console.log(` 大模型：${config.llm.model}（${llm.isConfigured() ? 'Key 已配置' : 'Key 未配置'}）`);
  console.log(` 数据存储：${repositories.mode === 'mysql' ? 'MySQL 8.0' : 'JSON 文件（backend/data）'}`);
  console.log(` 向量模型：${config.embedding.enabled ? config.embedding.model : '已关闭（TF-IDF 检索）'}`);
  console.log('==================================================');

  const primary = await listen(config.port);
  for (const port of config.legacyPorts) {
    // eslint-disable-next-line no-await-in-loop
    await listen(port);
  }

  if (!primary) {
    console.error(`[服务] 主端口 ${config.port} 启动失败，请检查占用进程后重试`);
    process.exitCode = 1;
    return;
  }

  const kb = await repo.get().kb.stats();
  console.log('\n==================================================');
  console.log(` 页面地址：http://localhost:${config.port}/ai.html`);
  console.log(` 健康检查：http://localhost:${config.port}/api/health`);
  console.log(` 知识库：${kb.documents} 篇文档，${kb.chunks} 个片段`);
  if (kb.documents === 0) {
    // 知识库为空（云端临时数据目录重启后即如此）时自动播种 backend/kb-docs，异步执行不阻塞启动
    seedKbIfEmpty();
  }
  if (!llm.isConfigured()) {
    console.log(' 提示：请先在 backend/.env 中填写 LLM_API_KEY，然后重启后端');
  }
  console.log('==================================================\n');

  const shutdown = () => {
    console.log('\n[服务] 正在关闭…');
    repositories.close().catch(() => {});
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((err) => {
  console.error('[服务] 启动失败：', err);
  process.exit(1);
});
