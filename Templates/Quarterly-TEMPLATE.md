<%*
let title = tp.file.title;
let m = title.match(/^(\d{4})-Q([1-4])$/);
let year = parseInt(m[1]);
let qNum = parseInt(m[2]);
let firstDay = moment(`${year}-${String((qNum - 1) * 3 + 1).padStart(2,"0")}-01`, "YYYY-MM-DD");
let lastDay = firstDay.clone().add(2, "month").endOf("month");
let prevQ = qNum === 1 ? `${year - 1}-Q4` : `${year}-Q${qNum - 1}`;
let nextQ = qNum === 4 ? `${year + 1}-Q1` : `${year}-Q${qNum + 1}`;
-%>
---
year: '[[<% firstDay.format("YYYY") %>]]'
quarter: '<% title %>'
range: '<% firstDay.format("YYYY-MM-DD") %> ~ <% lastDay.format("YYYY-MM-DD") %>'
cssclasses:
  - hide-properties
  - quarterly
---

## [[<% firstDay.format("YYYY") %>]] / Q<% qNum %>
# QUARTERLY NOTE
##### ❮ [[<% prevQ %>]] | <% title %>（<% firstDay.format("MM/DD") %> – <% lastDay.format("MM/DD") %>） | [[<% nextQ %>]] ❯
---
### 🎯 本季目标
- [ ] 

---
### 📕 本季回顾
#### ✅ 完成


#### ❌ 未完成 / 待延续


#### 💡 反思与学习

---
### 本季科研季报


---

### 📅 三个月概览
<%*
let monthsLines = "";
for (let i = 0; i < 3; i++) {
  let mm = firstDay.clone().add(i, "month");
  monthsLines += `- [[${mm.format("YYYY-MM")}|${mm.format("MMMM")}]] — \n`;
}
tR += monthsLines;
-%>
