// 学号：24002120307 姓名：董文博
// 时间：2026-11-28
// 本文件由大模型 GLM 辅助生成
// 业务实体种子数据：MySQL 与 JSON 两种存储模式共用，首次初始化时写入

const SEED_PRODUCTS = [
  { id: 1, name: '海尔1.5匹变频空调挂机 一级能效冷暖壁挂式', category: '空调', price: 2399, sold: '已售 2.3万', tag: '国家补贴', img: 'images/ac.jpg', alt: '空调', bg: 'linear-gradient(135deg,#e3f2fd,#bbdefb)', desc: '新一级能效，变频速冷速热，AI 节能，支持小优语音控制，静音低至 18 分贝。', params: '能效等级：新一级｜匹数：1.5匹｜适用面积：16-20㎡' },
  { id: 2, name: '海尔501升十字对开门冰箱 风冷无霜家用大容量', category: '冰箱', price: 3999, sold: '已售 8600', tag: '国家补贴', img: 'images/fridge.jpg', alt: '冰箱', bg: 'linear-gradient(135deg,#e8f5e9,#c8e6c9)', desc: '501L 大容量分区，风冷无霜，干湿分储，T·ABT 杀菌净味。', params: '容积：501L｜门体：十字对开门｜能效：一级' },
  { id: 3, name: '海尔10KG滚筒洗衣机 直驱变频全自动洗烘一体', category: '洗衣机', price: 2799, sold: '已售 1.5万', tag: '', img: 'images/washer.jpg', alt: '洗衣机', bg: 'linear-gradient(135deg,#fff3e0,#ffe0b2)', desc: '直驱变频电机，10kg 大容量，洗烘一体，除菌螨程序。', params: '容量：10kg｜类型：滚筒洗烘一体｜能效：一级' },
  { id: 4, name: '海尔65英寸4K超高清智慧屏 免遥控语音电视', category: '电视', price: 2599, sold: '已售 6700', tag: '', img: 'images/tv.jpg', alt: '电视', bg: 'linear-gradient(135deg,#ede7f6,#d1c4e9)', desc: '65 英寸 4K 超高清，远场语音，海量 4K 片源，智能家居联动中枢。', params: '尺寸：65英寸｜分辨率：4K｜语音：远场语音' },
  { id: 5, name: '海尔60升储水式电热水器 一级能效速热增容', category: '热水器', price: 1299, sold: '已售 9800', tag: '国家补贴', img: 'images/heater.jpg', alt: '热水器', bg: 'linear-gradient(135deg,#ffebee,#ffcdd2)', desc: '60L 储水，速热增容 3.0，一级能效，安全防电墙。', params: '容积：60L｜能效：一级｜增容：3.0倍' },
  { id: 6, name: '海尔扫地机器人扫拖一体 智能激光导航家用', category: '配件', price: 1899, sold: '已售 3200', tag: '', img: 'images/robot.jpg', alt: '扫地机', bg: 'linear-gradient(135deg,#e0f2f1,#b2dfdb)', desc: '激光导航建图，扫拖一体，自动集尘，APP 远程控制。', params: '导航：LDS激光｜功能：扫拖一体｜集尘：自动' }
];

const SEED_DEVICES = [
  { id: 1, name: '客厅空调', type: 'ac', room: '客厅', status: '运行中', power: 1260, temp: 24 },
  { id: 2, name: '卧室空调', type: 'ac', room: '卧室', status: '待机', power: 0, temp: 26 },
  { id: 3, name: '厨房冰箱', type: 'fridge', room: '厨房', status: '运行中', power: 86, temp: 4 },
  { id: 4, name: '滚筒洗衣机', type: 'washer', room: '卫生间', status: '加热', power: 1800, temp: 42 }
];

const SEED_SERVICES = [
  { id: 1, category: '维修', grp: 'repair', icon: '🔧', label: '家电维修', color: '#7c6bd9', desc: '专业工程师上门检测维修' },
  { id: 2, category: '安装', grp: 'repair', icon: '🔩', label: '家电安装', color: '#4a9ee8', desc: '全品类家电上门安装' },
  { id: 3, category: '物流', grp: 'repair', icon: '🚚', label: '物流服务', color: '#2dcb9e', desc: '大件家电送装一体' },
  { id: 4, category: '安装', grp: 'repair', icon: '🔄', label: '移机', color: '#6c5ce7', desc: '家电移机一步到位' },
  { id: 5, category: '安装', grp: 'repair', icon: '✏️', label: '微改', color: '#00b894', desc: '家电改装与升级' },
  { id: 6, category: '安装', grp: 'repair', icon: '📏', label: '上门测量', color: '#00b894', desc: '免费上门测量设计' },
  { id: 7, category: '清洗', grp: 'repair', icon: '💧', label: '保养换芯', color: '#00b894', desc: '滤芯耗材更换保养' },
  { id: 8, category: '清洗', grp: 'repair', icon: '🧺', label: '清洗保养', color: '#ff9f43', desc: '深度清洗，焕新如初' },
  { id: 9, category: '查询', grp: 'query', icon: '📋', label: '进度查询', color: '#ff9f43', desc: '服务工单进度实时查' },
  { id: 10, category: '查询', grp: 'query', icon: '📄', label: '电子说明书', color: '#4a9ee8', desc: '全品类电子说明书' },
  { id: 11, category: '查询', grp: 'query', icon: '¥', label: '收费标准', color: '#2ecc71', desc: '服务收费透明公示' },
  { id: 12, category: '查询', grp: 'query', icon: '!', label: '常见故障', color: '#ff6b6b', desc: '常见故障自助排查' },
  { id: 13, category: '查询', grp: 'query', icon: '▣', label: '安装指导', color: '#4a9ee8', desc: '图文安装指导' },
  { id: 14, category: '查询', grp: 'query', icon: '★', label: '包修政策', color: '#6c5ce7', desc: '包修政策一键查询' },
  { id: 15, category: '查询', grp: 'query', icon: '🛒', label: '配件购买', color: '#ff9f43', desc: '原厂配件放心购买' },
  { id: 16, category: '查询', grp: 'query', icon: '📖', label: '家电百科', color: '#2ecc71', desc: '家电使用小百科' },
  { id: 17, category: '权益', grp: 'value', icon: '🧺', label: '清洗服务', color: '#2dcb9e', desc: '会员专属清洗权益' },
  { id: 18, category: '权益', grp: 'value', icon: '🛡', label: '家电延保', color: '#4a9ee8', desc: '延保服务安心用' },
  { id: 19, category: '权益', grp: 'value', icon: '♦', label: '卡萨帝权益', color: '#a55eea', desc: '卡萨帝尊享服务' },
  { id: 20, category: '权益', grp: 'value', icon: '▤', label: '服务卡激活', color: '#ff9f43', desc: '服务卡在线激活' }
];

module.exports = { SEED_PRODUCTS, SEED_DEVICES, SEED_SERVICES };
