# Paper Den v2 产品需求文档（PRD）与设计说明

> 版本：2.0　最后更新：2026-12-19
> 适用范围：`app/static/index.html`、`app/static/v2/**`、`app/v2/**`、`tests/v2/**`
> 历史版本：v1 文档、截图与旧前端已归档到 `docs/archive/v1/`，v1 的 `data/state.db` 保留不删、v2 不读取也不显示其中记录。

---

## 1. 项目背景

Paper Den 最初是一个“先回答、再找引用、进阅读桌”的研究助手。用户本地试用 v1 后在“找论文”里输入了 `gaming growth`、`中国人`、`doja cat`，系统把词面直接交给 OpenAlex，返回了澳门博彩税、语文课文分析、Doja Cat 歌词语言学等论文，还引导用户把两篇不相关的论文做 A/B 对读。问题不在个别 bug，而在产品方向偏了：界面模板化、弹窗层级过多、结果不可信、宠物像装饰。

v2 直接把产品重做成一个**以找论文为主、摘要速读和术语解释为辅的中英双语研究工具**：

- 用提问语言理解问题，对说不清的短输入先给 2–3 个具体方向（最多一次，可跳过）；
- 并行检索公开学术库，用**核心概念覆盖 + 锚点 + 阈值**决定保留哪些论文，不达标就不展示、不凑数；
- 论文卡片和详情页诚实区分“摘要原文 / 开放全文 / 摘要未交代 / 原文未取得”；
- 用暖纸印刷目录 + 3D 环绕书环 / 连续书架 / 合集网格重做首页与阅读界面；
- 没有账号，不要求 API 密钥，本机 SQLite + JSON 导入导出。

## 2. 目标与非目标

### 2.1 目标

1. 输入日常问题（英文或中文）能直接找到相关、可核对来源的论文，而不是词面重合的论文。
2. 输入过于宽泛/有歧义时最多澄清一次，用户可选择方向或跳过；跳过时明确标注“宽泛匹配”。
3. 每篇结果都能看到：标题原文、作者、年份、期刊/会议、类型、同行评审、开放获取、被引数、**匹配理由**、摘要片段、来源库。
4. 详情页提供四维证据（研究对象、方法、结果、局限）、按提问语言生成的摘要速读、关键术语解释及出处，以及按需读取的开放全文。
5. 支持两篇论文按同一维度对读、保存对比、收藏与笔记、分组、搜索历史、导入导出备份。
6. 界面默认 English，可切中文并记住；**导航/按钮跟界面语言，回答/速读/术语/澄清/系统回复跟提问语言**。
7. 视觉与交互达到两份用户参考的质感，同时所有素材本地原创；在桌面和手机上首屏可用、无横向溢出、减少动态可用、键盘可操作。

### 2.2 非目标

- 不做独立问答模式（没有 Ask/Papers 切换）；解释只围绕论文摘要/全文与检索术语。
- 不接知网、万方、Google Scholar；不依赖 Semantic Scholar 匿名接口（本环境实测 429）。
- 不做账号、云同步、协作；不做付费模型硬依赖。
- 不复制两份 UI 参考里的虚构片名、作者、评分、藏书数量或外部图片 URL。

## 3. 用户与典型问题

- 学生/好奇的普通读者，用手机或电脑问一个具体问题，例如：
  - `How does AI tutoring affect students' critical thinking?`
  - `睡眠不足对记忆力的影响`
  - `What are the benefits of electric vehicles?`
- 只有一两个词、意图不清的输入，例如 `gaming growth`、`中国人`、`doja cat`、`Tesla`、`gaming industry growth 2020-2025`。
- 需要并排比较两篇论文的研究对象/方法/结果/局限，并保存自己的判断。
- 需要在之后回来继续读：刷新/重启后收藏、笔记、分组、对比、搜索历史仍在。

## 4. 已确认的产品决策

| 主题 | 决定 |
|---|---|
| 核心范围 | 找论文为主；解释为辅（每篇摘要速读 + 术语解释）；无独立问答模式 |
| 学科与文献类型 | 全学科；期刊、综述、会议、预印本、学位论文都收录并标注；支持“仅同行评审”筛选 |
| 文献来源 | 只用公开学术源：OpenAlex、Crossref、arXiv、PubMed/Europe PMC；离线语料只兜底并标注 |
| 联网与离线 | 无密钥可联网；离线样例只在全部在线来源失败时进入结果，并标注 `offline`/离线提示 |
| 澄清 | 只对说不清输入（人名、1–2 词无角度、缺对象）澄清一次；2–3 个方向 + 跳过；清晰问题直接检索 |
| 语言 | 默认 English；顶栏与偏好均可切中文并记住；界面跟界面语言，内容跟提问语言 |
| 中文速读 | 优先模型（若配置）；否则 MyMemory 公开翻译（仅摘要句/术语、缓存、限流、6 秒超时）；失败保留原文 + 中文字段标签 + 说明 |
| 排序/年份 | 默认相关度（阈值过滤不凑数）；可切最新/高被引；年份不限/近5年/近10年/自定义 |
| 证据边界 | 摘要 + 开放全文优先；每段带位置；缺失写“摘要未交代/原文未取得” |
| 保留能力 | 收藏夹与资料库、五种原创手绘伙伴、两篇对比、可折叠检索日志 |
| 导航 | `Find papers / Compare / Library` + 右上角 `Preferences`；`#/find` `#/compare` `#/library` `#/preferences` |
| 伙伴 | 狗、壁虎、鳐鱼、小蚕、喜鹊；Team/Solo/Hidden；只响应真实事件；手机折叠为小图标可展开 |
| 数据 | 无账号；本机 SQLite（`v2_*` 表）；JSON 导入导出；旧 `data/state.db` 不删不显示 |
| 旧版本 | 重做为 v2 替换旧界面和前端流程；旧前端/文档归档到 `docs/archive/v1/`；旧后端路由保留兼容 |

