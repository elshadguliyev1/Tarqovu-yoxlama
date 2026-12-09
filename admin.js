/* ⚙️ İdarə (admin only): restaurants, people, and each restaurant's list of goods (Excel import + editor + pictures).
   Writes: yoxlama/_rests, _users, _req, _cfg (admins) and yoxlama/r_<rid>_items, r_<rid>_img_<n>. */
"use strict";
let adm = { tab: "rest", rid: null, page: "list", imp: null };
const A$ = sel => $("adminView").querySelector(sel);
const getItems = async (rid) => { const s = await FS.fs.getDoc(ydoc("r_" + rid + "_items")); return s.exists() ? s.data() : { rows: [], docs: {}, imgN: 0 }; };
const getMap = async n => ((await FS.fs.getDoc(ydoc(n))).data() || {}).items || {};
const slugify = t => (t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ə/gi, "e").replace(/ı/g, "i").replace(/[^A-Za-z0-9]+/g, " ").trim().split(" ")[0] || "Restoran";
const newId = name => (slugify(name).toLowerCase().slice(0, 12) || "r") + Date.now().toString(36).slice(-4);

// ---------- a small dialog: html body, resolves with the form element (or null) ----------
function admDialog(title, html, okText = "Yadda saxla") {
  return new Promise(done => {
    const d = document.createElement("dialog"); d.className = "adm-dlg";
    d.innerHTML = `<form method="dialog"><b style="font:700 16px var(--f-display)"></b>${html}<div class="adm-row" style="justify-content:flex-end"><button class="tool" value="x" type="button">Bağla</button>${okText ? `<button class="tool primary" value="ok">${okText}</button>` : ""}</div></form>`;
    d.querySelector("b").textContent = title;
    d.querySelector('[value="x"]').onclick = () => d.close("x");
    d.addEventListener("close", () => { const f = d.returnValue === "ok" ? d.querySelector("form") : null; setTimeout(() => d.remove(), 0); done(f); });
    document.body.append(d); d.showModal();
  });
}
const restChecks = (rests, chosen) => Object.entries(rests).map(([r, x]) => `<label class="ck"><input type="checkbox" name="r" value="${esc2(r)}" ${chosen.includes(r) ? "checked" : ""}> ${esc2([x.brand, x.name].filter(Boolean).join(" ") || r)}</label>`).join("") || "<p>Hələ restoran yoxdur.</p>";
const checked = f => [...f.querySelectorAll('input[name="r"]:checked')].map(i => i.value);

window.renderAdmin = async function () {
  const box = $("adminView");
  if (!window.ACCT?.admin) { box.innerHTML = '<div class="wrap"><p class="empty">Bu bölmə yalnız admin üçündür.</p></div>'; return; }
  if (!window.FS || !FS.db) { box.innerHTML = '<div class="wrap"><p class="empty">Bazaya qoşulur…</p></div>'; return; }
  box.innerHTML = `<div class="wrap adm"><div class="adm-tabs seg" role="group"><button type="button" data-t="rest" aria-pressed="${adm.tab === "rest"}">🏬 Restoranlar</button><button type="button" data-t="users" aria-pressed="${adm.tab === "users"}">👥 İstifadəçilər <span id="admReqN"></span></button><button type="button" data-t="help" aria-pressed="${adm.tab === "help"}">❔ Təlimat</button></div><div id="admBody"><p class="empty">Yüklənir…</p></div></div>`;
  box.querySelectorAll("[data-t]").forEach(b => b.onclick = () => { adm.tab = b.dataset.t; adm.page = "list"; renderAdmin(); });
  try {
    const req = await getMap("_req"); const n = Object.keys(req).length; if (n) A$("#admReqN").textContent = "(" + n + " yeni)";
    if (adm.tab === "users") return await renderUsers(req);
    if (adm.tab === "help") return renderHelp();
    if (adm.page === "items") return await renderItems(adm.rid);
    if (adm.page === "import") return renderImport(adm.rid);
    await renderRests();
  } catch (e) { console.warn(e); A$("#admBody").innerHTML = `<p class="lock-err">Xəta: ${esc2(authMsg(e))}</p>`; }
};

