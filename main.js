const {
  Plugin,
  Modal,
  Notice,
  MarkdownRenderer,
  FuzzySuggestModal,
  PluginSettingTab,
  Setting,
  TFile,
  TFolder,
} = require("obsidian");

function today() {
  return new Date().toISOString().slice(0, 10);
}
function addDays(date, days) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}
function nextIntervalSM2(card, rating) {
  let ease = card.ease;
  let reps = card.reps;
  let interval = card.interval;
  let lapses = card.lapses;
  if (rating === 1) {
    reps = 0;
    lapses += 1;
    interval = 1;
    ease = Math.max(1.3, ease - 0.2);
  } else if (rating === 2) {
    // 困难：不重置次数，降低易度，小幅增长间隔
    ease = Math.max(1.3, ease - 0.15);
    reps = Math.max(1, reps); // 保持在学习态
    interval = reps < 2 ? 1 : Math.max(1, Math.round(interval * (ease - 0.05)));
  } else {
    const quality = rating + 1;
    ease = ease + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
    ease = Math.max(1.3, ease);
    reps += 1;
    if (reps === 1) interval = 1;
    else if (reps === 2) interval = 6;
    else interval = Math.round(interval * ease);
  }
  return { interval, ease, reps, lapses };
}

function categorizeStatus(card) {
  if (card.suspended) return "suspended";
  if (card.reps === 0) return "new";
  if (card.interval >= 21) return "mature";
  return "learning";
}

class FolderPickerModal extends FuzzySuggestModal {
  constructor(app, plugin, onPicked) {
    super(app);
    this.plugin = plugin;
    this.onPicked = onPicked;
    this.setPlaceholder("选择复习文件夹");
  }
  getItems() {
    const folders = [];
    this.app.vault.getAllLoadedFiles().forEach((f) => {
      if (f instanceof TFolder) folders.push(f);
    });
    return folders;
  }
  getItemText(item) {
    return item.path;
  }
  onChooseItem(item) {
    if (this.onPicked) this.onPicked(item.path);
  }
}

class DeckPickerModal extends FuzzySuggestModal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
    this.setPlaceholder("选择要复习的卡片组");
  }
  getItems() {
    return this.plugin.settings.reviewFolders || [];
  }
  getItemText(item) {
    return item;
  }
  onChooseItem(item) {
    this.plugin.openReviewForDeck(item);
  }
}

class ReviewModal extends Modal {
  constructor(app, plugin, files, deckPath) {
    super(app);
    this.plugin = plugin;
    this.files = files;
    this.queue = [...files];
    this.deckPath = deckPath;
    this.showingBack = false;
    this.current = null;
  }
  onOpen() {
    const el = this.contentEl;
    el.empty?.();
    this.renderNext();
  }
  async renderNext() {
    this.showingBack = false;
    const el = this.contentEl;
    el.empty?.();
    const header = document.createElement("div");
    const h3 = document.createElement("h3");
    h3.textContent = `Obanki 复习（${this.deckPath}）`;
    header.appendChild(h3);
    const stats = this.plugin.getTodayStats();
    const statDiv = document.createElement("div");
    statDiv.textContent = `今日进度：复习 ${stats.reviewed}，新建 ${stats.created}`;
    header.appendChild(statDiv);
    const restDiv = document.createElement("div");
    restDiv.textContent = `剩余卡片：${this.queue.length}`;
    header.appendChild(restDiv);
    el.appendChild(header);

    this.current = this.queue.shift();
    if (!this.current) {
      const doneDiv = document.createElement("div");
      doneDiv.textContent = "复习完成！";
      el.appendChild(doneDiv);
      this.close();
      return;
    }
    const file = this.current;
    const front = document.createElement("div");
    const frontTitle = document.createElement("h4");
    frontTitle.textContent = file.basename;
    front.appendChild(frontTitle);
    el.appendChild(front);

    const showBtn = document.createElement("button");
    showBtn.textContent = "显示反面";
    el.appendChild(showBtn);
    showBtn.onclick = async () => {
      if (this.showingBack) return;
      this.showingBack = true;
      const backEl = document.createElement("div");
      el.appendChild(backEl);
      const content = await this.app.vault.read(file);
      await MarkdownRenderer.renderMarkdown(content, backEl, file.path, this.plugin);
      const btnRow = document.createElement("div");
      btnRow.classList.add("obanki-btn-row");
      const again = document.createElement("button");
      again.textContent = "再次";
      const hard = document.createElement("button");
      hard.textContent = "困难";
      const good = document.createElement("button");
      good.textContent = "良好";
      const easy = document.createElement("button");
      easy.textContent = "简单";
      btnRow.appendChild(again);
      btnRow.appendChild(hard);
      btnRow.appendChild(good);
      btnRow.appendChild(easy);
      el.appendChild(btnRow);
      again.onclick = () => this.rate(1);
      hard.onclick = () => this.rate(2);
      good.onclick = () => this.rate(3);
      easy.onclick = () => this.rate(4);
    };
  }
  async rate(rating) {
    const file = this.current;
    await this.plugin.applyRating(file, rating);
    if (rating === 1) {
      const mid = Math.max(0, Math.floor(this.queue.length / 2));
      this.queue.splice(mid, 0, file);
    }
    await this.renderNext();
  }
}