## 5. 信息架构（多级）

```
Paper Den v2
├─ 顶栏（桌面三列 / 手机底部导航 + 顶栏）
│  ├─ 主导航：Find papers (#/find) · Compare (#/compare) · Library (#/library)
│  ├─ 字标：论文手账 / PAPER DEN
│  ├─ 语言切换 EN/中文 · 主题 Auto/Light/Dark · Preferences (#/preferences)
│  └─ My Shelf n（真实收藏数；下拉打开已收藏论文详情）
├─ Home（Find 首页，同一套 3D 引擎切换三布局）
│  ├─ 全窗口原创手绘轻动画视频底层（减少动态 → poster）
│  ├─ 搜索胶囊 `/` 快捷键 + 匹配下拉（主题册迷你封面/黄底高亮/↑↓/Enter/空状态）
│  ├─ 两行主标题 + 内联翻页迷你书（点击打乱书环）
│  ├─ 主 CTA + 领域 chips（真实主题册计数）
│  ├─ 布局：Orbit（默认书环）· Shelf（横向连续书架）· Grid（合集网格）
│  └─ Focus（点开主题册：开书 + 右侧/底部面板；示例问题、真实检索、编辑后搜索）
├─ Find 工作区
│  ├─ 紧凑搜索框 + 来源状态条（OpenAlex/Crossref/arXiv/PubMed 命中）+ 停止
│  ├─ 澄清卡（方向、跳过、编辑原句）
│  ├─ 结果头：标题、数量/原因、排序（相关度/最新/高被引）、年份、仅同行评审、清除筛选
│  ├─ 关键术语 chips → 释义面板（词表/Wikipedia；出处与许可）
│  ├─ 目录式结果条目（序号、标题、作者/年份/期刊、徽标、被引、匹配理由、摘要片段、速读/收藏/A/B/原文）
│  ├─ 空状态/无强相关、错误态（保留输入、重试、放宽筛选）
│  ├─ 加载更多
│  └─ 可折叠检索日志（理解 → 来源 → 筛选 → 整理；真实查询/命中/耗时/拒绝原因）
├─ 论文详情（全屏纸页，从条目 clip-path 展开）
│  ├─ 元数据 + 操作（收藏、设为 A/B、复制引用、打开 DOI）
│  ├─ 摘要速读（按提问语言；字段标签、依据、生成方式；可重新生成）
│  ├─ 摘要原文 / 四维证据（位置标签 + 全文按需读取）
│  ├─ 本篇术语 chips
│  └─ Paper Den index plate 原创索引图版（墨迹显影，非出版社封面）
├─ Compare（A/B 对读）
│  ├─ 选择器 / 交换 / 从结果或资料库设置 A/B
│  ├─ 四维：研究对象 / 方法 / 结果 / 局限
│  ├─ 每侧引用 + 位置；缺失文案；小蚕连线；壁虎定位
│  ├─ 按需补全两篇开放全文
│  └─ 备注 + 保存对比（进资料库）
├─ Library（资料库）
│  ├─ 收藏论文卡片（笔记、分组选择、设为 A/B、移除）
│  ├─ 分组创建/筛选/删除
│  ├─ 保存的对比（打开/删除）
│  ├─ 搜索历史（重放/清空）
│  └─ Export JSON / Import JSON（schema_version=2，去重与校验）
├─ Preferences（偏好）
│  ├─ 主宠、名字、Team/Solo/Hidden
│  ├─ 主题 Auto/Light/Dark、界面语言、动效说明
│  └─ 当前研究状态（解释方式、论文来源、本机存储）
└─ 全局层
   ├─ 纸颗粒层（reduced-motion 下隐藏）
   ├─ 圆环光标（仅细指针设备，触屏不渲染）
   ├─ 伙伴 Dock（真实事件：listen/sources/locate/compare/rest/隐藏）
   ├─ Toast、ARIA live announcer、焦点管理
   └─ 纸页/详情 overlay、Focus 主题册 overlay
```

## 6. 核心流程与需求

