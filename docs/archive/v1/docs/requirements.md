# Paper Den 网站需求文档

> 版本 2.0 · 2026-12-18  
> 范围：把现有资料、代码作品与设计稿整理为一份可实施、可验证、可持续迭代的网站需求文档。  
> 状态标记：**[已实现·实测]** 代码完成并有自动或浏览器实测；**[已实现·未实测]** 代码完成但缺少真机、密钥或平台条件；**[待开发]** 明确不在当前版本内。

## 0. 文档摘要

Paper Den 是一款面向学生与自主学习者的研究工具：用户用日常语言提问，系统理解意图、检索资料、判断证据、给出带引用的回答，并允许用户核对原文、保存摘录、对读两篇资料、跨轮次追问和刷新恢复。产品主线是：

**提出问题 → 理解意图 → 寻找资料 → 判断证据 → 回答并引用 → 对读与保存 → 继续追问。**

本轮工作做了三件事：

1. **把研究结果做可信**：保留完整题意；对财富目标、品牌、儿童思考追问等意图分别处理；用“候选数 / 可用证据数 / 原因”替代单纯命中数；把失败尝试与最近成功主题分开保存。
2. **把主流程打通并重做首页**：首页改为铺满浏览器窗口的本地循环视频背景；Ask/Papers 同时显示回答生成方式与资料检索方式；错误按“服务不可用 / 网络中断 / 流式损坏 / 资料不足 / 需要澄清”区分并保留草稿；伙伴动作（狗倾听、喜鹊书签、壁虎停靠、小蚕连线、久读休息）全部对应真实事件。
3. **把验收写成可重复证据**：`pytest` 覆盖回归与契约；Chrome 中实际走通手机连续验收路径并保存截图；OpenAlex 与 Crossref 实际联网查询通过。

### 0.1 资料与设计稿来源

| 原始资料 | 在本文档中的归属 | 处理方式 |
|---|---|---|
| `README.md`、`docs/architecture.md`、`docs/writeup.md` | 技术方案、API、工具与数据 | 校正过时描述（首页、评估指标、状态字段、测试数量） |
| `docs/register-prd.md`、`DESIGN.md` | 项目背景、设计原则、旧版信息架构 | REGISTER 透光台保留为 `/example` 概念示例与对读设计来源；正式产品规范以本文档为准 |
| `docs/register-design/home.png`、`compare.png` | 视觉方向参考 | 首页方向升级为全屏视频；对读升级为四维（含 Limitations） |
| `app/static/pets/*.svg` | 原创伙伴形象 | 保留五种动物，接入真实事件 |
| `app/static/meadow.webp` | 首页视频素材底图 | 生成 8 秒循环视频与封面（`scripts/build_home_media.py`） |
| `register.html`（`/example`） | 树荫与城市热环境引导示例 | 保留为独立交互示例，不冒充真实检索结果 |
| `data/mock_web.json`、`data/docs/` | 离线语料 | 22 条网页摘要、9 篇本地笔记（新增个人理财） |

### 0.2 本次交付的设计稿（实际页面截图）

| 首页（桌面 1440×900） | 首页（手机 390×844） |
|---|---|
| ![首页桌面稿](design/home-desktop.png) | ![首页手机稿](design/home-mobile.png) |

| 追问回答与研究边界（桌面） | 动手对读（桌面） |
|---|---|
| ![回答桌面稿](design/answer-desktop.png) | ![对读桌面稿](design/desk-desktop.png) |

| 来源阅读与壁虎停靠（手机） | 对读（手机） |
|---|---|
| ![阅读器手机稿](design/reader-mobile.png) | ![对读手机稿](design/desk-mobile.png) |

其余截图：`docs/design/activity-desktop.png`（Agent Activity）、`docs/design/preferences-desktop.png`（偏好）、`docs/design/desk-restored-mobile.png`（刷新后恢复）、`docs/design/answer-mobile.png`（手机回答）。设计稿中的问题与引文均为实际运行结果，不是占位文案。

---

## 1. 项目背景

### 1.1 问题

学生用通用 AI 写报告时经常遇到四个问题：

1. **听懂但听不懂“这一问”**：`how to be rich` 被拆成 `rich` 后返回粒子探测器、富镍电池；追问“那会影响小孩自己思考吗”只重复一般性的教育风险；输入 `Tesla brand` 时系统要么报错要么重复电动车的优点。
2. **答案无法核对**：用户不知道一句话来自哪篇研究、哪个段落，也不知道研究测的是高中生数学表现，还是“所有儿童的认知发展”。
3. **尝试失败后上下文丢失**：连续问几个没有资料的问题，再追问原主题时，前面成功研究的主题被覆盖。
4. **出错方式不可用**：服务返回 503 HTML 时界面显示 `Unexpected token 'u' ... is not valid JSON`，或清空输入让用户重写。

同时，现有首页只是一张静态花海图片叠加渐变，缺少“研究笔记本”的个性；伙伴只是侧栏小图，动作和真实事件无关。

### 1.2 目标用户与核心任务

| 用户 | 场景 | 要完成的事 |
|---|---|---|
| 写报告的学生 | 初次了解主题、追问细节、找文献 | 用日常语言获得有依据的回答；能点开原文；找到可引用的论文 |
| 做文献比较的学生 | 两篇研究结论不一致 | 按同一维度对读，知道每篇测了什么、没提供什么 |
| 自主学习者 / 回访用户 | 隔天继续研究 | 刷新或重启后，历史、引用、对读维度与待查问题都在 |
| 演示者 / 评审者 | 无密钥、弱网、现场演示 | 不配任何密钥即可完整体验；失败时有可理解的恢复路径 |

### 1.3 设计原则

1. **先理解，再检索**：保留用户的对象、动作、比较条件与时间范围；缺方向时先问一个具体问题，不猜。
2. **命中 ≠ 证据**：评估器同时看实体、研究对象、相关段落与必要维度；轨迹展示“找到了多少候选、其中多少条真正回答了问题、为什么”。
3. **每个实质要点可点回来源**：引用编号只在所属回答内有效；打开引用显示该回答保存的来源快照、摘录和位置。
4. **失败不覆盖成功**：本轮尝试的主题与最近一次成功研究的主题分开保存；失败保留在历史里。
5. **伙伴是搭档，不是装饰**：只有真实事件发生才播放对应动作，动作必须给出可点击/可读的结果。
6. **动效服务操作**：液态玻璃、跟随、拖拽只用于少数可操作控件；正文始终清晰、可选、可复制，尊重 `prefers-reduced-motion`。

### 1.4 范围

**当前版本包含**：全屏视频首页；Ask/Papers 两种交付物；追问与澄清；离线语料与本地文档检索；OpenAlex/Crossref 在线论文检索；可选 OpenAI/Gemini/Tavily 服务端接入；SQLite 会话与阅读桌持久化；来源阅读、复制引用、导出 Markdown；A/B 四维对读与保存；Library；Preferences；五种伙伴与三种模式；公共部署配置与按浏览器隔离。

**当前版本不包含**：PDF 上传与全文解析、付费全文抓取、跨设备账户同步、向量/嵌入检索、自动生成完整文献综述、伙伴养成/付费道具、真实支付接口。

---

## 2. 产品结构与多级信息架构

### 2.1 信息架构树

```text
Paper Den（单页应用，首页与工作区按会话状态切换）
├─ 开始研究 · 首页 `/`
│  ├─ Ask · 用日常语言提问，获得带引用的回答
│  ├─ Papers · 找论文，返回书目信息与可用摘要
│  ├─ 示例问题 · 电动车 / AI 教育 / 网络安全 / 树荫与热环境 `/example`
│  ├─ Library · 会话、已保存阅读
│  └─ Preferences · 伙伴、外观、当前研究状态
├─ Reading Desk · 阅读工作区（同一会话内）
│  ├─ 当前问题与多轮追问（用户气泡 + 回答卡片）
│  ├─ 回答
│  │  ├─ In short 直接回答
│  │  ├─ Key Findings（可按 Benefits / Costs / 主题分组）
│  │  └─ What this evidence does—and doesn’t—show（证据中确实存在的局限）
│  ├─ 来源
│  │  ├─ 回答内编号引用 → 来源阅读器
│  │  ├─ 来源卡片（标题、年份、作者、期刊/域名、DOI/文件位置、摘要/摘录、相关度）
│  │  └─ Use as A / Use as B
│  ├─ 来源阅读器
│  │  ├─ 检索到的原文摘录 / 论文摘要（可选、可复制）
│  │  ├─ 壁虎停在引用句或选中句旁
│  │  └─ 复制引用 / 保存摘录 / 设为 A 或 B / 打开原文
│  ├─ A/B 对读
│  │  ├─ 维度：Measures（研究对象/指标）· Methods · Findings · Limitations
│  │  ├─ Swap A ↔ B
│  │  ├─ 小蚕连线：连接两侧同一维度
│  │  └─ 缺失维度写“Not reported in the available excerpt.”
│  ├─ 保存
│  │  ├─ 上次阅读位置（position）
│  │  ├─ 对读维度（dimension）
│  │  ├─ 已保存摘录（clips）
│  │  └─ 下次要查的问题（note）
│  └─ Agent Activity（可收起）
│     ├─ 最近成功主题
│     ├─ 节点时间线：Planner → Researcher → Evaluator → Responder / Error handler
│     ├─ 证据仪表：候选数、可用证据数、结论
│     ├─ 工具调用：参数/实际查询、命中数、来源、耗时、状态
│     └─ 查看工作流（Mermaid）
├─ Library · 资料库（对话框）
│  ├─ Research sessions · 打开 / 重命名 / 删除
│  └─ Saved reading · 标题、对读维度、A/B 数量、摘录数量、下次问题 → 恢复对读
└─ Preferences · 偏好（对话框）
   ├─ Research partner · 主宠、名字、Team / Solo / Hidden
   ├─ Appearance and motion · Auto / Light / Dark、减少动态说明
   └─ Current research status · 回答生成方式 · 资料检索方式
```

