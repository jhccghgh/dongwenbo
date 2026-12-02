// 学号：24002120307 姓名：董文博
// 时间：2026-11-26
// 本文件由大模型 DeepSeek-V4.1-Flash 辅助生成
// 会话管理接口：列表、新建、重命名、删除、历史消息

const express = require('express');
const repo = require('../lib/repo');
const { ok, ApiError, CODES } = require('../lib/respond');

const router = express.Router();

function checkedTitle(value) {
  const title = String(value || '').replace(/\s+/g, ' ').trim();
  if (!title) throw new ApiError(CODES.BAD_REQUEST, '会话标题不能为空', 400);
  if (title.length > 30) throw new ApiError(CODES.BAD_REQUEST, '会话标题不能超过 30 字', 400);
  return title;
}

router.get('/sessions', async (req, res, next) => {
  try {
    const sessions = await repo.get().sessions.list();
    ok(res, { sessions });
  } catch (err) {
    next(err);
  }
});

router.post('/sessions', async (req, res, next) => {
  try {
    const title = String((req.body && req.body.title) || '新对话').trim() || '新对话';
    const session = await repo.get().sessions.create(title);
    ok(res, { session }, '会话已创建');
  } catch (err) {
    next(err);
  }
});

router.patch('/sessions/:id', async (req, res, next) => {
  try {
    const title = checkedTitle(req.body && req.body.title);
    const session = await repo.get().sessions.rename(req.params.id, title);
    if (!session) throw new ApiError(CODES.NOT_FOUND, '会话不存在', 404);
    ok(res, { session }, '会话已重命名');
  } catch (err) {
    next(err);
  }
});

router.delete('/sessions/:id', async (req, res, next) => {
  try {
    const removed = await repo.get().sessions.remove(req.params.id);
    if (!removed) throw new ApiError(CODES.NOT_FOUND, '会话不存在或已被删除', 404);
    ok(res, { id: req.params.id }, '会话已删除');
  } catch (err) {
    next(err);
  }
});

router.get('/sessions/:id/messages', async (req, res, next) => {
  try {
    const messages = await repo.get().sessions.messages(req.params.id);
    if (!messages) throw new ApiError(CODES.NOT_FOUND, '会话不存在', 404);
    ok(res, { sessionId: req.params.id, messages });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
