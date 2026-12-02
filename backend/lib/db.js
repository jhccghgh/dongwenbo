// 学号：24002120307 姓名：董文博
// 时间：2026-11-26
// 本文件由大模型 DeepSeek-V4.1-Flash 辅助生成
// MySQL 8.0 数据层（可选）：会话、消息、知识库文档与向量持久化
// 未配置数据库或连接失败时，由 repo.js 自动回退到 JSON 存储

const crypto = require('crypto');
const config = require('./config');

let pool = null;

const DDL = [
  `CREATE TABLE IF NOT EXISTS dwb_sessions (
    id VARCHAR(40) NOT NULL PRIMARY KEY,
    title VARCHAR(100) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='会话表'`,
  `CREATE TABLE IF NOT EXISTS dwb_messages (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    session_id VARCHAR(40) NOT NULL,
    role ENUM('system','user','assistant') NOT NULL,
    content MEDIUMTEXT NOT NULL,
    tokens INT DEFAULT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_session (session_id),
    CONSTRAINT fk_dwb_message_session FOREIGN KEY (session_id) REFERENCES dwb_sessions (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='消息表'`,
  `CREATE TABLE IF NOT EXISTS dwb_kb_documents (
    id VARCHAR(40) NOT NULL PRIMARY KEY,
    name VARCHAR(200) NOT NULL,
    type VARCHAR(10) NOT NULL,
    size INT NOT NULL DEFAULT 0,
    chars INT NOT NULL DEFAULT 0,
    chunk_count INT NOT NULL DEFAULT 0,
    status VARCHAR(20) NOT NULL DEFAULT 'ready',
    file_path VARCHAR(500) DEFAULT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uk_name (name)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='知识库文档表'`,
  `CREATE TABLE IF NOT EXISTS dwb_kb_chunks (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    doc_id VARCHAR(40) NOT NULL,
    chunk_index INT NOT NULL,
    content MEDIUMTEXT NOT NULL,
    vector JSON DEFAULT NULL,
    KEY idx_doc (doc_id),
    CONSTRAINT fk_dwb_chunk_doc FOREIGN KEY (doc_id) REFERENCES dwb_kb_documents (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='知识库片段与向量表'`,
  `CREATE TABLE IF NOT EXISTS dwb_users (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    phone VARCHAR(11) NOT NULL,
    name VARCHAR(50) NOT NULL,
    salt VARCHAR(32) NOT NULL,
    password_hash CHAR(64) NOT NULL,
    token VARCHAR(64) DEFAULT '',
    token_expire BIGINT DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uk_phone (phone)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户表（密码加盐哈希存储）'`,
  `CREATE TABLE IF NOT EXISTS dwb_products (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(200) NOT NULL,
    category VARCHAR(50) NOT NULL DEFAULT '其他',
    price INT NOT NULL DEFAULT 0,
    sold VARCHAR(50) DEFAULT '',
    tag VARCHAR(50) DEFAULT '',
    img VARCHAR(200) DEFAULT '',
    alt VARCHAR(50) DEFAULT '',
    bg VARCHAR(200) DEFAULT '',
    desc_text VARCHAR(500) DEFAULT '',
    params VARCHAR(300) DEFAULT '',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_category (category)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='商品表（商城列表/详情）'`,
  `CREATE TABLE IF NOT EXISTS dwb_devices (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    type VARCHAR(50) NOT NULL DEFAULT 'ac',
    room VARCHAR(50) NOT NULL DEFAULT '客厅',
    status VARCHAR(20) NOT NULL DEFAULT '待机',
    power INT NOT NULL DEFAULT 0,
    temp DECIMAL(5,1) DEFAULT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='设备表（设备详情/后台管理）'`,
  `CREATE TABLE IF NOT EXISTS dwb_services (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    category VARCHAR(50) NOT NULL DEFAULT '维修',
    grp VARCHAR(10) NOT NULL DEFAULT 'repair',
    icon VARCHAR(20) DEFAULT '',
    label VARCHAR(100) NOT NULL,
    color VARCHAR(20) DEFAULT '',
    desc_text VARCHAR(300) DEFAULT '',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_category (category)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='服务表（服务页列表）'`
];