### 2.2 状态与路由说明

- 应用没有独立的多页路由；`/` 是首页与工作区共用入口，会话 ID 保存在浏览器 `localStorage`，研究内容来自服务端 SQLite。
- 对话框/抽屉不是“页面跳走”：Sources、Reading desk、Library、Preferences 都在当前会话上下文内打开，关闭后回到触发控件；从对读打开来源阅读器，关闭或点“Back to comparison”回到对读。
- 回答中的 `[n]` 只指向该回答自己的来源快照；跨回答、刷新后仍按 `message_id + index + key` 解析，避免编号错配。

### 2.3 核心用户流

```mermaid
flowchart LR
    A[口语化提问] --> B{意图判断}
    B -->|无效| E1[可编辑错误 + 草稿保留]
    B -->|方向不明| C[澄清卡片 + 可点选项]
    C --> D[新问题]
    B -->|追问且证据足够| R[Responder 复用]
    B -->|新研究 / 需新证据| W[Planner 计划 → Researcher 检索]
    D --> W
    W --> V{Evaluator 评估}
    V -->|充分| R
    V -->|不足且还有尝试| W
    V -->|两次重试后仍不足| E2[资料不足说明 + 仍可追问原主题]
    R --> S[回答 + 编号来源]
    S --> T[点引用 / 喜鹊书签读原文]
    T --> U[保存摘录 → 选 A/B 对读 → 保存维度与待查问题]
    U --> F[刷新 / 重启 → 继续]
```

---

## 3. 功能需求

### 3.1 开始研究：Ask 与 Papers

| 项目 | Ask | Papers |
|---|---|---|
| 适用问题 | 为什么、有什么影响、帮我比较、追问 | 找文献、限定年份、找某主题论文 |
| 资料检索方式 | 离线网页摘要 + 本地文档；配置 Tavily 时为在线搜索并保留离线回退 | OpenAlex，失败或无结果时 Crossref（无密钥） |
| 交付物 | 直接回答（In short）→ Key Findings → 证据边界 → 编号来源 | 论文列表（标题、年份、作者、期刊、DOI）→ Why it matched → 摘要句摘录；缺失字段如实说明 |
| 仅有标题的记录 | — | 标为 “Bibliographic record only — no abstract was available, so its findings were not assessed.”，不生成方法/结果 |
| 失败状态 | 无可用证据 / 需澄清 / 工具失败 / 服务不可用 | 同上；两目录都不可达时 `tool_failure`，说明在线目录不可用 |
| 页面状态标签 | `Rules answers · Offline search`；`LLM answers · Live web + local notes` 等 | `Rules answers · Online paper search` 等 |

要求：

- **FR-1.1** 切换 Ask/Papers 保留输入草稿，不改变已输入的文本。
- **FR-1.2** 首页与工作区同时显示“回答生成方式”和“资料检索方式”，只写 `Rules mode` 不合格。手机宽度下使用紧凑写法（`Rules · Offline search`、`Rules · Online papers`），仍同时包含两者。
- **FR-1.3** 示例按钮（电动车、AI 教育、网络安全）和 `/example` 由用户主动触发，不自动发起研究。
- **FR-1.4** Papers 返回至多 5 条记录；年份过滤支持 `after 2022`（从 2023 起）、`since 2022`（含 2022）与中文“2022年之后 / 只看2022年之后”。

### 3.2 意图保留、澄清与追问

| 场景 | 期望行为 | 关键实现 |
|---|---|---|
| `how to be rich`、`How can I become wealthy?`、`how do I get rich quick`、`how to make money`、`ways to build wealth` | 不按 `rich` 单词检索；识别为财富目标，先给三个方向：Personal finance basics / Ways to increase income / Research on wealth accumulation；保留时间范围提示；不返回无关论文 | `planner.WEALTH_GOAL/WEALTH_DIRECTION`；离线新增 personal finance 语料；选项可继续检索 |
| 问完 AI 教育风险后问 `Will this affect how children thinking?`、`Does it affect how kids think?`、`does this affect kids thinking for themselves`、`can it stop kids thinking independently`、`Will this affect childrens thinking`、`Will this affect how children are thinking?`、`how does it impact children's reasoning` | 保留追问焦点：儿童/学生 + 思考/批判性思维/独立解题；重新检索相关证据；回答明确写出研究是高中生数学表现，不能推到所有儿童长期认知发展 | `CONCEPTS` 增加同义短语并归一化所有格；回答由被引来源中的局限句生成“What this evidence does—and doesn’t—show” |
| 直接问 `Will AI change children's critical thinking?`（未出现 education） | 识别为 AI in education；若上一成功主题也是 AI 教育则作为追问；若上一主题是电动车则作为新主题 | `inferred_education`：AI + student + reasoning |
| 问电动车后输入 `Tesla brand`、`Tell me about Tesla`、`tesla` | 识别 Tesla 与电动车有关；判断用户未说明想了解什么，先澄清：models / prices / charging；不重复电动车优缺点，不把 Tesla 自动当成全新主题；上一成功主题仍是 electric vehicles | `brand_clarification`；`ResearchState.attempted_topic` 记录 “Tesla electric vehicles” |
| `Tesla models` / 点击 “Tesla models” | 仅用 Tesla 来源回答 Model 3，主题记为 `Tesla electric vehicles` | 查询带品牌，mock/doc 检索要求文本出现品牌名 |
| 离线问 `How much is a Tesla?` / `Tesla prices in Malaysia` / `Tesla charging` | 不拿 Model 3 描述冒充价格/充电证据；说明“找到 N 个候选，但未覆盖该细节”，允许改问或转 Papers | `price/charging` 进入 scope；Evaluator `candidates_irrelevant` |
| 连续问多个无资料问题（如 Chicken burger、sourdough、zephyrian…）再追问原主题 | 失败尝试保留在历史并带 `attempted_topic`；最近成功主题、证据池不被覆盖；之后仍可围绕原主题追问 | `memory` 只在成功回答后更新；历史消息记录自己的 `topic` 与 `attempted_topic` |
| 若上一成功回答涉及多个主题（如 AI 教育与医疗 AI）后问 `Advantage` | 先澄清指代对象（“AI in education or healthcare AI”） | 既有 `prior_topics > 1` 规则 |
| 无可靠指代的 `Advantage` / `What are their drawbacks?`（新会话） | 进入澄清，不检索 | 既有规则 |
| 对 Papers 中某篇问 `第2篇的DOI` / `Which study was that?` | 从上一次成功回答的来源快照取书目，不重新联网检索 | `citation_request`；编号只在所属回答内有效 |

**约束**：以上规则通过同义词表、概念归一化、意图结构与语料覆盖实现，不对这几句示例硬编码完整答案；措辞变化不改变能力。

### 3.3 证据评估与回答契约

