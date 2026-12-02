// 学号：24002120307 姓名：董文博
// 时间：2026-11-26
// 本文件由大模型 DeepSeek-V4.1-Flash 辅助生成
// 统一读取 backend/.env 配置（API Key 只在服务端使用，不打印、不下发）

const path = require('path');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

function toNumber(value, fallback) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function toBool(value, fallback) {
  if (value === undefined || value === '') return fallback;
  return /^(1|true|yes|on)$/i.test(String(value).trim());
}

const port = toNumber(process.env.PORT, 8307);
const legacyPorts = String(process.env.LEGACY_PORTS || '3000')
  .split(',')
  .map((item) => toNumber(item.trim(), 0))
  .filter((item) => item > 0 && item !== port);

module.exports = {
  student: { id: '24002120307', name: '董文博' },
  appName: '海尔智家 AI 小优',
  port,
  legacyPorts,
  frontendDir: path.resolve(__dirname, '..', '..', 'frontend'),
  dataDir: path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', 'data')),
  llm: {
    apiKey: (process.env.LLM_API_KEY || '').trim(),
    baseUrl: (process.env.LLM_BASE_URL || 'https://api.siliconflow.cn/v1')
      .trim()
      .replace(/\/+$/, ''),
    model: (process.env.LLM_MODEL || 'Qwen/Qwen2.5-7B-Instruct').trim(),
    temperature: toNumber(process.env.LLM_TEMPERATURE, 0.6),
    maxTokens: toNumber(process.env.LLM_MAX_TOKENS, 800),
    timeout: toNumber(process.env.LLM_TIMEOUT_MS, 90000)
  },
  embedding: {
    enabled: toBool(process.env.EMBEDDING_ENABLED, true),
    model: (process.env.EMBEDDING_MODEL || 'BAAI/bge-m3').trim(),
    batchSize: toNumber(process.env.EMBEDDING_BATCH, 16),
    timeout: toNumber(process.env.EMBEDDING_TIMEOUT_MS, 30000)
  },
  db: {
    enabled: toBool(process.env.DB_ENABLED, false),
    host: process.env.DB_HOST || '127.0.0.1',
    port: toNumber(process.env.DB_PORT, 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'haier_ai'
  },
  limits: {
    maxFileSize: 10 * 1024 * 1024,
    maxMessageChars: 4000,
    maxMessages: 40,
    keepRecent: 6,
    compressThreshold: 10,
    topK: 4
  }
};
