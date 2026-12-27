/* Radial Calendar — day-only customization, 2026-11-28.
 * Based on the radcal day syntax by Jochen (pyjoku), MIT.
 * Local customization: responsive arc labels, callouts, and visual day editing.
 */
"use strict";
const { Plugin, MarkdownRenderChild, MarkdownView, Modal, Notice, Platform, TFile } = require("obsidian");
const NS = "http://www.w3.org/2000/svg";
const TAU = Math.PI * 2;
const DAY_MINUTES = 1440;
const DRAG_STEP = 5;
const EVENT_CATEGORIES = {
  academic: { label: "学业", color: "#5C79D8" },
  rest: { label: "睡眠与休息", color: "#807297" },
  meal: { label: "用餐", color: "#DD8A47" },
  leisure: { label: "文娱与放空", color: "#C7628F" },
  errands: { label: "事务与沟通", color: "#399383" }
};
const COLORS = {
  navy: "#405aaf", blue: "#6394ee", azure: "#3595f0", indigo: "#8184db",
  emerald: "#187f4a", fern: "#549d72", teal: "#48b5ac", mint: "#82e0b4",
  olive: "#929534", green: "#57c978", lime: "#a8ca58", sage: "#8fbf9f",
  ocean: "#19708a", turquoise: "#21c3cd", cyan: "#58c6de", sky: "#91caf5",
  plum: "#a04899", magenta: "#cc70c6", rose: "#e8879a", pink: "#ed8ab5",
  purple: "#ad79ed", violet: "#a88be2", lavender: "#cbbbeb", slate: "#91a1b2",
  copper: "#c47b47", orange: "#f5a451", amber: "#e9b846", yellow: "#ebc34e",
  brick: "#a84640", red: "#f2676b", stone: "#aca398", gray: "#a2a8ad",
  ...Object.fromEntries(Object.entries(EVENT_CATEGORIES).map(([key, { color }]) => [key, color]))
};
const DAY_PALETTES = {
  academic: [COLORS.azure, COLORS.emerald, COLORS.green, COLORS.academic],
  rest: [COLORS.purple, COLORS.lavender, COLORS.rest, "#9087DF"],
  meal: [COLORS.amber, "#F3CF58", COLORS.orange, COLORS.meal],
  leisure: ["#F27E70", COLORS.rose, COLORS.magenta, COLORS.leisure],
  errands: [COLORS.lime, COLORS.teal, COLORS.stone, COLORS.errands]
};

// Shuffle each category independently. Repaints and edits to titles keep the order.
function dayColorPicker(day) {
  const cycles = new Map();
  return key => {
    if (!Object.hasOwn(DAY_PALETTES, key)) return COLORS[key];
    if (!cycles.has(key)) {
      const shades = DAY_PALETTES[key].slice();
      let seed = 2166136261;
      for (const ch of day + "/" + key) seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619);
      for (let i = shades.length - 1; i > 0; i--) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const j = Math.floor(seed / 4294967296 * (i + 1));
        [shades[i], shades[j]] = [shades[j], shades[i]];
      }
      cycles.set(key, { shades, index: 0 });
    }
    const cycle = cycles.get(key);
    return cycle.shades[cycle.index++ % cycle.shades.length];
  };
}