- **FR-3.1** 证据充分性由 `planned_notes` + `enough_evidence` 判断，必须满足 `scope` 中每个请求细节，并在对应段落中真实出现；主题相关但未覆盖细节的候选不得引用。
- **FR-3.2** 评估结果写入 `evaluation`：`candidates`（候选来源数）、`usable`（回答问题的可用段落数）、`reason`（`supported` / `no_candidates` / `candidates_irrelevant` / `partial_evidence` / `catalog_matches`）。
- **FR-3.3** Ask 回答结构：直接回答（In short）→ Key Findings（按 Benefits / Costs 或主题分组）→ 若被引来源内容中有局限句，单列 “What this evidence does—and doesn’t—show” → Sources。回答不引入被引材料之外的断言。
- **FR-3.4** 模型（若配置）只做关键词改写、候选排序，不生成无出处的正文；模型失败回退规则模式并在回答卡片显示警告。
- **FR-3.5** 每个回答保存自己的 `sources` 快照（含 `passages`、`limitations`、书目/链接）与 `trace`。
- **FR-3.6** Agent Activity 对每个节点显示等待 / 执行 / 完成 / 跳过 / 失败、耗时；工具调用显示真实参数（查询、年份）、命中数、来源、耗时；Evaluator 额外显示候选数、可用段落数、判定与说明（例如 “Found 8 candidates, but none answer this question”）。

### 3.4 阅读器、引用与复制导出

- **FR-4.1** 点击回答中的 `[n]`：定位并高亮对应来源卡片，打开来源阅读器；关闭后回到触发位置。
- **FR-4.2** 网页来源显示标题、域名、链接与相关摘录；本地来源显示文件名与 `Lx–Ly` 片段位置；论文显示实际取得的作者（卡片先缩写，可展开完整名单）、年份、期刊、DOI 与摘要。
- **FR-4.3** 长标题、长作者名单、长 URL、DOI 必须换行或可展开，不得撑破布局。
- **FR-4.4** 支持复制回答、复制引用（纯文本书目）、导出会话 Markdown；导出内容中回答的编号引用与 `## Sources` 列表编号一一对应。
- **FR-4.5** 保存摘录可切换保存/移除；来源无稳定标识时按钮不可用。

### 3.5 A/B 对读

- **FR-5.1** 用户从真实搜索结果（来源卡片、阅读器或 Reading desk 内的候选列表）选择两个**不同来源**作为 A、B。同一文档的不同段落也算同一来源，服务端返回 409；前端提示“Choose two different sources for A and B.”
- **FR-5.2** 按四个维度切换查看：Measures、Methods、Findings、Limitations；两侧引用各自来源的检索摘录/摘要，不跨来源拼接。
- **FR-5.3** 某一侧当前材料未交代时显示 “Not reported in the available excerpt.”；只有书目信息时显示 “Bibliographic record only — no abstract or excerpt was saved.”；不得编造。
- **FR-5.4** 切换维度自动保存维度（toast 确认）；“Save reading position” 保存维度、A/B、position、clips 与 note；“Swap A ↔ B” 保留维度。
- **FR-5.5** 桌面端小蚕用一条手绘虚线连接两个面板中当前维度；手机单列时隐藏连线，但小蚕消息与维度标签仍说明正在比较什么。
- **FR-5.6** 保存记录属于会话，其他会话不能读取；删除会话时同步删除阅读桌记录。

### 3.6 Library 与恢复

- **FR-6.1** Library 列出全部会话（标题、最近成功主题、更新时间），支持打开、重命名、删除；“New research” 创建新会话。
- **FR-6.2** Saved reading 列出保存过阅读桌的会话，显示对读维度、A/B 数量、已保存摘录数与下次问题；点击后恢复会话并打开对读。
- **FR-6.3** 刷新或在同一数据库上重启服务后，应恢复：消息、每个回答的引用与轨迹、最近一次研究过程、阅读桌 A/B、维度、摘录、待查问题。
- **FR-6.4** 新会话不能读到旧会话的阅读桌；Public 模式下按签名 Cookie 隔离。

### 3.7 偏好与伙伴

- **FR-7.1** Preferences 提供五种原创主宠（Paper dog、Gecko、Ray、Silkworm、Magpie）、名字、Team / Solo / Hidden 三种模式、主题 Auto / Light / Dark、当前研究状态。选择保存在浏览器 `localStorage`，不限制任何研究能力。
- **FR-7.2** 伙伴动作只由真实事件触发：

| 事件 | 伙伴 | 反馈 | 用户可完成的动作 | 不触发条件 |
|---|---|---|---|---|
| 聚焦问题输入框 | 狗（主宠为狗或 Team 帮手） | 抬耳/侧头，消息 “I’m listening — take your time.”；打字时不再打扰 | 继续输入或用键盘提交 | 输入过程中、Hidden 模式 |
| 检索/回答返回可展示来源 | 喜鹊 | 一枚带编号书签（1–4），点击打开对应真实来源阅读器 | 点 `1`/`2`… 书签或来源卡片 | 回答失败、无来源、澄清/对话回合、Hidden |
| 打开含较长摘录的来源并定位证据，或在摘录中选中文字 | 壁虎 | 停在引用句/选中行左缘；正文仍可选可复制 | 选中任意句移动壁虎；阅读器顶部提示文字状态 | 摘录很短、没有摘录、Hidden |
| 用户选好两个不同来源 | 小蚕 | 对读打开，桌面上出现同维度的绿色虚线；切换维度时重连 | 切换维度、Swap、保存、打开原文 | 只选了一个来源；手机不画线但保留文字/标签等价信息 |
| 长时间阅读（30 秒无操作） | 主宠 | 安静趴下、藏起消息与帮手 | 任何指针/键盘/滚动/触摸后恢复；控件仍可用 | 正在生成、离开工作区、Hidden |

- **FR-7.3** Solo 模式只让主宠承担动作；Team 模式每次至多一位帮手；Hidden 模式隐藏伙伴与书签，所有功能经来源卡片、引用编号、Reading desk 按钮仍可完成。
- **FR-7.4** 伙伴可拖动（指针）或用方向键移动（焦点在拖动手柄，每次 24 px），带阻尼缓动并限制在视口内。

### 3.8 错误、空状态与恢复

| 情况 | 界面标题与文案 | 动作 | 草稿 |
|---|---|---|---|
| 方向不明 / 指代不明 | 中性“澄清卡片”（One quick question），不是红色报错 | 可点选项、Edit question | 保留原问题 |
| 资料不足（不相关候选） | 红色错误卡：“I found N candidate(s)…但未覆盖该细节”；无来源 | Try again/Edit question、Search papers online（Ask 时） | 保留 |
| 无效输入 | 说明至少三个字母并给示例 | Edit question | 保留 |
| HTTP 503 或非 JSON 5xx | “The research service is temporarily unavailable. Your question is kept here — try again in a moment.” | Try again | 保留 |
| 网络中断（fetch 失败） | “The connection was interrupted. Check your network and try again — your question is kept here.” | Try again | 保留 |
| 流式响应非 JSON / 中途结束 | “The research stream was interrupted before it finished…” | Try again | 保留 |
| 429 限流 | 说明稍后再试 | Try again | 保留 |
| 用户点击停止 | 回答卡标 “Live viewing stopped”，轨迹状态 Stopped | 可继续输入；稍后重开会话看服务端完成的结果 | 已提交问题进入记录 |
| Papers 在线目录失败 | `tool_failure` 或警告说明 Online 目录不可用 / 已回退离线，回答注明证据来源 | 重试或切回 Ask | 保留 |

- **FR-8.1** 浏览器控制台不得出现未捕获异常；错误提示不得包含 Python 堆栈、供应商原始响应或 `Unexpected token` 之类解析错误。
- **FR-8.2** 错误卡显示时用户仍能编辑并再次提交；重试成功后原错误卡保留为历史记录。

### 3.9 首页视频与响应式

- **FR-9.1** 首页 `<video>` 使用本地 MP4（8 秒、1280×720、24 fps、H.264、无音轨、约 353 KB）循环播放，封面为 WebP（约 64 KB）；`autoplay muted loop playsinline preload="auto"`，不请求外部媒体。
- **FR-9.2** 视频 `object-fit: cover` 铺满 `100dvh` 视口，叠加深蓝渐变以保证白字对比度；内容区分为顶栏、主内容、底部说明三层。
- **FR-9.3** 常规视口（1440×900、1366×768、820×1180、390×844、375×667）默认字号下，首页 `scrollHeight == clientHeight` 且 `scrollWidth == clientWidth`；标题、模式、输入框、发送键、示例入口均在首屏内。
- **FR-9.4** `prefers-reduced-motion: reduce` 时不播放视频，改用封面背景，伙伴浮动/连线/书签动画关闭，玻璃倾斜复位。
- **FR-9.5** 手机软键盘场景（约 430 px 可视高度）下输入框与发送键仍在可视范围内；小于 540 px 时隐藏示例与装饰伙伴，不隐藏表单。
- **FR-9.6** 断点：`<768px` 单列、侧栏变抽屉、Activity 与 Library 全屏浮层、对读单列；`768–1099px` 侧栏 + 主区、Activity 右侧抽屉、对读双列；`≥1100px` 侧栏 + 主区 + 可收起 Activity 三栏。
- **FR-9.7** 手机宽度下顶部栏只显示：菜单、Reading desk 图标+计数、紧凑模式标签、导出、Activity，不换行、不横向溢出。