// =============================== restaurants ===============================
async function renderRests() {
  const rests = await getMap("_rests"), body = A$("#admBody");
  body.innerHTML = `<div class="adm-row" style="margin-bottom:10px"><button class="tool primary" id="admNewR" type="button">+ Yeni restoran</button></div><div id="admRL"></div>`;
  A$("#admNewR").onclick = () => editRest(null, {});
  const ids = Object.keys(rests).sort((a, b) => a === "tarqovu" ? -1 : b === "tarqovu" ? 1 : (rests[a].name || "").localeCompare(rests[b].name || ""));
  for (const r of ids) {
    const x = rests[r], el = document.createElement("div"); el.className = "adm-card";
    const it = r === "tarqovu" ? null : await getItems(r).catch(() => null);
    el.innerHTML = `<h3></h3><div class="m"></div><div class="m">${r === "tarqovu" ? "Malların siyahısı saytın içindədir (Franke sifariş 9152632 və təklif 9150395)." : it ? (it.rows || []).length + " mal · " + Object.keys(it.docs || {}).length + " sənəd" + (Object.keys(it.docs || {}).length ? ": " + esc2(Object.values(it.docs).map(d => d.t).join(", ")) : "") : ""}</div>
      <div class="adm-row">${r === RID ? '<span class="adm-chip ad">Hazırda açıqdır</span>' : '<button class="tool" data-a="open" type="button">Aç</button>'}<button class="tool" data-a="edit" type="button">✏️ Məlumat</button>${r !== "tarqovu" ? '<button class="tool primary" data-a="imp" type="button">📥 Excel-dən mal əlavə et</button><button class="tool" data-a="items" type="button">📋 Mallar və şəkillər</button><button class="tool" data-a="del" type="button">🗑 Sil</button>' : ""}</div>`;
    el.querySelector("h3").textContent = [x.brand, x.name].filter(Boolean).join(" · ") || r;
    el.querySelector(".m").textContent = [x.addr, x.sup ? "Təchizatçı: " + x.sup : "", x.project ? "Layihə " + x.project : ""].filter(Boolean).join(" · ") || "—";
    const on = (a, fn) => { const b = el.querySelector(`[data-a="${a}"]`); if (b) b.onclick = fn; };
    on("open", () => { try { localStorage.setItem("cur-rest", r); localStorage.setItem("tarqovu-section", "qebul"); } catch (e) {} location.reload(); });
    on("edit", () => editRest(r, x));
    on("imp", () => { adm.rid = r; adm.page = "import"; adm.imp = null; renderAdmin(); });
    on("items", () => { adm.rid = r; adm.page = "items"; renderAdmin(); });
    on("del", async () => {
      if (!confirm("“" + (x.name || r) + "” restoranı siyahıdan silinsin? İşçilər onu artıq görməyəcək. (Yoxlama qeydləri bazada qalır.)")) return;
      await FS.fs.setDoc(ydoc("_rests"), { items: { [r]: FS.fs.deleteField() } }, { merge: true }); toast("Silindi"); renderAdmin();
    });
    A$("#admRL").append(el);
  }
}
async function editRest(rid, x) {
  const fld = (n, l, v, ph) => `<label><span>${l}</span><input name="${n}" value="${esc2(v || "")}" placeholder="${esc2(ph || "")}"></label>`;
  const f = await admDialog(rid ? "Restoran məlumatı" : "Yeni restoran", `<div class="adm-f">${fld("brand", "Brend", x.brand ?? "Popeyes", "Məs.: Popeyes")}${fld("name", "Ad (filial)", x.name, "Məs.: Xətai filialı")}${fld("addr", "Ünvan", x.addr, "Məs.: Bakı, Xətai pr. 10")}${fld("sup", "Təchizatçı", x.sup ?? "Franke", "Məs.: Franke")}${fld("project", "Layihə / sifariş nömrəsi", x.project, "Məs.: 693107")}</div>`);
  if (!f) return;
  const v = n => f.querySelector(`[name="${n}"]`).value.trim();
  if (!v("name")) { toast("Restoranın adını yazın"); return editRest(rid, x); }
  const id = rid || newId(v("name"));
  const rec = { brand: v("brand"), name: v("name"), addr: v("addr"), sup: v("sup"), project: v("project"), slug: id === "tarqovu" ? "Tarqovu" : slugify(v("name")) };
  await FS.fs.setDoc(ydoc("_rests"), { items: { [id]: rec } }, { merge: true });
  toast(rid ? "Yadda saxlanıldı" : "Restoran yaradıldı. İndi Excel-dən malları əlavə edin.");
  if (!rid) { adm.rid = id; adm.page = "import"; adm.imp = null; }
  renderAdmin();
}

