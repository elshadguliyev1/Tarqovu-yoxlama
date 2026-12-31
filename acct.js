/* Accounts and restaurants.
   - Until the first admin account is made, the page works as before (open, Tarqovu only) and shows "🔐 Admin girişi".
   - The first admin account turns logins on (yoxlama/_cfg {auth:true, admins:[uid]}). From then on everybody signs in with
     e-mail and password; the admin adds people, gives them restaurants and adds restaurants (admin.js).
   - Documents (all in the yoxlama collection, so the old rules keep working until the new ones are pasted):
       _cfg   {auth, admins:[uid]}                     who is admin
       _users {items:{uid:{email,name,rests:[rid]}}}   people and their restaurants
       _rests {items:{rid:{brand,name,addr,project,sup,slug}}}
       _req   {items:{uid:{email,name,at}}}            people who signed up themselves and wait for the admin */
"use strict";
const ACCT_LS = "acct";
window.ACCT = (() => { try { return JSON.parse(localStorage.getItem(ACCT_LS) || "{}") || {}; } catch (e) { return {}; } })();
const saveAcct = a => { window.ACCT = a; try { localStorage.setItem(ACCT_LS, JSON.stringify(a)); } catch (e) {} };
const ydoc = n => FS.fs.doc(FS.db, "yoxlama", n);
const AUTH_ERR = {
  "auth/invalid-credential": "E-poçt və ya parol səhvdir.", "auth/wrong-password": "Parol səhvdir.", "auth/user-not-found": "Bu e-poçtla hesab yoxdur.",
  "auth/invalid-email": "E-poçt düzgün yazılmayıb.", "auth/email-already-in-use": "Bu e-poçtla hesab artıq var. “Daxil ol” ilə girin.",
  "auth/weak-password": "Parol ən azı 6 simvol olmalıdır.", "auth/too-many-requests": "Çox cəhd oldu. Bir az sonra yenə yoxlayın.",
  "auth/network-request-failed": "İnternet yoxdur.", "auth/operation-not-allowed": "Firebase-də e-poçt ilə giriş hələ aktiv edilməyib (təlimatın 1-ci addımı).",
  "auth/configuration-not-found": "Firebase-də giriş (Authentication) hələ aktiv edilməyib (təlimatın 1-ci addımı).",
  "auth/unauthorized-domain": "Bu sayt ünvanı Firebase-də icazəli deyil (təlimatın 1-ci addımı: Authorized domains).",
  "permission-denied": "İcazə yoxdur."
};
const authMsg = e => AUTH_ERR[e && e.code] || (e && e.message) || String(e);

// a logged-out phone: hide the lists at once (before the database answers)
if (ACCT.on && !ACCT.uid) document.body.dataset.lock = "1";

const navLabel = (b, icon, text) => { b.innerHTML = '<span class="ni"></span><span></span>'; b.firstChild.textContent = icon; b.lastChild.textContent = text; };
function applyRestHeader() {
  paintFolder(); // the folder's name in the top bar (index.html)
  const q = $("mainNav").querySelector('[data-s="qebul"]'); if (q) navLabel(q, "📦", REST.sup ? REST.sup + " qəbul" : "Mal qəbulu");
}
if (!LEGACY) applyRestHeader();

// ---------- the account bar under the page title ----------
function renderAcct() {
  const box = $("acct"); box.textContent = ""; const a = window.ACCT;
  $("whoBtn").hidden = !!a.on; // signed in: the account name is used
  if (!a.on) {
    const b = document.createElement("button"); b.type = "button"; b.className = "acct-b"; b.textContent = "🔐 Admin girişi (qovluqlar, istifadəçilər)";
    b.onclick = () => lockScreen(FS.cfg && FS.cfg.auth ? "login" : "setup", true); box.append(b); return;
  }
  if ((a.rests || []).length > 1) {
    const sel = document.createElement("select"); sel.className = "acct-r"; sel.setAttribute("aria-label", "Restoran");
    a.rests.forEach(r => { const o = document.createElement("option"); o.value = r; o.textContent = "📁 " + folderName(r); sel.append(o); });
    sel.value = RID; sel.onchange = () => { try { localStorage.setItem("cur-rest", sel.value); } catch (e) {} location.reload(); };
    box.append(sel);
  }
  const u = document.createElement("span"); u.className = "acct-u"; u.textContent = "👤 " + (a.name || a.email || "") + (a.admin ? " · admin" : ""); box.append(u);
  const out = document.createElement("button"); out.type = "button"; out.className = "acct-b"; out.textContent = "Çıxış";
  out.onclick = async () => { if (!confirm("Hesabdan çıxılsın?")) return; await FS.au.signOut(FS.A); saveAcct({on: true}); location.reload(); };
  box.append(out);
  const nav = $("mainNav"); let ad = nav.querySelector('[data-s="admin"]');
  if (a.admin && !ad) { ad = document.createElement("button"); ad.type = "button"; ad.dataset.s = "admin"; ad.setAttribute("aria-pressed", "false"); navLabel(ad, "⚙️", "İdarə"); nav.append(ad); }
  if (!a.admin && ad) ad.remove();
}