---

## 4. 技术方案

### 4.1 技术栈与目录

| 层 | 技术 | 说明 |
|---|---|---|
| 语言/运行时 | Python 3.10+（验证 3.14.0）；浏览器原生 HTML/CSS/JS | 无前端构建步骤；pip 固定版本见 `requirements.txt` |
| 后端 | FastAPI 0.162.5、Uvicorn 0.54.0、Pydantic 2.14.4 | JSON `/api/chat` 与 SSE `/api/chat/stream` 复用同一图 |
| 工作流 | LangGraph 1.2.25、langgraph-checkpoint-sqlite 3.1.3 | 条件边、`add_messages`、按 `thread_id` 持久化 |
| 存储 | SQLite（会话 checkpoint + `workspace_threads` + `reading_desks` + 公共限流表） | 单进程、每线程锁串行化修改 |
| 检索 | 本地 JSON + Markdown 段落检索；OpenAlex / Crossref；可选 Tavily | 统一工具注册表 |
| 模型 | 可选 Gemini / OpenAI，JSON 结构化输出，失败回退规则 | 不参与直接写正文 |
| 前端 | `index.html`、`style.css`、`den.css`、`app.js`、`desk.js`、`experience.js`、`assets` | 原生 DOM，文本节点渲染外部内容 |

```text
app/
  main.py            FastAPI 路由、校验、SSE、异常格式、DeskRequest
  runtime.py         LangGraph 运行、线程锁、会话索引、阅读桌、公共限流
  graph.py           图构建、条件边、节点插桩与轨迹
  state.py           ResearchState / ResearchPlan / Problem / Source
  memory.py          成功研究上下文与旧 checkpoint 恢复
  relevance.py       概念归一化、scope、实体与同义词
  topics.py          主题别名、品牌映射、中文搜索词、focus
  literature.py      论文查询、年份、引用编号查询、摘要摘录
  llm.py             Gemini / OpenAI JSON 调用与回退
  public_access.py   公共模式签名 Cookie 隔离
  nodes/             planner / researcher / evaluator / responder / error_handler
  tools/             registry / web_search / doc_retrieval / papers / summarizer
  static/            index.html, CSS, JS, pets SVG, media/, 字体
data/
  mock_web.json      22 条离线网页摘要（9 个主题，含 personal finance）
  docs/              9 篇 318–407 词英文笔记
scripts/
  build_home_media.py  可选：由 meadow.webp 生成首页视频与封面
docs/
  requirements.md    本文档
  architecture.md / writeup.md / demo_script.md / register-prd.md / DESIGN.md
  register-design/   旧版设计参考稿
  design/            本轮实际页面截图
tests/               121 条自动测试 + 3 条需密钥的在线 smoke（默认跳过）
```

### 4.2 LangGraph 工作流

```mermaid
flowchart TD
    Start([新一轮输入]) --> P[planner]
    P -->|invalid| H[error_handler]
    P -->|ambiguous：澄清| H
    P -->|conversation| R[responder]
    P -->|follow_up 且证据足够| R
    P -->|new_research / 需新证据| W[researcher]
    W -->|工具/证据产出可评估| E[evaluator]
    W -->|工具全部失败且还有尝试| W
    W -->|重试用尽| H
    E -->|sufficient| R
    E -->|不足且还有尝试（每次换查询）| W
    E -->|两次额外尝试后仍不足| H
    R --> End([回答 + 引用 + 轨迹写入 checkpoint])
    H --> End
    W -. 统一注册表 .-> T[(web_search / document_retrieval / summarizer / openalex / crossref)]
    End -.-> C[(SQLite checkpointer by thread_id)]
```

- **条件边（Conditional Edges）保留在** `after_planner`、`after_researcher`、`after_evaluator` 三处。
- **重试上限**：Ask 最多 3 次检索尝试（额外 2 次），Papers 每个目录最多 1 次；`GRAPH_RECURSION_LIMIT = 14` 第二道保护。
- **每次重试必须有实际变化**：按 `attempt` 使用不同查询（如 `topic focus evidence`、`topic tradeoffs costs benefits`，带 scope 时围绕细节改写）；Papers 从 OpenAlex 切到 Crossref。
- **单项工具失败**：保留其他工具已收集的证据并加 warning；仅当全部失败且无证据时 `last_research_failed=True`。
- **新轮次重置**：`runtime.turn` 传入 `{"trace": [], "search_mode": ...}`；`planner` 重置 `retry_count / error / warnings / final_answer / sufficient / last_research_failed / reuse_evidence / tool_results / retrieved_sources / citation_lookup / evaluation`。
- **退出时持久化**：`durability="exit"`，一轮完成后写入完整状态；终态消息的 `additional_kwargs` 保存该回答自己的 `sources`、`trace`、`attempted_topic`、`error`。

### 4.3 状态模型

`ResearchState`（TypedDict，只有 `messages` 使用 `Annotated[list[AnyMessage], add_messages]`）：

| 字段 | 含义 |
|---|---|
| `user_input`, `search_mode` | 本轮原始输入（人类消息不改写中文/口语原文）与 Ask/Papers |
| `messages` | `add_messages` 历史（Human/AI，AI 附元数据快照） |
| `current_topic` | 最近一次成功研究的主题（失败轮不更新） |
| `research_topic`, `attempted_topic` | 本轮拟研究/尝试的主题（即使失败也保留在终态消息元数据） |
| `memory` | `{topic, question, sources, since?}` 成功上下文与证据池 |
| `intent` | `new_research / follow_up / ambiguous / conversation / invalid` |
| `research_plan` | `questions`, `tools`, `queries`, `focus`, `needs_both`, `scope`, `since?` |
| `tool_results`, `retrieved_sources` | 按工具收集的候选与合并后的来源 |
| `retry_count` | 已开始的检索尝试数 |
| `error`, `warnings` | 结构化错误（`code`, `message`, 可选 `options`）与警告 |
| `final_answer`, `sufficient`, `reuse_evidence`, `last_research_failed` | 本轮结果与路由状态 |
| `citation_lookup` | 从上次回答快照/来源编号解析出的引用 |
| `evaluation` | Evaluator 诊断：`candidates`, `usable`, `reason`, `scope` |
| `trace` | 节点与工具事件及耗时 |

### 4.4 API 契约（保留并向后兼容扩展）

| 方法与路径 | 请求/响应要点 |
|---|---|
| `POST /api/chat` | `{thread_id, message, search_mode?}` → `{message_id, answer, sources, topic, trace, warnings, error, attempted_topic}` |
| `POST /api/chat/stream` | 同上请求；SSE 事件：`node_start`、`tool_call`、`node_end`、`token`、`done`（`done` 携带完整结果）。非 SSE 错误（422/429/503）仍为统一 JSON 错误格式 |
| `GET /api/history/{thread_id}` | `{thread_id, topic, messages:[{message_id, role, content, ...metadata}], desk}` |
| `GET /api/threads` | 会话列表（`id, title, topic, created_at, updated_at, has_saved`） |
| `PATCH /api/threads/{thread_id}` | `{title}` 1–100 字符，重命名 |
| `DELETE /api/threads/{thread_id}` | 删除 checkpoint、会话索引与阅读桌 |
| `PUT /api/threads/{thread_id}/desk` | `{a, b, position, clips, dimension, note}`；`EvidenceRef={message_id,index,key}`；`dimension ∈ {Measures, Methods, Findings, Limitations}`；引用必须匹配该会话消息快照中的来源，否则 409 |
| `GET /api/graph` | 返回编译后图的 Mermaid 文本 |
| `GET /api/health` | 保持 `{status, mode, search}`（未改变既有形状；前端据此组合状态标签） |

**兼容性扩展说明**：`error` 可包含 `options: [{label, message, mode?}]`；终态消息元数据新增 `attempted_topic`、`limitations`；Evaluator 轨迹新增 `candidates / usable / reason`；DeskRequest 维度新增 `Limitations`。旧客户端忽略未知字段即可。错误码：`validation_error`, `http_404`, `http_405`, `invalid_input`, `clarification_needed`, `no_results`, `tool_failure`, `internal_error`, `rate_limited`, `stale_source`（Desk 409 内部标记）。

### 4.5 工具、数据与离线语料