// =============================== people ===============================
async function renderUsers(req) {
  const [users, rests, cfgS] = await Promise.all([getMap("_users"), getMap("_rests"), FS.fs.getDoc(ydoc("_cfg"))]);
  const admins = (cfgS.data() || {}).admins || [], body = A$("#admBody");
  const rn = r => rests[r] ? [rests[r].brand, rests[r].name].filter(Boolean).join(" ") : null;
  body.innerHTML = `<div class="adm-row" style="margin-bottom:10px"><button class="tool primary" id="admNewU" type="button">+ Yeni istifadəçi</button></div><div id="admReq"></div><div id="admUL"></div>`;
  A$("#admNewU").onclick = () => newUser(rests);
  for (const [uid, q] of Object.entries(req)) {
    if (users[uid]) continue;
    const el = document.createElement("div"); el.className = "adm-card"; el.style.borderColor = "var(--warn)";
    el.innerHTML = `<h3>🙋 Giriş istəyir</h3><div class="m"></div><div class="adm-row"><button class="tool primary" data-a="ok" type="button">Təsdiqlə və restoran ver</button><button class="tool" data-a="no" type="button">Rədd et</button></div>`;
    el.querySelector(".m").textContent = (q.name || "Adsız") + " · " + q.email;
    el.querySelector('[data-a="ok"]').onclick = async () => {
      const f = await admDialog("Hansı restoranları görsün?", `<p class="m">${esc2(q.name || q.email)}</p>${restChecks(rests, [])}`); if (!f) return;
      await FS.fs.setDoc(ydoc("_users"), { items: { [uid]: { email: q.email, name: q.name || q.email, rests: checked(f) } } }, { merge: true });
      await FS.fs.setDoc(ydoc("_req"), { items: { [uid]: FS.fs.deleteField() } }, { merge: true }); toast("Təsdiqləndi"); renderAdmin();
    };
    el.querySelector('[data-a="no"]').onclick = async () => { await FS.fs.setDoc(ydoc("_req"), { items: { [uid]: FS.fs.deleteField() } }, { merge: true }); renderAdmin(); };
    A$("#admReq").append(el);
  }
  const list = Object.entries(users).sort((a, b) => (a[1].name || "").localeCompare(b[1].name || ""));
  for (const [uid, u] of list) {
    const isAd = admins.includes(uid), self = uid === ACCT.uid, el = document.createElement("div"); el.className = "adm-card";
    el.innerHTML = `<h3></h3><div class="m"></div><div class="adm-row">${isAd ? '<span class="adm-chip ad">Admin: bütün restoranlar</span>' : (u.rests || []).map(r => `<span class="adm-chip">${esc2(rn(r) || r + " (silinib)")}</span>`).join("") || '<span class="adm-chip">Restoran yoxdur</span>'}</div>
      <div class="adm-row"><button class="tool" data-a="r" type="button">🏬 Restoranlar</button><button class="tool" data-a="n" type="button">✏️ Ad</button>${self ? "" : `<button class="tool" data-a="ad" type="button">${isAd ? "Admin hüququnu götür" : "Admin et"}</button><button class="tool" data-a="x" type="button">🚫 Girişi bağla</button>`}</div>`;
    el.querySelector("h3").textContent = (u.name || "Adsız") + (self ? " (siz)" : ""); el.querySelector(".m").textContent = u.email;
    const on = (a, fn) => { const b = el.querySelector(`[data-a="${a}"]`); if (b) b.onclick = fn; };
    on("r", async () => { const f = await admDialog("Hansı restoranları görsün?", `<p class="m">${esc2(u.name)}</p>${restChecks(rests, u.rests || [])}`); if (!f) return;
      await FS.fs.setDoc(ydoc("_users"), { items: { [uid]: { rests: checked(f) } } }, { merge: true }); toast("Yadda saxlanıldı"); renderAdmin(); });
    on("n", async () => { const v = await formDialog("Ad, soyad", [{ label: "Ad", value: u.name }]); if (!v || !v[0]) return;
      await FS.fs.setDoc(ydoc("_users"), { items: { [uid]: { name: v[0] } } }, { merge: true }); renderAdmin(); });
    on("ad", async () => { if (!confirm(isAd ? "Admin hüququ götürülsün?" : (u.name || u.email) + " admin olsun? Admin bütün restoranları, istifadəçiləri və malları idarə edir.")) return;
      await FS.fs.updateDoc(ydoc("_cfg"), { admins: isAd ? FS.fs.arrayRemove(uid) : FS.fs.arrayUnion(uid) }); renderAdmin(); });
    on("x", async () => { if (!confirm((u.name || u.email) + " sayta artıq girə bilməsin? (Yazdığı qeydlər qalır.)")) return;
      if (isAd) await FS.fs.updateDoc(ydoc("_cfg"), { admins: FS.fs.arrayRemove(uid) });
      await FS.fs.setDoc(ydoc("_users"), { items: { [uid]: FS.fs.deleteField() } }, { merge: true }); toast("Giriş bağlandı"); renderAdmin(); });
    A$("#admUL").append(el);
  }
}
const genPass = () => { const c = "abcdefghjkmnpqrstuvwxyz23456789"; let s = ""; const a = crypto.getRandomValues(new Uint32Array(8)); a.forEach(x => s += c[x % c.length]); return s; };
async function createAccount(email, pass, name) {
  const { app, au } = FS;
  if (!FS.creator) { const ap = app.initializeApp(FS.conf, "creator"); FS.creator = au.initializeAuth(ap, { persistence: au.inMemoryPersistence }); if (window.__EMU) au.connectAuthEmulator(FS.creator, "http://127.0.0.1:9099", { disableWarnings: true }); }
  const c = await au.createUserWithEmailAndPassword(FS.creator, email, pass); await au.updateProfile(c.user, { displayName: name });
  const uid = c.user.uid; await au.signOut(FS.creator); return uid;
}
async function newUser(rests) {
  const f = await admDialog("Yeni istifadəçi", `<div class="adm-f"><label><span>Ad, soyad</span><input name="n" autocomplete="off"></label><label><span>E-poçt</span><input name="e" type="email" autocomplete="off"></label><label><span>Müvəqqəti parol (özü dəyişə bilər)</span><input name="p" value="${genPass()}" autocomplete="off"></label><b style="font-size:13px">Restoranlar</b>${restChecks(rests, RID && rests[RID] ? [RID] : [])}</div>`, "Hesabı yarat");
  if (!f) return;
  const v = n => f.querySelector(`[name="${n}"]`).value.trim();
  if (!v("n") || !v("e") || v("p").length < 6) { toast("Ad, e-poçt və ən azı 6 simvollu parol lazımdır"); return; }
  busy(true);
  try {
    const uid = await createAccount(v("e"), v("p"), v("n"));
    await FS.fs.setDoc(ydoc("_users"), { items: { [uid]: { email: v("e"), name: v("n"), rests: checked(f) } } }, { merge: true });
    busy(false); renderAdmin(); shareLogin(v("n"), v("e"), v("p"));
  } catch (e) { busy(false); toast(e.code === "auth/email-already-in-use" ? "Bu e-poçtla hesab artıq var: o, saytda “Qeydiyyat” ilə yox, “Daxil ol” ilə girsin; giriş istəyi burada görünəcək." : authMsg(e)); }
}
function shareLogin(name, email, pass) {
  const url = location.origin + location.pathname;
  const txt = `Salam, ${name}! Avadanlıq yoxlaması saytına giriş:\n${url}\nE-poçt: ${email}\nParol: ${pass}\nParolu dəyişmək üçün giriş səhifəsində “Parolu unutmusunuz?” basın.`;
  admDialog("Giriş məlumatını göndərin", `<p class="m">Hesab yaradıldı. Bu mətni işçiyə göndərin:</p><textarea readonly>${esc2(txt)}</textarea><div class="adm-row"><button class="tool" type="button" id="admCp">📋 Kopyala</button><a class="tool" href="https://wa.me/?text=${encodeURIComponent(txt)}" target="_blank" rel="noopener">WhatsApp</a></div>`, "").then(() => {});
  setTimeout(() => { const b = document.getElementById("admCp"); if (b) b.onclick = async () => { try { await navigator.clipboard.writeText(txt); toast("Kopyalandı"); } catch (e) { toast("Mətni seçib kopyalayın"); } }; }, 50);
}
function busy(on) { document.body.style.cursor = on ? "progress" : ""; if (on) toast("Gözləyin…"); }

