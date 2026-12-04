// 设备数据管理（localStorage）
const DeviceDB = {
  KEY: 'haier_devices_v2',

  _default() {
    return [
      { id: 'd1', name: '空调',       type: 'ac', room: 'living', power: false, temp: 24, wind: 'auto', roomTemp: 17.5,
        updown: true, leftright: false, antiDirect: false, light: true, sleep: false, turbo: false, mute: false, heat: false },
      { id: 'd2', name: '挂式空调',   type: 'ac', room: 'living', power: false, temp: 24, wind: 'low', roomTemp: 16,
        updown: false, leftright: false, antiDirect: true, light: true, sleep: false, turbo: false, mute: false, heat: false },
      { id: 'd3', name: '挂式空调2', type: 'ac', room: 'bedroom', power: true,  temp: 28.5, wind: 'high', roomTemp: 12,
        updown: true, leftright: true, antiDirect: false, light: true, sleep: false, turbo: false, mute: false, heat: false },
      { id: 'd4', name: '万能遥控器', type: 'remote', room: 'living', power: false }
    ];
  },

  getAll() {
    let raw = localStorage.getItem(this.KEY);
    if (!raw) {
      const d = this._default();
      localStorage.setItem(this.KEY, JSON.stringify(d));
      return d;
    }
    try { return JSON.parse(raw); }
    catch { return this._default(); }
  },

  get(id) { return this.getAll().find(d => d.id === id); },

  dwb_save(list) { localStorage.setItem(this.KEY, JSON.stringify(list)); },

  add(dev) {
    const list = this.getAll();
    dev.id = 'd' + Date.now();
    list.push(dev);
    this.dwb_save(list);
    return dev.id;
  },

  dwb_update(id, patch) {
    const list = this.getAll();
    const i = list.findIndex(d => d.id === id);
    if (i >= 0) { list[i] = Object.assign({}, list[i], patch); this.dwb_save(list); }
  },

  remove(id) {
    this.save(this.getAll().filter(d => d.id !== id));
  },

  // 房间名映射
  roomName(room) {
    return { living: '客厅', bedroom: '卧室', kitchen: '厨房', bath: '卫生间', other: '其他' }[room] || '其他';
  },

  typeName(type) {
    return { ac: '空调', tv: '电视', fridge: '冰箱', washer: '洗衣机', water: '热水器', remote: '遥控器' }[type] || '设备';
  }
};
