// 学号：24002120307 姓名：董文博
// 时间：2026-11-26
// 本文件由大模型 DeepSeek-V4.1-Flash 辅助生成
// AI 对话接口：POST /api/ai/chat（普通） 与 /api/ai/chat/stream（SSE 流式）

const express = require('express');
const llm = require('../lib/llm');
const repo = require('../lib/repo');
const { ok, ApiError, CODES } = require('../lib/respond');

const router = express.Router();

// 组装本轮消息：优先使用会话历史 + 本条 message；兼容前端直接传 messages
async function buildInput(body) {
  const sessionId = typeof body.sessionId === 'string' && body.sessionId ? body.sessionId : null;
  let history = [];

  if (sessionId) {
    const messages = await repo.get().sessions.messages(sessionId);
    if (messages === null) throw new ApiError(CODES.NOT_FOUND, '会话不存在', 404);
    history = messages.map((item) => ({ role: item.role, content: item.content }));
  }

  let list;
  if (typeof body.message === 'string') {
    list = [...history, { role: 'user', content: body.message }];
  } else if (Array.isArray(body.messages)) {
    list = body.messages;
  } else {
    throw new ApiError(CODES.EMPTY_INPUT, '请输入要发送的内容', 400);
  }

  return { sessionId, list };
}

// 避免重复写入同一条用户消息
async function ensureUserMessage(sessionId, text) {
  if (!sessionId) return;
  const sessions = repo.get().sessions;
  const messages = await sessions.messages(sessionId);
  const last = messages && messages[messages.length - 1];
  if (last && last.role === 'user' && last.content === text) return;
  await sessions.addMessage(sessionId, 'user', text);
}

async function addAssistantMessage(sessionId, text) {
  if (!sessionId || !text) return;
  await repo.get().sessions.addMessage(sessionId, 'assistant', text);
}

function sseWrite(res, event, data) {
  if (res.writableEnded) return;
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

router.post('/chat', async (req, res, next) => {
  const started = Date.now();
  try {
    const body = req.body || {};
    const { sessionId, list } = await buildInput(body);
    const prepared = await llm.prepare({ messages: list, useRag: body.useRag });

    await ensureUserMessage(sessionId, prepared.lastUser.content);
    const result = await llm.complete(prepared);
    await addAssistantMessage(sessionId, result.reply);

    ok(
      res,
      {
        sessionId,
        reply: result.reply,
        model: result.model,
        references: result.references,
        usage: result.usage,
        compressed: result.compressed,
        summary: result.summary,
        elapsed: Date.now() - started
      },
      'success'
    );
  } catch (err) {
    next(err);
  }
});

router.post('/chat/stream', async (req, res, next) => {
  const started = Date.now();
  let prepared;
  let sessionId = null;
  let partial = '';
  let closed = false;
  let persisted = false;
  const controller = new AbortController();

  try {
    const body = req.body || {};
    const input = await buildInput(body);
    sessionId = input.sessionId;
    prepared = await llm.prepare({ messages: input.list, useRag: body.useRag });

    // SSE 响应头：逐块推送并及时 flush
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    res.on('close', () => {
      if (!res.writableEnded) {
        closed = true;
        controller.abort();
      }
    });

    await ensureUserMessage(sessionId, prepared.lastUser.content);

    sseWrite(res, 'meta', {
      sessionId,
      references: prepared.references,
      compressed: prepared.compressed,
      model: llm.getConfig().model
    });

    const result = await llm.completeStream(prepared, {
      signal: controller.signal,
      onDelta(delta) {
        partial += delta;
        if (!closed) sseWrite(res, 'delta', { content: delta });
      }
    });

    await addAssistantMessage(sessionId, result.reply);
    persisted = true;

    sseWrite(res, 'done', {
      sessionId,
      reply: result.reply,
      model: result.model,
      usage: result.usage,
      references: result.references,
      compressed: result.compressed,
      summary: result.summary,
      elapsed: Date.now() - started
    });
    res.end();
  } catch (err) {
    // 准备阶段失败：返回统一 JSON，前端可按普通错误处理
    if (!res.headersSent) {
      next(err);
      return;
    }

    // 已开始推流后中断：保留已生成的部分内容，便于会话回放
    if (!persisted && partial.trim()) {
      try {
        await addAssistantMessage(sessionId, partial + '（生成已中断）');
      } catch (persistErr) {
        console.warn('[会话] 保存中断内容失败：', persistErr.message);
      }
    }

    if (!closed && !res.writableEnded) {
      sseWrite(res, 'error', {
        code: err.code || CODES.SERVER_ERROR,
        msg:
          err.code === CODES.CANCELLED
            ? '生成已中断'
            : err.message || '生成失败，请稍后重试'
      });
      res.end();
    } else if (!res.writableEnded) {
      res.end();
    }
  }
});

module.exports = router;