class DashboardModal extends Modal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
    this.filter = { difficulty: "all", status: "all" };
  }
  onOpen() {
    this.render();
  }
  render() {
    const el = this.contentEl;
    el.empty();
    const title = document.createElement("h3");
    title.textContent = "Obanki 仪表盘";
    el.appendChild(title);

    const actionBar = document.createElement("div");
    actionBar.style.display = "flex";
    actionBar.style.gap = "8px";
    actionBar.style.marginBottom = "8px";
    const addBtn = document.createElement("button");
    addBtn.textContent = "添加复习文件夹";
    addBtn.onclick = () => this.plugin.openFolderPickerToAdd(() => this.render());
    actionBar.appendChild(addBtn);
    el.appendChild(actionBar);

    const filterBar = document.createElement("div");
    filterBar.style.display = "flex";
    filterBar.style.gap = "8px";
    filterBar.style.marginBottom = "8px";
    const diffSel = document.createElement("select");
    ["all", "again", "hard", "good", "easy"].forEach((d) => {
      const opt = document.createElement("option");
      opt.value = d;
      opt.textContent = `难度: ${d}`;
      diffSel.appendChild(opt);
    });
    diffSel.value = this.filter.difficulty;
    diffSel.onchange = () => {
      this.filter.difficulty = diffSel.value;
      this.render();
    };
    const statusSel = document.createElement("select");
    ["all", "new", "learning", "mature", "suspended", "lapsed"].forEach((s) => {
      const opt = document.createElement("option");
      opt.value = s;
      opt.textContent = `状态: ${s}`;
      statusSel.appendChild(opt);
    });
    statusSel.value = this.filter.status;
    statusSel.onchange = () => {
      this.filter.status = statusSel.value;
      this.render();
    };
    filterBar.appendChild(diffSel);
    filterBar.appendChild(statusSel);
    el.appendChild(filterBar);

    const decks = this.plugin.settings.reviewFolders || [];
    if (decks.length === 0) {
      const empty = document.createElement("div");
      empty.textContent = "尚未添加卡片组。使用设置页或命令“添加复习文件夹”为卡片组。";
      el.appendChild(empty);
    } else {
      decks.forEach((deckPath) => {
        const box = document.createElement("div");
        box.style.border = "1px solid var(--background-modifier-border)";
        box.style.padding = "8px";
        box.style.marginBottom = "8px";
        const h4 = document.createElement("h4");
        h4.textContent = deckPath;
        box.appendChild(h4);
        const stats = this.plugin.computeDeckStats(deckPath, this.filter);
        const p1 = document.createElement("div");
        p1.textContent = `到期：${stats.due} | 新卡：${stats.new} | 复习：${stats.review} | 困难：${stats.hard} | 未熟练：${stats.learning}`;
        box.appendChild(p1);

        const startBtn = document.createElement("button");
        startBtn.textContent = "开始复习该组";
        startBtn.onclick = () => this.plugin.openReviewForDeck(deckPath, this.filter);
        box.appendChild(startBtn);
        el.appendChild(box);
      });
    }

    const heatTitle = document.createElement("h4");
    heatTitle.textContent = "学习历史";
    el.appendChild(heatTitle);
    const heat = document.createElement("div");
    heat.style.display = "grid";
    heat.style.gap = "2px";
    heat.style.width = "100%";
    heat.style.maxWidth = "100%";
    heat.style.overflow = "hidden";
    const cols = Math.max(7, Math.floor(el.clientWidth / 16));
    heat.style.gridTemplateColumns = `repeat(${cols}, 12px)`;
    const rows = 6;
    const n = cols * rows;
    const days = this.plugin.getRecentDays(n);
    days.forEach((d) => {
      const count = this.plugin.state.statsByDate[d]?.reviewed || 0;
      const cell = document.createElement("div");
      cell.title = `${d}: ${count}`;
      cell.style.width = "12px";
      cell.style.height = "12px";
      cell.style.backgroundColor = colorForCount(count);
      if (d === today()) {
        cell.style.outline = "2px solid var(--interactive-accent)";
      }
      heat.appendChild(cell);
    });
    el.appendChild(heat);
  }
}

