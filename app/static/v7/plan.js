// A point is [angle, radius, storey]. Fractional storeys lie on the stair.
const PI = Math.PI,
  bay = PI / 4,
  rise = 3.45,
  start = 0.165,
  end = PI - start;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const room = (a) => ((Math.round(a / bay) % 8) + 8) % 8;
const offset = (a) => wrap(a - room(a) * bay);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const entryRadius = 10.84;
const origin = [-0.156, 8.47, 0];
const stairHeight = (a) => clamp((a - start) / (end - start), 0, 1);
const rooms = [
  [
    "新刊阅览",
    "论文检索",
    "自然科学",
    "建筑设计",
    "艺术图像",
    "人文社科",
    "历史地理",
    "开放阅览",
  ],
  [
    "研究笔记",
    "专题研读",
    "文献整理",
    "期刊合订",
    "数字媒体",
    "创作工坊",
    "论文收藏",
    "资料复印",
  ],
  [
    "静读室",
    "写作室",
    "珍本室",
    "私人书房",
    "手稿室",
    "知识图谱",
    "沉思室",
    "天光阅览",
  ],
];
// The central table and its seats occupy a single island with a clear route around it.
function allowed(a, r, f) {
  const d = Math.abs(offset(a));
  if (r < 4.52 || r > 15.54) return false;
  if (r < 6.42) {
    const t = wrap(a - Math.round(f) * PI);
    if (r > 6.04 && Math.abs(t) > 0.095) return false;
    if (
      r <= 6.04 &&
      Math.abs(t) > 0.118 &&
      ((f === 0 && t < 0) || (f === 2 && t > 0))
    )
      return false;
    return true;
  }
  if (r < 7.57 && d > 0.095) return false;
  if (r <= 9.59) return true;
  if (r < 10.68 && d > 0.073) return false;
  if (d > bay / 2 - 0.056) return false;
  const x = Math.sin(d) * r,
    z = Math.cos(d) * r;
  return !(z > 12.03 && z < 14.84 && x < 2.48);
}
function step([a, r, f], da, dr) {
  const b = a + da,
    s = r + dr;
  if (!allowed(b, s, f)) return [a, r, f];
  if (s > 6.04) return [b, s, Math.round(f)];
  // Unwrap relative to current flight, including the landing at pi.
  const t = wrap(b - Math.round(f) * PI) + Math.round(f) * PI;
  const flight = clamp(Math.floor(t / PI), 0, 1);
  const h = flight + stairHeight(t - flight * PI);
  return Math.abs(h - f) > 0.08 ? [a, r, f] : [b, s, h];
}
function routeTo(p, level, id) {
  let [a, r, f] = p;
  const path = [];
  function add(b, s, h = f) {
    const delta = wrap(b - a);
    if (Math.abs(delta) + Math.abs(s - r) < 0.00001) return;
    a += delta;
    r = s;
    f = h;
    path.push([a, r, f]);
  }
  if (r < 6.42) {
    const landing =
      level > f ? Math.ceil(f) : level < f ? Math.floor(f) : Math.round(f);
    add(landing * PI, 5.3, landing);
    add(a, 8.5);
  } else if (r < 7.57) {
    add(a, 8.5);
  } else if (r > 9.59) {
    if (r >= 10.68) {
      const x = r * Math.sin(offset(a)),
        z = r * Math.cos(offset(a)),
        axis = a - offset(a);
      if (z >= 14.84) add(axis + Math.sign(x || 1) * 0.224, 15.38);
      if (r * Math.cos(offset(a)) >= 12)
        add(axis + Math.sign(x || 1) * 0.258, 11.56);
      add(axis, 11.45);
    }
    add(a, 8.5);
  }
  if (f !== level) {
    add(f * PI, 8.5);
    add(a, 5.3);
    while (f !== level) {
      const dir = Math.sign(level - f);
      add(a + (dir * PI) / 2, 5.3, f + dir * 0.5);
      add(a + (dir * PI) / 2, 5.3, f + dir * 0.5);
    }
    add(a, 8.5);
  }
  if (id === -1) {
    add(origin[0], 8.5);
    add(a, origin[1]);
  } else if (id === -2) {
    add(level * PI, 8.5);
    add(a, 5.3);
  } else {
    add(id * bay, 8.5);
    add(a, entryRadius);
  }
  return path;
}
