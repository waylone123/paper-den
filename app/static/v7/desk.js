// The 3D rooms are entry points into one Paper Den library. The v2 service
// owns the records; only unsaved edits and transient navigation stay here.
function researchDesk(dialog, onPapers = () => {}) {
  const tabs = {
    find: "检索",
    shelf: "书架",
    notes: "笔记",
    compare: "对读",
    map: "关联",
    history: "历史",
  };
  const stations = [
    "find",
    "find",
    "find",
    "find",
    "find",
    "find",
    "find",
    "shelf",
    "notes",
    "compare",
    "shelf",
    "history",
    "find",
    "notes",
    "shelf",
    "shelf",
    "shelf",
    "notes",
    "shelf",
    "shelf",
    "notes",
    "map",
    "notes",
    "shelf",
  ];
  const topics = {
    0: ["Climate change adaptation", "large language models in education"],
    2: ["珊瑚礁与气候变化", "Biodiversity and ecosystem stability"],
    3: ["图书馆的自然采光", "Daylighting in public libraries"],
    4: ["Visual perception and color", "Generative models for art"],
    5: ["社交媒体与心理健康", "Social media and adolescent well-being"],
    6: ["Historical geography of cities", "Urban growth and land use"],
    12: ["虚拟现实与学习", "Augmented reality in education"],
  };
  const dimensions = {
    object: "研究对象",
    methods: "研究方法",
    results: "研究结果",
    limitations: "局限",
  };
  const el = (tag, text, cls) => {
    const n = document.createElement(tag);
    if (text != null) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  };
  function button(text, click, cls = "") {
    const b = el("button", text, cls);
    b.type = "button";
    b.onclick = click;
    return b;
  }
  function input(label, value = "", limit = 500, type = "input") {
    const n = el(type);
    n.placeholder = label;
    n.setAttribute("aria-label", label);
    n.value = value;
    n.maxLength = limit;
    return n;
  }
  function link(label, href) {
    if (!/^https?:\/\//i.test(href)) return null;
    const a = el("a", label + " ↗");
    a.href = href;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    return a;
  }
  const row = (...nodes) => {
    const n = el("div", null, "line");
    n.append(...nodes.filter(Boolean));
    return n;
  };
  const caption = (t) => el("p", t, "caption");
  function select(name, entries, value) {
    const s = el("select");
    s.setAttribute("aria-label", name);
    for (const [key, label] of entries) s.add(new Option(label, key));
    s.value = value;
    return s;
  }
  const header = el("div", null, "desk-head"),
    title = el("h2"),
    place = el("small");
  const heading = el("div");
  heading.append(place, title);
  header.append(
    heading,
    button("回到馆内", () => dialog.close(), "close"),
  );
  const manage = button("管理资料库", () => {
    if (hostFrame) sendHost("mode", "list");
    else location.assign("/#/library/list");
  });
  header.insertBefore(manage, header.lastChild);
  const bar = el("div", null, "desk-tabs"),
    body = el("div", null, "desk-body"),
    notice = el("div", null, "desk-message");
  notice.setAttribute("role", "status");
  dialog.id = "desk";
  dialog.setAttribute("aria-label", "Paper Den 研究台");
  dialog.replaceChildren(header, bar, notice, body);
  libraryMusic.attach(header);
  dialog.onclick = (e) => {
    if (e.target === dialog) {
      const r = dialog.getBoundingClientRect();
      if (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      )
        dialog.close();
    }
  };
  let library = { papers: [], searches: [], comparisons: [], collections: [] };
  // Do not mutate the host app's library snapshot or replace an active editor.
  let refreshPage,
    snapshotTime = 0;
  function sync(data) {
    if (!data) return;
    const previous = library;
    snapshotTime = Date.now();
    library = { ...data, comparisons: [...data.comparisons] };
    onPapers(library.papers);
    if (dialog.open && refreshPage) refreshPage(previous);
  }
  let station = -1,
    tab = "find",
    query = "",
    sort = "relevance",
    result = null,
    filter = "",
    group = "",
    epoch = 0;
  const drafts = new Map(),
    comparisons = new Map();
  const saved = (id) => library.papers.find((e) => e.paper_id === id);
  const tell = (text = "") => {
    notice.textContent = text;
  };
  const path = (id) => "/papers/" + encodeURIComponent(id);
  async function api(
    url,
    payload,
    method = payload ? "POST" : "GET",
    headers = {},
  ) {
    const ctrl = new AbortController();
    const timeout = setTimeout(() => ctrl.abort(), 60000);
    try {
      const res = await fetch("/api/v2" + url, {
        method,
        signal: ctrl.signal,
        cache: "no-store",
        ...(payload
          ? {
              headers: { "Content-Type": "application/json", ...headers },
              body: JSON.stringify(payload),
            }
          : {}),
      });
      if (!res.headers.get("content-type")?.includes("application/json"))
        throw Error("请通过 Paper Den 服务打开图书馆。");
      const data = await res.json();
      if (!res.ok || data.status === "error")
        throw Error(data.message || "请求未完成，请重试。");
      if (
        url === "/search" ||
        (method !== "GET" &&
          (/^\/library(\/|$)/.test(url) || url === "/comparisons"))
      )
        sendHost("change");
      return data;
    } catch (e) {
      if (ctrl.signal.aborted) throw Error("请求超时，请稍后再试。");
      if (e instanceof TypeError)
        throw Error("无法连接研究服务，请检查网络后重试。");
      throw e;
    } finally {
      clearTimeout(timeout);
    }
  }
  // A late response must not replace the next room, paper or search.
  function page(...items) {
    refreshPage = null;
    ++epoch;
    tell();
    body.replaceChildren(...items);
    body.scrollTop = 0;
    return epoch;
  }
  dialog.onclose = () => {
    ++epoch;
  };
  async function load(label, request, success, retry) {
    const id = page(el("p", label, "loading"));
    try {
      const data = await request();
      if (epoch === id && dialog.open) success(data);
    } catch (e) {
      if (epoch === id) page(caption(e.message), button("重试", retry, "blue"));
    }
  }
  function show(tabName, pair) {
    tab = tabName;
    for (const b of bar.children)
      b.setAttribute("aria-pressed", String(b.dataset.tab === tab));
    if (tab === "find") find();
    else if (tab === "history") historyList();
    else if (tab === "compare") compare(pair);
    else if (tab === "map") connections();
    else shelf();
  }
  for (const [key, name] of Object.entries(tabs)) {
    const b = button(name, () => {
      filter = "";
      group = "";
      show(key);
    });
    b.dataset.tab = key;
    bar.append(b);
  }
  function search(text, choice, skip = false) {
    query = text.trim();
    if (!query) {
      tell("先输入一个研究问题。");
      return;
    }
    result = null;
    const id = page(
      el("p", "正在检索 OpenAlex、Crossref、arXiv 和 PubMed…", "loading"),
      button("返回检索", find),
    );
    api("/search", { query, sort, choice, skip_clarification: skip })
      .then((data) => {
        if (epoch !== id) return;
        result = data;
        library.searches = [
          {
            id: data.search_id,
            query: data.original_query,
            result_count: data.results.length,
            status: data.status,
          },
          ...library.searches,
        ].slice(0, 20);
        find();
      })
      .catch((e) => {
        if (epoch === id) {
          find();
          tell(e.message);
        }
      });
  }
  const chosen = new Map();
  let filteredSource, local = {};
  function find() {
    const form = el("form", null, "ask");
    const q = input("输入研究问题或论文关键词", query);
    q.type = "search";
    q.required = true;
    q.oninput = () => {
      query = q.value;
    };
    const submit = el("button", "检索论文", "blue");
    form.append(q, submit);
    form.onsubmit = (e) => {
      e.preventDefault();
      search(q.value);
    };
    const order = select(
      "排序",
      [
        ["relevance", "相关性"],
        ["newest", "最新发表"],
        ["cited", "高被引"],
      ],
      sort,
    );
    order.onchange = () => {
      sort = order.value;
      if (result?.results?.length) find();
    };
    page(form);
    if (!result) {
      body.append(
        row(caption("中英文检索 · 四个学术来源"), order),
        el("h3", topics[station] ? "本室选题" : "试试这些问题"),
      );
      for (const t of topics[station] || [
        "睡眠不足对记忆力的影响",
        "Artificial intelligence in education",
        "Climate change and biodiversity",
      ])
        body.append(button(t + "  ↗", () => search(t), "choice"));
      if (library.searches.length) {
        body.append(el("h3", "最近检索"));
        for (const s of library.searches.slice(0, 3)) body.append(replay(s));
      }
      return;
    }
    const data = result;
    body.append(
      row(
        button("新检索", () => {
          result = null;
          query = "";
          find();
          body.querySelector("input").focus();
        }),
        order,
      ),
    );
    if (data.status === "clarify") {
      body.append(el("h3", "选择研究方向"));
      for (const { id, label } of data.options)
        body.append(
          button(
            label,
            () => search(data.original_query, { id, label }),
            "choice",
          ),
        );
      body.append(
        button("跳过，宽泛检索", () =>
          search(data.original_query, undefined, true),
        ),
      );
      return;
    }
    if (hostFrame && data.search_id)
      body.append(
        button(
          "在主站筛选结果 →",
          () => sendHost("search", data.search_id),
          "read",
        ),
      );
    const count = data.results.length;
    body.append(
      el(
        "h3",
        count ? count + " 篇 · " + data.original_query : "没有直接匹配的论文",
      ),
    );
    if (!count) body.append(caption(data.message));
    if (data.offline_fallback)
      body.append(caption("在线来源暂不可用，以下为离线样例。"));
    else if (data.warnings?.length)
      body.append(caption(data.warnings.join(" ")));
    if (filteredSource !== data) {
      filteredSource = data;
      local = {};
    }
    const narrow = input("在结果中找标题、作者或关键词", local.text || "");
    narrow.type = "search";
    const controls = row(), countLabel = caption(""), list = el("section");
    const tray = el("section", null, "desk-tray");
    const start = button("开始对比", () => {
      const [a, b] = chosen.values();
      show("compare", { paper_a:a.id, paper_b:b.id, paper_a_title:a.title,
        paper_b_title:b.title, dimension:"results", note:"" });
    }, "blue");
    function renderTray() {
      tray.hidden = !chosen.size;
      tray.replaceChildren(caption("待对比 · " + chosen.size + "/2"));
      for (const paper of chosen.values()) {
        const remove = button(paper.title + " ×", () => pick(paper));
        remove.title = "移除 " + paper.title;
        tray.append(remove);
      }
      start.disabled = chosen.size < 2;
      tray.append(start);
      for (const b of list.querySelectorAll("[data-pick]")) {
        const active = chosen.has(b.dataset.pick);
        b.textContent = active ? "已选 · 移除" : "＋ 加入对比";
        b.setAttribute("aria-pressed", String(active));
      }
    }
    function pick(paper) {
      if (chosen.has(paper.id)) chosen.delete(paper.id);
      else if (chosen.size < 2) chosen.set(paper.id, paper);
      else return tell("请先移除一篇。");
      tell();
      renderTray();
    }
    function renderList() {
      const papers = Research.filter(data.results, {...local,sort});
      countLabel.textContent = papers.length + " / " + count + " 篇" + (papers.length ? "" : " · 请放宽筛选");
      list.replaceChildren(...papers.map(p => card(p,null,pick)));
      renderTray();
    }
    narrow.oninput = () => { local.text = narrow.value; renderList(); };
    for (const [key,label] of [["oa","开放获取"],["review","综述"],["peer_reviewed_only","同行评审"],["since","近五年"]]) {
      const toggle = button(label, () => {
        local[key] = local[key] ? false : key === "since" ? new Date().getFullYear()-4 : true;
        toggle.setAttribute("aria-pressed",String(!!local[key]));
        renderList();
      });
      toggle.setAttribute("aria-pressed",String(!!local[key]));
      controls.append(toggle);
    }
    controls.append(button("重置", () => { local = {}; sort = "relevance"; find(); }));
    if (count) body.append(narrow,controls,countLabel);
    body.append(tray,list);
    renderList();
  }
  function replay(s) {
    return button(
      s.query +
        "  ·  " +
        (s.status === "clarify" ? "待细化" : s.result_count + " 篇"),
      () => {
        load(
          "正在打开历史记录…",
          () => api("/searches/" + encodeURIComponent(s.id)),
          (data) => {
            result = data;
            query = data.original_query;
            sort = data.sort || "relevance";
            show("find");
          },
          historyList,
        );
      },
      "choice",
    );
  }
  function historyList() {
    page(el("h3", "最近检索"));
    if (!library.searches.length) return empty("检索后可以在这里重看结果。");
    body.append(...library.searches.map(replay));
  }
  function empty(text) {
    body.append(
      caption(text),
      button("去找论文", () => show("find"), "blue"),
    );
  }
  const meta = (p) =>
    [
      p.is_offline ? "离线样例" : p.source,
      p.year,
      p.venue,
      p.is_oa ? "开放获取" : "",
    ]
      .filter(Boolean)
      .join("  ·  ");
  function card(p, entry, pick) {
    const box = el("article", null, "record");
    const read = () => reader(p.id);
    box.append(caption(meta(p)), button(p.title, read, "paper-title"));
    if (pick && p.abstract) box.append(el("p",Research.excerpt(p),"excerpt"));
    if (entry?.note) box.append(el("p", entry.note, "excerpt"));
    if (entry?.tags.length)
      box.append(caption(entry.tags.map((t) => "#" + t).join("  ")));
    const actions = row(
      button(
        tab === "notes" ? "编辑笔记" : "阅读",
        () => reader(p.id, tab === "notes"),
        "read",
      ),
    );
    if (!saved(p.id)) {
      const save = button("收藏", () =>
        write(
          save,
          () => api("/library", { paper_id: p.id }),
          () => {
            save.textContent = "已收藏";
            save.disabled = true;
          },
        ),
      );
      actions.append(save);
    } else if (tab === "find") actions.append(caption("已收藏"));
    if (pick) {
      const add = button("加入对比", () => pick(p));
      add.dataset.pick = p.id;
      actions.append(add);
    }
    if (drafts.has(p.id)) actions.append(caption("有未保存草稿"));
    box.append(actions);
    return box;
  }
  function remember(entry) {
    library.papers = [
      entry,
      ...library.papers.filter((e) => e.paper_id !== entry.paper_id),
    ];
    onPapers(library.papers);
  }
  // The existing research endpoint only accepts local, same-origin requests.
  function askAbstracts(pair) {
    const form = el("form", null, "abstracts");
    form.autocomplete = "off";
    const sources = el("fieldset");
    sources.append(el("legend", pair ? "对比以下两篇收藏" : "选择 1 到 4 篇收藏"));
    const papers = pair ? pair.ids.map(saved) : library.papers.slice();
    for (const entry of papers) {
      const label = el("label");
      const check = el("input");
      check.type = "checkbox";
      check.value = entry.paper_id;
      check.checked = !!pair || entry === papers[0];
      check.disabled = !!pair;
      label.append(check, entry.paper.title);
      sources.append(label);
    }
    const provider = select(
      "服务商",
      [
        ["openai", "OpenAI"],
        ["gemini", "Google Gemini"],
      ],
      "openai",
    );
    const model = input("模型 ID", "", 80);
    model.pattern = "[a-zA-Z0-9._\\-]{1,80}";
    const key = input("API key", "", 1024);
    key.type = "password";
    key.autocomplete = "off";
    const question = input("这些研究的结论有何不同？", "", 1400, "textarea");
    if (pair) question.value = "对比这两篇论文的研究对象、方法、结果和局限。指出共同点和关键差异，区分真正矛盾与指标不同，并说明各自适合支持什么论点。逐条标注来源，缺失信息写明无法判断。";
    model.required = key.required = question.required = true;
    const send = el("button", "发送给所选服务", "blue");
    send.type = "submit";
    const answer = el("div");
    answer.setAttribute("role", "status");
    form.append(
      sources,
      row(provider, model),
      key,
      question,
      caption(
        "提交时会将问题、所选标题和摘要发给服务商，可能产生费用。密钥仅用于本次请求，笔记不会发送。",
      ),
      send,
    );
    const token = page(
      pair ? button("← 返回对比", () => show("compare", {
        paper_a:pair.ids[0], paper_b:pair.ids[1], dimension:pair.dimension, note:pair.note, id:pair.id
      })) : button("← 返回书架", shelf),
      el("h3", "AI 研读"),
      form,
      answer,
    );
    form.onsubmit = async (event) => {
      event.preventDefault();
      const ids = Array.from(
        sources.querySelectorAll("input:checked"),
        (item) => item.value,
      );
      if (!ids.length || ids.length > 4) return tell("请选择 1 到 4 篇。");
      if (send.disabled) return;
      const payload = {
        provider: provider.value,
        model: model.value.trim(),
        paper_ids: ids,
        question: question.value.trim(),
      };
      const secret = key.value.trim();
      key.value = "";
      send.disabled = true;
      tell("正在阅读摘要…");
      answer.replaceChildren();
      try {
        const data = await api("/studio/ask", payload, "POST", {
          "X-Den-Key": secret,
        });
        if (epoch !== token) return;
        tell();
        answer.append(
          el("p", data.answer),
          caption("请对照原始来源核实回答。"),
        );
        ids.forEach((id, index) => {
          const paper = papers.find((p) => p.paper_id === id);
          answer.append(
            button(
              "[" + (index + 1) + "] " + paper.paper.title,
              () => reader(id),
              "choice",
            ),
          );
        });
      } catch (error) {
        if (epoch === token) tell(error.message);
      } finally {
        send.disabled = false;
      }
    };
  }
  function shelf() {
    const notes = tab === "notes";
    const q = input("筛选标题、作者、笔记或标签", filter);
    const collections = select(
      "分组",
      [["", "全部分组"], ...library.collections.map((x) => [x.id, x.name])],
      group,
    );
    const list = el("div");
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(
      location.hostname,
    );
    const ask =
      local && !notes && library.papers.length
        ? button("AI 研读", () => askAbstracts())
        : null;
    page(row(q, collections, ask), list);
    refreshPage = (previous) => {
      if (
        previous.papers.length === library.papers.length &&
        previous.papers.every(
          (p, i) =>
            p.paper_id === library.papers[i].paper_id &&
            p.updated_at === library.papers[i].updated_at,
        ) &&
        JSON.stringify(previous.collections) ===
          JSON.stringify(library.collections)
      )
        return;
      const scroll = body.scrollTop;
      if (!library.collections.some((c) => c.id === group)) group = "";
      shelf();
      body.scrollTop = scroll;
    };
    if (!library.papers.length)
      return empty(
        notes
          ? "先收藏一篇论文，就能在这里写笔记。"
          : "还没有收藏。检索论文后，点击「收藏」即可加入书架。",
      );
    function refresh() {
      filter = q.value;
      group = collections.value;
      const entries = library.papers.filter(
        (e) =>
          (!group || e.collection_id === group) &&
          [e.paper.title, ...e.paper.authors, e.note, ...e.tags]
            .join(" ")
            .toLowerCase()
            .includes(filter.trim().toLowerCase()),
      );
      if (notes) entries.sort((a, b) => Number(!!b.note) - Number(!!a.note));
      list.replaceChildren(
        el(
          "h3",
          notes
            ? "有笔记 " +
                entries.filter((e) => e.note).length +
                " 篇 · 全部 " +
                entries.length +
                " 篇"
            : "我的收藏 · " + entries.length + " 篇",
        ),
      );
      if (!entries.length)
        list.append(caption("没有符合条件的论文。试试其他关键词或分组。"));
      let shown = 0;
      const more = button("显示更多", appendPage, "choice");
      function appendPage() {
        more.remove();
        for (const e of entries.slice(shown, shown + 24))
          list.append(card(e.paper, e));
        shown += 24;
        if (shown < entries.length) list.append(more);
      }
      appendPage();
    }
    q.oninput = collections.onchange = refresh;
    refresh();
  }
  async function write(b, request, done) {
    const id = epoch;
    b.disabled = true;
    tell("正在保存…");
    try {
      const data = await request();
      if (data.entry) remember(data.entry);
      if (epoch === id) {
        b.disabled = false;
        tell("已保存");
        done(data);
      }
    } catch (e) {
      if (epoch === id) {
        b.disabled = false;
        tell(e.message);
      }
    }
  }
  function reader(id, editing = false) {
    const scroll = body.scrollTop;
    load(
      "正在打开论文…",
      () => api(path(id)),
      (data) => {
        const p = data.paper,
          entry = data.library;
        const back = button("← 返回" + tabs[tab], () => {
          show(tab);
          body.scrollTop = scroll;
        });
        const refs = row(
          link("原始页面", p.url || (p.doi ? "https://doi.org/" + p.doi : "")),
          link("PDF", p.pdf_url),
        );
        const note = input(
          "记下结论、疑问或下一步想法",
          drafts.get(id)?.note ?? entry?.note ?? "",
          4000,
          "textarea",
        );
        const tags = input(
          "标签，用逗号分隔",
          drafts.get(id)?.tags ?? entry?.tags.join(", ") ?? "",
          670,
        );
        const collection = select(
          "论文分组",
          [["", "未分组"], ...library.collections.map((c) => [c.id, c.name])],
          drafts.get(id)?.group ?? entry?.collection_id ?? "",
        );
        const edit = el("section", null, "editor");
        const submit = button(
          data.saved ? "保存笔记" : "收藏并保存",
          () => {
            const raw = tags.value
              .split(/[,，]/)
              .map((x) => x.trim())
              .filter(Boolean);
            if (raw.length > 16 || raw.some((t) => t.length > 40))
              return tell("最多 16 个标签，每个不超过 40 字。");
            const payload = { note: note.value };
            if (collection.value !== (data.library?.collection_id || ""))
              payload.collection_id = collection.value;
            if (tags.value !== (data.library?.tags || []).join(", "))
              payload.tags = [...new Set(raw)];
            const old = drafts.get(id);
            write(
              submit,
              () =>
                data.saved
                  ? api("/library/" + encodeURIComponent(id), payload, "PATCH")
                  : api("/library", { paper_id: id, ...payload }),
              (res) => {
                data.saved = true;
                data.library = res.entry;
                submit.textContent = "保存笔记";
                if (drafts.get(id) === old) {
                  drafts.delete(id);
                  status.textContent = "笔记已保存";
                } else tell("已保存上一版，当前仍有修改。");
              },
            );
          },
          "blue",
        );
        const status = caption(drafts.has(id) ? "草稿只在本页保留" : "");
        note.oninput = tags.oninput = () => {
          drafts.set(id, {
            note: note.value,
            tags: tags.value,
            group: collection.value,
          });
          status.textContent = "未保存 · 草稿只在本页保留";
          tell();
        };
        collection.onchange = note.oninput;
        edit.append(el("h3", "我的笔记"), note, tags);
        if (library.collections.length)
          edit.append(row(caption("分组"), collection));
        const others = library.papers.filter((entry) => entry.paper_id !== id);
        if (others.length) {
          const source = select(
            "引用收藏的论文",
            others.map((e) => [e.paper_id, e.paper.title]),
            others[0].paper_id,
          );
          edit.append(
            row(
              source,
              button("插入引文", () => {
                const cited = saved(source.value)?.paper;
                if (!cited) return tell("收藏已变更，请重新打开论文。");
                appendNote(
                  [
                    cited.authors.join(", "),
                    cited.year,
                    cited.title,
                    cited.doi || cited.url,
                  ]
                    .filter(Boolean)
                    .join(". "),
                );
              }),
            ),
          );
        }
        edit.append(row(submit, status));
        function appendNote(text) {
          const addition = (note.value ? "\n\n" : "") + text;
          if (addition.length + note.value.length > note.maxLength) {
            tell("加入后会超过 4000 字，请先缩短笔记。");
            return;
          }
          note.setRangeText(
            addition,
            note.value.length,
            note.value.length,
            "end",
          );
          note.dispatchEvent(new Event("input", { bubbles: true }));
          note.focus();
          note.scrollTop = note.scrollHeight;
        }
        const extra = el("section");
        function evidence(d) {
          extra.replaceChildren(el("h3", "研究证据"));
          for (const [key, label] of Object.entries(dimensions)) {
            const item = d.evidence[key];
            extra.append(
              el("strong", label),
              el("p", item?.text || "来源未报告"),
            );
            if (item?.text) {
              const source = [p.title, p.year, item.location]
                .filter(Boolean)
                .join(" · ");
              extra.append(
                row(
                  caption(item.location || ""),
                  button("摘录到笔记", () =>
                    appendNote(
                      "【" + label + "】" + item.text + "\n— " + source,
                    ),
                  ),
                ),
              );
            }
          }
        }
        evidence(data);
        const quick = el("section"),
          text = el("section");
        const full = button(
          data.fulltext.has_fulltext ? "查看已提取正文" : "获取开放正文",
          async () => {
            full.disabled = true;
            text.replaceChildren(caption("正在读取公开来源…"));
            try {
              const d = data.fulltext.has_fulltext
                ? data
                : await api(path(id) + "/fulltext", {});
              if (!d.fulltext.has_fulltext) {
                text.replaceChildren(
                  caption("未能取得开放正文，可尝试原始页面。"),
                );
                return;
              }
              const response = await api(path(id) + "/text");
              text.replaceChildren(
                el("h3", "开放正文 · 提取文本，可能不完整"),
                el("p", response.text, "paper-copy"),
              );
              evidence(d);
              full.hidden = true;
            } catch (e) {
              text.replaceChildren(caption(e.message));
            } finally {
              full.disabled = false;
            }
          },
        );
        const brief = button("中文速读", async () => {
          brief.disabled = true;
          quick.replaceChildren(caption("正在整理速读…"));
          try {
            const q = await api(path(id) + "/quick-read", { language: "zh" });
            quick.replaceChildren(
              el(
                "h3",
                "速读 · " +
                  (q.translation === "original" ? "原文" : "中文优先"),
              ),
            );
            for (const part of q.parts || []) {
              quick.append(el("strong", part.label), el("p", part.text));
              if (part.original && part.original !== part.text) {
                const original = el("details");
                original.append(el("summary","对照原文"),el("p",part.original));
                quick.append(original);
              }
            }
            if (q.note) quick.append(caption(q.note));
            brief.hidden = true;
          } catch (e) {
            quick.replaceChildren(caption(e.message));
          } finally {
            brief.disabled = false;
          }
        });
        const details = el("div", null, "reader");
        details.append(
          caption(meta(p)),
          el("h3", p.title),
          caption(p.authors.join(" · ")),
          refs,
        );
        const actions = row(
          button("写笔记", () => note.focus(), "read"),
          brief,
          full,
        );
        if (hostFrame)
          actions.append(button("主站详情", () => sendHost("record", id)));
        actions.append(
          button("复制引文", async () => {
            try {
              await navigator.clipboard.writeText(
                [p.authors.join(", "), p.year, p.title, p.venue, p.doi || p.url]
                  .filter(Boolean)
                  .join(". "),
              );
              tell("已复制引文");
            } catch {
              tell("复制未成功，可以选中标题手动复制。");
            }
          }),
        );
        details.append(
          actions,
          quick,
          edit,
          el("h3", "摘要"),
          el("p", p.abstract || "来源未提供摘要。"),
          text,
          extra,
        );
        page(back, details);
        refreshPage = (previous) => {
          const current = saved(id);
          const groupsChanged =
            previous.collections.length !== library.collections.length ||
            previous.collections.some(
              (group, i) =>
                group.id !== library.collections[i].id ||
                group.name !== library.collections[i].name,
            );
          if (
            !groupsChanged &&
            current?.updated_at === data.library?.updated_at &&
            current?.note === data.library?.note
          )
            return;
          if (drafts.has(id)) {
            tell("资料库中有更新。当前草稿已保留，保存前请核对。");
            return;
          }
          if (groupsChanged) {
            reader(id);
            return;
          }
          data.library = current;
          data.saved = !!current;
          note.value = current?.note || "";
          tags.value = current?.tags.join(", ") || "";
          collection.value = current?.collection_id || "";
          submit.textContent = current ? "保存笔记" : "收藏并保存";
          status.textContent = "已与资料库同步";
        };
        if (editing) note.focus();
        full.onclick = scrollAfter(full.onclick, text);
        brief.onclick = scrollAfter(brief.onclick, quick);
      },
      () => reader(id, editing),
    );
  }
  function scrollAfter(fn, target) {
    return async () => {
      await fn();
      if (target.isConnected) target.scrollIntoView({ block: "start" });
    };
  }
  function compare(previous) {
    page(el("h3", "选择两篇论文，查看研究差异"));
    if (result?.results?.length) body.append(button("← 返回检索结果", () => show("find")));
    const options = library.papers.map((e) => [e.paper_id, e.paper.title]);
    for (const paper of [...chosen.values(), ...(result?.results || [])])
      if (!options.some(([id]) => id === paper.id)) options.push([paper.id,paper.title]);
    for (const key of ["paper_a", "paper_b"])
      if (previous && !options.some(([id]) => id === previous[key]))
        options.push([previous[key], previous[key + "_title"]]);
    if (options.length >= 2) {
      const a = select("论文 A", options, previous?.paper_a || options[0][0]);
      const b = select("论文 B", options, previous?.paper_b || options[1][0]);
      const dim = select(
        "对读维度",
        Object.entries(dimensions),
        previous?.dimension || "results",
      );
      const overview = el("section"), evidence = el("div"),
        memo = input(
          "写下两篇论文的异同",
          previous?.note || "",
          2000,
          "textarea",
        );
      const recordId = () =>
        previous?.paper_a === a.value && previous?.paper_b === b.value
          ? previous.id
          : undefined;
      const key = () =>
        [a.value, b.value, dim.value, recordId() || ""].join("/");
      memo.oninput = () => {
        comparisons.set(key(), memo.value);
        tell("对读草稿只在本页保留");
      };
      let sequence = 0;
      const save = button(
        "保存对读",
        async () => {
          const draftKey = key();
          const payload = {
            id: recordId(),
            paper_a: a.value,
            paper_b: b.value,
            dimension: dim.value,
            note: memo.value,
          };
          const titles = {
            paper_a_title: a.selectedOptions[0].text,
            paper_b_title: b.selectedOptions[0].text,
          };
          a.disabled = b.disabled = dim.disabled = true;
          await write(
            save,
            () => api("/comparisons", payload),
            ({ comparison: item }) => {
              sendHost("comparison", item);
              library.comparisons = [
                { ...item, ...titles },
                ...library.comparisons.filter((c) => c.id !== item.id),
              ];
              if (memo.value !== payload.note) {
                tell("已保存上一版，当前仍有修改。");
                return;
              }
              comparisons.delete(draftKey);
              compare({ ...item, ...titles });
              tell("已保存对读");
            },
          );
          a.disabled = b.disabled = dim.disabled = false;
        },
        "blue",
      );
      // A dimension change reuses the same evidence records.
      const evidenceByPaper = new Map();
      function getEvidence(id) {
        if (!evidenceByPaper.has(id)) {
          evidenceByPaper.set(
            id,
            api(path(id)).catch((error) => {
              evidenceByPaper.delete(id);
              throw error;
            }),
          );
        }
        return evidenceByPaper.get(id);
      }
      async function refresh() {
        memo.value =
          comparisons.get(key()) ??
          (previous &&
          previous.paper_a === a.value &&
          previous.paper_b === b.value &&
          previous.dimension === dim.value
            ? previous.note
            : "");
        const turn = ++sequence;
        overview.replaceChildren();
        save.disabled = true;
        if (a.value === b.value) {
          evidence.replaceChildren(caption("请选两篇不同的论文。"));
          return;
        }
        evidence.replaceChildren(caption("正在提取证据…"));
        try {
          const pair = await Promise.all(
            [a, b].map((s) => getEvidence(s.value)),
          );
          if (turn !== sequence) return;
          overview.append(Research.matrix(pair,dimensions,true,key => {
            dim.value = key;
            refresh();
            dim.focus();
          }));
          evidence.replaceChildren(el("h3", dimensions[dim.value] + " · 原文依据"));
          for (const [index,d] of pair.entries()) {
            const item = d.evidence[dim.value];
            const box = el("article", null, "record");
            box.append(
              el("strong", (index ? "B · " : "A · ") + d.paper.title),
              el("p", item?.text || "当前未提取到相关证据"),
              caption(item?.location || ""),
            );
            evidence.append(box);
          }
          save.disabled = false;
        } catch (e) {
          if (turn === sequence) evidence.replaceChildren(caption(e.message));
        }
      }
      a.onchange = b.onchange = dim.onchange = refresh;
      body.append(a, b, overview, dim, evidence, memo, save);
      if (location.hostname === "localhost" || location.hostname === "127.0.0.1")
        body.append(button("AI 分析这两篇摘要", () => {
          if (a.value === b.value) return tell("请选择两篇不同的论文。");
          if (!saved(a.value) || !saved(b.value)) return tell("AI 研读需要先收藏这两篇。普通对比无需收藏。");
          askAbstracts({ids:[a.value,b.value],dimension:dim.value,note:memo.value,id:recordId()});
        }));
      refresh();
    } else empty("在检索结果中选两篇，点击「开始对比」。");
    if (library.comparisons.length) body.append(el("h3", "已保存的对读"));
    for (const c of library.comparisons)
      body.append(
        button(
          c.paper_a_title + "  /  " + c.paper_b_title,
          () => compare(c),
          "choice",
        ),
      );
  }
  function connections() {
    page(
      el("h3", "论文关联"),
      caption("选择一篇收藏，查看笔记引用、相同标签或共同作者的论文。"),
    );
    if (!library.papers.length)
      return empty("收藏论文后，在笔记里添加标签即可建立关联。");
    const picker = select(
      "中心论文",
      library.papers.map((e) => [e.paper_id, e.paper.title]),
      library.papers[0].paper_id,
    );
    const links = el("div", null, "links");
    body.append(picker, links);
    picker.onchange = () => {
      const current = saved(picker.value);
      links.replaceChildren(
        button(
          current.paper.title,
          () => reader(picker.value, true),
          "choice center-paper",
        ),
      );
      let n = 0;
      for (const e of library.papers) {
        if (e === current) continue;
        const matches = [
          ...(current.note?.includes(e.paper.title) ? ["笔记引用"] : []),
          ...(e.note?.includes(current.paper.title) ? ["被引用"] : []),
          ...e.tags.filter((t) => current.tags.includes(t)).map((t) => "#" + t),
          ...e.paper.authors.filter((a) => current.paper.authors.includes(a)),
        ];
        if (!matches.length) continue;
        n++;
        links.append(
          caption(matches.join(" · ")),
          button(e.paper.title, () => reader(e.paper_id), "choice"),
        );
      }
      if (!n) links.append(caption("暂时没有关联。点上方标题添加标签。"));
    };
    picker.onchange();
  }
  window.addEventListener("beforeunload", (e) => {
    if (drafts.size || comparisons.size) {
      e.preventDefault();
      e.returnValue = true;
    }
  });
  // Retain an incoming draft even if fetching the record fails or is interrupted.
  function receiveDraft(id, incoming) {
    if (
      incoming !== undefined &&
      (!drafts.has(id) ||
        drafts.get(id).note === incoming ||
        confirm("研究台已有另一份未保存草稿。用刚才的笔记替换它吗？"))
    ) {
      drafts.set(id, { ...drafts.get(id), note: incoming });
    }
  }
  function open(floor, id, next) {
    if (next?.paper) receiveDraft(next.paper, next.draft);
    station = id < 0 ? -1 : floor * 8 + id;
    const initial = next?.comparison
      ? "compare"
      : id === -2
        ? "shelf"
        : stations[station] || "find";
    title.textContent =
      id === -2 ? "我的书架" : id < 0 ? "研究台" : rooms[floor][id];
    place.textContent =
      "PAPER DEN　/　" +
      (floor + 1) +
      "F" +
      (id >= 0 ? "　" + (101 + floor * 100 + id) : "");
    filter = "";
    group = "";
    if (id >= 0 && initial === "find") {
      query = "";
      result = null;
      sort = id === 0 ? "newest" : "relevance";
    }
    if (!dialog.open) dialog.showModal();
    const refresh = () =>
      load(
        "正在连接书架…",
        () =>
          hostFrame && Date.now() - snapshotTime < 15000
            ? library
            : api("/library"),
        (data) => {
          sync(data);
          if (next?.results) {
            result = next.results;
            query = result.original_query;
            sort = result.sort || "relevance";
          }
          show(initial, next?.comparison);
          if (next?.paper) reader(next.paper);
        },
        refresh,
      );
    refresh();
  }
  open.sync = sync;
  open.refresh = () => {
    const token = epoch;
    api("/library")
      .then((data) => {
        if (epoch === token) sync(data);
      })
      .catch(() => {});
  };
  return open;
}
