// 学号：24002120307 姓名：董文博
// 时间：2026-11-28
// 本文件由大模型 GLM 辅助生成
// 用户接口：注册（密码加盐哈希存储）、登录（返回 token）、个人资料（需登录）

const express = require('express');
const { ApiError, CODES, ok } = require('../lib/respond');
const repo = require('../lib/repo');
const { dwbIssueToken, requireAuth } = require('../lib/auth');

const router = express.Router();

// 演示用短信验证码：课程项目无法接入真实短信，固定 888888
const DEMO_SMS_CODE = '888888';

const PHONE_RE = /^1\d{10}$/;
const PWD_RE = /^[\x21-\x7e]{6,20}$/; // 6-20 位可见 ASCII 字符

function dwbBadParams(msg) {
  return new ApiError(CODES.BAD_REQUEST, msg, 400);
}

// 注册参数校验：手机号、验证码、密码
function dwbValidateRegister(body) {
  if (!body.phone || !PHONE_RE.test(body.phone)) throw dwbBadParams('手机号格式不正确');
  if (!body.code || body.code !== DEMO_SMS_CODE) throw dwbBadParams('验证码错误（演示验证码为 888888）');
  if (!body.password || !PWD_RE.test(body.password)) throw dwbBadParams('密码需为 6-20 位字母、数字或符号');
  if (body.password !== body.confirmPassword) throw dwbBadParams('两次输入的密码不一致');
}

// POST /api/user/register —— 注册新用户，手机号唯一
router.post('/register', async (req, res, next) => {
  try {
    const body = req.body || {};
    dwbValidateRegister(body);
    const users = repo.get().users;
    const exists = await users.findByPhone(body.phone);
    if (exists) throw dwbBadParams('该手机号已注册，请直接登录');
    const user = await users.create({
      phone: body.phone,
      name: body.name || '用户' + body.phone.slice(-4),
      password: body.password
    });
    const token = dwbIssueToken(user, (u) => users.save(u));
    ok(res, { token, user: users.public(user) }, '注册成功');
  } catch (err) {
    next(err);
  }
});

// POST /api/user/login —— 密码登录或演示验证码登录，返回 token 与用户信息
router.post('/login', async (req, res, next) => {
  try {
    const body = req.body || {};
    if (!body.phone || !PHONE_RE.test(body.phone)) throw dwbBadParams('手机号格式不正确');

    const users = repo.get().users;
    const user = await users.findByPhone(body.phone);
    if (!user) throw new ApiError(CODES.NOT_FOUND, '账号不存在，请先注册', 404);

    const codeLogin = body.code !== undefined && body.code !== '';
    const pwdLogin = body.password !== undefined && body.password !== '';
    if (!codeLogin && !pwdLogin) throw dwbBadParams('请输入密码或验证码');

    if (codeLogin) {
      if (body.code !== DEMO_SMS_CODE) throw dwbBadParams('验证码错误（演示验证码为 888888）');
    } else {
      const hashed = users.hashPassword(body.password, user.salt);
      if (hashed !== user.passwordHash) throw dwbBadParams('密码错误');
    }

    const token = dwbIssueToken(user, (u) => users.save(u));
    ok(res, { token, user: users.public(user) }, '登录成功');
  } catch (err) {
    next(err);
  }
});

// GET /api/user/profile —— 个人资料（需携带 token）
router.get('/profile', requireAuth(repo), async (req, res, next) => {
  try {
    ok(res, { user: repo.get().users.public(req.user) });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
