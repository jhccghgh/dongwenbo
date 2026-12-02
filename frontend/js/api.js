// 学号：24002120307 姓名：董文博
// 时间：2026-11-28
// 统一接口请求封装：自动携带 token、打印请求与响应、401 统一拦截跳登录页
const dwbApi = {
  // 后端地址：本页与后端同源（由 server.js 静态托管）；file:// 打开时回退 8307 端口
  base() {
    return location.protocol.startsWith('http') ? '' : 'http://localhost:8307';
  },
  // 统一请求：解析 { code, msg, data }，code!==0 抛错，401 跳登录
  async request(path, options = {}) {
    const url = this.base() + path;
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    const token = Auth.getToken();
    if (token) headers['Authorization'] = 'Bearer ' + token;
    console.log('[请求]', options.method || 'GET', url, options.body || '');
    let response;
    try {
      response = await fetch(url, { ...options, headers });
    } catch (err) {
      console.error('[网络异常]', url, err);
      throw new Error('网络异常，请确认后端已启动（node backend/server.js）');
    }
    const result = await response.json().catch(() => ({ code: 5000, msg: '响应解析失败' }));
    console.log('[响应]', url, result);
    if (result.code === 401) {
      Auth.logout();
      alert('登录已过期，请重新登录');
      location.href = 'login.html';
      throw new Error(result.msg);
    }
    if (result.code !== 0) throw new Error(result.msg || '接口返回异常 code=' + result.code);
    return result.data;
  },
  get(path) { return this.request(path); },
  post(path, body) { return this.request(path, { method: 'POST', body: JSON.stringify(body || {}) }); },
  put(path, body) { return this.request(path, { method: 'PUT', body: JSON.stringify(body || {}) }); },
  delete(path) { return this.request(path, { method: 'DELETE' }); }
};
