// 学号：24002120307 姓名：董文博
// 时间：2026-11-26
// 本文件由大模型 DeepSeek-V4.1-Flash 辅助生成
// 本地 JSON 持久化（MySQL 未启用时的兜底）：知识库文档/向量、会话、消息

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const config = require('./config');

const DATA_DIR = config.dataDir;
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const KB_FILE = path.join(DATA_DIR, 'kb.json');
const SESSION_FILE = path.join(DATA_DIR, 'sessions.json');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const PRODUCTS_FILE = path.join(DATA_DIR, 'products.json');
const DEVICES_FILE = path.join(DATA_DIR, 'devices.json');
const SERVICES_FILE = path.join(DATA_DIR, 'services.json');

function ensureDirs() {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    if (err.code !== 'ENOENT') console.warn(`[存储] 读取 ${path.basename(file)} 失败：`, err.message);
    return fallback;
  }
}

// 先写临时文件再替换，避免进程中断造成半截 JSON
function writeJson(file, data) {
  ensureDirs();
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

/* ---------------- 知识库 ---------------- */

// 兼容旧格式 chunks: string[]，统一成 { text, vector }
function normalizeDocument(doc) {
  const chunks = (doc.chunks || []).map((item) =>
    typeof item === 'string' ? { text: item, vector: null } : { text: item.text, vector: item.vector || null }
  );
  return {
    id: doc.id,
    name: doc.name,
    type: doc.type,
    size: doc.size,
    chars: doc.chars,
    status: doc.status || 'ready',
    filePath: doc.filePath || '',
    createdAt: doc.createdAt || new Date().toISOString(),
    chunks
  };
}

function readKb() {
  const kb = readJson(KB_FILE, { version: 2, documents: [] });
  const documents = Array.isArray(kb.documents) ? kb.documents.map(normalizeDocument) : [];
  return { version: 2, documents };
}

function listDocuments() {
  return readKb().documents.map((doc) => ({
    id: doc.id,
    name: doc.name,
    type: doc.type,
    size: doc.size,
    chars: doc.chars,
    status: doc.status,
    chunks: doc.chunks.length,
    createdAt: doc.createdAt
  }));
}

function addDocument(doc) {
  const kb = readKb();
  const old = kb.documents.find((item) => item.name === doc.name);
  if (old) removeFileQuietly(old.filePath);
  kb.documents = kb.documents.filter((item) => item.name !== doc.name);
  kb.documents.push(normalizeDocument(doc));
  writeJson(KB_FILE, kb);
  return doc;
}

function removeDocument(id) {
  const kb = readKb();
  const target = kb.documents.find((item) => item.id === id);
  if (!target) return { ok: false, filePath: null };
  kb.documents = kb.documents.filter((item) => item.id !== id);
  writeJson(KB_FILE, kb);
  removeFileQuietly(target.filePath);
  return { ok: true, filePath: target.filePath };
}

function allChunks() {
  const chunks = [];
  readKb().documents.forEach((doc) => {
    doc.chunks.forEach((chunk, index) => {
      chunks.push({
        docId: doc.id,
        docName: doc.name,
        chunkIndex: index + 1,
        text: chunk.text,
        vector: chunk.vector || null
      });
    });
  });
  return chunks;
}

function kbStats() {
  const kb = readKb();
  return {
    documents: kb.documents.length,
    chunks: kb.documents.reduce((sum, doc) => sum + doc.chunks.length, 0)
  };
}

function saveUploadFile(id, ext, buffer) {
  ensureDirs();
  const filePath = path.join(UPLOAD_DIR, id + ext);
  fs.writeFileSync(filePath, buffer);
  return filePath;
}

function removeFileQuietly(filePath) {
  if (!filePath) return;
  try {
    fs.unlinkSync(filePath);
  } catch (err) {
    if (err.code !== 'ENOENT') console.warn('[存储] 删除上传文件失败：', err.message);
  }
}

/* ---------------- 会话 ---------------- */

function readSessions() {
  const data = readJson(SESSION_FILE, { version: 1, sessions: [] });
  const sessions = Array.isArray(data.sessions) ? data.sessions : [];
  sessions.forEach((session) => {
    session.messages = Array.isArray(session.messages) ? session.messages : [];
  });
  return { version: 1, sessions };
}

function titleOf(text) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  return (clean || '新对话').slice(0, 30);
}

