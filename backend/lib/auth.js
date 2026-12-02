// 学号：24002120307 姓名：董文博
// 时间：2026-11-28
// 本文件由大模型 GLM 辅助生成
// 登录态与鉴权：令牌签发/校验、requireAuth 中间件（未登录返回 401）

const crypto = require('crypto');
const { ApiError, CODES } = require('./respond');

const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 令牌有效期 7 天

// 签发令牌：随机 48 位十六进制串，写入用户记录并设置过期时间
function dwbIssueToken(user, save) {
  const token = crypto.randomBytes(24).toString('hex');
  user.token = token;
  user.tokenExpire = Date.now() + TOKEN_TTL_MS;
  save(user);
  return token;
}

// 从 Authorization: Bearer <token> 或 x-token 头解析令牌
function dwbReadToken(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) return header.slice(7).trim();
  return (req.headers['x-token'] || '').trim() || '';
}

// 鉴权中间件：令牌缺失或失效返回 401，通过后挂载 req.user
function requireAuth(repo) {
  return async (req, res, next) => {
    try {
      const token = dwbReadToken(req);
      if (!token) {
        throw new ApiError(CODES.BAD_REQUEST, '未登录或登录已过期', 401);
      }
      const users = repo.get().users;
      const all = await users.all();
      const user = all.find((item) => item.token === token);
      if (!user || !user.tokenExpire || user.tokenExpire < Date.now()) {
        throw new ApiError(CODES.BAD_REQUEST, '登录已过期，请重新登录', 401);
      }
      req.user = user;
      next();
    } catch (err) {
      next(err);
    }
  };
}

module.exports = { dwbIssueToken, dwbReadToken, requireAuth, TOKEN_TTL_MS };