// =============================== Excel import ===============================
const FIELDS = [
  ["doc", "Sənəd / qaimə nömrəsi", ["invoice no", "invoice number", "invoice", "qaimə", "qaimə №", "sənəd", "sənəd №", "document", "order no", "sifariş №"]],
  ["store", "Restoran / filial (süzgəc)", ["delivery store", "store", "filial", "restoran", "mağaza"]],
  ["sec", "Bölmə", ["section", "bölmə", "category", "kateqoriya", "zone", "zona"]],
  ["line", "Sətir №", ["line #", "line no", "line", "sətir", "sətir №", "pos", "pos.", "position", "item #"]],
  ["part", "Kod", ["part no", "part number", "part no.", "kod", "article", "article no", "artikel", "item no", "material", "sku", "model"]],
  ["code", "Sistem kodu", ["item code per the system", "system code", "sistem kodu", "item code"]],
  ["en", "Ad (orijinal)", ["item / service delivered", "item", "description", "item description", "name", "ad (en)", "ad", "məhsul", "product", "mal", "malın adı"]],
  ["az", "Ad (Azərbaycanca)", ["ad (az)", "tərcümə", "tərcümə (az)", "azərbaycanca"]],
  ["spec", "Xüsusiyyətlər", ["specification", "specifications", "xüsusiyyətlər", "spec", "details", "texniki"]],
  ["qty", "Say", ["quantity", "qty", "say", "miqdar", "ədəd", "qty."]],
  ["uom", "Vahid", ["uom", "unit of measure", "vahid", "ölçü vahidi"]],
  ["unit", "Vahid qiymət", ["unit price", "price", "qiymət", "vahid qiymət", "price per unit", "net price"]],
  ["total", "Cəmi", ["total", "amount", "cəmi", "məbləğ", "total price", "line total", "net amount"]],
  ["bc", "Barkod", ["barcode", "ean", "barkod", "gtin"]]
];
const DOC_T = { Sifariş: "Sif.", Təklif: "Təkl.", Qaimə: "Qaimə", Siyahı: "Siy." };
const normH = v => String(v ?? "").toLowerCase().replace(/\s+/g, " ").trim();
const toNum = v => { if (typeof v === "number") return v; let t = String(v ?? "").replace(/[\s €$₼]|EUR|AZN/gi, ""); if (!t) return 0;
  if (t.includes(",") && t.includes(".")) t = t.lastIndexOf(",") > t.lastIndexOf(".") ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, ""); else t = t.replace(",", "."); const n = parseFloat(t); return isFinite(n) ? n : 0; };