function listSessions() {
  return readSessions()
    .sessions.slice()
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
    .map((session) => {
      const last = session.messages[session.messages.length - 1];
      return {
        id: session.id,
        title: session.title,
        count: session.messages.length,
        preview: last ? String(last.content).replace(/\s+/g, ' ').slice(0, 40) : '',
        createdAt: session.createdAt,
        updatedAt: session.updatedAt
      };
    });
}

function createSession(title) {
  const data = readSessions();
  const now = new Date().toISOString();
  const session = {
    id: crypto.randomUUID(),
    title: titleOf(title),
    createdAt: now,
    updatedAt: now,
    messages: []
  };
  data.sessions.push(session);
  writeJson(SESSION_FILE, data);
  return session;
}

function findSession(data, id) {
  return data.sessions.find((session) => session.id === id);
}

function renameSession(id, title) {
  const data = readSessions();
  const session = findSession(data, id);
  if (!session) return null;
  session.title = titleOf(title);
  session.updatedAt = new Date().toISOString();
  writeJson(SESSION_FILE, data);
  return session;
}

function removeSession(id) {
  const data = readSessions();
  const before = data.sessions.length;
  data.sessions = data.sessions.filter((session) => session.id !== id);
  if (data.sessions.length === before) return false;
  writeJson(SESSION_FILE, data);
  return true;
}

function getMessages(id) {
  const session = findSession(readSessions(), id);
  if (!session) return null;
  return session.messages.map((message) => ({
    role: message.role,
    content: message.content,
    createdAt: message.createdAt
  }));
}

function addMessage(id, role, content) {
  const data = readSessions();
  const session = findSession(data, id);
  if (!session) return null;
  const now = new Date().toISOString();
  session.messages.push({ role, content, createdAt: now });
  session.updatedAt = now;
  // 首条用户消息自动作为会话标题
  if (session.messages.length === 1 && role === 'user') session.title = titleOf(content);
  writeJson(SESSION_FILE, data);
  return { role, content, createdAt: now };
}

/* ---------------- 用户 / 商品 / 设备 / 服务（业务实体，JSON 兜底存储） ---------------- */

// 种子数据与 MySQL 模式共用，统一放在 lib/seedData.js
const { SEED_PRODUCTS, SEED_DEVICES, SEED_SERVICES } = require('./seedData');

function seedIfEmpty(file, list, seed) {
  if (!fs.existsSync(file)) writeJson(file, { version: 1, list: seed });
  return list;
}

function readList(file) {
  const data = readJson(file, { version: 1, list: [] });
  return Array.isArray(data.list) ? data.list : [];
}

function writeList(file, list) {
  writeJson(file, { version: 1, list });
}

function nextId(list) {
  return list.reduce((max, item) => Math.max(max, Number(item.id) || 0), 0) + 1;
}

// 分页 + 关键词 + 分类过滤的通用实现
function dwbPagedList(file, seed, { kw, category, page, size }) {
  seedIfEmpty(file, null, seed);
  let list = readList(file);
  if (kw) list = list.filter((item) => Object.values(item).some((v) => String(v).includes(kw)));
  if (category && category !== 'all') list = list.filter((item) => item.category === category);
  list = list.slice().sort((a, b) => (Number(b.id) || 0) - (Number(a.id) || 0));
  const total = list.length;
  const start = (page - 1) * size;
  return { total, list: list.slice(start, start + size) };
}

function dwbFindById(file, seed, id) {
  seedIfEmpty(file, null, seed);
  return readList(file).find((item) => String(item.id) === String(id)) || null;
}

function dwbInsert(file, item) {
  seedIfEmpty(file, null, []);
  const list = readList(file);
  const record = { ...item, id: nextId(list) };
  list.push(record);
  writeList(file, list);
  return record;
}

function dwbUpdateById(file, id, patch) {
  const list = readList(file);
  const index = list.findIndex((item) => String(item.id) === String(id));
  if (index < 0) return null;
  list[index] = { ...list[index], ...patch, id: list[index].id };
  writeList(file, list);
  return list[index];
}

