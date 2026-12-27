<%*
let title = tp.file.title;
let m = title.match(/^(\d{4})-W(\d{2})$/);
let year = parseInt(m[1]);
let weekNum = parseInt(m[2]);
let monday = moment().isoWeekYear(year).isoWeek(weekNum).startOf("isoWeek");
let sunday = monday.clone().endOf("isoWeek");
let q = "Q" + (Math.floor(monday.month() / 3) + 1);
let prevWeek = monday.clone().subtract(1, "week");
let nextWeek = monday.clone().add(1, "week");
-%>
---
year: '[[<% monday.format("YYYY") %>]]'
quarter: '[[<% monday.format("YYYY") %>-<% q %>]]'
month: '[[<% monday.format("YYYY-MM") %>]]'
week: '<% title %>'
range: '<% monday.format("YYYY-MM-DD") %> ~ <% sunday.format("YYYY-MM-DD") %>'
cssclasses:
  - hide-properties
  - weekly
---

## [[<% monday.format("YYYY") %>]] / [[<% monday.format("YYYY") %>-<% q %>|<% q %>]] / [[<% monday.format("YYYY-MM") %>|<% monday.format("MMMM") %>]] / Week <% weekNum %>
# WEEKLY NOTE
##### ❮ [[<% prevWeek.format("GGGG-[W]WW") %>]] | <% title %>（<% monday.format("MM/DD") %> – <% sunday.format("MM/DD") %>） | [[<% nextWeek.format("GGGG-[W]WW") %>]] ❯
---
### 🎯 本周目标
- [ ] 

---
### 📕 本周回顾
#### ✅ 完成


#### ❌ 未完成 / 待延续


#### 💡 反思与学习

---
### 本周科研周报


---

### 📅 本周日历
<%*
let weekdays = ["周一","周二","周三","周四","周五","周六","周日"];
let dayLines = "";
for (let i = 0; i < 7; i++) {
  let d = monday.clone().add(i, "day");
  dayLines += `- ${weekdays[i]} [[${d.format("YYYY-MM-DD")}]] — \n`;
}
tR += dayLines;
-%>