function guessMap(head) {
  const cand = [];
  head.forEach((h, c) => { const t = normH(h); if (!t) return; for (const [f, , syn] of FIELDS) for (const s of syn) { if (t === s) cand.push([1000 + s.length, f, c]); else if (s.length > 2 && t.startsWith(s)) cand.push([100 + s.length, f, c]); else if (s.length > 2 && t.includes(s)) cand.push([s.length, f, c]); } });
  cand.sort((a, b) => b[0] - a[0]); const map = {}, used = new Set();
  for (const [, f, c] of cand) if (!(f in map) && !used.has(c)) { map[f] = c; used.add(c); }
  return map;
}
function analyse(wb) { // best sheet and header row
  let best = null;
  for (const name of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: "" });
    for (let r = 0; r < Math.min(rows.length, 30); r++) { const m = guessMap(rows[r]), sc = Object.keys(m).length + ("en" in m ? 2 : 0) + ("qty" in m ? 1 : 0);
      if (sc >= 3 && (!best || sc > best.sc || (sc === best.sc && rows.length > best.rows.length))) best = { sheet: name, hr: r, rows, map: m, sc }; }
  }
  return best;
}
function renderImport(rid) {
  const body = A$("#admBody"), I = adm.imp;
  const back = `<div class="adm-row" style="margin-bottom:10px"><button class="tool" id="admBack" type="button">← Restoranlar</button><b id="admRN"></b></div>`;
  getMap("_rests").then(r => { const x = r[rid] || {}; const e = A$("#admRN"); if (e) e.textContent = "📥 " + ([x.brand, x.name].filter(Boolean).join(" · ") || rid); });
  if (!I) {
    body.innerHTML = back + `<div class="adm-card"><h3>1. Excel faylını seçin</h3>
      <p class="m">Franke-nin qaimə faylı (“List of invoices item codes”), sifariş/təklifin Excel variantı və ya şablonumuz. Sayt sütunları özü tanıyır, sonra yoxlayıb düzəldə bilərsiniz.</p>
      <div class="adm-row"><label class="tool primary" style="cursor:pointer">📂 Fayl seç<input type="file" id="admFile" accept=".xlsx,.xls,.csv" hidden></label><button class="tool" id="admTpl" type="button">⬇️ Boş şablon (Excel)</button></div>
      <p class="adm-note">PDF sənəd varsa: Franke-dən həmin sənədin Excel variantını istəyin, ya da PDF-i Excel-ə çevirin (məs. Adobe Acrobat “Export PDF → Excel”) və ya şablona köçürün.</p></div>`;
    A$("#admTpl").onclick = downloadTemplate;
    A$("#admFile").onchange = async e => {
      const file = e.target.files[0]; if (!file) return;
      try { const wb = XLSX.read(await file.arrayBuffer(), { type: "array" }); const b = analyse(wb);
        if (!b) { toast("Faylda başlıq sətri tapılmadı (Ad, Kod, Say kimi sütunlar)"); return; }
        adm.imp = Object.assign(b, { wb, file: file.name, type: "doc" in b.map ? "Qaimə" : "Sifariş", title: "", no: "", store: "" }); renderImport(rid);
      } catch (x) { console.warn(x); toast("Fayl oxunmadı: " + (x.message || x)); }
    };
  } else {
    const head = I.rows[I.hr], opt = (f, sel) => `<select data-f="${f}"><option value="">— yoxdur —</option>${head.map((h, c) => `<option value="${c}" ${sel === c ? "selected" : ""}>${esc2(String(h || "Sütun " + (c + 1)))}</option>`).join("")}</select>`;
    const stores = "store" in I.map ? [...new Set(I.rows.slice(I.hr + 1).map(r => String(r[I.map.store] || "").trim()).filter(Boolean))].sort() : [];
    const parsed = buildRows(I, rid), tot = parsed.rows.reduce((a, r) => a + r.total, 0);
    body.innerHTML = back + `<div class="adm-card"><h3>2. Sütunları yoxlayın</h3><p class="m">Fayl: ${esc2(I.file)} · vərəq “${esc2(I.sheet)}” · başlıq ${I.hr + 1}-ci sətirdə</p>
      <div class="adm-map">${FIELDS.map(([f, l]) => `<label class="adm-f"><span>${l}${f === "en" ? " *" : ""}</span>${opt(f, I.map[f])}</label>`).join("")}</div></div>
      <div class="adm-card"><h3>3. Sənəd</h3><div class="adm-map">
        <label class="adm-f"><span>Sənədin növü</span><select id="admType">${Object.keys(DOC_T).map(t => `<option ${I.type === t ? "selected" : ""}>${t}</option>`).join("")}</select></label>
        ${"doc" in I.map ? `<p class="m">Hər “${esc2(head[I.map.doc])}” nömrəsi ayrıca sənəd olacaq (${Object.keys(parsed.docs).length} sənəd).</p>` : `<label class="adm-f"><span>Sənədin nömrəsi</span><input type="text" id="admNo" value="${esc2(I.no)}" placeholder="Məs.: 9152632"></label>`}
        ${stores.length ? `<label class="adm-f"><span>Yalnız bu restoranın sətirləri</span><select id="admStore"><option value="">Hamısı (${stores.length} restoran)</option>${stores.map(s => `<option ${I.store === s ? "selected" : ""}>${esc2(s)}</option>`).join("")}</select></label>` : ""}
      </div></div>
      <div class="adm-card"><h3>4. Ön baxış: ${parsed.rows.length} mal · ${money(tot)}</h3>${parsed.rows.length ? "" : '<p class="lock-err">Heç bir sətir alınmadı: “Ad” sütununu seçin.</p>'}
        <div class="adm-tw"><table class="adm-t"><thead><tr><th>Sənəd</th><th>Bölmə</th><th>Sətir</th><th>Kod</th><th>Ad</th><th>Say</th><th>Qiymət</th><th>Cəmi</th></tr></thead><tbody>${parsed.rows.slice(0, 60).map(r => `<tr><td>${esc2(parsed.docs[r.src].t)}</td><td>${esc2(r.sec)}</td><td>${esc2(r.line)}</td><td>${esc2(r.part)}</td><td>${esc2(r.az)}${r.az !== r.en ? `<div class="m">${esc2(r.en)}</div>` : ""}</td><td class="n">${num(r.qty)} ${esc2(r.uom)}</td><td class="n">${money(r.unit)}</td><td class="n">${money(r.total)}</td></tr>`).join("")}</tbody></table></div>
        ${parsed.rows.length > 60 ? `<p class="m">… və daha ${parsed.rows.length - 60} sətir</p>` : ""}
        <div class="adm-row"><button class="tool primary" id="admSave" type="button" ${parsed.rows.length ? "" : "disabled"}>✅ Restorana əlavə et</button><button class="tool" id="admRe" type="button">Başqa fayl</button></div></div>`;
    body.querySelectorAll("select[data-f]").forEach(s => s.onchange = () => { const f = s.dataset.f; if (s.value === "") delete I.map[f]; else { for (const k in I.map) if (I.map[k] === +s.value) delete I.map[k]; I.map[f] = +s.value; } renderImport(rid); });
    A$("#admType").onchange = e => { I.type = e.target.value; renderImport(rid); };
    if (A$("#admNo")) A$("#admNo").onchange = e => { I.no = e.target.value.trim(); renderImport(rid); };
    if (A$("#admStore")) A$("#admStore").onchange = e => { I.store = e.target.value; renderImport(rid); };
    A$("#admRe").onclick = () => { adm.imp = null; renderImport(rid); };
    A$("#admSave").onclick = () => saveImport(rid, buildRows(I, rid));
  }
  A$("#admBack").onclick = () => { adm.page = "list"; adm.imp = null; renderAdmin(); };
}
function buildRows(I, rid) {
  const m = I.map, cell = (r, f) => f in m ? r[m[f]] : "", str = v => String(v ?? "").trim();
  const docs = {}, rows = [], seen = new Set(), stamp = new Date().toLocaleDateString("az");
  const docOf = no => { no = str(no).replace(/(-0)+$/, ""); const key = "d" + (str(no).replace(/[^0-9A-Za-z]/g, "").slice(0, 24) || Date.now().toString(36));
    if (!docs[key]) docs[key] = { t: (I.type + " " + str(no)).trim(), d: I.file + " · idxal " + stamp, w: [I.type, DOC_T[I.type], str(no)] }; return key; };
  for (const r of I.rows.slice(I.hr + 1)) {
    const en = str(cell(r, "en")), part = str(cell(r, "part")); if (!en && !part) continue;
    if (I.store && str(cell(r, "store")) !== I.store) continue;
    const qty = toNum(cell(r, "qty")) || ("qty" in m ? 0 : 1); let unit = toNum(cell(r, "unit")), total = toNum(cell(r, "total"));
    if (!unit && total && qty) unit = total / qty; if (!total) total = Math.round(qty * unit * 100) / 100;
    if (/^(total|cəmi|yekun|subtotal)\b/i.test(en) && !part) continue;
    const src = docOf("doc" in m ? cell(r, "doc") : I.no), line = str(cell(r, "line")) || String(rows.filter(x => x.src === src).length + 1);
    let k = src + "-" + line + "-" + part.replace(/[^0-9A-Za-z]/g, "").slice(0, 20); while (seen.has(k)) k += "x"; seen.add(k);
    const az = str(cell(r, "az"));
    rows.push({ k, src, sec: str(cell(r, "sec")) || "Ümumi", line: /^\d+$/.test(line) ? +line : line, part, en: en || part, az: az || en || part, spec: str(cell(r, "spec")), qty, uom: str(cell(r, "uom")) || "EA", unit: Math.round(unit * 100) / 100, total, page: "",
      inv: I.type === "Qaimə" ? str("doc" in m ? cell(r, "doc") : I.no).replace(/(-0)+$/, "") : "", code: str(cell(r, "code")), bc: str(cell(r, "bc")) });
  }
  for (const d in docs) docs[d].total = Math.round(rows.filter(r => r.src === d).reduce((a, r) => a + r.total, 0) * 100) / 100;
  for (const d in docs) if (!rows.some(r => r.src === d)) delete docs[d];
  return { rows, docs };
}
async function saveImport(rid, p) {
  const cur = await getItems(rid), rows = cur.rows || [], docs = cur.docs || {};
  const again = Object.keys(p.docs).filter(d => docs[d]);
  if (again.length && !confirm("Bu sənəd(lər) artıq var: " + again.map(d => docs[d].t).join(", ") + ".\nKöhnə sətirləri yenisi ilə əvəz edək? (Yoxlama qeydləri eyni sətirlərdə qalır.)")) return;
  const keep = rows.filter(r => !p.docs[r.src]);
  const next = { rows: keep.concat(p.rows), docs: Object.assign({}, docs, p.docs), imgN: cur.imgN || 0, groups: cur.groups || [], updatedAt: FS.fs.serverTimestamp() };
  const size = JSON.stringify(next).length; if (size > 900000) { toast("Siyahı çox böyükdür (" + Math.round(size / 1000) + " KB). Faylı hissələrə bölün."); return; }
  await FS.fs.setDoc(ydoc("r_" + rid + "_items"), next);
  toast(p.rows.length + " mal əlavə olundu"); adm.imp = null; adm.page = "items"; renderAdmin();
}
function downloadTemplate() {
  const head = ["Sənəd", "Bölmə", "Sətir", "Kod", "Ad (EN)", "Ad (AZ)", "Xüsusiyyətlər", "Say", "Vahid", "Vahid qiymət", "Barkod"];
  const ws = XLSX.utils.aoa_to_sheet([head, ["9152632", "Fritür zonası", 10, "6050323", "Fry Hood 3-Vat", "Fritür üçün aspirator", "Ansul yanğınsöndürmə ilə", 1, "EA", 6420.5, ""]]);
  ws["!cols"] = [12, 18, 7, 14, 36, 36, 40, 7, 7, 12, 16].map(w => ({ wch: w }));
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "Mallar");
  offerFile(new Blob([XLSX.write(wb, { bookType: "xlsx", type: "array" })], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), "Mallar_sablon.xlsx");
}