### 6.1 Planner（理解问题与澄清）

- 语言检测：含 CJK → `zh`，否则 `en`。
- 清晰问题（带研究角度、对象、关系或明确领域短语，如 `AI tutoring critical thinking`、`睡眠不足对记忆力的影响`、`AI 对教育的影响`、`教育技术`、`行为经济学`）→ 直接 `search`。
- 说不清输入 → `clarify`，返回 3 个方向（每个带本地化标签、说明、改写后的真实查询）：
  - `gaming growth`：Video games & esports / Gambling & casino studies / Game streaming & creator economy；
  - `doja cat`：Music, media & culture / Fan communities & reception / Celebrity & platform culture；
  - `中国人`：文化、身份与社会 / 人群、行为与心理 / 媒体、传播与形象；
  - `Tesla`：Industry, policy & economics / Consumer attitudes & adoption / Technology & innovation。
- 跳过：取第一个方向并标记 `broad=True`；结果页展示“宽泛匹配”提示，仍要过最低相关阈值。
- 年份短语（`2020-2025`、`since 2022`、`after 2022`）从检索词剥离并写成 `since/until` 约束，在澄清选择后保留。
- 空/纯标点/单字符 → `invalid`，本地化提示且不调用来源。
- 中文检索词通过受控 `ZH_EN_GLOSSARY` + 额外变体扩展为英文查询（如 `睡眠不足`→`sleep deprivation`、`中国人`→`chinese people/chinese`），中文原词保留为首组锚点。

### 6.2 Researcher（并行检索）

- 并行调用 OpenAlex、Crossref、arXiv、PubMed；SSE 实时推送节点与工具调用（真实查询、来源、命中数、耗时、失败原因）。
- 单源失败：保留其他来源结果并显示本地化警告；不暴露堆栈。
- 全部来源失败：尝试本地离线样例；若离线也无合格结果 → `sources_unavailable` 错误。
- 结果按 DOI（规范小写）/ 标题去重，合并摘要、作者、OA PDF、被引等互补字段。
- 第二轮重试（最多一次）：Evaluator 在“过滤前 0 命中”且存在不同备用查询（例如更短的英文变体）时触发；有候选被年份/同行评审筛掉时不重试，避免浪费。

### 6.3 Evaluator（相关性与筛选）

- QuerySpec 由概念组（同义/中英变体）、`anchor_count`、`min_ratio`、`min_groups` 构成：
  - ≤2 组必须全中，锚点必中；
  - 3–4 组覆盖率 ≥ 0.75；
  - ≥5 组覆盖率 ≥ 0.6 且至少命中 4 组（锚点必中）。
- 标题命中有额外证据加权；`why_matched` 只显示查询中真实出现的变体，并有中英文对应标签。
- 过滤后再排序：`relevance` / `newest` / `cited`；再应用 `since/until` 与 `peer_reviewed_only`。
- 统计 `evaluated / kept / rejected`（missing_anchor、low_coverage、deduped 等）与 `before_filters / after_filters`。
- 每批展示 10 条，可加载更多（最多 30 条）。

### 6.4 Responder（结果与空状态）

- `ok`：本地化结果标题与数量说明、宽泛/澄清/筛选提示、警告、术语种子、统计、来源实际查询。
- `no_results`：
  - 有候选但被筛选排掉 → 明确“有 N 篇相关论文，但被年份/仅同行评审排除了”，提供放宽筛选入口；
  - 过滤前 0 篇 → “未找到直接研究这个问题的论文”，给修改建议，不展示凑数结果。
- `clarify`：问题 + 3 个方向 + 跳过 + 可编辑原句。
- `error`：`sources_unavailable` / `invalid_query` / `internal_error` / `service_unavailable` 等，结构化 `{status, error:{code,message}, message, results:[], trace:[], warnings:[]}`。

### 6.5 证据、速读与术语

- 四维：`object / methods / results / limitations`。只在摘要与开放全文中按线索句抽取；每维带 `available / reason / text / location`。
- 位置：`Abstract` 或 `Full text · {小节}`；全文失败/未取得保持“原文未取得”，摘要未写保持“摘要未交代”。
- 摘要速读：按提问语言生成；有摘要/全文时抽取各维句子；中文优先模型→MyMemory→原文回退；结果包含 `mode`（source/translated/partial/untranslated/empty）、`summary`、`parts`、`missing`、`note`、`source_basis`、`translation`。
- 术语：内置研究方法词表（批判性思维、元分析、随机对照试验等，含中文术语）+ Wikipedia（描述性 User-Agent，`intitle:` 优先，标题相关性校验拒绝不相关条目）；返回 `term / definition / source_title / source_url / license / provider`；缓存到 `v2_terms`。
- 翻译缓存 `v2_translations`；MyMemory 请求限流（最小间隔）与超时，不发送全文。

### 6.6 全文

