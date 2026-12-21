/* Original Paper Den v2 field titles and hand-drawn cover artwork. */
(() => {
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

window.DEN_VOLUMES = VOLUMES;
window.DEN_ART = ART;
})();