// =============================== goods editor (names, pictures, delete) ===============================
async function renderItems(rid) {
  const body = A$("#admBody"), cur = await getItems(rid), rows = cur.rows || [], docs = cur.docs || {};
  const imgs = {}; const sizes = [];
  for (let i = 0; i < (cur.imgN || 0); i++) { const s = await FS.fs.getDoc(ydoc("r_" + rid + "_img_" + i)); const it = (s.data() || {}).items || {}; Object.assign(imgs, it); sizes[i] = JSON.stringify(it).length; }
  body.innerHTML = `<div class="adm-row" style="margin-bottom:10px"><button class="tool" id="admBack" type="button">← Restoranlar</button><button class="tool primary" id="admImp" type="button">📥 Excel-dən əlavə et</button><button class="tool" id="admSv" type="button" disabled>💾 Adları yadda saxla</button></div>
    ${Object.keys(docs).length ? "" : '<p class="empty">Hələ mal yoxdur. Excel faylı ilə əlavə edin.</p>'}
    ${Object.entries(docs).map(([d, x]) => `<div class="adm-card"><div class="adm-row" style="justify-content:space-between"><h3>${esc2(x.t)}</h3><button class="tool" data-deldoc="${esc2(d)}" type="button">🗑 Sənədi sil</button></div><div class="m">${esc2(x.d || "")} · ${rows.filter(r => r.src === d).length} mal · ${money(x.total || 0)}</div>
      <div class="adm-tw"><table class="adm-t"><thead><tr><th>Şəkil</th><th>Sətir</th><th>Kod</th><th>Ad (Azərbaycanca) / orijinal</th><th>Say</th><th></th></tr></thead><tbody>${rows.filter(r => r.src === d).map(r => `<tr data-k="${esc2(r.k)}"><td><button type="button" class="adm-im" title="Şəkil əlavə et" ${imgs[r.k] ? `style="background-image:url('${imgs[r.k]}')"` : ""}>${imgs[r.k] ? "" : "📷"}</button></td><td>${esc2(r.line)}</td><td>${esc2(r.part)}</td><td><input type="text" value="${esc2(r.az)}"><div class="m">${esc2(r.en)}</div></td><td class="n">${num(r.qty)} ${esc2(r.uom)}</td><td><button type="button" class="tool" data-del>✕</button></td></tr>`).join("")}</tbody></table></div></div>`).join("")}
    <p class="adm-note">Ad dəyişikliyi işçilərin ekranında “💾 Adları yadda saxla” basandan sonra görünür. Şəkil seçən kimi saxlanır. Sətri silmək həmin sətrin yoxlama qeydlərini silmir.</p>`;
  const dirty = () => A$("#admSv").disabled = false;
  A$("#admBack").onclick = () => { adm.page = "list"; renderAdmin(); };
  A$("#admImp").onclick = () => { adm.page = "import"; adm.imp = null; renderAdmin(); };
  body.querySelectorAll("tr[data-k] input").forEach(i => i.oninput = dirty);
  A$("#admSv").onclick = async () => {
    const az = {}; body.querySelectorAll("tr[data-k]").forEach(tr => az[tr.dataset.k] = tr.querySelector("input").value.trim());
    const fresh = await getItems(rid); fresh.rows = (fresh.rows || []).map(r => az[r.k] ? Object.assign(r, { az: az[r.k] }) : r);
    await FS.fs.setDoc(ydoc("r_" + rid + "_items"), Object.assign(fresh, { updatedAt: FS.fs.serverTimestamp() })); toast("Adlar yadda saxlanıldı"); A$("#admSv").disabled = true;
  };
  body.querySelectorAll("[data-del]").forEach(b => b.onclick = async () => {
    const k = b.closest("tr").dataset.k; if (!confirm("Bu sətir siyahıdan silinsin?")) return;
    const fresh = await getItems(rid); fresh.rows = (fresh.rows || []).filter(r => r.k !== k);
    await FS.fs.setDoc(ydoc("r_" + rid + "_items"), Object.assign(fresh, { updatedAt: FS.fs.serverTimestamp() })); b.closest("tr").remove(); toast("Silindi");
  });
  body.querySelectorAll("[data-deldoc]").forEach(b => b.onclick = async () => {
    const d = b.dataset.deldoc; if (!confirm("“" + docs[d].t + "” sənədi və onun bütün malları siyahıdan silinsin?")) return;
    const fresh = await getItems(rid); fresh.rows = (fresh.rows || []).filter(r => r.src !== d); delete fresh.docs[d];
    await FS.fs.setDoc(ydoc("r_" + rid + "_items"), Object.assign(fresh, { updatedAt: FS.fs.serverTimestamp() })); renderAdmin();
  });
  body.querySelectorAll(".adm-im").forEach(b => b.onclick = () => {
    const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*";
    inp.onchange = async () => {
      const f = inp.files[0]; if (!f) return; const k = b.closest("tr").dataset.k;
      const url = await shrinkImg(f, 360); let i = sizes.findIndex(s => s + url.length < 850000);
      const fresh = await getItems(rid);
      if (i < 0) { i = fresh.imgN || 0; sizes[i] = 0; await FS.fs.setDoc(ydoc("r_" + rid + "_items"), { imgN: i + 1 }, { merge: true }); }
      await FS.fs.setDoc(ydoc("r_" + rid + "_img_" + i), { items: { [k]: url } }, { merge: true }); sizes[i] += url.length;
      b.style.backgroundImage = `url('${url}')`; b.textContent = ""; toast("Şəkil saxlanıldı");
    };
    inp.click();
  });
}
async function shrinkImg(file, max) {
  const bmp = await createImageBitmap(file).catch(() => null), im = bmp || await new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = URL.createObjectURL(file); });
  const k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement("canvas"); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
  const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); return c.toDataURL("image/jpeg", .8);
}

