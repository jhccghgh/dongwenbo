﻿﻿﻿# 24002120307 董文博：按模板填写项目报告 v3（单元格填空 + 图片等比缩放）
$ErrorActionPreference = 'Stop'
$src  = 'C:\Users\16953\AppData\Local\Temp\report_template.docx'
$dst  = 'e:\统计学\haier_app\24002120307-董文博.docx'
$pdf  = 'e:\统计学\haier_app\24002120307-董文博.pdf'
$imgD = 'e:\统计学\haier_app\.screenshots\report'

$word = New-Object -ComObject Word.Application
$word.Visible = $false
$doc = $word.Documents.Open($src)

function Rep([string]$f, [string]$r) {
    $find = $doc.Content.Find
    $find.ClearFormatting(); $find.Replacement.ClearFormatting()
    $ok = $find.Execute($f, $false, $false, $false, $false, $false, $true, 1, $false, $r, 2)
    if (-not $ok) { Write-Output "MISS: $f" } else { Write-Output "OK  : $f" }
}

function Img([string]$anchor, [string]$file, [double]$maxW, [double]$maxH) {
    $r = $doc.Content
    $f = $r.Find; $f.ClearFormatting(); $f.Forward = $true; $f.Wrap = 0
    if ($f.Execute($anchor)) {
        $path = Join-Path $imgD $file
        if (Test-Path $path) {
            $r.Collapse(0)
            $r.InsertParagraphAfter()
            $r.Collapse(0)
            $shape = $doc.InlineShapes.AddPicture($path, $false, $true, $r)
            $w0 = $shape.Width; $h0 = $shape.Height
            $scale = [Math]::Min($maxW / $w0, $maxH / $h0)
            if ($scale -lt 1) { $shape.Width = $w0 * $scale; $shape.Height = $h0 * $scale }
            Write-Output "IMG : $anchor <- $file ($([int]$shape.Width)x$([int]$shape.Height)pt)"
        } else { Write-Output "IMGMISS: $file" }
    } else { Write-Output "ANCHORMISS: $anchor" }
}

function SetCell($table, $row, $col, [string]$val) {
    $table.Cell($row, $col).Range.Text = $val
}

# ===== 封面（表1：学号/姓名/空/空） =====
$t1 = $doc.Tables.Item(1)
SetCell $t1 1 2 '24002120307'
SetCell $t1 1 4 '董文博'

# ===== 一、项目需求和实现（表2） =====
$t2 = $doc.Tables.Item(2)
Rep 'xxx 的模仿与制作' '海尔智家App（含 AI 小优 RAG 问答）的模仿与制作'
Rep '□ 给定题目' '☑ 给定题目'
Rep '□ 移动端' '☑ 移动端'
Rep '□ 全栈' '☑ 全栈'
SetCell $t2 5 2 'Trae（GLM-5.3-Flash / DeepSeek-V4.1-Flash）'
SetCell $t2 6 2 'Qwen/Qwen2.5-7B-Instruct（硅基流动），向量模型 BAAI/bge-m3'
SetCell $t2 7 2 'https://37n8yrav2cemrdnvqnc.traesite.cn（公网在线版，根路径进入登录页）；本地 http://localhost:8307'
SetCell $t2 8 2 '14 个'
SetCell $t2 9 2 '6 个，包括：Canvas 粒子动画、tab 选项卡、搜索过滤、滚动监听、本地存储、表单校验'
SetCell $t2 10 2 '4 处（Canvas 粒子、@keyframes 加载点呼吸、弹层与抽屉弹出、transition 悬停反馈）'
SetCell $t2 11 2 '20 个'
SetCell $t2 12 2 '3 个（商品 / 设备 / 用户）'
SetCell $t2 13 2 'RAG 知识库问答（向量检索＋来源标注）、SSE 流式输出、密码 sha256 加盐哈希、ECharts 可视化、MySQL/JSON 双模式存储'
Rep '2026年　　月　　日　至　　　　2026年　　月　　日' '2026年11月25日 至 2026年12月2日'