- 仅按需（详情按钮 / 对读“补全全文”）抓取；允许 arXiv PDF、PMC/Europe PMC XML、OpenAlex OA PDF。
- 安全与边界：仅 http/https；DNS 解析后禁内网/环回地址；最多 3 次重定向；总时限 8 秒；响应 ≤ 8 MB；PDF 用 pypdf 读取前 35 页；XML 用标准库解析。
- 成功 → `v2_papers.fulltext_*` 持久化（重启仍可用）；失败 → 记录 `status/error`，界面回退摘要并显示原因。

### 6.7 对比、资料库与偏好

- Compare：A/B 必须为两篇不同论文；可交换；四维切换各自摘录带位置；缺失时显示“摘要未交代 / 原文未取得”；可保存（A/B、维度、备注）并出现在 Library。
- Library：收藏（重复保存幂等）、笔记、标签、自定义分组、移除、保存的对比打开/删除、分组删除时收藏保留并清空分组、历史重放/清空、JSON 导出（附件）与导入（`schema_version=2` 校验、按 DOI/标题去重、幂等）。
- Preferences：主宠/名字/Team·Solo·Hidden 存 localStorage；主题与语言持久化；状态卡片显示当前解释方式、来源、存储。

### 6.8 伙伴事件

| 事件 | 主宠/帮手 | 行为 |
|---|---|---|
| 聚焦搜索 | 狗 | 抬头/倾听 |
| 结果返回 | 喜鹊 | 递出编号书签，点击打开对应论文详情；无结果不出现书签 |
| 详情/对读 | 壁虎 | 停在当前证据/摘录行首 |
| 两篇已选 | 小蚕 | 连线同一维度 |
| 30 秒无操作 | 主宠 | 休息 |
| Hidden 模式 | 全部 | 隐藏，所有功能照常可用 |

手机端伙伴折叠为一个小图标，点击展开消息与书签，平时不遮挡正文。

## 7. 视觉与交互设计

### 7.1 两份参考的融合方式

- **参考 A（Leon Vasari / VHS filmography shelf）**：暖纸、墨黑、钴蓝、朱红；纸张颗粒；`.box` 框线标签；Newsreader / Inter Tight / Noto Serif SC / Noto Sans SC；圆环光标；纸页从条目展开；文字遮罩滑入；墨迹显影；横向连续 3D 书架（Shelf 布局）。
- **参考 B（Folio Room 3D book-orbit）**：围绕标题的 3D 精装主题册环（Orbit 默认布局）、弹簧物理 4 子步、指针倾斜/排斥/拖拽抛出回弹、Focus 开书面板、搜索下拉与 `/`、chips、Grid 变形、标题内联迷你书、My Shelf 收藏飞入与下拉。
- 不照搬两份参考的虚构内容、外部图片 URL、真实书名/作者、假数量；全部插画、封面、书脊、索引图版、背景视频和宠物均为本地原创。

### 7.2 设计 Token

- 纸面 `#f4f1ea`、深纸 `#ebe6da`、浮起纸页 `#fbf9f4`、墨 `#141414`、次文 `#6d6a63`、钴蓝 `#1f3fb0` / `#17318c`、朱红 `#d24a2e`、成功绿 `#2c7a4b`、高亮 `#ffe066`。
- 线 `rgba(20,20,20,.14)` / 强线 `rgba(20,20,20,.45)`。
- 暗色“夜读台灯”：深墨蓝纸底 `#11171f`、`#181f29` 纸页、米白墨字，保留钴蓝、朱红、颗粒与 3D 书架。
- 曲线：`--ease cubic-bezier(.2,.8,.2,1)`、`--spring cubic-bezier(.34,1.56,.64,1)`、`--out cubic-bezier(.16,1,.3,1)`。
- 形状分工：`.lbl` + `.box`（1px 框线、无圆角、无阴影）用于导航、徽标、筛选、维度、目录条目；胶囊只用于首页搜索、主 CTA、chips、My Shelf、布局切换与图标按钮。
- 字体全部自托管于 `app/static/v2/fonts/`（WOFF2）；运行时零外部字体/图片/脚本请求。

### 7.3 首页与 Focus

- 全窗口视频 `den-hero.mp4`（10s、1280×720、H.264、无音轨、本地生成）+ `den-hero-poster.webp`；Focus/视图切走/页面隐藏/减少动态时暂停；减少动态只显示 poster。
- 10 本原创主题册（Field Volumes）：AI & Learning、Games & Growth、Wealth & Households、Energy & Grids、Health & AI、Climate & Response、Work & Skills、Mind & Thinking、Media & Culture、Cities & Data；每本有双语标题、说明、3 个双语真实示例问题、配色与原创 SVG 封面。
- Orbit：10 本 CSS 3D 精装书（封面/封底/书脊/书口/第一页/影子），沿圆角超椭圆环分布，弹簧物理（刚度 120–170、阻尼 17–21、4 子步），漂移、指针倾斜/排斥、拖拽抛出回弹；手机使用更小的书与更低的椭圆环，保证标题、搜索、chips 不被遮挡。
- Shelf：同一批书弹簧变形成连续书架，中心册拉出翻面并显示遮罩标题/示例问题，← → / 滚轮 / 拖拽 / 箭头切换；手机保留中心册、箭头与 caption。
- Grid：同一批书变形成 5 列（手机 3 列）网格。
- Focus：点书打开；其他书沿半径飞开，选中书飞到左侧并翻开封面（手机移到顶部、面板在底部可滚动）；面板逐行遮罩进入；示例问题可点击填入搜索框；主按钮直接执行真实检索；← → 切换、Esc/点击关闭背景、焦点返回。
- 搜索下拉：输入匹配主题册（含中英别名与提示词），Enter 始终触发真实论文搜索；无匹配显示“Search all papers”。

