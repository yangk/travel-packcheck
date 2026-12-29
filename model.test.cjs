const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('./web/model.js');
require('./web/templates.js');
const seeds = globalThis.PACKCHECK_TEMPLATES;
const names = record => record.groups.flatMap(group => group.items.map(item => item.name));
const byId = id => seeds.find(t => t.id === id);
const base = byId('base-trip'), company = byId('company-items'), ces = byId('ces'), hiking = byId('hiking'), camping = byId('camping');
function custom(id, itemName, quantity = '1', note = '', required = false) {
  return { id, title: id, description: '', groups: [{ id: `${id}-group`, title: '个人物品 · 手机电子', items: [{ id: `${id}-item`, name: itemName, quantity, note, required }] }] };
}
test('模板包含基础出行、公司物品、登山、露营与 CES 专项，物品完整且分类正确', () => {
  const state = M.validateState({ version: 1, templates: seeds, lists: [] });
  assert.equal(state.templates.length, 5);
  assert.deepEqual(seeds.map(t => t.title), ['基础出行', '公司物品', '登山', '露营', 'CES 专项']);
  const all = seeds.flatMap(t => names(t));
  assert.equal(all.length, 96);
  assert.equal(new Set(all).size, 96);
  assert.equal(seeds.reduce((n, t) => n + t.groups.flatMap(g => g.items).filter(i => i.required).length, 0), 29);
  assert.equal(base.groups.length, 8);
  assert.deepEqual(base.groups.map(g => g.title), ['证件与支付', '药品', '洗漱护肤', '卫生用品', '电子设备', '衣服', '鞋子', '雨衣雨伞']);
  assert.equal(base.groups.find(g => g.title === '药品').items.length, 5);
  assert.equal(base.groups.find(g => g.title === '洗漱护肤').items.length, 9);
  assert.deepEqual(base.groups.find(g => g.title === '雨衣雨伞').items.map(i => i.name), ['雨衣／雨伞']);
  assert.ok(!base.groups.find(g => g.title === '衣服').items.some(i => i.name.includes('雨')));
  const baseNames = names(base);
  for (const name of ['身份证', '银行卡与少量现金', '机票／车票与住宿确认', '止痛片', '蒙脱石散', '口罩', '感冒药', '鼻炎药', '牙刷、牙膏', '牙线', '梳子', '刮胡刀', '洗牙器', '洗面奶', '擦脸油', '唇膏', '毛巾', '卫生纸', '湿厕纸', '纸巾', '手机', '手机充电器与充电线', '充电宝', '耳机', '厚衣服', '薄衣服', '短袖', '袜子', '内裤', '舒适步行鞋', '拖鞋', '雨衣／雨伞']) assert.ok(baseNames.includes(name), `base-trip: ${name}`);
  for (const name of ['护肤品／擦脸用品', '保湿用品、润唇膏', '雨伞／雨衣', '电脑', '电脑充电器', '鼠标', '串口调试线', '办公系统访问确认', '止痛药（头疼药）', '个人常用药', '急救用品', '渔夫帽', '防雨外层／雨衣', '行李箱／背包', '防滑徒步鞋']) assert.ok(!baseNames.includes(name), `base-trip: !${name}`);
  assert.equal(baseNames.filter(name => name.includes('手机充电')).length, 1);
  assert.equal(base.groups.flatMap(g => g.items).find(i => i.name === '短袖').quantity, '2 件');
  assert.ok(!base.groups.some(g => g.title.startsWith('个人物品') || g.title.startsWith('公司物品')));
  assert.equal(company.groups.length, 1);
  assert.deepEqual(company.groups.map(g => g.title), ['办公设备']);
  assert.deepEqual(names(company), ['电脑', '电脑充电器', '鼠标', '串口调试线', '办公系统访问确认']);
  for (const id of ['docs', 'medicine', 'toiletries', 'hygiene', 'electronics', 'office-devices', 'clothing', 'shoes', 'luggage']) assert.ok(!byId(id), id);
  const check = (record, includes, excludes = []) => {
    for (const name of includes) assert.ok(names(record).includes(name), `${record.id}: ${name}`);
    for (const name of excludes) assert.ok(!names(record).includes(name), `${record.id}: !${name}`);
  };
  check(hiking, ['登山杖', '帽子', '防滑徒步鞋', '防雨外层／雨衣', '防晒用品、太阳镜', '防蚊用品', '头灯／手电与备用电池'], ['渔夫帽', '急救用品']);
  assert.equal(names(hiking).length, 17);
  assert.equal(camping.groups.length, 1);
  assert.deepEqual(camping.groups.map(g => g.title), ['露营物品']);
  assert.deepEqual(names(camping), ['炉子、挡风板、气罐', '水杯、水箱', '水果刀', '筷子、勺子、碗', '瓜子等零食', '矿泉水、大桶水', '湿巾、纸巾', '火锅肉、调料、底料', '方便面、火腿肠', '牙签', '手电', '头疼药、鼻炎药']);
  assert.equal(camping.groups[0].items.filter(i => i.required).length, 0);
  check(ces, ['护照原件、新旧护照', 'EVUS 英文登记确认文件', 'CES 证件二维码邮件', '随身备用衣物', '带芯片的 VISA／Mastercard 信用卡', '工牌、名片及公司统一服装'], ['手机充电器与充电线', '电脑', '擦脸油', '唇膏', '防晒用品', '急救用品']);
});
test('多个模板组合为一份独立点检，保留来源与分类', () => {
  const picked = [base, company, hiking, camping, ces];
  const task = M.createTask(picked, 'CES 出差', '2027-01-03');
  assert.equal(task.sources.length, picked.length);
  assert.deepEqual(task.sources.map(s => s.id), picked.map(t => t.id));
  for (const group of ['证件与支付', '衣服', '雨衣雨伞', '办公设备', '登山装备', '露营物品', 'CES 展会工作']) assert.ok(task.groups.some(g => g.title === group), group);
  for (const name of ['洗牙器', '梳子', '鼻炎药', '防蚊用品', 'CES 证件二维码邮件', '拖鞋', '雨衣／雨伞', '电脑', '登山杖', '擦脸油', '唇膏', '炉子、挡风板、气罐', '手电']) assert.ok(names(task).includes(name), name);
  assert.equal(M.tally(task).total, picked.reduce((n, t) => n + M.tally(t).total, 0));
  assert.equal(M.tally(task).total, 96);
  assert.equal(M.tally(task).checked, 0);
});
test('组合清单不修改模板或其他任务，勾选状态不继承', () => {
  const first = M.createTask([base, ces], '出差一', '');
  first.groups[0].items[0].checked = true; first.groups[0].items[0].name = '修改后的物品';
  const second = M.createTask([base, ces], '出差二', '');
  assert.notEqual(first.id, second.id);
  assert.notEqual(first.groups[0].items[0].id, second.groups[0].items[0].id);
  assert.equal(second.groups[0].items[0].checked, false);
  assert.notEqual(base.groups[0].items[0].name, '修改后的物品');
  assert.equal(M.tally(first).checked, 1);
});
test('同名去重跨分类生效，必带取并集，备注合并，数值数量取最大不相加', () => {
  const one = custom('one', '手机充电器', '1', '随身携带');
  const two = custom('two', ' 手机充电器 ', '2', '检查电量', true);
  two.groups[0].title = '另一个分类';
  const task = M.createTask([one, two, one], '去重', '');
  assert.equal(M.tally(task).total, 1);
  assert.equal(task.sources.length, 2);
  const item = task.groups[0].items[0];
  assert.equal(item.quantity, '2'); assert.equal(item.required, true);
  assert.equal(item.note, '随身携带\n检查电量');
});
test('非数值数量冲突保留第一项，并将另一个数量放入备注', () => {
  const task = M.createTask([custom('a', '衣服', '1 套'), custom('b', '衣服', '2 套')], '数量', '');
  assert.equal(task.groups[0].items[0].quantity, '1 套');
  assert.equal(task.groups[0].items[0].note, '其他模板数量：2 套');
});
test('继续添加模板保留已有勾选及原任务，不重复添加同一来源', () => {
  const first = M.createTask([base], '本次', '');
  first.groups[0].items[0].checked = true;
  const original = M.clone(first);
  const merged = M.addTemplates(first, [ces]);
  assert.deepEqual(first, original);
  assert.equal(merged.id, first.id);
  assert.equal(merged.groups[0].items[0].checked, true);
  assert.equal(merged.groups[0].items[0].id, first.groups[0].items[0].id);
  assert.equal(M.tally(merged).checked, 1);
  assert.deepEqual(M.addTemplates(merged, [ces]).groups, merged.groups);
});
test('旧清单不要求来源字段，后续添加模板仍保留勾选', () => {
  const old = M.createTask([base], '旧任务', ''); delete old.sources;
  old.groups[0].items[0].checked = true;
  const valid = M.validateState({ version: 1, templates: [], lists: [old] });
  assert.deepEqual(valid.lists[0], old);
  const merged = M.addTemplates(old, [ces]);
  assert.equal(M.tally(merged).checked, 1);
  assert.deepEqual(merged.sources.map(s => s.id), ['ces']);
});
test('保存为模板剔除本次来源、勾选和行程，空模板可生成清单', () => {
  const task = M.createTask([base, hiking], '爬山', '2027-01-01'); task.groups[0].items[0].checked = true;
  const template = M.toTemplate(task, '常用出行');
  assert.equal(template.date, undefined); assert.equal(template.sources, undefined);
  assert.equal(template.groups[0].items[0].checked, undefined);
  assert.equal(M.tally(M.createTask([template], '下一次', '')).checked, 0);
  assert.deepEqual(M.tally(M.createTask([{ id: 'empty', title: '空', description: '', groups: [] }], '空任务', '')), { total: 0, checked: 0, missing: 0 });
});
test('备份往返保留组合来源、勾选与中文备注', () => {
  const task = M.createTask([base, ces], '本次 CES', ''); task.groups[0].items[0].checked = true;
  const state = { version: 1, templates: seeds, lists: [task] };
  assert.deepEqual(M.validateState(JSON.parse(JSON.stringify(state))), state);
});
test('合并超出容量时拒绝，原任务不被修改', () => {
  const task = M.createTask([base], '原任务', ''); const original = M.clone(task);
  const huge = { id: 'huge', title: '大模板', description: '', groups: Array.from({ length: 50 }, (_, i) => ({ id: `g-${i}`, title: `分类-${i}`, items: [{ id: `i-${i}`, name: `物品-${i}`, quantity: '1', required: false, note: '' }] })) };
  assert.throws(() => M.addTemplates(task, [huge])); assert.deepEqual(task, original);
});
test('导入拒绝坏格式、重复 ID 和非布尔勾选，移除未知属性', () => {
  assert.throws(() => M.validateState({ version: 2, templates: [], lists: [] }));
  assert.throws(() => M.validateState({ version: 1, templates: [base, base], lists: [] }));
  const task = M.createTask([base], '测试', ''); task.groups[0].items[0].checked = 'yes';
  assert.throws(() => M.validateState({ version: 1, templates: [], lists: [task] }));
  const template = M.clone(base); template.untrusted = '<script>alert(1)</script>';
  assert.equal(M.validateState({ version: 1, templates: [template], lists: [] }).templates[0].untrusted, undefined);
});
