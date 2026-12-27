<%*
let title = tp.file.title;
let m = title.match(/^(\d{4})-(\d{2})$/);
let year = parseInt(m[1]);
let monthNum = parseInt(m[2]);
let firstDay = moment(`${year}-${String(monthNum).padStart(2,"0")}-01`, "YYYY-MM-DD");
let lastDay = firstDay.clone().endOf("month");
let q = "Q" + (Math.floor(firstDay.month() / 3) + 1);
let prevMonth = firstDay.clone().subtract(1, "month");
let nextMonth = firstDay.clone().add(1, "month");
-%>
---
year: '[[<% firstDay.format("YYYY") %>]]'
quarter: '[[<% firstDay.format("YYYY") %>-<% q %>]]'
month: '<% title %>'
range: '<% firstDay.format("YYYY-MM-DD") %> ~ <% lastDay.format("YYYY-MM-DD") %>'
cssclasses:
  - hide-properties
  - monthly
---

## [[<% firstDay.format("YYYY") %>]] / [[<% firstDay.format("YYYY") %>-<% q %>|<% q %>]] / <% firstDay.format("MMMM") %>
# MONTHLY NOTE
##### ❮ [[<% prevMonth.format("YYYY-MM") %>]] | <% title %>（<% firstDay.format("MM/DD") %> – <% lastDay.format("MM/DD") %>） | [[<% nextMonth.format("YYYY-MM") %>]] ❯
---
### 🎯 本月目标
- [ ] 

---
### 📕 本月回顾
#### ✅ 完成


#### ❌ 未完成 / 待延续


#### 💡 反思与学习

---
### 本月科研月报


---

### 📅 本月日历
<%*
let weekdaysCN = ["周日","周一","周二","周三","周四","周五","周六"];
let header = "|          日期           | 星期  | 事项 |\n| :-------------------: | :-: | :--- |\n";
let rows = "";
let cur = firstDay.clone();
while (cur.month() === firstDay.month()) {
  rows += `| [[${cur.format("YYYY-MM-DD")}\\|${cur.format("M月D日")}]] | ${weekdaysCN[cur.day()]} |  |\n`;
  cur.add(1, "day");
}
tR += header + rows;
-%>
