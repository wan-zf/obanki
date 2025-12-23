# Obanki — 将 Obsidian 笔记变为 Anki 式记忆卡片

Obanki 是一个轻量的 Obsidian 插件：用“文件名”作为卡片正面，“文件内容（Markdown）”作为反面，提供 Anki 风格的复习与调度。它把笔记与记忆结合在一起，帮助你更牢固地掌握知识与事件。

## 特性
- 文件即卡片：`basename` 为正面，Markdown 内容为反面
- 多卡片组：支持将多个文件夹加入为独立卡片组
- 仪表盘：展示每个卡片组到期/新卡/复习/困难/未熟练统计，并按筛选开始复习
- 复习界面：显示正反面，支持“再次/困难/良好/简单”四档评分
- 智能调度：基于 SM‑2 的简化算法，区分“再次”与“困难”的行为
- 进度统计：状态栏与历史热力图展示每日复习数量
- 与文件解耦：学习数据保存在插件内部，不修改笔记文件

## 安装
### 社区插件（上架后）
- 在 Obsidian → 设置 → 社区插件 → 浏览，搜索 “Obanki”，安装并启用

### 手动安装（无需 Node.js）
1. 下载仓库 `manifest.json` 与构建产物 `main.js`
2. 复制到你的库：`<你的库>/.obsidian/plugins/obanki/`
3. 在 Obsidian → 设置 → 社区插件 → 已安装插件，启用 “Obanki”

## 使用
- 左侧工具栏点击 Obanki 图标，打开“仪表盘”
  - 顶部“添加复习文件夹”将某个文件夹加入为卡片组
  - 挑选筛选条件（难度/记忆状态），在卡片组卡片点击“开始复习该组”
- 复习过程中：
  - 正面显示文件名；点击“显示反面”渲染 Markdown 内容
  - 选择“再次/困难/良好/简单”更新学习状态与到期时间
- 设置页：
  - 管理卡片组列表（添加/删除/直接进入复习）
  - 配置每日新卡/复习上限

## 调度与筛选
- 调度（简化 SM‑2）：
  - 再次：重置为短间隔，降低易度，当前会话插回队列中部
  - 困难：不重置次数，降低易度，小幅增长间隔
  - 良好/简单：提高易度，按复习次数增长间隔
- 筛选：
  - 难度：按上次评分（再次/困难/良好/简单）
  - 记忆状态：新卡/学习中/成熟/挂起/回退

## 数据与隐私
- 插件仅在复习时读取当前文件内容
- 学习数据存储在 Obsidian 插件数据区（按文件路径建立索引）
- 不修改文件内容，不收集或上传任何数据

## 构建（开发者）
- 需要 Node.js ≥ 18 才能进行开发编译
- 安装依赖：`npm install`
- 运行构建：`npm run build`（输出 `main.js`）
- 运行 watch：`npm run dev`

## 上架到社区插件指南
1. 在 GitHub 创建仓库，例如 `yourname/obanki`，push 代码并打 tag（例如 `v0.1.0`）
2. 确保仓库包含以下文件：
   - `manifest.json`（插件元信息）
   - `main.js`（构建产物）
   - `README.md`（插件说明）
   - `LICENSE`（开源许可证）
   - `versions.json`（版本与最低 Obsidian 版本映射）
3. 在 `versions.json` 中维护：  
   ```json
   { "0.1.0": "1.5.0" }
   ```
4. 提交到官方社区插件库（obsidian-community 插件仓库）按其 PR 模板填写信息
5. 通过后，用户可在 Obsidian 社区插件中直接安装

## 许可证
MIT License，详见 `LICENSE`

## 致谢
- Obsidian 团队与社区
- SM‑2 调度思想（原始算法来自 SuperMemo 社区）

---

English (brief)

Obanki is a lightweight Obsidian plugin that turns each note file into an Anki-like card (file name as front, content as back). It supports multiple decks, an overview dashboard, a simplified SM‑2 scheduler, and privacy-friendly local storage. Install via Community Plugins or by copying `manifest.json` and `main.js` to `<vault>/.obsidian/plugins/obanki`. Licensed under MIT.

