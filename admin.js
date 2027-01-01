/* ⚙️ İdarə (admin only): restaurants, people, and each restaurant's list of goods (Excel import + editor + pictures).
   Writes: yoxlama/_rests, _users, _cfg (admins, logins) and yoxlama/r_<rid>_items, r_<rid>_img_<n>. */
"use strict";
let adm = { tab: "rest", rid: null, page: "list", imp: null };
const A$ = sel => $("adminView").querySelector(sel);
const getItems = async (rid) => { const s = await FS.fs.getDoc(ydoc("r_" + rid + "_items")); return s.exists() ? s.data() : { rows: [], docs: {}, imgN: 0 }; };
const getMap = async n => ((await FS.fs.getDoc(ydoc(n))).data() || {}).items || {};
const slugify = t => (t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ə/gi, "e").replace(/ı/g, "i").replace(/[^A-Za-z0-9]+/g, " ").trim().split(" ")[0] || "Restoran";
const newId = name => (slugify(name).toLowerCase().slice(0, 12) || "r") + Date.now().toString(36).slice(-4);

// ---------- a small dialog: html body, resolves with the form element (or null) ----------
function admDialog(title, html, okText = "Yadda saxla", init) {
  return new Promise(done => {
    const d = document.createElement("dialog"); d.className = "adm-dlg";
    d.innerHTML = `<form method="dialog"><b style="font:700 16px var(--f-display)"></b>${html}<div class="adm-row" style="justify-content:flex-end"><button class="tool" value="x" type="button">Bağla</button>${okText ? `<button class="tool primary" value="ok">${okText}</button>` : ""}</div></form>`;
    d.querySelector("b").textContent = title;
    d.querySelector('[value="x"]').onclick = () => d.close("x");
    d.addEventListener("close", () => { const f = d.returnValue === "ok" ? d.querySelector("form") : null; setTimeout(() => d.remove(), 0); done(f); });
    document.body.append(d); if (init) init(d); d.showModal();
  });
}
const restChecks = (rests, chosen) => Object.entries(rests).map(([r, x]) => `<label class="ck"><input type="checkbox" name="r" value="${esc2(r)}" ${chosen.includes(r) ? "checked" : ""}> ${esc2([x.brand, x.name].filter(Boolean).join(" ") || r)}</label>`).join("") || "<p>Hələ restoran yoxdur.</p>";
const checked = f => [...f.querySelectorAll('input[name="r"]:checked')].map(i => i.value);

window.renderAdmin = async function () {
  const box = $("adminView");
  if (!window.ACCT?.admin) { box.innerHTML = '<div class="wrap"><p class="empty">Bu bölmə yalnız admin üçündür.</p></div>'; return; }
  if (!window.FS || !FS.db) { box.innerHTML = '<div class="wrap"><p class="empty">Bazaya qoşulur…</p></div>'; return; }
  box.innerHTML = `<div class="wrap adm"><div class="adm-tabs seg" role="group"><button type="button" data-t="rest" aria-pressed="${adm.tab === "rest"}">📁 Qovluqlar</button><button type="button" data-t="users" aria-pressed="${adm.tab === "users"}">👥 İstifadəçilər</button><button type="button" data-t="help" aria-pressed="${adm.tab === "help"}">❔ Təlimat</button></div><div id="admBody"><p class="empty">Yüklənir…</p></div></div>`;
  box.querySelectorAll("[data-t]").forEach(b => b.onclick = () => { adm.tab = b.dataset.t; adm.page = "list"; renderAdmin(); });
  try {
    if (adm.tab === "users") return await renderUsers();
    if (adm.tab === "help") return renderHelp();
    if (adm.page === "items") return await renderItems(adm.rid);
    if (adm.page === "import") return renderImport(adm.rid);
    await renderRests();
  } catch (e) { console.warn(e); A$("#admBody").innerHTML = `<p class="lock-err">Xəta: ${esc2(authMsg(e))}</p>`; }
};