### 7.4 页面展开与墨迹

- 结果条目点击后在纸页层展开：`clip-path` 从条目位置展开、文字行 `.rise` 遮罩滑入、Paper Den index plate 的 7 个墨团用 `feTurbulence` 位移从无到有显影；关闭收回并返回焦点。
- Index plate 明确标注“generated illustration, not the publisher's cover”，只使用真实类型、标题、作者与领域配色，不冒充出版社封面/论文原图。

### 7.5 响应式、动效与无障碍

- 断点：手机 `<768px`，平板 `768–1099px`，桌面 `≥1100px`；短视口（高度不足约 540px）书环降载，搜索与 CTA 仍可用。
- 手机：底部导航 `Find / Compare / Library + Preferences`；首页无滚动、无横向溢出；结果/详情/对比/资料库单列且无横向溢出；伙伴折叠。
- 减少动态：CSS 动画/过渡 1ms、颗粒隐藏、视频暂停显示 poster、书环直接就位、Focus 立即可用、纸页/墨迹即时全显。
- 键盘：`/` 聚焦搜索；↑↓/Enter/Esc 控制搜索下拉；Focus 内 ← →/Esc；按钮真实 button，Focus/详情/对比使用 dialog 语义；ARIA 标签与 live announcer。
- 细指针圆环光标：默认墨环/点，按钮上缩小，激活封面/开书时为钴蓝盘并带 “SEARCH/OPEN”；触屏不渲染。

### 7.6 设计截图（`docs/design/v2/`）

| 文件 | 内容 |
|---|---|
| `01-home-orbit-1440.png` | 英文首页 Orbit 1440×900 |
| `02-home-shelf-1440.png` | Shelf 连续书架布局 |
| `03-home-grid-1440.png` | Grid 合集网格 |
| `04-home-focus-1440.png` | Focus 开书 + 侧栏 |
| `05-find-clarify-1440.png` | `gaming growth` 澄清卡 |
| `06-find-results-1440.png` | 结果目录、术语、伙伴书签 |
| `07-paper-sheet-1440.png` | 论文详情纸页 + index plate + 速读/四维 |
| `08-compare-1440.png` | 两篇对读（结果维度、小蚕连线、缺失文案） |
| `10-library-1440.png` | 资料库（卡片/笔记/分组/保存的对比/历史） |
| `11-preferences-1440.png` | 偏好 |
| `12-home-zh-1440.png` | 中文首页 |
| `13-find-zh-results-1440.png` | 中文提问的结果与术语 |
| `14-paper-sheet-zh-1440.png` | 中文速读（MyMemory 翻译）详情页 |
| `15-home-orbit-mobile.png` | 手机 Orbit 390×844 |
| `16-home-shelf-mobile.png` | 手机 Shelf |
| `17-home-focus-mobile.png` | 手机 Focus 开书 + 底部面板 |
| `18-find-results-mobile.png` | 手机结果页 |
| `19-paper-sheet-mobile.png` | 手机详情纸页 |
| `20-library-mobile.png` | 手机资料库 |

（旧版 v1 截图归档在 `docs/archive/v1/design/`。）

## 8. 技术方案

### 8.1 栈与运行时

- Python 3.10+（本机 3.14 验证）、FastAPI、LangGraph + `langgraph-checkpoint-sqlite`、SQLite、httpx、pypdf 6.1.1；前端原生 HTML/CSS/JS，无构建步骤、无框架。
- 新增运行时依赖仅 `pypdf==6.1.1`；媒体生成脚本的 Pillow/imageio-ffmpeg 不进入运行时 requirements。
- `app/main.py` 保留旧 v1 路由兼容层与 `/api/health`，挂载 `v2_router`；lifespan 创建/关闭 `V2Service` 并存 `app.state.v2`。
- 错误处理：`/api/v2/*` 的验证错误、HTTP 错误与未捕获异常统一返回 `{status:"error", error:{code,message}, message, results:[], trace:[], warnings:[]}`，不泄露堆栈；`/example` 308 跳转到 `/`。

### 8.2 LangGraph 搜索图（`app/v2/graph.py`）

```
planner ──clarify/invalid──▶ responder / error_handler
   │
   └─search──▶ researcher ──all_sources_failed──▶ error_handler (离线兜底)
                  ▲                                  │
                  │ (attempt<2 且备用查询不同且有变化)   │
               evaluator ──0 强相关且 before_filters=0──┘
                  │
                  └──────▶ responder ──▶ END
```