function colorForCount(c) {
  if (c === 0) return "#ebedf0";
  if (c <= 3) return "#c6e48b";
  if (c <= 8) return "#7bc96f";
  if (c <= 15) return "#239a3b";
  return "#196127";
}

module.exports = class ObankiPlugin extends Plugin {
  async onload() {
    const DEFAULT_SETTINGS = { reviewFolders: [], newLimit: 20, reviewLimit: 100 };
    this.settings = DEFAULT_SETTINGS;
    this.state = { cards: {}, statsByDate: {} };
    const data = await this.loadData();
    if (data) {
      this.settings = Object.assign({}, DEFAULT_SETTINGS, data.settings || {});
      this.state = data.state || this.state;
      if (data.__settings && !data.settings) {
        // 兼容旧存储格式
        this.settings = Object.assign({}, DEFAULT_SETTINGS, data.__settings);
      }
      // 旧版单文件夹设置迁移
      if (this.settings.reviewFolder && !this.settings.reviewFolders?.length) {
        this.settings.reviewFolders = [this.settings.reviewFolder];
        delete this.settings.reviewFolder;
      }
    }
    this.addRibbonIcon("dices", "Obanki", () => this.openDashboard());
    this.statusBarEl = this.addStatusBarItem();
    this.updateStatusBar();

    this.addCommand({
      id: "obanki-open-review",
      name: "打开复习",
      callback: () => this.openDashboard(),
    });
    this.addCommand({
      id: "obanki-add-deck",
      name: "添加复习文件夹为卡片组",
      callback: () => this.openFolderPickerToAdd(),
    });
    this.addCommand({
      id: "obanki-manage-decks",
      name: "选择卡片组并复习",
      callback: () => new DeckPickerModal(this.app, this).open(),
    });
    this.addSettingTab(new ObankiSettingTab(this.app, this));
  }

  async onunload() {}

  updateStatusBar() {
    const stats = this.getTodayStats();
    const count = this.settings.reviewFolders?.length || 0;
    const label = count === 0 ? "(未选择)" : count === 1 ? this.settings.reviewFolders[0] : `${count} 组`;
    this.statusBarEl?.setText?.(`Obanki | ${label} | 今日复习 ${stats.reviewed}`);
  }

  getTodayStats() {
    const d = today();
    if (!this.state.statsByDate[d]) this.state.statsByDate[d] = { reviewed: 0, created: 0 };
    return this.state.statsByDate[d];
  }

  async saveAll() {
    await this.saveData({ settings: this.settings, state: this.state });
    this.updateStatusBar();
  }

  getRecentDays(n) {
    const days = [];
    const base = new Date();
    for (let i = n - 1; i >= 0; i--) {
      const d = new Date(base);
      d.setDate(base.getDate() - i);
      days.push(d.toISOString().slice(0, 10));
    }
    return days;
  }

  openFolderPickerToAdd(onAdded) {
    new FolderPickerModal(this.app, this, async (path) => {
      if (!this.settings.reviewFolders.some((p) => p === path)) {
        this.settings.reviewFolders.push(path);
        await this.saveAll();
        new Notice(`已添加卡片组：${path}`);
        if (onAdded) onAdded(path);
      } else {
        new Notice("该文件夹已在卡片组列表中");
      }
    }).open();
  }

  openDashboard() {
    new DashboardModal(this.app, this).open();
  }

  getFolderByPath(path) {
    const maybe = this.app.vault.getAbstractFileByPath(path);
    return maybe instanceof TFolder ? maybe : null;
  }

  gatherFiles(deckPath) {
    const folder = this.getFolderByPath(deckPath);
    if (!folder) return [];
    const files = [];
    const walk = (f) => {
      f.children.forEach((child) => {
        if (child instanceof TFile) files.push(child);
        else if (child instanceof TFolder) walk(child);
      });
    };
    walk(folder);
    return files.filter((f) => f.extension === "md");
  }

  ensureCard(path) {
    let card = this.state.cards[path];
    if (!card) {
      card = {
        path,
        reps: 0,
        interval: 0,
        ease: 2.5,
        due: today(),
        lapses: 0,
        suspended: false,
        createdAt: today(),
        lastRating: null,
      };
      this.state.cards[path] = card;
      this.getTodayStats().created += 1;
    }
    return card;
  }

  selectDue(files, filter) {
    const d = today();
    const dueFiles = files.filter((f) => {
      const c = this.ensureCard(f.path);
      return !c.suspended && c.due <= d;
    });
    const filtered = this.applyFilters(dueFiles, filter);
    const newCards = filtered.filter((f) => this.state.cards[f.path].reps === 0).slice(0, this.settings.newLimit);
    const reviewCards = filtered.filter((f) => this.state.cards[f.path].reps > 0).slice(0, this.settings.reviewLimit);
    return [...newCards, ...reviewCards];
  }

  openReviewForDeck(deckPath, filter) {
    const files = this.gatherFiles(deckPath);
    const due = this.selectDue(files, filter);
    if (due.length === 0) {
      new Notice("该卡片组暂无到期卡片");
      return;
    }
    new ReviewModal(this.app, this, due, deckPath).open();
  }

  async applyRating(file, rating) {
    const card = this.ensureCard(file.path);
    const next = nextIntervalSM2(card, rating);
    card.interval = next.interval;
    card.ease = next.ease;
    card.reps = next.reps;
    card.lapses = next.lapses;
    const dueDate = addDays(new Date(), card.interval);
    card.due = dueDate.toISOString().slice(0, 10);
    card.lastReviewed = new Date().toISOString();
    card.lastRating = rating;
    this.getTodayStats().reviewed += 1;
    await this.saveAll();
  }

  applyFilters(files, filter) {
    if (!filter) return files;
    return files.filter((f) => {
      const c = this.state.cards[f.path] || this.ensureCard(f.path);
      // difficulty by lastRating
      if (filter.difficulty && filter.difficulty !== "all") {
        const last = c.lastRating;
        const map = { again: 1, hard: 2, good: 3, easy: 4 };
        if (last !== map[filter.difficulty]) return false;
      }
      if (filter.status && filter.status !== "all") {
        const s = categorizeStatus(c);
        if (filter.status === "lapsed") {
          if (!(c.lapses > 0)) return false;
        } else if (s !== filter.status) {
          return false;
        }
      }
      return true;
    });
  }

  computeDeckStats(deckPath, filter) {
    const files = this.gatherFiles(deckPath);
    const d = today();
    let due = 0,
      newly = 0,
      review = 0,
      hard = 0,
      learning = 0;
    const filtered = this.applyFilters(files, filter);
    filtered.forEach((f) => {
      const c = this.ensureCard(f.path);
      if (!c.suspended && c.due <= d) due++;
      if (c.reps === 0) newly++;
      if (c.reps > 0) review++;
      if (c.lastRating === 2) hard++;
      if (categorizeStatus(c) === "learning") learning++;
    });
    return { due, new: newly, review, hard, learning };
  }
};

class ObankiSettingTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }
  display() {
    const { containerEl } = this;
    containerEl.empty();
    new Setting(containerEl)
      .setName("卡片组（复习文件夹）")
      .setDesc("管理作为卡片集合的文件夹列表")
      .addButton((btn) =>
        btn.setButtonText("添加文件夹").onClick(() => this.plugin.openFolderPickerToAdd())
      );

    const list = containerEl.createDiv();
    (this.plugin.settings.reviewFolders || []).forEach((p, idx) => {
      const row = list.createDiv({ cls: "obanki-deck-row" });
      row.createSpan({ text: p });
      const removeBtn = row.createEl("button", { text: "删除" });
      removeBtn.onclick = async () => {
        this.plugin.settings.reviewFolders.splice(idx, 1);
        await this.plugin.saveAll();
        this.display();
      };
      const reviewBtn = row.createEl("button", { text: "复习" });
      reviewBtn.onclick = () => this.plugin.openReviewForDeck(p);
    });

    new Setting(containerEl)
      .setName("每日新卡上限")
      .addSlider((slider) =>
        slider
          .setLimits(0, 100, 1)
          .setValue(this.plugin.settings.newLimit)
          .setDynamicTooltip()
          .onChange(async (v) => {
            this.plugin.settings.newLimit = v;
            await this.plugin.saveAll();
          })
      );
    new Setting(containerEl)
      .setName("每日复习上限")
      .addSlider((slider) =>
        slider
          .setLimits(10, 1000, 10)
          .setValue(this.plugin.settings.reviewLimit)
          .setDynamicTooltip()
          .onChange(async (v) => {
            this.plugin.settings.reviewLimit = v;
            await this.plugin.saveAll();
          })
      );
  }
}
