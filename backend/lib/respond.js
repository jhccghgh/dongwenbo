// 学号：24002120307 姓名：董文博
// 时间：2026-11-26
// 本文件由大模型 DeepSeek-V4.1-Flash 辅助生成
// 统一响应结构 { code, msg, data } 与错误码映射

const CODES = {
  OK: 0,
  BAD_REQUEST: 4001,
  FILE_INVALID: 4022,
  FILE_TOO_LARGE: 4023,
  EMPTY_INPUT: 4002,
  TOO_LONG: 4003,
  NOT_FOUND: 4040,
  METHOD_NOT_ALLOWED: 4050,
  RATE_LIMIT: 4290,
  CONFIG_MISSING: 4010,
  LLM_FAIL: 5001,
  LLM_TIMEOUT: 5002,
  CANCELLED: 4990,
  SERVER_ERROR: 5000
};

class ApiError extends Error {
  constructor(code, msg, status = 400, data = null) {
    super(msg);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.data = data;
  }
}

function ok(res, data = {}, msg = 'ok') {
  return res.json({ code: CODES.OK, msg, data });
}

function sendError(res, err) {
  const apiError =
    err instanceof ApiError
      ? err
      : new ApiError(CODES.SERVER_ERROR, err.message || '服务器内部错误', 500);
  return res.status(apiError.status).json({
    code: apiError.code,
    msg: apiError.message,
    data: apiError.data
  });
}

// 把上游 HTTP 状态映射为业务错误码
function mapUpstreamError(status, detail) {
  if (status === 401 || status === 403) {
    return new ApiError(CODES.LLM_FAIL, '大模型鉴权失败，请检查 LLM_API_KEY 是否正确', 502);
  }
  if (status === 429) {
    return new ApiError(CODES.RATE_LIMIT, '大模型调用频率超限，请稍后重试', 429);
  }
  if (status >= 500) {
    return new ApiError(CODES.LLM_FAIL, `大模型服务暂时不可用（${status}）`, 502);
  }
  return new ApiError(
    CODES.LLM_FAIL,
    `大模型接口返回 ${status}：${String(detail || '').slice(0, 200)}`,
    502
  );
}

module.exports = { CODES, ApiError, ok, sendError, mapUpstreamError };
