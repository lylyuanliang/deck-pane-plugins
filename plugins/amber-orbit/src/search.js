// 同一关键词分别检索工作区和本机文件，不读取卡片或文件正文。
const searchToggle = q('.searchToggle');
const searchOverlay = document.createElement('div');
searchOverlay.className = 'searchOverlay';
searchOverlay.hidden = true;
searchOverlay.setAttribute('role', 'dialog');
searchOverlay.dataset.hitRegion = 'modal';
searchOverlay.setAttribute('aria-modal', 'true');
searchOverlay.setAttribute('aria-label', '搜索工作区、卡片和本机文件');

const searchPanel = document.createElement('div');
searchPanel.className = 'searchPanel';
const searchHead = document.createElement('div');
searchHead.className = 'searchHead';
searchHead.innerHTML = vector('M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm5.2 12.2L20 20');
const searchInput = document.createElement('input');
searchInput.type = 'text';
searchInput.className = 'searchInput';
searchInput.placeholder = '搜索工作区、卡片、应用或本机文件…';
searchInput.setAttribute('aria-label', '搜索工作区、卡片、应用或本机文件');
searchInput.autocomplete = 'off';
const searchEscHint = document.createElement('span');
searchEscHint.className = 'searchKbd';
searchEscHint.textContent = 'Esc';
searchHead.append(searchInput, searchEscHint);

const searchBody = node('div', 'searchBody');
searchBody.id = 'workspaceMatches';
searchBody.setAttribute('role', 'listbox');
searchBody.setAttribute('aria-label', '工作区、卡片与入口');

const fileBar = node('div', 'searchFileBar');
const fileTitle = node('strong', 'searchFileTitle', '本机搜索');
const fileHint = node('span', 'searchFileHint');
const fileSettings = button('全局设置', 'searchLaunch', openSearchSettings);
fileSettings.title = '在 Deck Pane 全局设置中选择本机搜索引擎';
fileBar.append(fileTitle, fileHint, fileSettings);
const fileBody = node('div', 'searchBody searchFiles');
fileBody.id = 'localFileMatches';
fileBody.setAttribute('role', 'listbox');
fileBody.setAttribute('aria-label', '本机搜索结果');
searchInput.setAttribute('role', 'combobox');
searchInput.setAttribute('aria-controls', searchBody.id + ' ' + fileBody.id);
searchInput.setAttribute('aria-expanded', 'false');

const searchFoot = node('div', 'searchFoot', '↑↓ 选择　·　Ctrl+↑↓ 切换区域　·　Enter 定位或打开　·　Ctrl+Enter 启动入口');
searchPanel.append(searchHead, searchBody, fileBar, fileBody, searchFoot);
searchOverlay.append(searchPanel);
host.append(searchOverlay);

let searchResults = [];
let searchActiveIdx = 0;
let searchHitTimer = 0;
let workspaceMatchCount = 0, fileTimer = 0, fileRequest = 0;

function cancelFileSearch() {
  clearTimeout(fileTimer);
  fileRequest++;
  searchResults.length = workspaceMatchCount;
  fileBody.replaceChildren();
  fileBody.setAttribute('aria-busy', 'false');
  fileHint.textContent = fileHint.title = '';
}

function fileMessage(text) {
  const message = node('div', 'searchEmpty', text);
  message.setAttribute('role', 'status');
  fileBody.replaceChildren(message);
}

// 工作区即时响应。异步查询只更新下半区，保留上方的滚动位置和正在选择的入口。
function requestFileSearch({composing = false, refreshOnly = false} = {}) {
  cancelFileSearch();
  if (!refreshOnly) renderSearchResults();
  else if (searchActiveIdx >= workspaceMatchCount) {
    searchActiveIdx = 0;
    syncSearchActiveOption(false);
  }
  if (composing) return fileMessage('等待输入完成…');
  const query = searchInput.value.trim();
  const request = fileRequest;
  fileBody.setAttribute('aria-busy', 'true');
  fileMessage(query ? '正在搜索本机…' : '正在检测搜索引擎…');
  fileTimer = setTimeout(async () => {
    try {
      const {items, engineLabel, hint} = await queryLocalFiles(query);
      if (request !== fileRequest || !isWorkspaceSearchOpen()) return;
      fileTitle.textContent = fileTitle.title = engineLabel ? '本机搜索 · ' + engineLabel : '本机搜索';
      const matches = query ? uniqueFileMatches(items) : [];
      if (!matches.length) {
        const empty = !query ? '输入关键词，同时搜索本机文件和文件夹'
          : items.length ? '匹配的入口已在上方显示' : '未找到匹配的文件或文件夹';
        fileMessage(hint || empty);
        return;
      }
      fileHint.textContent = fileHint.title = hint || matches.length + ' 项';
      searchResults.push(...matches);
      renderResultRows(fileBody, matches, workspaceMatchCount);
      if (!workspaceMatchCount) syncSearchActiveOption();
    } catch (error) {
      if (request !== fileRequest || !isWorkspaceSearchOpen()) return;
      fileTitle.textContent = fileTitle.title = '本机搜索';
      fileMessage(error?.message || '本机搜索暂不可用，可在全局设置中切换引擎');
    } finally {
      if (request === fileRequest) fileBody.setAttribute('aria-busy', 'false');
    }
  }, query ? 160 : 0);
}

