# Paper Den · 环廊图书馆

## 快速开始

1. 在现有项目目录运行 Paper Den。Windows 用户可以双击 `start-library.bat`，或在主站点击「图书馆」进入 [三层环廊](http://127.0.0.1:8000/#/library)。
2. 点入口左侧的封面可以阅读最近收藏的六篇论文。点主站顶部的「我的书架」可查看全部收藏，点馆内「资料库」可管理分组和导入导出 JSON。
3. 主站检索结果、论文详情和对读页都能直接进入馆内。切换页面会保留当前馆内位置。笔记和对读需要点击保存，刷新前请先保存草稿。
4. 按 F 开关鼠标环顾，按 Esc 释放鼠标。WASD 行走，M 打开导览，R 打开研究台。手机用摇杆行走、滑动转向。可在「全馆导览」中调节画质或前往经典馆。
5. 仅需查资料时可直接打开 [纯阅读模式](http://127.0.0.1:8000/v7/?read)，跳过 3D 加载。各入口共用当前服务的数据库。不同项目目录间迁移资料时，请先在原服务导出 JSON。

## Classic atrium controls

Open [the classic atrium](http://127.0.0.1:8000/#/library/classic) for the earlier single-room experience.

- Guided takes you to the shelves, desk, source map and window. Click a book cover to open a saved paper. Up to 18 saved covers fit on one page. Decorative spines open the shelf.
- Explore supports drag to look, WASD, arrow keys and touch controls. Escape closes a panel or leaves exploration. List retains collection and backup tools. If 3D fails, the list remains available.
- Notebook edits the same SQLite notes as the paper sheet. Insert a citation and save before opening the source map. Links use shared collections, tags or matching citation text in notes. Unsubmitted drafts live only in memory.
- The left monitor opens Research. The right opens Compare. AI is optional. Choose 1–4 saved papers, enter an OpenAI Chat Completions or Gemini generateContent model ID and its corresponding API key. Submitting sends the question, titles and abstracts to that provider and can incur charges. The local endpoint accepts same-origin loopback requests only. It does not store the key or forward notes. Verify any model output against the original sources.
- Atmosphere offers five quality settings and three lighting choices. Auto lighting picks daylight or dusk on entry. The window offers optional synthesized wind and a 25-minute focus timer. Leaving 3D stops the timer and sound.
- WebGL renders the room using local Three.js r160, an original GLB chair, a generated light probe, procedural sky and water. High and Ultra enable screen-space transmission. On compatible Chromium browsers, the navigation controls use SVG displacement of the backdrop. Other browsers use CSS blur. These are optical approximations.

## Attribution

Three.js r160 and its GLTFLoader and BufferGeometryUtils addons are distributed under the MIT license in app/static/v4/three.LICENSE.txt. The addons were adapted to load locally as classic scripts. No build step or CDN is needed for the scene.