// =============================== restaurants ===============================
async function renderRests() {
  const rests = await getMap("_rests"), body = A$("#admBody");
  body.innerHTML = `<div class="adm-row" style="margin-bottom:10px"><button class="tool primary" id="admNewR" type="button">+ Yeni qovluq</button></div><div id="admRL"></div>`;
  A$("#admNewR").onclick = () => editRest(null, {});
  const ids = Object.keys(rests).sort((a, b) => a === "tarqovu" ? -1 : b === "tarqovu" ? 1 : (rests[a].name || "").localeCompare(rests[b].name || ""));
  for (const r of ids) {
    const x = rests[r], el = document.createElement("div"); el.className = "adm-card";
    const it = r === "tarqovu" ? null : await getItems(r).catch(() => null);
    el.innerHTML = `<h3></h3><div class="m"></div><div class="m">${r === "tarqovu" ? "Malların siyahısı saytın içindədir (Franke sifariş 9152632 və təklif 9150395)." : it ? (it.rows || []).length + " mal · " + Object.keys(it.docs || {}).length + " sənəd" + (Object.keys(it.docs || {}).length ? ": " + esc2(Object.values(it.docs).map(d => d.t).join(", ")) : "") : ""}</div>
      <div class="adm-row">${r === RID ? '<span class="adm-chip ad">Hazırda açıqdır</span>' : '<button class="tool" data-a="open" type="button">Aç</button>'}<button class="tool" data-a="edit" type="button">✏️ Məlumat</button>${r !== "tarqovu" ? '<button class="tool primary" data-a="imp" type="button">📥 Excel-dən mal əlavə et</button><button class="tool" data-a="items" type="button">📋 Mallar və şəkillər</button><button class="tool" data-a="del" type="button">🗑 Sil</button>' : ""}</div>`;
    el.querySelector("h3").textContent = "📁 " + (r === "tarqovu" ? folderName(r) + " · " : "") + ([x.brand, x.name].filter(Boolean).join(" · ") || r);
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
  const f = await admDialog(rid ? "Qovluq (restoran) məlumatı" : "Yeni qovluq (restoran açılışı)", `<div class="adm-f">${fld("brand", "Brend", x.brand ?? "Popeyes", "Məs.: Popeyes")}${fld("name", "Ad (filial)", x.name, "Məs.: Xətai filialı")}${fld("addr", "Ünvan", x.addr, "Məs.: Bakı, Xətai pr. 10")}${fld("sup", "Təchizatçı", x.sup ?? "Franke", "Məs.: Franke")}${fld("project", "Layihə / sifariş nömrəsi", x.project, "Məs.: 693107")}</div>`);
  if (!f) return;
  const v = n => f.querySelector(`[name="${n}"]`).value.trim();
  if (!v("name")) { toast("Restoranın adını yazın"); return editRest(rid, x); }
  const id = rid || newId(v("name"));
  const rec = { brand: v("brand"), name: v("name"), addr: v("addr"), sup: v("sup"), project: v("project"), slug: id === "tarqovu" ? "Tarqovu" : slugify(v("name")) };
  await FS.fs.setDoc(ydoc("_rests"), { items: { [id]: rec } }, { merge: true });
  toast(rid ? "Yadda saxlanıldı" : "Qovluq yaradıldı. İndi Excel və ya PDF-dən malları əlavə edin.");
  if (!rid) { adm.rid = id; adm.page = "import"; adm.imp = null; }
  renderAdmin();
}

// =============================== people (müsahibə-style) ===============================
// Admin rights live in _cfg.admins (the Firestore rules read them); role/username in _users are for the list.
// A username account is a Firebase account <username>@tarqovu.app (never shown); _cfg.logins {username:{e,n,r}} fills the sign-in list.
const restLabel = (rests, r) => rests[r] ? [rests[r].brand, rests[r].name].filter(Boolean).join(" ") : null;
const loginLabel = (role, rs, rests) => role === "admin" ? "Admin" : rs.length ? (rs[0] === "tarqovu" ? LEGACY_FOLDER : rests[rs[0]] ? rests[rs[0]].name || restLabel(rests, rs[0]) : "") + (rs.length > 1 ? " +" + (rs.length - 1) : "") : "";
async function putLogin(uname, rec) { if (uname) await FS.fs.setDoc(ydoc("_cfg"), { logins: { [uname]: rec || FS.fs.deleteField() } }, { merge: true }); }
const unameTaken = async un => !!(((FS.cfg || {}).logins || {})[un] || Object.values(await getMap("_users")).some(x => x.username === un));
const UNAME_RULE = "İstifadəçi adı: latın hərfləri, rəqəm, nöqtə, “-”, “_” (2–30 simvol)";
async function renderUsers() {
  const [users, rests, cfgS] = await Promise.all([getMap("_users"), getMap("_rests"), FS.fs.getDoc(ydoc("_cfg"))]);
  const cfg = cfgS.data() || {}, admins = cfg.admins || [], body = A$("#admBody");
  const rn = r => r === "tarqovu" ? LEGACY_FOLDER : restLabel(rests, r);
  body.innerHTML = `<div class="adm-row u-top"><button class="tool primary" id="admNewU" type="button">+ Yeni istifadəçi</button><span class="m">Giriş: istifadəçi adı + parol. Admin bütün qovluqları görür, restoran istifadəçisi yalnız ona verilən qovluqları.</span></div><div class="ulist" id="admUL"></div>`;
  A$("#admNewU").onclick = () => editUser(null, {}, rests, admins);
  const list = Object.entries(users).sort((a, b) => (admins.includes(b[0]) - admins.includes(a[0])) || (a[1].name || "").localeCompare(b[1].name || ""));
  if (!list.length) A$("#admUL").innerHTML = '<p class="empty">Hələ istifadəçi yoxdur.</p>';
  for (const [uid, u] of list) {
    const isAd = admins.includes(uid), self = uid === ACCT.uid, rs = (u.rests || []);
    const el = document.createElement("div"); el.className = "urow";
    el.innerHTML = `<span class="ava${isAd ? " adm" : ""}"></span><div class="nm"><b></b><small></small><div class="uchips">${isAd ? '<span class="adm-chip ad">Admin · bütün qovluqlar</span>' : rs.map(r => `<span class="adm-chip">📁 ${esc2(rn(r) || r + " (silinib)")}</span>`).join("") || '<span class="adm-chip warn">Qovluq yoxdur: giriş yoxdur</span>'}</div></div>
      <div class="uact"><button class="tool" data-a="e" type="button" title="Redaktə">✏️<span> Redaktə</span></button><button class="tool" data-a="p" type="button" title="Yeni parol">🔑<span> Parol</span></button>${self ? "" : `<button class="tool" data-a="as" type="button" title="Onun kimi bax (parolsuz)"${!isAd && !rs.length ? " disabled" : ""}>👁<span> Hesaba keç</span></button><button class="tool" data-a="x" type="button" title="Sil" aria-label="Sil">🗑</button>`}</div>`;
    el.querySelector(".ava").textContent = initials(u.name || u.username || "?");
    el.querySelector("b").textContent = (u.name || "Adsız") + (self ? " (siz)" : "");
    el.querySelector("small").textContent = (u.username ? "@" + u.username : "köhnə hesab · 🔑 ilə istifadəçi adı verin") + " · " + (isAd ? "Admin" : "Restoran");
    const on = (a, fn) => { const b = el.querySelector(`[data-a="${a}"]`); if (b) b.onclick = fn; };
    on("e", () => editUser(uid, u, rests, admins));
    on("p", () => newPassword(uid, u, isAd));
    on("as", () => viewAs(uid));
    on("x", async () => {
      if (!confirm((u.name || u.username || "İstifadəçi") + " silinsin? Sayta artıq girə bilməyəcək. (Yazdığı qeydlər qalır.)")) return;
      busy(true);
      try {
        if (isAd) await FS.fs.updateDoc(ydoc("_cfg"), { admins: FS.fs.arrayRemove(uid) });
        await putLogin(u.username, null);
        await FS.fs.setDoc(ydoc("_users"), { items: { [uid]: FS.fs.deleteField() } }, { merge: true }); busy(false); toast("Silindi"); renderAdmin();
      } catch (e) { busy(false); toast(authMsg(e)); }
    });
    A$("#admUL").append(el);
  }
}
const genPass = () => { const c = "abcdefghjkmnpqrstuvwxyz23456789"; let s = ""; const a = crypto.getRandomValues(new Uint32Array(8)); a.forEach(x => s += c[x % c.length]); return s; };
// a Firebase account made on a second, in-memory Firebase app: the admin stays signed in
async function createAccount(email, pass, name) {
  const { app, au } = FS;
  if (!FS.creator) { const ap = app.initializeApp(FS.conf, "creator"); FS.creator = au.initializeAuth(ap, { persistence: au.inMemoryPersistence }); if (window.__EMU) au.connectAuthEmulator(FS.creator, "http://127.0.0.1:9099", { disableWarnings: true }); }
  const c = await au.createUserWithEmailAndPassword(FS.creator, email, pass); await au.updateProfile(c.user, { displayName: name });
  const uid = c.user.uid; await au.signOut(FS.creator); return uid;
}
// add (uid null) or edit a person: username, name, password (new only), role, folders
async function editUser(uid, u, rests, admins) {
  const isAd = uid ? admins.includes(uid) : false, self = uid === ACCT.uid, rs = u.rests || (RID && rests[RID] ? [RID] : []);
  const f = await admDialog(uid ? "Redaktə: " + (u.name || u.username || "") : "Yeni istifadəçi", `<div class="adm-f">
    ${uid ? (u.username ? `<label><span>İstifadəçi adı</span><input value="${esc2(u.username)}" readonly></label>` : "") : `<label><span>İstifadəçi adı (girişdə yazılır)</span><input name="u" value="${esc2(u.username || "")}" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="məs.: aysel.m"></label>`}
    <label><span>Ad, soyad</span><input name="n" value="${esc2(u.name || "")}" autocomplete="off"></label>
    ${uid ? "" : `<label><span>Parol (ən azı 6 simvol)</span><input name="p" value="${esc2(u.pass || genPass())}" autocomplete="off"></label>`}
    <label><span>Rol</span><select name="role"${self ? " disabled" : ""}><option value="restaurant">Restoran istifadəçisi</option><option value="admin"${isAd || u.role === "admin" ? " selected" : ""}>Admin</option></select></label>
    <div class="urests"${isAd || u.role === "admin" ? " hidden" : ""}><b style="font-size:13px">Qovluqlar (restoranlar)</b>${restChecks(rests, rs)}</div></div>`, uid ? "Yadda saxla" : "Hesabı yarat",
    d => { const r = d.querySelector('[name="role"]'); r.onchange = () => { d.querySelector(".urests").hidden = r.value === "admin"; }; });
  if (!f) return;
  const v = n => (f.querySelector(`[name="${n}"]`) || { value: "" }).value.trim(), role = self ? "admin" : v("role"), folders = role === "admin" ? rs.filter(r => rests[r]) : checked(f);
  const again = t => { toast(t); setTimeout(() => editUser(uid, Object.assign({}, u, { name: v("n") || u.name, rests: folders, role, username: normUser(v("u")), pass: v("p") }), rests, admins), 400); };
  if (!v("n")) return again("Ad, soyadı yazın");
  busy(true);
  try {
    if (!uid) {
      const un = normUser(v("u"));
      if (!validUser(un)) { busy(false); return again(UNAME_RULE); }
      if (await unameTaken(un)) { busy(false); return again("“" + un + "” adı artıq var"); }
      if (v("p").length < 6) { busy(false); return again("Parol ən azı 6 simvol olmalıdır"); }
      const email = un + "@" + U_DOMAIN, nid = await createAccount(email, v("p"), v("n"));
      await FS.fs.setDoc(ydoc("_users"), { items: { [nid]: { email, name: v("n"), rests: folders, username: un, role } } }, { merge: true });
      if (role === "admin") await FS.fs.updateDoc(ydoc("_cfg"), { admins: FS.fs.arrayUnion(nid) });
      const rec = { e: email, n: v("n"), r: loginLabel(role, folders, rests) }; await putLogin(un, rec); (FS.cfg.logins = FS.cfg.logins || {})[un] = rec;
      busy(false); renderAdmin(); shareLogin(v("n"), un, v("p"));
      return;
    }
    await FS.fs.setDoc(ydoc("_users"), { items: { [uid]: { name: v("n"), rests: folders, role } } }, { merge: true });
    if (!self && role === "admin" && !isAd) await FS.fs.updateDoc(ydoc("_cfg"), { admins: FS.fs.arrayUnion(uid) });
    if (!self && role !== "admin" && isAd) await FS.fs.updateDoc(ydoc("_cfg"), { admins: FS.fs.arrayRemove(uid) });
    if (u.username) await putLogin(u.username, { e: u.email, n: v("n"), r: loginLabel(role, folders, rests) });
    busy(false); toast("Yadda saxlanıldı"); renderAdmin();
  } catch (e) { busy(false); console.warn(e); toast(e.code === "auth/email-already-in-use" ? "Bu istifadəçi adı ilə hesab artıq var: başqa ad seçin" : authMsg(e)); }
}
// Firebase does not let one person set another's password from the browser, so a new account is made under the
// same username (folders and role move over, the old account loses access). An old account gets its username this way.
async function newPassword(uid, u, isAd) {
  const who = u.name || u.username || "istifadəçi";
  const self = uid === ACCT.uid;
  const f = await admDialog("Yeni parol: " + who, `<div class="adm-f"><p class="m" style="margin:0">${self ? "Öz hesabınız: dəyişəndən sonra yeni parolla avtomatik daxil olursunuz. " : ""}${u.username ? `İstifadəçi adı (@${esc2(u.username)}), qovluqları və rolu eyni qalır, köhnə parol işləməyəcək.` : "Bu köhnə hesabdır: ona istifadəçi adı və yeni parol verin. Qovluqları və rolu eyni qalır, köhnə giriş işləməyəcək."}</p>${u.username ? "" : `<label><span>İstifadəçi adı</span><input name="u" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="məs.: aysel.m"></label>`}<label><span>Yeni parol (ən azı 6 simvol)</span><input name="p" value="${genPass()}" autocomplete="off"></label></div>`, "Parolu yenilə");
  if (!f) return; const pass = f.querySelector('[name="p"]').value.trim();
  if (pass.length < 6) { toast("Parol ən azı 6 simvol olmalıdır"); return; }
  let un = u.username;
  if (!un) {
    un = normUser(f.querySelector('[name="u"]').value);
    if (!validUser(un)) { toast(UNAME_RULE); return; }
    if (await unameTaken(un)) { toast("“" + un + "” adı artıq var"); return; }
  }
  busy(true);
  try {
    const email = un + (u.username ? "+" + Date.now().toString(36) : "") + "@" + U_DOMAIN, nid = await createAccount(email, pass, u.name || un);
    await FS.fs.setDoc(ydoc("_users"), { items: { [nid]: Object.assign({}, u, { email, username: un, role: isAd ? "admin" : "restaurant" }), [uid]: FS.fs.deleteField() } }, { merge: true });
    if (isAd) await FS.fs.updateDoc(ydoc("_cfg"), { admins: FS.fs.arrayUnion(nid) });
    const rests = await getMap("_rests");
    const rec = { e: email, n: u.name || "", r: loginLabel(isAd ? "admin" : "restaurant", u.rests || [], rests) }; await putLogin(un, rec); (FS.cfg.logins = FS.cfg.logins || {})[un] = rec;
    if (isAd) await FS.fs.updateDoc(ydoc("_cfg"), { admins: FS.fs.arrayRemove(uid) }); // last: until here the old account is still admin
    if (self) { await FS.au.signInWithEmailAndPassword(FS.A, email, pass); try { localStorage.setItem(KNOWN_LS, JSON.stringify(known().filter(x => x.u !== u.email && x.e !== u.email))); } catch (x) {} remember(un, u.name, email); saveAcct({ on: true, uid: nid }); alert("Hazırdır. Bundan sonra girişiniz: " + un + " + yeni parol."); location.reload(); return; }
    busy(false); renderAdmin(); shareLogin(u.name || un, un, pass, true);
  } catch (e) { busy(false); console.warn(e); toast(e.code === "auth/email-already-in-use" ? "Bu istifadəçi adı ilə hesab artıq var: başqa ad seçin" : authMsg(e)); }
}
function shareLogin(name, uname, pass, reset) {
  const url = location.origin + location.pathname;
  const txt = `Salam, ${name}! Avadanlıq yoxlaması saytına giriş${reset ? " (yeni parol)" : ""}:\n${url}\nİstifadəçi adı: ${uname}\nParol: ${pass}`;
  admDialog(reset ? "Yeni parol hazırdır" : "Giriş məlumatını göndərin", `<p class="m">${reset ? "Parol yeniləndi." : "Hesab yaradıldı."} Bu mətni işçiyə göndərin:</p><textarea readonly>${esc2(txt)}</textarea><div class="adm-row"><button class="tool" type="button" id="admCp">📋 Kopyala</button><a class="tool" href="https://wa.me/?text=${encodeURIComponent(txt)}" target="_blank" rel="noopener">WhatsApp</a></div>`, "").then(() => {});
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
const DOC_T = { Sifariş: "Sif.", Təklif: "Təkl.", Qaimə: "Qaimə", "Packing list": "PL", Siyahı: "Siy." };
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
  const back = `<div class="adm-row" style="margin-bottom:10px"><button class="tool" id="admBack" type="button">← Qovluqlar</button><b id="admRN"></b></div>`;
  getMap("_rests").then(r => { const x = r[rid] || {}; const e = A$("#admRN"); if (e) e.textContent = "📥 " + ([x.brand, x.name].filter(Boolean).join(" · ") || rid); });
  if (I && I.pdf) return renderPdfImport(rid);
  if (!I) {
    body.innerHTML = back + `<div class="adm-card"><h3>1. Excel və ya PDF faylını seçin</h3>
      <p class="m">Franke-nin qaimə faylı (“List of invoices item codes”), sifariş/təklifin Excel variantı və ya şablonumuz. Sayt sütunları özü tanıyır, sonra yoxlayıb düzəldə bilərsiniz.</p>
      <div class="adm-row"><label class="tool primary" style="cursor:pointer">📂 Excel seç<input type="file" id="admFile" accept=".xlsx,.xls,.csv" hidden></label><label class="tool primary" style="cursor:pointer">📄 PDF-dən yüklə<input type="file" id="admPdf" accept="application/pdf,.pdf" hidden></label><button class="tool" id="admTpl" type="button">⬇️ Boş şablon (Excel)</button></div>
      <p class="adm-note">PDF: Franke “Packing List” faylı burada, bu cihazda oxunur (heç yerə göndərilmir): kod (barkoddan), ad, say, bölmə, PKG və sifariş nömrəsi. Skan olunmuş (şəkil) PDF oxunmur: onda Excel istifadə edin.</p><p class="adm-pdfmsg lock-err" id="admPdfMsg"></p></div>`;
    A$("#admPdf").onchange = async e => {
      const file = e.target.files[0]; if (!file) return; const msg = A$("#admPdfMsg"); msg.textContent = "PDF oxunur…";
      try { const r = await parsePackingPdf(new Uint8Array(await file.arrayBuffer()), s => { msg.textContent = "PDF oxunur… " + s; });
        if (!r.rows.length) { msg.textContent = r.scanned ? SCANNED_MSG : "Bu PDF-də mal cədvəli tanınmadı (Franke Packing List deyil?). Excel istifadə edin və ya faylı bizə göndərin."; return; }
        adm.imp = Object.assign(r, { pdf: true, file: file.name, merge: "sum" }); renderPdfImport(rid);
      } catch (x) { console.warn(x); msg.textContent = "PDF oxunmadı: " + (x.message || x); }
    };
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
  body.innerHTML = `<div class="adm-row" style="margin-bottom:10px"><button class="tool" id="admBack" type="button">← Restoranlar</button><button class="tool primary" id="admImp" type="button">📥 Excel / PDF-dən əlavə et</button><button class="tool" id="admSv" type="button" disabled>💾 Adları yadda saxla</button></div>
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

// =============================== PDF import (Franke Packing List) ===============================
// Read on this phone/computer with pdf.js (nothing is uploaded). Per row: line #, part no. (printed only as a barcode in
// these PDFs, so it is read from the drawn barcode with ZXing), description, quantity, section, package; the sales order #
// of the page header is the document. Rows go into the folder's list in the same format as the Excel import, one document
// per sales order ("Packing list 9152632"); one order line (code + line #) is one row (sum or replace the quantity).
const SCANNED_MSG = "Bu PDF skan olunub, mətn yoxdur — Excel istifadə edin və ya faylı bizə göndərin.";
async function loadPdfJs() { await loadScript("pdf.min.js"); if (!window.pdfjsLib) throw new Error("pdf.js yüklənmədi"); pdfjsLib.GlobalWorkerOptions.workerSrc = "pdf.worker.min.js"; return pdfjsLib; }
async function parsePackingPdf(data, step = () => {}) {
  const L = await loadPdfJs(), doc = await L.getDocument({ data, isEvalSupported: false }).promise;
  let Z = null, rd = null; try { Z = await loadZXing(); rd = new Z.MultiFormatReader(); rd.setHints(new Map([[Z.DecodeHintType.TRY_HARDER, true], [Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.CODE_128, Z.BarcodeFormat.CODE_39, Z.BarcodeFormat.EAN_13, Z.BarcodeFormat.EAN_8, Z.BarcodeFormat.ITF, Z.BarcodeFormat.UPC_A]]])); } catch (e) { console.warn(e); }
  const out = { rows: [], pages: doc.numPages, chars: 0, words: 0, good: 0, header: false, noCode: 0 };
  const num = s => /^\d+([.,]\d+)?$/.test(s) ? parseFloat(s.replace(",", ".")) : null;
  let so = "", sec = "";
  for (let p = 1; p <= doc.numPages; p++) {
    step("Səhifə " + p + " / " + doc.numPages);
    const page = await doc.getPage(p), tc = await page.getTextContent();
    const its = tc.items.filter(i => i.str && i.str.trim()).map(i => ({ s: i.str.trim(), x: i.transform[4], y: i.transform[5] }));
    its.forEach(i => { out.chars += i.s.length; i.s.split(/\s+/).forEach(t => { out.words++; if (/^[A-Za-zÀ-ž]{3,}[.,:;]?$/.test(t) && /[aeiouyAEIOUY]/.test(t)) out.good++; }); });
    const at = (re) => its.find(i => re.test(i.s)), right = (a) => its.filter(i => Math.abs(i.y - a.y) < 3 && i.x > a.x + 5).sort((u, v) => u.x - v.x)[0];
    const soL = at(/^Sales order/i); if (soL) { const v = right(soL); if (v && /\d{5,}/.test(v.s)) so = v.s.match(/\d{5,}/)[0]; }
    if (!so) { const t = at(/^\d{6,}\s*\/\s*/); if (t) so = t.s.match(/^\d+/)[0]; }
    const pkL = at(/^PKG Number/i), pkg = pkL ? (right(pkL) || {}).s || "" : "";
    const hLine = at(/^Line\s*#/i), hDesc = at(/^Description$/i), hQty = at(/^QTY$/i); if (!hLine || !hDesc || !hQty) continue;
    out.header = true; const hPart = at(/^Part No/i), hOf = at(/^Part of/i), X = { line: hLine.x, part: hPart ? hPart.x : hLine.x + 80, desc: hDesc.x, qty: hQty.x, of: hOf ? hOf.x : hQty.x + 40 };
    const body = its.filter(i => i.y < hLine.y - 4);
    const anchors = body.filter(i => i.x > X.line - 4 && i.x < X.part - 20 && /^\d{1,5}$/.test(i.s)).map(a => ({ a, q: body.find(i => Math.abs(i.y - a.y) < 3 && i.x > X.qty - 15 && i.x < X.of - 2 && num(i.s) != null) })).filter(o => o.q).sort((u, v) => v.a.y - u.a.y);
    if (!anchors.length) continue;
    const vp = page.getViewport({ scale: 3 }), cv = document.createElement("canvas"); cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height);
    const cx = cv.getContext("2d", { willReadFrequently: true }); cx.fillStyle = "#fff"; cx.fillRect(0, 0, cv.width, cv.height);
    await page.render({ canvasContext: cx, viewport: vp }).promise;
    const crop = (x0, y0, x1, y1, max) => { const c = document.createElement("canvas"), sx = x0 * 3, sy = cv.height - y1 * 3, w = (x1 - x0) * 3, h = (y1 - y0) * 3, k = max ? Math.min(1, max / Math.max(w, h)) : 1;
      c.width = Math.round(w * k); c.height = Math.round(h * k); const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(cv, sx, sy, w, h, 0, 0, c.width, c.height); return c; };
    const blank = c => { const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 16) if (d[i] < 235 || d[i + 1] < 235 || d[i + 2] < 235) n++; return n < d.length / 16 * .02; };
    const sections = body.filter(i => i.x < X.line - 4 && !/^\d/.test(i.s)).sort((u, v) => v.y - u.y);
    anchors.forEach((o, n) => {
      const y = o.a.y, up = n ? (anchors[n - 1].a.y + y) / 2 : y + 30, down = n < anchors.length - 1 ? (anchors[n + 1].a.y + y) / 2 : y - 30;
      const s = sections.filter(i => i.y > y).pop(); if (s) sec = s.s; // the section title above this row
      const desc = body.filter(i => i.x >= X.desc - 4 && i.x < X.qty - 4 && i.y < up && i.y > down).sort((u, v) => v.y - u.y || u.x - v.x).map(i => i.s).join(" ").replace(/\s+/g, " ").trim();
      const of = body.filter(i => i.x >= X.of - 4 && i.y < up && i.y > down).map(i => i.s).join(" ").trim();
      let part = "";
      if (rd) { const c = crop(X.part - 12, Math.max(down, y - 26), X.desc - 6, Math.min(up, y + 26));
        for (const inv of [false, true]) { try { const src = new Z.HTMLCanvasElementLuminanceSource(c); part = rd.decode(new Z.BinaryBitmap(new Z.HybridBinarizer(inv ? src.invert() : src))).getText(); break; } catch (e) { rd.reset?.(); } } }
      if (!part) out.noCode++;
      const ic = crop(X.line + 28, Math.max(down + 2, y - 17), X.part - 8, Math.min(up - 2, y + 25), 160), img = blank(ic) ? "" : ic.toDataURL("image/jpeg", .8);
      out.rows.push({ on: true, so, pkg, page: p, line: +o.a.s, part, en: desc || part, qty: num(o.q.s), sec: sec || "Ümumi", of, img });
    });
    cv.width = cv.height = 0;
  }
  out.so = so; out.scanned = !out.rows.length && (out.chars < 40 * out.pages || out.good / Math.max(1, out.words) < .15);
  return out;
}
// the same order line (sales order + line # + part) packed in several packages → one row; "sum" adds the packages'
// quantities, "replace" keeps the last. Two order lines with the same part stay two rows, as in the order itself.
function mergePdfRows(rows, mode) {
  const by = new Map();
  for (const r of rows.filter(r => r.on && (r.part || r.en))) { const key = r.so + "|" + r.line + "|" + (normCode(r.part) || r.en);
    const cur = by.get(key); if (!cur) { by.set(key, Object.assign({}, r, { pkgs: [r.pkg].filter(Boolean) })); continue; }
    cur.qty = mode === "replace" ? r.qty : (cur.qty || 0) + (r.qty || 0); if (r.pkg && !cur.pkgs.includes(r.pkg)) cur.pkgs.push(r.pkg); if (!cur.img && r.img) cur.img = r.img; }
  return [...by.values()];
}
function renderPdfImport(rid) {
  const body = A$("#admBody"), I = adm.imp, M = mergePdfRows(I.rows, I.merge), sos = [...new Set(M.map(r => r.so))];
  body.innerHTML = `<div class="adm-row" style="margin-bottom:10px"><button class="tool" id="admBack" type="button">← Qovluqlar</button><b>📄 ${esc2(I.file)}</b></div>
    <div class="adm-card"><h3>PDF oxundu: ${I.rows.length} sətir, ${I.pages} səhifə</h3>
      <p class="m">${sos.map(s => `Packing list / sifariş <b>${esc2(s || "—")}</b>: ${M.filter(r => r.so === s).length} mal, ${M.filter(r => r.so === s).reduce((a, r) => a + (r.qty || 0), 0)} ədəd`).join("<br>")}</p>
      ${I.noCode ? `<p class="adm-note">⚠️ ${I.noCode} sətrin kodu (barkod) oxunmadı: cədvəldə “Kod” xanasına əl ilə yazın.</p>` : ""}
      <div class="adm-row"><span class="m">Eyni sifariş sətri (kod + sətir №) bir neçə qutuda və ya qovluqda artıq varsa:</span>
        <label class="ck"><input type="radio" name="pm" value="sum" ${I.merge === "sum" ? "checked" : ""}> sayları topla</label><label class="ck"><input type="radio" name="pm" value="replace" ${I.merge === "replace" ? "checked" : ""}> sayı əvəz et</label></div></div>
    <div class="adm-card"><h3>Yoxlayın, düzəldin, lazımsızları çıxarın</h3>
      <div class="adm-tw"><table class="adm-t pdf-t"><thead><tr><th>✓</th><th>Şəkil</th><th>PL</th><th>PKG</th><th>Sətir</th><th>Kod</th><th>Ad</th><th>Say</th><th>Bölmə</th></tr></thead><tbody>${I.rows.map((r, i) => `<tr data-i="${i}" class="${r.on ? "" : "off"}"><td><input type="checkbox" data-f="on" ${r.on ? "checked" : ""}></td><td>${r.img ? `<img src="${r.img}" alt="">` : ""}</td><td>${esc2(r.so)}</td><td>${esc2(r.pkg)}</td><td class="n">${r.line}</td><td><input type="text" data-f="part" value="${esc2(r.part)}" placeholder="kod?"></td><td><input type="text" data-f="en" value="${esc2(r.en)}"></td><td><input type="number" data-f="qty" min="0" step="1" value="${r.qty ?? ""}"></td><td>${esc2(r.sec)}</td></tr>`).join("")}</tbody></table></div>
      <div class="adm-row"><button class="tool primary" id="admSave" type="button" ${M.length ? "" : "disabled"}>✅ Qovluğa əlavə et (${M.length} mal)</button><button class="tool" id="admRe" type="button">Başqa fayl</button></div></div>`;
  body.querySelectorAll("tr[data-i] input").forEach(inp => inp.onchange = () => { const r = I.rows[+inp.closest("tr").dataset.i], f = inp.dataset.f;
    r[f] = f === "on" ? inp.checked : f === "qty" ? Math.max(0, Number(inp.value) || 0) : inp.value.trim(); renderPdfImport(rid); });
  body.querySelectorAll('input[name="pm"]').forEach(x => x.onchange = () => { I.merge = x.value; renderPdfImport(rid); });
  A$("#admBack").onclick = () => { adm.page = "list"; adm.imp = null; renderAdmin(); };
  A$("#admRe").onclick = () => { adm.imp = null; renderImport(rid); };
  A$("#admSave").onclick = () => savePdfImport(rid, M, I);
}
// rows in the Excel-import format; an existing row of the same sales order with the same code keeps its key (and its checks)
function pdfToRows(M, I, cur) {
  const docs = Object.assign({}, cur.docs || {}), rows = (cur.rows || []).map(r => Object.assign({}, r)), stamp = new Date().toLocaleDateString("az"), imgs = {};
  let added = 0, merged = 0;
  for (const r of M) {
    const no = r.so || "PDF", src = "d" + (no.replace(/[^0-9A-Za-z]/g, "").slice(0, 24) || "pdf");
    if (!docs[src]) docs[src] = { t: "Packing list " + no, d: I.file + " · PDF idxal " + stamp, w: ["Packing list", "PL", no] };
    const old = r.part && rows.find(x => x.src === src && normCode(x.part) === normCode(r.part) && String(x.line) === String(r.line));
    if (old) { old.qty = I.merge === "replace" ? r.qty : (old.qty || 0) + (r.qty || 0); old.total = Math.round(old.qty * (old.unit || 0) * 100) / 100; if (r.pkgs.length) old.pkg = [...new Set(String(old.pkg || "").split(", ").filter(Boolean).concat(r.pkgs))].join(", "); merged++; if (r.img) imgs[old.k] = r.img; continue; }
    let k = src + "-" + r.line + "-" + normCode(r.part).slice(0, 20); while (rows.some(x => x.k === k)) k += "x";
    rows.push({ k, src, sec: r.sec || "Ümumi", line: r.line, part: r.part, en: r.en, az: r.en, spec: r.of ? "Hissəsidir: " + r.of : "", qty: r.qty || 0, uom: "EA", unit: 0, total: 0, page: "", inv: "", code: "", bc: "", pkg: r.pkgs.join(", ") });
    if (r.img) imgs[k] = r.img; added++;
  }
  for (const d in docs) docs[d].total = Math.round(rows.filter(r => r.src === d).reduce((a, r) => a + (r.total || 0), 0) * 100) / 100;
  return { rows, docs, imgs, added, merged };
}
async function savePdfImport(rid, M, I) {
  busy(true);
  try {
    const cur = await getItems(rid), p = pdfToRows(M, I, cur);
    const next = { rows: p.rows, docs: p.docs, imgN: cur.imgN || 0, groups: cur.groups || [], updatedAt: FS.fs.serverTimestamp() };
    const size = JSON.stringify(next).length; if (size > 900000) { busy(false); toast("Siyahı çox böyükdür (" + Math.round(size / 1000) + " KB). Faylı hissələrə bölün."); return; }
    // pictures: only for rows that have none yet, into the folder's picture documents (as the goods editor does)
    const have = {}, sizes = []; for (let i = 0; i < next.imgN; i++) { const it = ((await FS.fs.getDoc(ydoc("r_" + rid + "_img_" + i))).data() || {}).items || {}; Object.assign(have, it); sizes[i] = JSON.stringify(it).length; }
    const todo = Object.entries(p.imgs).filter(([k]) => !have[k]), put = {};
    for (const [k, url] of todo) { let i = sizes.findIndex(s => s + url.length < 850000); if (i < 0) { i = next.imgN++; sizes[i] = 0; } sizes[i] += url.length; (put[i] = put[i] || {})[k] = url; }
    await FS.fs.setDoc(ydoc("r_" + rid + "_items"), next);
    for (const i in put) await FS.fs.setDoc(ydoc("r_" + rid + "_img_" + i), { items: put[i] }, { merge: true });
    busy(false); toast(p.added + " mal əlavə olundu" + (p.merged ? ", " + p.merged + " malın sayı yeniləndi" : "")); adm.imp = null; adm.page = "items"; renderAdmin();
  } catch (e) { busy(false); console.warn(e); toast("Yadda saxlamaq olmadı: " + authMsg(e)); }
}
// a scanned box code that is not in this folder: add it as a row (admin), in the folder's own "Əlavə" document
window.addItemToFolder = async function (code) {
  const v = await formDialog("Bu qovluğa yeni mal", [{ label: "Kod", value: code }, { label: "Ad", value: "", ph: "Məs.: Fritür səbəti" }, { label: "Say", value: "1" }, { label: "Packing list / sifariş №", value: "", ph: "Məs.: 9152632" }]);
  if (!v || !(v[0] || v[1])) return;
  try { const cur = await getItems(RID), no = v[3] || "Əlavə", src = "d" + (no.replace(/[^0-9A-Za-z]/g, "").slice(0, 24) || "elave");
    const p = pdfToRows([{ so: no, line: (cur.rows || []).filter(r => r.src === src).length + 1, part: v[0], en: v[1] || v[0], qty: Math.max(0, Number(v[2]) || 0), sec: "Ümumi", of: "", pkgs: [] }], { file: "Skan", merge: "sum" }, cur);
    if (!cur.docs || !cur.docs[src]) p.docs[src] = { t: (v[3] ? "Packing list " : "") + no, d: "Skanerdən əlavə", w: [v[3] ? "Packing list" : "Əlavə", v[3] ? "PL" : "Əlv.", v[3] || ""], total: 0 };
    await FS.fs.setDoc(ydoc("r_" + RID + "_items"), { rows: p.rows, docs: p.docs, imgN: cur.imgN || 0, groups: cur.groups || [], updatedAt: FS.fs.serverTimestamp() });
    toast("Mal qovluğa əlavə olundu");
  } catch (e) { toast("Əlavə etmək olmadı: " + authMsg(e)); }
};
window.newFolder = () => { showSection("admin"); adm.tab = "rest"; adm.page = "list"; editRest(null, {}); };
window.parsePackingPdf = parsePackingPdf; window.mergePdfRows = mergePdfRows; window.pdfToRows = pdfToRows; // also used by the tests

// =============================== help ===============================
function renderHelp() {
  A$("#admBody").innerHTML = `<div class="adm-card"><h3>Admin üçün qısa təlimat</h3><ol style="margin:0;padding-left:20px;display:grid;gap:6px;font-size:14px">
    <li><b>Yeni restoran:</b> “🏬 Restoranlar → + Yeni restoran”. Ad, ünvan, təchizatçı və layihə nömrəsini yazın.</li>
    <li><b>Malların siyahısı:</b> restoranın kartında “📥 Excel-dən mal əlavə et”. Franke-nin qaimə faylını və ya sifarişin Excel variantını seçin. Sayt sütunları özü tanıyır: yoxlayın, lazımsa dəyişin, “✅ Restorana əlavə et” basın. Qaimə faylında bir neçə restoran varsa, “Yalnız bu restoranın sətirləri” ilə öz restoranınızı seçin.</li>
    <li><b>PDF (Packing List):</b> “📄 PDF-dən yüklə”: kod, ad, say və packing list nömrəsi oxunur, cədvəldə yoxlayıb “✅ Qovluğa əlavə et” basın. Skan olunmuş PDF üçün Excel istifadə edin.</li>
    <li><b>Qovluqlar:</b> hər restoran açılışı ayrıca qovluqdur (“+ Yeni qovluq”). Eyni kodlu mal müxtəlif qovluqlarda ayrı qalır; qovluq içində packing list nömrəsi ilə ayrılır.</li>
    <li><b>Adlar və şəkillər:</b> “📋 Mallar və şəkillər”: Azərbaycanca adı düzəldin, 📷 ilə şəkil əlavə edin (telefonla çəkmək olar).</li>
    <li><b>İşçilər:</b> “👥 İstifadəçilər → + Yeni istifadəçi”. İstifadəçi adı, ad, parol, rol (Admin və ya Restoran) və qovluqları seçin. Çıxan mətni (istifadəçi adı və parol) işçiyə WhatsApp ilə göndərin. Girişdə siyahıdan özünü seçib parolu yazır.</li>
    <li><b>👁 Hesaba keç:</b> işçinin yanında basın: saytı onun gördüyü kimi görürsünüz (yalnız onun qovluqları), parol lazım deyil. Yuxarıdakı “Adminə qayıt” ilə qayıdırsınız.</li>
    <li><b>İşdən çıxan işçi:</b> “🗑 Sil”. Sayta girə bilmir, yazdığı qeydlər qalır.</li>
    <li><b>Qovluqlar arasında keçid:</b> yuxarı paneldə qovluğun adına basın (📁).</li>
    <li><b>Parolu unudan:</b> “🔑 Parol” basın və yeni parol verin (istifadəçi adı və qovluqlar eyni qalır). Köhnə hesablara da burada istifadəçi adı verilir.</li></ol></div>`;
}
