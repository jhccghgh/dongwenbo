// 学号：24002120307 姓名：董文博
// 时间：2026-11-28
// 本文件由大模型 GLM 辅助生成
// 内容接口：首页聚合、商品列表/详情/搜索、服务列表（前台数据驱动）

const express = require('express');
const { ApiError, CODES, ok } = require('../lib/respond');
const repo = require('../lib/repo');

const router = express.Router();

// 分页参数解析：page 默认 1，size 默认 10（上限 50）
function dwbParsePage(query) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const size = Math.min(50, Math.max(1, parseInt(query.size, 10) || 10));
  return { page, size };
}

// GET /api/home —— 首页聚合数据（天气/耗材/banner/推荐商品）
router.get('/home', async (req, res, next) => {
  try {
    const data = repo.get();
    const products = await data.products.paged({ page: 1, size: 6 });
    ok(res, {
      weather: { outTemp: 26, humidity: 86, nightTip: '🌙 14℃ 86%' },
      consumable: { icon: '⚠️', text: '耗材', tip: '空调滤网剩余30天' },
      banner: { title: '报装报修', sub: '全流程可视化服务', icon: '🧰' },
      products: products.list
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/products/list?page=1&size=10&category=空调 —— 商品分页列表
router.get('/products/list', async (req, res, next) => {
  try {
    const { page, size } = dwbParsePage(req.query);
    const result = await repo.get().products.paged({
      page,
      size,
      kw: (req.query.kw || '').trim(),
      category: (req.query.category || 'all').trim()
    });
    ok(res, { ...result, page, size });
  } catch (err) {
    next(err);
  }
});

// GET /api/products/search?kw=空调&page=1 —— 商品关键词搜索
router.get('/products/search', async (req, res, next) => {
  try {
    const kw = (req.query.kw || '').trim();
    if (!kw) throw new ApiError(CODES.EMPTY_INPUT, '搜索关键词不能为空', 400);
    const { page, size } = dwbParsePage(req.query);
    const result = await repo.get().products.paged({ page, size, kw, category: 'all' });
    ok(res, { ...result, page, size, kw });
  } catch (err) {
    next(err);
  }
});

// GET /api/products/detail?id=1 —— 商品详情（详情页 URL 传参按 id 加载）
router.get('/products/detail', async (req, res, next) => {
  try {
    const id = (req.query.id || '').trim();
    if (!id) throw new ApiError(CODES.BAD_REQUEST, '缺少商品 id', 400);
    const product = await repo.get().products.byId(id);
    if (!product) throw new ApiError(CODES.NOT_FOUND, `商品不存在：id=${id}`, 404);
    ok(res, { product });
  } catch (err) {
    next(err);
  }
});

// GET /api/services/list?category=清洗&kw=清洗 —— 服务列表（服务页卡片渲染）
router.get('/services/list', async (req, res, next) => {
  try {
    const { page, size } = dwbParsePage(req.query);
    const result = await repo.get().services.paged({
      page,
      size,
      kw: (req.query.kw || '').trim(),
      category: (req.query.category || 'all').trim()
    });
    ok(res, {
      banner: { title: '一站式智慧服务', sub: '专业 · 快速 · 上门', icon: '🛠' },
      order: {
        statusText: '空调清洗 · 师傅已接单',
        time: '预约时间：今天 14:00-16:00',
        progress: 60,
        actions: ['取消预约', '联系师傅']
      },
      warranty: { icon: '❄️', name: '空调', model: 'KFR-35G/MCA81', actions: ['去报修', '说明书'] },
      ...result,
      page,
      size
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
