// 学号：24002120307 姓名：董文博
// 时间：2026-11-28
// 生成报告佐证截图用的预览页（数据全部来自真实项目文件与接口），截图后删除
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.join(ROOT, 'frontend', '_evidence');
fs.mkdirSync(OUT, { recursive: true });

const style = `
body{font-family:Consolas,'Microsoft YaHei',monospace;background:#f5f7fa;color:#222;margin:0;padding:24px;font-size:13px}
h1{font-size:18px;margin:0 0 4px} .sub{color:#888;margin-bottom:16px}
table{border-collapse:collapse;width:100%;background:#fff}
th,td{border:1px solid #dde3ec;padding:6px 10px;text-align:left;vertical-align:top}
th{background:#eef3fb} pre{background:#fff;border:1px solid #dde3ec;padding:12px;white-space:pre-wrap;word-break:break-all}
td.key{color:#555} .ok{color:#2e8b57} .tag{display:inline-block;background:#e8f1ff;color:#2979ff;border-radius:8px;padding:1px 8px;margin:0 4px 4px 0;font-size:12px}`;

function page(title, sub, body, file) {
  const html = `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><title>${title}</title><style>${style}</style></head>
<body><h1>${title}</h1><div class="sub">${sub}</div>${body}</body></html>`;
  fs.writeFileSync(path.join(OUT, file), html, 'utf8');
  console.log('[生成] ' + file);
}

/* 1. 提示词记录（读取真实的 24002120307-董文博-prompt.md） */
{
  const md = fs.readFileSync(path.join(ROOT, '24002120307-董文博-prompt.md'), 'utf8');
  const rows = md.split('\n').filter((l) => l.startsWith('|')).map((l) =>
    l.split('|').slice(1, -1).map((c) => c.trim()));
  const head = rows[0];
  const body = rows.slice(1).filter((r) => r.length === head.length).map((r) =>
    '<tr>' + r.map((c, i) => `<td class="${i === 0 ? 'key' : ''}">${c}</td>`).join('') + '</tr>').join('');
  page('提示词与开发指令记录（24002120307-董文博-prompt.md）',
    '来源：项目根目录 24002120307-董文博-prompt.md（真实文件内容）',
    '<table><tr>' + head.map((h) => `<th>${h}</th>`).join('') + '</tr>' + body + '</table>', 'prompt.html');
}

/* 2. 项目目录结构（遍历真实目录，排除 node_modules/.git） */
{
  function tree(dir, prefix, depth) {
    if (depth > 2) return '';
    let out = '';
    const items = fs.readdirSync(dir, { withFileTypes: true })
      .filter((d) => !/^(node_modules|\.git|\.screenshots|\.trae-html-share-packages|\.uploads|_evidence)$/.test(d.name))
      .sort((a, b) => (a.isDirectory() === b.isDirectory() ? a.name.localeCompare(b.name) : a.isDirectory() ? -1 : 1));
    items.forEach((item, i) => {
      const last = i === items.length - 1;
      out += `${prefix}${last ? '└── ' : '├── '}${item.name}${item.isDirectory() ? '/' : ''}\n`;
      if (item.isDirectory()) out += tree(path.join(dir, item.name), prefix + (last ? '    ' : '│   '), depth + 1);
    });
    return out;
  }
  page('项目目录结构（haier_app）', '来源：真实项目目录遍历（已排除 node_modules、.git 等）',
    '<pre>haier_app/\n' + tree(ROOT, '', 0) + '</pre>', 'tree.html');
}

/* 3. Git 提交记录（真实 git log） */
{
  let log = '';
  try { log = execSync('git log --pretty=format:"%h | %ad | %s" --date=short', { cwd: ROOT, encoding: 'utf8' }); } catch (e) { log = String(e); }
  page('Git 提交记录', '来源：git log（本地仓库真实提交历史）',
    '<pre>' + log.replace(/</g, '&lt;') + '\n\n（工作区尚有本次自查修复的未提交变更，发布前将按功能分批提交）</pre>', 'git.html');
}

