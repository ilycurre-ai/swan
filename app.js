'use strict';
window.Swan = (() => {
const CFG = window.SWAN || {}, demo = !!CFG.demo, C = window.Core, T = window.Lang, $ = s => document.querySelector(s);
const N = window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins : null;
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const get = (k, d) => { try { return JSON.parse(localStorage[k]) ?? d; } catch { return d; } };
const skin = () => { const v = get('swan-look'); return window.Look(v === 'dark' || v === 'light' ? v : 'auto'); };
skin();
const put = (k, v) => { try { localStorage[k] = JSON.stringify(v); return true; } catch { return false; } };
const sar = n => `<span class="num">${n}</span> ريال`, plain = n => `${n} ريال`;
const pts = n => n === 1 ? 'نقطة وحدة' : n === 2 ? 'نقطتين' : n % 100 > 2 && n % 100 < 11 ? `${n} نقاط` : `${n} نقطة`;
const ICON = {
  home: '<path d="M4 11 12 4l8 7v9h-5v-6H9v6H4z"/>', order: '<path d="M6 8h11l-1.2 12H7.2zM5 8h13M8 5h7M17 11h1.5a2 2 0 0 1 0 5H16.400"/>',
  gift: '<path d="M12 4l2.300 5 5.200.6-3.900 3.600 1.100 5.300L12 15.800 7.300 18.500l1.100-5.300L4.500 9.600 9.700 9z"/>', me: '<circle cx="12" cy="8.500" r="3.700"/><path d="M4.500 20c.8-4 3.700-6 7.500-6s6.700 2 7.500 6"/>',
  back: '<path d="M9 5l7 7-7 7"/>', plus: '<path d="M12 6v12M6 12h12"/>', minus: '<path d="M6 12h12"/>', go: '<path d="M15 5l-7 7 7 7"/>' };
const ico = n => `<svg class="i-${n}" viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;
const HOW = { in: 'من المحل', car: 'لسيارتك', go: 'توصيل' };
const ST = { wait: 'بانتظار الدفع', new: 'وصل طلبك للمحل', make: 'نجهز طلبك', ready: 'طلبك جاهز', road: 'طلبك في الطريق', done: 'تم التسليم', no: 'الطلب ملغي' };
const address = () => T.own(V.shop.addr), map = () => esc(V.shop.map || 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('سوان قهوة ' + V.shop.addr));

const fresh = () => { const id = [...crypto.getRandomValues(new Uint8Array(20))].map(b => b.toString(16).padStart(2, '0')).join(''); put('swan-id', id); return id; };
let uid = get('swan-id') || fresh();
const hold = { down: false };           // no redraw while a finger is on the screen: it would take the button away
let shown = { all: 0, pay: '' };       // what the button said when it was tapped
let L = { cart: [], how: 'in', wait: 0, pay: 'later', f: {}, ...get('swan-cart', {}) }, V = null, P = null, err = null, last = '', late = false, busy = false, off = false;
const keep = () => put('swan-cart', L);

/* ---- where data lives: this browser (trial) or the shop's server ---- */
const DB = 'swan-trial-2';
const trial = { read() { const s = get(DB), n = C.seed(); Object.assign(n.shop, { wallet: true, login: true, apay: true, gpay: true }); if (s?.items) { s.shop = { ...n.shop, ...s.shop, wallet: true, login: true, apay: true, gpay: true }; return s; } n.shop.online = true; return n; }, write(s) { if (!put(DB, s)) { const e = new Error(put('swan-t', 1) ? 'مساحة المتصفح امتلت، احذف صورة وجرب' : 'المتصفح مانع الحفظ، افتح الصفحة من نافذة عادية'); e.user = true; throw e; } } };
async function call(who, a, key) {
  if (demo) {
    const st = trial.read(), now = Date.now(), my = C.who(st, uid); let r;
    const role = route()[0] === 'cashier' ? 'cashier' : 'owner'; let code;
    if (who === 'owner' && !C.may(role, a)) { const e = new Error('هذي لصاحب المحل بس'); e.user = true; throw e; }
    if (a.do === 'cashier') { code = a.off ? '' : 'swan-cashier'; st.cashier = code; }
    else if (who === 'owner') r = a.do === 'look' ? null : C.owner(st, a, now);
    else if (a.do === 'code') { r = C.phone(a.phone); r = null; }
    else if (a.do === 'login') { if (C.digits(a.code) !== '123456') { const e = new Error('الرمز غير صحيح'); e.user = true; throw e; } C.signin(st, uid, C.phone(a.phone), 'a' + uid + now, now); }
    else if (a.do === 'logout') C.signout(st, uid);
    else if (a.do === 'simpay') { const o = st.orders.find(x => x.id === a.id && x.uid === my); if (o) C.paid(st, o, now); r = o; }
    else if (a.do !== 'look' && a.do !== 'check') r = C.customer(st, my, a, now);
    for (const o of st.orders) if (o.refund === 'due') o.refund = 'done';
    if (a.do !== 'look' && a.do !== 'check') trial.write(st);
    return { view: who === 'owner' ? C.board(st, now, role) : C.seen(st, C.who(st, uid)), id: r?.id, code };
  }
  let res, j;
  try { res = await fetch(`${CFG.api || ''}/api/${who}`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (who === 'owner' ? key : uid) }, body: JSON.stringify(T.on() ? { ...a, lang: 'en' } : a), signal: AbortSignal.timeout?.(20000) }); j = await res.json(); }
  catch { const e = new Error('ما فيه اتصال، تأكد من الإنترنت وجرب مرة ثانية'); e.net = true; throw e; }
  if (!res.ok) { const e = new Error(j.error || 'صار خطأ، جرب مرة ثانية'); e.user = true; e.code = res.status; e.sent = j.sent; throw e; }
  return j;
}
const src = u => esc(u.startsWith('/') ? (CFG.api || '') + u : u);
const pic = (i, now) => i.img ? `<img src="${src(i.img)}" alt="" ${now ? 'fetchpriority="low"' : 'loading="lazy"'}>` : `<span class="none">${ico('order')}</span>`;
// An answer to a refresh that began before the customer's own action is old news.
let acts = 0;
async function act(a) { acts++; try { const r = await call('customer', a); take(r.view); return r; } finally { acts++; } }
function take(v) {
  const was = V; V = v; off = false; T.items(V.items);
  if (V.me.tel && !L.tel) { L.tel = 1; keep(); }
  if (L.tel && !V.me.tel) { L = { cart: L.cart.filter(l => !l.g), how: 'in', wait: 0, pay: 'later', f: {} }; keep(); }      // signed out elsewhere: this phone forgets the name and address too
  if (!demo) V.items = V.items.filter(C.sells);
  const mine = L.key && V.orders.find(o => o.key === L.key);         // it did reach the shop, only the answer got lost
  if (mine?.st === 'no' && mine.by === 'time') { delete L.key; delete L.tried; keep(); say('انتهى وقت الدفع، وسلتك باقية. أرسلها من جديد', true); }
  else if (mine) { sent(); if (!busy && route()[0] === 'cart') { say(mine.st === 'wait' ? 'طلبك محفوظ، باقي الدفع' : 'طلبك وصل المحل'); setTimeout(() => go('track-' + mine.id)); } }
  if (was) for (const l of L.cart) { const a = was.items.find(i => i.id === l.id), b = item(l.id); if (a && b?.p && a.p && a.p !== b.p) say(`سعر ${b.n} صار ${plain(b.p)}`, true); }
  if (was) for (const o of V.orders) { const b = was.orders.find(x => x.id === o.id); if (b && b.st !== o.st && ['ready', 'road', 'no'].includes(o.st)) news(o); }
  for (const k of ['name', 'phone', 'pn', 'pl', 'car', 'addr']) if (V.me[k] && L.f[k] === undefined) L.f[k] = V.me[k];
}
function sent() { L.cart = []; delete L.key; delete L.tried; for (const k of ['note', 'lat', 'lng']) delete L.f[k]; keep(); }
function news(o) {
  if (o.st === 'no' && o.by === 'me') return;
  say(`${ST[o.st]}، رقم ${o.id}`); N?.Haptics?.notification?.({ type: 'SUCCESS' }).catch(() => {});
  N?.LocalNotifications?.schedule?.({ notifications: [{ id: o.id, isExactNotification: false, title: T.tr('سوان'), body: T.tr(`${ST[o.st]}، رقم ${o.id}`) }] }).catch(() => {});
}
let looks = 0, shownLook = 0;
async function look() { const seen = acts, n = ++looks; try { const r = await call('customer', { do: route()[0] === 'track' && +route()[1] && (!V || V.orders.find(o => o.id === +route()[1])?.st === 'wait') ? 'check' : 'look', id: +route()[1] || undefined }); if (seen !== acts || n < shownLook) return; shownLook = n; take(r.view); draw(true); } catch (e) { if (e.user && V === null && route()[0] === 'track') return go('home'), look(); off = true; draw(true); if (!V) $('#app').innerHTML = T.html(`<div class="empty"><h1>ما قدرنا نفتح المنيو</h1><p class="soft">${esc(e.message)}</p><button class="btn" data-a="retry">جرب مرة ثانية</button></div>`); } }

/* ---- small helpers ---- */
const route = () => { const h = location.hash.slice(1) || 'home', i = h.indexOf('-'); return i < 0 ? [h] : [h.slice(0, i), h.slice(i + 1)]; };
const staff = () => ['shop', 'cashier'].includes(route()[0]);
const go = h => { if (location.hash === '#' + h) draw(); else location.hash = h; };
function say(t, bad) { const m = $('#msg'); say.at = Date.now(); m.textContent = T.tr(t); m.className = bad ? 'bad' : ''; clearTimeout(say.t); say.t = setTimeout(() => m.textContent = '', bad ? 6000 : 2500); }
function ask(title, text, yes) { const d = $('#ask'); d.querySelector('h2').textContent = T.tr(title); d.querySelector('p').textContent = T.tr(text); d.querySelector('[value=yes]').textContent = T.tr(yes); d.returnValue = ''; d.showModal(); return new Promise(r => { d.onclick = e => { const b = e.target.closest('button'); if (b) d.close(b.value); }; d.onclose = () => r(d.returnValue === 'yes'); }); }
const item = id => V.items.find(i => i.id === id), count = () => L.cart.reduce((a, l) => a + l.q, 0);
const spent = () => L.cart.reduce((a, l) => a + (l.g ? l.r * l.q : 0), 0);
function prune() {
  let why = '';
  L.cart = L.cart.filter(l => { const i = item(l.id); if (!C.sells(i)) why = 'شلنا من سلتك صنف ما عاد يتوفر'; else if (l.g && (!(i.r > 0) || l.r !== i.r)) why = i.r > 0 ? `نقاط مكافأة ${i.n} تغيرت، أضفها من جديد` : `${i.n} ما عاد ضمن المكافآت`; else if (!C.choose(i, l.o)) why = `خيارات ${i.n} تغيرت، اختره من جديد`; else return true; });
  while (spent() > V.me.pts) { L.cart.splice(L.cart.findIndex(l => l.g), 1); why = 'شلنا المكافأة من سلتك، نقاطك ما تكفيها'; }
  if (why) { keep(); say(why, true); }
}
function total() { if (!L.cart.length) return { sum: 0, fee: 0, all: 0, earn: 0, lines: [] }; const c = C.price(V, L.cart), fee = L.how === 'go' ? V.shop.fee : 0; return { ...c, fee, all: C.money(c.sum + fee) }; }
function add(id, q, o, g) { const s = JSON.stringify([id, o, !!g]), l = L.cart.find(l => JSON.stringify([l.id, l.o, !!l.g]) === s); if (l) l.q = Math.min(20, l.q + q); else L.cart.push({ id, q, o, g: !!g, ...(g && { r: item(id).r }) }); keep(); N?.Haptics?.impact?.({ style: 'LIGHT' }).catch(() => {}); }
const def = i => C.options(i.o).map(g => g.c[0].n);
const shut = () => V.shop.open ? '' : `<p class="warn"><b>المحل مقفل الحين.</b> ${T.own(V.shop.hours)}</p>`;

/* ---- screens ---- */
const top = (t, to) => `<div class="top"><a class="back" href="#${to}" aria-label="رجوع">${ico('back')}</a><h1>${t}</h1></div>`;
const tile = (i, now) => `<div class="item"><a href="#item-${esc(i.id)}"><span class="pic" data-pic="${esc(i.id)}">${pic(i, now)}</span><span class="n">${esc(i.n)}</span><span class="p">${i.p ? sar(i.p) : 'السعر ينضاف قريب'}</span></a>${i.p ? `<button class="plus" data-a="quick" data-id="${esc(i.id)}" aria-label="أضف ${esc(i.n)}">${ico('plus')}</button>` : ''}</div>`;
const cats = () => [...new Set(V.items.map(i => i.c))];
const gifts = () => V.items.filter(i => C.sells(i) && i.r > 0).sort((a, b) => a.r - b.r);
function progress() {
  const p = V.me.pts, n = gifts().find(i => i.r > p), any = gifts().find(i => i.r <= p);
  return `<b class="num">${p}</b> ${p % 100 > 2 && p % 100 < 11 ? 'نقاط' : 'نقطة'}<div class="track"><i style="width:${n ? Math.round(p / n.r * 100) : 100}%"></i></div><span class="sm soft">${any ? 'عندك مكافأة جاهزة' : n ? `باقي ${pts(n.r - p)} على ${esc(n.n)} مجاناً` : 'اجمع نقاط مع كل طلب'}</span>`;
}
const how = () => `<div class="seg" role="group" aria-label="طريقة الاستلام">${Object.keys(HOW).filter(h => h !== 'go' || V.shop.delivery).map(h => `<button data-a="how" data-v="${h}" aria-pressed="${L.how === h}">${HOW[h]}</button>`).join('')}</div>`;
const order = id => V.orders.find(o => o.id === +id), HAS = navigator.userAgent;
// Ways to pay now, by what this phone has. All of them finish on the payment company's page.
const ways = () => !V.shop.online ? [] : [V.shop.apay && (/iPhone|iPad/.test(HAS) || /Mac/.test(HAS) && window.ApplePaySession) && { k: 'apple', n: 'Apple Pay', d: 'تأكد ببصمتك أو وجهك' }, V.shop.gpay && /Android/.test(HAS) && { k: 'google', n: 'Google Pay', d: 'ببطاقتك المحفوظة في جوالك' }, { k: 'online', n: 'مدى أو بطاقة', d: 'مدى، فيزا، ماستركارد' }].filter(Boolean);
const way = () => ways().find(w => w.k === L.pay) || ways()[0];
const pick = (k, n, d, on, x = '') => `<label class="pick"><input type="radio" name="pay" id="pay-${k}" data-p="${k}" ${x} ${on ? 'checked' : ''}><span>${n}<small>${d}</small></span></label>`;
const purse = () => V.shop.wallet || V.me.bal > 0;
// How this total will really be paid. '' = the choice no longer works, and the customer has to pick again.
const pay = all => !all || L.pay === 'later' ? 'later' : L.pay === 'wallet' && purse() && V.me.bal >= all ? 'wallet' : ways().some(w => w.k === L.pay) ? 'online' : '';
let amt = 50, otp = null, after = 'me';
const live = () => V.orders.filter(C.live);
const S = {
  home() {
    const h = new Date().getHours(), n = (V.me.name || '').split(' ')[0], past = V.orders.find(o => o.st === 'done' && o.how !== 'top');
    return `<div class="row"><img class="brand" src="img/logo.png" alt="سوان"><span class="status ${V.shop.open ? '' : 'off'}" style="margin-inline-start:auto">${V.shop.open ? 'مفتوح الحين' : 'مقفل الحين'}</span>${T.button('data-a')}</div>
    <h1 style="margin-top:18px">${h >= 4 && h < 12 ? 'صباح الخير' : 'مساء الخير'}${n ? ' يا ' + esc(n) : ''}</h1>
    ${live().map(o => `<a class="now" href="#track-${o.id}"><div class="row"><h2>${ST[o.st]}</h2>${ico('go')}</div><span class="sm soft">${o.how === 'top' ? 'شحن المحفظة ' + plain(o.total) : `طلب رقم ${o.id}، ${HOW[o.how]}`}</span></a>`).join('')}
    ${purse() ? `<a class="purse" href="#wallet"><span>محفظتك</span><b>${sar(V.me.bal || 0)}</b>${ico('go')}</a>` : ''}<a class="pts" href="#rewards">${progress()}</a>
    <a class="hero" href="#order"><img src="${src(V.shop.hero)}" alt=""><div><h2>${T.own(V.shop.title)}</h2><p>${T.own(V.shop.sub)}</p><span class="btn">اطلب الآن</span></div></a>
    ${past ? `<section><h2>اطلبها مرة ثانية</h2><div class="row"><span>${esc(past.lines.map(l => l.n).join('، '))}</span><button class="btn small" data-a="again" data-id="${past.id}">أعد الطلب</button></div></section>` : ''}
    ${cats().slice(0, 4).map(c => `<section><h2>${esc(c)}</h2><div class="scroll">${V.items.filter(i => i.c === c).sort((a, b) => !!b.p - !!a.p).map(i => tile(i, true)).join('')}</div></section>`).join('')}
    <section class="place"><img src="${src(V.shop.photo)}" alt="واجهة المحل" loading="lazy"><h2>سوان</h2><p class="soft">${address()}</p>${V.shop.hours ? `<p class="soft">${T.own(V.shop.hours)}</p>` : ''}<a class="link" href="${map()}" target="_blank" rel="noopener">الاتجاهات</a></section>`;
  },
  order() {
    return `<h1 style="margin-bottom:16px">وش مشتهي؟</h1>${shut()}${how()}<div class="cats" role="group" aria-label="أقسام المنيو">${cats().map((c, k) => `<button data-a="cat" data-v="${k}" ${k ? '' : 'aria-current="true"'}>${esc(c)}</button>`).join('')}</div>
    ${cats().map((c, k) => `<section data-cat="${k}" style="margin-top:24px"><h2>${esc(c)}</h2><div class="grid">${V.items.filter(i => i.c === c).sort((a, b) => !!b.p - !!a.p).map(i => tile(i)).join('')}</div></section>`).join('')}`;
  },
  gift: id => S.item(id, true),
  item(id, g) {
    const i = item(id); if (!i || g && !(i.r > 0 && C.sells(i))) return `${top('المنيو', 'order')}<div class="empty"><h2>الصنف غير متوفر الحين</h2></div>`;
    if (P?.id !== id || !C.choose(i, P.o)) { if (P?.id === id) say(`خيارات ${i.n} تغيرت، راجع اختيارك`, true); P = { id, q: 1, o: def(i) }; }
    return `<a class="back float" href="#${g ? 'rewards' : 'order'}" aria-label="رجوع" data-a="back">${ico('back')}</a><div class="big">${pic(i)}</div><div class="row"><h1>${esc(i.n)}</h1><b style="white-space:nowrap;flex:none">${g ? pts(i.r) : i.p ? sar(i.p) : ''}</b></div>${shut()}<p class="soft">${T.own(i.d)}</p>${i.x && i.p && !g ? `<p class="sm" style="margin-top:8px">تكسب ${pts(i.x)}</p>` : ''}
    ${C.options(i.o).map((g, k) => `<fieldset><legend>${esc(g.n)}</legend><div class="pills">${g.c.map((c, j) => `<label><input type="radio" name="o${k}" id="o${k}-${j}" data-o="${k}" value="${j}" ${P.o[k] === c.n ? 'checked' : ''}><span>${esc(c.n)}${c.p ? ` (${plain(c.p)} زيادة)` : ''}</span></label>`).join('')}</div></fieldset>`).join('')}
    ${i.p && !g ? `<div class="row" style="margin-top:26px"><b>الكمية</b><div class="qty"><button data-a="pq" data-v="-1" aria-label="أقل">${ico('minus')}</button><b class="num">${P.q}</b><button data-a="pq" data-v="1" aria-label="أكثر">${ico('plus')}</button></div></div>` : ''}`;
  },
  cart() {
    if (!L.cart.length) return `${top('سلتك', 'order')}<div class="empty"><h2>سلتك فاضية</h2><a class="btn" href="#order">افتح المنيو</a></div>`;
    const t = total(), f = L.f, F = (k, l, x = '') => `<label class="f"><span>${l}</span><input id="f-${k}" data-f="${k}" value="${esc(f[k])}" ${x} ${err?.k === k ? 'aria-invalid="true" aria-describedby="fe"' : ''}></label>${err?.k === k ? `<p class="err" id="fe" role="alert">${esc(err.t)}</p>` : ''}`;
    return `${top('سلتك', 'order')}${t.lines.map((l, k) => `<div class="line"><span class="pic">${pic(item(l.id))}</span><div><h3>${esc(l.n)}</h3><span class="sm soft">${l.g ? `مكافأة بـ ${pts(item(l.id).r)}` : ''}${l.g && l.o.length ? '، ' : ''}${esc(l.o.join('، '))}</span><div class="sm">${l.g && !l.each ? 'مجاناً' : plain(C.money(l.each * l.q))}</div></div><div class="qty"><button data-a="cq" data-k="${k}" data-v="-1" aria-label="${l.q > 1 ? 'أقل' : 'احذف'} ${esc(l.n)}">${ico('minus')}</button><b class="num">${l.q}</b><button data-a="cq" data-k="${k}" data-v="1" aria-label="أكثر ${esc(l.n)}">${ico('plus')}</button></div></div>`).join('')}
    <a class="link" href="#order">أضف صنف ثاني</a>
    <section><h2>كيف تستلم؟</h2>${how()}${L.how === 'in' ? `<p class="soft" style="margin-top:12px">${address()}</p>` : ''}
    ${L.how === 'car' ? `<p class="soft" style="margin-top:12px">نطلعه لسيارتك عند المحل. إذا وصلت اضغط «وصلت» من صفحة الطلب.</p><div class="two">${F('pn', 'أرقام اللوحة', 'inputmode="numeric" maxlength="6" placeholder="1234"')}${F('pl', 'حروف اللوحة', 'maxlength="8" placeholder="ا ب د" autocapitalize="characters"')}</div>${F('car', 'السيارة ولونها', 'maxlength="40" placeholder="كامري بيضاء"')}` : ''}
    ${L.how === 'go' ? `<label class="f"><span>العنوان</span><textarea id="f-addr" data-f="addr" maxlength="200" placeholder="الحي والشارع ووصف البيت" ${err?.k === 'addr' ? 'aria-invalid="true" aria-describedby="fe"' : ''}>${esc(f.addr)}</textarea></label>${err?.k === 'addr' ? `<p class="err" id="fe" role="alert">${esc(err.t)}</p>` : ''}${N && !N.Geolocation ? '' : `<button class="link" data-a="loc">${f.lat != null ? 'الموقع مرفق، حدّثه' : 'أرفق موقعي الحالي'}</button>`}${f.lat != null ? ' <button class="link" data-a="noloc" style="margin-inline-start:16px">شيل الموقع</button>' : ''}<p class="sm soft">التوصيل داخل طريف، رسومه ${plain(V.shop.fee)}${V.shop.min ? ` وأقل طلب ${plain(V.shop.min)}` : ''}.</p>` : ''}</section>
    <section><h2>متى تبيه؟</h2><div class="pills">${C.WHEN.map(w => `<label><input type="radio" name="wait" id="w${w}" data-w="${w}" ${L.wait === w ? 'checked' : ''}><span>${w ? `بعد ${w} دقيقة` : 'أول ما يجهز'}</span></label>`).join('')}</div></section>
    <section><h2>بياناتك</h2>${F('name', 'الاسم', 'autocomplete="name" maxlength="40"')}${F('phone', 'رقم الجوال', 'type="tel" inputmode="tel" autocomplete="tel" dir="ltr" style="text-align:right" placeholder="05xxxxxxxx" maxlength="20"')}<label class="f"><span>ملاحظة للمحل (اختياري)</span><input id="f-note" data-f="note" value="${esc(f.note)}" maxlength="200"></label></section>
    ${t.all ? `<section><h2>الدفع</h2>${ways().map(w => pick(w.k, w.n, w.d, pay(t.all) === 'online' && way().k === w.k)).join('')}${purse() ? `<div class="row">${pick('wallet', 'المحفظة', `رصيدك ${plain(V.me.bal || 0)}${V.me.bal >= t.all ? '' : '، ما يكفي'}`, pay(t.all) === 'wallet', V.me.bal >= t.all ? '' : 'disabled')}${V.shop.wallet && V.shop.online && !(V.me.bal >= t.all) ? '<a class="link" href="#wallet">اشحنها</a>' : ''}</div>` : ''}${pick('later', 'الدفع عند الاستلام', 'كاش أو شبكة', pay(t.all) === 'later')}</section>` : ''}
    <section class="sum"><div><span>الأصناف</span><span>${sar(t.sum)}</span></div>${t.fee || L.how === 'go' ? `<div><span>التوصيل</span><span>${sar(t.fee)}</span></div>` : ''}<div class="all"><span>المجموع</span><span>${sar(t.all)}</span></div>${t.earn ? `<p class="sm soft">تكسب ${pts(t.earn)} بعد الاستلام</p>` : ''}</section>`;
  },
  wallet() {
    const h = V.orders.filter(o => o.paid && (o.how === 'top' && o.st === 'done' || o.pay === 'wallet'));
    return `${top('محفظتك', 'me')}<div class="purse full"><span>رصيدك</span><b>${sar(V.me.bal || 0)}</b></div><p class="soft" style="margin-top:12px">اشحنها مرة وادفع منها طلباتك بضغطة. الرصيد تصرفه عندنا بس، وما ينسحب نقد.</p>
    ${V.shop.wallet && V.shop.online && !V.me.tel ? '<p class="warn">سجل دخولك برقم جوالك قبل تشحن، عشان يبقى رصيدك لك لو غيرت جوالك.</p><button class="btn" style="margin-top:16px" data-a="tologin">سجل دخولك</button>' : V.shop.wallet && V.shop.online ? `<section><h2>اشحن</h2><div class="pills">${C.TOPS.map(n => `<label><input type="radio" name="amt" id="amt${n}" data-amt="${n}" ${amt === n ? 'checked' : ''}><span>${plain(n)}</span></label>`).join('')}</div><div style="margin-top:16px">${ways().map(w => pick(w.k, w.n, w.d, way().k === w.k)).join('')}</div><button class="btn" style="margin-top:20px" data-a="topup">اشحن ${plain(amt)}</button></section>` : '<p class="warn">الشحن متوقف الحين، ورصيدك تقدر تدفع منه.</p>'}
    ${V.orders.some(o => o.how === 'top' && o.st === 'wait') ? `<section class="list"><h2>شحن ما اكتمل</h2>${V.orders.filter(o => o.how === 'top' && o.st === 'wait').map(o => `<a href="#track-${o.id}"><span>${plain(o.total)}، بانتظار الدفع</span>${ico('go')}</a>`).join('')}</section>` : ''}
    ${h.length ? `<section class="list"><h2>الحركات</h2>${h.map(o => { const plus = o.how === 'top' || o.st === 'no'; return `<a href="#track-${o.id}"><span>${o.how === 'top' ? 'شحن' : o.st === 'no' ? `طلب ${o.id} ملغي ورجع مبلغه` : `طلب رقم ${o.id}`}</span><span dir="ltr" class="num">${o.how !== 'top' && o.st === 'no' ? '0' : (plus ? '+' : '-') + o.total}</span></a>`; }).join('')}</section>` : ''}`;
  },
  pay(id) {
    const o = V.orders.find(o => o.id === +id); if (!demo || !o || o.st !== 'wait') return S.track(id);
    return `${top('الدفع', 'track-' + id)}<h2>${sar(o.total)}</h2><p style="margin:12px 0 24px">هذي نسخة تجربة وما تسحب أي مبلغ. في النسخة الفعلية تفتح هنا صفحة الدفع الرسمية، والمبلغ يروح لحساب المحل.</p><button class="btn" data-a="simpay" data-id="${o.id}">جرب الدفع بـ ${way().k === 'online' ? 'البطاقة' : way().n}</button><button class="btn ghost" style="margin-top:12px" data-a="cancel" data-id="${o.id}">${o.how === 'top' ? 'ألغ الشحن' : 'ألغ الطلب'}</button>`;
  },
  track(id) {
    const o = V.orders.find(o => o.id === +id); if (!o) return `${top('الطلب', 'me')}<div class="empty"><h2>الطلب غير موجود</h2></div>`;
    if (o.how === 'top') return `${top('شحن المحفظة', 'wallet')}<h2 style="font-size:24px">${o.st === 'done' ? 'انشحنت محفظتك' : o.st === 'wait' ? 'بانتظار الدفع' : 'ما اكتمل الشحن'}</h2><p style="margin:8px 0 20px">${plain(o.total)}${o.refund ? o.refund === 'done' ? '، رجعت لبطاقتك' : '، ترجع لبطاقتك' : ''}</p>${o.st === 'wait' && o.again ? '<p class="soft" style="margin-bottom:18px">ما مشت عملية الدفع. جرب مرة ثانية أو ببطاقة غيرها.</p>' : ''}${o.st === 'wait' ? `<button class="btn" data-a="topay" data-id="${o.id}">ادفع ${plain(o.total)}</button><button class="link" data-a="cancel" data-id="${o.id}">ألغ الشحن</button>` : `<a class="btn" href="#wallet">رصيدك ${plain(V.me.bal || 0)}</a>`}`;
    const f = C.FLOW[o.how], at = f.indexOf(o.st), names = { new: 'وصل المحل', make: 'يتجهز', ready: 'جاهز للاستلام', road: 'في الطريق لك', done: 'تم التسليم' };
    return `${top('طلب رقم ' + o.id, 'home')}<h2 style="font-size:24px">${ST[o.st]}</h2>
    ${o.st === 'no' ? `<p class="soft">${o.by === 'shop' ? 'المحل اعتذر عن الطلب.' : o.by === 'time' ? 'انتهى وقت الدفع.' : 'ألغيت الطلب.'}${o.refund === 'done' ? ` رجعنا المبلغ ${o.pay === 'wallet' ? 'لمحفظتك' : 'لبطاقتك'}.` : o.refund ? ' المبلغ يرجع لبطاقتك.' : ''}${o.cost ? ' ورجعت نقاطك.' : ''}</p>`
    : o.st === 'wait' ? `<p class="soft" style="margin-bottom:18px">${o.again ? 'ما مشت عملية الدفع. جرب مرة ثانية أو ببطاقة غيرها.' : 'يوصل طلبك للمحل بعد الدفع.'}</p><button class="btn" data-a="topay" data-id="${o.id}">ادفع ${plain(o.total)}</button>`
    : `<ol class="steps">${f.map((s, k) => `<li class="${k <= at ? 'was' : ''} ${k === at ? 'is' : ''}" ${k === at ? 'aria-current="step"' : ''}>${names[s]}</li>`).join('')}</ol>`}
    ${o.how === 'car' && C.live(o) && o.st !== 'wait' ? o.here ? '<p class="warn"><b>المحل عرف إنك وصلت.</b> خلك في سيارتك.</p>' : `<button class="btn" data-a="arrive" data-id="${o.id}">وصلت</button><p class="sm soft" style="margin-top:8px">اضغطها إذا وقفت عند المحل.</p>` : ''}
    <section><h2>${o.how === 'go' ? 'توصيل' : o.how === 'car' ? 'استلام من السيارة' : 'استلام من المحل'}</h2>${o.how === 'go' ? `<p>${T.raw(o.addr)}</p>` : `<p>${address()}</p><a class="link" href="${map()}" target="_blank" rel="noopener">الاتجاهات</a>`}${o.plate ? `<p>${T.raw(o.car)}، لوحة ${esc(T.on() ? C.platin(o.plate) : o.plate)}</p>` : ''}${o.wait ? `<p>بعد ${o.wait} دقيقة من وقت الطلب</p>` : ''}</section>
    <section class="sum">${o.lines.map(l => `<div><span>${l.q} × <bdi>${esc(l.n)}</bdi>${l.o.length ? `<br><span class="sm soft">${esc(l.o.join('، '))}</span>` : ''}</span><span>${l.g && !l.each ? 'مكافأة' : sar(C.money(l.each * l.q))}</span></div>`).join('')}${o.how === 'go' ? `<div><span>التوصيل</span><span>${sar(o.fee)}</span></div>` : ''}<div class="all"><span>المجموع</span><span>${sar(o.total)}</span></div><p class="sm soft">${o.pay === 'wallet' ? 'مدفوع من المحفظة' : o.paid ? 'مدفوع بالبطاقة' : o.pay === 'online' ? 'الدفع بالبطاقة' : 'الدفع عند الاستلام'}</p></section>
    ${V.shop.phone && C.live(o) ? `<a class="link" href="tel:${V.shop.phone}">اتصل بالمحل <span dir="ltr">&nbsp;${V.shop.phone}</span></a><br>` : ''}
    ${['wait', 'new'].includes(o.st) ? `<button class="link" data-a="cancel" data-id="${o.id}">ألغ الطلب</button>` : ''}`;
  },
  rewards() {
    const free = V.me.pts - spent();
    return `<h1>مكافآتك</h1><div class="pts">${progress()}</div><section><h2>استبدل نقاطك</h2>${gifts().map(i => `<div class="line"><span class="pic" data-pic="${esc(i.id)}">${pic(i)}</span><div><h3>${esc(i.n)}</h3><span class="sm soft">${pts(i.r)}</span></div>${free >= i.r ? `<button class="btn small" data-a="gift" data-id="${esc(i.id)}">أضفها</button>` : `<span class="sm soft">باقي ${i.r - free}</span>`}</div>`).join('') || '<p class="soft">ما فيه مكافآت حالياً.</p>'}</section>
    <section><h2>كيف تكسب؟</h2><p class="soft">لكل صنف نقاط مكتوبة في صفحته، وتنضاف لك بعد ما تستلم طلبك. النقاط لطلباتك هنا بس، وما لها قيمة نقدية.</p></section>`;
  },
  login() {
    const bad = err ? `<p class="err" id="fe" role="alert">${esc(err.t)}</p>` : '', inv = err ? 'aria-invalid="true" aria-describedby="fe"' : '';
    if (!V.shop.login || V.me.tel) return S.me();
    if (!otp) return `${top('تسجيل الدخول', 'me')}<p class="soft">نرسل لك رمز برسالة نصية، وما تحتاج كلمة مرور.</p><label class="f"><span>رقم الجوال</span><input id="f-phone" data-f="phone" value="${esc(L.f.phone)}" type="tel" inputmode="tel" autocomplete="tel" dir="ltr" style="text-align:right" placeholder="05xxxxxxxx" maxlength="20" data-enter="code" ${inv}></label>${bad}<button class="btn" style="margin-top:20px" data-a="code">أرسل الرمز</button>`;
    return `${top('اكتب الرمز', 'me')}<p class="soft">أرسلنا رمز من 6 أرقام إلى <bdi dir="ltr">${esc(otp.tel)}</bdi>.</p>${demo ? '<p class="warn">نسخة تجربة وما ترسل رسائل. الرمز <b dir="ltr">123456</b></p>' : ''}<label class="f"><span>الرمز</span><input id="otp" value="${esc(otp.v)}" inputmode="numeric" autocomplete="one-time-code" dir="ltr" style="text-align:center;font-size:24px;letter-spacing:.3em" maxlength="12" data-enter="login" ${inv}></label>${bad}<button class="btn" style="margin-top:20px" data-a="login">دخول</button><button class="link" data-a="code">أرسل رمز ثاني</button> <button class="link" style="margin-inline-start:16px" data-a="retel">غيّر الرقم</button>`;
  },
  me() {
    const tel = V.me.tel, phone = tel ? `<p style="margin-top:16px">رقمك <bdi dir="ltr">${esc(tel)}</bdi> <button class="link" style="margin-inline-start:12px" data-a="logout">تسجيل الخروج</button></p>` : '';
    return `<h1>حسابي</h1>${!tel && V.shop.login ? `<div class="warn"><b>سجل دخولك برقم جوالك</b><p>تبقى طلباتك ونقاطك${purse() ? ' ورصيدك' : ''} لك، حتى لو غيرت جوالك.</p><button class="btn" style="margin-top:12px" data-a="tologin">سجل دخولك</button></div>` : ''}${phone}<section style="margin-top:12px"><label class="f"><span>الاسم</span><input id="f-name" data-f="name" value="${esc(L.f.name)}" autocomplete="name" maxlength="40"></label>${err?.k === 'name' ? `<p class="err" role="alert">${esc(err.t)}</p>` : ''}${tel ? '' : `<label class="f"><span>رقم الجوال</span><input id="f-phone" data-f="phone" value="${esc(L.f.phone)}" type="tel" autocomplete="tel" dir="ltr" style="text-align:right" placeholder="05xxxxxxxx" maxlength="20"></label>${err?.k === 'phone' ? `<p class="err" role="alert">${esc(err.t)}</p>` : ''}`}<button class="btn" style="margin-top:18px" data-a="profile">احفظ</button></section>
    ${purse() ? `<a class="purse" href="#wallet"><span>محفظتك</span><b>${sar(V.me.bal || 0)}</b>${ico('go')}</a>` : ''}<section><h2>طلباتك</h2>${V.orders.some(o => o.how !== 'top') ? `<div class="list">${V.orders.filter(o => o.how !== 'top').map(o => `<a href="#track-${o.id}"><span>${esc(o.lines.map(l => l.n).join('، '))}<br><span class="sm soft">رقم ${o.id}، ${new Date(o.at).toLocaleDateString(T.date(), { day: 'numeric', month: 'long' })}، ${ST[o.st]}</span></span><span style="white-space:nowrap">${sar(o.total)}</span></a>`).join('')}</div>` : '<p class="soft">أول طلب لك بيظهر هنا.</p>'}</section>
    <section class="list"><h2>المساعدة</h2><div class="row"><span>اللغة</span>${T.button('data-a')}</div><div role="group" aria-label="المظهر"><span>المظهر</span><div class="seg looks">${[['auto', 'حسب الجوال'], ['light', 'فاتح'], ['dark', 'ليلي']].map(([k, n]) => `<button data-a="look" data-v="${k}" aria-pressed="${window.Look() === k}">${n}</button>`).join('')}</div></div>${V.shop.phone ? `<a href="tel:${V.shop.phone}"><span>اتصل بالمحل</span><span dir="ltr">${V.shop.phone}</span></a>` : ''}<a href="${map()}" target="_blank" rel="noopener"><span>موقع المحل</span><span class="sm soft">${address()}</span></a><a href="#privacy"><span>سياسة الخصوصية</span>${ico('go')}</a><button data-a="forget"><span style="color:var(--bad)">احذف حسابي وبياناتي</span></button></section>`;
  },
  privacy() {
    return `${top('سياسة الخصوصية', 'me')}<div class="text"><p>نطلب منك اللي نحتاجه لتجهيز طلبك وبس.</p><h2>وش نحفظ؟</h2><p>اسمك وجوالك وطلباتك وأوقاتها وملاحظاتك عليها ونقاطك ورصيد محفظتك. ورقم لوحتك ونوع سيارتك إذا طلبت لسيارتك، وعنوانك وموقعك إذا أرفقته مع طلب توصيل. ورمز عشوائي يربط جهازك بحسابك. وإذا سجلت دخولك، نرسل لك رمز التحقق عن طريق شركة رسائل نصية، وما نعطيها إلا رقمك ونص الرسالة.</p><h2>ليش؟</h2><p>عشان نجهز الطلب ونسلمه لك ونحسب نقاطك ونتصل فيك إذا احتجنا. ما نبيع بياناتك وما نستخدمها للإعلانات.</p><h2>الدفع</h2><p>إذا دفعت بالبطاقة، تكتب بياناتها في صفحة شركة الدفع تاب، وما توصلنا ولا نحفظها. نرسل لتاب رقم الطلب والمبلغ واسمك ورقم جوالك، ونحفظ رقم عملية الدفع عشان نقدر نرجع لك المبلغ.</p><h2>الحذف</h2><p>تحذف حسابك من صفحة «حسابي» في أي وقت. نمسح رمز جهازك واسمك وجوالك وعنوانك وموقعك وسيارتك ولوحتها وملاحظاتك ونقاطك ورصيدك على طول. وتبقى أصناف الطلبات ومبالغها وأوقاتها ورقم عملية الدفع للحسابات، بدون بياناتك الشخصية.</p><h2>تواصل معنا</h2><p>${address()}${V.shop.phone ? `، <a href="tel:${V.shop.phone}" dir="ltr">${V.shop.phone}</a>` : ''}</p></div>`;
  }
};
function bar() {
  const [r, id] = route(); let h = '', low = false;
  if (r === 'item' || r === 'gift') { const i = item(id), g = r === 'gift'; low = true; if (i && P && !(g && !(i.r > 0 && C.sells(i)))) { const x = i.p ? C.price(V, [{ id, q: P.q, o: P.o, g }]) : 0; h = x ? `<button class="btn" data-a="add"><span>${g ? 'أضف المكافأة' : 'أضف للسلة'}</span><span>${g && !x.sum ? 'مجاناً' : plain(x.sum)}</span></button>` : '<button class="btn mid" disabled>ما ينطلب قبل يحدد المحل سعره</button>'; } }
  else if (r === 'cart' && L.cart.length) { const t = total(); low = true; const how = pay(t.all); shown = { all: t.all, pay: how }; h = `${err && !err.k ? `<p class="err" role="alert">${esc(err.t)}</p>` : ''}<button class="btn" data-a="send" ${busy || !V.shop.open || !how ? 'disabled' : ''}><span>${!V.shop.open ? 'المحل مقفل الحين' : busy ? 'نرسل طلبك' : !how ? 'اختر طريقة الدفع' : how === 'wallet' ? 'ادفع من المحفظة' : how === 'online' ? L.pay === 'online' ? 'ادفع بالبطاقة' : 'ادفع بـ ' + way().n : 'أرسل الطلب'}</span><span>${plain(t.all)}</span></button>`; }
  else if (['home', 'order', 'rewards'].includes(r) && L.cart.length) h = `<a class="btn" href="#cart"><span>سلتك (${count()})</span><span>${plain(total().sum)}</span></a>`;
  $('#bar').className = low ? 'low' : ''; h = T.html(h); if ($('#bar').innerHTML !== h) $('#bar').innerHTML = h;
}
function tabs() {
  const r = route()[0], hide = ['item', 'gift', 'cart', 'shop', 'cashier', 'pay'].includes(r); $('#tabs').hidden = hide;
  const cur = { track: 'home', privacy: 'me', wallet: 'me', login: 'me' }[r] || r;
  $('#tabs').innerHTML = T.html([['home', 'الرئيسية', 'home'], ['order', 'اطلب', 'order'], ['rewards', 'المكافآت', 'gift'], ['me', 'حسابي', 'me']].map(([h, n, i]) => `<a href="#${h}" ${cur === h ? 'aria-current="page"' : ''}>${ico(i)}${n}</a>`).join(''));
}
function draw(quiet) {
  if (quiet && page(route()) !== page(was)) return;                        // the page change about to run draws this too
  if (quiet && flow.fly) { flow.late = true; return; }          // a photo is on its way to its place: drawn when it lands
  if (flow.fly) flow.end();
  const [r, id] = route(), m = $('#app');
  T.page(); $('#off').hidden = !off || !V || staff();
  if (demo) { const h = T.html(`<div><span>نسخة تجربة</span><span class="seg"><button data-a="to" data-v="home" aria-pressed="${!staff()}">الزبون</button><button data-a="to" data-v="cashier" aria-pressed="${r === 'cashier'}">الكاشير</button><button data-a="to" data-v="shop" aria-pressed="${r === 'shop'}">المالك</button></span></div>`); if ($('#trial').innerHTML !== h) $('#trial').innerHTML = h; }
  tabs(); m.classList.toggle('wide', staff());
  if (staff() && window.Shop) { $('#bar').innerHTML = ''; $('#bar').className = ''; last = ''; document.title = T.tr('سوان'); return window.Shop.draw(id, quiet); }
  if (!V) return;
  if (quiet && (hold.down || hold.touch || hold.row || /INPUT|TEXTAREA/.test(document.activeElement?.tagName) && document.activeElement.type !== 'radio')) { late = true; return; }
  prune(); if (!V.shop.delivery && L.how === 'go') L.how = 'in';
  const h = T.html((S[r] || S.home)(id)), key = r + '-' + id;
  if (h !== last || !m.firstChild) {
    const f = document.activeElement?.id, c = m.contains(document.activeElement) && document.activeElement.dataset?.a ? { ...document.activeElement.dataset } : null, y = scrollY, sx = [...m.querySelectorAll('.scroll')].map(e => e.scrollLeft);
    m.innerHTML = h; last = h;
    if (draw.key === key) {
      scrollTo({ top: y, behavior: 'instant' }); m.querySelectorAll('.scroll').forEach((e, i) => e.scrollLeft = sx[i] || 0);
      (f && m.querySelector('#' + CSS.escape(f)) || c && [...m.querySelectorAll('[data-a]')].find(e => Object.keys(c).every(k => e.dataset[k] === c[k])) || (f || c) && m)?.focus({ preventScroll: true });
    }
  }
  bar(); spy();
  if (draw.key !== key) { draw.at = Date.now(); if (Date.now() - (say.at || 0) > 300) $('#msg').textContent = ''; const t = m.querySelector('h1'); document.title = r === 'home' || !t ? T.tr('سوان') : t.textContent + (T.on() ? ', Swan' : '، سوان'); const first = draw.key === undefined; draw.key = key; scrollTo({ top: draw.y || 0, behavior: 'instant' }); if (!first) m.focus({ preventScroll: true }); }
}
// Moving between pages: deeper pages slide in, going back slides out, a product's photo grows out of its circle, tabs fade.
const DEEP = { item: 1, gift: 1, wallet: 1, privacy: 1, cart: 2, login: 3, pay: 4, track: 5 }, calm = matchMedia('(prefers-reduced-motion:reduce)'), page = r => r.join('-'), spot = {}, from = {};
// The old page is lifted out as it is and moves over (or under) the new one. The browser's own page transitions are not used: iPhones go blank for a moment first.
const EASE = 'cubic-bezier(.32,.72,0,1)';
function flow(kind, run, id) {
  flow.end?.(); if (calm.matches || document.hidden || !document.body.animate) return run();
  const app = $('#app'), at = app.getBoundingClientRect(), rows = [...app.querySelectorAll('.scroll, .cats')].map(e => [e, e.scrollLeft]), side = document.documentElement.dir === 'rtl' ? -100 : 100;
  const photo = big => { const e = id && (big ? app.querySelector('.big') : [...app.querySelectorAll('[data-pic]')].find(e => e.dataset.pic === id && seen(e.getBoundingClientRect()))), p = e?.firstElementChild, r = (big ? p : e)?.getBoundingClientRect(); return r && seen(r) ? { e, p, x: r.x + r.width / 2, y: r.y + r.height / 2, d: Math.min(r.width, r.height) } : null; }, seen = b => b.bottom > 0 && b.top < innerHeight && b.right > 0 && b.left < innerWidth;
  const a = photo(kind === 'close'), old = document.createElement('div'), leaf = app.cloneNode(false); let fly, b;
  old.className = 'old'; old.inert = true; leaf.removeAttribute('id'); leaf.style.cssText = `position:absolute;margin:0;top:${at.top}px;left:${at.left}px;width:${at.width}px`; leaf.append(...app.childNodes); old.append(leaf); document.body.append(old); rows.forEach(([e, x]) => { e.scrollLeft = x; });
  try { run(); } catch (e) { old.remove(); throw e; } finally { if (!app.firstChild) { app.append(...leaf.childNodes); rows.forEach(([e, x]) => { e.scrollLeft = x; }); old.remove(); return; } }          // nothing new to show yet
  const all = [], go = (e, frames, duration = 450, easing = EASE, delay = 0) => { const m = e.animate(frames, { duration, easing, delay, fill: 'both' }); all.push(m); return m; }, slide = (x, opacity = 1) => ({ transform: `translateX(${x}%)`, opacity }), none = slide(0);
  app.classList.toggle('over', kind === 'push'); old.classList.toggle('over', kind !== 'push');
  if (kind === 'push') { go(app, [slide(side), none]); go(leaf, [none, slide(side * -.28, .6)]); }
  else if (kind === 'pop') { leaf.style.minHeight = innerHeight - at.top + 'px'; go(app, [slide(side * -.28, .6), none]); go(leaf, [none, slide(side)]); }
  else { go(old, [{ opacity: 1 }, { opacity: 0 }], 200, 'ease-out'); go(app, [{ opacity: 0 }, { opacity: 1 }], 350, 'ease-out'); }
  if (a?.p && (b = photo(kind === 'open'))) {          // the photo itself travels: one picture, always drawn at its big size
    const c = kind === 'open' ? b : a, box = (o, r) => ({ transform: `translate(${o.x - c.x}px,${o.y - c.y}px) scale(${o.d / c.d})`, borderRadius: r });
    fly = document.createElement('div'); fly.className = 'fly'; fly.style.cssText = `left:${c.x - c.d / 2}px;top:${scrollY + c.y - c.d / 2}px;width:${c.d}px;height:${c.d}px`; fly.append(a.p); document.body.append(flow.fly = fly);
    a.e.style.visibility = 'hidden'; (kind === 'open' ? b.p : b.e).style.visibility = 'hidden';
    go(fly, kind === 'open' ? [box(a, '50%'), box(b, '0%')] : [box(a, '0%'), box(b, '50%')]);
  }
  const end = flow.end = () => { if (flow.end !== end) return; flow.end = flow.fly = null; if (b) (kind === 'open' ? b.p : b.e).style.visibility = ''; old.remove(); fly?.remove(); app.classList.remove('over'); all.forEach(m => m.cancel()); if (flow.late) { flow.late = false; draw(true); } };
  Promise.all(all.map(m => m.finished)).then(end, () => {});
}
let was = route(), swiped = false;
function move() {
  flow.late = false; flow.end?.();          // a move cut short: the refresh it held back must not draw this page early
  const old = was, now = was = route(), a = page(old), b = page(now), d = (DEEP[now[0]] || 0) - (DEEP[old[0]] || 0), zoom = [old, now].find(r => ['item', 'gift'].includes(r[0])), shop = r => ['shop', 'cashier'].includes(r[0]);
  const rows = () => [...document.querySelectorAll('.scroll')];
  spot[a] = { y: scrollY, x: rows().map(e => e.scrollLeft) }; if (d > 0) from[b] = a;
  const run = () => { const s = d < 0 && from[a] === b && spot[b]; draw.y = s ? s.y : 0; draw(); draw.y = 0; if (s) rows().forEach((e, i) => { e.scrollLeft = s.x[i] || 0; }); };
  if (swiped || draw.key === undefined || shop(old) && shop(now)) { swiped = false; return run(); }
  flow(!d || shop(old) || shop(now) ? 'fade' : zoom ? d > 0 ? 'open' : 'close' : innerWidth > 700 ? 'fade' : d > 0 ? 'push' : 'pop', run, zoom?.[1]);
}
function spy() { if (route()[0] !== 'order' || spy.hold > Date.now()) return; const b = [...document.querySelectorAll('#app .cats button')]; let k = 0; document.querySelectorAll('#app [data-cat]').forEach((s, i) => { if (s.getBoundingClientRect().top < 190) k = i; }); if (innerHeight + scrollY >= document.body.scrollHeight - 4) k = b.length - 1; mark(b, k); }
function mark(b, k) { b.forEach((e, i) => { if ((e.getAttribute('aria-current') === 'true') === (i === k)) return; i === k ? e.setAttribute('aria-current', 'true') : e.removeAttribute('aria-current'); if (i === k) { const p = e.parentNode; p.scrollTo({ left: e.offsetLeft - p.clientWidth / 2 + e.offsetWidth / 2, behavior: 'instant' }); } }); }

/* ---- actions ---- */
const FIELD = [[/اسمك/, 'name'], [/جوال/, 'phone'], [/أرقام اللوحة/, 'pn'], [/حروف اللوحة/, 'pl'], [/نوع السيارة/, 'car'], [/العنوان/, 'addr']];
const text = e => { if (e.user || e.net) return e.message; console.error(e); return 'صار خطأ، جرب مرة ثانية'; };
function fail(e) { err = { t: text(e), k: FIELD.find(f => f[0].test(e.message))?.[1] }; draw(); const f = err.k && $('#f-' + err.k); if (f) { f.focus(); f.scrollIntoView({ block: 'center', behavior: 'instant' }); } else if (route()[0] !== 'cart') say(text(e), true); }
async function openPay(id, url) {
  if (demo) return go('pay-' + id);
  go('track-' + id); if (!url) return;
  if (N?.Browser) await N.Browser.open({ url }); else { put('swan-pay', id); location.href = url; }
}
const A = {
  retry: () => look(), look(b) { put('swan-look', b.dataset.v); window.Look(b.dataset.v); draw(); }, lang() { T.flip(); draw(); $('#msg').textContent = ''; if (staff()) return; document.title = T.on() ? 'Swan' : 'سوان'; document.querySelector('[data-a=lang]')?.focus({ preventScroll: true }); }, to: b => go(b.dataset.v), back(b, e) { if (history.length > 1 && A.back.ok) { e.preventDefault(); history.back(); } },
  how(b) { L.how = b.dataset.v; err = null; keep(); draw(); if (!calm.matches) $('#app').animate?.([{ opacity: .5 }, { opacity: 1 }], 250); },
  cat(b) { const k = +b.dataset.v; spy.hold = Date.now() + 700; mark([...document.querySelectorAll('#app .cats button')], k); $(`#app [data-cat="${k}"]`).scrollIntoView(); },
  quick(b) { const i = item(b.dataset.id); if (i.o) return go('item-' + i.id); add(i.id, 1, []); say(`أضفنا ${i.n}`); bar(); },
  pq(b) { P.q = Math.max(1, Math.min(20, P.q + +b.dataset.v)); draw(); },
  add() { const i = P && item(P.id), g = route()[0] === 'gift'; if (!i || g && !(i.r > 0)) return draw(); if (g && V.me.pts - spent() < i.r) return say('نقاطك ما تكفي', true); add(i.id, g ? 1 : P.q, P.o.slice(), g); P = null; go(g ? 'rewards' : 'order'); say(`أضفنا ${i.n}`); },
  cq(b) { const l = L.cart[b.dataset.k]; const n = l.q + +b.dataset.v; if (n > 20) return; if (b.dataset.v > 0 && l.g && V.me.pts - spent() < item(l.id).r) return say('نقاطك ما تكفي لمكافأة ثانية', true); if (n < 1) L.cart.splice(b.dataset.k, 1); else l.q = n; err = null; keep(); draw(); },
  gift(b) { const i = item(b.dataset.id); if (!(i?.r > 0)) return draw(); if (i.o) return go('gift-' + i.id); add(i.id, 1, [], true); say(`أضفنا ${i.n} لسلتك`); draw(); },
  again(b) { const o = V.orders.find(o => o.id === +b.dataset.id); let miss = 0; for (const l of o.lines) { const i = item(l.id); if (!C.sells(i)) { miss++; continue; } if (!C.choose(i, l.o)) { miss++; continue; } add(l.id, l.q, l.o); } if (miss) say('بعض الأصناف أو خياراتها تغيرت، راجع سلتك', true); go('cart'); },
  async send() {
    if (busy) return; const t = shown, f = L.f, how = t.pay, online = how === 'online';
    const a = { do: 'order', how: L.how, lines: L.cart, wait: L.wait, pay: how, total: t.all, cost: spent(), name: f.name, phone: f.phone, note: f.note, ...(L.how === 'car' && { pn: f.pn, pl: f.pl, car: f.car }), ...(L.how === 'go' && { addr: f.addr, lat: f.lat, lng: f.lng }) };
    if (!L.key) { delete L.tried; L.key = Math.random().toString(36).slice(2) + Date.now().toString(36); keep(); }     // one cart, one key: kept until the order is known to exist
    a.key = L.key;
    busy = true; err = null; bar();
    try {
      if (L.tried) { await look(); if (!L.key) { busy = false; const o = V.orders.find(o => o.key === a.key); if (o?.st === 'no' && L.cart.length) return draw(); say('طلبك الأول وصل المحل، هذا هو', true); return go(o ? 'track-' + o.id : 'home'); } }
      N?.LocalNotifications?.requestPermissions?.().catch(() => {});
      const r = await act({ ...a, key: L.key }); sent(); busy = false; soon();
      if (online) await openPay(r.id, r.url); else go('track-' + r.id);
    } catch (e) { busy = false; const got = !L.key && V.orders.find(o => o.key === a.key); if (got && got.st !== 'no') return go('track-' + got.id);      // a refresh found the order before the answer was lost
      if (e.net) { L.tried = true; keep(); } if (/رصيد|الأسعار تحدثت|غير متوفر|تغيرت|نقاطك|مقفل|متوقف/.test(e.message)) await look(); fail(e); }
  },
  async topay(b) { const r = await act({ do: 'check', id: +b.dataset.id }); if (V.orders.find(o => o.id === +b.dataset.id)?.st !== 'wait') return draw(); if (!demo && !r.url) return say('تعذر فتح صفحة الدفع وما انسحب منك شي. جرب مرة ثانية', true); await openPay(+b.dataset.id, r.url); },
  async simpay(b) { await act({ do: 'simpay', id: +b.dataset.id }); if (order(b.dataset.id).how !== 'top') return go('track-' + b.dataset.id); go('wallet'); say('انشحنت محفظتك'); },
  async arrive(b) { await act({ do: 'arrive', id: +b.dataset.id }); draw(); },
  async cancel(b) { if (await ask(order(b.dataset.id)?.how === 'top' ? 'تلغي الشحن؟' : 'تلغي الطلب؟', order(b.dataset.id)?.how === 'top' ? 'ما ينسحب منك شي.' : order(b.dataset.id)?.paid ? 'يرجع لك المبلغ كامل.' : 'ما راح يتجهز طلبك.', 'نعم، ألغه')) { await act({ do: 'cancel', id: +b.dataset.id }); go('track-' + b.dataset.id); draw(); } },
  tologin() { after = route()[0] === 'wallet' ? 'wallet' : 'me'; otp = null; go('login'); },
  async code() { err = null; const tel = otp?.tel || L.f.phone; try { await act({ do: 'code', phone: tel }); otp = { tel: C.phone(tel), v: '' }; draw(); $('#otp')?.focus(); say('أرسلنا الرمز'); } catch (e) { if (e.sent) otp ||= { tel: C.phone(tel), v: '' }; fail(e); $('#otp')?.focus(); } },
  retel() { otp = null; err = null; draw(); },
  async login() { err = null; try { await act({ do: 'login', phone: otp.tel, code: otp.v }).catch(async e => { await look(); if (V.me.tel !== otp.tel) throw e; });      // it may have worked and only the answer got lost
      L.f.phone = V.me.tel; if (!L.f.name) L.f.name = V.me.name; keep(); otp = null; const h = after; after = 'me'; go(h); say('سجلت دخولك'); } catch (e) { if (!e.net) otp.v = ''; fail(e); $('#otp')?.focus(); } },
  async logout() { if (!await ask('تسجل خروجك؟', 'حسابك يبقى محفوظ، وترجع له برقم جوالك.', 'تسجيل الخروج')) return; await act({ do: 'logout' }); L = { cart: L.cart.filter(l => !l.g), how: 'in', wait: 0, pay: 'later', f: {} }; keep(); uid = fresh(); V = null; await look(); go('me'); say('سجلت خروجك'); },
  async profile() { err = null; try { await act({ do: 'profile', name: L.f.name, phone: L.f.phone }); L.f.phone = V.me.phone; keep(); draw(); say('حفظنا بياناتك'); } catch (e) { fail(e); } },
  async topup() {
    if (busy || !amt) return; busy = true; bar();
    try { const r = await act({ do: 'topup', amt, key: Math.random().toString(36).slice(2) + Date.now().toString(36) }); busy = false; soon(); await openPay(r.id, r.url); } catch (e) { busy = false; draw(); throw e; }
  },
  async forget() { const bal = V.me.bal || 0; if (!await ask('نحذف حسابك؟', bal ? `في محفظتك ${plain(bal)} وبتروح مع الحساب. اصرفها قبل إذا تبيها. ونمسح بياناتك ونقاطك، وما نقدر نرجعها.` : 'نمسح بياناتك ونقاطك على طول، وما نقدر نرجعها.', 'احذف الحساب')) return; await act({ do: 'forget', lose: bal }); L = { cart: [], how: 'in', wait: 0, pay: 'later', f: {} }; keep(); uid = fresh(); V = null; await look(); go('home'); say('حذفنا حسابك وبياناتك'); },
  async loc(b) {
    b.disabled = true; b.textContent = T.tr('نحدد موقعك');
    try { const p = N?.Geolocation ? await N.Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 15000 }) : await new Promise((y, n) => navigator.geolocation ? navigator.geolocation.getCurrentPosition(y, n, { enableHighAccuracy: true, timeout: 15000 }) : n()); L.f.lat = p.coords.latitude; L.f.lng = p.coords.longitude; keep(); say('أرفقنا موقعك'); }
    catch { say('ما قدرنا نحدد موقعك، اكتب العنوان ويكفي', true); }
    draw();
  },
  noloc() { delete L.f.lat; delete L.f.lng; keep(); draw(); }
};
let tapping = false, tap = {};
// A quick second tap must not hit whatever the next screen put under the finger.
document.addEventListener('click', e => { const n = Date.now(), near = Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 24; if (e.detail && near && n - tap.t < 450 && draw.at >= tap.t) { e.preventDefault(); e.stopPropagation(); } else tap = { x: e.clientX, y: e.clientY, t: n }; }, true);
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-a]'); if (!b || b.disabled || staff() && !A[b.dataset.a]) return;
  const f = A[b.dataset.a]; if (!f || tapping) return;
  const slow = f.constructor.name === 'AsyncFunction'; tapping = slow;
  try { await f(b, e); } catch (x) { say(text(x), true); if (!x.net) look(); } finally { tapping = false; }
});
document.addEventListener('keydown', e => { const a = e.key === 'Enter' && e.target.dataset?.enter; if (a) { e.preventDefault(); $(`[data-a=${a}]`)?.click(); } });
document.addEventListener('input', e => { const t = e.target, d = t.dataset; if (staff()) return; if (t.id === 'otp' && otp) { otp.v = t.value; if (C.digits(t.value).length === 6) $('[data-a=login]').click(); return; } if (d.f) { L.f[d.f] = t.value; keep(); if (err?.k === d.f) { err = null; t.removeAttribute('aria-invalid'); $('#fe')?.remove(); } } if (d.o) { P.o[d.o] = C.options(item(P.id).o)[d.o].c[t.value].n; draw(); } if (d.f === 'addr' && L.f.lat != null) { delete L.f.lat; delete L.f.lng; keep(); late = true; } if (d.amt) { amt = +d.amt; draw(); } if (d.w) { L.wait = +d.w; keep(); } if (d.p) { L.pay = d.p; keep(); draw(); } });
const flush = () => setTimeout(() => { if (late && !hold.down && !hold.touch && !hold.row && !staff()) { late = false; draw(true); } }, 150);
document.addEventListener('focusout', flush);
for (const n of ['pointerdown', 'pointerup', 'pointercancel']) document.addEventListener(n, () => { hold.down = n === 'pointerdown'; if (!hold.down) flush(); }, true);
// A refresh in the middle of a swipe would stop the row dead, so it waits until the finger is up and the row has settled.
// The end is heard on the touched element itself: if a redraw removed it, the event no longer reaches the document.
const lift = e => { hold.touch = e.touches.length; if (!hold.touch) flush(); };
document.addEventListener('touchstart', e => { hold.touch = e.touches.length; for (const n of ['touchend', 'touchcancel']) e.target.addEventListener(n, lift, { passive: true }); }, { capture: true, passive: true });
let rest; document.addEventListener('scroll', e => { if (!e.target.classList?.contains('scroll')) return; hold.row = true; clearTimeout(rest); rest = setTimeout(() => { hold.row = false; flush(); }, 200); }, { capture: true, passive: true });
addEventListener('scroll', spy, { passive: true });
addEventListener('hashchange', () => { history.scrollRestoration = 'manual'; A.back.ok = true; err = null; if (route()[0] !== 'item') P = null; move(); });
history.scrollRestoration = 'manual';          // Safari keeps this for each page of the history, so it is set again on every change
addEventListener('popstate', e => { swiped = !!e.hasUAVisualTransition; });          // the phone's own back swipe already moved the page
addEventListener('storage', e => { if (e.key === 'swan-id') return location.reload(); if (e.key === 'swan-look') { skin(); return draw(); } if (e.key === 'swan-lang') { T.read(); return draw(); } if (e.key === 'swan-cart') { L = { cart: [], how: 'in', wait: 0, pay: 'later', f: {}, ...get('swan-cart', {}) }; draw(); } if (demo && e.key === DB && !staff()) look(); });
let timer; const soon = () => { clearTimeout(timer); timer = setTimeout(async () => { if (!document.hidden && !staff()) await look(); soon(); }, off || V && live().length ? 5000 : 30000); };
document.addEventListener('visibilitychange', () => { if (!document.hidden && !staff()) look(); });
return {
  hold, src, text, start() { if (demo) { $('#trial').hidden = false; document.body.classList.add('trial'); const r = () => document.body.style.setProperty('--trial', $('#trial').offsetHeight + 'px'); draw(); r(); addEventListener('resize', r); } N?.App?.addListener?.('backButton', e => $('#ask').open ? $('#ask').close() : e.canGoBack ? history.back() : N.App.exitApp()); N?.Browser?.addListener?.('browserFinished', () => look()); if (staff()) draw(); look().then(soon); },
  call, esc, sar, plain, pts, pic, say, ask, look, draw, get, put, demo, ST, HOW
};
})();
