const { test } = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const read = name => fs.readFileSync(__dirname + "/../app/static/" + name, "utf8");
const sample = [
  {id:"a", title:"Learning", authors:["Soo"], year:2022, is_oa:true, type:"review", peer_reviewed:true, relevance:0.95},
  {id:"b", title:"Testing", year:2025, abstract:"Sleep and learning.", cited_by_count:7, relevance:0.71},
  {id:"c", title:"Empty metadata"},
];

function element(tag) {
  return {
    tag, children:[],
    append(...nodes) { this.children.push(...nodes); },
    setAttribute(k,v) { this[k] = v; },
    next(name) { const n = element(name); this.append(n); return n; },
    createTHead() { return this.next("thead"); },
    createTBody() { return this.next("tbody"); },
    insertRow() { return this.next("tr"); },
  };
}
const document = { createElement:element, readyState:"loading", addEventListener() {} };
const research = vm.runInNewContext(read("v7/research.js") + "; Research", {document});
const ids = f => research.filter(sample,f).map(p => p.id).join("");

test("local search combines filters and preserves the source order", () => {
  assert.equal(ids({sort:"newest"}),"bac");
  assert.equal(ids({sort:"cited"}),"bac");
  assert.equal(ids({text:"SOO",oa:true,review:true,peer_reviewed_only:true}),"a");
  assert.equal(ids({text:"sleep",since:2024}),"b");
  assert.equal(ids({until:2025}),"ab");
  assert.equal(ids({since:2026}),"");
  assert.equal(ids({}),"abc");
});
test("an abstract excerpt is a source sentence and never inferred from the title", () => {
  assert.equal(research.excerpt(sample[0]),"");
  assert.equal(research.excerpt({abstract:"Background. We found a difference. Next."}),"We found a difference.");
  assert.equal(research.excerpt({abstract:"背景。结果显示存在差异。"}),"结果显示存在差异。");
});
const item = text => ({available:true, text, location:"Abstract"});
const pair = [
  {paper:sample[0],evidence:{methods:item("A survey"),results:item("Example")}},
  {paper:sample[1],evidence:{methods:item("Interviews"),results:{available:false,text:"Unavailable"}}},
];
test("the overview marks missing evidence, identifies method terms and opens the right row", () => {
  const guide = research.guide(...pair,false).join(" ");
  assert.match(guide,/survey.*interviews/);
  assert.match(guide,/No results excerpt for B/);
  assert.match(research.guide(...pair,true).join(""),/无法判断/);
  let key;
  const section = research.matrix(pair,{},true,k => key=k);
  const rows = section.children.find(n => n.tag==="table").children[1].children;
  assert.equal(rows.length,5);
  assert.equal(rows[3].children[2].textContent,"未提取到");
  rows[2].children[0].children[0].onclick();
  assert.equal(key,"methods");
});
test("second selection stays on the list and notes stay with their pair", () => {
  const PD = { state:{view:"find"}, views:{remember(){},syncResultButtons(){}} };
  const location = {hash:"#/find"};
  vm.runInNewContext(read("v2/app.js"),{window:{PD},document,location});
  PD.app.setCompareSlot("a",sample[0]);
  PD.app.setCompareSlot("b",sample[1]);
  assert.equal(location.hash,"#/find");
  PD.state.compare.note = "first pair";
  PD.app.setCompareSlot("b",sample[1]);
  PD.app.setCompareSlot("b",sample[2]);
  assert.equal(PD.state.compare.note,"");
  PD.app.setCompareSlot("b",sample[2]);
  PD.app.setCompareSlot("b",sample[1]);
  assert.equal(PD.state.compare.note,"first pair");
});

test("comparison renders both paper titles, guidance and the evidence table", () => {
  const root = element("main"), overview = element("div");
  root.querySelectorAll = () => [];
  const PD = {
    state: {
      lang:"zh", library:{papers:[]},
      compare:{a:"a",b:"b",dimension:"results",details:{a:pair[0], b:pair[1]}},
    },
    $:selector => ({"#view-compare":root,"#overview":overview})[selector],
    $$:() => [], esc:String, t:k=>k, truncate:String, formatAuthors:()=>"", host:()=>"", safeUrl:()=>"",
  };
  vm.runInNewContext(read("v2/views.js"), {
    window:{PD}, document, Research:research, requestAnimationFrame() {},
  });
  PD.views.remember(sample);
  PD.views.renderCompare();
  assert.match(root.innerHTML,/Learning/);
  assert.match(root.innerHTML,/Testing/);
  assert.match(root.innerHTML,/测量的指标/);
  assert.equal(overview.children[2].className,"research-overview");
});
