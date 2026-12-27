<%*
let d = moment(tp.file.title, "YYYY-MM-DD");
let q = "Q" + (Math.floor(d.month() / 3) + 1);
let w = d.isoWeek().toString().padStart(2, '0');
-%>
---
week: '[[Calendar/Journal/Weekly/<% d.format("YYYY") %>-W<% w %>|<% d.format("YYYY") %>-W<% w %>]]'
date: '<% tp.file.title %>'
highlight: ''
cssclasses:
  - hide-properties
  - daily
  <% "- " + ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"][d.day()] %>
---

## [[Calendar/Journal/Yearly/<% d.format("YYYY") %>|<% d.format("YYYY") %>]] / [[Calendar/Journal/Quarterly/<% d.format("YYYY") %>-<% q %>|<% q %>]] / [[Calendar/Journal/Monthly/<% d.format("YYYY-MM") %>|<% d.format("MMMM") %>]] / [[Calendar/Journal/Weekly/<% d.format("YYYY") %>-W<% w %>|Week <% d.isoWeek() %>]]
# DAILY NOTE
##### ❮ [[Calendar/Journal/Daily/<% d.clone().subtract(1, 'days').format("YYYY-MM-DD") %>|<% d.clone().subtract(1, 'days').format("YYYY-MM-DD") %>]] | <% tp.file.title %> | [[Calendar/Journal/Daily/<% d.clone().add(1, 'days').format("YYYY-MM-DD") %>|<% d.clone().add(1, 'days').format("YYYY-MM-DD") %>]] ❯
---
### ⏳TimeLine

```radcal
type: day

```
### 🧾Task

 
- [ ] 

---
### 📕Freewrite
> [!note]- ⭐ 今日 Highlight
> ```meta-bind
> INPUT[text:highlight]
> ```


---
--- start-multi-column: daily_habits_learning
```column-settings
number of columns: 2
largest column: standard
```

### ⚛️Habits
#### ☀️Morning
- [ ] 🧘🏻 meditation
#### Habits
- [ ] 📖 reading

#### 🥦Health
- [ ] 🛌 早睡

#### 💪Body
- [ ] 🏋🏻‍♂️ workout

--- end-column ---

### 📖Learning

--- end-multi-column
