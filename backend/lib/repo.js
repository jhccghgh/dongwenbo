// 学号：24002120307 姓名：董文博
// 时间：2026-11-26
// 本文件由大模型 DeepSeek-V4.1-Flash 辅助生成
// 数据层选择：优先 MySQL（DB_ENABLED=1），失败自动回退 JSON 文件

const config = require('./config');
const store = require('./store');
const db = require('./db');

let current = null;

async function init() {
  if (current) return current;

  if (config.db.enabled) {
    try {
      const repos = await db.init();
      console.log(
        `[数据层] 已连接 MySQL：${config.db.host}:${config.db.port}/${config.db.database}`
      );
      current = repos;
      return current;
    } catch (err) {
      console.warn('[数据层] MySQL 连接失败，已回退 JSON 文件存储：', err.message);
    }
  } else {
    console.log('[数据层] 未启用 MySQL（DB_ENABLED=0），使用 backend/data/*.json 存储');
  }

  current = {
    mode: 'json',
    sessions: store.sessions,
    kb: store.kb,
    users: store.users,
    products: store.products,
    devices: store.devices,
    services: store.services,
    close: async () => {}
  };
  return current;
}

function get() {
  if (!current) throw new Error('数据层尚未初始化');
  return current;
}

module.exports = { init, get };
