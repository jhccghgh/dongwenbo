// 学号：24002120307 姓名：董文博
// 时间：2026-11-26
// 将 backend/data 下的 JSON 会话/知识库数据导入 MySQL（一次性迁移，可重复执行）

const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

const config = require('../lib/config');
const db = require('../lib/db');

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    return fallback;
  }
}

function toDate(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const pad = (num) => String(num).padStart(2, '0');
  // 统一按服务器本地时间写入 DATETIME，避免读回时再被当作本地时间造成 8 小时偏移
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

async function main() {
  // 先通过适配器建表（CREATE TABLE IF NOT EXISTS）
  const repos = await db.init();
  await repos.close();

  const pool = mysql.createPool({
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    database: config.db.database,
    charset: 'utf8mb4',
    connectionLimit: 3
  });

  const sessionFile = path.join(config.dataDir, 'sessions.json');
  const kbFile = path.join(config.dataDir, 'kb.json');
  const sessions = readJson(sessionFile, { sessions: [] }).sessions || [];
  const documents = readJson(kbFile, { documents: [] }).documents || [];

  await pool.query('SET FOREIGN_KEY_CHECKS = 0');
  for (const table of ['dwb_messages', 'dwb_kb_chunks', 'dwb_sessions', 'dwb_kb_documents']) {
    await pool.query(`TRUNCATE TABLE ${table}`);
  }
  await pool.query('SET FOREIGN_KEY_CHECKS = 1');

  let messageCount = 0;
  for (const session of sessions) {
    await pool.query(
      'INSERT INTO dwb_sessions (id, title, created_at, updated_at) VALUES (?, ?, ?, ?)',
      [session.id, session.title || '新对话', toDate(session.createdAt), toDate(session.updatedAt)]
    );
    for (const message of session.messages || []) {
      await pool.query(
        'INSERT INTO dwb_messages (session_id, role, content, created_at) VALUES (?, ?, ?, ?)',
        [session.id, message.role, message.content, toDate(message.createdAt)]
      );
      messageCount += 1;
    }
  }

  let chunkCount = 0;
  for (const doc of documents) {
    const chunks = (doc.chunks || []).map((item) =>
      typeof item === 'string' ? { text: item, vector: null } : item
    );
    await pool.query(
      `INSERT INTO dwb_kb_documents (id, name, type, size, chars, chunk_count, status, file_path, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        doc.id,
        doc.name,
        doc.type,
        doc.size || 0,
        doc.chars || 0,
        chunks.length,
        doc.status || 'ready',
        doc.filePath || null,
        toDate(doc.createdAt)
      ]
    );
    for (let index = 0; index < chunks.length; index += 1) {
      const chunk = chunks[index];
      await pool.query(
        'INSERT INTO dwb_kb_chunks (doc_id, chunk_index, content, vector) VALUES (?, ?, ?, ?)',
        [doc.id, index + 1, chunk.text, chunk.vector ? JSON.stringify(chunk.vector) : null]
      );
      chunkCount += 1;
    }
  }

  const [rows] = await pool.query(
    'SELECT (SELECT COUNT(*) FROM dwb_sessions) AS s, (SELECT COUNT(*) FROM dwb_messages) AS m, (SELECT COUNT(*) FROM dwb_kb_documents) AS d, (SELECT COUNT(*) FROM dwb_kb_chunks) AS c'
  );
  console.log(
    `[迁移] 已导入 sessions=${rows[0].s} messages=${rows[0].m} kb_documents=${rows[0].d} kb_chunks=${rows[0].c}（本次写入 ${messageCount} 条消息、${chunkCount} 个片段）`
  );
  await pool.end();
}

main().catch((err) => {
  console.error('[迁移] 失败：', err.message);
  process.exit(1);
});