/* 4. 数据库记录：登录后拉取真实接口数据渲染成表 */
page('MySQL 数据库记录（haier_ai 库 · dwb_ 前缀业务表）',
  '来源：后端管理接口实时返回数据（MySQL 8.0，表名 dwb_products / dwb_devices / dwb_users）',
  `<div id="box">加载中…</div>
<script>
(async function(){
  const api = location.port === '8307' ? '' : 'http://localhost:8307';
  const login = await (await fetch(api + '/api/user/login', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({phone:'15912348835',password:'haier123'})})).json();
  const H = {'Authorization':'Bearer ' + login.data.token};
  const get = async (u) => (await (await fetch(api + u, {headers:H})).json()).data;
  const products = await get('/api/admin/products?page=1&size=10');
  const devices = await get('/api/admin/devices?page=1&size=10');
  const users = await get('/api/admin/users?page=1&size=10');
  const health = await (await fetch(api + '/api/health')).json();
  const rows = (list, keys) => '<tr>' + keys.map(k=>'<th>'+k+'</th>').join('') + '</tr>' +
    list.map(it => '<tr>' + keys.map(k=>'<td>'+String(it[k]===undefined?'':it[k]).slice(0,40)+'</td>').join('') + '</tr>').join('');
  document.getElementById('box').innerHTML =
    '<pre>dataStore = ' + health.data.dataStore + '（' + health.data.student.id + ' ' + health.data.student.name + '）</pre>' +
    '<h2>dwb_products（' + products.total + ' 条）</h2><table>' + rows(products.list, ['id','name','category','price','sold','tag']) + '</table>' +
    '<h2>dwb_devices（' + devices.total + ' 条）</h2><table>' + rows(devices.list, ['id','name','type','room','status','power']) + '</table>' +
    '<h2>dwb_users（' + users.total + ' 条）</h2><table>' + rows(users.list, ['id','phone','name','createdAt']) + '</table>';
})();
</script>`, 'db.html');

/* 5. 接口测试：真实请求多个接口并展示响应 */
page('接口测试（Apifox / fetch 实测）', '来源：对 http://localhost:8307 后端的真实请求与响应（截取关键字段）',
  `<div id="box">测试中…</div>
<script>
(async function(){
  const base = location.port === '8307' ? '' : 'http://localhost:8307';
  const out = [];
  const show = (m,u,st,body) => out.push('<tr><td class="key">'+m+'</td><td>'+u+'</td><td class="ok">'+st+'</td><td><code>'+body+'</code></td></tr>');
  const health = await (await fetch(base+'/api/health')).json();
  show('GET','/api/health',health.code,JSON.stringify({ok:health.data.ok,store:health.data.dataStore,port:health.data.port}));
  const list = await (await fetch(base+'/api/products/list?page=1&size=3')).json();
  show('GET','/api/products/list?page=1&size=3',list.code,'total='+list.data.total+'，首条：'+list.data.list[0].name.slice(0,20));
  const search = await (await fetch(base+'/api/products/search?kw=%E5%86%B0%E7%AE%B1')).json();
  show('GET','/api/products/search?kw=冰箱',search.code,'total='+search.data.total);
  const detail = await (await fetch(base+'/api/products/detail?id=2')).json();
  show('GET','/api/products/detail?id=2',detail.code,'name='+detail.data.product.name.slice(0,18));
  const noauth = await (await fetch(base+'/api/admin/products')).json();
  show('GET','/api/admin/products（未带 token）',noauth.code,'msg='+noauth.msg+'（HTTP 401 拦截）');
  const login = await (await fetch(base+'/api/user/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({phone:'15912348835',password:'haier123'})})).json();
  show('POST','/api/user/login',login.code,'token='+login.data.token.slice(0,12)+'…');
  const stat = await (await fetch(base+'/api/admin/stat/overview',{headers:{'Authorization':'Bearer '+login.data.token}})).json();
  show('GET','/api/admin/stat/overview',stat.code,JSON.stringify(stat.data.cards.map(c=>c.label+':'+c.value)));
  document.getElementById('box').innerHTML = '<table><tr><th>方法</th><th>接口</th><th>code</th><th>响应（摘录）</th></tr>' + out.join('') + '</table>';
})();
</script>`, 'api.html');

console.log('[完成] 佐证预览页输出到 frontend/_evidence/');
