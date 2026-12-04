-- 学号：24002120307 姓名：董文博
-- 时间：2026-11-26
-- 数据库设计说明：AI 小优（RAG）· MySQL 8.0
-- 说明：后端默认 DB_ENABLED=0 使用 JSON 文件；设为 1 并配置 DB_* 后启用本库。

## 1. 数据库与字符集

```sql
CREATE DATABASE IF NOT EXISTS haier_ai
  DEFAULT CHARACTER SET utf8mb4
  DEFAULT COLLATE utf8mb4_unicode_ci;

USE haier_ai;
```

## 2. 实体关系

```
sessions (会话)
   │ 1
   │ n
messages (消息)

kb_documents (知识库文档)
   │ 1
   │ n
kb_chunks (文档片段 + 向量)
```

- 一个会话包含多条消息；删除会话级联删除消息。
- 一个知识库文档切分为多个片段；删除文档级联删除片段。
- 片段向量以 JSON 数组存储（`BAAI/bge-m3`，维度以接口返回为准）；向量为空时检索回退 TF-IDF。

## 3. 建表 SQL

```sql
-- 会话表
CREATE TABLE IF NOT EXISTS sessions (
  id VARCHAR(40) NOT NULL PRIMARY KEY COMMENT '会话ID（UUID）',
  title VARCHAR(100) NOT NULL COMMENT '会话标题',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='会话表';

-- 消息表
CREATE TABLE IF NOT EXISTS messages (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  session_id VARCHAR(40) NOT NULL COMMENT '所属会话',
  role ENUM('system','user','assistant') NOT NULL COMMENT '消息角色',
  content MEDIUMTEXT NOT NULL COMMENT '消息内容',
  tokens INT DEFAULT NULL COMMENT 'Token 估算（可选）',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '发送时间',
  KEY idx_session (session_id),
  CONSTRAINT fk_message_session FOREIGN KEY (session_id)
    REFERENCES sessions (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='消息表';

-- 知识库文档表
CREATE TABLE IF NOT EXISTS kb_documents (
  id VARCHAR(40) NOT NULL PRIMARY KEY COMMENT '文档ID',
  name VARCHAR(200) NOT NULL COMMENT '原始文件名',
  type VARCHAR(10) NOT NULL COMMENT '文件类型 pdf/txt/md',
  size INT NOT NULL DEFAULT 0 COMMENT '文件字节数',
  chars INT NOT NULL DEFAULT 0 COMMENT '解析字数',
  chunk_count INT NOT NULL DEFAULT 0 COMMENT '片段数量',
  status VARCHAR(20) NOT NULL DEFAULT 'ready' COMMENT '解析状态',
  file_path VARCHAR(500) DEFAULT NULL COMMENT '原始文件路径',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '入库时间',
  UNIQUE KEY uk_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='知识库文档表';

-- 知识库片段与向量表
CREATE TABLE IF NOT EXISTS kb_chunks (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  doc_id VARCHAR(40) NOT NULL COMMENT '所属文档',
  chunk_index INT NOT NULL COMMENT '片段序号（从1开始）',
  content MEDIUMTEXT NOT NULL COMMENT '片段正文',
  vector JSON DEFAULT NULL COMMENT '向量（JSON 数组）',
  KEY idx_doc (doc_id),
  CONSTRAINT fk_chunk_doc FOREIGN KEY (doc_id)
    REFERENCES kb_documents (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='知识库片段与向量表';
```

## 4. 测试数据（≥8 条）

