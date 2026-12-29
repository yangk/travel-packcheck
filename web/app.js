(() => {
  const M = PackModel;
  const KEY = 'packcheck-state-v1';
  const app = document.getElementById('app');
  const modal = document.getElementById('modal');
  const warning = document.getElementById('storage-warning');
  let state, storageBlocked = false, rawStorage = '', filter = 'all', search = '', offlineReady = false, updating = false, updatePending = false, lastUpdateCheck = 0, toastTimer;
  const collapsed = new Set();
  const el = (tag, attrs = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
      else if (key === 'class') node.className = value;
      else if (key === 'text') node.textContent = value;
      else if (key in node && !key.startsWith('aria-')) node[key] = value;
      else if (value !== false && value != null) node.setAttribute(key, value);
    }
    children.flat().forEach(child => { if (child != null) node.append(child instanceof Node ? child : document.createTextNode(String(child))); });
    return node;
  };
  const button = (text, action, className = '') => el('button', { type: 'button', text, class: className, onclick: action });
  const icon = (name, className = 'icon') => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', className); svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', `#i-${name}`); svg.append(use); return svg;
  };
  const iconButton = (name, label, action, className = '') => el('button', { type: 'button', class: `icon-button ${className}`.trim(), 'aria-label': label, onclick: action }, icon(name));
  const actionButton = (text, name, action, className = '') => el('button', { type: 'button', class: className, onclick: action }, icon(name), el('span', { text }));
  const subtitle = text => el('p', { class: 'subtle', text });
  const empty = text => el('div', { class: 'empty' }, subtitle(text));
  const routeLink = (type, id) => `#${type}/${encodeURIComponent(id)}`;
  const dateToday = () => {
    const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  };
  const formField = (name, label, value = '', extra = {}) => el('label', { class: 'field' }, label, el(extra.multiline ? 'textarea' : 'input', { name, value, ...Object.fromEntries(Object.entries(extra).filter(([key]) => key !== 'multiline')) }));
  const freshState = () => ({ version: 1, templates: M.clone(PACKCHECK_TEMPLATES), lists: [] });
  function notify(text) {
    const toast = document.getElementById('toast'); toast.textContent = text; toast.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { toast.hidden = true; }, 2500);
  }
  function storageError(text) { warning.textContent = text; warning.hidden = false; }
  try {
    rawStorage = localStorage.getItem(KEY) || '';
    state = rawStorage ? M.validateState(JSON.parse(rawStorage)) : freshState();
  } catch {
    state = freshState(); storageBlocked = true;
    storageError('本机记录无法读取，暂时不能保存。原记录未被覆盖；请到“备份”导出原始记录或导入有效备份。');
  }
  function save() {
    if (storageBlocked) { notify('无法保存：请先到“备份”恢复记录。'); return false; }
    try {
      const next = JSON.stringify(M.validateState(state)); localStorage.setItem(KEY, next); rawStorage = next;
      warning.hidden = true; return true;
    } catch {
      storageError('保存失败，当前变更仅在本次打开期间保留。请立即导出备份，检查手机存储空间或浏览器限制。'); return false;
    }
  }
  function migrateBuiltinTemplates() {
    let changed = false;
    const legacyIds = ['travel-base', 'ces-addon', 'hiking-addon'];
    const splitIds = ['docs', 'medicine', 'toiletries', 'hygiene', 'electronics', 'office-devices', 'clothing', 'shoes'];
    const baseDefault = PACKCHECK_TEMPLATES.find(row => row.id === 'base-trip');
    const companyDefault = PACKCHECK_TEMPLATES.find(row => row.id === 'company-items');
    const hikingDefault = PACKCHECK_TEMPLATES.find(row => row.id === 'hiking');
    const campingDefault = PACKCHECK_TEMPLATES.find(row => row.id === 'camping');
    let upgradedFromOld = false;
    const namesOf = row => row.groups.flatMap(group => group.items).map(item => item.name);
    const matchesNames = (names, target) => names.length === target.length && target.every((name, index) => names[index] === name);
    if (state.templates.some(row => legacyIds.includes(row.id))) {
      const custom = state.templates.filter(row => !legacyIds.includes(row.id) && !splitIds.includes(row.id) && !['luggage', 'base-trip', 'company-items'].includes(row.id));
      state.templates = [...M.clone(PACKCHECK_TEMPLATES), ...custom];
      upgradedFromOld = true;
      changed = true;
    }
    const currentSplitDefaults = {
      docs: ['身份证', '银行卡与少量现金', '机票／车票与住宿确认'],
      medicine: ['止痛片', '蒙脱石散', '口罩', '感冒药'],
      toiletries: ['牙刷、牙膏', '刮胡刀', '洗牙器', '洗面奶', '护肤品／擦脸用品', '保湿用品、润唇膏', '毛巾'],
      hygiene: ['卫生纸', '湿厕纸', '纸巾'],
      electronics: ['手机', '手机充电器与充电线', '充电宝', '耳机'],
      'office-devices': ['电脑', '电脑充电器', '鼠标', '串口调试线', '办公系统访问确认'],
      clothing: ['厚衣服', '薄衣服', '短袖', '袜子', '内裤', '雨伞／雨衣'],
      shoes: ['舒适步行鞋', '拖鞋']
    };
    const legacySplitDefaults = {
      medicine: ['止痛药（头疼药）', '个人常用药', '急救用品'],
      'office-devices': ['电脑', '电脑充电器', '鼠标', '办公系统访问确认'],
      clothing: ['厚衣服', '薄衣服', '短袖', '袜子', '内裤']
    };
    const splitEntries = state.templates.filter(row => splitIds.includes(row.id));
    if (splitEntries.length) {
      const isDefaultSplit = row => {
        const rowNames = namesOf(row);
        return matchesNames(rowNames, currentSplitDefaults[row.id] || []) || matchesNames(rowNames, legacySplitDefaults[row.id] || []);
      };
      const defaultOffice = splitEntries.some(row => row.id === 'office-devices' && isDefaultSplit(row));
      const customSplit = splitEntries.filter(row => !isDefaultSplit(row));
      const firstIndex = state.templates.findIndex(row => splitIds.includes(row.id));
      const remaining = state.templates.filter(row => !splitIds.includes(row.id));
      if (!remaining.some(row => row.id === 'base-trip')) {
        remaining.splice(Math.min(firstIndex, remaining.length), 0, M.clone(baseDefault));
      }
      if (defaultOffice && !remaining.some(row => row.id === 'company-items')) {
        const baseIndex = remaining.findIndex(row => row.id === 'base-trip');
        remaining.splice(baseIndex + 1, 0, M.clone(companyDefault));
      }
      const nextTemplates = [...remaining, ...customSplit];
      if (JSON.stringify(nextTemplates) !== JSON.stringify(state.templates)) {
        state.templates = nextTemplates;
        upgradedFromOld = true;
        changed = true;
      }
    }
    const luggage = state.templates.find(row => row.id === 'luggage');
    const oldLuggageNames = ['行李箱／背包', '雨伞／雨衣'];
    const luggageItems = luggage ? namesOf(luggage) : [];
    if (luggage && matchesNames(luggageItems, oldLuggageNames)) {
      state.templates = state.templates.filter(row => row.id !== 'luggage');
      upgradedFromOld = true;
      changed = true;
    }
    const baseRow = state.templates.find(row => row.id === 'base-trip');
    const oldBaseGroupTitles = ['个人物品 · 证件与支付', '个人物品 · 药品', '个人物品 · 洗漱护肤', '个人物品 · 卫生用品', '个人物品 · 电子设备', '公司物品 · 办公设备', '个人物品 · 衣服与雨具', '个人物品 · 鞋子'];
    const oldBaseNames = ['身份证', '银行卡与少量现金', '机票／车票与住宿确认', '止痛片', '蒙脱石散', '口罩', '感冒药', '牙刷、牙膏', '刮胡刀', '洗牙器', '洗面奶', '护肤品／擦脸用品', '保湿用品、润唇膏', '毛巾', '卫生纸', '湿厕纸', '纸巾', '手机', '手机充电器与充电线', '充电宝', '耳机', '电脑', '电脑充电器', '鼠标', '串口调试线', '办公系统访问确认', '厚衣服', '薄衣服', '短袖', '袜子', '内裤', '雨伞／雨衣', '舒适步行鞋', '拖鞋'];
    if (baseRow && baseRow.groups.length === oldBaseGroupTitles.length && oldBaseGroupTitles.every((title, index) => baseRow.groups[index].title === title) && matchesNames(namesOf(baseRow), oldBaseNames)) {
      const baseIndex = state.templates.indexOf(baseRow);
      state.templates[baseIndex] = M.clone(baseDefault);
      if (!state.templates.some(row => row.id === 'company-items')) {
        state.templates.splice(baseIndex + 1, 0, M.clone(companyDefault));
      }
      upgradedFromOld = true;
      changed = true;
    }
    const v14BaseGroupTitles = ['证件与支付', '药品', '洗漱护肤', '卫生用品', '电子设备', '衣服', '鞋子', '雨衣雨伞'];
    const v14BaseNames = ['身份证', '银行卡与少量现金', '机票／车票与住宿确认', '止痛片', '蒙脱石散', '口罩', '感冒药', '牙刷、牙膏', '刮胡刀', '洗牙器', '洗面奶', '擦脸油', '唇膏', '毛巾', '卫生纸', '湿厕纸', '纸巾', '手机', '手机充电器与充电线', '充电宝', '耳机', '厚衣服', '薄衣服', '短袖', '袜子', '内裤', '舒适步行鞋', '拖鞋', '雨衣／雨伞'];
    if (baseRow && baseRow.groups.length === v14BaseGroupTitles.length && v14BaseGroupTitles.every((title, index) => baseRow.groups[index].title === title) && matchesNames(namesOf(baseRow), v14BaseNames)) {
      state.templates[state.templates.indexOf(baseRow)] = M.clone(baseDefault);
      upgradedFromOld = true;
      changed = true;
    }
    const v15BaseNames = ['身份证', '银行卡与少量现金', '机票／车票与住宿确认', '止痛片', '蒙脱石散', '口罩', '感冒药', '牙刷、牙膏', '牙线', '刮胡刀', '洗牙器', '洗面奶', '擦脸油', '唇膏', '毛巾', '卫生纸', '湿厕纸', '纸巾', '手机', '手机充电器与充电线', '充电宝', '耳机', '厚衣服', '薄衣服', '短袖', '袜子', '内裤', '舒适步行鞋', '拖鞋', '雨衣／雨伞'];
    if (baseRow && baseRow.groups.length === v14BaseGroupTitles.length && v14BaseGroupTitles.every((title, index) => baseRow.groups[index].title === title) && matchesNames(namesOf(baseRow), v15BaseNames)) {
      state.templates[state.templates.indexOf(baseRow)] = M.clone(baseDefault);
      upgradedFromOld = true;
      changed = true;
    }
    for (const row of state.templates) {
      if (!['hiking', 'ces'].includes(row.id)) continue;
      for (const group of row.groups) {
        const title = group.title.replace(/^个人物品 · /, '').replace(/^公司物品 · /, '');
        if (title !== group.title) { group.title = title; upgradedFromOld = true; changed = true; }
      }
    }
    const hikingRow = state.templates.find(row => row.id === 'hiking');
    const oldHikingGroupTitles = ['登山安全', '登山装备', '登山饮食'];
    const oldHikingNames = ['路线、天气与返程时间确认', '告知亲友路线与预计返回时间', '离线地图与路线', '头灯／手电与备用电池', '救生毯、哨子', '登山杖', '帽子', '防滑徒步鞋', '防雨外层／雨衣', '保暖层、手套', '速干衣物与备用袜子', '防晒用品、太阳镜', '防水袋', '足量饮水', '午餐、能量食品与应急食物', '垃圾袋'];
    if (hikingRow && hikingRow.groups.length === oldHikingGroupTitles.length && oldHikingGroupTitles.every((title, index) => hikingRow.groups[index].title === title) && matchesNames(namesOf(hikingRow), oldHikingNames)) {
      state.templates[state.templates.indexOf(hikingRow)] = M.clone(hikingDefault);
      upgradedFromOld = true;
      changed = true;
    }
    if (upgradedFromOld && !state.templates.some(row => row.id === 'camping')) {
      const hikingIndex = state.templates.findIndex(row => row.id === 'hiking');
      state.templates.splice(hikingIndex >= 0 ? hikingIndex + 1 : state.templates.length, 0, M.clone(campingDefault));
      changed = true;
    }
    if (changed) save();
  }
  migrateBuiltinTemplates();
  function openDialog(title, content) {
    const close = iconButton('xmark', '关闭弹窗', () => modal.close());
    document.getElementById('modal-body').replaceChildren(el('div', { class: 'sheet-handle', 'aria-hidden': 'true' }), el('div', { class: 'dialog-title' }, el('h2', { text: title, id: 'dialog-title' }), close), content);
    modal.setAttribute('aria-labelledby', 'dialog-title'); modal.showModal();
    const input = modal.querySelector('input:not([type=checkbox]), textarea'); if (input) input.focus();
  }
  function confirmAction(title, text, action, label = '确认') {
    openDialog(title, el('div', {}, subtitle(text), el('div', { class: 'dialog-actions' }, button('取消', () => modal.close()), button(label, () => { modal.close(); action(); }, 'primary'))));
  }
  function titleDialog(title, initial, action, withDate = false, date = '') {
    const form = el('form', {}, formField('title', '清单名称', initial, { required: true, maxLength: 120 }), withDate ? formField('date', '出发日期（可不填）', date, { type: 'date' }) : null,
      el('div', { class: 'dialog-actions' }, button('取消', () => modal.close()), el('button', { type: 'submit', class: 'primary', text: '保存' })));
    form.addEventListener('submit', event => {
      event.preventDefault(); const data = new FormData(form), title = data.get('title').trim();
      if (!title) { notify('请填写名称。'); return; }
      modal.close(); action(title, String(data.get('date') || ''));
    });
    openDialog(title, form);
  }
  function missingBuiltins() { return PACKCHECK_TEMPLATES.filter(template => !state.templates.some(row => row.id === template.id)); }
  function addBuiltinTemplates() {
    const missing = missingBuiltins();
    if (state.templates.length + missing.length > 100) { notify('模板数量已达上限，请先删除不需要的模板。'); return; }
    confirmAction('添加新版组合模板？', `加入：${missing.map(template => template.title).join('、')}。已有模板（包括你修改过的模板）和点检清单全部保留，不覆盖。`, () => {
      state.templates.push(...M.clone(missing)); save(); render();
    }, '添加模板');
  }
  function newTask(template = null) {
    if (state.lists.length >= 200) { notify('清单已达上限，请备份后删除旧清单。'); return; }
    chooseTemplates(template);
  }
  function chooseTemplates(initialTemplate = null, task = null) {
    const existing = new Set((task?.sources || []).map(source => source.id));
    const available = state.templates.filter(template => !existing.has(template.id));
    if (!available.length) { notify(task ? '没有可添加的模板，请先在模板页新建。' : '请先在模板页新建模板。'); return; }
    const count = el('p', { class: 'composition-count', 'aria-live': 'polite' });
    const submit = el('button', { type: 'submit', class: 'primary', text: task ? '加入本次清单' : '下一步：命名清单' });
    const form = el('form', {}, subtitle(task ? '新物品加入本次清单，已有勾选保留。同名物品只保留一项。' : '模板是一个场景的最小集合。可同时选择多个模板组合本次清单，同名物品只保留一项。'),
      el('div', { class: 'template-choices' }, available.map(template => el('label', { class: 'template-choice' },
        el('input', { type: 'checkbox', name: 'template', value: template.id, checked: template.id === initialTemplate?.id }),
        el('div', {}, el('strong', { text: template.title }), subtitle(template.description), subtitle(`${M.tally(template).total} 项`))))), count,
      el('div', { class: 'dialog-actions' }, button('取消', () => modal.close()), submit));
    const selected = () => { const ids = new Set(new FormData(form).getAll('template')); return available.filter(template => ids.has(template.id)); };
    function updateCount() {
      const templates = selected();
      submit.disabled = !templates.length;
      try {
        const preview = task ? M.addTemplates(task, templates) : M.createTask(templates, '组合预览', '');
        count.textContent = `已选 ${templates.length} 个模板 · 合并后 ${M.tally(preview).total} 项（同名去重）`;
      } catch { count.textContent = '合并内容超出清单容量，请减少所选模板。'; submit.disabled = true; }
    }
    form.addEventListener('change', updateCount);
    form.addEventListener('submit', event => {
      event.preventDefault(); const templates = selected(); if (!templates.length || submit.disabled) return;
      modal.close();
      if (task) {
        const merged = M.addTemplates(task, templates); state.lists[state.lists.indexOf(task)] = merged; save(); render(true); notify('模板已加入，原勾选保留。');
      } else {
        titleDialog('创建组合点检', `${templates.map(template => template.title).join(' ＋ ')} · ${dateToday()}`.slice(0, 120), (title, date) => {
          const created = M.createTask(templates, title, date); state.lists.unshift(created); save(); location.hash = routeLink('list', created.id);
        }, true);
      }
    });
    updateCount(); openDialog(task ? '添加模板到本次点检' : '选择模板组合', form);
  }
  function templateCard(template, editable = false) {
    const count = M.tally(template).total;
    const symbol = template.id === 'hiking' ? 'mountain' : template.id === 'ces' ? 'globe' : template.id === 'base-trip' ? 'suitcase' : 'list';
    return el('button', { type: 'button', class: 'template-row', onclick: () => editable ? location.hash = routeLink('template', template.id) : newTask(template) },
      el('span', { class: 'template-tile', 'aria-hidden': 'true' }, icon(symbol)),
      el('span', { class: 'template-text' }, el('strong', { text: template.title }), el('span', { class: 'row-meta', text: `${template.groups.length} 类 · ${count} 项` })),
      icon('chevron-right', 'icon chevron'));
  }
  function sectionHead(title, action) { return el('div', { class: 'section-head' }, el('h2', { text: title }), action); }
  function pageTitle(title, text, eyebrow) { return el('div', { class: 'page-title' }, eyebrow ? el('p', { class: 'eyebrow', text: eyebrow }) : null, el('h1', { text: title }), text ? subtitle(text) : null); }
  function templateList(editable) {
    return el('div', { class: 'inset-list template-list' }, state.templates.map(template => templateCard(template, editable)));
  }
  function homeView() {
    const content = [pageTitle('出发前，再点一遍。'), actionButton('新建点检', 'plus', () => newTask(), 'primary full-width')];
    if (missingBuiltins().length) content.push(button('添加新版组合模板（保留旧数据）', addBuiltinTemplates, 'full-width template-update'));
    content.push(sectionHead('我的点检', el('span', { class: 'subtle', text: `${state.lists.length} 份` })));
    if (!state.lists.length) content.push(empty('还没有本次清单，选择下方模板开始。'));
    else content.push(el('div', { class: 'inset-list task-list' }, [...state.lists].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map(task => {
      const count = M.tally(task);
      const complete = count.total > 0 && count.checked === count.total;
      return el('a', { href: routeLink('list', task.id), class: 'card task-card' }, el('span', { class: 'card-title', text: task.title }),
        el('p', { class: 'card-meta', text: `${task.date ? `出发 ${task.date} · ` : ''}已备 ${count.checked} / ${count.total}` }),
        el('progress', { max: count.total || 1, value: count.checked, 'aria-label': `${task.title}点检进度` }),
        el('span', { class: 'continue' }, complete ? '全部就绪' : `继续点检 · 必带待备 ${count.missing} 项`, icon('chevron-right')));
    })));
    content.push(sectionHead('从模板新建', el('a', { href: '#templates', class: 'text-button', text: '管理模板' })));
    if (state.templates.length) content.push(templateList(false));
    else content.push(button('创建第一个模板', createBlankTemplate, 'primary full-width'));
    content.push(el('div', { class: 'tip' }, subtitle('模板是一个场景的最小集合。本次点检可以组合多个模板，同名物品合并；修改或勾选本次清单不会改变模板。')));
    return content;
  }
  function createBlankTemplate() {
    if (state.templates.length >= 100) { notify('模板已达上限。'); return; }
    titleDialog('新建模板', '', title => { const template = { id: M.uid(), title, description: '', groups: [] }; state.templates.push(template); save(); location.hash = routeLink('template', template.id); });
  }
  function templatesView() {
    return [pageTitle('每个场景，一份最小清单。', '模板只维护本场景的物品。创建点检时选择多个模板组合。'),
      actionButton('新建模板', 'plus', createBlankTemplate, 'primary full-width'),
      missingBuiltins().length ? button('添加新版组合模板（保留旧数据）', addBuiltinTemplates, 'full-width template-update') : null, sectionHead('我的模板', el('span', { class: 'subtle', text: `${state.templates.length} 个` })),
      state.templates.length ? templateList(true) : empty('还没有模板，点击上方按钮创建。'),
      el('div', { class: 'tip' }, subtitle('登山模板仅适用于单日徒步的基础准备。请按路线、天气、健康状况增删；不能代替专业安全判断。'))];
  }
  function recordFromRoute() {
    let parts; try { parts = location.hash.slice(1).split('/').map(decodeURIComponent); } catch { return {}; }
    const editing = parts[0] === 'template';
    const record = (editing ? state.templates : state.lists).find(row => row.id === parts[1]);
    return { record, editing, page: parts[0] || 'home' };
  }
  function recordMenu(record, editing) {
    const items = [button('修改名称' + (editing ? '' : ' / 日期'), () => {
      modal.close(); titleDialog('修改清单信息', record.title, (title, date) => { record.title = title; if (!editing) record.date = date; changed(record, editing); render(); }, !editing, record.date);
    }, 'full-width')];
    if (editing) items.push(button('用此模板新建点检', () => { modal.close(); newTask(record); }, 'primary full-width'));
    else {
      items.push(button('添加模板到本次点检', () => { modal.close(); chooseTemplates(null, record); }, 'primary full-width'));
      items.push(button('保存为新模板', () => {
        modal.close(); if (state.templates.length >= 100) { notify('模板已达上限。'); return; }
        titleDialog('保存为模板', record.title, title => { state.templates.push(M.toTemplate(record, title)); if (save()) notify('模板已保存，勾选状态不会带入。'); });
      }, 'full-width'));
      items.push(button('清空本次勾选', () => { modal.close(); confirmAction('清空勾选？', '仅清空这份清单的勾选，物品和模板保留。', () => {
        record.groups.forEach(group => group.items.forEach(item => { item.checked = false; })); changed(record, editing); render();
      }, '清空勾选'); }, 'full-width'));
    }
    items.push(button(editing ? '删除模板' : '删除这份清单', () => {
      modal.close(); confirmAction('确认删除？', editing ? '仅删除模板，已生成的点检清单不受影响。' : '删除这份清单及勾选记录。模板不受影响。', () => {
        const collection = editing ? 'templates' : 'lists'; state[collection] = state[collection].filter(row => row.id !== record.id); save(); location.hash = editing ? '#templates' : '#home';
      }, '删除');
    }, 'full-width danger'));
    openDialog('清单操作', el('div', { class: 'stack' }, items));
  }
  function changed(record, editing) { if (!editing) record.updatedAt = new Date().toISOString(); return save(); }
  function summary(record) {
    const count = M.tally(record), complete = count.total > 0 && count.checked === count.total;
    const pct = count.total ? Math.round(count.checked / count.total * 100) : 0;
    const ring = el('div', { class: 'progress-ring', role: 'progressbar', 'aria-label': '本次点检完成进度', 'aria-valuemin': '0', 'aria-valuemax': String(count.total || 1), 'aria-valuenow': String(count.checked) }, el('span', { text: `${pct}%` }));
    ring.style.setProperty('--p', String(pct));
    return el('div', { class: 'progress-panel' }, el('div', { class: 'progress-copy' },
      el('span', { class: 'progress-label', text: complete ? '全部就绪' : '已准备' }),
      el('div', { class: 'count' }, count.checked, el('small', {}, ` / ${count.total} 项`)),
      el('p', { text: count.total ? (complete ? '所有物品都已确认，可以出发了。' : `还差 ${count.total - count.checked} 项 · 必带待备 ${count.missing} 项`) : '清单还是空的，先添加物品。' })),
      ring);
  }
  function recordView(record, editing) {
    const result = [el('a', { class: 'back-link', href: editing ? '#templates' : '#home' }, icon('chevron-left'), el('span', { text: editing ? '模板' : '我的点检' })),
      el('div', { class: 'task-heading' }, el('div', {}, el('h1', { text: record.title }), subtitle(editing ? '模板编辑 · 不包含每次的勾选状态' : `${record.date ? `出发 ${record.date} · ` : ''}记录保存在此设备`)),
        iconButton('ellipsis', '清单操作', () => recordMenu(record, editing)))];
    if (!editing) {
      result.push(summary(record), el('div', { class: 'filter-bar', 'aria-label': '物品筛选' }, [['all', '全部'], ['pending', '未完成'], ['required', '必带待备']].map(([key, title]) =>
        el('button', { type: 'button', class: `filter${filter === key ? ' active' : ''}`, text: title, 'aria-pressed': String(filter === key), onclick: () => { filter = key; render(true); } }))));
      if (record.sources?.length) result.push(el('p', { class: 'source-label', text: `模板组合：${record.sources.map(source => source.title).join(' ＋ ')}` }));
      result.push(actionButton('添加模板到本次点检', 'plus', () => chooseTemplates(null, record), 'tinted full-width'));
    } else result.push(actionButton('选择此模板组合点检', 'checklist', () => newTask(record), 'primary full-width'));
    result.push(el('div', { class: 'search-wrap' }, icon('search'), el('input', { type: 'search', class: 'search', placeholder: '查找物品', 'aria-label': '查找物品', value: search, oninput: event => { search = event.target.value; renderGroups(record, editing); } })),
      el('div', { id: 'groups' }), actionButton('添加物品', 'plus', () => itemDialog(record, editing), 'tinted full-width add-item'),
      el('div', { class: 'status-line' }, el('span', { class: 'status-dot', 'aria-hidden': 'true' }), el('span', { id: 'offline-status', text: offlineText() })));
    return result;
  }
  function renderGroups(record, editing) {
    const container = document.getElementById('groups'); if (!container) return;
    const query = search.trim().toLocaleLowerCase(); let visible = 0;
    container.replaceChildren(...record.groups.map(group => {
      const items = group.items.filter(item => (!query || `${item.name} ${item.note}`.toLocaleLowerCase().includes(query)) &&
        (editing || filter === 'all' || (filter === 'pending' ? !item.checked : item.required && !item.checked)));
      if (!items.length && (query || (!editing && filter !== 'all'))) return null;
      visible += items.length;
      const folded = collapsed.has(group.id) && !query;
      const toggle = el('button', { type: 'button', class: 'group-toggle', 'aria-expanded': String(!folded), onclick: () => { collapsed.has(group.id) ? collapsed.delete(group.id) : collapsed.add(group.id); renderGroups(record, editing); } },
        icon(folded ? 'chevron-right' : 'chevron-down', 'icon chevron'), el('strong', { text: group.title }),
        el('span', { class: 'subtle', text: editing ? `${group.items.length} 项` : `${group.items.filter(item => item.checked).length}/${group.items.length}` }));
      const add = iconButton('plus', `在${group.title}添加物品`, () => itemDialog(record, editing, null, group));
      return el('section', { class: 'group', 'aria-label': group.title }, el('div', { class: 'group-head' }, toggle, add), !folded ? items.map(item => itemRow(record, editing, group, item)) : null);
    }).filter(Boolean));
    if (!visible) container.append(empty(query ? '没有找到匹配物品。' : editing || !record.groups.length ? '还没有物品，点击“添加物品”开始。' : filter === 'required' ? '没有待准备的必带项。' : filter === 'pending' ? '全部物品已准备完成。' : '这个分类还没有物品。'));
  }
  function itemRow(record, editing, group, item) {
    const name = el('div', { class: 'item-name' }, item.name, item.quantity && item.quantity !== '1' ? el('span', { class: 'quantity', text: `× ${item.quantity}` }) : null, item.required ? el('span', { class: 'required-tag', text: '必带' }) : null);
    const content = el('div', { class: editing ? 'template-item' : 'item-content' }, name, item.note ? el('p', { class: 'item-note', text: item.note }) : null);
    const check = editing ? null : el('input', { type: 'checkbox', checked: item.checked, 'data-item': item.id, 'aria-label': item.name, onchange: event => {
      item.checked = event.target.checked; changed(record, false); render(true, item.id);
    } });
    return el('div', { class: `item-row${item.checked ? ' checked' : ''}` }, editing ? content : el('label', { class: 'item-label' }, check, content),
      iconButton('ellipsis', `编辑${item.name}`, () => itemDialog(record, editing, item, group), 'edit-item'));
  }
  function itemDialog(record, editing, item, group) {
    const form = el('form', {}, formField('name', '物品名称', item?.name || '', { required: true, maxLength: 300 }),
      formField('group', '分类（可填写新分类）', group?.title || record.groups[0]?.title || '', { required: true, maxLength: 100, list: 'group-options' }),
      el('datalist', { id: 'group-options' }, record.groups.map(row => el('option', { value: row.title }))),
      formField('quantity', '数量 / 用量', item?.quantity || '1', { maxLength: 60 }), formField('note', '备注（可不填）', item?.note || '', { multiline: true, maxLength: 1000 }),
      el('label', { class: 'checkbox-field' }, el('span', { text: '标记为必带' }), el('input', { type: 'checkbox', name: 'required', class: 'switch-input', checked: item?.required || false })),
      el('div', { class: 'dialog-actions' }, button('取消', () => modal.close()), el('button', { type: 'submit', class: 'primary', text: '保存物品' })));
    form.addEventListener('submit', event => {
      event.preventDefault(); const data = new FormData(form), name = data.get('name').trim(), groupName = data.get('group').trim();
      if (!name || !groupName) { notify('请填写物品名称和分类。'); return; }
      let target = record.groups.find(row => row.title === groupName);
      if (!target && record.groups.length >= 50) { notify('分类已达上限。'); return; }
      if (target && target.items.length >= 200 && (!item || target !== group)) { notify('该分类物品已达上限。'); return; }
      if (!target) { target = { id: M.uid(), title: groupName, items: [] }; record.groups.push(target); }
      const next = { id: item?.id || M.uid(), name, quantity: data.get('quantity').trim(), note: data.get('note').trim(), required: data.get('required') === 'on' };
      if (!editing) next.checked = item?.checked || false;
      if (item && group === target) target.items[target.items.indexOf(item)] = next;
      else { if (item) group.items = group.items.filter(row => row.id !== item.id); target.items.push(next); }
      if (group && group !== target && !group.items.length) record.groups = record.groups.filter(row => row.id !== group.id);
      collapsed.delete(target.id); modal.close(); changed(record, editing); render(true);
    });
    if (item) form.append(button('删除物品（不适用可删除）', () => {
      modal.close(); confirmAction('删除这个物品？', editing ? '仅修改模板，已生成的清单不变。' : '仅从本次清单删除，模板不变。', () => {
        group.items = group.items.filter(row => row.id !== item.id); if (!group.items.length) record.groups = record.groups.filter(row => row.id !== group.id);
        changed(record, editing); render(true);
      }, '删除');
    }, 'text-button danger full-width'));
    openDialog(item ? '编辑物品' : '添加物品', form);
  }
  function offlineText() { return offlineReady ? `离线资源已就绪 · ${navigator.onLine ? '当前联网' : '当前离线'}` : '离线资源尚未就绪，请保持联网完成加载'; }
  function updateOfflineStatus() { const node = document.getElementById('offline-status'); if (node) node.textContent = offlineText(); }
  async function exportBackup(original = false) {
    const text = original ? rawStorage : JSON.stringify(state, null, 2);
    if (!text) { notify('没有可导出的原始记录。'); return; }
    const file = new File([text], `随行点检备份-${dateToday()}.json`, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: '随行点检备份' }); return; }
      catch (error) { if (error.name === 'AbortError') return; }
    }
    const url = URL.createObjectURL(file), link = el('a', { href: url, download: file.name }); document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000); notify('备份已导出，请保存到“文件”。');
  }
  function backupView() {
    return [pageTitle('清单留在你的手机。', '不需要账号，不上传点检记录。换手机前，记得导出备份。'),
      el('div', { class: 'card stack' }, el('h2', { text: '备份与恢复' }), subtitle(`此设备有 ${state.templates.length} 个模板、${state.lists.length} 份点检清单。`),
        button('导出备份', () => exportBackup(), 'primary full-width'), storageBlocked ? button('导出原始记录', () => exportBackup(true), 'full-width') : null,
        button('从“文件”导入备份', () => document.getElementById('import-file').click(), 'full-width'),
        subtitle('导入前会要求确认。导入会替换此设备当前全部模板和清单，请先备份。')),
      el('div', { class: 'tip' }, subtitle('备份文件可能包含你的备注和行程，请妥善保管。Safari 与主屏幕工具可能使用不同存储空间，建议先安装，再开始正式点检。')),
      sectionHead('安装与离线'), el('div', { class: 'card stack' }, el('p', { id: 'offline-status', class: 'subtle', text: offlineText() }),
        actionButton('检查并更新', 'refresh', event => checkForUpdate(event.currentTarget), 'tinted full-width'),
        subtitle('保持联网点击即可更新工具界面；不会清除你创建的清单、模板和勾选记录。'),
        button('查看 iPhone 安装步骤', installHelp, 'full-width'),
        subtitle('清理网站数据、卸载主屏幕工具或系统回收存储可能导致记录丢失。重要清单请定期导出。'))];
  }
  document.getElementById('import-file').addEventListener('change', async event => {
    const file = event.target.files[0]; event.target.value = ''; if (!file) return;
    if (file.size > 5 * 1024 * 1024) { notify('备份文件不能超过 5MB。'); return; }
    let imported;
    try { imported = M.validateState(JSON.parse(await file.text())); }
    catch { notify('备份文件格式不正确，现有记录未改变。'); return; }
    confirmAction('用备份替换当前记录？', `备份包含 ${imported.templates.length} 个模板、${imported.lists.length} 份清单。当前记录将被替换。`, () => {
      try { localStorage.setItem(KEY, JSON.stringify(imported)); }
      catch { storageError('导入无法保存，当前记录未替换。请检查手机存储或浏览器限制。'); return; }
      state = imported; storageBlocked = false; rawStorage = JSON.stringify(imported); warning.hidden = true; collapsed.clear(); render(); notify('备份已恢复。');
    }, '替换并恢复');
  });
  function installHelp() {
    openDialog('在 iPhone 上独立使用', el('div', {}, subtitle('这是主屏幕网页工具，不是 App Store 原生应用。首次安装需要联网。'),
      el('ol', { class: 'help-list' }, el('li', {}, '用 Safari 打开发布后的工具链接。'), el('li', {}, '点击“分享”，选择“添加到主屏幕”；若有“作为网页 App 打开”选项，请保持开启。'),
        el('li', {}, '从主屏幕打开“随行点检”，等待显示“离线资源已就绪”。'), el('li', {}, '创建清单后即可逐项勾选。关闭重开继续使用；离线时也可编辑。')),
      subtitle('建议使用 iOS 16 或更新版本。不要用微信等内置浏览器安装；正式点检请从主屏幕打开。'),
      el('div', { class: 'tip' }, subtitle('重要数据请到“备份”导出到 iPhone“文件”。离线能力需在你的手机上完成首次加载后确认。'))));
  }
  document.getElementById('install-help').addEventListener('click', installHelp);
  function render(preserve = false, focusId = '') {
    const y = window.scrollY, { record, editing, page } = recordFromRoute();
    app.replaceChildren(...(page === 'home' ? homeView() : page === 'templates' ? templatesView() : page === 'backup' ? backupView() : record ? recordView(record, editing) : [pageTitle('这份清单不存在。', '可能已删除或在导入备份后发生变化。'), el('a', { href: '#home', class: 'back-link', text: '返回首页' })]).filter(Boolean));
    if (record) renderGroups(record, editing);
    document.querySelectorAll('[data-nav]').forEach(link => {
      const active = link.dataset.nav === (editing || page === 'templates' ? 'templates' : page === 'backup' ? 'backup' : 'home');
      if (active) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
    });
    document.title = record ? `${record.title} · 随行点检` : '随行点检';
    if (preserve) { if (focusId) [...app.querySelectorAll('[data-item]')].find(node => node.dataset.item === focusId)?.focus({ preventScroll: true }); window.scrollTo(0, y); }
    else window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', () => { if (modal.open) modal.close(); filter = 'all'; search = ''; render(); });
  window.addEventListener('online', updateOfflineStatus); window.addEventListener('offline', updateOfflineStatus);
  render();
  async function refreshCacheStatus() {
    try { const cache = await caches.open('packcheck-shell-v17'); offlineReady = Boolean(await cache.match(new URL('./index.html', location.href).href)); }
    catch { offlineReady = false; }
    updateOfflineStatus();
  }
  async function checkForUpdate(btn, auto = false) {
    if (updating) return;
    if (!navigator.onLine) { if (!auto) notify('当前离线，请联网后再检查更新。'); return; }
    if (!('serviceWorker' in navigator) || !window.isSecureContext) { if (!auto) location.reload(); return; }
    updating = true;
    lastUpdateCheck = Date.now();
    if (btn) btn.disabled = true;
    if (!auto) notify('正在检查更新…');
    let settled = false;
    const finish = (message, reload = false) => {
      if (settled) return;
      settled = true; updating = false;
      if (btn && btn.isConnected) btn.disabled = false;
      if (reload) location.reload(); else if (message && !auto) notify(message);
    };
    const timer = setTimeout(() => finish('检查更新超时，请稍后重试。'), 15000);
    try {
      const reg = await navigator.serviceWorker.getRegistration() || await navigator.serviceWorker.register('./sw.js');
      await reg.update();
      const pending = reg.installing || reg.waiting;
      if (!pending) { clearTimeout(timer); finish('已是最新版本。'); return; }
      pending.postMessage('SKIP_WAITING');
      const started = Date.now();
      while (Date.now() - started < 6000 && !settled && (reg.installing || reg.waiting)) await new Promise(resolve => setTimeout(resolve, 150));
      clearTimeout(timer); finish('', true);
    } catch {
      clearTimeout(timer); finish('检查更新失败，请检查网络后重试。');
    }
  }
  if ('serviceWorker' in navigator && window.isSecureContext) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    const autoCheck = () => {
      if (document.visibilityState !== 'visible' || !navigator.onLine || !hadController || Date.now() - lastUpdateCheck < 60000) return;
      checkForUpdate(null, true);
    };
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (updating) { location.reload(); return; }
      refreshCacheStatus();
      if (!hadController) return;
      if (modal.open) { updatePending = true; notify('已获取新版本，关闭弹窗后自动刷新。'); return; }
      location.reload();
    });
    modal.addEventListener('close', () => { if (updatePending) location.reload(); });
    document.addEventListener('visibilitychange', autoCheck);
    window.addEventListener('online', autoCheck);
    navigator.serviceWorker.register('./sw.js').then(async () => {
      await navigator.serviceWorker.ready;
      await refreshCacheStatus();
      if (hadController) setTimeout(() => checkForUpdate(null, true), 500);
    }).catch(() => {
      offlineReady = false; updateOfflineStatus(); notify('离线资源加载失败，请联网后重新打开。');
    });
  }
})();
