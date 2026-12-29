'use strict';
// The shop's own side: orders, menu, prices, settings. Not part of the App Store build.
window.Shop = (() => {
const { call, esc, plain, pts, pic, hold, src, text, say, ask, get, put, demo, look } = Swan, C = window.Core, m = document.querySelector('#app');
let key = get('swan-key', ''), B = null, E = null, last = '', where = '', known = null, busy = false, beep = null, late = false, wrong = '', D = {};
const nItems = n => n === 1 ? 'صنف واحد' : n === 2 ? 'صنفين' : n % 100 > 2 && n % 100 < 11 ? `${n} أصناف` : `${n} صنف`, nOrders = n => n === 1 ? 'طلب واحد' : n === 2 ? 'طلبين' : n % 100 > 2 && n % 100 < 11 ? `${n} طلبات` : `${n} طلب`, here = () => /^#(shop|cashier)/.test(location.hash), till = () => location.hash.startsWith('#cashier');
let sent = 0, applied = 0, code = '';
const NEXT = { new: 'ابدأ التجهيز', make: 'جاهز', ready: 'سلمته', road: 'وصل للزبون' }, HOW = { in: 'يستلم من المحل', car: 'لسيارته', go: 'توصيل', top: 'شحن محفظة' };
const T = window.Lang, time = t => new Date(t).toLocaleTimeString(T.on() ? 'en-GB' : 'ar-SA-u-nu-latn', { hour: 'numeric', minute: '2-digit' });
const typing = () => /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) && document.activeElement.type !== 'checkbox' || document.querySelector('dialog[open]');
// Answers can arrive out of order: one older than what is on screen is dropped, and an action's is fetched again.
async function act(a) { const n = ++sent, r = await call('owner', a, key); if (n > applied) { applied = n; take(r.view); } else await load(); return r; }
function take(v) {
  B = v; T.items(B.items); if (B.role === 'cashier' && here() && !till()) location.replace('#cashier'); const now = new Set(B.orders.filter(o => o.st === 'new' || o.here && C.live(o)).map(o => o.id + (o.here ? 'h' : '')));
  if (known && [...now].some(k => !known.has(k))) ring(); known = now;
}
function ring() { try { if (!beep) return; const o = beep.createOscillator(), g = beep.createGain(); o.connect(g).connect(beep.destination); o.frequency.value = 880; g.gain.setValueAtTime(.25, beep.currentTime); g.gain.exponentialRampToValueAtTime(.001, beep.currentTime + .7); o.start(); o.stop(beep.currentTime + .7); } catch {} }
async function load() { if (!demo && !key) return; const n = ++sent, k = key; try { const r = await call('owner', { do: 'look' }, key); if (k !== key || n < applied) return; applied = n; wrong = ''; take(r.view); } catch (e) { if (k !== key) return; wrong = text(e); if (e.code === 401) { key = ''; put('swan-key', ''); B = null; } else if (B) say(text(e), true); } if (here()) draw(where, true); }
const plate = o => T.on() ? C.platin(o.plate) : o.plate;
const card = o => `<article class="o ${o.st === 'new' ? 'new' : ''} ${o.here && C.live(o) ? 'here' : ''}">${o.here && C.live(o) ? `<div class="here1">الزبون وصل عند المحل ${time(o.here)}</div>` : ''}
<div class="row"><span class="big1">رقم ${o.id}</span><span class="sm soft">${time(o.at)}</span></div><b>${HOW[o.how]}${o.wait ? `، بعد ${o.wait} دقيقة` : ''}</b>
${o.plate ? `<p style="margin-top:8px"><span class="plate"><span>${esc(plate(o).split(' ')[0])}</span><span dir="auto">${esc(plate(o).split(' ').slice(1).join(' '))}</span></span> ${esc(o.car)}</p>` : ''}${o.addr ? `<p>${esc(o.addr)}</p>` : ''}${o.lat != null ? `<a class="link" target="_blank" rel="noopener" href="https://www.google.com/maps?q=${+o.lat},${+o.lng}">افتح الموقع</a>` : ''}
<ul>${o.lines.map(l => `<li><b>${l.q} × <bdi>${esc(l.n)}</bdi></b>${l.g ? ' (مكافأة)' : ''}${l.o.length ? `<br><span class="soft">${esc(l.o.join('، '))}</span>` : ''}</li>`).join('')}</ul>
${o.note ? `<p class="warn" style="margin:0 0 10px">${esc(o.note)}</p>` : ''}${o.name ? `<p>${esc(o.name)} <a class="link" href="tel:${esc(o.phone)}" dir="ltr">${esc(o.phone)}</a></p>` : ''}
<div class="row" style="margin:6px 0 12px"><b>${plain(o.total)}</b><span class="sm">${o.pay === 'wallet' ? 'مدفوع من المحفظة' : o.paid ? 'مدفوع' : o.total ? 'يدفع عند الاستلام' : 'بدون دفع'}</span></div>
${C.live(o) ? `<button class="btn" data-s="next" data-id="${o.id}" data-from="${o.st}">${o.st === 'make' && o.how === 'go' ? 'طلع للتوصيل' : NEXT[o.st]}</button><button class="link" data-s="no" data-id="${o.id}">ألغ الطلب</button>` : `<span class="soft">${o.st === 'no' ? 'ملغي' : 'تم التسليم'}</span>`}
${o.st !== 'new' && Date.now() - (o[o.st] || 0) < C.UNDO ? ` <button class="link" data-s="back" data-id="${o.id}" data-from="${o.st}">تراجع عن آخر خطوة</button>` : ''}
${o.refund === 'due' ? `<p class="err">ما تأكدنا إن المبلغ رجع للزبون. شيّك في حساب تاب، وإذا ما رجع رجّعه، ثم أكد.</p>${B.role === 'cashier' ? '<p class="sm soft">التأكيد من لوحة صاحب المحل.</p>' : `<button class="link" data-s="refunded" data-id="${o.id}">رجعته</button>`}` : o.refund === 'sent' ? '<p class="sm soft">المبلغ في طريقه لبطاقة الزبون.</p>' : ''}</article>`;
const V = {
  home() {
    const s = B.stats, t = B.today, day = x => new Date(x).toLocaleDateString('ar-SA-u-nu-latn-ca-gregory', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Riyadh' }), PAY = { later: 'عند الاستلام', online: 'بالبطاقة', wallet: 'من المحفظة' };
    return `<div class="row" style="margin-top:18px"><b>${B.shop.open ? 'المحل مفتوح ويستقبل طلبات' : 'المحل مقفل'}</b><label class="sw"><input type="checkbox" id="h-open" data-flag="open" aria-label="المحل مفتوح" ${B.shop.open ? 'checked' : ''}></label></div>
    <section><h2>مبيعات اليوم</h2><p class="sale">${plain(t.sum)}</p><p class="soft">${nOrders(t.n)} انسلمت${t.top ? `، وانشحن في المحافظ ${plain(t.top)}` : ''}</p>${t.sum ? `<div class="sum">${s.pay.filter(p => p[1]).map(p => `<div><span>${PAY[p[0]]}</span><span>${plain(p[1])}</span></div>`).join('')}</div>` : ''}</section>
    <div class="cols"><section class="sum"><h2>آخر 7 أيام</h2>${s.week.map((d, k) => `<div><span>${k ? day(d.t) : 'اليوم'}<br><span class="sm soft">${nOrders(d.n)}</span></span><span>${plain(d.sum)}</span></div>`).join('')}<div class="all"><span>آخر 30 يوم</span><span>${plain(s.month.sum)}</span></div></section>
    <section class="sum"><h2>الأكثر طلباً</h2>${s.best.map(b => `<div><span>${esc(b[0])}</span><span>${b[1]}</span></div>`).join('') || '<p class="soft">تظهر بعد أول طلب ينسلم.</p>'}<div class="all"><span>عدد الزبائن</span><span>${s.people}</span></div></section></div>`;
  },
  orders() {
    const l = B.orders.filter(C.live).sort((a, b) => !!b.here - !!a.here || a.id - b.id), d = B.orders.filter(o => !C.live(o)).sort((a, b) => (b.done || b.at) - (a.done || a.at)), due = d.filter(o => o.refund === 'due');
    return `${B.shop.open ? '' : '<p class="warn">المحل مقفل، والزبائن ما يقدرون يطلبون.</p>'}${due.length ? `<section><h2>مبالغ ترجع</h2><div class="cards">${due.map(card).join('')}</div></section>` : ''}${l.length ? `<div class="lanes">${[['جديدة', ['new']], ['تتجهز', ['make']], ['جاهزة', ['ready', 'road']]].map(([n, k]) => { const x = l.filter(o => k.includes(o.st)); return `<section class="${x.length ? '' : 'none1'}"><h2>${n} <span class="soft">${x.length}</span></h2>${x.map(card).join('')}</section>`; }).join('')}</div>` : `<div class="empty"><h2>ما فيه طلبات الحين</h2><p class="soft">${demo ? 'اطلب من «الزبون» فوق، ويجيك الطلب هنا.' : 'خل الصفحة مفتوحة، والطلب الجديد يظهر لوحده.'}</p></div>`}
    ${d.length ? `<section><h2>آخر الطلبات</h2><div class="cards">${d.filter(o => o.refund !== 'due').slice(0, 12).map(card).join('')}</div></section>` : ''}`;
  },
  stock() {
    return `<div class="row" style="margin-top:18px"><b>${B.shop.open ? 'المحل مفتوح ويستقبل طلبات' : 'المحل مقفل'}</b><label class="sw"><input type="checkbox" id="h-open" data-flag="open" aria-label="المحل مفتوح" ${B.shop.open ? 'checked' : ''}></label></div><p class="soft">إذا خلص صنف طفّه من هنا، ويختفي من منيو الزبون.</p>${[...new Set(B.items.map(i => i.c))].map(c => `<section><h2>${esc(c)}</h2><div class="cols">${B.items.filter(i => i.c === c).map(i => `<div class="row"><span>${esc(i.n)}${i.p ? '' : ' <span class="sm soft">بدون سعر</span>'}</span><label class="sw"><input type="checkbox" id="on-${esc(i.id)}" data-on="${esc(i.id)}" aria-label="توفر ${esc(i.n)}" ${i.on ? 'checked' : ''}><span class="sm">${i.on ? 'متوفر' : 'مخلص'}</span></label></div>`).join('')}</div></section>`).join('')}${demo ? '' : '<button class="link" data-s="out">خروج</button>'}`;
  },
  menu() {
    const no = B.items.filter(i => !i.p).length;
    return `${E ? `<p class="warn">عندك تعديل ما انحفظ${E.was ? ' على ' + esc(E.was) : ''}. <button class="link" data-s="resume">كمّله</button></p>` : ''}${no ? `<p class="warn"><b>${nItems(no)} بدون سعر.</b> ${demo ? 'اكتب السعر عشان ينطلب.' : 'ما يظهر للزبون لين تكتب سعره.'}</p>` : ''}<button class="btn small" style="margin-top:18px" data-s="edit" data-id="">أضف صنف</button>${[...new Set(B.items.map(i => i.c))].map(c => `<section><h2>${esc(c)}</h2><div class="cols">${B.items.filter(i => i.c === c).map(i => `<div class="m"><span class="pic">${pic(i)}</span><div><h3>${esc(i.n)}</h3><span class="sm soft">يكسب ${pts(i.x)}${i.r ? `، والمكافأة بـ ${i.r}` : ''}</span></div><label><input id="p-${esc(i.id)}" data-price="${esc(i.id)}" inputmode="decimal" value="${i.p || ''}" placeholder="السعر" aria-label="سعر ${esc(i.n)} بالريال"></label><div class="acts"><label class="sw"><input type="checkbox" id="on-${esc(i.id)}" data-on="${esc(i.id)}" aria-label="توفر ${esc(i.n)}" ${i.on ? 'checked' : ''}><span class="sm">${i.on ? 'متوفر' : 'مخلص'}</span></label><button class="link sm" data-s="edit" data-id="${esc(i.id)}" aria-label="تعديل ${esc(i.n)}">تعديل</button></div></div>`).join('')}</div></section>`).join('')}`;
  },
  edit() {
    const i = E, F = (k, l, x = '', h = '') => `<label class="f"><span>${l}</span><input id="e-${k}" data-e="${k}" value="${esc(i[k])}" ${x}></label>${h ? `<p class="sm soft">${h}</p>` : ''}`;
    return `<h2 style="margin-top:20px">${i.id ? 'تعديل ' + esc(i.was) : 'صنف جديد'}</h2><div style="max-width:520px"><div class="row" style="justify-content:start;margin-top:14px"><span class="pic" style="width:110px">${pic(i)}</span><label class="btn small ghost" style="position:relative">${i.img ? 'غيّر الصورة' : 'أضف صورة'}<input type="file" accept="image/*" data-img style="position:absolute;inset:0;opacity:0;width:100%"></label></div>
    ${F('n', 'اسم الصنف', 'maxlength="40"')}${F('en', 'اسمه بالإنجليزي (اختياري)', `maxlength="60" dir="ltr" placeholder="${esc(T.word(i.n))}"`)}${F('d', 'وصف قصير', 'maxlength="120"')}${F('den', 'الوصف بالإنجليزي (اختياري)', `maxlength="160" dir="ltr" placeholder="${esc(T.word(i.d))}"`, 'يظهر للي يستخدم التطبيق بالإنجليزي. وإذا تركته فاضي يطلع اللي بالرمادي، أو العربي.')}<label class="f"><span>القسم</span><input id="e-c" data-e="c" list="cl" value="${esc(i.c)}" maxlength="24"></label><datalist id="cl">${[...new Set(B.items.map(x => x.c))].map(c => `<option value="${esc(c)}">`).join('')}</datalist>
    <div class="two">${F('p', 'السعر بالريال', 'inputmode="decimal"')}${F('x', 'نقاط يكسبها', 'inputmode="numeric"')}</div>${F('r', 'ينستبدل بكم نقطة؟', 'inputmode="numeric"', 'اكتب 0 إذا ما تبيه مكافأة.')}
    <label class="f"><span>الخيارات</span><textarea id="e-o" data-e="o" rows="3" maxlength="400" placeholder="الحرارة: بارد، حار">${esc(i.o)}</textarea></label><p class="sm soft">كل خيار بسطر. وإذا له زيادة اكتبها كذا: الحليب: عادي، شوفان +3</p>
    <p class="err" id="ee" role="alert"></p><button class="btn" style="margin-top:18px" data-s="save">احفظ</button><div class="row"><button class="link" data-s="close">رجوع بدون حفظ</button>${i.id ? '<button class="link" style="color:var(--bad)" data-s="del">احذف الصنف</button>' : ''}</div></div>`;
  },
  set() {
    const s = B.shop, I = (k, l) => `<div class="f"><span>${l}</span><img class="wideimg" src="${src(D[k] || s[k])}" alt=""><label class="btn small ghost" style="position:relative;width:fit-content">غيّر الصورة<input type="file" accept="image/*" data-img="${k}" aria-label="${l}" style="position:absolute;inset:0;opacity:0;width:100%"></label></div>`, F = (k, l, x = '') => `<label class="f"><span>${l}</span><input id="s-${k}" data-set="${k}" value="${esc(D[k] ?? s[k])}" ${x}></label>`;
    return `<div style="max-width:520px;margin-top:20px"><div class="row"><b>المحل مفتوح ويستقبل طلبات</b><label class="sw"><input type="checkbox" id="s-open" data-flag="open" aria-label="المحل مفتوح" ${s.open ? 'checked' : ''}></label></div><div class="row"><b>التوصيل شغال</b><label class="sw"><input type="checkbox" id="s-delivery" data-flag="delivery" aria-label="التوصيل شغال" ${s.delivery ? 'checked' : ''}></label></div>
    <div class="two">${F('fee', 'رسوم التوصيل', 'inputmode="decimal"')}${F('min', 'أقل طلب للتوصيل', 'inputmode="decimal"')}</div>${F('phone', 'رقم المحل', 'type="tel" dir="ltr" style="text-align:right" placeholder="05xxxxxxxx"')}${F('hours', 'أوقات العمل', 'maxlength="80" placeholder="مثل: يومياً من 4 العصر إلى 1 الليل"')}${F('addr', 'عنوان المحل', 'maxlength="120"')}${F('map', 'رابط الموقع في خرائط قوقل (اختياري)', 'type="url" dir="ltr" placeholder="https://"')}
    <section><h2>واجهة الرئيسية</h2>${F('title', 'العنوان', 'maxlength="40"')}${F('sub', 'السطر اللي تحته', 'maxlength="80"')}${I('hero', 'صورة العرض')}${I('photo', 'صورة المحل')}</section><p class="err" id="ee" role="alert"></p><button class="btn" style="margin-top:20px" data-s="saveset">احفظ</button>
    <section><h2>الكاشير</h2><p class="soft">يشوف الطلبات ويقفل الصنف اللي خلص. ما يشوف المبيعات ولا يغير الأسعار.</p>${code ? `<p class="warn">رمز الكاشير <b dir="ltr" style="user-select:all">${esc(code)}</b><br>انسخه الحين، ما يطلع مرة ثانية.${demo ? ' في التجربة ما تحتاجه.' : ` يدخل فيه من <bdi dir="ltr">${esc(location.origin)}/#cashier</bdi>`}</p>` : ''}<button class="btn small ghost" style="margin-top:12px" data-s="cashier">${B.cashier ? 'غيّر رمز الكاشير' : 'أنشئ رمز للكاشير'}</button>${B.cashier ? ' <button class="link" style="margin-inline-start:12px" data-s="nocashier">أوقفه</button>' : ''}</section>
    <p class="soft" style="margin-top:24px">${demo ? 'الدفع بالبطاقة هنا تجربة، وما يسحب أي مبلغ.' : s.online ? 'الدفع بالبطاقة شغال عن طريق تاب.' : 'الدفع بالبطاقة متوقف. يشتغل إذا انضاف مفتاح تاب للسيرفر.'}</p>${demo ? '<button class="link" data-s="reset">امسح التجربة وابدأ من جديد</button>' : '<button class="link" data-s="out">خروج</button>'}</div>`;
  }
};
function draw(id, quiet) {
  const t = till() ? (id === 'stock' ? id : 'orders') : id === 'edit' ? (E ? 'edit' : 'menu') : V[id] && id !== 'stock' ? id : 'home', head = till() ? 'الكاشير' : 'لوحة المالك';
  where = t;
  if (!demo && !key) { if (quiet && document.querySelector('#k')) return; m.innerHTML = T.html(`<div class="row"><h1>${head}</h1>${till() ? T.button('data-s') : ''}</div><form data-login style="max-width:420px"><label class="f"><span>رمز الدخول</span><input id="k" type="password" autocomplete="current-password"></label><p class="err" role="alert">${esc(wrong)}</p><button class="btn" style="margin-top:16px">دخول</button></form>`); last = ''; return; }
  if (!B) { if (!busy) { busy = true; load().finally(() => busy = false); } if (wrong) m.innerHTML = T.html(`<div class="empty"><h2>${esc(wrong)}</h2><button class="btn" data-s="reload">جرب مرة ثانية</button></div>`); return; }
  if (!till() && !B.stats) { if (!demo && B.role === 'cashier') location.replace('#cashier'); else if (!busy) { busy = true; load().finally(() => busy = false); } return; }          // coming from the cashier's side: his answer has no sales in it
  if (quiet && (hold.down || typing() || t === 'edit')) { late = true; return; }
  const n = B.orders.filter(o => o.st === 'new').length, h = T.html(`<div class="row"><h1>${head}</h1>${till() ? T.button('data-s') : ''}</div><div class="cats" role="group" aria-label="أقسام اللوحة">${[!till() && ['home', 'المبيعات'], ['orders', 'الطلبات' + (n ? ` (${n})` : '')], ...(till() ? [['stock', 'المتوفر']] : [['menu', 'المنيو والأسعار'], ['set', 'الإعدادات']])].filter(Boolean).map(([k, l]) => `<button data-s="tab" data-v="${k}" ${(t === 'edit' ? 'menu' : t) === k ? 'aria-current="true"' : ''}>${l}</button>`).join('')}</div>${(till() || t === 'orders') && beep?.state !== 'running' ? '<button class="btn mute" data-s="sound">صوت الطلبات طافي، اضغط لتشغيله</button>' : ''}${V[t]()}`);
  if (h === last && m.querySelector('[data-s]')) return;
  const same = draw.t === t, y = scrollY, f = document.activeElement?.id; m.innerHTML = h; last = h; draw.t = t; m.querySelector('.cats [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'instant' }); scrollTo({ top: same ? y : 0, behavior: 'instant' }); if (f && same) document.getElementById(f)?.focus({ preventScroll: true });
}
const one = id => B.items.find(i => i.id === id);
const A = {
  lang() { T.flip(); last = ''; Swan.draw(); },
  tab(b) { location.hash = (till() ? 'cashier-' : 'shop-') + b.dataset.v; }, reload() { wrong = ''; m.innerHTML = ''; draw(where); },
  sound() { last = ''; draw(where); }, async next(b) { if (Date.now() - (hit.at || 0) < 450) return; hit.at = Date.now(); if (Date.now() - (hit[b.dataset.id] || 0) < 700) return; hit[b.dataset.id] = Date.now(); await act({ do: 'next', id: +b.dataset.id, from: b.dataset.from }); draw(where); },
  async no(b) { const o = B.orders.find(o => o.id === +b.dataset.id); if (await ask(`تلغي طلب رقم ${o.id}؟`, o.paid ? 'الزبون دفع، والمبلغ يرجع له كامل.' : 'الزبون يشوف إن المحل اعتذر.', 'ألغ الطلب')) { await act({ do: 'no', id: o.id }); draw(where); } },
  async refunded(b) { if (await ask('رجعت المبلغ؟', 'أكد بعد ما ترجعه من حساب تاب.', 'نعم رجعته')) { await act({ do: 'refunded', id: +b.dataset.id }); draw(where); } },
  async back(b) { await act({ do: 'back', id: +b.dataset.id, from: b.dataset.from }); draw(where); },
  resume() { location.hash = 'shop-edit'; },
  async edit(b) { const i = one(b.dataset.id); if (E?.touched && (E.id || '') !== b.dataset.id && !await ask('عندك تعديل ما انحفظ', `تعديلك على ${E.was || 'الصنف الجديد'} بيروح.`, 'افتح الثاني')) return; if (!E?.touched || (E.id || '') !== b.dataset.id) E = i ? { ...i, was: i.n, p: i.p || '' } : { n: '', d: '', c: '', p: '', x: 10, r: 0, o: '', on: true, img: '', key: Math.random().toString(36).slice(2) + Date.now().toString(36) }; E.old ??= E.img; location.hash = 'shop-edit'; draw('edit'); document.querySelector('#e-n').focus({ preventScroll: true }); },
  close() { E = null; location.hash = 'shop-menu'; },
  async save() { const { was, old, touched = {}, ...x } = E;
    if (E.id) for (const k in x) if (k !== 'id' && !touched[k]) delete x[k];          // only what was edited: the rest may have changed meanwhile
    if (!touched.img) delete x.img; try { await act({ do: 'item', item: x }); E = null; location.hash = 'shop-menu'; say('انحفظ، ويشوفه الزبون الحين'); } catch (e) { document.querySelector('#ee').textContent = text(e); } },
  async del() { if (await ask(`تحذف ${E.was}؟`, 'يختفي من المنيو. وإذا بس خلص اليوم، خله «مخلص» بدل الحذف.', 'احذف')) { await act({ do: 'del', id: E.id }); E = null; location.hash = 'shop-menu'; } },
  async saveset() { try { await act({ do: 'shop', shop: D }); D = {}; last = ''; draw(where); say('انحفظت الإعدادات'); } catch (e) { document.querySelector('#ee').textContent = text(e); } },
  async reset() { if (await ask('تمسح التجربة؟', 'تنمسح الطلبات والأسعار اللي غيرتها وترجع البداية.', 'امسح')) { for (const k of ['swan-trial-2', 'swan-cart']) localStorage.removeItem(k); location.hash = ''; location.reload(); } },
  async cashier() { if (B.cashier && !await ask('تغيّر رمز الكاشير؟', 'الرمز القديم يوقف على طول.', 'غيّره')) return; code = (await act({ do: 'cashier' })).code; last = ''; draw(where); },
  async nocashier() { if (!await ask('توقف دخول الكاشير؟', 'يطلع من لوحته على طول.', 'أوقفه')) return; await act({ do: 'cashier', off: true }); code = ''; last = ''; draw(where); },
  out() { code = ''; key = ''; put('swan-key', ''); B = null; draw(where); }
};
const hit = {};      // a double tap must not skip a step, nor hit the next order as it slides under the finger
const tapping = new Set();      // one lock per order or button: a slow answer for one order must not freeze the others
m.addEventListener('click', async e => { try { if (!beep) { beep = new (window.AudioContext || window.webkitAudioContext)(); beep.onstatechange = () => { if (here()) draw(where, true); }; } if (beep.state !== 'running') beep.resume().catch(() => {}); } catch {} const b = e.target.closest('[data-s]'); const k = b && (b.dataset.id || b.dataset.s); if (!b || tapping.has(k)) return; tapping.add(k); try { await A[b.dataset.s](b); } catch (x) { say(text(x), true); if (!x.net) load(); } finally { tapping.delete(k); } });
m.addEventListener('input', e => { const d = e.target.dataset; if (E && d.e) { E[d.e] = e.target.value; (E.touched ||= {})[d.e] = 1; } if (d.set) D[d.set] = e.target.value; });
m.addEventListener('submit', e => { if (e.target.matches('[data-login]')) { e.preventDefault(); key = document.querySelector('#k').value.trim(); wrong = ''; if (!/^[\x21-\x7e]*$/.test(key)) { key = ''; wrong = 'رمز المحل غير صحيح، تأكد إن الكيبورد إنجليزي'; return draw(where); } if (key) call('owner', { do: 'look' }, key).then(r => { put('swan-key', key); take(r.view); draw(where); }, x => { key = ''; wrong = text(x); draw(where); }); } });
m.addEventListener('change', async e => {
  const t = e.target, d = t.dataset;
  try {
    if (d.price) { const i = one(d.price); await act({ do: 'item', item: { id: i.id, p: t.value } }); last = ''; late = true; say(one(d.price).p ? `سعر ${i.n} صار ${plain(one(d.price).p)}` : `${i.n} صار بدون سعر`); }
    else if (d.on) { await act({ do: 'item', item: { id: d.on, on: t.checked } }); draw(where); }
    else if (d.flag) { await act({ do: 'shop', shop: { [d.flag]: t.checked } }); say(d.flag === 'open' ? (t.checked ? 'المحل مفتوح' : 'المحل مقفل') : (t.checked ? 'التوصيل شغال' : 'التوصيل متوقف')); if (t.id === 'h-open') draw(where); }
    else if ('img' in d) { const f = t.files[0]; if (!f) return; let b; try { b = await createImageBitmap(f); } catch { return say('ما قدرنا نفتح الصورة، جرب صورة JPG أو PNG', true); } const c = document.createElement('canvas'), k = Math.min(b.width, b.height), z = d.img ? Math.min(1, 900 / Math.max(b.width, b.height)) : 0; c.width = z ? b.width * z : 600; c.height = z ? b.height * z : 600; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); if (z) x.drawImage(b, 0, 0, c.width, c.height); else x.drawImage(b, (b.width - k) / 2, (b.height - k) / 2, k, k, 0, 0, 600, 600); let u, ql = .8; do u = c.toDataURL('image/jpeg', ql); while (u.length > 390000 && (ql -= .15) > .1); if (z) D[d.img] = u; else if (E) { E.img = u; (E.touched ||= {}).img = 1; } last = ''; draw(where); }
  } catch (x) { say(text(x), true); if (d.price) t.value = one(d.price)?.p || ''; if (d.on || d.flag) t.checked = !t.checked; }
});
for (const n of ['focusout', 'pointerup', 'pointercancel']) document.addEventListener(n, () => setTimeout(() => { if (late && here()) { late = false; draw(where, true); } }, 160));
addEventListener('storage', e => { if (e.key === 'swan-key') { key = get('swan-key', ''); B = E = null; D = {}; code = ''; last = ''; if (here()) draw(where); } if (demo && here() && e.key === 'swan-trial-2') load(); });
addEventListener('beforeunload', e => { if (E?.touched || Object.keys(D).length) e.preventDefault(); });
setInterval(() => { if (here() && (demo || key)) load(); }, 6000);
addEventListener('hashchange', () => { if ((demo || key) && here()) load(); else if (!here()) look(); });
return { draw };
})();
