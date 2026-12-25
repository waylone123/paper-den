// Pure helpers shared by the main workspace and standalone reading desk.
const Research = (() => {
  const dimensions = ["object", "methods", "results", "limitations"];
  function filter(papers, f) {
    const q = (f.text || "").trim().toLowerCase();
    const rows = papers.filter(p =>
      (!f.oa || p.is_oa) && (!f.review || p.type === "review") &&
      (!f.peer_reviewed_only || p.peer_reviewed === true) &&
      (!f.since || p.year >= f.since) && (!f.until || (p.year && p.year <= f.until)) &&
      (!q || [p.title, p.abstract, p.venue, ...(p.authors || [])].join(" ").toLowerCase().includes(q))
    );
    const key = { newest: "year", cited: "cited_by_count", relevance: "relevance" }[f.sort];
    return key ? rows.sort((a, b) => (b[key] ?? -1) - (a[key] ?? -1)) : rows;
  }

  // Show an intact, attributable sentence, never infer a finding from a title.
  function excerpt(p) {
    const text = (p.abstract || "").trim();
    const sentences = text.split(/(?<=[。！？])|(?<=[.!?])\s+(?=[A-Z])/u);
    return sentences.find(s => /\b(results? (show|indicat|suggest)|we (found|observed)|conclusions?\b)|研究发现|结果表明|结果显示/i.test(s))
      || sentences.find(s => s.length > 30) || text;
  }

  function evidence(detail, key) {
    const item = detail?.evidence?.[key];
    return item?.available && item.text?.trim() ? item : null;
  }

  function guide(a, b, zh) {
    const say = (cn, en) => zh ? cn : en;
    const notes = [];
    const shared = (a.paper.why_matched || []).filter(term => b.paper.why_matched?.includes(term));
    if (shared.length) notes.push(say("共同匹配词：", "Shared search terms: ") + shared.slice(0, 3).join(" · "));
    if ((a.paper.type === "review") !== (b.paper.type === "review")) {
      const review = a.paper.type === "review" ? "A" : "B";
      notes.push(say("先读 " + review + " 的综述了解背景。引用具体数据时，回查原研究。",
        "Start with review " + review + " for context. Trace numerical claims to the original studies."));
    }
    // Only flag explicit method terms, including their source. A mention
    // alone does not establish the design or justify a causal conclusion.
    const terms = [
      [/\b(?:surveys?|questionnaires?)\b|问卷/i, say("问卷或调查","survey or questionnaire")],
      [/\binterviews?\b|访谈/i, say("访谈","interviews")],
      [/\brandomi[sz]ed\b|随机分组|随机对照/i, say("随机分组","randomization")],
      [/meta[- ]analysis|荟萃分析|元分析/i, say("荟萃分析","meta-analysis")],
      [/\bexperiments?\b|实验/i, say("实验","experiment")],
    ];
    const cues = [a,b].map(d => terms.filter(([pattern]) =>
      pattern.test(evidence(d,"methods")?.text || "")).map(([,label]) => label).join(" / "));
    if (cues.every(Boolean)) {
      notes.push(cues[0] === cues[1]
        ? say("两篇的方法摘录都提到", "Both methods excerpts mention ") + cues[0] + say("。",".")
        : say("方法摘录中的关键词：","Terms in the methods excerpts: ") +
          "A · " + cues[0] + "  /  B · " + cues[1]);
    }
    const missing = [a,b].flatMap((d,i) => evidence(d,"results") ? [] : [i ? "B" : "A"]);
    if (missing.length) notes.push(say("未提取到 " + missing.join("、") + " 的结果。请先查原文，暂时无法判断结论是否一致。",
      "No results excerpt for " + missing.join(" or ") + ". Check the source before comparing conclusions."));
    else {
      const methods = [a,b].every(d => evidence(d,"methods"));
      notes.push(methods ? say("两篇都有方法和结果。先核对样本和测量指标，再判断结果是否一致。",
        "Both report methods and results. Check samples and outcome measures before comparing findings.")
        : say("两篇都有结果，但方法信息不全。不能仅凭结果判断哪篇更可靠。",
          "Both have results, but method details are incomplete. The findings alone cannot establish reliability."));
    }
    return notes;
  }

  function matrix(pair, labels, zh, select) {
    const make = (tag, text) => {
      const node = document.createElement(tag);
      if (text != null) node.textContent = text;
      return node;
    };
    const section = make("section");
    section.className = "research-overview";
    const title = make("h3", zh ? "先看差异，再核对原文" : "Compare the evidence");
    section.append(title);
    for (const note of guide(...pair, zh)) section.append(make("p", note));
    const table = make("table");
    table.setAttribute("aria-label", title.textContent);
    const head = table.createTHead().insertRow();
    for (const label of [zh ? "比较项" : "Compare", "A", "B"]) head.append(make("th", label));
    for (const [index,d] of pair.entries()) {
      head.children[index+1].append(make("span",d.paper.title));
    }
    const body = table.createTBody();
    const year = body.insertRow();
    year.append(make("th", zh ? "发表年份" : "Year"));
    for (const d of pair) year.append(make("td", d.paper.year || "—"));
    for (const key of dimensions) {
      const row = body.insertRow(), heading = make("th"), jump = make("button", labels[key]);
      jump.type = "button";
      jump.onclick = () => select(key);
      heading.append(jump);
      row.append(heading);
      for (const detail of pair) {
        const item = evidence(detail,key);
        const cell = make("td");
        if (item) {
          const quote = make("div",item.text);
          cell.append(quote);
          if (item.location) cell.append(make("small",item.location));
        } else {
          cell.className = "no-evidence";
          cell.textContent = zh ? "未提取到" : "No excerpt";
        }
        row.append(cell);
      }
    }
    section.append(table, make("p", zh ? "点击左侧比较项，查看下方完整证据。未提取到不代表论文没有报告。" :
      "Select a row label for the full excerpts below. Missing excerpts do not imply missing research."));
    return section;
  }
  return {filter, excerpt, matrix, guide, evidence};
})();