// ---------- full-screen sign-in / waiting screens ----------
function lockScreen(mode, closable) {
  let L = $("lock"); if (!L) { L = document.createElement("div"); L.id = "lock"; L.className = "lock"; document.body.append(L); }
  document.body.dataset.lock = closable ? "" : "1";
  if ($("nameDlg").open) $("nameDlg").close();
  const a = FS.A.currentUser;
  const T = {
    login: ["Daxil olun", "Saytdan istifadə üçün hesabınızla daxil olun. Hesabı admin yaradır."],
    setup: ["İlk admin hesabı", "Bu hesab saytın admini olacaq: restoranlar, istifadəçilər və malların siyahısı onun əlindədir. Hesab yaradılan kimi sayta giriş yalnız parolla olacaq, işçilər üçün hesabları sonra “⚙️ İdarə” bölməsində yaradırsınız."],
    register: ["Qeydiyyat", "Hesab yaradın. Sonra admin sizə restoran təyin edəcək."],
    pending: ["Gözləyin", "Hesabınız var, amma admin hələ sizə restoran təyin etməyib. Adminə yazın, o “⚙️ İdarə → İstifadəçilər” bölməsində sizi təsdiqləyəcək. Sonra bu səhifəni yeniləyin."],
    reset: ["Parolu bərpa et", "E-poçtunuzu yazın: parolu dəyişmək üçün keçid göndəriləcək."]
  }[mode];
  const f = (id, label, type, ac) => `<label><span>${label}</span><input id="${id}" type="${type}" autocomplete="${ac}" required></label>`;
  L.innerHTML = `<form class="lock-c" novalidate><div class="eyebrow">Avadanlıq yoxlaması</div><h2></h2><p class="lock-t"></p>
    ${mode === "pending" ? `<p class="lock-me">👤 ${esc2(a ? a.email : "")}</p>` : ""}
    ${mode === "setup" || mode === "register" ? f("lkName", "Adınız, soyadınız", "text", "name") : ""}
    ${mode !== "pending" ? f("lkMail", "E-poçt", "email", "username") : ""}
    ${mode === "login" || mode === "setup" || mode === "register" ? f("lkPass", "Parol" + (mode === "login" ? "" : " (ən azı 6 simvol)"), "password", mode === "login" ? "current-password" : "new-password") : ""}
    <p class="lock-err" id="lkErr" role="alert"></p>
    <button class="tool primary" type="submit" id="lkGo">${{login: "Daxil ol", setup: "Admin hesabını yarat", register: "Qeydiyyatdan keç", pending: "Yenilə", reset: "Keçid göndər"}[mode]}</button>
    <div class="lock-l"></div></form>`;
  L.querySelector("h2").textContent = T[0]; L.querySelector(".lock-t").textContent = T[1];
  const links = L.querySelector(".lock-l"), link = (t, fn) => { const b = document.createElement("button"); b.type = "button"; b.className = "lock-a"; b.textContent = t; b.onclick = fn; links.append(b); };
  if (mode === "login") { link("Parolu unutmusunuz?", () => lockScreen("reset", closable)); link("Hesabınız yoxdur? Qeydiyyat", () => lockScreen("register", closable)); }
  if (mode === "reset" || mode === "register") link("← Daxil ol", () => lockScreen("login", closable));
  if (mode === "pending") link("Başqa hesabla daxil ol", async () => { await FS.au.signOut(FS.A); lockScreen("login"); });
  if (closable) link("Bağla", () => { L.remove(); document.body.dataset.lock = ""; });
  const err = t => { $("lkErr").textContent = t; }, val = id => ($(id) ? $(id).value.trim() : "");
  L.querySelector("form").onsubmit = async e => {
    e.preventDefault(); err(""); const go = $("lkGo"); go.disabled = true;
    try {
      if (mode === "pending") { location.reload(); return; }
      if (mode === "reset") { await FS.au.sendPasswordResetEmail(FS.A, val("lkMail")); err("Keçid göndərildi. E-poçtunuzu (və spam qovluğunu) yoxlayın."); go.disabled = false; return; }
      if ((mode === "setup" || mode === "register") && !val("lkName")) { err("Adınızı yazın."); go.disabled = false; return; }
      if (mode === "login") await FS.au.signInWithEmailAndPassword(FS.A, val("lkMail"), $("lkPass").value);
      if (mode === "register") { const c = await FS.au.createUserWithEmailAndPassword(FS.A, val("lkMail"), $("lkPass").value); await FS.au.updateProfile(c.user, {displayName: val("lkName")}); }
      if (mode === "setup") await bootstrapAdmin(val("lkName"), val("lkMail"), $("lkPass").value);
      saveAcct({on: true, uid: FS.A.currentUser.uid}); location.reload();
    } catch (x) { console.warn(x); err(authMsg(x)); go.disabled = false; }
  };
  setTimeout(() => { const i = L.querySelector("input"); if (i) i.focus(); }, 50);
}

