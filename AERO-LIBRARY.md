# Paper Den · 云上图书馆

## Windows 快速开始

1. 如果旧版正在运行，先在它的命令行窗口按 Ctrl+C 停止。要保留旧收藏，先从旧版 Library 导出 JSON。
2. 完整解压 v4 ZIP 到新文件夹。安装 Python 3.12，首次运行需要联网安装依赖。
3. 双击 start-library.bat 直接进入图书馆。普通 start.bat 仍打开原首页。默认地址为 http://127.0.0.1:8000/#/library 。
4. 选择 List → Import JSON 恢复收藏。也可以在 Find papers 里搜一篇论文，按 Save，再点 Library。每个项目目录有自己的本地数据库。

## Controls

- Guided takes you to the shelves, desk, source map and window. Click a book cover to open a saved paper. Up to 18 saved covers fit on one page. Decorative spines open the shelf.
- Explore supports drag to look, WASD, arrow keys and touch controls. Escape closes a panel or leaves exploration. List retains collection and backup tools. If 3D fails, the list remains available.
- Notebook edits the same SQLite notes as the paper sheet. Insert a citation and save before opening the source map. Links use shared collections, tags or matching citation text in notes. Unsubmitted drafts live only in memory.
- The left monitor opens Research. The right opens Compare. AI is optional. Choose 1–4 saved papers, enter an OpenAI Chat Completions or Gemini generateContent model ID and its corresponding API key. Submitting sends the question, titles and abstracts to that provider and can incur charges. The local endpoint accepts same-origin loopback requests only. It does not store the key or forward notes. Verify any model output against the original sources.
- Atmosphere offers five quality settings and three lighting choices. Auto lighting picks daylight or dusk on entry. The window offers optional synthesized wind and a 25-minute focus timer. Leaving 3D stops the timer and sound.
- WebGL renders the room using local Three.js r160, an original GLB chair, a generated light probe, procedural sky and water. High and Ultra enable screen-space transmission. On compatible Chromium browsers, the navigation controls use SVG displacement of the backdrop. Other browsers use CSS blur. These are optical approximations.

## Attribution

Three.js r160 and its GLTFLoader and BufferGeometryUtils addons are distributed under the MIT license in app/static/v4/three.LICENSE.txt. The addons were adapted to load locally as classic scripts. No build step or CDN is needed for the scene.
