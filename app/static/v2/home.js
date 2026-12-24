/* Paper Den v2 home: 3D field volumes (Orbit / Shelf / Grid), Focus, search dropdown, mini book, My Shelf. */
(function () {
  "use strict";
  const PD = window.PD;
  const { $, $$, esc, t } = PD;

  const VOLUMES = [
    {
      id: "ai-learning", cat: "ai", num: "01", tilt: -11, cover: "#1f3fb0", spine: "#142c80", endpaper: "#f4f1ea", text: "#f4f1ea", ink: "#101c46", accent: "#f4f1ea",
      title: { en: "AI & Learning", zh: "AI 与学习" },
      desc: { en: "Tutoring, feedback, critical thinking and what actually changes when AI enters a classroom.", zh: "当 AI 走进课堂，辅导、反馈、批判性思维和学习方式究竟发生了什么变化。" },
      prompts: {
        en: ["How does AI tutoring affect students' critical thinking?", "What are the effects of generative AI on student learning?", "How does AI feedback affect students' writing?"],
        zh: ["AI 辅导如何影响学生的批判性思维？", "生成式人工智能对学生学习有什么影响？", "AI 反馈如何影响学生的写作？"],
      },
    },
    {
      id: "games-growth", cat: "society", num: "02", tilt: 10, cover: "#f26b1d", spine: "#b94e10", endpaper: "#141414", text: "#141414", ink: "#141414", accent: "#fbf3e4",
      title: { en: "Games & Growth", zh: "游戏与增长" },
      desc: { en: "From esports to streaming: how game economies, audiences and creator platforms grow.", zh: "从电竞到直播：游戏产业、受众与创作者平台是如何增长的。" },
      prompts: {
        en: ["How does the video game industry affect economic growth?", "What drives growth in the esports market?", "How do live streamers build audience growth?"],
        zh: ["电子游戏产业如何影响经济增长？", "电竞市场的增长由什么驱动？", "游戏主播如何实现受众增长？"],
      },
    },
    {
      id: "wealth-family", cat: "economy", num: "03", tilt: -8, cover: "#1f4a3a", spine: "#143327", endpaper: "#efe6d4", text: "#f4f1ea", ink: "#efe6d4", accent: "#f2b247",
      title: { en: "Wealth & Households", zh: "财富与家庭" },
      desc: { en: "Saving, income, financial literacy and the patient work of building household wealth.", zh: "储蓄、收入、金融素养，以及家庭财富积累这场需要耐心的长期功课。" },
      prompts: {
        en: ["What helps households build wealth over time?", "How does financial literacy affect saving behavior?", "What is the relationship between income and wealth accumulation?"],
        zh: ["家庭如何随时间积累财富？", "金融素养如何影响储蓄行为？", "收入与财富积累之间有什么关系？"],
      },
    },
    {
      id: "energy-grid", cat: "climate", num: "04", tilt: 13, cover: "#f2cf2e", spine: "#c7a517", endpaper: "#141414", text: "#141414", ink: "#141414", accent: "#1f3fb0",
      title: { en: "Energy & Grids", zh: "能源与电网" },
      desc: { en: "Solar, wind, storage and the unglamorous grid work that decides whether clean power arrives.", zh: "太阳能、风能、储能，以及决定清洁电力能否真正送达的电网工程。" },
      prompts: {
        en: ["How does renewable energy affect electricity grids?", "What are the challenges of integrating solar and wind power?", "How does energy storage improve grid reliability?"],
        zh: ["可再生能源如何影响电网？", "整合太阳能和风能面临哪些挑战？", "储能如何提高电网的可靠性？"],
      },
    },
    {
      id: "health-ai", cat: "health", num: "05", tilt: -14, cover: "#ec3d8c", spine: "#b32467", endpaper: "#ffe066", text: "#141414", ink: "#141414", accent: "#fbf3e4",
      title: { en: "Health & AI", zh: "健康与 AI" },
      desc: { en: "Diagnosis, bias, monitoring and what clinical AI changes for doctors and patients.", zh: "诊断、偏差、监测，以及临床 AI 为医生和患者带来的真实改变。" },
      prompts: {
        en: ["How is artificial intelligence used in medical diagnosis?", "What are the risks of bias in clinical AI?", "Does AI improve patient outcomes in hospitals?"],
        zh: ["人工智能如何用于医学诊断？", "临床 AI 存在哪些偏差风险？", "AI 能改善医院里的患者结局吗？"],
      },
    },
    {
      id: "climate-response", cat: "climate", num: "06", tilt: 9, cover: "#173f63", spine: "#0e2a45", endpaper: "#f4f1ea", text: "#f4f1ea", ink: "#f4f1ea", accent: "#f26b1d",
      title: { en: "Climate & Response", zh: "气候与应对" },
      desc: { en: "Heat, sea level, adaptation and how societies respond to a changing climate.", zh: "高温、海平面、适应行动，以及社会如何回应不断变化的气候。" },
      prompts: {
        en: ["How does climate change affect extreme heat events?", "What are the effects of climate change on sea levels?", "How can cities adapt to climate risks?"],
        zh: ["气候变化如何影响极端高温事件？", "气候变化对海平面有什么影响？", "城市如何适应气候风险？"],
      },
    },
    {
      id: "work-skills", cat: "economy", num: "07", tilt: -6, cover: "#6b4eff", spine: "#4a32c8", endpaper: "#f4f1ea", text: "#f4f1ea", ink: "#141414", accent: "#f4f1ea",
      title: { en: "Work & Skills", zh: "工作与技能" },
      desc: { en: "Remote and hybrid work, productivity, collaboration and the skills that travel with us.", zh: "远程与混合办公、生产率、协作，以及真正能带得走的技能。" },
      prompts: {
        en: ["How does remote work affect productivity?", "What are the effects of hybrid work on employee retention?", "How does remote work affect collaboration?"],
        zh: ["远程办公如何影响生产率？", "混合办公对员工留任有什么影响？", "远程办公如何影响团队协作？"],
      },
    },
    {
      id: "mind-thinking", cat: "health", num: "08", tilt: 8, cover: "#efe6d4", spine: "#c9bd9f", endpaper: "#1f3fb0", text: "#141414", ink: "#141414", accent: "#1f3fb0",
      title: { en: "Mind & Thinking", zh: "心智与思考" },
      desc: { en: "Sleep, memory, attention and the everyday conditions that sharpen or tire a mind.", zh: "睡眠、记忆、注意力，以及让头脑更清醒或更疲惫的日常条件。" },
      prompts: {
        en: ["How does sleep deprivation affect memory?", "How does sleep quality affect cognitive performance?", "What is the relationship between sleep and learning?"],
        zh: ["睡眠不足如何影响记忆力？", "睡眠质量如何影响认知表现？", "睡眠与学习之间有什么关系？"],
      },
    },
    {
      id: "media-culture", cat: "society", num: "09", tilt: -15, cover: "#d24a2e", spine: "#9c301c", endpaper: "#141414", text: "#141414", ink: "#141414", accent: "#fbf3e4",
      title: { en: "Media & Culture", zh: "媒体与文化" },
      desc: { en: "Platforms, fandom, music and the stories groups tell about who they are.", zh: "平台、粉丝文化、音乐，以及群体讲述“我们是谁”的方式。" },
      prompts: {
        en: ["How do social media platforms shape public opinion?", "How does fan culture affect consumer behavior?", "How does music media shape cultural identity?"],
        zh: ["社交媒体平台如何影响公众舆论？", "粉丝文化如何影响消费行为？", "音乐媒体如何塑造文化认同？"],
      },
    },
    {
      id: "cities-data", cat: "society", num: "10", tilt: 6, cover: "#161616", spine: "#000000", endpaper: "#d7ff3a", text: "#f4f1ea", ink: "#f4f1ea", accent: "#d24a2e",
      title: { en: "Cities & Data", zh: "城市与数据" },
      desc: { en: "Urban life, green space, pollution and how data changes the way cities are run.", zh: "城市生活、绿地、污染，以及数据如何改变城市的运行方式。" },
      prompts: {
        en: ["How does urban green space affect health?", "What are the effects of air pollution on health?", "How can cities use data to improve public services?"],
        zh: ["城市绿地如何影响健康？", "空气污染对健康有什么影响？", "城市如何用数据改善公共服务？"],
      },
    },
  ];
  PD.VOLUMES = VOLUMES;
  const CATS = [
    { key: "all" }, { key: "ai" }, { key: "economy" }, { key: "health" }, { key: "climate" }, { key: "society" },
  ];
  PD.CATS = CATS;
  const volIndexById = Object.fromEntries(VOLUMES.map((v, i) => [v.id, i]));
  PD.volumeByName = volIndexById;

  function hexToRgb(hex) {
    const h = String(hex || "#1f3fb0").replace("#", "");
    const n = h.length === 3 ? h.split("").map((c) => c + c).join("") : h.padEnd(6, "0").slice(0, 6);
    return [parseInt(n.slice(0, 2), 16) || 0, parseInt(n.slice(2, 4), 16) || 0, parseInt(n.slice(4, 6), 16) || 0];
  }
  function mix(hex, target, amount) {
    const a = hexToRgb(hex), b = hexToRgb(target);
    return "#" + a.map((v, i) => Math.round(v + (b[i] - v) * amount).toString(16).padStart(2, "0")).join("");
  }
  PD.paletteForPaper = function (paper) {
    const key = String(paper.id || paper.title || "");
    let h = 0; for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
    const v = VOLUMES[h % VOLUMES.length];
    return { cover: v.cover, spine: v.spine, endpaper: v.endpaper, text: v.text, ink: v.ink, accent: v.accent, art: v.id };
  };

  // Hand-drawn cover motifs, drawn with loose double strokes and hatch marks.
  const S = 'fill="none" stroke="var(--art-ink)" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"';
  const A = 'fill="var(--art-accent)" stroke="var(--art-ink)" stroke-width="7" stroke-linejoin="round"';
  const ART = {
    "ai-learning": `
      <circle cx="222" cy="62" r="34" ${A}/><path d="M204 62c8-16 28-16 36 0-8 16-28 16-36 0Z" fill="var(--art-ink)" stroke="none"/>
      <path d="M36 176c44-22 82-4 114 16 34-22 78-38 116-14-30 26-76 36-116 20-42 14-84 6-114-22Z" ${A}/>
      <path d="M150 192v56M48 206c26 20 56 28 86 34m118-34c-26 20-56 28-86 34" ${S}/>
      <path d="M66 106c10-12 24-14 36-4m98-6c14-8 28-6 38 6" ${S}/>
      <circle cx="236" cy="190" r="10" fill="var(--art-accent)" stroke="var(--art-ink)" stroke-width="6"/>
      <path d="M88 64l10 10m0-10-10 10M262 110l8 8m0-8-8 8" ${S}/>
      <path d="M28 132h20M40 120v24" ${S}/>`,
    "games-growth": `
      <rect x="44" y="92" width="184" height="112" rx="48" ${A}/>
      <path d="M86 128v44m-22-22h44" ${S}/><circle cx="176" cy="136" r="10" fill="var(--art-ink)"/><circle cx="200" cy="162" r="10" fill="var(--art-ink)"/>
      <path d="M100 204c10 24 20 32 34 22m26-22c-10 24-22 30-36 22" ${S}/>
      <path d="M44 252h42V210h42v-42h42v-42h44" ${S}/>
      <path d="m204 108 26 18-24 16" ${S}/>
      <path d="M36 62l16-16m184 8 14 16M154 44v24" ${S}/>`,
    "wealth-family": `
      <path d="M62 100 146 44l86 56v112H62Z" ${A}/>
      <path d="M46 110 146 36l102 74" ${S}/>
      <rect x="118" y="132" width="56" height="80" fill="var(--art-accent)" stroke="var(--art-ink)" stroke-width="7"/>
      <path d="M204 236v-58m0 12c14-18 34-12 34 4 0 14-18 18-34 14Zm0-16c-14-14-34-10-34 6 0 12 18 16 34 10Z" ${A}/>
      <ellipse cx="228" cy="242" rx="34" ry="10" ${A}/><ellipse cx="228" cy="226" rx="34" ry="10" ${A}/><ellipse cx="228" cy="210" rx="34" ry="10" ${A}/>
      <path d="M40 70c14-12 30-12 44 0m118 48c10-8 24-8 34 0" ${S}/>
      <path d="M66 222h20m-10-10v20" ${S}/>`,
    "energy-grid": `
      <circle cx="196" cy="90" r="40" ${A}/>
      <path d="M196 26v18m0 92v18m-64-64h18m92 0h18m-110-46 12 12m80 80 12 12m0-104-12 12m-80 80-12 12" ${S}/>
      <path d="M92 228 116 104l28 124M82 198h68" ${S}/>
      <circle cx="116" cy="104" r="10" fill="var(--art-ink)"/><path d="m134 166 42 12m-36 22 40 12" ${S}/>
      <path d="M34 250c34-22 64-22 96 0s62 22 96 0 52-18 76-4" ${S}/>
      <path d="M58 104c-8 16-8 50 0 74m26-86c-6 18-6 42 0 58" ${S}/>`,
    "health-ai": `
      <path d="M150 232C70 176 36 136 54 98c16-34 64-24 96 18 32-42 82-52 98-16 18 38-18 78-98 132Z" ${A}/>
      <path d="M48 152h46l18-34 26 66 20-42 14 24h48" ${S}/>
      <circle cx="70" cy="72" r="10" fill="var(--art-ink)"/><circle cx="228" cy="68" r="10" fill="var(--art-ink)"/>
      <path d="M70 82v22m158-26v22M236 104h-24" ${S}/>
      <path d="M180 244c22 12 46 8 62-4" ${S}/>`,
    "climate-response": `
      <circle cx="150" cy="118" r="74" ${A}/>
      <path d="M80 102c34 22 62 22 92 0s44-18 54-4M78 142c38 24 76 22 112-2 16-10 28-10 38-2M116 54c-12 40-12 86 0 128m48-132c14 44 14 84 2 126" ${S}/>
      <path d="M36 232c34-28 62-28 96 0s62 28 96 0 52-24 76-10" ${S}/>
      <path d="M228 46c0 24 10 42 0 60m-14-28h28" ${S}/>
      <path d="M58 62 40 44m190 40 18-18" ${S}/>`,
    "work-skills": `
      <rect x="48" y="108" width="158" height="98" rx="8" ${A}/><path d="M112 206h30l8 24h-46Z" ${S}/>
      <path d="M82 140c18-16 38-16 56 0m-56 22c18-14 38-14 56 0m20-40 28 28m0-28-28 28" ${S}/>
      <path d="M164 78c22-12 44-4 54 18m-48 4c0-20 18-30 34-24" ${S}/>
      <circle cx="228" cy="84" r="10" fill="var(--art-ink)"/>
      <path d="M40 66h56M40 88h34" ${S}/>
      <path d="M224 218c14 8 28 10 42 4" ${S}/>`,
    "mind-thinking": `
      <path d="M72 238c-26-26-32-76-14-112 22-44 82-66 132-40 46 24 64 86 36 132-18 30-52 38-80 26-22 20-52 18-74-6Z" ${A}/>
      <path d="M110 112c16-14 36-12 46 2 12-2 20 8 16 20 14 12 6 32-10 34-6 16-28 18-38 6-18 4-30-12-22-28-10-10-2-28 8-34Z" ${S}/>
      <path d="M134 144c10 0 16 8 14 18m-4-40c10 4 18 12 22 22" ${S}/>
      <path d="M196 56h26l-26 24h28m10-38h20l-20 18h22" ${S}/>
      <circle cx="96" cy="70" r="18" fill="var(--art-accent)" stroke="var(--art-ink)" stroke-width="6"/>
      <path d="M54 50c10-6 20-8 30-4" ${S}/>`,
    "media-culture": `
      <path d="M46 128 176 82v108L46 146Z" ${A}/><path d="M60 146v42l32 10v-42" fill="var(--art-accent)" stroke="var(--art-ink)" stroke-width="7"/>
      <path d="M176 106c28 12 28 52 0 64m16-92c48 26 48 90 0 118" ${S}/>
      <path d="M86 102 78 64m46 24 10-28" ${S}/>
      <path d="M220 62c14 4 22 12 26 26m-14-2c8 2 12 6 14 14" ${S}/>
      <circle cx="228" cy="150" r="18" fill="var(--cover)" stroke="var(--art-ink)" stroke-width="6"/>
      <path d="M70 230h90m-60 18h62" ${S}/>`,
    "cities-data": `
      <path d="M44 242V132h36v110m14 0V96h44v146m14 0V156h34v86m14 0V72h42v170M30 242h250" ${S}/>
      <path d="M108 72 144 96M148 56l44 16" ${S}/>
      <path d="M58 160h8m0 22h8m0 22h8m54-102h10m0 22h10m0 22h10m0 22h10m54-56h10m0 22h10m0 22h10" ${S}/>
      <path d="M204 104c8 16 8 34 0 50m20-64c10 22 10 48 0 72" ${S}/>
      <circle cx="66" cy="84" r="10" fill="var(--art-accent)" stroke="var(--art-ink)" stroke-width="6"/>
      <path d="M40 58c10-10 22-12 34-6" ${S}/>`,
  };
  function coverArt(vol) { return `<svg viewBox="0 0 300 300" aria-hidden="true" preserveAspectRatio="xMidYMid meet">${ART[vol.id] || ""}</svg>`; }
  PD.coverArtSVG = coverArt;
  PD.coverArtMarkup = (id) => ART[id] || '';

  function styleVars(vol) {
    return `--cover:${vol.cover};--spine:${vol.spine};--endpaper:${vol.endpaper};--cover-text:${vol.text};--art-ink:${vol.ink};--art-accent:${vol.accent}`;
  }
  function langKey() { return PD.state.lang === "zh" ? "zh" : "en"; }
  function volTitle(vol) { return vol.title[langKey()]; }
  function volDesc(vol) { return vol.desc[langKey()]; }
  function volPrompts(vol) { return vol.prompts[langKey()]; }

  function coverInner(vol) {
    return `<span class="cover">
      <span class="cover-kicker lbl">A PAPER DEN FIELD VOLUME</span>
      <span class="cover-title">${esc(volTitle(vol))}</span>
      <span class="cover-art">${coverArt(vol)}</span>
      <span class="cover-foot"><span class="cover-issue lbl">FIELD NOTES · ${vol.num}</span><span class="cover-badge lbl">PAPER DEN</span></span>
    </span>`;
  }
  function pageInner(vol) {
    return `<span class="page-kicker lbl">PAPER DEN · FIELD NOTES ${vol.num}</span>
      <span class="page-title">${esc(volTitle(vol))}</span>
      <span class="page-desc">${esc(volDesc(vol))}</span>
      <span class="page-prompt-label lbl">${esc(t("focus.prompts"))}</span>
      <span class="page-prompts">${volPrompts(vol).map((p) => `<span>${esc(p)}</span>`).join("")}</span>
      <span class="page-foot"><span>${esc(vol.cat.toUpperCase())} · PAPER DEN</span><b>OPEN</b></span>`;
  }

  function thumbSVG(vol, w = 40, h = 54) {
    return `<svg viewBox="0 0 40 54" aria-hidden="true"><rect width="40" height="54" fill="${vol.cover}"/><rect x="3" y="0" width="2" height="54" fill="rgba(0,0,0,.25)"/><g transform="translate(5 6) scale(.1)" style="--art-ink:${vol.ink};--art-accent:${vol.accent}">${ART[vol.id] || ""}</g></svg>`;
  }
  function paperPalette(paper) {
    const key = String((paper && (paper.id || paper.title)) || "paper");
    let h = 0; for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
    return VOLUMES[h % VOLUMES.length];
  }
  PD.paperPalette = paperPalette;

  // ------------------------------------------------------------------
  // Engine state
  // ------------------------------------------------------------------
  const E = {
    W: 0, H: 0, BW: 180, BH: 239, BD: 15,
    layout: "orbit", phase: 0, phaseV: 0,
    books: [], shadows: [], active: [],
    hover: -1, pointer: { x: 0, y: 0, inside: false, overUI: false },
    drag: null, orbitDrag: null,
    focus: null, focusPromptIndex: 0, focusReturn: null,
    shelf: { s: 0, T: 0, n: 0, total: 0, HS: 300, ws: 50, d: 158, gap: 9, centerY: 0, active: -1, dragging: false, dragStart: null, dragMoved: false, snapTimer: null, books: [], shadows: [] },
    running: false, raf: null, last: 0, introAt: 0, jitter: new Array(VOLUMES.length).fill(0),
    layoutKick: 0, tipIndex: -1, initialized: false, miniIndex: 0, miniTimer: null, cursor: { x: 0, y: 0, tx: 0, ty: 0, state: "" },
  };
  PD.homeEngine = E;
  const STIFF = { x: 120, y: 120, z: 140, rx: 160, ry: 160, rz: 120, s: 170, open: 110 };
  const DAMP = { x: 17, y: 20, z: 18, rx: 15, ry: 21, rz: 19, s: 21, open: 20 };
  const KEYS = ["x", "y", "z", "rx", "ry", "rz", "s", "open"];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

  function activeIndices() {
    const f = PD.state.filter || "all";
    return VOLUMES.map((v, i) => i).filter((i) => f === "all" || VOLUMES[i].cat === f);
  }

  // ------------------------------------------------------------------
  // DOM creation
  // ------------------------------------------------------------------
  function buildOrbitBooks() {
    const stage = $("#book-stage");
    stage.innerHTML = "";
    E.books = []; E.shadows = [];
    VOLUMES.forEach((vol, i) => {
      const shadow = document.createElement("div");
      shadow.className = "book-shadow"; shadow.dataset.i = String(i);
      stage.appendChild(shadow); E.shadows.push(shadow);
      const btn = document.createElement("button");
      btn.type = "button"; btn.className = "book3d"; btn.dataset.i = String(i);
      btn.setAttribute("aria-label", (PD.state.lang === "zh" ? "打开主题册：" : "Open field volume: ") + volTitle(vol));
      btn.style.cssText = styleVars(vol);
      btn.innerHTML = `
        <span class="face page-top"></span><span class="face page-bottom"></span>
        <span class="face back"></span><span class="face spine3d"></span><span class="face pages"></span>
        <span class="face page1">${pageInner(vol)}</span>
        <span class="face face-front"><span class="cv">${coverInner(vol)}</span><span class="inside"><span>PAPER DEN<br>FIELD NOTES<br>${vol.num}</span></span></span>`;
      stage.appendChild(btn);
      E.books.push({
        el: btn, shadow, vol: i, c: { x: 500, y: 450, z: 0, rx: 0, ry: 0, rz: vol.tilt, s: .15, open: 0 },
        v: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: 0, open: 0 }, t: {}, visible: true, depth: .6 + ((Math.sin(i * 91.7) * .5 + .5) * .8),
      });
    });
  }

  function buildMiniBook() {
    const slot = $("#mini-slot");
    if (!slot) return;
    slot.innerHTML = `<button type="button" class="mini-book" id="mini-book" aria-label="${PD.state.lang === "zh" ? "打乱书架" : "Shuffle shelf"}">
      <span class="mini-face front"></span><span class="mini-face back"></span></button>`;
    const btn = $("#mini-book");
    E.miniIndex = 0;
    paintMini();
    btn.addEventListener("click", shuffleShelf);
    btn.addEventListener("pointerenter", () => { if (!PD.reducedMotion.matches) btn.style.transform = "rotate(-9deg) scale(1.12)"; });
    btn.addEventListener("pointerleave", () => { btn.style.transform = ""; });
    clearInterval(E.miniTimer);
    if (!PD.reducedMotion.matches) {
      E.miniTimer = setInterval(() => {
        if (!E.running || E.focus) return;
        E.miniIndex = (E.miniIndex + 1) % VOLUMES.length;
        btn.classList.add("flipping");
        setTimeout(() => { paintMini(); btn.classList.remove("flipping"); }, 260);
      }, 2600);
    }
  }
  function paintMini() {
    const btn = $("#mini-book");
    if (!btn) return;
    const vol = VOLUMES[E.miniIndex % VOLUMES.length];
    btn.style.cssText = styleVars(vol);
    const front = btn.querySelector(".front"), back = btn.querySelector(".back");
    front.style.setProperty("--c", vol.cover); front.style.setProperty("--ct", vol.text);
    front.innerHTML = coverArt(vol) + `<span class="mini-number">${vol.num}</span>`;
    const next = VOLUMES[(E.miniIndex + 1) % VOLUMES.length];
    back.style.setProperty("--c", next.cover); back.style.setProperty("--ct", next.text);
    back.innerHTML = coverArt(next) + `<span class="mini-number">${next.num}</span>`;
  }
  function shuffleShelf() {
    E.jitter = VOLUMES.map(() => (Math.random() - .5) * 28);
    E.phaseV += (Math.random() > .5 ? 1 : -1) * .38;
    if (E.layout === "orbit" && E.shelf) { /* no-op */ }
    E.layoutKick = performance.now();
    PD.toast(t("home.shuffle"));
  }

  function buildChips() {
    const wrap = $("#hero-chips");
    if (!wrap) return;
    const counts = {};
    VOLUMES.forEach((v) => { counts[v.cat] = (counts[v.cat] || 0) + 1; });
    wrap.innerHTML = CATS.map((c) => {
      const n = c.key === "all" ? VOLUMES.length : (counts[c.key] || 0);
      return `<button type="button" class="chip" data-cat="${c.key}" aria-pressed="${PD.state.filter === c.key}">${esc(t("category." + c.key))}<span class="n">${n}</span></button>`;
    }).join("");
    $$(".chip", wrap).forEach((btn) => btn.addEventListener("click", () => setFilter(btn.dataset.cat)));
  }
  function setFilter(key) {
    if (PD.state.filter === key) key = "all";
    PD.state.filter = key;
    $$("#hero-chips .chip").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.cat === key)));
    E.active = activeIndices();
    E.phaseV += .18 * (E.layoutKick ? 1 : 1);
    E.layoutKick = performance.now();
    if (E.layout === "shelf") { buildShelf(); } else { E.phase = 0; }
    E.hover = -1;
    syncVideo();
  }

  function buildShelf() {
    const track = $("#shelf-track");
    if (!track) return;
    const active = activeIndices(); E.active = active;
    const n = active.length; E.shelf.n = n; E.shelf.total = n * 3;
    track.innerHTML = "";
    E.shelf.books = []; E.shelf.shadows = [];
    const shadowLayer = document.createElement("div"); shadowLayer.className = "shelf-shadows"; shadowLayer.style.cssText = "position:absolute;inset:0;pointer-events:none;z-index:-1";
    for (let copy = 0; copy < 3; copy++) {
      active.forEach((vi, pos) => {
        const vol = VOLUMES[vi];
        const v = copy * n + pos;
        const sh = document.createElement("div"); sh.className = "sbook-shadow"; shadowLayer.appendChild(sh); E.shelf.shadows.push(sh);
        const btn = document.createElement("button");
        btn.type = "button"; btn.className = "sbook"; btn.dataset.v = String(v); btn.dataset.vol = String(vi);
        btn.style.cssText = styleVars(vol);
        btn.setAttribute("aria-label", (PD.state.lang === "zh" ? "主题册：" : "Field volume: ") + volTitle(vol));
        btn.innerHTML = `<span class="sbook-sp">${spineInner(vol)}</span><span class="sbook-cv">${coverInner(vol)}</span>`;
        // .sbook needs faces as direct children for 3D; shadow layer separate
        track.appendChild(btn); E.shelf.books.push(btn);
      });
    }
    track.appendChild(shadowLayer);
    E.shelf.s = E.shelf.T = n; // middle copy, first volume active
    E.shelf.active = -1; E.shelf.HS = 0; // force geometry refresh
    updateShelfGeometry();
    updateShelfCaption(1);
  }
  function spineInner(vol) {
    return `<span class="sp-mark">PAPER DEN</span><span class="sp-ico">${coverArt(vol)}</span><span class="sp-title">${esc(volTitle(vol))}</span><span class="sp-vhs">FIELD NOTES</span>`;
  }
  function updateShelfGeometry() {
    const W = window.innerWidth, H = window.innerHeight, mob = W <= 760;
    E.W = W; E.H = H;
    const compact = W <= 980 || H <= 640;
    const HS = compact ? clamp(Math.min(W * .47, H * .28), 140, 240) : clamp(Math.min(H * .42, W * .29), 220, 430);
    E.shelf.HS = HS; E.shelf.ws = HS * (142 / 840); E.shelf.d = HS * (474 / 900); E.shelf.gap = HS * .03;
    E.shelf.centerY = compact ? Math.max(179 + HS / 2, H * .465) : clamp(H * .47, HS * .5 + 210, H - HS * .5 - 190);
    const track = $("#shelf-track");
    if (track) { track.style.setProperty("--sh", HS + "px"); track.style.setProperty("--sw", E.shelf.ws + "px"); track.style.setProperty("--sd", E.shelf.d + "px"); }
    const cap = $("#shelf-caption");
    if (cap) cap.style.top = Math.round(E.shelf.centerY + HS * .5 + (mob ? 18 : 22)) + "px";
    const ring = $("#play-ring");
    if (ring) { ring.style.left = Math.round(W / 2 - E.shelf.d * .5 - 6) + "px"; ring.style.top = Math.round(E.shelf.centerY + HS * .36) + "px"; }
  }

  // ------------------------------------------------------------------
  // Resize + ring math
  // ------------------------------------------------------------------
  let ringPts = [];
  function buildRing(W, H) {
    // Narrow screens place the whole orbit between the filters and bottom navigation.
    const mob = W <= 980;
    const top = mob ? $("#hero-chips").getBoundingClientRect().bottom + 12 : 0;
    const bottom = mob ? $("#layout-switch").getBoundingClientRect().top - 12 : H;
    const space = Math.max(120, bottom - top);
    const cx = W / 2, cy = mob ? (top + bottom) / 2 : H * .51;
    const rx = W * .39;
    const ry = mob ? space * .258 : Math.max(80, H * .5 - E.BH * .48 - 94);
    const N = 720, pts = [];
    let len = 0;
    for (let i = 0; i <= N; i++) {
      const th = (i / N) * Math.PI * 2;
      const c = Math.cos(th), s = Math.sin(th);
      const x = cx + rx * Math.sign(c) * Math.sqrt(Math.abs(c));
      const y = cy + ry * Math.sign(s) * Math.sqrt(Math.abs(s));
      if (i > 0) {
        const p = pts[i - 1];
        // Shorten the invisible section behind the heading so more titles stay in view.
        const behind = !mob && y < cy && Math.abs(x - cx) < W * .27;
        len += Math.hypot(x - p.x, y - p.y) * (behind ? .27 : 1);
      }
      pts.push({ x, y, len });
    }
    ringPts = { pts, total: len, scale: Math.min(.76, space * .40 / E.BH) };
  }
  function ringPoint(frac, W, H) {
    if (!ringPts.pts || ringPts.W !== W || ringPts.H !== H) {
      buildRing(W, H); ringPts.W = W; ringPts.H = H;
    }
    const { pts, total } = ringPts;
    let target = ((frac % 1) + 1) % 1 * total;
    let lo = 0, hi = pts.length - 1;
    while (lo < hi - 1) { const mid = (lo + hi) >> 1; if (pts[mid].len < target) lo = mid; else hi = mid; }
    const a = pts[lo], b = pts[hi];
    const k = b.len === a.len ? 0 : (target - a.len) / (b.len - a.len);
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
  }

  function resize() {
    const W = window.innerWidth, H = window.innerHeight;
    E.W = W; E.H = H;
    const mob = W <= 760;
    E.BW = mob ? Math.min(W * .3, 140) * clamp(W / 390, .82, 1.05) : clamp(130, W * .128, 230);
    if (mob) E.BW = clamp(Math.min(W * .24, 124), 84, 124);
    E.BH = E.BW * 1.327; E.BD = E.BW * .085;
    const stage = $("#book-stage");
    if (stage) { stage.style.setProperty("--bw", E.BW + "px"); stage.style.setProperty("--bh", E.BH + "px"); stage.style.setProperty("--bd", E.BD + "px"); }
    E.shadows.forEach((sh) => { sh.style.width = E.BW * 1.05 + "px"; });
    ringPts = {};
    if (E.layout === "shelf") updateShelfGeometry();
    E.layoutKick = performance.now();
    updateGridClasses();
  }

  function updateGridClasses() {
    document.body.dataset.layout = E.layout;
    PD.state.layout = E.layout;
    $$("#layout-switch button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.layout === E.layout)));
    const hint = $("#home-hint");
    if (hint) hint.textContent = t(E.layout === "shelf" ? "home.hintShelf" : E.layout === "grid" ? "home.hintGrid" : "home.hintOrbit");
    const bs = $("#book-stage"), ss = $("#shelf-stage");
    if (bs) bs.hidden = E.layout === "shelf";
    if (ss) ss.hidden = E.layout !== "shelf";
    if (E.layout === "shelf") { $("#home")?.classList.add("layout-shelf"); } else { $("#home")?.classList.remove("layout-shelf"); }
  }

  // ------------------------------------------------------------------
  // Layout targets
  // ------------------------------------------------------------------
  function computeOrbitTargets(now, dt) {
    const W = E.W, H = E.H, BW = E.BW, BH = E.BH, tsec = now / 1000;
    const active = E.active, n = Math.max(1, active.length);
    const reduced = PD.reducedMotion.matches;
    const ptr = E.pointer;
    const focus = E.focus;
    const introElapsed = (now - E.introAt) / 1000;
    if (!focus && !reduced) {
      E.phase = (((E.phase + (0.035 / (Math.PI * 2)) * dt + E.phaseV * dt) % 1) + 1) % 1;
      E.phaseV *= Math.pow(.93, dt * 60);
      if (Math.abs(E.phaseV) < 1e-4) E.phaseV = 0;
    }
    for (let i = 0; i < E.books.length; i++) {
      const b = E.books[i], vol = VOLUMES[i];
      const pos = active.indexOf(i);
      const tgt = { x: W / 2, y: H * .46, z: 0, rx: 0, ry: 0, rz: vol.tilt + E.jitter[i], s: 1, open: 0 };
      if (focus) {
        if (focus.index === i) {
          const s = PD.mobile() ? Math.min(1.68, (H * .33) / E.BH) : Math.min(1.56, (H * .54) / E.BH);
          const fx = PD.mobile() ? W * .56 : Math.max(E.BW * s * 1.22 + 18, W * .45 - E.BW * s / 2);
          const fy = PD.mobile() ? H * .3 : H * .5;
          tgt.x = fx; tgt.y = fy; tgt.z = 120; tgt.rx = 0; tgt.ry = PD.mobile() ? 0 : -12; tgt.rz = 0; tgt.s = s;
          tgt.open = (reduced || now >= focus.openAt) ? .93 : 0;
          tgt.rx = (ptr.y / H - .5) * -4; tgt.ry += (ptr.x / W - .5) * 6;
        } else {
          const angle = Math.atan2(b.c.y - H / 2 || (i - 4), b.c.x - W / 2 || (i % 3 - 1));
          const dx = b.c.x - W / 2, dy = b.c.y - H / 2;
          const m = Math.hypot(dx, dy) || 1;
          tgt.x = W / 2 + (dx / m) * W * 1.18; tgt.y = H * .5 + (dy / m) * H * 1.25; tgt.z = -40; tgt.rx = 0; tgt.ry = (dx / m) * 55; tgt.rz = (dx / m) * 38; tgt.s = .28; tgt.open = 0;
        }
        b.t = tgt; continue;
      }
      if (pos < 0) {
        const side = i % 2 ? 1 : -1;
        tgt.x = W / 2 + side * W * 1.25; tgt.y = H * .3 + (i % 3) * 40; tgt.z = -60; tgt.rz = side * 46; tgt.s = .25;
        b.t = tgt; continue;
      }
      if (introElapsed < .25 + i * .07 && !PD.reducedMotion.matches) {
        tgt.x = W / 2 + (i - 4) * 12; tgt.y = H * .42; tgt.s = .15; tgt.rz = vol.tilt * 2; tgt.z = -80;
        b.t = tgt; continue;
      }
      if (E.layout === "grid") {
        const cols = W <= 640 ? 3 : W < 1050 ? 4 : 5;
        const cellW = Math.min(248, (W - 60) / cols);
        const rows = Math.ceil(n / cols);
        const col = pos % cols, row = Math.floor(pos / cols);
        const count = Math.min(cols, n - row * cols);
        const gap = W <= 760 ? 16 : 24;
        const top = W <= 760 ? 176 : 202, bottom = H - (W <= 980 ? 125 : 88);
        const room = Math.max(100, bottom - top - gap * (rows - 1));
        const scale = Math.min(.8, H * .2 / BH, cellW * .86 / BW, room / (rows * BH));
        tgt.x = W / 2 + (col - (count - 1) / 2) * cellW;
        tgt.y = (top + bottom) / 2 + (row - (rows - 1) / 2) * (BH * scale + gap);
        tgt.z = 0; tgt.s = scale; tgt.rx = (ptr.y / H - .5) * -6; tgt.ry = (ptr.x / W - .5) * 10;
        tgt.rz = (vol.tilt + E.jitter[i]) * .12 + (reduced ? 0 : Math.sin(tsec * .5 + i) * .8);
        if (E.hover === i && !E.drag) { tgt.s *= 1.06; tgt.z = 45; tgt.open = reduced ? 0 : .15; tgt.y -= 4; }
        if (E.layoutKick && now - E.layoutKick < 600) { /* small spring kick handled by velocity */ }
        b.t = tgt; continue;
      }
      // Orbit
      const frac = n < 4 && W > 980 ? .25 + (pos - (n - 1) / 2) * .16 : (E.phase + pos / n) % 1;
      const pt = ringPoint(frac, W, H);
      let x = pt.x, y = pt.y;
      // Give the search and title space as volumes travel along the back of the orbit.
      const mobile = W <= 980;
      const upper = clamp((H * .48 - y) / (H * .14), 0, 1);
      const gap = smooth((W * .32 - Math.abs(x - W / 2)) / (W * .064));
      const s = mobile ? ringPts.scale : Math.min(.81, H * .22 / BH) * (1 - gap * upper);
      if (ptr.inside && !reduced) {
        x += (ptr.x / W - .5) * -18 * b.depth;
        y += (ptr.y / H - .5) * -16 * b.depth;
      }
      if (!reduced) { y += Math.sin(tsec * .7 + i * 1.7) * 5; }
      tgt.x = x; tgt.y = y; tgt.z = 0; tgt.rx = (ptr.y / H - .5) * -16; tgt.ry = (ptr.x / W - .5) * 22;
      tgt.rz = vol.tilt + E.jitter[i] + (reduced ? 0 : Math.sin(tsec * .45 + i * 1.3) * 2.2);
      tgt.s = s; tgt.open = 0;
      if (E.hover === i && !E.drag && !ptr.overUI) {
        tgt.z = 70; tgt.s *= 1.07; tgt.rz = (vol.tilt + E.jitter[i]) * .45; tgt.open = reduced ? 0 : .20; tgt.y -= 7; tgt.rx -= 4;
      }
      if (!E.drag && !ptr.overUI) {
        const ddx = b.c.x - ptr.x, ddy = b.c.y - ptr.y, dist = Math.hypot(ddx, ddy);
        const R = 1.2 * BW;
        if (dist > 1 && dist < R && E.hover !== i) {
          const push = .3 * BW * (1 - dist / R);
          tgt.x += ddx / dist * push; tgt.y += ddy / dist * push;
        }
      }
      if (E.drag && E.drag.i === i) {
        tgt.x = E.drag.x; tgt.y = E.drag.y; tgt.z = 110; tgt.s = 1.1;
        tgt.rz = (vol.tilt + E.jitter[i]) + E.drag.vx * 2.2;
        tgt.ry = E.drag.vx * 3; tgt.rx = -E.drag.vy * 3; tgt.open = .05;
      }
      b.t = tgt;
    }
  }

  function updateBooks(dt) {
    const reduced = PD.reducedMotion.matches;
    const focus = E.focus;
    for (let i = 0; i < E.books.length; i++) {
      const b = E.books[i], c = b.c, v = b.v, tgt = b.t || {};
      for (const k of KEYS) {
        const tv = tgt[k] === undefined ? 0 : tgt[k];
        if (reduced) { c[k] = tv; v[k] = 0; continue; }
        const sub = dt / 4;
        for (let s = 0; s < 4; s++) {
          const a = -STIFF[k] * (c[k] - tv) - DAMP[k] * v[k];
          v[k] += a * sub; c[k] += v[k] * sub;
        }
      }
      const off = focus ? focus.index !== i : !E.active.includes(i);
      const farOff = (E.layout === "orbit" && E.W > 980 && !focus && c.s < .40) || (off && (Math.abs(c.x - E.W / 2) > E.W * .75 || c.y < -E.BH || c.y > E.H + E.BH));
      b.el.style.visibility = farOff ? "hidden" : "visible";
      b.el.style.pointerEvents = (focus ? focus.index === i : E.active.includes(i)) ? "auto" : "none";
      b.el.style.transform = `translate3d(${c.x.toFixed(1)}px,${c.y.toFixed(1)}px,${c.z.toFixed(1)}px) rotateZ(${c.rz.toFixed(2)}deg) rotateX(${c.rx.toFixed(2)}deg) rotateY(${c.ry.toFixed(2)}deg) scale(${c.s.toFixed(3)})`;
      b.el.style.zIndex = String(Math.round(100 + c.z * .2 + (E.hover === i ? 30 : 0) + (E.drag && E.drag.i === i ? 40 : 0)));
      b.el.style.setProperty("--open", clamp(c.open, 0, 1).toFixed(3));
      b.el.style.setProperty("--gx", clamp(c.ry * 1.3, -22, 22).toFixed(1) + "px");
      const sh = b.shadow;
      if (sh) {
        const sw = E.BW * 1.05 * c.s;
        sh.style.visibility = farOff || focus ? "hidden" : "visible";
        sh.style.transform = `translate3d(${(c.x - sw / 2).toFixed(1)}px,${(c.y + E.BH * c.s * .47 + 6).toFixed(1)}px,0) scale(${clamp(c.s, .2, 1.4).toFixed(3)})`;
        sh.style.opacity = String(clamp(1 - c.z / 180, .25, 1) * clamp(c.s, 0, 1));
      }
    }
  }

  // ------------------------------------------------------------------
  // Shelf update
  // ------------------------------------------------------------------
  function wrapRel(d, total) { let r = ((d % total) + total) % total; if (r > total / 2) r -= total; return r; }
  function shelfF(r, ws, gap, d) {
    const B = Math.abs(r) < 1 ? (r + Math.sin(Math.PI * r) / Math.PI) / 2 : Math.sign(r) * .5;
    return r * (ws + gap) + (d - ws + 1.6 * gap) * B;
  }
  function updateShelf(dt, now) {
    const sh = E.shelf, W = E.W, H = E.H, n = sh.n, total = sh.total;
    if (!n || !sh.books.length) return;
    const reduced = PD.reducedMotion.matches;
    const k = sh.dragging ? 18 : 5.2;
    if (reduced) sh.s = sh.T;
    else {
      sh.s += (sh.T - sh.s) * (1 - Math.exp(-k * dt));
      if (Math.abs(sh.T - sh.s) < 1e-4) sh.s = sh.T;
    }
    const center = ((Math.round(sh.s) % n) + n) % n;
    if (center !== sh.active) { const dir = sh.T >= sh.s ? 1 : -1; sh.active = center; updateShelfCaption(dir); }
    const ptr = E.pointer;
    const tiltY = (ptr.x / W - .5) * 12, tiltX = (ptr.y / H - .5) * -8;
    const lift = !reduced && W > 760 && !sh.dragging && ptr.inside && !ptr.overUI
      ? 16 * Math.exp(-(((ptr.y - sh.centerY) / (sh.HS * .54)) ** 4)) : 0;
    const ring = $("#play-ring");
    if (ring) {
      const sc = smooth(Math.max(0, 1 - Math.abs(sh.T - sh.s) * 3));
      ring.style.transform = `scale(${(PD.reducedMotion.matches ? 1 : sc).toFixed(3)}) rotate(${(1 - sc) * -30}deg)`;
      ring.style.visibility = E.focus ? "hidden" : "visible";
    }
    for (let idx = 0; idx < sh.books.length; idx++) {
      const el = sh.books[idx], v = idx;
      const r = wrapRel(v - sh.s, total);
      const o = smooth(Math.max(0, 1 - Math.abs(r)));
      const x = W / 2 + shelfF(r, sh.ws, sh.gap, sh.d);
      const wave = lift * (1 - o) * Math.exp(-(((x - ptr.x) / (sh.ws * 1.7)) ** 2));
      const y = sh.centerY - o * .025 * sh.HS - wave;
      const z = o * .2 * sh.HS;
      const ry = -90 * o + tiltY * o, rx = tiltX * o, rz = -4.5 * o;
      const cull = Math.abs(x - W / 2) > W / 2 + sh.d * 1.55;
      el.style.visibility = cull ? "hidden" : "visible";
      el.style.pointerEvents = cull ? "none" : "auto";
      el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,${z.toFixed(1)}px) rotateZ(${rz.toFixed(2)}deg) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
      el.style.zIndex = String(Math.round(100 - Math.abs(r) * 4));
      const sp = el.querySelector(".sbook-sp"), cv = el.querySelector(".sbook-cv");
      if (sp) sp.style.setProperty("--shade", (o * .55).toFixed(3));
      if (cv) cv.style.setProperty("--shade", ((1 - o) * .5).toFixed(3));
      const shd = sh.shadows[idx];
      if (shd) {
        shd.style.visibility = cull ? "hidden" : "visible";
        shd.style.width = (sh.d * 1.05) + "px"; shd.style.height = Math.max(26, sh.HS * .11) + "px";
        shd.style.transform = `translate3d(${(x - sh.d * .525).toFixed(1)}px,${(sh.centerY + sh.HS * .47).toFixed(1)}px,0)`;
      }
    }
  }
  function updateShelfCaption(dir = 1) {
    const cap = $("#shelf-caption"), sh = E.shelf;
    if (!cap || !sh.n) return;
    const vi = activeIndices()[((sh.active % sh.n) + sh.n) % sh.n];
    const vol = VOLUMES[vi];
    if (!vol) return;
    const prompts = volPrompts(vol);
    cap.innerHTML = `
      <span class="shelf-cap-line"><span class="shelf-cap-inner shelf-cap-title">${esc(volTitle(vol))}</span></span>
      <span class="shelf-cap-line"><span class="shelf-cap-inner shelf-cap-sub">FIELD NOTES ${vol.num} / ${vol.cat.toUpperCase()}</span></span>
      <span class="shelf-cap-line"><span class="shelf-cap-inner shelf-cap-prompt">“${esc(prompts[0])}”</span></span>`;
    PD.maskIn(cap, ".shelf-cap-inner", { dir: dir >= 0 ? "up" : "down", step: 55, duration: 620 });
    cap.dataset.vol = String(vi);
  }
  function shelfSetTarget(val) { const sh = E.shelf; if (!sh.n) return; sh.T = val; }
  function shelfCurrentVol() {
    const sh = E.shelf; if (!sh.n) return null;
    const active = activeIndices(); return active[((Math.round(sh.T) % sh.n) + sh.n) % sh.n];
  }

  // ------------------------------------------------------------------
  // Events: pointer, wheel, drag, keyboard
  // ------------------------------------------------------------------
  function homeActive() { return E.running && PD.state.view === "find" && !PD.app.isWorkspace(); }

  function hoveredOrbitBook(x, y) {
    if (E.focus || E.drag) return -1;
    let best = -1, bestZ = -Infinity;
    for (const i of E.active) {
      const b = E.books[i], c = b.c;
      if (b.el.style.visibility === "hidden") continue;
      if (Math.abs(x - c.x) < E.BW * c.s * .54 && Math.abs(y - c.y) < E.BH * c.s * .54) {
        if (c.z > bestZ) { bestZ = c.z; best = i; }
      }
    }
    return best;
  }
  function renderTip(i, x, y) {
    const tip = $("#hero-tip");
    if (!tip) return;
    if (i < 0 || E.focus || E.layout === "shelf") { tip.hidden = true; tip.style.opacity = "0"; return; }
    const vol = VOLUMES[i];
    const text = volTitle(vol) + " · " + volPrompts(vol)[0];
    if (tip.textContent !== text) tip.textContent = text;
    tip.hidden = false;
    const w = Math.min(300, tip.offsetWidth || 240);
    let left = clamp(x + 18, 10, E.W - w - 10), top = y + 20;
    if (top + 40 > E.H) top = y - 40;
    tip.style.transform = `translate3d(${left}px,${top}px,0)`;
    tip.style.opacity = "1";
  }

  function onPointerMove(e) {
    E.pointer.x = e.clientX; E.pointer.y = e.clientY; E.pointer.inside = true;
    E.pointer.overUI = !!(e.target.closest && e.target.closest(".topbar,.hero-copy,.home-bottom,.focus-overlay,.sheet-overlay,.myshelf-menu,.toast"));
    E.cursor.tx = e.clientX; E.cursor.ty = e.clientY;
    // Cursor ring state
    const target = e.target;
    let state = "";
    if (e.pointerType !== "touch" && homeActive()) {
      const sb = target.closest && target.closest(".sbook");
      if (sb) {
        const sh = E.shelf; const v = Number(sb.dataset.v); const r = wrapRel(v - sh.s, sh.total); const o = smooth(Math.max(0, 1 - Math.abs(r)));
        state = o > .55 ? "on-cover" : "on-spine";
      } else if (target.closest && target.closest(".book3d")) {
        state = "on-cover";
      } else if (target.closest && target.closest("button,a,summary,select,.chip,.layout-switch button,.prompt-btn")) {
        state = "on-btn";
      }
    }
    setCursorState(state);
    // Drag book
    if (E.drag) {
      const dx = e.clientX - E.drag.startX, dy = e.clientY - E.drag.startY;
      if (!E.drag.moved && Math.hypot(dx, dy) > 6) { E.drag.moved = true; E.books[E.drag.i].el.classList.add("dragging"); }
      if (E.drag.moved) {
        const now = performance.now(), dt = Math.max(8, now - E.drag.lastT) / 1000;
        const nx = (e.clientX - E.drag.lastX) / dt, ny = (e.clientY - E.drag.lastY) / dt;
        E.drag.vx = E.drag.vx * .55 + clamp(nx * .01, -3.2, 3.2) * .45;
        E.drag.vy = E.drag.vy * .55 + clamp(ny * .01, -3.2, 3.2) * .45;
        E.drag.x = e.clientX; E.drag.y = e.clientY; E.drag.lastX = e.clientX; E.drag.lastY = e.clientY; E.drag.lastT = now;
      }
      return;
    }
    if (E.orbitDrag) {
      const dx = e.clientX - E.orbitDrag.lastX;
      E.phase = (E.phase - dx * .00075 + 1) % 1;
      E.phaseV = clamp(E.phaseV * .8 - dx * .035, -3.2, 3.2);
      E.orbitDrag.lastX = e.clientX; E.orbitDrag.moved = E.orbitDrag.moved || Math.abs(e.clientX - E.orbitDrag.startX) > 5;
      return;
    }
    // Shelf drag
    if (E.shelf.dragStart) {
      const d = E.shelf.dragStart; const dx = e.clientX - d.x;
      if (Math.abs(dx) > 5) E.shelf.dragging = E.shelf.dragMoved = true;
      if (E.shelf.dragMoved) { E.shelf.T = d.T - dx / (E.shelf.ws + E.shelf.gap); }
    }
  }
  function onPointerDown(e) {
    if (!homeActive() || E.focus) return;
    if (e.button !== undefined && e.button !== 0) return;
    if (e.target.closest && e.target.closest(".topbar,.hero-copy,.home-bottom,.myshelf-menu,.layout-switch")) return;
    if (E.layout === "shelf") {
      const sb = e.target.closest && e.target.closest(".sbook");
      const track = e.target.closest && e.target.closest("#shelf-track");
      if (!track && !sb) return;
      const sh = E.shelf;
      if (e.target.closest("#play-ring")) return;
      sh.dragStart = { x: e.clientX, T: sh.T, moved: false, target: sb };
      sh.dragging = false; sh.dragMoved = false;
      return;
    }
    const bEl = e.target.closest && e.target.closest(".book3d");
    if (bEl) {
      const i = Number(bEl.dataset.i);
      if (!E.active.includes(i)) return;
      E.drag = { i, startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY, startCx: E.books[i].c.x, startCy: E.books[i].c.y, grabbed: true, moved: false, lastX: e.clientX, lastY: e.clientY, lastT: performance.now(), vx: 0, vy: 0, button: bEl };
      bEl.setPointerCapture && e.pointerId !== undefined && (() => { try { bEl.setPointerCapture(e.pointerId); } catch { /* ignore */ } })();
      e.preventDefault();
    } else if (e.target.closest && e.target.closest("#book-stage")) {
      E.orbitDrag = { startX: e.clientX, lastX: e.clientX, moved: false };
    }
  }
  function onPointerUp(e) {
    if (E.drag) {
      const d = E.drag; E.drag = null;
      const b = E.books[d.i]; b.el.classList.remove("dragging");
      if (d.moved) {
        b.v.x += d.vx * 60; b.v.y += d.vy * 60; b.v.z += 34;
        E.suppressClickUntil = performance.now() + 300;
        PD.toast([t("home.throw1"), t("home.throw2"), t("home.throw3")][Math.floor(Math.random() * 3)]);
      } else {
        const mob = PD.mobile();
        if (E.layout === "grid" || mob) openFocus(d.i, d.button);
        else if (Math.abs(E.pointer.x - d.startX) < 6 && Math.abs(E.pointer.y - d.startY) < 6) openFocus(d.i, d.button);
      }
      return;
    }
    if (E.orbitDrag) {
      const d = E.orbitDrag; E.orbitDrag = null;
      return;
    }
    if (E.shelf.dragStart) {
      const sh = E.shelf; const d = sh.dragStart; sh.dragStart = null; sh.dragging = false;
      if (sh.dragMoved || e.type === "pointercancel") { sh.T = Math.round(sh.T); sh.dragMoved = false; return; }
      if (d.target) {
        const v = Number(d.target.dataset.v);
        const r = wrapRel(v - sh.s, sh.total);
        if (Math.abs(r) < .5) openFocus(Number(d.target.dataset.vol), d.target);
        else sh.T = Math.round(sh.s + r);
      }
    }
  }
  function onPointerLeaveDoc() { E.pointer.inside = false; E.pointer.overUI = false; E.hover = -1; renderTip(-1); }

  function onWheel(e) {
    if (!homeActive() || E.focus) return;
    if (e.target.closest && e.target.closest(".hero-suggest,.focus-panel,.sheet-overlay,.myshelf-menu")) return;
    if (E.layout === "shelf") {
      const sh = E.shelf; const delta = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      sh.T += delta / (sh.ws + sh.gap) * .5;
      e.preventDefault();
      clearTimeout(sh.snapTimer);
      sh.snapTimer = setTimeout(() => { if (!sh.dragging) sh.T = Math.round(sh.T); }, 160);
    } else if (E.layout === "orbit") {
      const delta = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      E.phaseV = clamp(E.phaseV + delta * .00055, -3.4, 3.4);
      e.preventDefault();
    }
  }

  function onKeyDown(e) {
    if (!homeActive() || e.defaultPrevented) return;
    const tag = (e.target.tagName || "").toLowerCase();
    if (["input", "textarea", "select"].includes(tag) || e.target.isContentEditable) {
      if (e.key === "Escape" && $("#hero-suggest") && !$("#hero-suggest").hidden) { hideSuggest(); }
      return;
    }
    if (e.key === "/" && !E.focus && $("#hero-input") && !$("#home").hidden && !$(".sheet-overlay").offsetParent) {
      e.preventDefault(); $("#hero-input").focus(); $("#hero-input").select(); return;
    }
    if (E.layout === "shelf" && e.key === "ArrowLeft") { e.preventDefault(); shelfSetTarget(Math.round(E.shelf.T) - 1); }
    else if (E.layout === "shelf" && e.key === "ArrowRight") { e.preventDefault(); shelfSetTarget(Math.round(E.shelf.T) + 1); }
    else if (E.layout === "shelf" && (e.key === "Enter") && !e.target.closest("button")) { const vi = shelfCurrentVol(); if (vi !== null) openFocus(vi); }
  }

  // ------------------------------------------------------------------
  // Main loop
  // ------------------------------------------------------------------
  function updatePointerHover() {
    if (E.layout !== "orbit" && E.layout !== "grid") { if (E.hover !== -1) { E.hover = -1; renderTip(-1); } return; }
    if (!E.pointer.inside || E.pointer.overUI || E.focus) { if (E.hover !== -1) { E.hover = -1; renderTip(-1); } return; }
    const h = hoveredOrbitBook(E.pointer.x, E.pointer.y);
    E.hover = h;
    renderTip(h, E.pointer.x, E.pointer.y);
    if (!E.drag) setCursorState(h >= 0 ? "on-cover" : (E.cursor.state === "on-cover" ? "" : E.cursor.state));
  }
  function updateCursor(dt) {
    const ring = $("#cursor-ring");
    if (!ring) return;
    const k = 1 - Math.exp(-16 * clamp(dt, .001, .05));
    E.cursor.x += (E.cursor.tx - E.cursor.x) * k; E.cursor.y += (E.cursor.ty - E.cursor.y) * k;
    ring.style.transform = `translate3d(${E.cursor.x.toFixed(1)}px,${E.cursor.y.toFixed(1)}px,0)`;
  }
  function setCursorState(state) {
    if (E.cursor.state === state) return;
    E.cursor.state = state;
    const ring = $("#cursor-ring"), label = $("#cursor-label");
    if (!ring) return;
    ring.classList.remove("on-book", "on-spine", "on-btn", "on-cover");
    if (state) ring.classList.add(state);
    if (label) {
      const zh = PD.state.lang === "zh";
      let text = "";
      if (state === "on-cover") text = PD.state.view === "find" && !PD.app.isWorkspace() ? (zh ? "打开" : "OPEN") : (zh ? "打开" : "OPEN");
      if (state === "on-spine") text = "";
      label.textContent = text;
    }
  }

  function tick(now) {
    if (!E.running) { E.raf = null; return; }
    const dt = clamp((now - E.last) / 1000, .001, .033);
    E.last = now;
    if (E.layout === "shelf") {
      updateShelf(dt, now);
    } else {
      updatePointerHover();
      computeOrbitTargets(now, dt);
      updateBooks(dt);
    }
    updateCursor(dt);
    E.raf = requestAnimationFrame(tick);
  }
  function startLoop() {
    if (E.running) return;
    E.running = true; E.last = performance.now();
    if (E.raf === null) E.raf = requestAnimationFrame(tick);
  }
  function stopLoop() {
    E.running = false;
    if (E.raf !== null) { cancelAnimationFrame(E.raf); E.raf = null; }
  }

  // ------------------------------------------------------------------
  // Video
  // ------------------------------------------------------------------
  function syncVideo() {
    const video = $("#hero-video");
    if (!video) return;
    const shouldPlay = E.running && PD.state.view === "find" && !E.focus && !PD.reducedMotion.matches && !document.hidden && !PD.app.isWorkspace();
    if (shouldPlay) {
      video.muted = true;
      if (video.ended) video.currentTime = 0;
      const p = video.play(); if (p && p.catch) p.catch(() => {});
    } else {
      try { video.pause(); } catch { /* ignore */ }
    }
  }

  // ------------------------------------------------------------------
  // Search suggestions + hero form
  // ------------------------------------------------------------------
  let sugIndex = -1, sugItems = [];
  const VOLUME_KEYS = {
    "ai-learning": "ai artificial intelligence tutor tutoring education classroom student learning 人工智能 教育 学习 辅导 课堂 学生",
    "games-growth": "gaming games video game esports esport streamer streaming creator 游戏 电竞 电子游戏 主播 直播 游戏产业",
    "wealth-family": "wealth saving income finance financial literacy household money 财富 储蓄 收入 理财 家庭",
    "energy-grid": "energy solar wind storage battery electricity grid power 能源 太阳能 风能 储能 电网 电力",
    "health-ai": "health healthcare clinical diagnosis bias doctor patient medical 健康 医疗 诊断 医生 患者",
    "climate-response": "climate global warming heat sea level adaptation resilience 气候 变暖 高温 海平面 适应",
    "work-skills": "work remote hybrid productivity collaboration skills job 工作 远程办公 生产率 协作 技能 职业",
    "mind-thinking": "mind sleep memory attention cognition cognitive thinking brain 思维 睡眠 记忆 注意力 认知 大脑",
    "media-culture": "media culture music fandom platform identity representation 媒体 文化 音乐 粉丝 身份 传播",
    "cities-data": "cities city urban data green space pollution transport 城市 数据 绿地 污染 交通 城市生活",
  };
  function suggestionsFor(q) {
    const query = q.trim().toLowerCase();
    const items = [];
    if (query) {
      VOLUMES.forEach((v, i) => {
        const hay = [v.title.en, v.title.zh, v.desc.en, v.desc.zh, v.cat, VOLUME_KEYS[v.id] || ""].join(" ").toLowerCase();
        const promptText = [...v.prompts.en, ...v.prompts.zh].join(" ").toLowerCase();
        if (hay.includes(query) || promptText.includes(query)) items.push({ type: "volume", i, score: hay.split(query).length - 1 });
      });
      items.sort((a, b) => b.score - a.score);
    }
    items.splice(4);
    if (query) items.push({ type: "search", q: q.trim() });
    return items;
  }
  function renderSuggest() {
    const input = $("#hero-input"), box = $("#hero-suggest");
    if (!input || !box) return;
    const q = input.value || "";
    sugItems = suggestionsFor(q);
    sugIndex = sugItems.length ? 0 : -1;
    if (!q.trim()) { box.hidden = true; input.setAttribute("aria-expanded", "false"); return; }
    const zh = PD.state.lang === "zh";
    let html = "";
    sugItems.forEach((it, idx) => {
      if (it.type === "volume") {
        const v = VOLUMES[it.i];
        html += `<button type="button" class="sug-item" role="option" id="sug-${idx}" data-idx="${idx}" aria-selected="${idx === sugIndex}">
          <span class="sug-cover" style="--c:${v.cover}">${thumbSVG(v)}</span>
          <span><strong>${PD.highlight(volTitle(v), q)}</strong><small>${PD.highlight(volPrompts(v)[0], q)}</small></span>
          <span class="sug-kind">${esc(t("category." + v.cat))}</span></button>`;
      } else {
        html += `<button type="button" class="sug-item" role="option" id="sug-${idx}" data-idx="${idx}" aria-selected="${idx === sugIndex}">
          <span class="sug-cover" style="--c:var(--ink)"><svg viewBox="0 0 28 38" aria-hidden="true"><path d="M6 12h16M6 19h16M6 26h10" stroke="var(--paper)" stroke-width="2" stroke-linecap="round"/></svg></span>
          <span><strong>${zh ? "检索所有论文" : "Search all papers"}: “${PD.highlight(it.q, q)}”</strong><small>${zh ? "OpenAlex · Crossref · arXiv · PubMed；按相关度筛选，不凑数" : "OpenAlex · Crossref · arXiv · PubMed; relevance-gated, never padded"}</small></span>
          <span class="sug-kind">${zh ? "回车" : "Enter"}</span></button>`;
      }
    });
    if (!sugItems.some((x) => x.type === "volume")) html += `<div class="sug-empty">${zh ? "没有匹配的主题册，按 Enter 直接检索所有论文。" : "No field volume matches — press Enter to search all papers."}</div>`;
    html += `<div class="sug-foot">${zh ? "↑↓ 选择 · Enter 确认 · Esc 关闭" : "↑↓ to choose · Enter to confirm · Esc to close"}</div>`;
    box.innerHTML = html;
    box.hidden = false; input.setAttribute("aria-expanded", "true");
    $$(".sug-item", box).forEach((el) => {
      el.addEventListener("mousedown", (e) => { e.preventDefault(); chooseSuggest(Number(el.dataset.idx)); });
    });
  }
  function hideSuggest() {
    const box = $("#hero-suggest"), input = $("#hero-input");
    if (box) box.hidden = true; if (input) input.setAttribute("aria-expanded", "false");
    sugIndex = -1;
  }
  function moveSuggest(delta) {
    if (!sugItems.length) return;
    sugIndex = (sugIndex + delta + sugItems.length) % sugItems.length;
    $$("#hero-suggest .sug-item").forEach((el, i) => el.setAttribute("aria-selected", String(i === sugIndex)));
    const active = $(`#hero-suggest .sug-item[data-idx="${sugIndex}"]`);
    if (active) active.scrollIntoView({ block: "nearest" });
  }
  function chooseSuggest(idx) {
    const it = sugItems[idx]; if (!it) return;
    const input = $("#hero-input");
    if (it.type === "volume") {
      const v = VOLUMES[it.i]; const p = volPrompts(v)[0];
      if (input) input.value = p;
      hideSuggest();
      openFocus(it.i, input);
    } else {
      hideSuggest();
      const q = input.value.trim(); if (q) PD.app.runSearch(q);
    }
  }
  function setupHeroSearch() {
    const form = $("#hero-search"), input = $("#hero-input");
    if (!form || !input) return;
    input.addEventListener("input", renderSuggest);
    input.addEventListener("focus", () => { if (input.value.trim()) renderSuggest(); if (PD.companion) PD.companion.show("listen", t("companion.listening"), { duration: 3200, silent: true }); });
    input.addEventListener("keydown", (e) => {
      if (e.isComposing) return;
      if (e.key === "ArrowDown") { e.preventDefault(); if ($("#hero-suggest").hidden) renderSuggest(); else moveSuggest(1); }
      else if (e.key === "ArrowUp") { e.preventDefault(); moveSuggest(-1); }
      else if (e.key === "Escape") { hideSuggest(); }
      else if (e.key === "Enter") {
        if (sugIndex >= 0 && sugItems[sugIndex] && sugItems[sugIndex].type === "volume") { e.preventDefault(); chooseSuggest(sugIndex); }
      }
    });
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const q = input.value.trim(); if (!q) { input.focus(); return; }
      hideSuggest(); PD.app.runSearch(q);
    });
    document.addEventListener("pointerdown", (e) => { if (!e.target.closest("#hero-search,#hero-suggest")) hideSuggest(); });
  }

  // ------------------------------------------------------------------
  // Focus
  // ------------------------------------------------------------------
  function focusPanelMarkup(vi) {
    const vol = VOLUMES[vi], zh = PD.state.lang === "zh";
    const prompts = volPrompts(vol);
    const sel = clamp(E.focusPromptIndex, 0, prompts.length - 1);
    return `
      <button type="button" class="circled-btn focus-close" id="focus-close" aria-label="${esc(t("focus.close"))}">${PD.icon("close")}</button>
      <article class="focus-panel" id="focus-panel">
        <div class="fp-line"><div class="fp-inner fp-kicker">${esc(t("focus.kicker", { n: vol.num }))}</div></div>
        <div class="fp-line"><h2 class="fp-inner fp-title" id="focus-title">${esc(volTitle(vol))}</h2></div>
        <div class="fp-line"><p class="fp-inner fp-sub">${esc(volDesc(vol))}</p></div>
        <div class="fp-line"><div class="fp-inner fp-meta"><span>${prompts.length} ${esc(t("focus.meta1"))}</span><span>${esc(t("focus.meta2"))}</span><span>${esc(t("focus.meta3"))}</span></div></div>
        <div class="fp-line"><div class="fp-inner fp-prompts-label">${esc(t("focus.prompts"))}</div></div>
        <div class="fp-line"><div class="fp-inner fp-prompts" role="group" aria-label="${esc(t("focus.prompts"))}">
          ${prompts.map((p, i) => `<button type="button" class="prompt-btn" data-p="${i}" aria-pressed="${i === sel}"><span>${esc(p)}</span>${PD.icon("arrow")}</button>`).join("")}
        </div></div>
        <div class="fp-line"><div class="fp-inner fp-actions">
          <button type="button" class="pill black" id="focus-go"><span>${esc(t("focus.search"))}</span>${PD.icon("arrow")}</button>
          <button type="button" class="pill" id="focus-edit">${esc(t("focus.edit"))}</button>
        </div></div>
        <p class="fp-note" id="focus-note"></p>
      </article>
      <nav class="focus-nav" aria-label="Field volumes">
        <button type="button" class="circled-btn" id="focus-prev" aria-label="${esc(t("focus.prev"))}">${PD.icon("left")}</button>
        <span class="focus-count" id="focus-count"></span>
        <button type="button" class="circled-btn" id="focus-next" aria-label="${esc(t("focus.next"))}">${PD.icon("right")}</button>
      </nav>`;
  }
  function openFocus(vi, trigger) {
    if (vi === null || vi === undefined || !VOLUMES[vi]) return;
    if (E.focus) { switchFocusTo(vi); return; }
    if (PD.companion) PD.companion.wake();
    E.focusPromptIndex = 0;
    E.focus = { index: vi, openAt: performance.now() + (PD.reducedMotion.matches ? 0 : 620) };
    E.focusReturn = trigger || document.activeElement;
    PD.state.currentFocusIndex = vi;
    document.body.classList.add("focus-open");
    const overlay = $("#focus-overlay");
    overlay.getAnimations().forEach((a) => a.cancel());
    overlay.innerHTML = focusPanelMarkup(vi);
    overlay.hidden = false;
    bindFocus();
    requestAnimationFrame(() => { PD.maskIn(overlay, ".fp-inner", { delay: PD.reducedMotion.matches ? 0 : 180, step: 55, duration: 780 }); });
    syncVideo();
    const close = $("#focus-close"); if (close) close.focus({ preventScroll: true });
    document.body.classList.add("modal-open");
    updateFocusNav();
    renderTip(-1);
    setCursorState("on-cover");
  }
  function focusActiveList() { return activeIndices(); }
  function updateFocusNav() {
    if (!E.focus) return;
    const count = $("#focus-count"); const list = focusActiveList();
    const pos = list.indexOf(E.focus.index);
    if (count) count.textContent = t("focus.counter", { a: (pos >= 0 ? pos : 0) + 1, b: list.length });
  }
  function bindFocus() {
    const overlay = $("#focus-overlay");
    $(".focus-close", overlay)?.addEventListener("click", closeFocus);
    $("#focus-prev", overlay)?.addEventListener("click", () => focusStep(-1));
    $("#focus-next", overlay)?.addEventListener("click", () => focusStep(1));
    $$(".prompt-btn", overlay).forEach((btn) => btn.addEventListener("click", () => {
      E.focusPromptIndex = Number(btn.dataset.p);
      $$(".prompt-btn", overlay).forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
      const note = $("#focus-note");
      if (note) note.textContent = "";
    }));
    $("#focus-go", overlay)?.addEventListener("click", () => {
      const vol = VOLUMES[E.focus.index]; const prompt = volPrompts(vol)[clamp(E.focusPromptIndex, 0, volPrompts(vol).length - 1)];
      const rect = E.focusRect();
      PD.app.searchFromFocus(prompt, rect, vol);
    });
    $("#focus-edit", overlay)?.addEventListener("click", () => {
      const vol = VOLUMES[E.focus.index]; const prompt = volPrompts(vol)[clamp(E.focusPromptIndex, 0, volPrompts(vol).length - 1)];
      closeFocus(true);
      const hi = $("#hero-input");
      if (hi) { hi.value = prompt; hi.focus(); hi.setSelectionRange(prompt.length, prompt.length); }
      if (PD.mobile()) { const ws = $("#compact-search"); if (ws) { const qi = $("#query-input"); if (qi) { qi.value = prompt; } } }
    });
    overlay.addEventListener("pointerdown", (e) => { if (e.target === overlay) closeFocus(); });
    overlay.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { e.preventDefault(); closeFocus(); }
      else if (e.key === "ArrowLeft" && !e.target.closest("input,textarea")) { e.preventDefault(); focusStep(-1); }
      else if (e.key === "ArrowRight" && !e.target.closest("input,textarea")) { e.preventDefault(); focusStep(1); }
      else if (e.key === "Tab") trapFocus(e, overlay);
    });
  }
  function trapFocus(e, root) {
    const focusables = $$("button:not(:disabled),a[href],input,select,textarea,[tabindex]:not([tabindex='-1'])", root).filter((el) => el.offsetParent !== null);
    if (!focusables.length) return;
    const first = focusables[0], last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  function focusStep(delta) {
    if (!E.focus) return;
    const list = focusActiveList(); if (!list.length) return;
    const pos = Math.max(0, list.indexOf(E.focus.index));
    const next = list[(pos + delta + list.length) % list.length];
    switchFocusTo(next);
  }
  function switchFocusTo(vi) {
    if (!E.focus) { openFocus(vi); return; }
    E.focus.index = vi; E.focus.openAt = performance.now() + (PD.reducedMotion.matches ? 0 : 420); E.focusPromptIndex = 0;
    PD.state.currentFocusIndex = vi;
    const overlay = $("#focus-overlay");
    overlay.innerHTML = focusPanelMarkup(vi);
    bindFocus(); updateFocusNav();
    requestAnimationFrame(() => PD.maskIn(overlay, ".fp-inner", { delay: PD.reducedMotion.matches ? 0 : 140, step: 45, duration: 680 }));
    const close = $("#focus-close"); if (close) close.focus({ preventScroll: true });
  }
  function closeFocus(silent) {
    if (!E.focus) return;
    const trigger = E.focusReturn, overlay = $("#focus-overlay");
    E.focus = null; E.focusReturn = null;
    document.body.classList.remove("focus-open", "modal-open");
    if (!silent && overlay && !PD.reducedMotion.matches) {
      try {
        const anim = overlay.animate([{ clipPath: "inset(0 0 0 0)" }, { clipPath: "inset(0 0 100% 0)" }], { duration: 380, easing: "cubic-bezier(.4,0,.2,1)", fill: "both" });
        anim.onfinish = () => { overlay.hidden = true; overlay.getAnimations().forEach((a) => a.cancel()); };
      } catch { overlay.hidden = true; }
    } else if (overlay) overlay.hidden = true;
    if (!silent) {
      if (trigger && document.contains(trigger) && trigger.getClientRects().length) { try { trigger.focus({ preventScroll: true }); } catch { /* ignore */ } }
      else { const h = $("#hero-input"); if (h && homeActive() && !PD.app.isWorkspace()) h.focus({ preventScroll: true }); }
    }
    syncVideo();
  }
  E.focusRect = function () {
    if (!E.focus) return { left: E.W / 2 - E.BW / 2, top: E.H / 2 - E.BH / 2, width: E.BW, height: E.BH };
    const b = E.books[E.focus.index], c = b.c;
    return { left: c.x - E.BW * c.s / 2, top: c.y - E.BH * c.s / 2, width: E.BW * c.s, height: E.BH * c.s };
  };
  PD.home = {
    openFocus, closeFocus, focusStep, isOpen: () => !!E.focus, focusRect: E.focusRect,
  };

  // ------------------------------------------------------------------
  // My Shelf
  // ------------------------------------------------------------------
  function flyToShelf(paper, sourceEl) {
    if (PD.reducedMotion.matches || PD.mobile() || !sourceEl) return;
    const pill = $("#myshelf-pill"); if (!pill) return;
    const from = sourceEl.getBoundingClientRect(), to = pill.getBoundingClientRect();
    const vol = paperPalette(paper);
    const clone = document.createElement("div");
    clone.className = "fly-cover";
    clone.style.cssText = `position:fixed;left:0;top:0;width:42px;height:56px;z-index:135;pointer-events:none;border-radius:2px 4px 4px 2px;overflow:hidden;box-shadow:0 8px 18px rgba(20,20,20,.25);background:${vol.cover}`;
    clone.innerHTML = thumbSVG(vol, 42, 56);
    document.body.appendChild(clone);
    const sx = from.left + from.width / 2 - 21, sy = from.top + from.height / 2 - 28;
    const ex = to.left + to.width / 2 - 21, ey = to.top + to.height / 2 - 28;
    const cx = (sx + ex) / 2, cy = Math.min(sy, ey) - 120;
    const dur = 900, start = performance.now();
    function step(now) {
      const p = clamp((now - start) / dur, 0, 1), e = 1 - Math.pow(1 - p, 3);
      const x = (1 - e) * (1 - e) * sx + 2 * (1 - e) * e * cx + e * e * ex;
      const y = (1 - e) * (1 - e) * sy + 2 * (1 - e) * e * cy + e * e * ey;
      clone.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) rotate(${(e * 22).toFixed(1)}deg) scale(${(1 - e * .82).toFixed(3)})`;
      if (p < 1) requestAnimationFrame(step); else { clone.remove(); pill.classList.remove("bump"); void pill.offsetWidth; pill.classList.add("bump"); }
    }
    requestAnimationFrame(step);
  }
  function shelfCount(n) {
    const el = $("#myshelf-count"); if (el) el.textContent = String(n || 0);
    paintShelfMenu();
  }
  function paintShelfMenu() {
    const menu = $("#myshelf-menu"); if (!menu || menu.hidden) return;
    const papers = (PD.state.library && PD.state.library.papers) || [];
    const zh = PD.state.lang === "zh";
    let html = `<h3 class="lbl">${esc(t("shelf.my"))} · ${papers.length}</h3>`;
    if (!papers.length) html += `<p class="myshelf-empty">${esc(zh ? "书架还是空的。找到论文后点“收藏”，它会落在 My Shelf 里。" : "Your shelf is empty. Save a paper and its index plate will fly in here.")}</p>`;
    else html += `<div class="myshelf-menu-list">${papers.slice(0, 8).map((it) => {
      const p = it.paper || {}; const vol = paperPalette(p);
      return `<button type="button" class="myshelf-item" data-paper="${esc(p.id || it.paper_id)}">
        <span style="width:42px;height:56px;display:block;border-radius:2px 4px 4px 2px;overflow:hidden">${thumbSVG(vol, 42, 56)}</span>
        <span><strong>${esc(PD.truncate(p.title || "", 82))}</strong><small>${esc([p.year, p.venue || PD.host(p.url), p.type].filter(Boolean).join(" · "))}</small></span></button>`;
    }).join("")}</div>`;
    html += `<div class="menu-foot"><button type="button" class="box" data-shelf-act="library">${esc(t("nav.library"))}</button><button type="button" class="box" data-shelf-act="compare">${esc(t("nav.compare"))}</button></div>`;
    menu.innerHTML = html;
    $$(".myshelf-item", menu).forEach((b) => b.addEventListener("click", () => {
      menu.hidden = true; $("#myshelf-pill").setAttribute("aria-expanded", "false");
      PD.app.openPaper(b.dataset.paper, b);
    }));
    $('[data-shelf-act="library"]', menu)?.addEventListener("click", () => { menu.hidden = true; $("#myshelf-pill").setAttribute("aria-expanded", "false"); PD.app.navigate("library"); });
    $('[data-shelf-act="compare"]', menu)?.addEventListener("click", () => { menu.hidden = true; $("#myshelf-pill").setAttribute("aria-expanded", "false"); PD.app.navigate("compare"); });
  }
  function bindMyShelf() {
    const pill = $("#myshelf-pill"), menu = $("#myshelf-menu");
    if (!pill || !menu) return;
    pill.addEventListener("click", (e) => {
      e.stopPropagation();
      if (PD.studio.openShelf()) return;
      const open = menu.hidden;
      menu.hidden = !open; pill.setAttribute("aria-expanded", String(open));
      if (open) paintShelfMenu();
    });
    document.addEventListener("pointerdown", (e) => { if (!menu.hidden && !e.target.closest("#myshelf-menu,#myshelf-pill")) { menu.hidden = true; pill.setAttribute("aria-expanded", "false"); } });
    PD.on("langchange", paintShelfMenu);
  }

  // ------------------------------------------------------------------
  // Enter / leave / layout / init
  // ------------------------------------------------------------------
  E.enter = function () {
    PD.state.view = "find";
    if (!E.initialized) init();
    E.active = activeIndices();
    ringPts = {};
    if (E.layout === "shelf" && !E.shelf.books.length) buildShelf();
    E.introAt = performance.now();
    startLoop(); syncVideo();
  };
  E.leave = function () {
    stopLoop(); syncVideo();
    if (E.focus) closeFocus(true);
    setCursorState("");
    renderTip(-1);
  };
  E.setLayout = function (layout) {
    if (!["orbit", "shelf", "grid"].includes(layout)) layout = "orbit";
    E.layout = layout; PD.state.layout = layout;
    updateGridClasses();
    if (layout === "shelf") { buildShelf(); }
    else { E.layoutKick = performance.now(); E.BW = 0; resize(); }
    E.hover = -1; renderTip(-1);
    syncVideo();
  };
  E.setLayoutSilent = function (layout) {
    E.layout = layout; PD.state.layout = layout; updateGridClasses();
  };
  E.refreshLanguage = function () {
    buildChips(); buildMiniBook();
    ringPts = {};
    E.books.forEach((b, i) => {
      const vol = VOLUMES[i];
      b.el.setAttribute("aria-label", (PD.state.lang === "zh" ? "打开主题册：" : "Open field volume: ") + volTitle(vol));
      b.el.querySelector(".cover-title").textContent = volTitle(vol);
      b.el.querySelector(".page1").innerHTML = pageInner(vol);
    });
    if (E.layout === "shelf") {
      const position = E.shelf.T;
      buildShelf();
      E.shelf.s = E.shelf.T = position;
    }
    if (E.focus) { const vi = E.focus.index; switchFocusTo(vi); }
    updateGridClasses();
    setCursorState("");
  };
  E.shelfSetTarget = shelfSetTarget;
  E.shelfCurrentVol = shelfCurrentVol;
  E.flyToShelf = flyToShelf;
  E.shelfCount = shelfCount;

  function bindLayoutSwitch() {
    $$("#layout-switch button").forEach((btn) => btn.addEventListener("click", () => E.setLayout(btn.dataset.layout)));
    $("#hero-cta")?.addEventListener("click", () => { E.setLayout(E.layout === "orbit" ? "grid" : "orbit"); });
    $("#shelf-prev")?.addEventListener("click", () => shelfSetTarget(Math.round(E.shelf.T) - 1));
    $("#shelf-next")?.addEventListener("click", () => shelfSetTarget(Math.round(E.shelf.T) + 1));
    $("#play-ring")?.addEventListener("click", () => { const vi = shelfCurrentVol(); if (vi !== null) openFocus(vi, $("#play-ring")); });
    $("#shelf-caption")?.addEventListener("click", () => { const vi = Number($("#shelf-caption").dataset.vol); if (!Number.isNaN(vi)) openFocus(vi, $("#shelf-caption")); });
  }

  function init() {
    if (E.initialized) return;
    E.initialized = true;
    buildOrbitBooks();
    buildChips();
    resize();
    buildMiniBook();
    setupHeroSearch();
    bindLayoutSwitch();
    bindMyShelf();
    E.active = activeIndices();
    updateGridClasses();
    window.addEventListener("resize", PD.debounce(resize, 80));
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: false });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    window.addEventListener("pointercancel", onPointerUp, { passive: true });
    document.addEventListener("pointerleave", onPointerLeaveDoc);
    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("visibilitychange", syncVideo);
    reducedMotionListener();
    PD.on("langchange", E.refreshLanguage);
    // Clicking a book: open focus if not suppressed by a drag
    $("#book-stage").addEventListener("click", (e) => {
      if (performance.now() < (E.suppressClickUntil || 0)) { e.preventDefault(); return; }
      const b = e.target.closest(".book3d");
      if (b) { const i = Number(b.dataset.i); if (E.active.includes(i) && !E.drag) openFocus(i, b); }
    });
    $("#book-stage").addEventListener("contextmenu", (e) => e.preventDefault());
    // Make sure buttons don't trigger native click open after empty-space drags
    startLoop();
  }
  function reducedMotionListener() {
    const handler = () => { syncVideo(); if (PD.reducedMotion.matches) { E.phaseV = 0; E.shelf.T = Math.round(E.shelf.s); } };
    if (PD.reducedMotion.addEventListener) PD.reducedMotion.addEventListener("change", handler);
  }
  PD.home.init = init;
  PD.home.engine = E;
})();