| 工具 | 注册名 | 输入 → 输出 | 去重/定位 |
|---|---|---|---|
| 网页搜索 | `web_search` | 查询 → `Source[]`；配置 Tavily 时先在线，失败/空结果回退 `mock_web.json` | 来源 `origin=tavily` 时按 URL + 摘录保留不同片段；离线按规范化正文去重 |
| 本地文档 | `document_retrieval` | 查询 → 段落级 `Source[]`；关键词 + 概念命中 + topic/focus 权重 | `reference = 文件名:L起–L止`，`content` 为空格规范化段落 |
| 论文目录 | `openalex`, `crossref` | 查询 + `since` → 论文 `Source[]` | DOI 规范为 `https://doi.org/...`；去重时优先 DOI；过滤撤稿/更正记录/同行评审报告及可见词不重叠的记录 |
| 整理 | `summarizer` | `Source[]` → 去重排序后的 `Source[]` | 默认按 `(url, reference, tool, 摘录)`；失败时保留未整理的原始证据 |

- 离线网页：22 条，覆盖 AI 教育、可再生能源、网络安全、电动车、远程办公、区块链、气候变化、医疗 AI、个人理财；每条含 `title, url, snippet, content, tags`。
- 本地笔记：9 篇，318–407 英文词，围绕 8 个原主题 + personal finance。
- 概念归一化（`app/relevance.py`）把 `children/child/kids/childrens`、`critical thinking/thinking for themselves/thinking independently`、`how much/prices`、`charge/charging`、`budget/budgeting`、`saving/save`、`invest/investing` 等同义表达映射为统一概念；`scope` 移除主题词、品牌实体与问句填充词，仅保留请求细节。
- 品牌检索在 `mock_search` 与 `document_retrieval` 中要求候选文本实际包含品牌名，避免用一般电动车证据回答 Tesla 具体问题。
- 取舍：规则召回对同义表达和语料覆盖敏感；模型改写只扩展查询，不改变证据门槛；两篇论文是否同一来源先比较 DOI/URL，本地文档去掉 `:Lx–Ly` 后比较。

### 4.6 可选模型与联网检索：接入核实

核实时点：2026-12-18。下列“已接入”均指代码中存在真实 HTTP 调用与失败回退，不只是环境变量占位。

| 提供方 | 代码位置与调用 | 访问要求 | 本环境实测 | 回退/披露 |
|---|---|---|---|---|
| OpenAlex | `app/tools/papers.py::search_papers` → `GET https://api.openalex.org/works`，`search, per_page=12, select, filter=from_publication_date` | 无需密钥；匿名限流；需网络；`mailto` 未配置 | **实际联网成功**：`sleep deprivation memory` 返回 12 条、展示 5 条，含作者/期刊/DOI/摘要 | 空结果或请求失败 → 尝试 Crossref |
| Crossref | 同文件 → `GET https://api.crossref.org/works`，`query.bibliographic, rows=12, filter=from-pub-date` | 无需密钥；匿名限流；需网络 | **实际联网成功**：`sleep deprivation memory since 2022` 返回 4 条可用记录 | 两目录均失败 → `tool_failure`，说明在线目录不可用 |
| Tavily | `app/tools/web_search.py::web_search` → `POST https://api.tavily.com/search`，Bearer 鉴权，`max_results, search_depth=basic`，7 s 超时 | 服务端 `TAVILY_API_KEY`，配额/计费 | **未实测（无密钥）**；有模拟成功/401 回退测试 | 无密钥用离线库；有密钥但请求失败/空结果回退离线并在 `warnings` 说明“checked the offline collection instead” |
| OpenAI | `app/llm.py::_openai_text` → `POST https://api.openai.com/v1/chat/completions`，`response_format=json_object`，8 s 超时；用于 Planner 查询改写、论文关键词改写、Responder 排序 | 服务端 `OPENAI_API_KEY`，可选 `OPENAI_MODEL`（默认 `gpt-4o-mini`） | **未实测（无密钥）**；有模拟 JSON 成功/失败测试 | 失败/格式不合法 → 规则继续，warning 说明 “continued in rules mode” |
| Gemini | `app/llm.py::_gemini_text` → `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`，`x-goog-api-key`，`responseMimeType=application/json`；过滤 thought parts；8 s 超时 | 服务端 `GEMINI_API_KEY`（优先于 OpenAI），可选 `GEMINI_MODEL`（默认 `gemini-3.1-flash-lite`，需账号可用的 JSON 模型） | **未实测（无密钥）**；有解析测试 | 同 OpenAI 回退规则；默认模型标识需按实际账号可用模型确认 |

说明：

- 模型只负责理解与表达辅助（改写/排序），搜索工具负责取回证据；配置模型密钥**不会**增加离线资料覆盖面，状态标签会把两类能力分开显示。
- 托管部署时密钥只放在服务端环境变量（Render 的 `GEMINI_API_KEY` / `TAVILY_API_KEY` 等），访客无需填写站长密钥；`.env` 被 `.gitignore` 忽略，`.env.example` 中为空值；`Settings` 中密钥字段 `repr=False`，健康检查与日志不输出密钥。
- 401 的 Gemini/OpenAI/Tavily 密钥在当前环境无法验证真伪与额度；需要在有密钥的机器运行 `RESEARCH_LIVE_TESTS=1 pytest -q -rs tests/test_live_providers.py`。

### 4.7 持久化、会话隔离与并发

- SQLite 单文件（默认 `data/state.db`，可用 `RESEARCH_STATE_DB` 覆盖）；`SqliteSaver` 保存图 checkpoint；附加表：`workspace_threads`（会话标题/主题/时间）、`reading_desks`（每会话一份 JSON）、`public_turn_usage`（限流）。
- 进程内 64 个线程锁按 `hash(thread) % 64` 串行化同一会话的 chat/rename/delete/desk 写入；单 worker 部署。
- Public 模式：签名 `__Host-research-desk` Cookie（`RESEARCH_SESSION_SECRET ≥ 32` 字符）给每个浏览器独立命名空间；默认每浏览器 10 分钟 5 轮、全站每 UTC 日 20 轮；`render.yaml` 使用临时盘，重启/重新部署可能清空在线会话。持久化在线历史需要挂载磁盘并把 `RESEARCH_STATE_DB` 指向该磁盘。
- 安全：外部文本只经 DOM 文本节点渲染，链接经 `safeURL` 限制 `http/https`；Markdown 解析器只识别粗体、标题、列表与 `[n]` 引用，不执行 HTML。访客输入限 2000 字符，线程 ID 正则限制 1–64 个字母数字/`-`/`_`。

### 4.8 浏览器端模块职责

| 文件 | 职责 |
|---|---|
| `app.js` | 模式状态与双标签、API/SSE、错误分类、草稿保留、消息渲染、引用跳转、Activity、会话 CRUD、导出、主题 |
| `desk.js` | 来源快照引用、阅读器、四维摘录选择、A/B 桌、保存/恢复、Library、Preferences、伙伴事件（书签/壁虎/小蚕） |
| `experience.js` | 玻璃倾斜、上下文指针、首页视频与减少动态、输入聚焦倾听、伙伴阻尼拖拽/方向键、30 秒久读休息 |
| `den.css` | 首页视频布局、断点、workspace 视觉、阅读桌/对读、伙伴、错误/澄清卡、reduced-motion |
| `scripts/build_home_media.py` | 可选素材生成：Pillow 合成 192 帧（云、光晕、摇曳前景、飞鸟、种子）+ imageio-ffmpeg 编码 H.264；不参与运行时 |

---

## 5. 视觉、动效与伙伴设计

### 5.1 视觉方向

- **关键词**：研究手账 / 手绘笔触 / 墨蓝与暖纸 / 克制的液态玻璃。
- **首页**：全屏视频花海与深蓝天空；左侧编辑式大标题（白色无衬线 + 暖黄色手写斜体 “researching” 与手绘双下划线）；右侧便利贴与五种原创小动物从草地探出；底部三条短承诺。液态玻璃只用于顶部导航胶囊、模式切换与输入框，输入框有轻微跟随高光与倾斜；标题和说明保持高对比实色文字与深色渐变压底。
- **工作区**：暖纸底（`#fbfaf6`）、墨蓝强调色（`--accent: #1d4fae`）、衬线回答标题、细分隔线；来源卡片是带编号的文献条目；对读用蓝 A / 琥珀 B 两栏；“澄清”使用中性描边卡片，红色只留给真正的失败。
- **暗色**：`data-theme=dark` 保持同一结构，正文与强调色对比度经 token 调整。
- **对比度**：正文/标题使用不透明墨色；首页文字位于 `rgba` 深蓝压暗层上并带文字阴影；错误、警告、对读缺失态均有文字标签，不单靠颜色。未在本文档中声称对全部 token 做过自动化对比度审计（见 §8 缺口）。

### 5.2 配色与排版 token（摘要）