// the very first admin: makes the account, turns logins on, registers Tarqovu as the first restaurant
async function bootstrapAdmin(name, email, pass) {
  const {fs, au, A} = FS;
  let cred;
  try { cred = await au.createUserWithEmailAndPassword(A, email, pass); }
  catch (e) { if (e.code === "auth/email-already-in-use") cred = await au.signInWithEmailAndPassword(A, email, pass); else throw e; }
  const uid = cred.user.uid; await au.updateProfile(cred.user, {displayName: name});
  const c = await fs.getDoc(ydoc("_cfg"));
  if (c.exists() && c.data().auth) throw new Error("Admin artıq var. “Daxil ol” ilə girin.");
  await fs.setDoc(ydoc("_cfg"), {auth: true, admins: [uid], at: fs.serverTimestamp()});
  await fs.setDoc(ydoc("_users"), {items: {[uid]: {email, name, rests: ["tarqovu"]}}}, {merge: true});
  await fs.setDoc(ydoc("_rests"), {items: {tarqovu: {brand: "Popeyes", name: "Tarqovu filialı", addr: "Bakı, Nizami küç. 62A", project: "693107", sup: "Franke", slug: "Tarqovu"}}}, {merge: true});
  try { localStorage.setItem("cur-rest", "tarqovu"); } catch (e) {}
}

// ---------- called by boot() in index.html once Firebase is loaded: true = this person may use this restaurant ----------
window.gate = async function () {
  const {fs, au, A} = FS;
  const user = await new Promise(r => { const un = au.onAuthStateChanged(A, u => { un(); r(u); }); });
  let cfg;
  try { const s = await fs.getDoc(ydoc("_cfg")); cfg = s.exists() ? s.data() : {}; }
  catch (e) { cfg = {auth: !!ACCT.on, admins: ACCT.admin && user ? [user.uid] : []}; }   // offline: what this phone knew
  FS.cfg = cfg; FS.user = user;
  if (!cfg.auth) { saveAcct({on: false}); renderAcct(); document.body.dataset.lock = ""; return true; }   // open mode, as before
  if (!user) { saveAcct({on: true}); lockScreen("login"); return false; }
  const admin = (cfg.admins || []).includes(user.uid);
  let users = null, rests = null;
  try { users = ((await fs.getDoc(ydoc("_users"))).data() || {}).items || {}; rests = ((await fs.getDoc(ydoc("_rests"))).data() || {}).items || {}; }
  catch (e) { if (ACCT.uid === user.uid) { renderAcct(); document.body.dataset.lock = ""; return (ACCT.rests || []).includes(RID); } throw e; }
  const prof = users[user.uid];
  if (!admin && !prof) {
    try { await fs.setDoc(ydoc("_req"), {items: {[user.uid]: {email: user.email, name: user.displayName || "", at: Date.now()}}}, {merge: true}); } catch (e) {}
    saveAcct({on: true, uid: user.uid}); lockScreen("pending"); return false;
  }
  const allowed = (admin ? Object.keys(rests) : (prof.rests || []).filter(r => rests[r])).sort((x, y) => x === "tarqovu" ? -1 : y === "tarqovu" ? 1 : (rests[x].name || "").localeCompare(rests[y].name || ""));
  const names = {}; allowed.forEach(r => names[r] = [rests[r].brand, rests[r].name].filter(Boolean).join(" ") || r);
  const name = (prof && prof.name) || user.displayName || user.email;
  saveAcct({on: true, uid: user.uid, email: user.email, name, admin, rests: allowed, names});
  if (!allowed.length) { lockScreen("pending"); return false; }
  if (!allowed.includes(RID)) { try { localStorage.setItem("cur-rest", allowed[0]); } catch (e) {} location.reload(); return false; }
  if (!LEGACY && rests[RID]) { Object.assign(REST, rests[RID]); try { localStorage.setItem(lsk("meta"), JSON.stringify(rests[RID])); } catch (e) {} applyRestHeader(); }
  // the person's name goes on every record and act (no separate name question)
  me = name; try { localStorage.setItem(LS_NAME, name); } catch (e) {} renderWho(); if ($("nameDlg").open) $("nameDlg").close();
  document.body.dataset.lock = ""; renderAcct(); paintFolder(); window.refreshSection?.();
  return true;
};