```sql
-- 会话 2 条
INSERT INTO sessions (id, title, created_at, updated_at) VALUES
('sess_001', '空调省电咨询', '2026-11-26 09:00:00', '2026-11-26 09:02:10'),
('sess_002', '冰箱温度设置', '2026-11-26 09:10:00', '2026-11-26 09:11:30');

-- 消息 8 条
INSERT INTO messages (session_id, role, content, created_at) VALUES
('sess_001', 'user', '夏天空调制冷设到多少度比较省电？', '2026-11-26 09:00:10'),
('sess_001', 'assistant', '建议制冷温度设在 26℃ 左右，每调高 1℃ 约可节省 7%~10% 的耗电量。参考：《海尔空调使用与保养说明》第 1 段', '2026-11-26 09:00:15'),
('sess_001', 'user', '过滤网多久清洗一次？', '2026-11-26 09:01:20'),
('sess_001', 'assistant', '建议每两周清洗一次过滤网，清洗前先断开电源。参考：《海尔空调使用与保养说明》第 1 段', '2026-11-26 09:01:26'),
('sess_001', 'user', '显示 E1 是什么故障？', '2026-11-26 09:02:00'),
('sess_001', 'assistant', 'E1 表示室内机与室外机通信异常，请检查连接线；仍报错请联系售后 400-699-9999。', '2026-11-26 09:02:10'),
('sess_002', 'user', '冰箱冷藏室温度多少合适？', '2026-11-26 09:10:10'),
('sess_002', 'assistant', '冷藏室建议设置在 4℃ 左右，冷冻室建议 -18℃。', '2026-11-26 09:10:20');

-- 知识库文档 2 条
INSERT INTO kb_documents (id, name, type, size, chars, chunk_count, status, file_path, created_at) VALUES
('doc_mwxaul51b8p4', 'haier_kongtiao_manual.txt', 'txt', 1280, 423, 1, 'ready', 'backend/data/uploads/doc_mwxaul51b8p4.txt', '2026-11-25 10:20:00'),
('doc_fridge_001', 'haier_fridge_manual.txt', 'txt', 1560, 508, 2, 'ready', 'backend/data/uploads/doc_fridge_001.txt', '2026-11-26 09:20:00');

-- 知识库片段 3 条（向量由上传接口自动生成，此处留空表示可回退关键词检索）
INSERT INTO kb_chunks (doc_id, chunk_index, content, vector) VALUES
('doc_mwxaul51b8p4', 1, '海尔空调使用与保养说明：夏季制冷建议 26℃，每调高 1℃ 可节省 7%~10% 耗电；过滤网建议每两周清洗一次；E1 为通信异常。', NULL),
('doc_fridge_001', 1, '海尔冰箱使用说明：冷藏室建议 4℃，冷冻室建议 -18℃；避免频繁开门。', NULL),
('doc_fridge_001', 2, '冰箱清洁：每季度清洁一次内胆与密封条，断电后用温水擦拭。', NULL);
```

以上共 15 条测试数据（2 会话 + 8 消息 + 2 文档 + 3 片段），满足“不少于 8 条”的要求。

## 5. 常用查询

```sql
-- 最近会话及消息数
SELECT s.id, s.title, s.updated_at, COUNT(m.id) AS message_count
FROM sessions s LEFT JOIN messages m ON m.session_id = s.id
GROUP BY s.id ORDER BY s.updated_at DESC;

-- 会话历史
SELECT role, content, created_at
FROM messages WHERE session_id = 'sess_001' ORDER BY id ASC;

-- 知识库统计
SELECT d.name, d.chunk_count, COUNT(c.id) AS actual_chunks
FROM kb_documents d LEFT JOIN kb_chunks c ON c.doc_id = d.id
GROUP BY d.id;
```

## 6. 启用方式与当前状态

**当前项目已启用 MySQL 8.0**（数据库 `haier_ai`，四张表均已创建，历史会话与知识库数据已迁移，重启后读写正常）。配置写在 `backend/.env`：

```
DB_ENABLED=1
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=（只写在 .env，不提交、不打印）
DB_NAME=haier_ai
```

后端启动时自动执行 `CREATE TABLE IF NOT EXISTS`；连接失败会打印警告并自动回退 JSON 存储，保证演示不中断。

历史 JSON 数据可通过迁移脚本导入（可重复执行，会先清空四张表）：

```bash
cd backend
node scripts/import-json.js
```

## 7. JSON 兜底结构