let instanceSequence = 0;
const EVENT_ROW = /^(\s*(?:[-*+]\s+)?)(\d{1,2}:\d{2})(\s*[-–—~]\s*)(\d{1,2}:\d{2})(\s+)(\S.*?)\s*$/u;
const mod = (n, d) => ((n % d) + d) % d;
const point = (cx, cy, radius, angle) => ({
  x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle)
});
const timeText = minutes => `${Math.floor(minutes / 60).toString().padStart(2, "0")}:${(minutes % 60).toString().padStart(2, "0")}`;
const endText = minutes => timeText(minutes > DAY_MINUTES ? minutes - DAY_MINUTES : minutes);
function parseClock(text, allowEndOfDay = false) {
  const match = text.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const hours = Number(match[1]), minutes = Number(match[2]);
  if (hours === 24 && minutes === 0 && allowEndOfDay) return DAY_MINUTES;
  return hours < 24 && minutes < 60 ? hours * 60 + minutes : null;
}
function svg(tag, attrs = {}, text) {
  const el = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, String(value));
  if (text !== undefined) el.textContent = text;
  return el;
}
function html(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}
function parseDay(source) {
  const config = { showCurrentTime: true, startHour: 0, date: "" };
  const blocks = [], warnings = [];
  let type = "day";
  let remarkTarget;
  source.split(/\r?\n/).forEach((raw, index) => {
    const remarkLine = raw.match(/^[ \t]*>[ \t]?(.*)$/);
    if (remarkTarget && remarkLine) {
      remarkTarget.remark = remarkTarget.remark === undefined
        ? remarkLine[1] : `${remarkTarget.remark}\n${remarkLine[1]}`;
      remarkTarget.remarkLines = (remarkTarget.remarkLines ?? 0) + 1;
      return;
    }
    remarkTarget = undefined;
    const line = raw.trim();
    if (!line || line === "---" || line.startsWith("#") || line.startsWith("//")) return;
    const option = line.match(/^(type|showCurrentTime|startHour|date)\s*[:：]\s*(.*?)\s*$/i);
    if (option) {
      const key = option[1].toLowerCase(), value = option[2];
      if (key === "type") {
        type = value.toLowerCase();
        if (type !== "day") warnings.push(`第 ${index + 1} 行：此版本只支持 type: day。`);
      }
      if (key === "showcurrenttime") config.showCurrentTime = value.toLowerCase() !== "false";
      if (key === "starthour" && /^\d+$/.test(value) && +value < 24) config.startHour = +value;
      if (key === "date" && /^\d{4}-\d{2}-\d{2}$/.test(value)) config.date = value;
      return;
    }
    if (type !== "day") return;
    const match = line.match(EVENT_ROW);
    if (!match) { warnings.push(`第 ${index + 1} 行：请写成 09:00-10:00 blue: 活动。`); return; }
    const start = parseClock(match[2]), writtenEnd = parseClock(match[4], true);
    if (start === null || writtenEnd === null) {
      warnings.push(`第 ${index + 1} 行：时间超出 00:00–24:00。`); return;
    }
    if (start === writtenEnd) { warnings.push(`第 ${index + 1} 行：起止时间相同，请为全天事项写 00:00-24:00。`); return; }
    const end = writtenEnd < start ? writtenEnd + DAY_MINUTES : writtenEnd;
    let label = match[6], color = "blue";
    const prefix = label.match(/^([a-z]+)\s*[:：]\s*(.+)$/iu);
    const suffix = label.match(/^(.+?)\s*\|\s*([a-z]+)$/iu);
    if (prefix) { color = prefix[1].toLowerCase(); label = prefix[2].trim(); }
    else if (suffix) { color = suffix[2].toLowerCase(); label = suffix[1].trim(); }
    if (!label) return;
    if (!Object.hasOwn(COLORS, color)) { warnings.push(`第 ${index + 1} 行：颜色 ${color} 未识别，使用 blue。`); color = "blue"; }
    remarkTarget = { start, end, label, color, line: index + 1,
      time: `${timeText(start)}–${timeText(writtenEnd)}${end > DAY_MINUTES ? "（次日）" : ""}` };
    blocks.push(remarkTarget);
  });
  return { config, blocks, warnings, type };
}
function circularIntervals(block) {
  return block.end <= DAY_MINUTES
    ? [[block.start, block.end]]
    : [[block.start, DAY_MINUTES], [0, block.end - DAY_MINUTES]];
}
function freeIntervals(blocks) {
  const gaps = [];
  let end = 0;
  for (const [start, stop] of blocks.flatMap(circularIntervals).sort((a, b) => a[0] - b[0])) {
    if (end < start) gaps.push([end, start]);
    end = Math.max(end, stop);
  }
  if (end < DAY_MINUTES) gaps.push([end, DAY_MINUTES]);
  return gaps;
}
function gapSelection(start, end, requestedStart, color) {
  const duration = Math.min(30, end - start);
  const selectedStart = Math.max(start, Math.min(requestedStart, end - duration));
  return { start: selectedStart, end: selectedStart + duration, label: "", color };
}
function normalizedBody(lines, indent = 0) {
  const body = lines.map(line => line.replace(/\r$/, "").replace(/^ */, spaces => spaces.slice(indent)));
  let first = 0, last = body.length;
  while (first < last && !body[first].trim()) first++;
  while (last > first && !body[last - 1].trim()) last--;
  return { first, text: body.slice(first, last).join("\n") };
}
function scanDays(lines, visit) {
  let fence;
  for (let line = 0; line < lines.length; line++) {
    const marker = lines[line].match(/^( {0,3})(`{3,}|~{3,})([^\r]*)\r?$/);
    if (!marker) continue;
    const [, indent, run, tail] = marker;
    if (fence) {
      if (run[0] !== fence.run[0] || run.length < fence.run.length || tail.trim()) continue;
      if (fence.isDay) {

        const body = normalizedBody(lines.slice(fence.start + 1, line), fence.indent);
        visit(body, fence, line);
      }
      fence = undefined;
    } else if (run[0] !== "`" || !tail.includes("`")) {
      fence = { start: line, run, indent: indent.length, isDay: /^radcal(?:-day)?$/.test(tail.trim()) };
    }
  }
}
function findDayBlock(lines, source, section) {
  const expected = normalizedBody(source.split("\n"));
  const matches = [];
  let dayBlocks = 0;
  scanDays(lines, (body, fence, line) => {
    dayBlocks++;
    if (body.text === expected.text) matches.push({ ...fence, end: line, eventLineBase: fence.start + body.first - expected.first });
  });
  if (section?.text?.replace(/\r\n/g, "\n") === lines.join("\n").replace(/\r\n/g, "\n")) {
    const located = matches.find(match => match.start === section.lineStart && match.end === section.lineEnd);
    if (located) return located;
  }
  if (dayBlocks === 1 && matches.length === 1) return matches[0];
  throw new Error("无法确认要编辑的 RadCal 代码块。请刷新圆盘后再试。");
}
function updateEventRow(line, previous, next) {
  const match = line.match(EVENT_ROW);
  if (!match) throw new Error("事件原文有变化，请刷新圆盘后再试。");
  const [, indent, originalStart, separator, originalEnd, padding, originalLabel] = match;
  const start = next.start === previous.start ? originalStart : timeText(next.start);
  const keepsWrittenEnd = next.end === previous.end && !(next.start === 0 && next.end === DAY_MINUTES);
  const end = keepsWrittenEnd ? originalEnd : endText(next.end);
  const label = next.label === previous.label && next.color === previous.color
    ? originalLabel : `${next.color}: ${next.label}`;
  return `${indent}${start}${separator}${end}${padding}${label}${line.slice(match[0].trimEnd().length)}`;
}
function remarkRows(remark, indent) {
  if (!remark) return [];
  return remark.split("\n").map(line => line ? `${indent}  > ${line}` : `${indent}  >`);
}
function planDayChange(text, source, section, previous, next) {
  const lines = text.split("\n");
  const block = findDayBlock(lines, source, section);
  let line, from, to, replacement;
  if (previous) {
    line = block.eventLineBase + previous.line;
    if (line <= block.start || line >= block.end) throw new Error("找不到需要更新的事件行。");
    const remarksChanged = (previous.remark ?? "") !== (next.remark ?? "");
    const lastLine = line + (remarksChanged ? previous.remarkLines ?? 0 : 0);
    if (lastLine >= block.end) throw new Error("找不到需要更新的备注行。");
    from = { line, ch: 0 };
    to = { line: lastLine, ch: lines[lastLine].replace(/\r$/, "").length };
    const updated = updateEventRow(lines[line], previous, next);
    const eol = lines[line].endsWith("\r") ? "\r" : "";
    const rows = [updated];
    if (remarksChanged) {
      const indent = lines[line].match(/^[ \t]*/)[0];
      rows.push(...remarkRows(next.remark, indent).map(row => row + eol));
    }
    replacement = rows.map(row => row.replace(/\r$/, "")).join("\n");
    lines.splice(line, lastLine - line + 1, ...rows);
    block.end += rows.length - (lastLine - line + 1);
  } else {
    line = block.end;
    from = to = { line, ch: 0 };
    const indent = " ".repeat(block.indent);
    const entry = `${indent}${timeText(next.start)}-${endText(next.end)} ${next.color}: ${next.label}`;
    const rows = [entry, ...remarkRows(next.remark, indent)];
    replacement = `${rows.join("\n")}\n`;
    const eol = lines[line - 1].endsWith("\r") ? "\r" : "";
    lines.splice(line, 0, ...rows.map(row => row + eol));
    block.end += rows.length;
  }
  const body = lines.slice(block.start + 1, block.end);
  const newSource = normalizedBody(body, block.indent).text;
  return { from, to, replacement, text: lines.join("\n"), source: newSource };
}
function adjustEventTime(block, mode, delta) {
  const duration = block.end - block.start;
  let start = block.start, end = block.end;
  if (mode === "move") {
    start += delta;
    end += delta;
  } else {
    const minimum = Math.min(DRAG_STEP, duration);
    if (mode === "start") {
      const earliest = end === DAY_MINUTES ? 0 : end - DAY_MINUTES + 1;
      start = Math.max(earliest, Math.min(end - minimum, start + delta));
    } else {
      const latest = start === 0 ? DAY_MINUTES : start + DAY_MINUTES - 1;
      end = Math.max(start + minimum, Math.min(latest, end + delta));
    }
  }
  const wrappedStart = mod(start, DAY_MINUTES);
  return { ...block, start: wrappedStart, end: wrappedStart + end - start };
}
function assignTracks(blocks) {
  const tracks = [];
  return blocks.map(block => {
    const intervals = circularIntervals(block);
    let track = tracks.findIndex(existing => !existing.some(a => intervals.some(b => a[0] < b[1] && b[0] < a[1])));
    if (track < 0) { track = tracks.length; tracks.push([]); }
    tracks[track].push(...intervals);
    return { ...block, track };
  });
}
function arcPath(cx, cy, radius, start, end, reverse = false) {
  const from = reverse ? end : start, to = reverse ? start : end;
  const count = Math.max(1, Math.ceil(Math.abs(to - from) / Math.PI));
  const first = point(cx, cy, radius, from);
  let d = `M ${first.x} ${first.y}`;
  for (let i = 1; i <= count; i++) {
    const p = point(cx, cy, radius, from + (to - from) * i / count);
    d += ` A ${radius} ${radius} 0 0 ${reverse ? 0 : 1} ${p.x} ${p.y}`;
  }
  return d;
}
function sectorPath(cx, cy, inner, outer, start, end) {
  const lastInner = point(cx, cy, inner, end);
  return `${arcPath(cx, cy, outer, start, end)} L ${lastInner.x} ${lastInner.y} ${arcPath(cx, cy, inner, start, end, true).replace(/^M [^A]+/, "")} Z`;
}
const graphemes = text => typeof Intl.Segmenter === "function"
  ? [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text)].map(x => x.segment)
  : Array.from(text);
function wrapLabel(text, maxWidth, measure) {
  const lines = [];
  let current = "";
  for (const char of graphemes(text)) {
    if (current && measure(current + char) > maxWidth) {
      if (lines.length === 1) {
        const ending = graphemes(current.trimEnd());
        while (ending.length && measure(ending.join("").trimEnd() + "…") > maxWidth) ending.pop();
        return [...lines, ending.join("").trimEnd() + "…"];
      }
      lines.push(current.trimEnd());
      current = char.trimStart();
    }
    else current += char;
  }
  if (current) lines.push(current.trimEnd());
  return lines.length ? lines : [text];
}
function fitArc(label, sweep, radius, thickness, measure) {
  // Keep a single label within a readable semicircle, with padding at both ends.
  const usableSweep = Math.min(sweep - 0.08, Math.PI * 0.94);
  if (usableSweep <= 0 || thickness < 22) return null;
  for (const fontSize of [14, 13, 12]) {
    if (measure(label, fontSize) + 22 <= usableSweep * radius && fontSize + 12 <= thickness) {
      return { fontSize, sweep: usableSweep };
    }
  }
  return null;
}
function balanceCalloutSides(items, rowGap, guideRadius) {
  const loads = { "-1": 0, "1": 0 };
  for (const item of items) loads[item.side] += item.height + rowGap;
  const crowdedSide = loads[-1] > loads[1] ? -1 : 1;
  let excess = loads[crowdedSide] - loads[-crowdedSide];
  const candidates = items.filter(item => item.side === crowdedSide && Math.abs(item.turnToPole) <= Math.PI / 3)
    .sort((a, b) => Math.abs(a.turnToPole) - Math.abs(b.turnToPole));
  const routedByPole = { "-1": 0, "1": 0 };
  for (const item of candidates) {
    const { pole } = item;
    if (routedByPole[pole] >= 2) continue;
    const rowHeight = item.height + rowGap;
    // Move only when it leaves a materially more even pair of columns.
    if (excess <= rowHeight * 2 + rowGap) break;
    item.side = -crowdedSide;
    // Leaders farther from the pole pass outside the ones already routed through it.
    const lane = ++routedByPole[pole];
    item.crossing = { lane, radius: guideRadius + 7 * lane };
    excess -= rowHeight * 2;
  }
}
function placeCallouts(items, width, cx, cy, radius, measure) {
  const topPadding = 14, bottomPadding = 18, rowGap = 10;
  const guideRadius = radius + 20, elbowDistance = radius + 36, textGap = 7;
  const labelWidth = Math.max(64, width / 2 - elbowDistance - textGap - topPadding);
  const baseHeight = cy + radius + 38;
  for (const item of items) {
    item.side = Math.cos(item.mid) >= 0 ? 1 : -1;
    item.pole = Math.sin(item.mid) < 0 ? -1 : 1;
    item.turnToPole = mod(item.pole * Math.PI / 2 - item.mid + Math.PI, TAU) - Math.PI;
    item.lines = wrapLabel(item.block.label, labelWidth, text => measure(text, 12));
    item.height = 14 + item.lines.length * 17 + 8;
  }
  balanceCalloutSides(items, rowGap, guideRadius);
  const maxExitAngle = Math.PI / 4, angularGap = Math.PI / 30;
  const exitRoom = { "-1": { "-1": maxExitAngle, "1": maxExitAngle }, "1": { "-1": maxExitAngle, "1": maxExitAngle } };
  for (const { side, pole, turnToPole, crossing } of items) {
    if (crossing) continue;
    // Stop transferred leaders before the first local leader in this quadrant.
    exitRoom[side][pole] = Math.min(exitRoom[side][pole], Math.max(0, Math.abs(turnToPole) - angularGap));
  }
  for (const item of items) {
    const guide = item.crossing?.radius ?? guideRadius;
    const bend = point(cx, cy, guide, item.mid);
    item.anchor = point(cx, cy, item.outer - 2, item.mid);
    item.exitY = bend.y;
    item.leader = `M ${item.anchor.x} ${item.anchor.y} L ${bend.x} ${bend.y}`;
    if (item.crossing) {
      const { pole, side, turnToPole } = item;
      // The inner route continues farther so the outer arc never cuts across its exit.
      const opening = exitRoom[side][pole] * (item.crossing.lane === 1 ? 1 : 0.55);
      const turnPastPole = -pole * side * opening;
      const exit = point(cx, cy, guide, pole * Math.PI / 2 + turnPastPole);
      item.exitY = exit.y;
      item.leader += ` A ${guide} ${guide} 0 0 ${turnToPole + turnPastPole > 0 ? 1 : 0} ${exit.x} ${exit.y}`;
    }
  }
  let height = baseHeight;
  for (const side of [-1, 1]) {
    const group = items.filter(item => item.side === side)
      .sort((a, b) => a.exitY - b.exitY || a.block.start - b.block.start);
    let nextTop = topPadding;
    for (const item of group) {
      item.top = Math.max(nextTop, item.exitY - item.height / 2 + 2);
      nextTop = item.top + item.height + rowGap;
    }
    const stackedHeight = group.reduce((total, item) => total + item.height + rowGap, 0) - rowGap;
    let nextBottom = Math.max(baseHeight - bottomPadding, topPadding + stackedHeight);
    const guideX = cx + side * guideRadius;
    const elbowX = cx + side * elbowDistance;
    const curveInset = (elbowX - guideX) * 0.4;
    // Identical horizontal controls keep the curves ordered between the exits and rows.
    for (let i = group.length - 1; i >= 0; i--) {
      const item = group[i];
      item.top = Math.min(item.top, nextBottom - item.height);
      nextBottom = item.top - rowGap;
      item.textX = elbowX + side * textGap;
      const targetY = item.top + item.height / 2 - 2;
      item.leader += ` H ${guideX} C ${guideX + curveInset} ${item.exitY} ${elbowX - curveInset} ${targetY} ${elbowX} ${targetY} H ${item.textX}`;
      height = Math.max(height, item.top + item.height + bottomPadding, item.exitY + 8);
    }
  }
  return height;
}
function darkInk(hex) {
  const rgb = hex.slice(1).match(/../g).map(x => parseInt(x, 16) / 255).map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const luminance = rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
  if (luminance > 0.25) return "#17252e";
  return luminance >= 0.18 ? "#000" : "#fff";
}
function todayString() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function showEventDetails(feedback, block) {
  feedback.textContent = `${block.time} · ${block.label}`;
  if (block.remark) feedback.appendChild(html("div", "radcal-day-remark", block.remark));
}
function choosePreviewColor(blocks, lastOffered) {
  const counts = Object.fromEntries(Object.keys(EVENT_CATEGORIES).map(color => [color, 0]));
  for (const block of blocks) {
    if (Object.hasOwn(counts, block.color)) counts[block.color]++;
  }
  const leastUsed = Math.min(...Object.values(counts));
  const choices = Object.keys(counts).filter(color => counts[color] === leastUsed);
  const pool = choices.length > 1 ? choices.filter(color => color !== lastOffered) : choices;
  return pool[Math.floor(Math.random() * pool.length)];
}
function missingMealRemark(event) {
  return event.color === "meal" && !event.remark?.trim();
}
class EventModal extends Modal {
  constructor(app, previous, initial, save) {
    super(app);
    this.previous = previous;
    this.initial = initial;
    this.save = save;
  }
  onOpen() {
    this.titleEl.textContent = this.previous ? "编辑事件" : "新建事件";
    const form = html("form", "radcal-event-form");
    const time = html("fieldset", "radcal-event-time");
    time.appendChild(html("legend", "", "时间段"));
    const start = this.field(time, "开始", timeText(this.initial.start), "HH:MM");
    const end = this.field(time, "结束", endText(this.initial.end), "HH:MM");
    const timing = html("p", "radcal-event-help", "结束早于开始时，视为次日。全天可填 00:00 至 24:00。");
    time.appendChild(timing);
    form.appendChild(time);
    const name = this.field(form, "事件标题", this.initial.label, "例如：复习、午饭");
    const remarkField = this.field(form, "备注（可选）", this.initial.remark ?? "", "补充细节、来源或想法", "textarea");
    const colors = html("fieldset", "radcal-event-colors");
    colors.appendChild(html("legend", "", "活动类别"));
    for (const [key, category] of Object.entries(EVENT_CATEGORIES)) {
      const label = html("label", "radcal-event-color");
      label.style.setProperty("--radcal-swatch", `conic-gradient(${DAY_PALETTES[key].map((shade, i) => `${shade} ${i*25}% ${(i+1)*25}%`).join(",")})`);
      const input = html("input");
      input.type = "radio";
      input.name = "color";
      input.value = key;
      input.checked = key === this.previous?.color;
      const swatch = html("span", "radcal-event-swatch");
      swatch.setAttribute("aria-hidden", "true");
      label.append(input, swatch, html("span", "", category.label));
      colors.appendChild(label);
    }
    form.appendChild(colors);
    const updateRequirement = () => {
      const required = colors.querySelector("input:checked")?.value === "meal";
      remarkField.required = required;
      remarkField.parentElement.firstChild.textContent = required ? "备注（必填）" : "备注（可选）";
      remarkField.setCustomValidity(required && !remarkField.value.trim() ? "请填写用餐备注。" : "");
    };
    let manual = Boolean(colors.querySelector("input:checked"));
    colors.addEventListener("change", () => { manual = true; updateRequirement(); });
    colors.addEventListener("click", event => { if (event.target.type === "radio") manual = true; });
    name.addEventListener("input", () => {
      if (manual) return;
      const guess = inferCategory(name.value);
      for (const radio of colors.querySelectorAll("input")) radio.checked = radio.value === guess;
      updateRequirement();
    });
    remarkField.addEventListener("input", updateRequirement);
    updateRequirement();
    const error = html("p", "radcal-event-error");
    error.setAttribute("role", "alert");
    error.hidden = true;
    form.appendChild(error);
    const actions = html("div", "radcal-event-actions");
    const cancel = html("button", "", "取消");
    cancel.type = "button";
    cancel.addEventListener("click", () => this.close());
    const submit = html("button", "mod-cta", "保存");
    submit.type = "submit";
    actions.append(cancel, submit);
    form.appendChild(actions);
    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (submit.disabled) return;
      error.hidden = true;
      const startMinute = parseClock(start.value);
      const endMinute = parseClock(end.value, true);
      const label = name.value.trim();
      const remark = remarkField.value.trim() ? remarkField.value : "";
      const showError = (message, field) => {
        error.textContent = message;
        error.hidden = false;
        field?.focus();
      };
      if (startMinute === null) return showError("请输入有效的开始时间（00:00–23:59）。", start);
      if (endMinute === null) return showError("请输入有效的结束时间（00:00–24:00）。", end);
      if (startMinute === endMinute) return showError("开始和结束时间不能相同。", end);
      if (!label) return showError("请填写事件名称。", name);
      const choice = colors.querySelector("input:checked");
      if (!choice) return showError("请选择活动类别。", colors.querySelector("input"));
      const color = choice.value;
      if (missingMealRemark({ color, remark })) return showError("请填写用餐备注。", remarkField);
      const endAt = endMinute < startMinute ? endMinute + DAY_MINUTES : endMinute;
      submit.disabled = true;
      try {
        await this.save({ start: startMinute, end: endAt, label, color, remark });
        this.close();
      } catch (failure) {
        showError(failure.message);
        submit.disabled = false;
      }
    });
    this.contentEl.appendChild(form);
    (this.previous ? start : name).focus();
  }
  field(parent, caption, value, placeholder, tag = "input") {
    const label = html("label", "radcal-event-field", caption);
    const input = html(tag);
    if (tag === "input") input.type = "text";
    else input.rows = 3;
    input.value = value;
    input.placeholder = placeholder;
    label.appendChild(input);
    parent.appendChild(label);
    return input;
  }
  onClose() {
    this.contentEl.replaceChildren();
  }
}
class DayView extends MarkdownRenderChild {
  constructor(containerEl, source, ctx, app) {
    super(containerEl);
    this.source = source;
    this.ctx = ctx;
    this.app = app;
    this.sourcePath = ctx.sourcePath || "";
    this.parsed = parseDay(source);
    this.canEdit = (Platform.isDesktopApp || Platform.isMobile) && this.parsed.type === "day" && Boolean(this.sourcePath)
      && !containerEl.closest(".markdown-embed, .callout, blockquote, li");
    this.id = `radcal-day-${++instanceSequence}`;
    this.disposed = false;
    this.lastWidth = 0;
    this.frame = 0;
  }
  onload() {
    this.root = html("div", "radcal-day-only");
    this.inView = typeof IntersectionObserver === "undefined";
    this.containerEl.appendChild(this.root);
    this.render();
    if (typeof ResizeObserver !== "undefined") {
      this.observer = new ResizeObserver(() => {
        const width = this.containerEl.getBoundingClientRect().width;
        if (Math.abs(width - this.lastWidth) > 2) this.scheduleRender();
      });
      this.observer.observe(this.containerEl);
      this.register(() => this.observer.disconnect());
    }
    this.register(() => {
      this.disposed = true;
      cancelAnimationFrame(this.frame);
      if (this.drag) this.finishDrag(false);
      this.root.remove();
    });
    if (this.canEdit) {
      this.registerDomEvent(this.root.ownerDocument, "keydown", event => {
        if (!this.drag || event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        this.finishDrag(false);
      }, true);
    }
    if (typeof IntersectionObserver !== "undefined") {
      const visibility = new IntersectionObserver(entries => {
        this.inView = entries[entries.length - 1].isIntersecting;
        this.updateClock();
      });
      visibility.observe(this.root);
      this.register(() => visibility.disconnect());
    }
    this.registerDomEvent(this.root.ownerDocument, "visibilitychange", () => this.updateClock());
    this.register(() => window.clearTimeout(this.clockTimer));
    if (document.fonts) document.fonts.ready.then(() => { if (!this.disposed) this.scheduleRender(); });
  }
  scheduleRender() {
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(() => {
      if (this.disposed) return;
      if (this.drag) this.renderDeferred = true;
      else this.render();
    });
  }
  openEvent(previous, initial = previous) {
    if (this.saving) return;
    const source = this.source;
    new EventModal(this.app, previous, initial, next => this.saveEvent(source, previous, next)).open();
  }
  openGap(selection) {
    this.lastOfferedColor = selection.color;
    this.openEvent(null, selection);
  }
  async saveEvent(source, previous, next) {
    if (previous && ["start", "end", "label", "color"].every(key => previous[key] === next[key])
      && (previous.remark ?? "") === (next.remark ?? "")) return;
    if (this.disposed || this.source !== source) throw new Error("圆盘已更新，请重新打开事件。");
    if (this.saving) throw new Error("上一次修改仍在保存，请稍后再试。");
    this.saving = true;
    try {
      const file = this.app.vault.getAbstractFileByPath(this.sourcePath);
      if (!(file instanceof TFile)) throw new Error("找不到这个圆盘所属的 Markdown 笔记。");
      const section = this.ctx.getSectionInfo(this.containerEl);
      const editors = this.app.workspace.getLeavesOfType("markdown").map(leaf => leaf.view)
        .filter(view => view instanceof MarkdownView && view.file?.path === file.path && view.getMode() === "source");
      const sourceView = editors.find(view => view.containerEl.contains(this.containerEl)) || editors[0];
      let change;
      if (sourceView) {
        const current = sourceView.editor.getValue();
        if (editors.some(view => view.editor.getValue() !== current)) {
          throw new Error("同一篇笔记在多个窗格中有不同内容，请先同步编辑。");
        }
        change = planDayChange(current, source, section, previous, next);
        sourceView.editor.replaceRange(change.replacement, change.from, change.to);
      } else {
        await this.app.vault.process(file, current => {
          change = planDayChange(current, source, section, previous, next);
          return change.text;
        });
      }
      if (!this.disposed) {
        this.source = change.source;
        this.parsed = parseDay(change.source);
        this.render();
      }
    } finally {
      this.saving = false;
    }
  }
  cursorMinutes(chart, event, startHour) {
    const matrix = chart.getScreenCTM();
    if (!matrix) return null;
    const p = chart.createSVGPoint();
    p.x = event.clientX;
    p.y = event.clientY;
    const local = p.matrixTransform(matrix.inverse());
    const { cx, cy, radius } = this.geometry;
    if (Math.hypot(local.x - cx, local.y - cy) < radius / 3) return null;
    const angle = Math.atan2(local.y - cy, local.x - cx) + Math.PI / 2;
    return mod(angle * DAY_MINUTES / TAU + startHour * 60, DAY_MINUTES);
  }
  drawSelection(preview, feedback, inner, outer, selection, angle) {
    const { cx, cy } = this.geometry;
    const { start, end, color, label } = selection;
    preview.removeAttribute("display");
    preview.setAttribute("d", sectorPath(cx, cy, inner, outer, angle(start), angle(end)));
    preview.setAttribute("fill", COLORS[color]);
    feedback.textContent = `${timeText(start)}–${endText(end)}${end > DAY_MINUTES ? "（次日）" : ""}${label ? ` · ${label}` : ""}`;
  }
  clearGapHover() {
    if (!this.gapHover) return;
    this.gapHover.preview.setAttribute("display", "none");
    this.gapHover.feedback.textContent = "";
    this.gapHover = null;
  }
  bindGap(target, gap, { chart, preview, feedback, inner, outer, angle, startHour }) {
    const [start, end] = gap;
    const colorForGap = () => this.gapHover?.target === target
      ? this.gapHover.selection.color : choosePreviewColor(this.parsed.blocks, this.lastOfferedColor);
    const showAt = event => {
      if (this.drag || this.saving) return null;
      const minutes = this.cursorMinutes(chart, event, startHour);
      if (minutes === null) return null;
      let position = minutes;
      if (end === DAY_MINUTES && position < start) position += DAY_MINUTES;
      if (start === 0 && position > end) position -= DAY_MINUTES;
      const next = gapSelection(start, end, Math.round(position / DRAG_STEP) * DRAG_STEP, colorForGap());
      if (this.gapHover?.target !== target || this.gapHover.selection.start !== next.start) {
        this.gapHover = { target, selection: next, preview, feedback };
        this.drawSelection(preview, feedback, inner, outer, next, angle);
      }
      return { minutes, next };
    };
    if (Platform.isMobile) {
      target.addEventListener("keydown", event => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        event.stopPropagation();
        this.openGap(gapSelection(start,end,start,colorForGap()));
      });
      this.bindClick(target, event => {
        const selection = event.detail ? showAt(event)?.next : null;
        this.clearGapHover();
        this.openGap(selection || gapSelection(start,end,start,colorForGap()));
      });
      return;
    }
    target.addEventListener("pointerenter", showAt);
    target.addEventListener("pointermove", showAt);
    target.addEventListener("pointerleave", () => {
      if (!this.drag && this.gapHover?.target === target) this.clearGapHover();
    });
    target.addEventListener("pointerdown", event => {
      if (!event.isPrimary || event.button !== 0) return;
      const shown = showAt(event);
      if (!shown) return;
      event.preventDefault();
      event.stopPropagation();
      target.setPointerCapture(event.pointerId);
      this.drag = {
        mode: "new", target, pointerId: event.pointerId, last: shown.minutes, delta: 0,
        gap, initialStart: shown.next.start, next: shown.next, chart, preview, feedback, startHour, inner, outer
      };
    });
    target.addEventListener("click", event => event.stopPropagation());
    target.addEventListener("keydown", event => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      event.stopPropagation();
      const selection = this.gapHover?.target === target
        ? this.gapHover.selection : gapSelection(start, end, start, colorForGap());
      this.clearGapHover();
      this.openGap(selection);
    });
  }
  bindClick(el, action) {
    el.addEventListener("mousedown", event => {
      if (el.namespaceURI === NS) event.preventDefault();
      event.stopPropagation();
    });
    el.addEventListener("pointerdown", () => { this.skipDragClick = false; });
    el.addEventListener("click", event => {
      event.stopPropagation();
      if (!this.skipDragClick || event.detail === 0) action(event);
      this.skipDragClick = false;
    });
  }
  startDrag(event, mode, item, sector, chart, preview, feedback, startHour) {
    if (!event.isPrimary || event.button !== 0 || this.drag || this.saving) return;
    const minutes = this.cursorMinutes(chart, event, startHour);
    if (minutes === null) return;
    event.stopPropagation();
    this.clearGapHover();
    const target = event.currentTarget;
    target.setPointerCapture(event.pointerId);
    this.drag = {
      target, pointerId: event.pointerId, x: event.clientX, y: event.clientY, last: minutes, delta: 0,
      mode, item, sector, chart, preview, feedback, startHour, source: this.source
    };
  }
  moveDrag(event, angle) {
    const drag = this.drag;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const minutes = this.cursorMinutes(drag.chart, event, drag.startHour);
    if (minutes === null) return;
    drag.delta += mod(minutes - drag.last + DAY_MINUTES / 2, DAY_MINUTES) - DAY_MINUTES / 2;
    drag.last = minutes;
    const delta = Math.round(drag.delta / DRAG_STEP) * DRAG_STEP;
    if (drag.mode === "new") {
      const next = gapSelection(...drag.gap, drag.initialStart + delta, drag.next.color);
      if (next.start !== drag.next.start) {
        drag.next = next;
        this.drawSelection(drag.preview, drag.feedback, drag.inner, drag.outer, next, angle);
      }
      return;
    }
    const threshold = drag.mode === "move" ? 4 : 2;
    if (!drag.next && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < threshold) return;
    drag.next = adjustEventTime(drag.item.block, drag.mode, delta);
    drag.sector.classList.add("is-dragging");
    this.drawSelection(drag.preview, drag.feedback, drag.item.inner, drag.item.outer, drag.next, angle);
  }
  finishDrag(commit) {
    const drag = this.drag;
    if (!drag) return;
    this.drag = null;
    this.skipDragClick = Boolean(drag.next) || !commit;
    if (drag.target.hasPointerCapture(drag.pointerId)) drag.target.releasePointerCapture(drag.pointerId);
    if (drag.mode === "new") this.clearGapHover();
    else {
      drag.sector.classList.remove("is-dragging");
      drag.preview.setAttribute("display", "none");
      if (drag.next) showEventDetails(drag.feedback, drag.item.block);
    }
    if (this.renderDeferred && !this.disposed) this.scheduleRender();
    this.renderDeferred = false;
    if (!commit || this.disposed) return;
    if (drag.mode === "new") this.openGap(drag.next);
    else if (drag.next) {
      if (missingMealRemark(drag.next)) return this.openEvent(drag.item.block, drag.next);
      void this.saveEvent(drag.source, drag.item.block, drag.next).catch(error => new Notice(error.message));
    }
  }
  render() {
    this.clearGapHover();
    this.root.replaceChildren();
    const { config, blocks, warnings } = this.parsed;
    this.lastWidth = this.containerEl.getBoundingClientRect().width;
    const width = Math.max(560, Math.min(1100, this.lastWidth || 760));
    const radius = Math.min(228, Math.max(140, (width - 280) / 2));
    const cx = width / 2, cy = radius + 40;
    this.geometry = { cx, cy, radius };
    const family = getComputedStyle(this.root).fontFamily || "sans-serif";
    const canvas = document.createElement("canvas");
    const metrics = canvas.getContext("2d");
    const measure = (text, size = 12) => {
      metrics.font = `600 ${size}px ${family}`;
      return metrics.measureText(text).width;
    };
    const tracked = assignTracks(blocks);
    const trackCount = Math.max(1, ...tracked.map(b => b.track + 1));
    const thickness = Math.max(48, radius * 0.30);
    const lane = thickness / trackCount;
    const angle = minutes => (minutes - config.startHour * 60) / DAY_MINUTES * TAU - Math.PI / 2;
    const noteDate = config.date || (this.sourcePath.match(/(?:^|\/)(\d{4}-\d{2}-\d{2})\.md$/) || [])[1];
    const pickColor = dayColorPicker(noteDate || this.sourcePath);
    const items = tracked.map((block, index) => {
      const start = angle(block.start), end = angle(block.end), mid = (start + end) / 2;
      const outer = radius - block.track * lane, inner = outer - lane + (trackCount > 1 ? 3 : 0);
      const labelRadius = (outer + inner) / 2;
      return { block, index, shade: pickColor(block.color), start, end, mid, inner, outer, labelRadius,
        arc: fitArc(block.label, end - start, labelRadius, outer - inner, measure) };
    });
    const external = items.filter(x => !x.arc);
    const height = placeCallouts(external, width, cx, cy, radius, measure);
    const viewport = html("div", "radcal-day-viewport");
    this.root.appendChild(viewport);
    const chart = svg("svg", { viewBox: `0 0 ${width} ${height}`, width, height,
      class: "radcal-day-chart", role: this.canEdit ? "group" : "img", "aria-labelledby": `${this.id}-title ${this.id}-desc` });
    chart.style.width = `${width}px`;
    chart.appendChild(svg("title", { id: `${this.id}-title` }, "00:00–24:00 日程圆环"));
    chart.appendChild(svg("desc", { id: `${this.id}-desc` }, `${blocks.length} 项活动；悬停或聚焦查看完整标题、时间和备注。`));
    viewport.appendChild(chart);
    chart.appendChild(svg("circle", { cx, cy, r: radius + 14, class: "radcal-day-outline" }));
    chart.appendChild(svg("circle", { cx, cy, r: radius - thickness - 4, class: "radcal-day-hole" }));
    const defs = svg("defs");
    chart.appendChild(defs);
    for (let hour = 0; hour < 24; hour++) {
      const a = angle(hour * 60), p1 = point(cx, cy, radius + (hour % 3 === 0 ? 5 : 9), a), p2 = point(cx, cy, radius + 14, a);
      chart.appendChild(svg("line", { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, class: "radcal-day-tick" }));
      if (hour % 3 === 0) {
        const p = point(cx, cy, radius - thickness - 21, a);
        chart.appendChild(svg("text", { x: p.x, y: p.y, class: "radcal-day-hour", "text-anchor": "middle", "dominant-baseline": "central" }, String(hour)));
      }
    }
    const preview = svg("path", { class: "radcal-day-drag-preview", display: "none", "aria-hidden": "true" });
    const feedback = html("div", "radcal-day-detail");
    feedback.setAttribute("aria-live", "polite");
    this.root.appendChild(feedback);
    if (this.canEdit) {
      const inner = radius - thickness;
      for (const [start, end] of freeIntervals(blocks)) {
        const titleId = `${this.id}-gap-${start}`;
        const gap = svg("path", {
          d: sectorPath(cx, cy, inner, radius, angle(start), angle(end)),
          class: "radcal-day-gap", tabindex: "0", role: "button", "aria-labelledby": titleId
        });
        gap.appendChild(svg("title", { id: titleId }, `${timeText(start)}–${timeText(end)} 空白时段`));
        this.bindGap(gap, [start, end], { chart, preview, feedback, inner, outer: radius, angle, startHour: config.startHour });
        chart.appendChild(gap);
      }
    }
    const sectors = svg("g", { class: "radcal-day-sectors" });
    const labels = svg("g", { class: "radcal-day-labels" });
    chart.appendChild(sectors);
    if (this.canEdit) {
      chart.appendChild(preview);
      chart.addEventListener("pointermove", event => this.moveDrag(event, angle));
      chart.addEventListener("pointerup", event => {
        if (this.drag?.pointerId === event.pointerId) this.finishDrag(true);
      });
      const cancel = event => {
        if (this.drag?.pointerId === event.pointerId) this.finishDrag(false);
      };
      chart.addEventListener("pointercancel", cancel);
      chart.addEventListener("lostpointercapture", cancel);
    }
    chart.appendChild(labels);
    let hovered, focused, highlighted;
    const updateHighlight = () => {
      const active = hovered ?? focused;
      if (highlighted !== active) {
        highlighted?.sector.classList.remove("is-active");
        highlighted?.label.classList.remove("is-active");
        active?.sector.classList.add("is-active");
        active?.label.classList.add("is-active");
        highlighted = active;
      }
      if (this.drag || this.gapHover) return;
      if (active) showEventDetails(feedback, active.block);
      else feedback.textContent = "";
    };
    for (const item of items) {
      const { block, index } = item;
      const group = svg("g", { class: "radcal-day-event" });
      const titleId = `${this.id}-event-${index}`;
      const sector = svg("path", { d: sectorPath(cx, cy, item.inner, item.outer, item.start, item.end),
        fill: item.shade, class: "radcal-day-sector", tabindex: "0", role: this.canEdit ? "button" : "img",
        "aria-labelledby": titleId, "data-label": block.label, "data-index": index });
      sector.appendChild(svg("title", { id: titleId }, `${block.time}\n${block.label}`));
      if (block.remark) {
        const remarkId = `${titleId}-remark`;
        sector.setAttribute("aria-describedby", remarkId);
        sector.appendChild(svg("desc", { id: remarkId }, block.remark));
      }
      group.appendChild(sector);
      sectors.appendChild(group);
      const label = svg("g", { class: `radcal-day-label ${item.arc ? "is-arc" : "is-callout"}`, "data-index": index });
      labels.appendChild(label);
      if (item.arc) {
        // Reverse lower-half paths to keep letters upright; never compress glyphs.
        const half = item.arc.sweep / 2, reverse = Math.sin(item.mid) > 0;
        const pathId = `${this.id}-arc-${index}`;
        defs.appendChild(svg("path", { id: pathId, d: arcPath(cx, cy, item.labelRadius, item.mid - half, item.mid + half, reverse) }));
        const text = svg("text", { class: "radcal-day-arc-text", "font-size": item.arc.fontSize,
          fill: darkInk(item.shade), dy: "0.35em", "text-anchor": "middle" });
        text.appendChild(svg("textPath", { href: `#${pathId}`, startOffset: "50%" }, block.label));
        label.appendChild(text);
      } else {
        label.appendChild(svg("path", { d: item.leader,
          class: "radcal-day-leader", stroke: item.shade }));
        label.appendChild(svg("circle", { cx: item.anchor.x, cy: item.anchor.y, r: 2.5, fill: item.shade }));
        const alignment = item.side > 0 ? "start" : "end";
        label.appendChild(svg("text", { x: item.textX, y: item.top + 10, "text-anchor": alignment, class: "radcal-day-callout-time" }, block.time));
        const text = svg("text", { "text-anchor": alignment, class: "radcal-day-callout-text" });
        item.lines.forEach((line, i) => text.appendChild(svg("tspan", { x: item.textX, y: item.top + 29 + i * 17 }, line)));
        label.appendChild(text);
      }
      const highlight = { sector, label, block };
      group.addEventListener("mouseenter", () => { hovered = highlight; updateHighlight(); });
      group.addEventListener("mouseleave", () => { if (hovered === highlight) hovered = undefined; updateHighlight(); });
      sector.addEventListener("focus", () => { focused = highlight; updateHighlight(); });
      sector.addEventListener("blur", () => { if (focused === highlight) focused = undefined; updateHighlight(); });
      if (this.canEdit) {
        this.bindClick(sector, () => this.openEvent(block));
        sector.addEventListener("keydown", event => {
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          event.stopPropagation();
          this.openEvent(block);
        });
        if (Platform.isMobile) continue;
        const bindDrag = (target, mode) => target.addEventListener("pointerdown", event => {
          this.startDrag(event, mode, item, sector, chart, preview, feedback, config.startHour);
        });
        const allDay = block.end - block.start === DAY_MINUTES;
        if (!allDay) {
          sector.classList.add("is-movable");
          bindDrag(sector, "move");
        }
        const sweep = item.end - item.start;
        const inset = Math.min(6 / item.labelRadius, sweep / 4);
        const needsOffset = allDay || sweep * item.labelRadius <= 28;
        const offset = needsOffset ? Math.max(8, Math.min(14, (item.outer - item.inner) / 3)) : 0;
        for (const [mode, a, r] of [
          ["start", item.start + inset, item.labelRadius - offset],
          ["end", item.end - inset, item.labelRadius + offset]
        ]) {
          const p = point(cx, cy, r, a);
          const handle = svg("circle", {
            cx: p.x, cy: p.y, r: 5, class: `radcal-day-handle is-${mode}`, "aria-hidden": "true"
          });
          handle.appendChild(svg("title", {}, mode === "start" ? "拖动调整开始时间" : "拖动调整结束时间"));
          this.bindClick(handle, () => this.openEvent(block));
          bindDrag(handle, mode);
          group.appendChild(handle);
        }
      } else sector.addEventListener("click", () => sector.focus());
    }
    this.clockGroup = svg("g", { class: "radcal-day-clock", "pointer-events": "none" });
    chart.appendChild(this.clockGroup);
    this.clockLine = svg("line", { class: "radcal-day-now" });
    this.clockDot = svg("circle", { r: 4, class: "radcal-day-now-dot" });
    this.clockGroup.appendChild(this.clockLine);
    this.clockGroup.appendChild(this.clockDot);
    // Center disk keeps the moving hand away from the center text.
    chart.appendChild(svg("circle", { cx, cy, r: Math.max(34, radius - thickness - 44), class: "radcal-day-center-mask" }));
    this.centerTime = svg("text", { x: cx, y: cy - 3, class: "radcal-day-center-time", "text-anchor": "middle", "dominant-baseline": "central" });
    chart.appendChild(this.centerTime);

    this.noteDate = noteDate || "";
    this.centerCaption = svg("text", { x: cx, y: cy + 23, class: "radcal-day-caption", "text-anchor": "middle" });
    chart.appendChild(this.centerCaption);
    this.updateClock();
    if (!blocks.length && !this.canEdit) this.root.appendChild(html("p", "radcal-day-empty", "在 radcal 代码块内写入：09:00-10:00 blue: 活动"));
    if (warnings.length) {
      const details = html("details", "radcal-day-warnings");
      details.appendChild(html("summary", "", `${warnings.length} 条日程格式提示`));
      for (const warning of warnings) details.appendChild(html("div", "", warning));
      this.root.appendChild(details);
    }
    this.layout = { width, height, items, trackCount };
  }
  updateClock() {
    window.clearTimeout(this.clockTimer);
    if (!this.clockGroup || this.disposed) return;
    const { config } = this.parsed;
    const isToday = !this.noteDate || this.noteDate === todayString();
    const visible = config.showCurrentTime && isToday;
    if (config.showCurrentTime && this.inView && !this.root.ownerDocument.hidden) {
      const now = new Date();
      const delay = visible ? 60000 - now.getTime() % 60000 :
        new Date(this.noteDate + "T00:00:00").getTime() - now.getTime();
      if (delay > 0) this.clockTimer = window.setTimeout(() => this.updateClock(), Math.min(delay, 2147483647));
    }
    this.clockGroup.style.display = visible ? "" : "none";
    const { cx, cy, radius } = this.geometry;
    if (visible) {
      const d = new Date();
      const a = ((d.getHours() - config.startHour) * 60 + d.getMinutes()) / 1440 * TAU - Math.PI / 2;
      const p1 = point(cx, cy, Math.max(30, radius * 0.24), a), p2 = point(cx, cy, radius + 13, a);
      for (const [key, value] of Object.entries({ x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y })) this.clockLine.setAttribute(key, String(value));
      this.clockDot.setAttribute("cx", String(p2.x));
      this.clockDot.setAttribute("cy", String(p2.y));
      this.centerTime.textContent = timeText(d.getHours() * 60 + d.getMinutes());
    } else this.centerTime.textContent = "24h";
    this.centerCaption.textContent = this.noteDate || "00:00–24:00";
  }
}
function inferCategory(title) {
  const rules = [
    ["meal", /早饭|早餐|午饭|午餐|晚饭|晚餐|夜宵|宵夜|吃饭|干饭|用餐|聚餐/],
    ["rest", /睡觉|睡眠|午睡|午休|补觉|小憩|休息|赖床/],
    ["academic", /复习|预习|学习|作业|上课|实验|实训|考试|论文|刷题|模集|数集|封装|工艺|微处理器|自习/],
    ["leisure", /漫画|游戏|追剧|电影|小说|刷视频|看视频|放空|break|娱乐|散步|看番/i],
    ["errands", /收拾|整理桌|沟通|聊天|开会|例会|洗澡|洗衣|快递|购物|打扫|通勤|回复消息|打电话/]
  ];
  const hits = rules.filter(([, pattern]) => pattern.test(title));
  return hits.length === 1 ? hits[0][0] : "";
}
function dailySummary(text, date) {
  const days = [];
  scanDays(text.split("\n"), body => {
    const day = parseDay(body.text);
    if (!day.config.date || day.config.date === date) days.push(day);
  });
  const blocks = days.flatMap(d => d.blocks);
  const totals = new Map(Object.keys(EVENT_CATEGORIES).map(key => [key, 0]));
  let sum = 0;
  for (const b of blocks) {
    const key = totals.has(b.color) ? b.color : "other";
    totals.set(key, (totals.get(key) || 0) + b.end - b.start);
    sum += b.end - b.start;
  }
  const free = freeIntervals(blocks).reduce((n,[a,b]) => n+b-a,0);
  return { totals, free, extra: sum + free - DAY_MINUTES, count: blocks.length,
    found: days.length, warnings: days.flatMap(d => d.warnings).length };
}
function durationText(n) {
  return (n >= 60 ? Math.floor(n/60)+" 小时" : "") + (n%60 || !n ? " "+n%60+" 分" : "");
}
class StatsView extends MarkdownRenderChild {
  constructor(el, app) { super(el); this.app = app; this.seq = 0; }
  onload() {
    const root = html("div","radcal-stats"), nav = html("div","rc-nav");
    const date = html("input"), result = html("div");
    date.type = "date";
    date.value = todayString();
    result.setAttribute("aria-live","polite");
    root.append(nav,result);
    this.containerEl.appendChild(root);
    const button = (name,action) => {
      const b = html("button","",name);
      b.onclick = action;
      nav.appendChild(b);
    };
    const path = () => "Calendar/Journal/Daily/"+date.value+".md";
    const refresh = async () => {
      const seq = ++this.seq;
      const file = this.app.vault.getAbstractFileByPath(path());
      if (!(file instanceof TFile)) { result.textContent = "这一天没有日记。"; return; }
      try {
        const text = await this.app.vault.cachedRead(file);
        if (seq !== this.seq) return;
        const s = dailySummary(text,date.value);
        if (!s.found) { result.textContent = "没有找到这一天的 Radcal 圆盘。"; return; }
        const open = html("button","","打开日记");
        open.onclick = () => this.app.workspace.getLeaf(true).openFile(file);
        result.replaceChildren(html("h3","", "已记录 "+durationText(1440-s.free)+" · "+s.count+" 项活动"),open);
        for (const [key,n] of [...s.totals,["free",s.free]]) {
          const cat = EVENT_CATEGORIES[key];
          const row = html("div","rc-row"), track = html("div","rc-track"), bar = html("div");
          row.append(html("span","",cat?.label || (key==="free"?"未记录":"其他")),html("span","",durationText(n)+" · "+(n/14.4).toFixed(1)+"%"));
          bar.style.width = Math.min(100,n/14.4)+"%";
          bar.style.background = cat?.color || "var(--text-muted)";
          track.appendChild(bar);
          result.append(row,track);
        }
        result.appendChild(html("p","rc-note","占比按 24 小时计算。跨午夜活动计入所在日记。分类时长逐项累计，已记录时间按时段去重。"));
        if (s.extra) result.appendChild(html("p","","重叠导致重复累计 "+durationText(s.extra)+"。"));
        if (s.warnings) result.appendChild(html("p","",s.warnings+" 条格式提示，请检查日记。"));
      } catch { if (seq === this.seq) result.textContent = "读取失败，请刷新重试。"; }
    };
    const shift = delta => {
      if (!date.value) date.value = todayString();
      date.valueAsNumber += delta * 86400000;
      refresh();
    };
    button("前一天",()=>shift(-1));
    nav.appendChild(date);
    date.onchange = refresh;
    button("后一天",()=>shift(1));
    button("今天",()=>{ date.value = todayString(); refresh(); });
    button("刷新",refresh);
    for (const event of ["modify","create","delete","rename"]) {
      this.registerEvent(this.app.vault.on(event,(file,old)=> {
        if (file.path === path() || old === path()) refresh();
      }));
    }
    this.register(()=>{ this.seq++; root.remove(); });
    refresh();
  }
}
module.exports = class RadialDayPlugin extends Plugin {
  onload() {
    this.registerMarkdownCodeBlockProcessor("radcal-stats", (_, el, ctx) => ctx.addChild(new StatsView(el, this.app)));
    const process = (source, el, ctx) => ctx.addChild(new DayView(el, source, ctx, this.app));
    this.registerMarkdownCodeBlockProcessor("radcal", process);
    this.registerMarkdownCodeBlockProcessor("radcal-day", process);
  }
};