- `SearchState(TypedDict)` + `add_messages`；thread_id `v2-{search_id}`；SQLite checkpointer 与业务表同库。
- 节点：`planner`、`researcher`、`evaluator`、`responder`、`error_handler`；`instrument` 记录 `node_start/node_end` 与 trace。
- 4 个来源用模块级 `ThreadPoolExecutor` 并行，`wait(timeout=11s)`；超时/异常只影响该来源。
- SSE 事件：`node_start`、`node_end`、`tool_call`（running/completed/failed，含 query/hits/elapsed/error）、`token`（检索摘要片段）、`done`（完整响应）。
- 进程内 `_graph_lock` 串行化图运行，避免共享 SQLite checkpointer 并发写冲突。

### 8.3 模块清单

| 模块 | 职责 |
|---|---|
| `app/v2/models.py` | 文献类型、标签、文本/DOI/标题规范化、稳定 `p_` ID、`make_paper`、`merge_paper` |
| `app/v2/clarity.py` | 语言检测、清晰度判断、歧义词/宽泛词/实体方向、中文词表与扩展、QuerySpec 阈值、显示术语提取 |
| `app/v2/relevance.py` | 概念组匹配、锚点与覆盖率、why_matched、去重、过滤、排序、fallback_query |
| `app/v2/sources.py` | OpenAlex（倒排摘要、OA/PDF、类型）、Crossref（JATS 去标签、跳撤稿/评审）、arXiv（Atom）、PubMed（esearch/efetch XML、PMCID）、离线兜底 |
| `app/v2/fulltext.py` | 安全 URL/DNS 校验、限时/限大小/重定向、PDF（pypdf）/JATS XML/纯文本小节解析、四维证据抽取 |
| `app/v2/explain.py` | 速读生成、模型→MyMemory→原文回退、翻译缓存/限流、词表、Wikipedia 校验与缓存、术语 |
| `app/v2/store.py` | `v2_*` 表、收藏/分组/对比/历史、全文与翻译缓存、JSON 导入导出 |
| `app/v2/service.py` | `V2Service`：图运行、SSE 发射、详情/全文/速读/术语/健康状态 |
| `app/v2/routes.py` | `/api/v2/*` 路由与 Pydantic 校验模型 |
| `app/static/index.html` + `v2/core.js` | v2 壳与 i18n/API/SSE/主题/Toast/遮罩 helpers |
| `v2/home.js` | 10 本主题册、封面 SVG、3D 书引擎、Orbit/Shelf/Grid、Focus、搜索下拉、MyShelf 飞入、视频同步 |
| `v2/views.js` | Find 工作区、澄清、结果、术语、详情纸页与速读/全文、Compare、Library、Preferences |
| `v2/companions.js` | 五只原创手绘 SVG 伙伴、事件角色、书签、久读休息、手机折叠 |
| `v2/app.js` | hash 路由、搜索编排、Library 状态、sheet/compare 胶水、键盘与语言事件 |
| `v2/styles/*.css` | tokens/字体/顶栏、首页 3D 与 Focus、工作区/详情/对比/资料库/偏好、响应式与 reduced-motion |

### 8.4 数据模型（SQLite：`v2_*`）

- `v2_papers`：论文规范字段（标题、摘要、作者 JSON、年份、期刊、类型、同行评审、OA、被引、来源、DOI、URL、PDF/全文类型与 URL、全文文本/状态/错误/抓取时间）。
- `v2_library`：`paper_id`、`note`、`tags`、`collection_id`、`saved_at`、`updated_at`。
- `v2_collections`：`id`、`name`、`created_at`（删除时保留收藏并置空分组）。
- `v2_comparisons`：`paper_a`、`paper_b`、`dimension`、`note`、`created_at`（校验两篇不同且都存在）。
- `v2_searches`：搜索历史（id、query、language、resolved_query、status、sort、filters、result_count、response JSON、time）。
- `v2_translations` / `v2_terms`：按 hash 缓存翻译与术语结果。
- 旧 `data/state.db` 中的旧表不读取、不迁移、不删除。

### 8.5 API（前缀 `/api/v2`）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/health` | 版本、LLM/翻译状态、四个来源、筛选能力 |
| GET | `/graph` | LangGraph Mermaid 图 |
| POST | `/search` | 搜索（query 1..500、language、choice、skip_clarification、sort、since/until、peer_reviewed_only；多余字段拒绝） |
| POST | `/search/stream` | 同上，SSE 推送 |
| GET | `/papers/{id}` | 详情（paper、evidence、fulltext 状态、saved、library） |
| POST | `/papers/{id}/fulltext` | 按需抓取/返回开放全文证据 |
| POST | `/papers/{id}/quick-read` | 按语言生成速读（body.language） |
| GET | `/terms?terms=&language=` | 术语解释 |
| GET/POST | `/library` | 列表 / 收藏（404 未知论文） |
| PATCH/DELETE | `/library/{paper_id}` | 更新笔记/标签/分组（`collection_id=""` 清空）/移除 |
| POST | `/collections` | 新建分组 |
| PATCH/DELETE | `/collections/{id}` | 重命名 / 删除 |
| GET | `/library/export` | 下载 JSON 备份（schema_version=2） |
| POST | `/library/import` | 导入并校验/去重 |
| GET/POST | `/comparisons` | 保存对比列表 / 新建（同篇 400、未知论文 404） |
| DELETE | `/comparisons/{id}` | 删除对比 |
| GET/DELETE | `/searches` | 搜索历史 / 清空 |
| GET | `/searches/{id}` | 重放搜索结果（from_history=true） |

