# 海尔智家 App 模仿网站

> 高级网页设计 I · 期末项目
> 学号：24002120307　姓名：董文博
> 选题：海尔智家（智慧家庭手机 App）移动端网页模仿

---

## 一、项目介绍

本项目模仿「海尔智家」手机 App，使用 **原生 HTML + CSS + JavaScript** 从零编写，还原智慧家庭 App 的主要界面与交互，包括：全屋设备控制、AI 语音助手、商城、服务中心、登录/注册、家庭管理、设置以及后台管理等模块。

- 页面数量：**13 个**（首页 / 栏目首页 / 内容详情 / 个人设置 / 后台管理 等层级齐全）
- 适配移动端，采用 Flex + Grid 布局，无任何第三方 UI 框架
- 所有图片、CSS、JS、字体均为本地资源，不引用任何网络 CDN
- 不使用表格布局、Bootstrap、jQuery、Vue、React、tailwind 等未经审核的技术

## 二、技术架构

| 层次 | 技术 | 说明 |
| --- | --- | --- |
| 结构 | 原生 HTML5 | 语义化标签，每个页面 head 含学号姓名注释 |
| 样式 | 原生 CSS3 | Flex / Grid / 渐变 / 动画，公共样式抽离到 `css/common.css` |
| 交互 | 原生 JavaScript（ES5/ES6） | 无框架，DOM 操作、事件、localStorage |
| 数据 | 本地 mock JSON + fetch | 主要数据通过 `fetch()` 访问 `mock/` 目录接口 |
| 存储 | localStorage | 登录态 `Auth`、设备数据 `DeviceDB` 的本地持久化 |

## 三、目录结构

```
haier_app/
├── index.html          # 网站首页（一级页面·智家）
├── service.html        # 栏目首页（二级·服务中心）
├── mall.html           # 栏目首页（二级·商城）
├── ai.html             # 栏目页（二级·AI 小优助手）
├── device.html         # 内容页面（三级·设备控制详情）
├── add_device.html     # 内容页面（三级·添加/编辑设备）
├── mine.html           # 个人中心（我的）
├── settings.html       # 个人设置
├── family.html         # 家庭管理
├── login.html          # 登录
├── register.html       # 注册
├── guest.html          # 未登录态预览
├── admin.html          # 后台管理页面
├── css/                # 样式文件（本地）
│   ├── common.css      # 公共样式（底部导航、卡片、列表）
│   ├── home.css / mall.css / service.css / ai.css / mine.css
├── js/                 # 脚本文件（本地）
│   ├── auth.js         # 登录状态管理
│   └── device-data.js # 设备数据管理（localStorage）
├── assets/             # 图片资源（本地，独立目录，纯英文命名）
│   ├── ac.jpg fridge.jpg washer.jpg tv.jpg heater.jpg robot.jpg
├── mock/               # 本地数据接口（fetch 访问）
│   ├── home-data.json  # 首页运营/天气/耗材数据
│   ├── products.json    # 商城商品列表
│   ├── services.json    # 服务中心工单/服务分类
│   ├── ai-replies.json # AI 助手回复语料
│   └── admin-stats.json# 后台统计/设备/用户数据
└── README.md           # 项目说明（本文件）
```

## 四、安装与运行指南

> 注意：项目使用 `fetch()` 加载本地 JSON，**不能直接双击用 `file://` 打开**，需要通过本地 HTTP 服务器运行。

### 方式一：VS Code Live Server（推荐）

1. 安装 VS Code 插件 `Live Server`
2. 用 VS Code 打开 `haier_app` 文件夹
3. 右键 `index.html` → `Open with Live Server`
4. 浏览器访问 `http://127.0.0.1:5500/index.html`

### 方式二：Python 本地服务器

```bash
# 进入项目目录
cd haier_app
# 启动（Python 3）
python -m http.server 8080
# 浏览器访问
# http://127.0.0.1:8080/index.html
```

### 方式三：Node.js

```bash
npx serve haier_app
```

无需安装任何依赖、无需构建步骤，打开即可运行。

## 五、数据接口说明（fetch，共 5 处）

| 接口文件 | 访问页面 | 用途 |
| --- | --- | --- |
| `mock/home-data.json` | index.html | 首页耗材提醒、天气、服务 banner |
| `mock/products.json` | mall.html | 商城商品列表与 banner |
| `mock/services.json` | service.html | 我的工单、包修卡、服务/查询/增值分类 |
| `mock/ai-replies.json` | ai.html | AI 助手关键词回复语料 |
| `mock/admin-stats.json` | admin.html | 后台统计、设备状态、用户列表 |

统一返回结构：`{ "code": 0, "message": "success", "data": { ... } }`。
设备的开关机、调温等可写操作仍通过 `localStorage` 持久化（`js/device-data.js`），属于本地数据库方案。

## 六、JavaScript 效果清单（≥6 个）

1. 首页设备卡片渲染与「全屋/客厅/卧室」空间筛选切换
2. 设备卡片电源快速开关、添加设备
3. 设备详情页温度 / 风速滑块拖拽（Pointer 事件）
4. 模式循环切换、常用功能开关、温度加减
5. AI 助手打字机逐字输出 + 快捷回复气泡
6. 登录 / 注册表单校验、验证码 60s 倒计时
7. 登录状态读写（localStorage）与手机号打码显示

## 七、命名规范

- 页面主布局选择器统一以姓名拼音开头：`#dongwenbo-app`（应用容器）、`#dongwenbo-main`（页面主体）、`#dongwenbo-tabbar`（底部导航）
- 自定义渲染函数以 `dongwenbo` 前缀命名，如 `dongwenboRenderProducts`、`dongwenboRenderService`
- 目录、文件名均使用英文，图片独立存放于 `assets/`

## 八、Git 托管说明

本项目已初始化 Git 仓库并保留多次规范提交记录，体现真实开发过程：

```bash
git log --oneline   # 查看提交历史
```

上传到 Gitee / GitHub 步骤：

```bash
# 1. 在 Gitee/GitHub 新建空仓库（不要初始化 README）
# 2. 关联远程仓库并推送
git remote add origin https://gitee.com/<用户名>/haier_app.git
git branch -M main
git push -u origin main
# 3. 仓库设置为 Public，或开启评审访问权限
```
