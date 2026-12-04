// 学号：24002120307 姓名：董文博
// 时间：2026-11-28
// 数据库导出脚本：导出建表 SQL 与全部测试数据，用于课程提交（学号-姓名.sql）
// 用法：node backend/scripts/export-sql.js [输出文件]

const fs = require('fs');
const path = require('path');
const config = require('../lib/config');

async function main() {
  const mysql = require('mysql2/promise');
  const pool = mysql.createPool({
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    database: config.db.database,
    charset: 'utf8mb4'
  });

  const tables = ['dwb_sessions', 'dwb_messages', 'dwb_kb_documents', 'dwb_kb_chunks',
    'dwb_users', 'dwb_products', 'dwb_devices', 'dwb_services'];

  let out = `-- 学号：24002120307 姓名：董文博\n`;
  out += `-- 数据库导出：haier_ai（MySQL 8.0）\n`;
  out += `-- 导出时间：${new Date().toLocaleString('zh-CN', { hour12: false })}\n`;
  out += `-- 说明：含建库、建表 SQL 与测试数据，可据此重建数据库\n\n`;
  out += `CREATE DATABASE IF NOT EXISTS haier_ai DEFAULT CHARACTER SET utf8mb4 DEFAULT COLLATE utf8mb4_unicode_ci;\nUSE haier_ai;\n\n`;

  for (const table of tables) {
    try {
      const [[createRow]] = await pool.query(`SHOW CREATE TABLE ${table}`);
      out += `-- ${table} 建表\n${createRow['Create Table']};\n\n`;
      const [rows] = await pool.query(`SELECT * FROM ${table}`);
      if (rows.length) {
        const cols = Object.keys(rows[0]);
        out += `-- ${table} 测试数据（${rows.length} 条）\n`;
        for (const row of rows) {
          const values = cols.map((c) => {
            const v = row[c];
            if (v === null || v === undefined) return 'NULL';
            if (typeof v === 'number') return String(v);
            if (v instanceof Date) return `'${v.toISOString().slice(0, 19).replace('T', ' ')}'`;
            // JSON 列被 mysql2 解析为数组/对象，导出时需重新序列化（保留 [] 与 {}）
            if (Array.isArray(v) || (v && typeof v === 'object')) {
              return `'${JSON.stringify(v).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
            }
            return `'${String(v).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n')}'`;
          });
          out += `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${values.join(', ')});\n`;
        }
        out += '\n';
      } else {
        out += `-- ${table}：暂无数据（由接口产生）\n\n`;
      }
    } catch (err) {
      out += `-- ${table}：导出失败（${err.message}）\n\n`;
    }
  }

  const target = process.argv[2] || path.resolve(__dirname, '..', '..', '24002120307-董文博.sql');
  fs.writeFileSync(target, out, 'utf8');
  console.log(`[导出] 已写入 ${target}（${Math.round(out.length / 1024)}KB）`);
  await pool.end();
}

main().catch((err) => {
  console.error('[导出失败]', err.message);
  process.exit(1);
});