未启用 MySQL 时，数据保存在：

- `backend/data/sessions.json`：`{ version, sessions: [{ id, title, createdAt, updatedAt, messages: [{ role, content, createdAt }] }] }`
- `backend/data/kb.json`：`{ version, documents: [{ id, name, type, size, chars, status, filePath, chunks: [{ text, vector }] }] }`

两种存储对外提供相同的仓储接口（`list/create/rename/remove/messages/addMessage` 与 `listDocuments/addDocument/removeDocument/allChunks/stats`），可仅凭本文档重建数据库。

---

## 9. 业务实体表（2026-11-28 新增）

> 建表 SQL 由后端启动时自动执行（`backend/lib/db.js`），业务表为空时自动写入种子测试数据。

```sql
-- 用户表（密码加盐哈希存储，高阶功能）
CREATE TABLE IF NOT EXISTS dwb_users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  phone VARCHAR(11) NOT NULL COMMENT '手机号（登录账号）',
  name VARCHAR(50) NOT NULL COMMENT '用户昵称',
  salt VARCHAR(32) NOT NULL COMMENT '密码盐值',
  password_hash CHAR(64) NOT NULL COMMENT 'sha256(salt:password)',
  token VARCHAR(64) DEFAULT '' COMMENT '登录令牌',
  token_expire BIGINT DEFAULT 0 COMMENT '令牌过期时间戳（毫秒）',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_phone (phone)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户表（密码加盐哈希存储）';

-- 商品表（商城列表/详情/搜索）
CREATE TABLE IF NOT EXISTS dwb_products (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='商品表（商城列表/详情）';

-- 设备表（设备详情/后台管理）
CREATE TABLE IF NOT EXISTS dwb_devices (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  type VARCHAR(50) NOT NULL DEFAULT 'ac',
  room VARCHAR(50) NOT NULL DEFAULT '客厅',
  status VARCHAR(20) NOT NULL DEFAULT '待机',
  power INT NOT NULL DEFAULT 0,
  temp DECIMAL(5,1) DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='设备表（设备详情/后台管理）';

-- 服务表（服务页列表）
CREATE TABLE IF NOT EXISTS dwb_services (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  category VARCHAR(50) NOT NULL DEFAULT '维修',
  grp VARCHAR(10) NOT NULL DEFAULT 'repair',
  icon VARCHAR(20) DEFAULT '',
  label VARCHAR(100) NOT NULL,
  color VARCHAR(20) DEFAULT '',
  desc_text VARCHAR(300) DEFAULT '',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_category (category)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='服务表（服务页列表）';
```

## 10. 测试数据（种子数据，位于 backend/lib/seedData.js）

- dwb_products：6 条（空调/冰箱/洗衣机/电视/热水器/配件各 1 条，价格 1299–3999）
- dwb_devices：4 条（客厅空调 运行中 / 卧室空调 待机 / 厨房冰箱 运行中 / 滚筒洗衣机 加热）
- dwb_services：20 条（家电服务 repair 8 条、自助查询 query 8 条、增值服务 value 4 条）
- dwb_users：由注册接口产生，如 `15912348835 / haier123`（密码加盐哈希存储）

> 注：原 sessions / messages / kb_documents / kb_chunks 四张表已统一重命名为 dwb_ 前缀（dwb_sessions、dwb_messages、dwb_kb_documents、dwb_kb_chunks），外键约束同步更名为 fk_dwb_message_session、fk_dwb_chunk_doc，符合"表名以姓名拼音开头"的命名规范。

-- ===== 2026-12-04 测试数据补足（规则：每表至少 8 条） =====
-- 追加人：董文博 24002120307

