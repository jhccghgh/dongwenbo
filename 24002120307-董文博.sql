-- 学号：24002120307 姓名：董文博
-- 数据库导出：haier_ai（MySQL 8.0）
-- 导出时间：2026/11/28 21:31:28
-- 说明：含建库、建表 SQL 与测试数据，可据此重建数据库

CREATE DATABASE IF NOT EXISTS haier_ai DEFAULT CHARACTER SET utf8mb4 DEFAULT COLLATE utf8mb4_unicode_ci;
USE haier_ai;

-- dwb_sessions 建表
CREATE TABLE `dwb_sessions` (
  `id` varchar(40) NOT NULL,
  `title` varchar(100) NOT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='会话表';

-- dwb_sessions：暂无数据（由接口产生）

-- dwb_messages 建表
CREATE TABLE `dwb_messages` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `session_id` varchar(40) NOT NULL,
  `role` enum('system','user','assistant') NOT NULL,
  `content` mediumtext NOT NULL,
  `tokens` int DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_session` (`session_id`),
  CONSTRAINT `fk_dwb_message_session` FOREIGN KEY (`session_id`) REFERENCES `dwb_sessions` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='消息表';

-- dwb_messages：暂无数据（由接口产生）

-- dwb_kb_documents 建表
CREATE TABLE `dwb_kb_documents` (
  `id` varchar(40) NOT NULL,
  `name` varchar(200) NOT NULL,
  `type` varchar(10) NOT NULL,
  `size` int NOT NULL DEFAULT '0',
  `chars` int NOT NULL DEFAULT '0',
  `chunk_count` int NOT NULL DEFAULT '0',
  `status` varchar(20) NOT NULL DEFAULT 'ready',
  `file_path` varchar(500) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='知识库文档表';

-- dwb_kb_documents：暂无数据（由接口产生）

-- dwb_kb_chunks 建表
CREATE TABLE `dwb_kb_chunks` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `doc_id` varchar(40) NOT NULL,
  `chunk_index` int NOT NULL,
  `content` mediumtext NOT NULL,
  `vector` json DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_doc` (`doc_id`),
  CONSTRAINT `fk_dwb_chunk_doc` FOREIGN KEY (`doc_id`) REFERENCES `dwb_kb_documents` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='知识库片段与向量表';

-- dwb_kb_chunks：暂无数据（由接口产生）

-- dwb_users 建表
CREATE TABLE `dwb_users` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `phone` varchar(11) NOT NULL,
  `name` varchar(50) NOT NULL,
  `salt` varchar(32) NOT NULL,
  `password_hash` char(64) NOT NULL,
  `token` varchar(64) DEFAULT '',
  `token_expire` bigint DEFAULT '0',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_phone` (`phone`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='用户表（密码加盐哈希存储）';

-- dwb_users 测试数据（1 条）
INSERT INTO dwb_users (id, phone, name, salt, password_hash, token, token_expire, created_at) VALUES (1, '15912348835', '用户8835', '5c776eff0d9be281', '7c1e7ee56200098ec2cdbb7a99cbd1c39e7c37aef8a858a4cbab79581eedd486', 'efa536c42243c81a9bcfeaf1d91c60d4998e1f14662d5dbf', 1796477393883, '2026-11-28 13:28:57');

-- dwb_products 建表
CREATE TABLE `dwb_products` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(200) NOT NULL,
  `category` varchar(50) NOT NULL DEFAULT '其他',
  `price` int NOT NULL DEFAULT '0',
  `sold` varchar(50) DEFAULT '',
  `tag` varchar(50) DEFAULT '',
  `img` varchar(200) DEFAULT '',
  `alt` varchar(50) DEFAULT '',
  `bg` varchar(200) DEFAULT '',
  `desc_text` varchar(500) DEFAULT '',
  `params` varchar(300) DEFAULT '',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_category` (`category`)
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='商品表（商城列表/详情）';

-- dwb_products 测试数据（6 条）
INSERT INTO dwb_products (id, name, category, price, sold, tag, img, alt, bg, desc_text, params, created_at) VALUES (1, '海尔1.5匹变频空调挂机 一级能效冷暖壁挂式', '空调', 2399, '已售 2.3万', '国家补贴', 'assets/ac.jpg', '空调', 'linear-gradient(135deg,#e3f2fd,#bbdefb)', '新一级能效，变频速冷速热，AI 节能，支持小优语音控制，静音低至 18 分贝。', '能效等级：新一级｜匹数：1.5匹｜适用面积：16-20㎡', '2026-11-28 13:28:43');
INSERT INTO dwb_products (id, name, category, price, sold, tag, img, alt, bg, desc_text, params, created_at) VALUES (2, '海尔501升十字对开门冰箱 风冷无霜家用大容量', '冰箱', 3999, '已售 8600', '国家补贴', 'assets/fridge.jpg', '冰箱', 'linear-gradient(135deg,#e8f5e9,#c8e6c9)', '501L 大容量分区，风冷无霜，干湿分储，T·ABT 杀菌净味。', '容积：501L｜门体：十字对开门｜能效：一级', '2026-11-28 13:28:43');
INSERT INTO dwb_products (id, name, category, price, sold, tag, img, alt, bg, desc_text, params, created_at) VALUES (3, '海尔10KG滚筒洗衣机 直驱变频全自动洗烘一体', '洗衣机', 2799, '已售 1.5万', '', 'assets/washer.jpg', '洗衣机', 'linear-gradient(135deg,#fff3e0,#ffe0b2)', '直驱变频电机，10kg 大容量，洗烘一体，除菌螨程序。', '容量：10kg｜类型：滚筒洗烘一体｜能效：一级', '2026-11-28 13:28:43');
INSERT INTO dwb_products (id, name, category, price, sold, tag, img, alt, bg, desc_text, params, created_at) VALUES (4, '海尔65英寸4K超高清智慧屏 免遥控语音电视', '电视', 2599, '已售 6700', '', 'assets/tv.jpg', '电视', 'linear-gradient(135deg,#ede7f6,#d1c4e9)', '65 英寸 4K 超高清，远场语音，海量 4K 片源，智能家居联动中枢。', '尺寸：65英寸｜分辨率：4K｜语音：远场语音', '2026-11-28 13:28:43');
INSERT INTO dwb_products (id, name, category, price, sold, tag, img, alt, bg, desc_text, params, created_at) VALUES (5, '海尔60升储水式电热水器 一级能效速热增容', '热水器', 1299, '已售 9800', '国家补贴', 'assets/heater.jpg', '热水器', 'linear-gradient(135deg,#ffebee,#ffcdd2)', '60L 储水，速热增容 3.0，一级能效，安全防电墙。', '容积：60L｜能效：一级｜增容：3.0倍', '2026-11-28 13:28:43');
INSERT INTO dwb_products (id, name, category, price, sold, tag, img, alt, bg, desc_text, params, created_at) VALUES (6, '海尔扫地机器人扫拖一体 智能激光导航家用', '配件', 1899, '已售 3200', '', 'assets/robot.jpg', '扫地机', 'linear-gradient(135deg,#e0f2f1,#b2dfdb)', '激光导航建图，扫拖一体，自动集尘，APP 远程控制。', '导航：LDS激光｜功能：扫拖一体｜集尘：自动', '2026-11-28 13:28:43');

-- dwb_devices 建表
CREATE TABLE `dwb_devices` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `type` varchar(50) NOT NULL DEFAULT 'ac',
  `room` varchar(50) NOT NULL DEFAULT '客厅',
  `status` varchar(20) NOT NULL DEFAULT '待机',
  `power` int NOT NULL DEFAULT '0',
  `temp` decimal(5,1) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='设备表（设备详情/后台管理）';

-- dwb_devices 测试数据（4 条）
INSERT INTO dwb_devices (id, name, type, room, status, power, temp, created_at) VALUES (1, '客厅空调', 'ac', '客厅', '运行中', 1260, '24.0', '2026-11-28 13:28:43');
INSERT INTO dwb_devices (id, name, type, room, status, power, temp, created_at) VALUES (2, '卧室空调', 'ac', '卧室', '待机', 0, '26.0', '2026-11-28 13:28:43');
INSERT INTO dwb_devices (id, name, type, room, status, power, temp, created_at) VALUES (3, '厨房冰箱', 'fridge', '厨房', '运行中', 86, '4.0', '2026-11-28 13:28:43');
INSERT INTO dwb_devices (id, name, type, room, status, power, temp, created_at) VALUES (4, '滚筒洗衣机', 'washer', '卫生间', '加热', 1800, '42.0', '2026-11-28 13:28:43');

-- dwb_services 建表
CREATE TABLE `dwb_services` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `category` varchar(50) NOT NULL DEFAULT '维修',
  `grp` varchar(10) NOT NULL DEFAULT 'repair',
  `icon` varchar(20) DEFAULT '',
  `label` varchar(100) NOT NULL,
  `color` varchar(20) DEFAULT '',
  `desc_text` varchar(300) DEFAULT '',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_category` (`category`)
) ENGINE=InnoDB AUTO_INCREMENT=21 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='服务表（服务页列表）';

-- dwb_services 测试数据（20 条）
INSERT INTO dwb_services (id, category, grp, icon, label, color, desc_text, created_at) VALUES (1, '维修', 'repair', '🔧', '家电维修', '#7c6bd9', '专业工程师上门检测维修', '2026-11-28 13:28:43');
INSERT INTO dwb_services (id, category, grp, icon, label, color, desc_text, created_at) VALUES (2, '安装', 'repair', '🔩', '家电安装', '#4a9ee8', '全品类家电上门安装', '2026-11-28 13:28:43');
INSERT INTO dwb_services (id, category, grp, icon, label, color, desc_text, created_at) VALUES (3, '物流', 'repair', '🚚', '物流服务', '#2dcb9e', '大件家电送装一体', '2026-11-28 13:28:43');
INSERT INTO dwb_services (id, category, grp, icon, label, color, desc_text, created_at) VALUES (4, '安装', 'repair', '🔄', '移机', '#6c5ce7', '家电移机一步到位', '2026-11-28 13:28:43');
INSERT INTO dwb_services (id, category, grp, icon, label, color, desc_text, created_at) VALUES (5, '安装', 'repair', '✏️', '微改', '#00b894', '家电改装与升级', '2026-11-28 13:28:43');
INSERT INTO dwb_services (id, category, grp, icon, label, color, desc_text, created_at) VALUES (6, '安装', 'repair', '📏', '上门测量', '#00b894', '免费上门测量设计', '2026-11-28 13:28:43');
INSERT INTO dwb_services (id, category, grp, icon, label, color, desc_text, created_at) VALUES (7, '清洗', 'repair', '💧', '保养换芯', '#00b894', '滤芯耗材更换保养', '2026-11-28 13:28:43');
INSERT INTO dwb_services (id, category, grp, icon, label, color, desc_text, created_at) VALUES (8, '清洗', 'repair', '🧺', '清洗保养', '#ff9f43', '深度清洗，焕新如初', '2026-11-28 13:28:43');
INSERT INTO dwb_services (id, category, grp, icon, label, color, desc_text, created_at) VALUES (9, '查询', 'query', '📋', '进度查询', '#ff9f43', '服务工单进度实时查', '2026-11-28 13:28:43');
INSERT INTO dwb_services (id, category, grp, icon, label, color, desc_text, created_at) VALUES (10, '查询', 'query', '📄', '电子说明书', '#4a9ee8', '全品类电子说明书', '2026-11-28 13:28:43');
INSERT INTO dwb_services (id, category, grp, icon, label, color, desc_text, created_at) VALUES (11, '查询', 'query', '¥', '收费标准', '#2ecc71', '服务收费透明公示', '2026-11-28 13:28:43');
INSERT INTO dwb_services (id, category, grp, icon, label, color, desc_text, created_at) VALUES (12, '查询', 'query', '!', '常见故障', '#ff6b6b', '常见故障自助排查', '2026-11-28 13:28:43');
INSERT INTO dwb_services (id, category, grp, icon, label, color, desc_text, created_at) VALUES (13, '查询', 'query', '▣', '安装指导', '#4a9ee8', '图文安装指导', '2026-11-28 13:28:43');
INSERT INTO dwb_services (id, category, grp, icon, label, color, desc_text, created_at) VALUES (14, '查询', 'query', '★', '包修政策', '#6c5ce7', '包修政策一键查询', '2026-11-28 13:28:43');
INSERT INTO dwb_services (id, category, grp, icon, label, color, desc_text, created_at) VALUES (15, '查询', 'query', '🛒', '配件购买', '#ff9f43', '原厂配件放心购买', '2026-11-28 13:28:43');
INSERT INTO dwb_services (id, category, grp, icon, label, color, desc_text, created_at) VALUES (16, '查询', 'query', '📖', '家电百科', '#2ecc71', '家电使用小百科', '2026-11-28 13:28:43');
INSERT INTO dwb_services (id, category, grp, icon, label, color, desc_text, created_at) VALUES (17, '权益', 'value', '🧺', '清洗服务', '#2dcb9e', '会员专属清洗权益', '2026-11-28 13:28:43');
INSERT INTO dwb_services (id, category, grp, icon, label, color, desc_text, created_at) VALUES (18, '权益', 'value', '🛡', '家电延保', '#4a9ee8', '延保服务安心用', '2026-11-28 13:28:43');
INSERT INTO dwb_services (id, category, grp, icon, label, color, desc_text, created_at) VALUES (19, '权益', 'value', '♦', '卡萨帝权益', '#a55eea', '卡萨帝尊享服务', '2026-11-28 13:28:43');
INSERT INTO dwb_services (id, category, grp, icon, label, color, desc_text, created_at) VALUES (20, '权益', 'value', '▤', '服务卡激活', '#ff9f43', '服务卡在线激活', '2026-11-28 13:28:43');

