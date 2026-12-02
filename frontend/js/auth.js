// 公共登录状态管理（含登录令牌）
const Auth = {
  KEY: 'haier_user',
  TOKEN_KEY: 'haier_token',
  getUser() {
    try { return JSON.parse(localStorage.getItem(this.KEY)); }
    catch { return null; }
  },
  isLoggedIn() { return !!this.getUser() && !!this.getToken(); },
  // 保存登录接口返回的 token，刷新页面后登录态保持
  setToken(token) { localStorage.setItem(this.TOKEN_KEY, token || ''); },
  getToken() { return localStorage.getItem(this.TOKEN_KEY) || ''; },
  login(token, user) {
    this.setToken(token);
    localStorage.setItem(this.KEY, JSON.stringify({
      phone: user.phone,
      name: user.name || user.phone,
      createTime: user.createTime || new Date().toISOString()
    }));
  },
  logout() {
    localStorage.removeItem(this.KEY);
    localStorage.removeItem(this.TOKEN_KEY);
  },
  // 把手机号中间打码：159****8835
  maskPhone(phone) {
    if (!phone || phone.length < 7) return phone || '';
    return phone.slice(0,3) + '****' + phone.slice(-4);
  }
};