### 8.6 关键边界情况

- 来源 API 返回非 JSON/503 HTML：服务端捕获并记失败原因，前端只显示友好错误，不出现 `Unexpected token 'u'` 一类解析报错。
- 单源失败/超时：保留其余结果 + 本地化警告；前端来源胶囊显示失败/0 命中。
- 所有来源失败：离线样例仅在过阈值时返回并标注 `offline_fallback`，否则 `sources_unavailable`。
- 零强相关：`no_results` 不凑数；筛选导致无结果时给出精确数量与“清除筛选”入口。
- 翻译失败：原文 + 中文字段标签 + “翻译服务暂时不可用”说明，不编造中文摘要。
- 全文抓取失败/超时/超大/非 PDF/私网 URL：不阻塞摘要与速读，状态落库并展示原因。
- 旧数据：v2 新表与旧表互不影响。

## 9. 数据源与外部服务核实（本环境实测）

| 服务 | 结果 | 处理 |
|---|---|---|
| OpenAlex | 无需密钥可用，返回倒排摘要、OA/PDF、类型、被引 | 主来源之一；字段 select 精简 |
| Crossref | 无需密钥可用，JATS 摘要；含撤稿/评审记录 | 清洗并跳过 retraction / peer-review / report |
| arXiv | Atom API 可用，PDF 链接稳定 | 预印本，标注 preprint / 非同行评审 |
| PubMed / Europe PMC | esearch/efetch + PMCID 全文 XML 可用 | 医学/生命科学补充；跳过 Retracted Publication |
| Wikipedia API | 需描述性 User-Agent（浏览器 UA 403）；标题可能与查询无关 | 描述性 UA + `intitle:` + 标题相关性校验，拒绝无关条目 |
| MyMemory 翻译 | 公开接口可用（中文速读实测成功） | 仅摘要句/术语、缓存、限流、6s 超时、失败回退 |
| Semantic Scholar 匿名 | 本环境 429 | 第一版不接入 |
| 某些 OA PDF 主机 | 实测曾超过 60s 未返回 | 仅按需抓取、8s 总时限、8MB 上限、缓存、失败回退摘要 |

## 10. 验收标准

### 10.1 功能验收

- [x] 清晰英文/中文问题直接检索并返回相关论文；标题、作者、年份、期刊、类型、同行评审、OA、被引、来源、匹配理由齐全。
- [x] `gaming growth`、`中国人`、`doja cat`、`Tesla` 等短/歧义输入先澄清；跳过时标记宽泛匹配；不返回澳门博彩税、语文课文、歌词语言学等词面硬配（v2 规则与实时查询验证）。
- [x] `How does AI tutoring affect students' critical thinking?`、`睡眠不足对记忆力的影响` 直接出结果；中文速读由 MyMemory 翻译并标注依据。
- [x] 零强相关不展示凑数论文；年份/同行评审筛选后给出被排除数量。
- [x] 单源失败保留其余来源并显示警告；全部来源失败可离线兜底并明确标注。
- [x] 四维证据带位置；缺失显示“摘要未交代/原文未取得”；开放全文按需抓取并持久化。
- [x] 对比 A/B 不同论文、四维切换、保存/删除/打开；资料库收藏/笔记/分组/历史/导入导出/重启恢复；旧表数据不显示。
- [x] 语言切换记忆；界面语言与内容语言分工；主题 Auto/Light/Dark 记忆。
- [x] 伙伴事件（书签/壁虎/小蚕/休息/Hidden），手机折叠不遮正文。
- [x] 错误结构化且不含 `Unexpected token` / 堆栈。

### 10.2 浏览器验收（Chrome headless，真实联网字体/接口本地）

