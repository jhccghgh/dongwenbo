// 学号：24002120307 姓名：董文博
// 时间：2026-11-28
// 本文件由大模型 GLM 辅助生成
// 后台管理接口：商品/设备/用户三实体增删改查（搜索+分页）、仪表盘统计
// 所有接口均需携带 token，未登录返回 401

const express = require('express');
const { ApiError, CODES, ok } = require('../lib/respond');
const repo = require('../lib/repo');
const { requireAuth } = require('../lib/auth');

const router = express.Router();
router.use(requireAuth(repo)); // 后台全部接口需登录

function dwbParsePage(query) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const size = Math.min(50, Math.max(1, parseInt(query.size, 10) || 10));
  return { page, size };
}

function dwbNotFound(entity, id) {
  return new ApiError(CODES.NOT_FOUND, `${entity}不存在：id=${id}`, 404);
}

// 实体 CRUD 处理器工厂：商品、设备、用户复用同一套逻辑
function dwbCrudHandlers(name, repoKey, fields, transform) {
  const pick = (body) => {
    const item = {};
    fields.forEach((field) => {
      if (body[field] !== undefined && body[field] !== '') item[field] = body[field];
    });
    if (transform) transform(body, item);
    return item;
  };

  return {
    async list(req, res, next) {
      try {
        const { page, size } = dwbParsePage(req.query);
        const result = await repo.get()[repoKey].paged({
          page,
          size,
          kw: (req.query.kw || '').trim(),
          category: (req.query.category || 'all').trim()
        });
        // 用户列表脱敏后再返回
        const list = repoKey === 'users' ? result.list.map(dwbSanitizeUser) : result.list;
        ok(res, { ...result, list, page, size });
      } catch (err) {
        next(err);
      }
    },

    async add(req, res, next) {
      try {
        const item = pick(req.body || {});
        if (!Object.keys(item).length) throw new ApiError(CODES.EMPTY_INPUT, `${name}字段不能为空`, 400);
        ok(res, { item: await repo.get()[repoKey].add(item) }, '新增成功');
      } catch (err) {
        next(err);
      }
    },

    async update(req, res, next) {
      try {
        const item = await repo.get()[repoKey].update(req.params.id, pick(req.body || {}));
        if (!item) throw dwbNotFound(name, req.params.id);
        ok(res, { item }, '修改成功');
      } catch (err) {
        next(err);
      }
    },

    async remove(req, res, next) {
      try {
        const removed = await repo.get()[repoKey].remove(req.params.id);
        if (!removed) throw dwbNotFound(name, req.params.id);
        ok(res, { id: req.params.id }, '删除成功');
      } catch (err) {
        next(err);
      }
    }
  };
}

// 用户列表脱敏：不向任何接口返回密码哈希、盐与令牌
function dwbSanitizeUser(user) {
  const { passwordHash, salt, token, ...safe } = user;
  return safe;
}

const productHandlers = dwbCrudHandlers('商品', 'products', ['name', 'category', 'price', 'sold', 'tag', 'img', 'alt', 'bg', 'params'],
  (body, item) => { if (body.desc !== undefined && body.desc !== '') item.desc_text = body.desc; });
const deviceHandlers = dwbCrudHandlers('设备', 'devices', ['name', 'type', 'room', 'status', 'power', 'temp']);
const userHandlers = dwbCrudHandlers('用户', 'users', ['name']);

/* 商品管理 */
router.get('/products', productHandlers.list);
router.post('/products', productHandlers.add);
router.put('/products/:id', productHandlers.update);
router.delete('/products/:id', productHandlers.remove);

/* 设备管理 */
router.get('/devices', deviceHandlers.list);
router.post('/devices', deviceHandlers.add);
router.put('/devices/:id', deviceHandlers.update);
router.delete('/devices/:id', deviceHandlers.remove);

/* 用户管理 */
router.get('/users', userHandlers.list);
router.post('/users', userHandlers.add);
router.put('/users/:id', userHandlers.update);
router.delete('/users/:id', userHandlers.remove);

// GET /api/admin/stat/overview —— 仪表盘统计（图表数据全部来自接口，不写死）
router.get('/stat/overview', async (req, res, next) => {
  try {
    const data = repo.get();
    const [products, devices, users] = [await data.products.all(), await data.devices.all(), await data.users.all()];

    // 各分类商品数量（柱状图）
    const categoryCount = {};
    products.forEach((item) => {
      const key = item.category || '其他';
      categoryCount[key] = (categoryCount[key] || 0) + 1;
    });

    // 近 7 天注册用户数（折线图）
    const userTrend = await data.users.countByDay(7);

    // 设备状态分布（环形图）
    const statusCount = {};
    devices.forEach((item) => {
      const key = item.status || '未知';
      statusCount[key] = (statusCount[key] || 0) + 1;
    });

    ok(res, {
      cards: [
        { label: '商品总数', value: products.length, unit: '件' },
        { label: '设备总数', value: devices.length, unit: '台' },
        { label: '注册用户', value: users.length, unit: '人' },
        { label: '运行中设备', value: devices.filter((d) => d.status === '运行中' || d.status === '加热').length, unit: '台' }
      ],
      productCategory: {
        names: Object.keys(categoryCount),
        values: Object.values(categoryCount)
      },
      userTrend,
      deviceStatus: {
        names: Object.keys(statusCount),
        values: Object.values(statusCount)
      }
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
