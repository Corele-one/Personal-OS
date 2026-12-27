# Personal OS

一套用于日记、随记和周期回顾的 Obsidian 配置。桌面首页可以打开今日日记、查看时间统计，手机首页保留今日日记和新建随记两个入口。

## 开始使用

1. 下载并解压，或克隆仓库。用 Obsidian 将包含本文件的目录作为新仓库打开，保留隐藏目录。
2. 确认信任插件代码后启用社区插件。桌面默认使用 `.obsidian`，iPhone 可在设置中找到「覆盖配置文件夹」，指定 `.obsidian-iphone`，然后重启应用。
3. 从首页打开今日日记，点击时间环空白处记录活动。日、周、月、季和随记模板位于 `Templates/`。

## 插件与配色

Life Core 集成了 RadCal、分栏和高亮输入。五类活动各有四种颜色，同一天按顺序轮换，手动指定的颜色优先。独立版 Radial Calendar 也随附，默认关闭，避免重复注册。

同时包含 Calendar、Periodic Notes、Templater、Homepage、Custom Attachment Location 和桌面版 Dataview。第三方插件保留原作者信息，详见各自的 manifest.json。

## 隐私

这里只保存配置快照和空白模板。两个首页为示例，不含原笔记、附件、工作区状态或同步凭据。建议在独立副本中写日记，避免将使用后产生的数据提交到 Git。
