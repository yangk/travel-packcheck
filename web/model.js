(() => {
  const uid = () => globalThis.crypto.randomUUID();
  const clone = value => JSON.parse(JSON.stringify(value));
  function validateState(value) {
    function assert(condition) { if (!condition) throw new Error('备份格式不正确或内容超出限制。'); }
    function text(value, limit, empty = false) { assert(typeof value === 'string' && value.length <= limit && (empty || value.trim().length > 0)); return value; }
    function unique(rows) { assert(new Set(rows.map(row => row.id)).size === rows.length); }
    function record(row, task) {
      assert(row && typeof row === 'object');
      const result = { id: text(row.id, 100), title: text(row.title, 120), description: text(row.description, 1000, true) };
      assert(Array.isArray(row.groups) && row.groups.length <= 50);
      result.groups = row.groups.map(group => {
        assert(group && typeof group === 'object' && Array.isArray(group.items) && group.items.length <= 200);
        return { id: text(group.id, 100), title: text(group.title, 100), items: group.items.map(item => {
          assert(item && typeof item === 'object' && typeof item.required === 'boolean');
          const next = { id: text(item.id, 100), name: text(item.name, 300), quantity: text(item.quantity, 60, true), note: text(item.note, 1000, true), required: item.required };
          if (task) { assert(typeof item.checked === 'boolean'); next.checked = item.checked; }
          return next;
        }) };
      });
      unique(result.groups);
      unique(result.groups.flatMap(group => group.items));
      if (task) {
        result.date = text(row.date, 10, true);
        assert(!result.date || /^\d{4}-\d{2}-\d{2}$/.test(result.date));
        result.updatedAt = text(row.updatedAt, 40);
        assert(Number.isFinite(Date.parse(result.updatedAt)));
        if (row.sources !== undefined) {
          assert(Array.isArray(row.sources) && row.sources.length <= 100);
          result.sources = row.sources.map(source => {
            assert(source && typeof source === 'object');
            return { id: text(source.id, 100), title: text(source.title, 120) };
          });
          unique(result.sources);
        }
      }
      return result;
    }
    assert(value && typeof value === 'object' && value.version === 1);
    assert(Array.isArray(value.templates) && value.templates.length <= 100);
    assert(Array.isArray(value.lists) && value.lists.length <= 200);
    const result = { version: 1, templates: value.templates.map(row => record(row, false)), lists: value.lists.map(row => record(row, true)) };
    unique(result.templates);
    unique(result.lists);
    return result;
  }
  function addTemplates(record, templates) {
    const task = clone(record);
    task.sources = task.sources || [];
    const sources = new Set(task.sources.map(source => source.id));
    const key = name => name.normalize('NFKC').replace(/\s+/g, '').toLocaleLowerCase();
    const items = new Map(task.groups.flatMap(group => group.items).map(item => [key(item.name), item]));
    const mergeNotes = (first, second) => [...new Set([first, second].flatMap(note => note.split('\n')).filter(Boolean))].join('\n');
    for (const template of templates) {
      if (sources.has(template.id)) continue;
      sources.add(template.id);
      task.sources.push({ id: template.id, title: template.title });
      for (const sourceGroup of template.groups) {
        let group = task.groups.find(row => row.title === sourceGroup.title);
        for (const sourceItem of sourceGroup.items) {
          const existing = items.get(key(sourceItem.name));
          if (existing) {
            existing.required = existing.required || sourceItem.required;
            existing.note = mergeNotes(existing.note, sourceItem.note);
            if (!existing.quantity) existing.quantity = sourceItem.quantity;
            else if (sourceItem.quantity && existing.quantity !== sourceItem.quantity) {
              const first = Number(existing.quantity), second = Number(sourceItem.quantity);
              if (Number.isFinite(first) && first > 0 && Number.isFinite(second) && second > 0) existing.quantity = String(Math.max(first, second));
              else existing.note = mergeNotes(existing.note, `其他模板数量：${sourceItem.quantity}`);
            }
            continue;
          }
          if (!group) { group = { id: uid(), title: sourceGroup.title, items: [] }; task.groups.push(group); }
          const item = { ...clone(sourceItem), id: uid(), checked: false };
          group.items.push(item); items.set(key(item.name), item);
        }
      }
    }
    task.updatedAt = new Date().toISOString();
    return validateState({ version: 1, templates: [], lists: [task] }).lists[0];
  }
  function createTask(templates, title, date) {
    return addTemplates({ id: uid(), title, date, updatedAt: new Date().toISOString(), description: templates.length === 1 ? templates[0].description : '由多个模板组合生成；本次物品独立于模板。', groups: [], sources: [] }, templates);
  }
  function toTemplate(task, title) {
    const result = clone(task);
    result.id = uid(); result.title = title;
    delete result.date; delete result.updatedAt; delete result.sources;
    result.groups.forEach(group => { group.id = uid(); group.items.forEach(item => { item.id = uid(); delete item.checked; }); });
    return result;
  }
  function tally(record) {
    const items = record.groups.flatMap(group => group.items);
    return { total: items.length, checked: items.filter(item => item.checked).length, missing: items.filter(item => item.required && !item.checked).length };
  }
  const api = { uid, clone, validateState, createTask, addTemplates, toTemplate, tally };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else globalThis.PackModel = api;
})();