| 角色 | 亮色 | 暗色 | 用途 |
|---|---|---|---|
| 页面底 | `#fbfaf6` | `#171622` | 工作区底 |
| 侧栏 | `#f1efe8` | `#1c1a2a` | 会话导航 |
| 正文 | `#25223a` | `#f4f1ff` | 正文与标题 |
| 次文 | `#625e72` | `#bcb6cc` | 元数据、说明 |
| 强调 | `#1d4fae` / `#173f8f` | `#a9c6ff` / `#cbdcff` | 引用、选中、链接 |
| 来源 A / B | `#285ec6` / `#d69b39` | 同左 | 对读栏、按钮、连线 |
| 危险 | `#9d3a3b` / `#fcf0ed` | `#ffb4a1` / `#3e272e` | 真正失败 |

字体：界面 Inter（本地 `inter-latin.woff2`，回退系统无衬线/中文字体）；首页标题与工作区回答标题 Georgia / 系统衬线；代码/坐标用 `ui-monospace`。文字均为真实 DOM 文本，可选可复制。

### 5.3 首页布局线框

```text
桌面（≥1100，1440×900 基准）                         手机（<768，390×844 基准）
┌──────────────────────────────────────────────┐      ┌──────────────────────────┐
│ [logo] Paper Den              [Library|Prefs]│      │ [logo]     [Library|Prefs]│
│                                              │      │ [eyebrow]                │
│  ✳ EYEBROW                                   │      │ What are you             │
│  What are you                                │      │ researching?             │
│  researching?（手写下划线）                   │      │ Ask in your own words…   │
│  Ask in your own words…                      │      │ [Ask | Papers] [Rules…]  │
│  [Ask|Papers] [Rules answers · Offline search]│      │ [ Ask a question…   (↑)] │
│  [ Ask a research question…            (↑) ] │      │ [EV][AI edu][Cyber][…]   │
│  TRY ONE: [EV] [AI edu] [Cyber] [Shade ↗]    │      │                          │
│                         [便利贴]  🐦🦎🐶🐛🐟    │      │        (meadow)  🐦🦎🐶  │
│  • Grounded answers • Numbered sources …     │      │                          │
└──────────────────────────────────────────────┘      └──────────────────────────┘
```

| 视口 | 实测结果（本轮 Chrome） |
|---|---|
| 1440×900 桌面 | 首屏无横向/纵向溢出；视频播放；主内容 y=209–736，伙伴区 y=548–812，底部说明可见 |
| 1366×768 | 首屏无溢出；主内容 y=154–655 |
| 820×1180 平板 | 首屏无溢出；内容左对齐，便利贴隐藏，伙伴缩为 5 只小图 |
| 390×844 手机 | 首屏无溢出；视频播放；主内容结束于 y≈531，伙伴在底部草地 y≈752–836 |
| 375×667 短手机 | 首屏无溢出；隐藏导语与部分伙伴，主要控件全部可见 |
| 390×430 键盘近似 | 隐藏示例、伙伴、导语；输入框 y=254–312、发送键在 430 高度内 |

### 5.4 关键组件状态

- **输入框**：占位 → 聚焦（白色描边 + 暖黄外圈，狗倾听）→ 输入（保持安静，自适应高度至 148 px）→ 发送中（按钮变停止方块，输入禁用）→ 完成/失败后恢复并聚焦；失败时原问题回到输入框。
- **模式**：`Ask` / `Papers` 互斥；选中白底（首页）或浅蓝底（工作区）；标签随 `mobile` 断点与健康检查结果更新。
- **澄清卡片**：中性描边 + 左侧强调线 + 对话图标；“One quick question” + 三个可点药丸按钮 + “Edit question”。
- **错误卡**：红色浅底 + 警告图标；正文 + Try again / Edit question；Ask 资料不足额外提供 “Search papers online”。
- **澄清/回答/来源** 全部为真实 DOM 文本；来源标题长时换行；`Use as A/B` 选中态固定蓝/琥珀，方便跨卡片识别。
- **对读**：选中维度按钮填色；缺失块斜体 + 浅色引用条；桌面绿色虚线从小蚕结点连到两侧同一维度块；切换维度时重新绘制并自动保存。
- **伙伴**：Dock 平时在右下；生成中/有书签时显示消息与书签；Activity 打开时桌面隐藏 Dock 避免遮挡；久读休息时降低透明度并隐藏书签；Preferences 可更换。

### 5.5 动效与可访问性边界

- 常规控件过渡 180–280 ms；玻璃倾斜为阻尼弹簧；伙伴拖拽以 0.24 系数逐帧逼近目标；小蚕虚线 0.9 s 描边；书签滑入 0.46 s。
- `prefers-reduced-motion: reduce`：视频不显示（封面替代）、伙伴浮动/连线/书签/爱心动画禁用、拖拽与停靠改为即时、玻璃倾斜复位、页面平滑滚动改为自动；原有 `style.css` 中全局动效降为 0.01 ms。
- 键盘：原生 `<dialog>` 焦点陷阱与 Esc 关闭；所有主要操作是 `<button>`/`<a>`/`<summary>`；伙伴拖动手柄支持方向键；对读维度是按钮组；输入 `Enter` 提交、`Shift+Enter` 换行、输入法组合期间不提交。
- 指针：文本输入/选中不显示自定义准星；正文使用系统 I 形光标；触屏隐藏跟随光晕。
- 手机：来源区/阅读桌按钮至少 44 px 高；正文内引用 `[n]` 视觉 28×26 px 并用伪元素扩大点击区，避免 44 px 方块撑高行距；Activity 与 Library 以全屏可滚浮层呈现。

---

## 6. 非功能需求

| 类别 | 要求 | 现状 |
|---|---|---|
| 启动 | Windows 双击 `start.bat` 自动建/复用 `.venv`、安装固定依赖、启动并打开浏览器；macOS/Linux 有等价虚拟环境命令；无密钥可演示 | 脚本与命令保留；本环境用 `py -3.14 -m venv` 与 `.venv/Scripts/python.exe -m uvicorn ...` 实测；`start.bat` 未实际双击走完（会打开浏览器并阻塞） |
| 数据 | 默认 SQLite `data/state.db`；`.env`、`*.db`、`.venv`、缓存不入库 | `.gitignore` 已覆盖；仓库内无 `.env` 与数据库 |
| 性能 | 离线规则回答近实时（本地观察 < 1 s）；OpenAlex 查询约 1.6 s、Crossref 约 4.4 s（本环境公网）；视频 8 s/353 KB | 实测；未做大规模语料或并发压测 |
| 可靠 | 单工具失败保留其余证据；资料不足最多 2 次额外尝试且查询变化；服务异常统一错误 JSON | 自动测试覆盖 |
| 兼容 | 现代 Chrome/Edge；原生 dialog、`color-mix`、`:has`、`backdrop-filter`、`dvh` | 仅在 Windows Chrome（Playwright 无头）实测；Firefox/Safari 未实测；`color-mix`/`:has` 在较旧浏览器会退化或缺失 |
| 安全 | 密钥只在服务端；公共模式 Cookie 隔离与限流；渲染外部文本不经 `innerHTML`；URL 仅 http/https | 代码与测试核对；未做正式渗透测试 |
| 可访问性 | 键盘主流程、可见焦点、语义标签、`aria-live` 公告、减少动态、正文对比度 AA 目标 | 关键路径已实现；未做完整屏幕阅读器/对比度自动化审计 |
| 语言 | 界面与主要离线语料为英文；离线检索支持部分中文关键词与简单中文问句映射 | 中文回答能力有限，Papers 支持部分中文关键词 |

---

## 7. 实施计划与优先级

### 7.1 已完成（本轮）

| 阶段 | 内容 | 交付 |
|---|---|---|
| P0 研究可信 | 财富目标澄清与三选项；儿童思考同义/拼写/所有格归一化与范围边界；Tesla 品牌澄清、品牌过滤与离线缺口；尝试主题/成功主题分离；Evaluator 候选/可用/原因；直接回答与局限段落；Papers 元数据与“仅书目”标记 | 后端模块 + 回归测试 |
| P0 主流程 | 来源卡片 A/B 按钮、四维对读（+Limitations）、缺失证据、同文档不同段落拒绝、保存/恢复、Library Saved reading、Preferences、导出编号 | `desk.js`/`app.js`/`den.css` / API |
| P0 首页 | 全屏视频 + 封面 + 减少动态回退；三档响应式；首屏不滚动；双状态标签 | 视频/封面、HTML/CSS、截图 |
| P1 故障体验 | 503/网络/流式/限流/澄清/资料不足区分；草稿保留；“Try again/Edit question”；停止状态；澄清卡片中性化 | 前端错误系统 + 浏览器实测 |
| P1 伙伴 | 狗倾听、喜鹊真实书签（可点开来源）、壁虎停靠/跟随选区、小蚕同维度连线、久读休息、拖拽阻尼、三种模式 | `desk.js`/`experience.js`/CSS |
| P2 文档与验证 | 本文档、README/architecture/writeup/demo 更新、设计截图、121 条测试与实测记录 | `docs/` |

