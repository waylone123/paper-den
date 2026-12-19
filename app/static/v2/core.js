/* Paper Den v2 core: i18n, API/SSE, theme, toast, shared helpers. */
(function () {
  "use strict";
  const PD = (window.PD = window.PD || {});
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  PD.$ = $;
  PD.$$ = $$;

  const I18N = {
    en: {
      "nav.finder": "Find papers", "nav.compare": "Compare", "nav.library": "Library", "nav.prefs": "Preferences",
      "brand.cn": "论文手账", "brand.en": "Paper Den",
      "shelf.my": "My Shelf",
      "home.searchLabel": "Search papers or topics", "home.searchPlaceholder": "Search papers or topics…",
      "home.go": "Find papers", "home.stop": "Stop",
      "home.line1": "Every answer starts", "home.line2a": "with a", "home.line2b": "question.",
      "home.sub": "A source-grounded paper finder for curious students. Real scholarly sources, honest gaps, and a shelf that remembers.",
      "home.cta": "Browse field volumes", "home.hintOrbit": "Drag a book to throw · Scroll to orbit · Click to open",
      "home.hintShelf": "Scroll, drag or use arrow keys · Click the open cover to search", "home.hintGrid": "Click a field volume to pick a research question",
      "home.shuffle": "Shelf shuffled", "home.throw1": "Nice throw.", "home.throw2": "It always comes back.", "home.throw3": "Gravity: optional.",
      "layout.orbit": "Orbit", "layout.shelf": "Shelf", "layout.grid": "Grid",
      "category.all": "All", "category.ai": "AI & Learning", "category.economy": "Economy & Work", "category.health": "Health & Life",
      "category.climate": "Climate & Energy", "category.society": "Society & Media",
      "meta.volumes": "{n} field volumes · {s} academic sources",
      "sort.relevance": "Most relevant", "sort.newest": "Newest", "sort.cited": "Most cited",
      "filter.year": "Year range", "filter.yearsAll": "All years", "filter.years5": "Last 5 years", "filter.years10": "Last 10 years",
      "filter.yearsCustom": "Custom…", "filter.apply": "Apply", "filter.peer": "Peer-reviewed only",
      "results.loadMore": "Load more", "results.edit": "Edit question",
      "log.title": "Search trail",
      "focus.close": "Close", "focus.prev": "Previous", "focus.next": "Next", "focus.search": "Find papers for this question",
      "focus.edit": "Edit in search box", "focus.prompts": "Try one of these questions", "focus.meta1": "Curated prompts", "focus.meta2": "Live sources",
      "focus.meta3": "Abstract + OA text", "focus.counter": "{a} / {b}",
      "focus.kicker": "Paper Den field volume · {n}", "focus.sub": "A field notebook for questions worth chasing.",
      "search.working": "Understanding the question and searching public scholarly sources…",
      "search.clarifyKicker": "One quick question before searching",
      "search.clarifyOrig": "Your words: “{q}”",
      "search.skip": "Skip and search the most common direction →",
      "search.edit": "Edit question",
      "clarify.loading": "Searching “{q}”…",
      "status.sources": "Sources", "status.offline": "Offline samples", "status.fromHistory": "From history",
      "results.found": "Papers for “{q}”", "results.foundResolved": "Papers for “{q}”",
      "results.showing": "Showing {shown} of {total}", "results.noResults": "No papers passed the relevance check",
      "banner.broad": "Broad default direction — some results may be loose matches. Pick a direction above to narrow them.",
      "banner.clarified": "Searched using the direction “{label}”.",
      "banner.offline": "Online scholarly sources could not be reached. Showing bundled offline samples instead — not live results.",
      "banner.filters": "{n} relevant paper(s) were excluded by the current year or peer-review filters.",
      "terms.label": "Key terms", "terms.source": "Source: {s}", "terms.attribution": "Wikipedia text is available under CC BY-SA 4.0.",
      "terms.none": "No reliable definition was found for the key terms.",
      "quickread.title": "Quick read", "quickread.refresh": "Refresh", "quickread.original": "Abstract", "quickread.abstractShort": "Abstract",
      "quickread.abstract": "Read the abstract",
      "abstract.title": "Abstract", "abstract.missing": "No abstract was provided for this record. Treat it as a bibliographic lead — its findings have not been assessed here.",
      "evidence.title": "Evidence by dimension", "ev.object": "Research object", "ev.methods": "Methods", "ev.results": "Results", "ev.limitations": "Limitations",
      "ev.notReported": "Not reported in the abstract.", "ev.noSource": "No abstract or full text is available yet.",
      "fulltext.noAccess": "No open full text", "fulltext.fetch": "Try open-access full text", "fulltext.loading": "Looking for open-access full text…",
      "fulltext.failed": "Open-access full text could not be retrieved ({e}). The abstract is shown instead.",
      "fulltext.loaded": "Open-access full text loaded ({n} characters). Evidence below now draws on the article text.",
      "ft.ok": "Full text loaded", "ft.none": "Abstract only", "ft.error": "Full text unavailable", "ft.basis": "Basis: {b}",
      "basis.abstract": "abstract", "basis.fulltext": "open-access full text", "basis.none": "no text",
      "detail.abstract": "Abstract (original)", "detail.saveNote": "Save note", "detail.noteSaved": "Note saved", "detail.notePlaceholder": "Why does this paper matter to your question? Write a note…",
      "detail.saved": "On your shelf", "detail.save": "Save to My Shelf", "detail.remove": "Remove", "detail.unsaved": "Removed from My Shelf",
      "detail.addA": "Set as A", "detail.addB": "Set as B", "detail.aSet": "Set as A ✓", "detail.bSet": "Set as B ✓",
      "detail.openDoi": "Open DOI", "detail.openOriginal": "Open original", "detail.noLink": "No external link",
      "detail.terms": "Terms in this paper", "detail.indexCap": "Paper Den index plate · generated illustration, not the publisher's cover",
      "detail.more": "More", "detail.copyCitation": "Copy citation", "detail.copied": "Citation copied",
      "detail.authors": "Authors", "detail.venue": "Venue", "detail.year": "Year", "detail.type": "Type", "detail.doi": "DOI", "detail.citations": "Cited by",
      "detail.loading": "Opening paper…", "detail.failed": "This paper could not be loaded.",
      "type.journal-article": "Journal article", "type.review": "Review", "type.conference": "Conference paper", "type.preprint": "Preprint",
      "type.thesis": "Thesis", "type.book-chapter": "Book chapter", "type.book": "Book", "type.report": "Report",
      "type.web-summary": "Web summary", "type.note": "Note", "type.other": "Other",
      "badge.peer": "Peer-reviewed", "badge.preprint": "Not peer-reviewed", "badge.oa": "Open access", "badge.titleOnly": "Title-only record",
      "badge.unknown": "Review status unknown",
      "why.label": "Matched", "why.none": "Related to the topic",
      "action.read": "Quick read & details", "action.readShort": "Read", "action.save": "Save", "action.saved": "Saved ✓",
      "action.setA": "A", "action.setB": "B", "action.setATitle": "Set as comparison source A", "action.setBTitle": "Set as comparison source B",
      "empty.title": "No paper directly answers this yet", "empty.body": "Try a more specific question, relax the year or peer-review filter, or pick a research direction from the homepage.",
      "empty.tryBroad": "Retry with a shorter query", "empty.home": "Back to field volumes",
      "compare.title": "Compare two papers", "compare.sub": "Put two different papers side by side. Each column keeps its own abstract or open-access text; missing details are labelled, never filled in.",
      "compare.pickA": "Paper A", "compare.pickB": "Paper B", "compare.pickPlaceholder": "Choose a saved or recent paper…", "compare.noPapers": "No papers yet. Search and save papers first, or open them from results with A / B.",
      "compare.emptyTitle": "Pick two papers to compare", "compare.emptyBody": "Search for a question, then press A and B on two different papers. Saved papers from your shelf can also be picked here.",
      "compare.find": "Find papers", "compare.library": "Open library", "compare.swap": "Swap A ↔ B",
      "compare.dim.object": "Research object", "compare.dim.methods": "Methods", "compare.dim.results": "Results", "compare.dim.limitations": "Limitations",
      "compare.missingAbstract": "Not reported in the abstract.", "compare.missingNoText": "No abstract or open-access text is available for this paper.",
      "compare.noteLabel": "Note for next time", "compare.notePlaceholder": "What do you want to check when you come back?", "compare.save": "Save comparison", "compare.saved": "Comparison saved",
      "compare.fulltextHint": "Try open-access full text for both papers to fill in more dimensions.", "compare.fetchBoth": "Try open-access full text", "compare.needTwo": "Choose two different papers.",
      "compare.readA": "Open source", "compare.thread": "same dimension",
      "library.title": "Your library", "library.sub": "Saved papers, notes, collections, comparisons and recent searches live in this local notebook. No account needed; export a JSON backup whenever you like.",
      "library.export": "Export JSON", "library.import": "Import JSON", "library.imported": "Imported: {papers} papers, {saved} saved items, {comparisons} comparisons", "library.importFailed": "Import failed",
      "library.collections": "Collections", "library.all": "All saved", "library.newCollection": "New collection name", "library.addCollection": "Add",
      "library.saved": "Saved papers", "library.savedCount": "{n} saved", "library.emptySaved": "Nothing saved yet. Search for papers and press Save — they will appear here, with notes and collections.",
      "library.comparisons": "Saved comparisons", "library.emptyComparisons": "No comparisons saved yet. Set A and B on two papers, then save the comparison.",
      "library.history": "Recent searches", "library.emptyHistory": "No searches yet.", "library.clearHistory": "Clear history",
      "library.notePlaceholder": "Write a note…", "library.saveNote": "Save note", "library.unsave": "Remove", "library.removed": "Removed from shelf",
      "library.openCompare": "Open", "library.delete": "Delete", "library.copied": "Copied",
      "prefs.title": "Preferences", "prefs.sub": "Small choices about how Paper Den looks and who keeps you company while you read.",
      "prefs.partner": "Research partner", "prefs.partnerDesc": "Pick a main companion, give it a name, and choose how helpers join in. Companions never change what you can search or read.",
      "prefs.mode": "Companion mode", "prefs.mode.team": "Team", "prefs.mode.solo": "Solo", "prefs.mode.hidden": "Hidden",
      "prefs.mode.team.desc": "Main companion plus one helper for matching tasks.", "prefs.mode.solo.desc": "Only your main companion responds.", "prefs.mode.hidden.desc": "Companions are hidden; every control still works.",
      "prefs.name": "Name your companion", "prefs.saveName": "Save name", "prefs.nameSaved": "Name saved",
      "prefs.appearance": "Appearance & motion", "prefs.theme": "Theme", "prefs.theme.auto": "Auto", "prefs.theme.light": "Light", "prefs.theme.dark": "Dark",
      "prefs.lang": "Interface language", "prefs.langDesc": "Buttons and labels follow this switch. Questions, quick reads and term explanations follow the language of your question.",
      "prefs.motion": "Ambient motion follows your system's “reduce motion” preference: the hero video is replaced by its poster, books snap instead of flying, and paper sheets open instantly.",
      "prefs.status": "Current research status", "prefs.status.answers": "Explanations", "prefs.status.sources": "Paper sources", "prefs.status.storage": "Storage",
      "prefs.status.rules": "Rules + public translation", "prefs.status.llm": "LLM-assisted translation", "prefs.status.sourcesValue": "OpenAlex · Crossref · arXiv · PubMed", "prefs.status.storageValue": "Local SQLite + JSON backup",
      "prefs.status.note": "No API key is required. Public scholarly sources are queried live; when they are unreachable, bundled offline samples are labelled clearly.",
      "prefs.pet.Dog": "Paper dog", "prefs.pet.Gecko": "Gecko", "prefs.pet.Ray": "Ray", "prefs.pet.Silkworm": "Silkworm", "prefs.pet.Magpie": "Magpie",
      "error.service": "The research service is temporarily unavailable. Your question is kept here — try again in a moment.",
      "error.network": "The connection was interrupted. Your question is kept here — try again.", "error.stream": "The research stream was interrupted before it finished. Your question is kept — try again.",
      "error.generic": "Something went wrong while searching. Please try again.", "error.rate": "Too many requests just now. Wait a moment and try again.",
      "stop.done": "Live search stopped. You can edit the question and search again.", "search.stopped": "Stopped",
      "status.ready": "Ready", "status.running": "Searching", "status.complete": "Done", "status.stopped": "Stopped", "status.failed": "Failed",
      "node.planner": "Planner", "node.researcher": "Researcher", "node.evaluator": "Evaluator", "node.responder": "Responder", "node.error_handler": "Error handler",
      "node.planner.desc": "Reads the question, language and clarity; plans source queries.",
      "node.researcher.desc": "Queries public scholarly sources in parallel; records real queries and hits.",
      "node.evaluator.desc": "Applies anchor terms, coverage thresholds and filters; rejects weak matches.",
      "node.responder.desc": "Assembles the result list, messages and term seeds.",
      "node.error_handler.desc": "Explains invalid input, source outages or offline fallback.",
      "node.skipped": "Skipped",
      "log.candidates": "Candidates", "log.kept": "Kept", "log.evaluated": "Evaluated", "log.rejected": "Rejected", "log.beforeFilters": "Before filters",
      "log.query": "Query", "log.hits": "Hits", "log.time": "Time", "log.status": "Status", "log.include": "Since / Until", "log.error": "Error",
      "log.reject.missing_anchor": "missing anchor term", "log.reject.low_coverage": "coverage below threshold", "log.reject.no_title_evidence": "no evidence in title",
      "log.why": "Why these results", "log.whyText": "Every result must contain the anchor terms and pass the coverage threshold; otherwise it is rejected instead of padded into the list.",
      "log.questions": "Planned sub-queries", "log.noQuestions": "—",
      "companion.listening": "I'm listening — take your time.", "companion.found": "{n} source{s} ready — tap a numbered bookmark.", "companion.none": "No source this time — want to rephrase it?",
      "companion.saved": "Saved to your shelf.", "companion.compare": "Two papers side by side — I tied the matching dimension.", "companion.rest": "Resting nearby while you read.",
      "toast.copied": "Copied", "toast.copiedFmt": "Copied", "toast.failed": "That didn't work. Please try again.",
      "common.close": "Close", "common.cancel": "Cancel", "common.save": "Save", "common.delete": "Delete", "common.loading": "Loading…", "common.yes": "Yes", "common.no": "No",
      "common.langSwitch": "中文", "common.langName": "English",
      "theme.auto": "Auto", "theme.light": "Light", "theme.dark": "Dark",
      "months": "Jan,Feb,Mar,Apr,May,Jun,Jul,Aug,Sep,Oct,Nov,Dec"
    },
    zh: {
      "nav.finder": "找论文", "nav.compare": "对读", "nav.library": "资料库", "nav.prefs": "偏好",
      "brand.cn": "论文手账", "brand.en": "Paper Den",
      "shelf.my": "我的书架",
      "home.searchLabel": "搜索论文或主题", "home.searchPlaceholder": "搜索论文或主题…",
      "home.go": "找论文", "home.stop": "停止",
      "home.line1": "每一个答案，都从", "home.line2a": "一个", "home.line2b": "问题开始。",
      "home.sub": "为好奇的学生准备的找论文工具。真实学术来源、如实说明的缺口，还有一个记得你读过什么的书架。",
      "home.cta": "浏览主题册", "home.hintOrbit": "拖动书本可以抛出去 · 滚轮环绕 · 点击打开",
      "home.hintShelf": "滚轮、拖动或方向键切换 · 点击翻开的封面去找论文", "home.hintGrid": "点击主题册，挑一个想查的问题",
      "home.shuffle": "书架已重新排列", "home.throw1": "漂亮的一抛。", "home.throw2": "它总会回来的。", "home.throw3": "重力：可选。",
      "layout.orbit": "环绕", "layout.shelf": "书架", "layout.grid": "网格",
      "category.all": "全部", "category.ai": "AI 与学习", "category.economy": "经济与工作", "category.health": "健康与生活",
      "category.climate": "气候与能源", "category.society": "社会与媒体",
      "meta.volumes": "{n} 本主题册 · {s} 个学术来源",
      "sort.relevance": "最相关", "sort.newest": "最新", "sort.cited": "高被引",
      "filter.year": "年份范围", "filter.yearsAll": "不限年份", "filter.years5": "近 5 年", "filter.years10": "近 10 年",
      "filter.yearsCustom": "自定义…", "filter.apply": "应用", "filter.peer": "仅同行评审",
      "results.loadMore": "加载更多", "results.edit": "修改问题",
      "log.title": "检索过程",
      "focus.close": "关闭", "focus.prev": "上一本", "focus.next": "下一本", "focus.search": "用这个问题找论文",
      "focus.edit": "填进搜索框自己改", "focus.prompts": "可以试这些问题", "focus.meta1": "精选问题", "focus.meta2": "实时来源",
      "focus.meta3": "摘要 + 开放全文", "focus.counter": "{a} / {b}",
      "focus.kicker": "Paper Den 主题册 · 第 {n} 本", "focus.sub": "给值得追问的问题准备的一本领域手账。",
      "search.working": "正在理解问题并检索公开学术来源…",
      "search.clarifyKicker": "开始检索前，先确认一个问题",
      "search.clarifyOrig": "你的原话：“{q}”",
      "search.skip": "跳过，按最常见方向看相关论文 →",
      "search.edit": "修改问题",
      "clarify.loading": "正在检索“{q}”…",
      "status.sources": "来源", "status.offline": "离线样例", "status.fromHistory": "来自历史记录",
      "results.found": "“{q}”的相关论文", "results.foundResolved": "“{q}”的相关论文",
      "results.showing": "显示 {shown} / {total}", "results.noResults": "没有论文通过相关性检查",
      "banner.broad": "当前使用较宽泛的方向，结果可能包含宽泛匹配。点上方的方向可以收窄。",
      "banner.clarified": "已按方向「{label}」检索。",
      "banner.offline": "在线学术库暂时无法连接，以下为内置离线样例，并非实时检索结果。",
      "banner.filters": "有 {n} 篇相关论文被当前的年份或“仅同行评审”筛选排除了。",
      "terms.label": "关键术语", "terms.source": "来源：{s}", "terms.attribution": "维基百科内容采用 CC BY-SA 4.0 许可。",
      "terms.none": "没有找到关键术语的可靠释义。",
      "quickread.title": "摘要速读", "quickread.refresh": "重新生成", "quickread.original": "摘要原文", "quickread.abstractShort": "摘要速读",
      "quickread.abstract": "查看摘要",
      "abstract.title": "摘要", "abstract.missing": "这条记录没有提供摘要，只能作为书目线索，其结论尚未在此核对。",
      "evidence.title": "四维证据", "ev.object": "研究对象", "ev.methods": "研究方法", "ev.results": "结果", "ev.limitations": "局限",
      "ev.notReported": "摘要未交代。", "ev.noSource": "暂无摘要或全文可核对。",
      "fulltext.noAccess": "无开放全文", "fulltext.fetch": "尝试读取开放全文", "fulltext.loading": "正在尝试读取开放获取全文…",
      "fulltext.failed": "开放全文未能取得（{e}），以下仍使用摘要。",
      "fulltext.loaded": "已读取开放全文（{n} 个字符），下方证据已结合原文。",
      "ft.ok": "已读全文", "ft.none": "仅摘要", "ft.error": "全文未取得", "ft.basis": "依据：{b}",
      "basis.abstract": "摘要", "basis.fulltext": "开放全文", "basis.none": "暂无文本",
      "detail.abstract": "摘要原文", "detail.saveNote": "保存笔记", "detail.noteSaved": "笔记已保存", "detail.notePlaceholder": "这篇论文为什么和你的问题有关？写一条笔记…",
      "detail.saved": "已在书架", "detail.save": "收藏到书架", "detail.remove": "移除", "detail.unsaved": "已从书架移除",
      "detail.addA": "设为 A", "detail.addB": "设为 B", "detail.aSet": "已设为 A ✓", "detail.bSet": "已设为 B ✓",
      "detail.openDoi": "打开 DOI", "detail.openOriginal": "打开原文", "detail.noLink": "没有外部链接",
      "detail.terms": "本篇相关术语", "detail.indexCap": "Paper Den 索引图版 · 原创生成插画，不是出版社封面",
      "detail.more": "更多", "detail.copyCitation": "复制引用", "detail.copied": "引用已复制",
      "detail.authors": "作者", "detail.venue": "期刊 / 会议", "detail.year": "年份", "detail.type": "类型", "detail.doi": "DOI", "detail.citations": "被引次数",
      "detail.loading": "正在打开论文…", "detail.failed": "这篇论文暂时无法打开。",
      "type.journal-article": "期刊论文", "type.review": "综述", "type.conference": "会议论文", "type.preprint": "预印本",
      "type.thesis": "学位论文", "type.book-chapter": "书籍章节", "type.book": "图书", "type.report": "报告",
      "type.web-summary": "网页摘要", "type.note": "笔记", "type.other": "其他",
      "badge.peer": "同行评审", "badge.preprint": "未经同行评审", "badge.oa": "开放获取", "badge.titleOnly": "仅有书目",
      "badge.unknown": "评审状态未知",
      "why.label": "匹配依据", "why.none": "与主题相关",
      "action.read": "摘要速读与详情", "action.readShort": "速读", "action.save": "收藏", "action.saved": "已收藏 ✓",
      "action.setA": "A", "action.setB": "B", "action.setATitle": "设为对读论文 A", "action.setBTitle": "设为对读论文 B",
      "empty.title": "还没有论文直接回答这个问题", "empty.body": "可以换一个更具体的问法，放宽年份或“仅同行评审”筛选，或者回首页选一个研究方向。",
      "empty.tryBroad": "用更短的关键词重试", "empty.home": "回到主题册",
      "compare.title": "两篇论文对读", "compare.sub": "把两篇不同的论文放在一起。每一栏只使用它自己的摘要或开放全文；材料没有交代的地方会如实标注，不替作者补写。",
      "compare.pickA": "论文 A", "compare.pickB": "论文 B", "compare.pickPlaceholder": "从已收藏或最近的结果里选…", "compare.noPapers": "还没有论文。先找论文并收藏，或在结果上点 A / B。",
      "compare.emptyTitle": "先选两篇论文", "compare.emptyBody": "找到论文后，在两篇不同论文上分别点 A 和 B；也可以从资料库里已收藏的论文中选择。",
      "compare.find": "去找论文", "compare.library": "打开资料库", "compare.swap": "交换 A ↔ B",
      "compare.dim.object": "研究对象", "compare.dim.methods": "研究方法", "compare.dim.results": "结果", "compare.dim.limitations": "局限",
      "compare.missingAbstract": "摘要未交代。", "compare.missingNoText": "这篇论文没有可用的摘要或开放全文。",
      "compare.noteLabel": "下次要查的问题", "compare.notePlaceholder": "下次回来想核对什么？", "compare.save": "保存对比", "compare.saved": "对比已保存",
      "compare.fulltextHint": "可以尝试读取两篇的开放全文，补全更多维度。", "compare.fetchBoth": "尝试读取开放全文", "compare.needTwo": "请选择两篇不同的论文。",
      "compare.readA": "打开来源", "compare.thread": "同一维度",
      "library.title": "资料库", "library.sub": "收藏的论文、笔记、分组、保存的对比和最近搜索都保存在这台电脑的笔记本里。无需账号，可随时导出 JSON 备份。",
      "library.export": "导出 JSON", "library.import": "导入 JSON", "library.imported": "已导入：{papers} 篇论文、{saved} 条收藏、{comparisons} 条对比", "library.importFailed": "导入失败",
      "library.collections": "分组", "library.all": "全部收藏", "library.newCollection": "新分组名称", "library.addCollection": "添加",
      "library.saved": "收藏的论文", "library.savedCount": "已收藏 {n} 篇", "library.emptySaved": "还没有收藏。找到论文后点“收藏”，它们会带着笔记和分组出现在这里。",
      "library.comparisons": "保存的对比", "library.emptyComparisons": "还没有保存对比。在两篇论文上设好 A/B 后，在对读页保存。",
      "library.history": "最近搜索", "library.emptyHistory": "还没有搜索记录。", "library.clearHistory": "清空历史",
      "library.notePlaceholder": "写笔记…", "library.saveNote": "保存笔记", "library.unsave": "移除", "library.removed": "已从书架移除",
      "library.openCompare": "打开", "library.delete": "删除", "library.copied": "已复制",
      "prefs.title": "偏好设置", "prefs.sub": "一些关于 Paper Den 看起来怎样、以及阅读时谁陪着你的小选择。",
      "prefs.partner": "研究伙伴", "prefs.partnerDesc": "选一只主宠、起个名字，再决定帮手怎么加入。伙伴不会改变你能检索或阅读的内容。",
      "prefs.mode": "伙伴模式", "prefs.mode.team": "搭档", "prefs.mode.solo": "仅主宠", "prefs.mode.hidden": "隐藏",
      "prefs.mode.team.desc": "主宠常驻，遇到合适的任务会有一位帮手短暂出现。", "prefs.mode.solo.desc": "只有主宠回应所有事件。", "prefs.mode.hidden.desc": "隐藏伙伴，所有按钮和功能照常工作。",
      "prefs.name": "给主宠起名", "prefs.saveName": "保存名字", "prefs.nameSaved": "名字已保存",
      "prefs.appearance": "外观与动效", "prefs.theme": "主题", "prefs.theme.auto": "跟随系统", "prefs.theme.light": "浅色", "prefs.theme.dark": "深色",
      "prefs.lang": "界面语言", "prefs.langDesc": "按钮和标签跟随这里的切换；提问、摘要速读、术语解释和系统回复跟随你的提问语言。",
      "prefs.motion": "环境动效跟随系统的“减少动态效果”设置：首页视频换成封面，书本直接就位而不是飞入，纸页和墨迹立即显示。",
      "prefs.status": "当前研究状态", "prefs.status.answers": "解释方式", "prefs.status.sources": "论文来源", "prefs.status.storage": "数据保存",
      "prefs.status.rules": "规则 + 公开翻译", "prefs.status.llm": "模型辅助翻译", "prefs.status.sourcesValue": "OpenAlex · Crossref · arXiv · PubMed", "prefs.status.storageValue": "本机 SQLite + JSON 备份",
      "prefs.status.note": "不需要任何 API 密钥。公开学术库实时检索；无法连接时会明确标注为离线样例。",
      "prefs.pet.Dog": "折纸狗", "prefs.pet.Gecko": "壁虎", "prefs.pet.Ray": "鳐鱼", "prefs.pet.Silkworm": "小蚕", "prefs.pet.Magpie": "喜鹊",
      "error.service": "检索服务暂时不可用。你的问题已经保留在这里，请稍后再试。", "error.network": "网络连接中断了。你的问题已经保留在这里，请再试一次。",
      "error.stream": "检索流在完成前中断了。你的问题已经保留，请再试一次。", "error.generic": "检索时遇到了一点问题，请再试一次。",
      "error.rate": "刚才的请求有点多，请稍等片刻再试。", "stop.done": "已停止实时查看。可以修改问题后重新检索。", "search.stopped": "已停止",
      "status.ready": "就绪", "status.running": "检索中", "status.complete": "完成", "status.stopped": "已停止", "status.failed": "失败",
      "node.planner": "理解问题", "node.researcher": "检索来源", "node.evaluator": "相关性筛选", "node.responder": "整理结果", "node.error_handler": "错误处理",
      "node.planner.desc": "识别问题语言、是否说得清，并规划来源查询。",
      "node.researcher.desc": "并行查询公开学术来源，记录真实查询与命中数。",
      "node.evaluator.desc": "按锚点词、覆盖阈值和筛选条件检查；弱匹配直接拒绝。",
      "node.responder.desc": "整理结果列表、提示信息和术语种子。",
      "node.error_handler.desc": "说明无效输入、来源不可达或离线回退。",
      "node.skipped": "已跳过",
      "log.candidates": "候选", "log.kept": "保留", "log.evaluated": "已评估", "log.rejected": "被拒", "log.beforeFilters": "筛选前",
      "log.query": "查询", "log.hits": "命中", "log.time": "耗时", "log.status": "状态", "log.include": "年份约束", "log.error": "错误",
      "log.reject.missing_anchor": "缺少锚点词", "log.reject.low_coverage": "覆盖率不足", "log.reject.no_title_evidence": "标题无依据",
      "log.why": "为什么是这些结果", "log.whyText": "每篇结果都必须包含锚点词并通过覆盖阈值；不达标的会被拒绝，而不是拿来凑数。",
      "log.questions": "规划的子查询", "log.noQuestions": "—",
      "companion.listening": "我在听，慢慢写。", "companion.found": "找到 {n} 个来源，点编号书签打开。", "companion.none": "这次没找到可用来源，想换个说法吗？",
      "companion.saved": "已收进你的书架。", "companion.compare": "两篇并排了，我把同一个维度连起来了。", "companion.rest": "你慢慢读，我在旁边趴一会儿。",
      "toast.copied": "已复制", "toast.copiedFmt": "已复制", "toast.failed": "没有成功，请再试一次。",
      "common.close": "关闭", "common.cancel": "取消", "common.save": "保存", "common.delete": "删除", "common.loading": "加载中…", "common.yes": "是", "common.no": "否",
      "common.langSwitch": "EN", "common.langName": "中文",
      "theme.auto": "跟随系统", "theme.light": "浅色", "theme.dark": "深色",
      "months": "1月,2月,3月,4月,5月,6月,7月,8月,9月,10月,11月,12月"
    }
  };
  PD.I18N = I18N;
  PD.addI18n = function (extra) {
    for (const lang of Object.keys(extra)) Object.assign(I18N[lang] || (I18N[lang] = {}), extra[lang]);
  };
  PD.state = {
    lang: localStorage.getItem("den-v2-lang") === "zh" ? "zh" : "en",
    theme: localStorage.getItem("den-v2-theme") || "system",
    view: "find", layout: "orbit", filter: "all",
    query: "", response: null, requestedQuery: "", searched: false,
    searchController: null, termData: [], termsQueryKey: "",
    library: { papers: [], collections: [], comparisons: [], searches: [], count: 0 },
    savedIds: new Set(), visibleCount: 10,
    compare: { a: null, b: null, dimension: "object", note: "", id: null, details: {} },
    currentFocusIndex: 0, focusReturnEl: null,
    health: null,
    companion: {
      pet: ["Dog", "Gecko", "Ray", "Silkworm", "Magpie"].includes(localStorage.getItem("den-v2-pet")) ? localStorage.getItem("den-v2-pet") : "Dog",
      name: localStorage.getItem("den-v2-pet-name") || "",
      mode: ["team", "solo", "hidden"].includes(localStorage.getItem("den-v2-pet-mode")) ? localStorage.getItem("den-v2-pet-mode") : "team"
    }
  };
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  PD.reducedMotion = reduced;
  PD.mobile = () => window.matchMedia("(max-width: 760px)").matches;

  PD.t = function (key, vars) {
    const dict = I18N[PD.state.lang] || I18N.en;
    let text = dict[key];
    if (text === undefined) text = I18N.en[key];
    if (text === undefined) return key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) text = text.split("{" + k + "}").join(String(v));
    }
    return text;
  };
  PD.esc = function (value) {
    return String(value === null || value === undefined ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  };
  PD.icon = (name, cls = "icon") => `<svg class="${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  PD.truncate = (text, n = 120) => { const s = String(text || ""); return s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s; };
  PD.uid = () => Math.random().toString(36).slice(2, 10);
  PD.escapeRegExp = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  PD.highlight = function (text, query) {
    const src = String(text || "");
    const q = String(query || "").trim();
    if (!q) return PD.esc(src);
    const terms = q.split(/\s+/).filter(Boolean).slice(0, 6).sort((a, b) => b.length - a.length).map(PD.escapeRegExp);
    if (!terms.length) return PD.esc(src);
    const re = new RegExp("(" + terms.join("|") + ")", "gi");
    let out = "", last = 0, m;
    while ((m = re.exec(src))) {
      out += PD.esc(src.slice(last, m.index)) + "<mark>" + PD.esc(m[0]) + "</mark>";
      last = m.index + m[0].length;
      if (m.index === re.lastIndex) re.lastIndex++;
    }
    return out + PD.esc(src.slice(last));
  };
  PD.safeUrl = function (value) {
    try { const u = new URL(value); return (u.protocol === "http:" || u.protocol === "https:") ? u.href : ""; } catch { return ""; }
  };
  PD.host = function (url) { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; } };
  PD.formatAuthors = function (authors, max = 3) {
    if (!Array.isArray(authors) || !authors.length) return "";
    const shown = authors.slice(0, max).join(", ");
    return authors.length > max ? `${shown} +${authors.length - max} more` : shown;
  };
  PD.citationText = function (paper) {
    const parts = [];
    if (paper.authors && paper.authors.length) parts.push(PD.formatAuthors(paper.authors, 6));
    if (paper.year) parts.push(`(${paper.year})`);
    parts.push(paper.title || "");
    if (paper.venue) parts.push(paper.venue);
    if (paper.doi) parts.push("https://doi.org/" + paper.doi);
    else if (paper.url) parts.push(paper.url);
    return parts.filter(Boolean).join(". ");
  };
  PD.debounce = function (fn, wait = 150) { let t; return function (...a) { clearTimeout(t); t = setTimeout(() => fn.apply(this, a), wait); }; };
  PD.sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  let toastTimer = null;
  PD.toast = function (message, ms = 3200) {
    const el = $("#toast");
    if (!el) return;
    clearTimeout(toastTimer);
    el.classList.remove("out");
    el.textContent = message;
    el.hidden = false;
    // restart the entrance animation
    el.style.animation = "none";
    void el.offsetWidth;
    el.style.animation = "";
    toastTimer = setTimeout(() => {
      el.classList.add("out");
      setTimeout(() => { el.hidden = true; el.classList.remove("out"); }, 300);
    }, ms);
  };
  PD.announce = function (message) { const el = $("#announcer"); if (el) el.textContent = message; };

  // ----------------------------- language & theme -----------------------------
  PD.applyStaticText = function () {
    const lang = PD.state.lang;
    document.documentElement.lang = lang === "zh" ? "zh" : "en";
    document.body.classList.toggle("cn", lang === "zh");
    $$("[data-i18n]").forEach((el) => { el.textContent = PD.t(el.dataset.i18n); });
    $$("[data-i18n-attr]").forEach((el) => {
      el.dataset.i18nAttr.split(";").forEach((pair) => {
        const [attr, key] = pair.split(":");
        if (attr && key) el.setAttribute(attr.trim(), PD.t(key.trim()));
      });
    });
    const toggle = $("#lang-toggle");
    if (toggle) {
      toggle.textContent = lang === "zh" ? "EN" : "中文";
      toggle.setAttribute("aria-label", lang === "zh" ? "Switch interface language to English" : "切换界面语言为中文");
    }
    const meta = $("#top-meta");
    if (meta) meta.textContent = PD.t("meta.volumes", { n: 10, s: 4 });
  };
  PD.setLang = function (lang, opts = {}) {
    if (lang !== "en" && lang !== "zh") return;
    if (PD.state.lang === lang) { PD.applyStaticText(); return; }
    PD.state.lang = lang;
    localStorage.setItem("den-v2-lang", lang);
    PD.applyStaticText();
    PD.emit("langchange");
    if (!opts.silent) PD.announce(lang === "zh" ? "界面语言已切换为中文" : "Interface language switched to English");
  };
  PD.applyTheme = function (choice, opts = {}) {
    if (!["system", "light", "dark"].includes(choice)) choice = "system";
    PD.state.theme = choice;
    if (!opts.silent) localStorage.setItem("den-v2-theme", choice);
    const dark = choice === "dark" || (choice === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    const themeName = choice === "system" ? "auto" : choice;
    const label = $("#theme-label");
    if (label) label.textContent = PD.t("theme." + themeName);
    const btn = $("#theme-toggle");
    if (btn) btn.title = PD.t("prefs.theme") + ": " + PD.t("theme." + themeName);
    PD.emit("themechange", { theme: dark ? "dark" : "light" });
  };

  // ----------------------------- event bus -----------------------------
  const listeners = {};
  PD.on = (name, fn) => { (listeners[name] || (listeners[name] = [])).push(fn); };
  PD.emit = (name, payload) => { (listeners[name] || []).forEach((fn) => { try { fn(payload); } catch (e) { console.error(e); } }); };

  // ----------------------------- API -----------------------------
  PD.apiError = function (message, code, status = 0, extra = {}) {
    const err = new Error(message || PD.t("error.generic"));
    err.code = code || "error";
    err.status = status;
    Object.assign(err, extra);
    return err;
  };
  PD.friendlyError = function (err) {
    if (!err) return PD.apiError(PD.t("error.generic"), "error");
    if (err.name === "AbortError") return err;
    if (err.code && err.message) return err;
    return PD.apiError(PD.t("error.network"), "network_error");
  };
  PD.requestError = async function (response, lang) {
    let payload = null;
    try {
      if ((response.headers.get("content-type") || "").includes("application/json")) payload = await response.json();
    } catch { payload = null; }
    const detail = payload && payload.error;
    if (detail && detail.message) return PD.apiError(detail.message, detail.code || "error", response.status, { detail });
    if (response.status === 503 || response.status >= 500) return PD.apiError(PD.t("error.service"), "service_unavailable", response.status);
    if (response.status === 429) return PD.apiError(PD.t("error.rate"), "rate_limited", response.status);
    if (response.status === 404) return PD.apiError(lang === "zh" ? "找不到对应记录，可能已被删除。" : "That item could not be found.", "not_found", 404);
    return PD.apiError(lang === "zh" ? "请求没有成功，请稍后重试。" : "The request could not be completed. Please try again.", "http_" + response.status, response.status);
  };
  PD.api = async function (path, options = {}) {
    let response;
    const { lang: errorLang, ...init } = options || {};
    try { response = await fetch("/api/v2" + path, init); }
    catch (e) { if (e.name === "AbortError") throw e; throw PD.apiError(PD.t("error.network"), "network_error"); }
    if (!response.ok) throw await PD.requestError(response, errorLang || PD.state.lang);
    let body = null;
    try { body = await response.json(); } catch { body = null; }
    if (!body) throw PD.apiError(PD.state.lang === "zh" ? "服务返回了无法读取的内容，请重试。" : "The service returned an unreadable response. Please try again.", "bad_response", response.status);
    return body;
  };
  PD.jsonRequest = (method, body) => ({ method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  PD.searchStream = async function (payload, { onEvent, signal } = {}) {
    let response;
    try {
      response = await fetch("/api/v2/search/stream", {
        method: "POST", headers: { "Content-Type": "application/json", "Accept": "text/event-stream" },
        body: JSON.stringify(payload), signal,
      });
    } catch (e) {
      if (e.name === "AbortError") throw e;
      throw PD.apiError(PD.t("error.network"), "network_error");
    }
    if (!response.ok) throw await PD.requestError(response, payload.language || PD.state.lang);
    if (!(response.headers.get("content-type") || "").includes("text/event-stream")) {
      throw PD.apiError(PD.t("error.service"), "service_unavailable", response.status);
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "", donePayload = null;
    try {
      while (true) {
        const { value, done } = await reader.read();
        buffer += decoder.decode(value || new Uint8Array(), { stream: !done });
        const packets = buffer.split("\n\n");
        buffer = packets.pop();
        for (const packet of packets) {
          const data = packet.split("\n").filter((l) => l.startsWith("data: ")).map((l) => l.slice(6)).join("\n");
          if (!data) continue;
          let event;
          try { event = JSON.parse(data); } catch { throw PD.apiError(PD.t("error.stream"), "stream_error"); }
          if (event.type === "done") donePayload = event;
          if (onEvent) onEvent(event);
        }
        if (done) break;
      }
    } finally { try { reader.releaseLock(); } catch { /* ignore */ } }
    if (!donePayload) throw PD.apiError(PD.t("error.stream"), "stream_error");
    return donePayload;
  };

  // ----------------------------- small DOM helpers -----------------------------
  PD.maskIn = function (root, selector = ".rise, .line-inner, .fp-inner, .shelf-cap-inner", opts = {}) {
    const els = $$(selector, root);
    if (!els.length) return;
    if (PD.reducedMotion.matches) { els.forEach((el) => { el.style.transform = "none"; }); return; }
    const base = opts.delay || 0, step = opts.step === undefined ? 55 : opts.step, dur = opts.duration || 760, dir = opts.dir === "down" ? -1 : 1;
    els.forEach((el, i) => {
      el.style.transform = "none";
      try {
        el.animate([
          { transform: `translateY(${dir * 108}%)` },
          { transform: "translateY(0)" },
        ], { duration: dur, delay: base + i * step, easing: "cubic-bezier(.2,.8,.2,1)", fill: "both" });
      } catch { el.style.transform = "none"; }
    });
  };

  PD.copy = async function (text, message) {
    try { await navigator.clipboard.writeText(text); PD.toast(message || PD.t("toast.copied")); return true; }
    catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select();
        const ok = document.execCommand("copy"); ta.remove();
        PD.toast(ok ? (message || PD.t("toast.copied")) : (PD.state.lang === "zh" ? "复制不可用，请手动选择文本。" : "Copy is unavailable. Select the text instead."));
        return ok;
      } catch { PD.toast(PD.state.lang === "zh" ? "复制不可用，请手动选择文本。" : "Copy is unavailable. Select the text instead."); return false; }
    }
  };
})();