# ===== 二、页面截图与佐证 =====
Img '首页实现图' 'r_index.jpg' 400 620
Img '栏目 / 列表页实现图' 'r_mall.jpg' 400 620
Img '内容 / 详情页实现图' 'r_detail.jpg' 400 620
Img '个人中心（我的）实现图' 'r_mine2.jpg' 400 620
Img '登录 / 注册页实现图' 'r_register.jpg' 380 620
Img '登录 / 注册页实现图' 'r_login.jpg' 380 620
Img '其他页面实现图（如LLM调用）' 'r_ai.jpg' 400 620
Img '项目目录结构截图' 'r_tree.jpg' 420 620
Img '提示词记录文件截图' 'r_prompt.jpg' 420 620
Img '数据库表与测试数据截图' 'r_db.jpg' 420 620
Img '接口测试截图' 'r_api.jpg' 420 620
Img '后台管理 / 仪表盘截图' 'r_admin.jpg' 420 620

# ===== 三、AI 使用说明与项目总结 =====
$s = [char]13
$summary = @(
'（一）AI 使用说明',
'本项目使用 AI 编程工具 Trae 辅助开发（模型 GLM-5.3-Flash / DeepSeek-V4.1-Flash），全部开发指令记录见项目根目录 24002120307-董文博-prompt.md（共 24 条，含时间、提示词全文、大模型名称与产出修改，符合"每次指令后追加记录"的规范）。',
'1. 前端开发：14 个页面的结构与样式由 AI 依据海尔智家 App 原型生成原生 HTML/CSS/JS，本人逐页审阅并调整交互细节；',
'2. 后端开发：Express 中间层、统一响应结构（code/msg/data）、SSE 流式接口由 AI 生成骨架，本人实测并修正问题（外键约束名冲突、删除接口返回值判断等）；',
'3. RAG 知识库：文档上传解析、bge-m3 向量化检索、五段式提示词模板由 AI 辅助实现，实测提问命中知识片段并正确标注"参考：《文件名》第 N 段"；',
'4. 自查修复：对照实验指导书 20 项评分标准逐项自查，补齐登录注册（sha256 加盐哈希）、商品列表/详情/搜索、后台三实体增删改查（token 鉴权、401 拦截）、ECharts 仪表盘（数据来自统计接口）等缺口；',
'5. 持续迭代：编写并上传 8 篇家电知识文档入库（19 片段向量化），由 AI 辅助定位修复"MySQL 模式 RAG 检索命中 0 片段"（JOIN 表名前缀缺失）与数据库导出脚本 JSON 列丢括号两处真实 bug，均经端到端实测验证。',
'（二）项目总结',
'1. 完成度：前台 14 页、JS 效果 6 个（含 Canvas 粒子）、动画 4 处（canvas/animation/transition 三类）、后端接口 20 余个（含列表/详情/搜索、登录注册、后台 CRUD 与统计图表），覆盖指导书全部硬性要求。',
'2. 技术亮点：①RAG 问答带来源标注；②SSE 流式输出与多轮会话压缩；③MySQL/JSON 双模式数据层自动回退；④密码加盐哈希存储；⑤后台图表由接口真实数据驱动。',
'3. 收获与不足：掌握了前后端分离开发、fetch/SSE、token 鉴权与数据库设计流程；项目已发布至公网（https://37n8yrav2cemrdnvqnc.traesite.cn，进入即登录页），代码同步托管 Gitee 与 GitHub 并按功能分批提交（23 次，feat/fix/docs 规范 message），数据库凭 [24002120307-董文博.sql] 可在新机器完整重建（已验证）；不足是知识库测试语料规模有限，后续可扩充文档并优化检索精度。'
) -join $s
$end = $doc.Content
$end.Collapse(0)
$end.InsertAfter($s + $summary)

$doc.SaveAs2($dst, 16)
$doc.ExportAsFixedFormat($pdf, 17)
$doc.Close($false)
$word.Quit()
Write-Output "SAVED: $dst / $pdf"