### 7.2 后续迭代（按建议顺序）

| 优先级 | 建议 | 原因 |
|---|---|---|
| P0 | 在真实 iOS Safari / Android Chrome 上验证软键盘、`dialog`、`backdrop-filter`、视频自动播放与触控选区 | 目前只有桌面 Chrome 的移动视口仿真 |
| P0 | 用真实密钥跑 `RESEARCH_LIVE_TESTS=1`，确认 Gemini 默认模型可用、Tavily 与 OpenAI 配额/超时；必要时更新默认模型 | 避免部署时才发现模型标识或额度不可用 |
| P1 | 把 A/B 桌面选择升级为可选的拖拽入桌（带吸附与键盘等价），保留现有按钮 | 增强手账感，但不得成为唯一入口 |
| P1 | 对读摘录改为后端按四维抽取并逐字校验（或提供本地文档更多上下文），降低“当前摘录未提供”比例 | 现在摘录仅来自被引句子/摘要，部分真实存在的细节未进入对读 |
| P1 | 混合检索（BM25/嵌入）与评测集，量化同义问法、中英混合召回 | 规则召回可解释但覆盖有限 |
| P1 | 无障碍与对比度自动审计（axe + 暗色/亮色截图），补全屏幕阅读器实测 | 当前为人工与结构核对 |
| P2 | 公共部署实测、持久磁盘、每人会话清理策略与额度提示更细 | `render.yaml` 仅提供配置，未在本环境部署 |
| P2 | PDF 上传/全文定位、账户与跨设备同步 | 明确超出当前范围 |

---

## 8. 验收标准与实测结果

### 8.1 自动测试

```sh
.venv/Scripts/python.exe -m pytest -q
# 121 passed, 3 skipped（3 条为需要 RESEARCH_LIVE_TESTS=1 且配置密钥的在线 smoke）
```

覆盖：`tests/test_workflow.py`（路由、重试、持久化、工具失败、模型回退、比较）、`test_conversation_regressions.py`（本次问题与同义改写、连续失败、活动指标）、`test_papers.py`（在线目录解析、回退、离线品牌、个人理财过滤）、`test_tools.py`（主题语料、文档定位、Tavily 回退）、`test_reading_desk.py`（会话归属、维度、同文档拒绝）、`test_api.py`（聊天/SSE/澄清选项/错误形状/503 隐藏堆栈）、`test_frontend_contract.py`（本地视频、状态标签、错误文案、伙伴事件接线）、`test_gemini.py`、`test_live_providers.py`、`test_public_access.py`。

### 8.2 验收条目

| ID | 操作与预期 | 证据 | 状态 |
|---|---|---|---|
| AC-01 | 1440×900、1366×768、820×1180、390×844、375×667 打开首页：视频铺满并播放，标题/模式/输入/发送/示例全在首屏，`scrollHeight=clientHeight`、`scrollWidth=clientWidth` | Playwright 指标（§5.3）；`test_frontend_contract.py` | 通过 |
| AC-02 | 开启减少动态后刷新首页：视频暂停且不显示，封面背景可见；伙伴/连线/书签不播放动画 | Playwright `reduced_motion=reduce`：`display:none, paused=true`，背景为 `den-home-poster.webp` | 通过 |
| AC-03 | 首页输入草稿，切 Papers 再切回 Ask：草稿不丢；标签分别显示 `Rules answers · Online paper search` / `Rules answers · Offline search` | Playwright 实测；`test_frontend_contract.py` | 通过 |
| AC-04 | 手机 390×844 问 `how to be rich`：出现中性澄清卡与三个选项，无来源；原问题回到输入框；选 “Research on wealth accumulation” 后得到带 2 个真实来源的回答 | 连续验收脚本步骤 2–3；`docs/design/answer-mobile.png` | 通过 |
| AC-05 | 问 AI 教育风险后问 11 种“儿童思考”改写：均识别为 AI in education 追问，回答含具体研究、指标边界与 “cannot establish”；`Will AI change children's critical thinking?` 单独提问也识别 | `test_children_thinking_paraphrases_keep_the_specific_question_and_limits` 等参数化用例与独立提问用例；Playwright 截图 | 通过 |
| AC-06 | 问电动车后输入 `Tesla brand`：澄清 models/prices/charging，无来源、不重复优点、上一主题仍为 electric vehicles；`Tesla models` 只引用 Tesla 来源；`Tesla charging` 与价格题离线报资料缺口而非 Model 3 冒充 | `test_bare_brand_asks…`、`test_brand_follow_up…`、`test_vehicle_price_questions…`、`test_api` | 通过 |
| AC-07 | 连续问 3 个无资料问题后追问原主题：历史保留 3 个 `attempted_topic`，主题与证据池仍是成功主题，追问成功 | `test_failed_attempts_are_kept_separately…` | 通过 |
| AC-08 | 不相关候选 ≥4 时：Evaluator 记录 `candidates / usable=0 / candidates_irrelevant`，回答说明“找到 N 个候选但未覆盖细节”，不引用 | 自动测试；Activity 截图显示候选 8 / 可用 3 的正例 | 通过 |
| AC-09 | 点回答 `[n]` 或喜鹊书签：打开对应来源阅读器，显示摘录/书目/位置；壁虎停在引用句旁；选句后壁虎移到选区且文字仍可选中复制 | 手机连续验收步骤 3–4；`docs/design/reader-mobile.png`；`test_frontend_contract.py` | 通过 |
| AC-10 | 从真实结果选两篇为 A/B：对读四个维度可切换、各侧摘录不串；缺失显示 “Not reported in the available excerpt.”；桌面出现小蚕连线；手机单列 | 桌面/手机脚本；`test_reading_desk` 契约 | 通过 |
| AC-11 | 选同一篇或同一文档另一段为 A/B 被拒绝（409）；维度非法 422；保存后刷新恢复 A/B、维度、摘录、note 与来源 | `test_desk_accepts_limitations…`；手机连续验收步骤 5、7（Findings + note + Saved excerpt 恢复） | 通过 |
| AC-12 | 导出 Markdown：回答内 `[1][2][3]` 与 `## Sources` 的 1/2/3 一一对应；阅读桌与下次问题包含在导出中 | 桌面 Playwright 下载实测：`cited [1,2,3] == source list [1,2,3]`，3775 字节 | 通过 |
| AC-13 | 模拟 503 HTML、断网、坏 SSE：分别显示“服务暂不可用 / 连接中断 / 流已中断”，不显示 `Unexpected token` 或堆栈，草稿回到输入框，Try again 后成功；资料不足错误保留草稿并可继续 | Playwright 路由拦截三场景；连续验收步骤 6 | 通过 |
| AC-14 | 生成中点击停止：按钮恢复、结果标 “LIVE VIEWING STOPPED”、Activity 状态 Stopped、可立即继续提问 | Playwright 延迟 fetch 实测 | 通过 |
| AC-15 | 伙伴模式 Team / Solo / Hidden 记住选择；Hidden 不显示伙伴/书签但来源卡片与 Reading desk 仍可用；久读 30 秒进入 resting，活动后恢复 | Preferences/Playwright；久读与 pointermove 唤醒复测（§9） | 通过 |
| AC-16 | Library 列会话并显示 Saved reading（维度、A/B 数、摘录数、下次问题），可打开/重命名/删除 | Playwright Library 截图；API 测试 | 通过 |
| AC-17 | 在线论文：OpenAlex 成功返回真实记录；Crossref 在 2022 后过滤成功；两者不可达时 `tool_failure` 后可在同会话恢复 | 实网查询 2026-12-18；`test_papers.py` | 通过（OpenAlex/Crossref 实测；供应商故障为模拟） |
| AC-18 | 刷新与同一数据库重启后，消息、引用、轨迹、阅读桌恢复 | 自动测试（双 runtime）；Playwright 刷新；实际 Uvicorn 启停 + 同库浏览器恢复（§9） | 通过 |
| AC-19 | 口令式与口语化中文示例：`电动车有什么好处？`、`它们的缺点呢？`、`华语可以吗` 保持既有测试通过 | `test_papers.py`、`test_conversation_regressions.py` | 通过 |

### 8.3 最终连续验收路径（手机 390×844，Chrome 触摸/移动仿真）