-- 用户表：2 -> 8（测试用户统一密码 dwb123456，sha256(salt:password) 加盐哈希）
INSERT INTO dwb_users (phone, name, salt, password_hash) VALUES
('15888880001', '董文博家人', 'a1b2c3d4e5f60789', '91e37d8afbb5d0edefe153e861dbe8c7c72cba45fd21175ca0e1a42ea07bae23'),
('15888880002', '张海燕', 'b2c3d4e5f6078901', '51be56fbc8d3e11f3768ee0510f2fa58395e34a6f6fc5639566ced7ebf019de3'),
('15888880003', '王志强', 'c3d4e5f6078901a2', '69857a23da8b3515f89543a1e95f652faa0d0bafd7d2a0f960c474278a9b82cf'),
('15888880004', '李慧敏', 'd4e5f6078901a2b3', 'c0d4eb409193d697e3c09fb833f8f10ab79d52489c6da7bd616e830d69d5504c'),
('15888880005', '刘伟杰', 'e5f6078901a2b3c4', 'dace32058a08835a27884fcf270e3ae24bd9348eb5ae02d0ae50e0aa4dbbf3cb'),
('15888880006', '赵晓萌', 'f6078901a2b3c4d5', 'd6a985baa37169ce8069a321110efb470e698a8ac382f04b497261bf8e743571');

-- 会话表：1 -> 8
INSERT INTO dwb_sessions (id, title) VALUES
('sess_test01', '冰箱冷藏室结冰怎么办'),
('sess_test02', '空调一晚耗电多少'),
('sess_test03', '洗衣机 E1 故障排查'),
('sess_test04', '热水器水忽冷忽热'),
('sess_test05', '油烟机吸力变小'),
('sess_test06', '空调制热多少度合适'),
('sess_test07', '滚筒洗衣机童锁设置');

-- 设备表：4 -> 8
INSERT INTO dwb_devices (name, type, room, status, power, temp) VALUES
('海尔智家空调（卧室）', 'ac', '卧室', '制冷', 860, 26.0),
('海尔冰箱（厨房）', 'fridge', '厨房', '运行', 120, 5.0),
('海尔滚筒洗衣机（阳台）', 'washer', '阳台', '洗涤中', 500, NULL),
('海尔燃气热水器（浴室）', 'heater', '浴室', '待机', 0, 45.0);

-- 商品表：6 -> 8
INSERT INTO dwb_products (name, category, price, sold, tag, img, alt, bg, desc_text, params) VALUES
('海尔 520 升全空间保鲜十字对开门冰箱', '冰箱', 5499, '已售 1.2 万', '一级能效', 'images/fridge.jpg', '海尔冰箱', '#eaf4fd', '全空间保鲜科技，干湿分储，T.ABT 除菌净味 99.99%，支持智家APP远程调温。', '总容积 520L｜风冷无霜｜变频一级能效｜十字对开门'),
('卡萨帝零嵌平嵌 500 升冰箱', '冰箱', 8999, '已售 3 千', '零嵌入', 'images/fridge.jpg', '卡萨帝冰箱', '#f3eefa', '60cm 超薄零嵌设计与橱柜齐平融合，深速导热制冷，母婴专属空间。', '总容积 500L｜零嵌平嵌｜双循环风路｜LED 触控屏');

-- 知识库第 7、8 篇文档（07-电视与影音知识.txt、08-智能门锁与小家电知识.md）
-- 经 POST /api/ai/kb/upload 入库，由后端自动生成 dwb_kb_documents/dwb_kb_chunks 记录
-- （含 bge-m3 向量），数据由接口落库，不手工 INSERT。最终 kb_documents=8、kb_chunks=19。
-- 2026-12-04 目录规范：frontend/assets 更名为 frontend/images，同步 UPDATE dwb_products SET img=REPLACE(img,'assets/','images/'); 上方 INSERT 中 img 路径已按新目录记录。
| 2026-12-04 | 重建 haier_ai 库（Workbench/SQL 脚本）+ 修复 export-sql.js vector JSON 列导出丢 [] 括号 bug，SQL 经临时库导入验证可完整重建（8 表行数一致）。 | GLM-5.3-Flash | 24002120307-董文博.sql 重新导出（431KB）；KB 文档经 API 重传重建 19 片段向量 |