function iso(value) {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : String(value);
}

function parseVector(value) {
  if (!value) return null;
  if (Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : null;
  } catch (err) {
    return null;
  }
}

function titleOf(text) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  return (clean || '新对话').slice(0, 30);
}

async function ensureSchema() {
  for (const sql of DDL) {
    // eslint-disable-next-line no-await-in-loop
    await pool.query(sql);
  }
}

// 业务表为空时写入种子数据，保证 MySQL 模式开箱可用
async function seedBusinessTables() {
  const { SEED_PRODUCTS, SEED_DEVICES, SEED_SERVICES } = require('./seedData');

  async function seedIfEmpty(table, columns, rows) {
    const [countRows] = await pool.query(`SELECT COUNT(*) AS n FROM ${table}`);
    if (Number(countRows[0].n) > 0) return;
    for (const row of rows) {
      // eslint-disable-next-line no-await-in-loop
      await pool.query(
        `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
        columns.map((col) => row[col] === undefined ? null : row[col])
      );
    }
    console.log(`[数据层] 已为 ${table} 写入 ${rows.length} 条种子数据`);
  }

  await seedIfEmpty('dwb_products',
    ['id', 'name', 'category', 'price', 'sold', 'tag', 'img', 'alt', 'bg', 'desc_text', 'params'],
    SEED_PRODUCTS.map((p) => ({ ...p, desc_text: p.desc })));
  await seedIfEmpty('dwb_devices',
    ['id', 'name', 'type', 'room', 'status', 'power', 'temp'],
    SEED_DEVICES);
  await seedIfEmpty('dwb_services',
    ['id', 'category', 'grp', 'icon', 'label', 'color', 'desc_text'],
    SEED_SERVICES.map((s) => ({ ...s, desc_text: s.desc })));
}

async function init() {
  // 延迟加载：未启用 MySQL 时不引入 mysql2 依赖
  const mysql = require('mysql2/promise');
  pool = mysql.createPool({
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    database: config.db.database,
    charset: 'utf8mb4',
    waitForConnections: true,
    connectionLimit: 5,
    connectTimeout: 5000
  });
  await pool.query('SELECT 1');
  await ensureSchema();
  await seedBusinessTables();

  const sessions = {
    async list() {
      const [rows] = await pool.query(
        `SELECT s.id, s.title, s.created_at, s.updated_at,
                (SELECT COUNT(*) FROM dwb_messages m WHERE m.session_id = s.id) AS count,
                (SELECT m2.content FROM dwb_messages m2 WHERE m2.session_id = s.id ORDER BY m2.id DESC LIMIT 1) AS preview
         FROM dwb_sessions s ORDER BY s.updated_at DESC`
      );
      return rows.map((row) => ({
        id: row.id,
        title: row.title,
        count: Number(row.count) || 0,
        preview: row.preview ? String(row.preview).replace(/\s+/g, ' ').slice(0, 40) : '',
        createdAt: iso(row.created_at),
        updatedAt: iso(row.updated_at)
      }));
    },

    async create(title) {
      const id = crypto.randomUUID();
      await pool.query('INSERT INTO dwb_sessions (id, title) VALUES (?, ?)', [id, titleOf(title)]);
      const [rows] = await pool.query(
        'SELECT id, title, created_at, updated_at FROM dwb_sessions WHERE id = ?',
        [id]
      );
      const row = rows[0];
      return { id, title: row.title, createdAt: iso(row.created_at), updatedAt: iso(row.updated_at), messages: [] };
    },

    async rename(id, title) {
      const [result] = await pool.query('UPDATE dwb_sessions SET title = ?, updated_at = NOW() WHERE id = ?', [
        titleOf(title),
        id
      ]);
      if (!result.affectedRows) {
        const [rows] = await pool.query('SELECT COUNT(*) AS n FROM dwb_sessions WHERE id = ?', [id]);
        if (!rows[0] || !Number(rows[0].n)) return null;
      }
      const [rows] = await pool.query('SELECT id, title, updated_at FROM dwb_sessions WHERE id = ?', [id]);
      return rows[0] ? { id, title: rows[0].title, updatedAt: iso(rows[0].updated_at) } : null;
    },

    async remove(id) {
      const [result] = await pool.query('DELETE FROM dwb_sessions WHERE id = ?', [id]);
      return result.affectedRows > 0;
    },

    async messages(id) {
      const [exists] = await pool.query('SELECT COUNT(*) AS n FROM dwb_sessions WHERE id = ?', [id]);
      if (!exists[0] || !Number(exists[0].n)) return null;
      const [rows] = await pool.query(
        'SELECT role, content, created_at FROM dwb_messages WHERE session_id = ? ORDER BY id ASC',
        [id]
      );
      return rows.map((row) => ({ role: row.role, content: row.content, createdAt: iso(row.created_at) }));
    },

    async addMessage(id, role, content) {
      const [exists] = await pool.query('SELECT COUNT(*) AS n FROM dwb_sessions WHERE id = ?', [id]);
      if (!exists[0] || !Number(exists[0].n)) return null;
      await pool.query('INSERT INTO dwb_messages (session_id, role, content) VALUES (?, ?, ?)', [id, role, content]);
      await pool.query('UPDATE dwb_sessions SET updated_at = NOW() WHERE id = ?', [id]);
      const [countRows] = await pool.query(
        "SELECT COUNT(*) AS n FROM dwb_messages WHERE session_id = ? AND role = 'user'",
        [id]
      );
      // 首条用户消息自动命名会话
      if (role === 'user' && Number(countRows[0].n) === 1) {
        await pool.query('UPDATE dwb_sessions SET title = ? WHERE id = ?', [titleOf(content), id]);
      }
      return { role, content, createdAt: new Date().toISOString() };
    }
  };

  const kb = {
    async listDocuments() {
      const [rows] = await pool.query(
        `SELECT id, name, type, size, chars, chunk_count, status, created_at
         FROM dwb_kb_documents ORDER BY created_at DESC`
      );
      return rows.map((row) => ({
        id: row.id,
        name: row.name,
        type: row.type,
        size: row.size,
        chars: row.chars,
        status: row.status,
        chunks: row.chunk_count,
        createdAt: iso(row.created_at)
      }));
    },

    async addDocument(doc) {
      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();
        const [oldRows] = await connection.query('SELECT id FROM dwb_kb_documents WHERE name = ?', [doc.name]);
        for (const old of oldRows) {
          await connection.query('DELETE FROM dwb_kb_documents WHERE id = ?', [old.id]);
        }
        await connection.query(
          `INSERT INTO dwb_kb_documents (id, name, type, size, chars, chunk_count, status, file_path)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [doc.id, doc.name, doc.type, doc.size, doc.chars, doc.chunks.length, doc.status || 'ready', doc.filePath || null]
        );
        for (let index = 0; index < doc.chunks.length; index += 1) {
          const chunk = doc.chunks[index];
          await connection.query(
            'INSERT INTO dwb_kb_chunks (doc_id, chunk_index, content, vector) VALUES (?, ?, ?, ?)',
            [doc.id, index + 1, chunk.text, chunk.vector ? JSON.stringify(chunk.vector) : null]
          );
        }
        await connection.commit();
        return doc;
      } catch (err) {
        await connection.rollback();
        throw err;
      } finally {
        connection.release();
      }
    },

    async removeDocument(id) {
      const [rows] = await pool.query('SELECT file_path FROM dwb_kb_documents WHERE id = ?', [id]);
      if (!rows.length) return { ok: false, filePath: null };
      await pool.query('DELETE FROM dwb_kb_documents WHERE id = ?', [id]);
      return { ok: true, filePath: rows[0].file_path || '' };
    },

    async allChunks() {
      const [rows] = await pool.query(
        `SELECT c.doc_id, c.chunk_index, c.content, c.vector, d.name
         FROM dwb_kb_chunks c JOIN dwb_kb_documents d ON d.id = c.doc_id
         ORDER BY d.created_at ASC, c.chunk_index ASC`
      );
      return rows.map((row) => ({
        docId: row.doc_id,
        docName: row.name,
        chunkIndex: row.chunk_index,
        text: row.content,
        vector: parseVector(row.vector)
      }));
    },

    async stats() {
      const [docRows] = await pool.query('SELECT COUNT(*) AS n FROM dwb_kb_documents');
      const [chunkRows] = await pool.query('SELECT COUNT(*) AS n FROM dwb_kb_chunks');
      return { documents: Number(docRows[0].n) || 0, chunks: Number(chunkRows[0].n) || 0 };
    }
  };

  /* 业务实体：用户 / 商品 / 设备 / 服务 */

  const dwbRowsToProducts = (rows) =>
    rows.map((row) => ({
      id: row.id,
      name: row.name,
      category: row.category,
      price: Number(row.price),
      sold: row.sold || '',
      tag: row.tag || '',
      img: row.img || '',
      alt: row.alt || '',
      bg: row.bg || '',
      desc: row.desc_text || '',
      params: row.params || '',
      createdAt: iso(row.created_at)
    }));

  const dwbRowsToDevices = (rows) =>
    rows.map((row) => ({
      id: row.id,
      name: row.name,
      type: row.type,
      room: row.room,
      status: row.status,
      power: Number(row.power) || 0,
      temp: row.temp === null || row.temp === undefined ? null : Number(row.temp),
      createdAt: iso(row.created_at)
    }));

  const dwbRowsToServices = (rows) =>
    rows.map((row) => ({
      id: row.id,
      category: row.category,
      grp: row.grp || 'repair',
      icon: row.icon || '',
      label: row.label,
      color: row.color || '',
      desc: row.desc_text || '',
      createdAt: iso(row.created_at)
    }));

  function dwbEntityRepo(table, columns, mapRows, orderBy) {
    return {
      async paged({ kw, category, page, size }) {
        const where = [];
        const values = [];
        if (kw) {
          where.push(`(${columns.map((col) => `${col} LIKE ?`).join(' OR ')})`);
          columns.forEach(() => values.push(`%${kw}%`));
        }
        if (category && category !== 'all') {
          where.push('category = ?');
          values.push(category);
        }
        const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
        const [countRows] = await pool.query(`SELECT COUNT(*) AS n FROM ${table} ${whereSql}`, values);
        const [rows] = await pool.query(
          `SELECT * FROM ${table} ${whereSql} ORDER BY ${orderBy} DESC LIMIT ? OFFSET ?`,
          [...values, size, (page - 1) * size]
        );
        return { total: Number(countRows[0].n) || 0, list: mapRows(rows) };
      },

      async byId(id) {
        const [rows] = await pool.query(`SELECT * FROM ${table} WHERE id = ?`, [id]);
        return rows.length ? mapRows(rows)[0] : null;
      },

      async add(item) {
        const cols = columns.map((col) => item[col] === undefined ? null : item[col]);
        const [result] = await pool.query(
          `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
          cols
        );
        return this.byId(result.insertId);
      },

      async update(id, patch) {
        const keys = Object.keys(patch).filter((key) => columns.includes(key));
        if (!keys.length) return this.byId(id);
        const [result] = await pool.query(
          `UPDATE ${table} SET ${keys.map((key) => `${key} = ?`).join(', ')} WHERE id = ?`,
          [...keys.map((key) => patch[key]), id]
        );
        return result.affectedRows ? this.byId(id) : null;
      },

      async remove(id) {
        const [result] = await pool.query(`DELETE FROM ${table} WHERE id = ?`, [id]);
        return result.affectedRows > 0;
      },

      async all() {
        const [rows] = await pool.query(`SELECT * FROM ${table} ORDER BY ${orderBy} DESC`);
        return mapRows(rows);
      }
    };
  }

  const dwbProductColumns = ['name', 'category', 'price', 'sold', 'tag', 'img', 'alt', 'bg', 'desc_text', 'params'];
  const dwbDeviceColumns = ['name', 'type', 'room', 'status', 'power', 'temp'];
  const dwbServiceColumns = ['category', 'grp', 'icon', 'label', 'color', 'desc_text'];

  const products = dwbEntityRepo('dwb_products', dwbProductColumns, dwbRowsToProducts, 'id');
  const devices = dwbEntityRepo('dwb_devices', dwbDeviceColumns, dwbRowsToDevices, 'id');
  const services = dwbEntityRepo('dwb_services', dwbServiceColumns, dwbRowsToServices, 'id');

  const users = {
    async findByPhone(phone) {
      const [rows] = await pool.query('SELECT * FROM dwb_users WHERE phone = ?', [phone]);
      return rows.length ? dwbRowToUser(rows[0]) : null;
    },

    async findById(id) {
      const [rows] = await pool.query('SELECT * FROM dwb_users WHERE id = ?', [id]);
      return rows.length ? dwbRowToUser(rows[0]) : null;
    },

    async create({ phone, name, password }) {
      const salt = crypto.randomBytes(8).toString('hex');
      const [result] = await pool.query(
        'INSERT INTO dwb_users (phone, name, salt, password_hash) VALUES (?, ?, ?, ?)',
        [phone, name || '用户' + phone.slice(-4), salt, this.hashPassword(password, salt)]
      );
      return this.findById(result.insertId);
    },

    async save(user) {
      await pool.query(
        'UPDATE dwb_users SET token = ?, token_expire = ? WHERE id = ?',
        [user.token || '', user.tokenExpire || 0, user.id]
      );
      return user;
    },

    async paged({ kw, page, size }) {
      const where = kw ? 'WHERE phone LIKE ? OR name LIKE ?' : '';
      const values = kw ? [`%${kw}%`, `%${kw}%`] : [];
      const [countRows] = await pool.query(`SELECT COUNT(*) AS n FROM dwb_users ${where}`, values);
      const [rows] = await pool.query(
        `SELECT * FROM dwb_users ${where} ORDER BY id DESC LIMIT ? OFFSET ?`,
        [...values, size, (page - 1) * size]
      );
      return { total: Number(countRows[0].n) || 0, list: rows.map(dwbRowToUser) };
    },

    async remove(id) {
      const [result] = await pool.query('DELETE FROM dwb_users WHERE id = ?', [id]);
      return result.affectedRows > 0;
    },

    async all() {
      const [rows] = await pool.query('SELECT * FROM dwb_users ORDER BY id DESC');
      return rows.map(dwbRowToUser);
    },

    async countByDay(days) {
      const [rows] = await pool.query(
        `SELECT DATE(created_at) AS day, COUNT(*) AS n FROM dwb_users
         WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY) GROUP BY DATE(created_at) ORDER BY day`,
        [days]
      );
      return rows.map((row) => ({ day: iso(row.day), count: Number(row.n) || 0 }));
    },

    hashPassword: (password, salt) =>
      crypto.createHash('sha256').update(salt + ':' + password).digest('hex'),

    // 对外返回的安全字段（不含密码哈希/盐/令牌）
    public: (user) => ({ id: user.id, phone: user.phone, name: user.name, createdAt: user.createdAt })
  };

  function dwbRowToUser(row) {
    return {
      id: row.id,
      phone: row.phone,
      name: row.name,
      salt: row.salt,
      passwordHash: row.password_hash,
      token: row.token || '',
      tokenExpire: Number(row.token_expire) || 0,
      createdAt: iso(row.created_at)
    };
  }

  return { mode: 'mysql', sessions, kb, users, products, devices, services, close: () => pool.end() };
}

module.exports = { init };