function dwbRemoveById(file, id) {
  const list = readList(file);
  const after = list.filter((item) => String(item.id) !== String(id));
  if (after.length === list.length) return false;
  writeList(file, after);
  return true;
}

const PRODUCT_FILE_OPS = { file: PRODUCTS_FILE, seed: SEED_PRODUCTS };
const DEVICE_FILE_OPS = { file: DEVICES_FILE, seed: SEED_DEVICES };
const SERVICE_FILE_OPS = { file: SERVICES_FILE, seed: SEED_SERVICES };

function makeEntityRepo(ops) {
  return {
    paged: (query) => dwbPagedList(ops.file, ops.seed, query),
    byId: (id) => dwbFindById(ops.file, ops.seed, id),
    add: (item) => dwbInsert(ops.file, item),
    update: (id, patch) => dwbUpdateById(ops.file, id, patch),
    remove: (id) => dwbRemoveById(ops.file, id),
    all: () => { seedIfEmpty(ops.file, null, ops.seed); return readList(ops.file); }
  };
}

const productRepo = makeEntityRepo(PRODUCT_FILE_OPS);
const deviceRepo = makeEntityRepo(DEVICE_FILE_OPS);
const serviceRepo = makeEntityRepo(SERVICE_FILE_OPS);

/* 用户：密码加盐哈希 + 登录令牌 */

function dwbHashPassword(password, salt) {
  return crypto.createHash('sha256').update(salt + ':' + password).digest('hex');
}

function dwbMakeUser({ phone, name, password }) {
  const salt = crypto.randomBytes(8).toString('hex');
  return {
    id: nextId(readList(USERS_FILE)),
    phone,
    name: name || '用户' + phone.slice(-4),
    salt,
    passwordHash: dwbHashPassword(password, salt),
    token: '',
    tokenExpire: 0,
    createdAt: new Date().toISOString()
  };
}

function dwbFindUserByPhone(phone) {
  seedIfEmpty(USERS_FILE, null, []);
  return readList(USERS_FILE).find((user) => user.phone === phone) || null;
}

function dwbSaveUser(user) {
  const list = readList(USERS_FILE);
  const index = list.findIndex((item) => String(item.id) === String(user.id));
  if (index >= 0) list[index] = user;
  else list.push(user);
  writeList(USERS_FILE, list);
  return user;
}

function dwbUserPublic(user) {
  return { id: user.id, phone: user.phone, name: user.name, createdAt: user.createdAt };
}

const userRepo = {
  findByPhone: dwbFindUserByPhone,
  findById: (id) => { seedIfEmpty(USERS_FILE, null, []); return readList(USERS_FILE).find((u) => String(u.id) === String(id)) || null; },
  create: (fields) => dwbSaveUser(dwbMakeUser(fields)),
  save: dwbSaveUser,
  paged: (query) => dwbPagedList(USERS_FILE, [], query),
  remove: (id) => dwbRemoveById(USERS_FILE, id),
  all: () => { seedIfEmpty(USERS_FILE, null, []); return readList(USERS_FILE); },
  // 近 N 天每日注册用户数（仪表盘折线图用）
  countByDay: (days) => {
    const users = readList(USERS_FILE);
    const result = [];
    for (let offset = days - 1; offset >= 0; offset -= 1) {
      const day = new Date(Date.now() - offset * 86400000).toISOString().slice(0, 10);
      const count = users.filter((u) => String(u.createdAt || '').slice(0, 10) === day).length;
      result.push({ day, count });
    }
    return result;
  },
  hashPassword: dwbHashPassword,
  public: dwbUserPublic
};

const kbRepo = {
  listDocuments,
  addDocument,
  removeDocument,
  allChunks,
  stats: kbStats
};

const sessionRepo = {
  list: listSessions,
  create: createSession,
  rename: renameSession,
  remove: removeSession,
  messages: getMessages,
  addMessage
};

module.exports = {
  DATA_DIR,
  UPLOAD_DIR,
  ensureDirs,
  saveUploadFile,
  removeFileQuietly,
  kb: kbRepo,
  sessions: sessionRepo,
  users: userRepo,
  products: productRepo,
  devices: deviceRepo,
  services: serviceRepo
};