function uniqueFileMatches(items) {
  const existing = new Set(searchResults.filter(t => t.item?.path).map(t => idOf(t.item)));
  const matches = [];
  for (const hit of items) {
    const key = idOf(hit);
    if (existing.has(key)) continue;
    existing.add(key);
    const parentPath = hit.path.slice(0, Math.max(hit.path.lastIndexOf('\\'), hit.path.lastIndexOf('/')));
    matches.push({
      kind:'file', badge:hit.folder ? '目录' : '文件',
      title:hit.name, meta:(hit.revealOnly ? '打开所在目录 · ' : '') + hit.path,
      item:hit.revealOnly ? {path:parentPath.length === 2 ? parentPath + '\\' : parentPath, folder:true, name:hit.name} : hit,
    });
  }
  return matches;
}

function isWorkspaceSearchOpen() {
  return !searchOverlay.hidden;
}

function pulseSearchTarget(el) {
  if (!el) return;
  if (searchHitTimer) clearTimeout(searchHitTimer);
  for (const prev of qa('.searchHit')) prev.classList.remove('searchHit');
  el.classList.add('searchHit');
  searchHitTimer = setTimeout(() => {
    el.classList.remove('searchHit');
    searchHitTimer = 0;
  }, 1500);
}

function matchSearchTokens(text, tokens) {
  if (!tokens.length) return true;
  const lower = String(text || '').toLowerCase();
  return tokens.every(tok => lower.includes(tok));
}