| 步骤 | 操作 | 实际结果 |
|---|---|---|
| 1 | 打开首页 | 视频播放（1280×720），`field 844/844/390/390`，标签 `Rules · Offline search` |
| 2 | 输入 `how to be rich` | 中性澄清卡，3 个选项，草稿保留 |
| 3 | 点 “Research on wealth accumulation” | 得到带 **In short / Key Findings / 证据边界 / Sources** 的回答，2 个来源；喜鹊出现 2 枚书签且可见 |
| 4 | 点书签 1 → 保存摘录 | 阅读器打开 U.S. CFPB；壁虎在摘录左缘；`Save excerpt` 变 `Saved to desk ✓` |
| 5 | 来源卡片选 A/B → 切 Findings → 填写并保存下次问题 | 对读单列；Findings 两侧均显示各自摘录；下次问题 `Compare the evidence on long-term investing next.` 保存 |
| 6 | 输入 `How much is a Tesla?` | 报“找到 1 个候选但未覆盖该细节”，草稿保留；随后问 AI 教育风险成功（4 个来源），上下文可继续 |
| 7 | 刷新页面并重开 Reading desk | 工作区、4 条用户消息、4 张回答卡、A/B 徽标 2 全部恢复；对读恢复为 Findings、下次问题、已保存摘录、两侧摘录非空；`document.scrollWidth=390` |
| 结果 | 控制台未捕获错误 0；失败请求 0；横向溢出 0；手机端伙伴收为输入框上方的紧凑胶囊（书签 44 px 高，点击可开原文） | 通过 |

### 8.4 尚不能声称已验证的部分

- 未在真实手机（iOS Safari、Android Chrome）与真实软键盘上测试；仅有 390×844/430 Chrome 移动仿真。
- 未接真实 OpenAI、Gemini、Tavily 密钥；只验证了接入代码、JSON 结构处理、失败回退与模拟响应。Gemini 默认模型 `gemini-3.1-flash-lite` 需用实际账号确认。
- 未实际部署到 Render，也未验证 Public 模式在真实 HTTPS 域名后的 Cookie、限流与临时盘重启丢失行为（仅单测）。
- 未在 Firefox、Safari 桌面或 200% 浏览器缩放下逐页走查；未使用屏幕阅读器逐流程测试。
- `start.bat` 未通过双击完整执行（会安装依赖、启动服务并打开默认浏览器）；其调用的 launcher/uvicorn 已实测。
- `/example` 独立树荫示例与旧版 `register.html` 保持原样，本轮未修改其视觉或重新验收。

---

## 9. 验证环境与实跑记录

- **环境**：Windows 11（Git Bash），Python 3.14.0，Chrome（Playwright 无头驱动 `C:\Program Files\Google\Chrome\Application\chrome.exe`）；项目目录无 `.git`（不是 Git 仓库）。未配置 `OPENAI_API_KEY`、`GEMINI_API_KEY`、`TAVILY_API_KEY`，仓库无 `.env`。
- **工作目录**：`py -3.14 -m venv .venv`，`pip install -r requirements.txt` 成功；`pytest -q`：**121 passed, 3 skipped**（3 条为 opt-in 在线 provider smoke；LangSmith 弃用警告 13 条，不影响结果）。
- **干净目录复测**：将项目复制到系统临时目录（排除 `.venv`、`.env`、`*.db`、缓存与截图临时文件；91 个文件、约 7.8 MB），在全新 `.venv` 中重新安装 `requirements.txt`，`pytest -q` 同样 **121 passed, 3 skipped**。从该目录启动 Uvicorn（端口 8013）后实测：`/api/health` 200；`/api/graph` 含五个节点；`/api/chat` 对 `how to be rich` 返回三选项澄清；SSE 事件类型齐全（`node_start / tool_call / node_end / token / done`）；儿童思考追问返回带 `cannot establish` 的局限段；视频与封面均为 200 且 MIME 正确；Chrome 1440×900 与 390×844 首屏无溢出、视频播放、澄清→选项→来源→书签/壁虎流程通过，控制台错误 0、失败请求 0。
- **重启恢复实测**：在 `.tmp-final.db` 上保存一个含两轮 AI 教育研究、A/B、Limitations 维度与待查问题的会话；停止 Uvicorn 后用同一数据库重新启动并带着原浏览器存储状态打开：localStorage 线程 ID 一致，2 张回答卡、对读 A/B 徽标 2、Limitations 维度、待查问题、两侧局限摘录、4 个 Activity 节点与“候选 8 / 可用 3”均恢复，页面错误 0。
- **伙伴久读实测**：回答完成后静置 30 秒，主导航 Dock 进入 `resting`（消息透明度 0、帮手隐藏）；移动指针后恢复（`resting` 移除）。
- **在线检索失败与模型失败**：在线目录失败/回退由 `test_papers.py`（OpenAlex 超时→Crossref、双目录不可达后恢复）模拟；模型失败回退由 `test_workflow.py::test_openai_failure_falls_back_to_same_graph`、`test_gemini.py` 模拟；浏览器 503 HTML / 断网 / 坏 SSE 由 Playwright 路由拦截实测。未用真实付费密钥调用。
- **实网目录**：OpenAlex 1.67 s 返回 5 条展示记录（12 候选）；Crossref 4.43 s 返回 4 条 2022 年后记录。
- **未提交/推送 GitHub**；按要求，推送前需单独取得同意（当前目录也无远程仓库）。临时验证数据库、截图草稿与干净目录副本均已清理，仅保留 `docs/design/` 中的正式设计截图。

---

## 10. 交付清单与运行

### 10.1 运行

```powershell
# Windows 一键：双击 start.bat；或手动
py -3.14 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m app.launcher
```

```sh
# macOS / Linux
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m app.launcher
```

可选环境变量见 `.env.example`：`GEMINI_API_KEY`、`GEMINI_MODEL`、`OPENAI_API_KEY`、`OPENAI_MODEL`、`TAVILY_API_KEY`、`RESEARCH_STATE_DB`、`RESEARCH_DOCS_DIR`、`RESEARCH_MOCK_FILE`、公共模式四项。所有密钥只放服务端环境或本地被忽略的 `.env`。

### 10.2 演示脚本（约 4 分钟）

1. **首页与状态**：打开首页看全屏循环视频；指出模式标签同时写回答生成与检索方式；切 Papers 再切回，草稿还在。
2. **财富目标 → 澄清 → 选择**：问 `how to be rich`，展示三个方向；选 “Research on wealth accumulation”，指出 In short / Key Findings / 证据边界 / Sources 与喜鹊书签。
3. **儿童思考追问与边界**：新研究问 “What are the risks of AI in education?”，追问 “Will this affect how children thinking?”；打开引用 [1] 看壁虎停在原文旁与研究边界。
4. **对读与保存**：把两篇来源设为 A/B；切 Measures / Methods / Findings / Limitations；指出小蚕连线与缺失文案；保存下次问题；刷新并重开 Reading desk。
5. **失败与继续**：问 “How much is a Tesla?”（或 `Tesla brand` 触发澄清）；展示草稿保留与 Try again/选项；再追问原主题仍有效。
6. **Activity 与导出**：展开 Activity 看候选 8 / 可用 3、实际查询与命中数；导出 Markdown 或复制回答；打开 Preferences 切主题/伙伴模式。
7. **可选在线**：在 Papers 问 “How does sleep deprivation affect memory?”，实网查 OpenAlex；或开启 `RESEARCH_LIVE_TESTS=1` 验证已配置密钥。

### 10.3 本轮主要新增/修改文件

- 后端：`app/nodes/planner.py`、`researcher.py`（未改逻辑，保留）、`evaluator.py`、`responder.py`、`error_handler.py`、`app/state.py`、`app/graph.py`、`app/runtime.py`、`app/relevance.py`、`app/topics.py`、`app/literature.py`、`app/tools/web_search.py`、`app/tools/doc_retrieval.py`、`app/main.py`、`app/launcher.py`、`start.bat`。
- 数据：`data/mock_web.json`（+2 理财条目）、`data/docs/personal-finance.md`（新增）。
- 前端：`app/static/index.html`、`style.css`（未改）、`den.css`（重写）、`app.js`、`desk.js`、`experience.js`；新增 `app/static/media/den-home-loop.mp4`、`den-home-poster.webp`。
- 脚本：`scripts/build_home_media.py`。
- 文档：`docs/requirements.md`（新增，本文档）、`docs/design/*.png`（新增截图）；更新 `README.md`、`docs/architecture.md`、`docs/writeup.md`、`docs/demo_script.md`、`docs/register-prd.md`（历史稿标记）。
- 测试：`tests/test_conversation_regressions.py`、`tests/test_papers.py`、`tests/test_reading_desk.py`、`tests/test_api.py`、`tests/test_frontend_contract.py`（新增）。