- [x] 1440×900、1366×768、390×844 首页首屏无滚动（`scrollWidth == innerWidth`、`scrollHeight == innerHeight`），视频播放，减少动态时暂停显示 poster。
- [x] Orbit / Shelf / Grid 三布局切换不重载；Shelf caption 正确；Grid 网格排列；Focus 桌面/手机打开、← → 切换、Esc 关闭、示例问题/主按钮触发真实搜索。
- [x] `/` 聚焦搜索；输入 `gaming` 出现 Games & Growth 迷你封面与“Search all papers”下拉；Enter 进入真实搜索。
- [x] `gaming growth` 澄清 → 选方向 → 3 条相关结果；Stop 按钮在结果后隐藏；保存计数更新，My Shelf 下拉可打开。
- [x] 详情纸页：速读、四维、index plate 手绘插画显示、术语 chips、收藏按钮为 “On your shelf ✓”；中文详情速读为中文译文。
- [x] Compare 两栏 + 维度切换 + 保存；Library 卡片/笔记/分组/保存对比/历史；Preferences 宠物/模式/名字/主题/语言切换生效。
- [x] 手机 390×844：结果/详情/资料库/Compare 无横向溢出（`scrollWidth == 390`）；伙伴默认折叠、点击展开 3 个书签。
- [x] 上述浏览器流程控制台错误 0、页面异常 0。

### 10.3 自动化验收

- [x] `pytest -q`：**159 passed, 3 skipped**（3 个为需显式启用的真实模型联网测试）。
- [x] `tests/v2/`：35 个 v2 测试覆盖 clarity/relevance/evidence/quick-read/translation fallback/terms/store/source adapters/fulltext safety/API/SSE/restart/legacy isolation/error handling/static shell。
- [x] 重写的 `tests/test_frontend_contract.py`：7 个 v2 静态契约测试（本地视频/poster/reduced-motion、导航与视图、双语、缺失证据文案、错误友好、原创伙伴、本地字体与零外链）。

### 10.4 在线实测记录（2026-12-19）

- 四个来源直接探测（查询 `retrieval augmented generation hallucination`，各 3 条）：OpenAlex 3 条 1.6s；Crossref 3 条 3.1s；arXiv 3 条 3.4s；PubMed 3 条 1.4s。
- `/api/v2/search` 同查询：`ok`，30 条，2.6s，warnings 空。
- arXiv 开放全文按需抓取：1.8s 成功；四维证据位置包含 `Abstract`、`Full text · 1 Introduction`、`Full text · Limitations`；速读 `source_basis=fulltext`。
- Wikipedia 术语 `retrieval-augmented generation`：0.66s 返回定义（描述性 UA）。
- MyMemory 中文速读：`睡眠不足对记忆力的影响` → 研究方法/主要发现/局限中文译文 + “摘要未交代：研究对象” + “依据：摘要｜公开翻译”。
- 中文澄清 `中国人` → 3 个中文方向；跳过 → 19 篇宽泛匹配结果（标题与身份/文化相关，不再返回课文分析）。
- v1 旧 `data/state.db` 保持未修改；v2 只读写 `v2_*` 表。

## 11. 未实测与已知限制

- **未实测**：真机（iOS/Android 实体设备）、真实付费模型（OpenAI/Gemini 翻译与术语优先路径；仅用伪模型单测）、Render 部署、Semantic Scholar 接口。
- 公共 MyMemory 翻译在高峰期可能限流/超时，此时会回退原文与中文标签；翻译不是逐句人工校对。
- 歧义词表目前覆盖 `gaming`、`doja cat`、`中国人`、`Tesla` 及通用短输入/人名启发式；其他专业多义词（如 `bank`、`cell`）可能直接进入检索并靠阈值过滤，仍可能偏宽。
- Wikipedia 标题相关性校验偏保守：可能拒绝相关但标题差异较大的条目，此时仅显示词表/无释义，不会显示无关内容。
- 某些来源只提供标题与元数据（无摘要）：会保留在结果中并明确标注“摘要未交代/无摘要”，但无法生成速读。
- 离线兜底只覆盖本地样例主题，不替代在线来源；命中不到时返回明确的来源不可用错误。
- PDF 全文仅解析前 35 页，扫描版 PDF 无文字层时返回解析失败并回退摘要。

## 12. 旧版归档与数据策略

- 旧前端文件（`app.js`、`desk.js`、`experience.js`、`den.css`、`style.css`、`pets/`、`media/`、旧字体）与 `register.html` 已移至 `docs/archive/v1/`；`/example` 现在 308 跳转首页。
- 旧文档与旧截图移至 `docs/archive/v1/docs/`、`docs/archive/v1/design/`、`docs/archive/v1/register-design/`。
- 旧 `/api/chat*`、`/api/threads*` 等后端兼容路由保留，供旧测试与兼容层使用；v2 前端不调用。
- `data/state.db` 与旧数据未删除；v2 存储位于同库的 `v2_*` 表或 `RESEARCH_STATE_DB` 指定文件。

## 13. 运行与验证命令

```bash
# Windows
start.bat
# macOS / Linux
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python -m app.launcher            # 默认 8000 端口并打开浏览器；或 uvicorn app.main:app --port 8000

# 测试
.venv/Scripts/python.exe -m pytest -q

# 仅重建字体/首页媒体（构建期，非运行时）
.venv/Scripts/python.exe scripts/build_v2_fonts.py --check
.venv/Scripts/python.exe scripts/build_v2_media.py   # 重建首页视频与 poster
```
