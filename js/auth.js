// 公共登录状态管理
const Auth = {
  KEY: 'haier_user',
  getUser() {
    try { return JSON.parse(localStorage.getItem(this.KEY)); }
    catch { return null; }
  },
  isLoggedIn() { return !!this.getUser(); },
  login(phone, name) {
    localStorage.setItem(this.KEY, JSON.stringify({
      phone: phone,
      name: name || phone,
      createTime: new Date().toISOString()
    }));
  },
  logout() {
    localStorage.removeItem(this.KEY);
  },
  // 把手机号中间打码：159****8835
  maskPhone(phone) {
    if (!phone || phone.length < 7) return phone || '';
    return phone.slice(0,3) + '****' + phone.slice(-4);
  }
};