function collectSearchResults(rawQuery) {
  const tokens = String(rawQuery || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  const out = [];
  // 1. 工作区
  spaces.forEach((s, spaceIndex) => {
    const ord = pad(spaceIndex + 1);
    const count = contents(spaceIndex).length;
    if (matchSearchTokens(ord + ' ' + s.name, tokens)) {
      out.push({
        kind: 'workspace',
        group: '工作区',
        badge: ord,
        title: s.name,
        meta: count + ' 项入口',
        spaceIndex,
      });
    }
  });
  // 2. 宿主卡片（仅标题与隐私标记，不触及正文）
  hostCards.forEach((card, cardIndex) => {
    const ord = pad(spaces.length + cardIndex + 1);
    const searchText = ord + ' ' + (card.title || '') + (card.privacy ? ' 锁 隐私' : '');
    if (matchSearchTokens(searchText, tokens)) {
      out.push({
        kind: 'card',
        group: '卡片',
        badge: card.privacy ? '锁' : ord,
        isLock: !!card.privacy,
        title: card.title || '未命名卡片',
        meta: card.privacy ? '已受隐私保护' : '宿主卡片',
        cardId: card.id,
        cardIndex,
      });
    }
  });
  // 3. 工作区入口（空词时仅展示前 12 项避免首屏过长，有关键词时最多展示 40 项）
  const entryLimit = tokens.length ? 40 : 12;
  let entryCount = 0;
  const seenKeys = new Set();
  for (let si = 0; si < spaces.length && entryCount < entryLimit; si++) {
    const s = spaces[si];
    for (let ri = 0; ri < s.rows.length && entryCount < entryLimit; ri++) {
      const row = s.rows[ri];
      for (const item of row.items) {
        if (entryCount >= entryLimit) break;
        const key = idOf(item);
        if (seenKeys.has(key)) continue;
        const k = badge(item.name);
        const alias = k >= 0 ? art[k][0] : '';
        if (!matchSearchTokens((item.name || '') + ' ' + alias + ' ' + (item.path || '') + ' ' + s.name, tokens)) continue;
        seenKeys.add(key);
        entryCount++;
        out.push({
          kind: 'entry',
          group: '入口',
          badge: pad(si + 1),
          title: item.name || '未命名入口',
          meta: s.name + (item.path ? ' · ' + item.path : ''),
          spaceIndex: si,
          rowIndex: ri,
          item,
        });
      }
    }
  }
  return out;
}

function syncSearchActiveOption(scroll = true) {
  const buttons = searchPanel.querySelectorAll('.searchItem');
  buttons.forEach((btn, idx) => {
    const active = idx === searchActiveIdx;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
    if (active && scroll) btn.scrollIntoView({ block: 'nearest' });
  });
  const current = buttons[searchActiveIdx];
  if (current) searchInput.setAttribute('aria-activedescendant', current.id);
  else searchInput.removeAttribute('aria-activedescendant');
}

function renderSearchResults() {
  searchResults = collectSearchResults(searchInput.value);
  workspaceMatchCount = searchResults.length;
  searchActiveIdx = 0;
  searchPanel.classList.toggle('searchSparse', workspaceMatchCount < 2);
  renderResultRows(searchBody, searchResults, 0);
  if (!workspaceMatchCount) searchBody.append(node('div', 'searchEmpty', '未找到匹配的工作区、卡片或入口'));
  syncSearchActiveOption(false);
}

function renderResultRows(body, items, offset) {
  body.replaceChildren();
  body.scrollTop = 0;
  let lastGroup = '';
  items.forEach((item, index) => {
    const idx = index + offset;
    if (item.group && item.group !== lastGroup) {
      lastGroup = item.group;
      body.append(node('div', 'searchGroupLabel', lastGroup));
    }
    const row = node('div', 'searchRow');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'searchOption-' + idx;
    btn.tabIndex = -1;
    btn.title = item.meta;
    btn.className = 'searchItem' + (idx === searchActiveIdx ? ' active' : '');
    btn.setAttribute('role', 'option');
    btn.setAttribute('aria-selected', String(idx === searchActiveIdx));
    const badgeEl = node('span', 'searchBadge' + (item.isLock ? ' isLock' : ''), item.badge);
    const mainEl = node('div', 'searchMain');
    mainEl.append(node('span', 'searchTitle', item.title), node('span', 'searchMeta', item.meta));
    btn.append(badgeEl, mainEl);
    btn.onpointermove = () => {
      if (idx === searchActiveIdx) return;
      searchActiveIdx = idx;
      syncSearchActiveOption(false);
    };
    btn.onclick = () => locateSearchResult(item);
    row.append(btn);
    if (item.kind === 'entry') {
      const runBtn = button('启动', 'searchLaunch', e => {
        e.stopPropagation();
        closeWorkspaceSearch();
        void launch(item.item);
      });
      runBtn.tabIndex = -1;
      runBtn.title = '直接启动（Ctrl+Enter）';
      row.append(runBtn);
    }
    body.append(row);
  });
}

function findEntryButtonIn(container, item) {
  if (!container) return null;
  const targetKey = idOf(item);
  for (const el of container.querySelectorAll('button.entry')) {
    const meta = entryMeta.get(el);
    if (meta && meta.item && idOf(meta.item) === targetKey) return el;
  }
  return null;
}

function locateSearchResult(target) {
  closeWorkspaceSearch();
  if (target.kind === 'file') {
    void launch(target.item);
    return;
  }
  if (!opened) openScene();
  if (expanded) {
    if (target.kind === 'workspace') {
      if (expandedHostCardId) {
        expandedHostCardId = null;
        stack.classList.remove('cardActive');
        reportSlots();
      }
      jump(target.spaceIndex, true);
      requestAnimationFrame(() => pulseSearchTarget(stack.children[target.spaceIndex]));
      return;
    }
    if (target.kind === 'card') {
      if (expandedHostCardId && expandedHostCardId !== target.cardId) {
        expandedHostCardId = null;
        stack.classList.remove('cardActive');
        reportSlots();
      }
      jumpToCard(target.cardId, true);
      requestAnimationFrame(() => {
        const section = [...stack.children].find(el => el.dataset.cardSlotSection === target.cardId);
        pulseSearchTarget(section);
      });
      return;
    }
    if (target.kind === 'entry') {
      if (expandedHostCardId) {
        expandedHostCardId = null;
        stack.classList.remove('cardActive');
        reportSlots();
      }
      jump(target.spaceIndex, true);
      requestAnimationFrame(() => {
        const sheet = stack.children[target.spaceIndex];
        const btn = findEntryButtonIn(sheet, target.item);
        if (btn) {
          btn.scrollIntoView({ block: 'nearest' });
          pulseSearchTarget(btn);
        } else {
          pulseSearchTarget(sheet);
        }
      });
    }
    return;
  }
  // 聚合态（立体骰子视图）
  if (target.kind === 'workspace') {
    selectUnified(target.spaceIndex, 'turn');
    requestAnimationFrame(() => pulseSearchTarget(pane));
    return;
  }
  if (target.kind === 'card') {
    selectUnified(spaces.length + target.cardIndex, 'turn');
    return;
  }
  if (target.kind === 'entry') {
    activeHostCardId = null;
    active = target.spaceIndex;
    openRow = target.rowIndex;
    pane.classList.remove('cardActive');
    drawPanel();
    reportSlots();
    settle('turn');
    requestAnimationFrame(() => {
      const btn = findEntryButtonIn(panel, target.item);
      if (btn) {
        btn.scrollIntoView({ block: 'nearest' });
        pulseSearchTarget(btn);
      } else {
        pulseSearchTarget(pane);
      }
    });
  }
}

function closeWorkspaceSearch() {
  if (searchOverlay.hidden) return;
  searchOverlay.hidden = true;
  searchInput.setAttribute('aria-expanded', 'false');
  cancelFileSearch();
  searchInput.blur();
  hitRegion();
  reportSlots();
}

function openWorkspaceSearch() {
  if (typeof closeSettingsMenu === 'function') closeSettingsMenu();
  if (typeof closeAddMenu === 'function') closeAddMenu();
  if (typeof closeChooseMenu === 'function') closeChooseMenu();
  if (typeof closeDockEditor === 'function') closeDockEditor();
  if (settingsDialog.open || confirmDialog.open) return;
  searchOverlay.hidden = false;
  fileTitle.textContent = fileTitle.title = '本机搜索';
  searchInput.setAttribute('aria-expanded', 'true');
  requestFileSearch();
  hitRegion();
  reportSlots();
  requestAnimationFrame(() => {
    if (!isWorkspaceSearchOpen()) return;
    searchInput.focus({ preventScroll: true });
    searchInput.select();
  });
}

if (searchToggle) {
  searchToggle.onclick = e => {
    e.stopPropagation();
    if (isWorkspaceSearchOpen()) closeWorkspaceSearch();
    else openWorkspaceSearch();
  };
}
searchOverlay.addEventListener('pointerdown', e => {
  if (e.target === searchOverlay) closeWorkspaceSearch();
});
searchInput.addEventListener('compositionend', () => requestFileSearch());
searchInput.addEventListener('input', e => requestFileSearch({composing:e.isComposing}));
searchOverlay.addEventListener('keydown', e => {
  if (e.isComposing || e.keyCode === 229) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    e.stopPropagation();
    closeWorkspaceSearch();
    return;
  }
  if (e.key === 'Tab') {
    e.preventDefault();
    (e.target === searchInput ? fileSettings : searchInput).focus({preventScroll:true});
    return;
  }
  if (e.target !== searchInput) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    if (!searchResults.length) return;
    const down = e.key === 'ArrowDown';
    if (e.ctrlKey || e.metaKey) {
      searchActiveIdx = down && searchResults.length > workspaceMatchCount ? workspaceMatchCount : 0;
    } else {
      searchActiveIdx = (searchActiveIdx + (down ? 1 : -1) + searchResults.length) % searchResults.length;
    }
    syncSearchActiveOption();
    return;
  }
  if (e.key === 'Enter') {
    e.preventDefault();
    const item = searchResults[searchActiveIdx];
    if (!item) return;
    if ((e.ctrlKey || e.metaKey) && item.kind === 'entry') {
      closeWorkspaceSearch();
      void launch(item.item);
    } else {
      locateSearchResult(item);
    }
  }
});

// 拦截 iframe 内 Ctrl+F（跳过普通输入框/编辑器），替代 WebView2 原生页内查找条。
document.addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
  if (e.key.toLowerCase() !== 'f') return;
  const target = e.target;
  if (target && target !== searchInput && target.closest && target.closest('input, textarea, select, [contenteditable="true"]')) {
    return;
  }
  e.preventDefault();
  e.stopPropagation();
  openWorkspaceSearch();
}, true);