// =============================== help ===============================
function renderHelp() {
  A$("#admBody").innerHTML = `<div class="adm-card"><h3>Admin üçün qısa təlimat</h3><ol style="margin:0;padding-left:20px;display:grid;gap:6px;font-size:14px">
    <li><b>Yeni restoran:</b> “🏬 Restoranlar → + Yeni restoran”. Ad, ünvan, təchizatçı və layihə nömrəsini yazın.</li>
    <li><b>Malların siyahısı:</b> restoranın kartında “📥 Excel-dən mal əlavə et”. Franke-nin qaimə faylını və ya sifarişin Excel variantını seçin. Sayt sütunları özü tanıyır: yoxlayın, lazımsa dəyişin, “✅ Restorana əlavə et” basın. Qaimə faylında bir neçə restoran varsa, “Yalnız bu restoranın sətirləri” ilə öz restoranınızı seçin.</li>
    <li><b>PDF sənəd:</b> Franke-dən Excel variantını istəyin və ya PDF-i Excel-ə çevirin. Lazım olsa “⬇️ Boş şablon”u doldurub yükləyin.</li>
    <li><b>Adlar və şəkillər:</b> “📋 Mallar və şəkillər”: Azərbaycanca adı düzəldin, 📷 ilə şəkil əlavə edin (telefonla çəkmək olar).</li>
    <li><b>İşçilər:</b> “👥 İstifadəçilər → + Yeni istifadəçi”. Ad, e-poçt, restoranları seçin. Çıxan mətni (e-poçt və parol) işçiyə WhatsApp ilə göndərin. İşçi özü “Qeydiyyat” edibsə, burada “Giriş istəyir” kimi görünür: təsdiqləyin.</li>
    <li><b>İşdən çıxan işçi:</b> “🚫 Girişi bağla”. Onun yazdığı qeydlər qalır.</li>
    <li><b>Restoranlar arasında keçid:</b> səhifənin yuxarısındakı “🏬” seçimi.</li>
    <li><b>Parolu unudan:</b> giriş səhifəsində “Parolu unutmusunuz?” basır, e-poçtuna keçid gəlir.</li></ol></div>`;
}
