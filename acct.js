/* Accounts and restaurants (same feel as the müsahibə site).
   - Until the first admin account is made, the page works as before (open, Tarqovu only) and shows "🔐 Admin girişi".
   - The first admin account turns logins on (yoxlama/_cfg {auth:true, admins:[uid]}). From then on everybody signs in with
     a username and a password (old e-mail accounts still sign in: the field quietly accepts them); the admin adds people in "⚙️ İdarə → İstifadəçilər" (admin.js).
   - A username is a Firebase e-mail account behind the scenes: <username>@tarqovu.app (or the address in _cfg.logins).
   - Documents (all in the yoxlama collection, so the old rules keep working):
       _cfg   {auth, admins:[uid], logins:{username:{e,n,r}}}   who is admin; the public list on the sign-in screen
       _users {items:{uid:{email,name,rests:[rid],username,role}}} people and their restaurants
       _rests {items:{rid:{brand,name,addr,project,sup,slug}}}
   - "Hesaba keç": the admin sees the site as another person (their folders, no admin menu) on the admin's own session. */
"use strict";
const ACCT_LS = "acct", KNOWN_LS = "acct-known", LAST_LS = "acct-last", AS_LS = "acct-as", U_DOMAIN = "tarqovu.app";
window.ACCT = (() => { try { return JSON.parse(localStorage.getItem(ACCT_LS) || "{}") || {}; } catch (e) { return {}; } })();
const saveAcct = a => { window.ACCT = a; try { localStorage.setItem(ACCT_LS, JSON.stringify(a)); } catch (e) {} };
const ydoc = n => FS.fs.doc(FS.db, "yoxlama", n);
const AUTH_ERR = {
  "auth/invalid-credential": "İstifadəçi adı və ya parol səhvdir.", "auth/wrong-password": "Parol səhvdir.", "auth/user-not-found": "Belə istifadəçi yoxdur.",
  "auth/invalid-email": "İstifadəçi adı düzgün yazılmayıb.", "auth/email-already-in-use": "Bu istifadəçi adı artıq var.",
  "auth/weak-password": "Parol ən azı 6 simvol olmalıdır.", "auth/too-many-requests": "Çox cəhd oldu. Bir az sonra yenə yoxlayın.",
  "auth/network-request-failed": "İnternet yoxdur.", "auth/operation-not-allowed": "Firebase-də parolla giriş (Email/Password) hələ aktiv edilməyib (təlimatın 1-ci addımı).",
  "auth/configuration-not-found": "Firebase-də giriş (Authentication) hələ aktiv edilməyib (təlimatın 1-ci addımı).",
  "auth/unauthorized-domain": "Bu sayt ünvanı Firebase-də icazəli deyil (təlimatın 1-ci addımı: Authorized domains).",
  "permission-denied": "İcazə yoxdur."
};
const authMsg = e => AUTH_ERR[e && e.code] || (e && e.message) || String(e);

// ---------- usernames ----------
const normUser = s => String(s || "").trim().toLowerCase();
const validUser = u => /^[a-z0-9][a-z0-9._-]{1,29}$/.test(u);
const isSynth = e => new RegExp("@" + U_DOMAIN.replace(".", "\\.") + "$", "i").test(e || "");
// what the person typed → the Firebase e-mail
function loginEmail(t) {
  t = normUser(t); if (t.includes("@")) return t;
  const l = ((FS.cfg || {}).logins || {})[t], k = known().find(x => x.u === t); return (l && l.e) || (k && k.e) || t + "@" + U_DOMAIN;
}
const userLabel = (uname, email) => uname || (isSynth(email) ? email.split("@")[0].split("+")[0] : "");
// the people who signed in on this phone (newest first) and the last one
const known = () => { try { return JSON.parse(localStorage.getItem(KNOWN_LS) || "[]") || []; } catch (e) { return []; } };
function remember(u, n, e) {
  const l = known().filter(x => x.u !== u); l.unshift(Object.assign({u, n: n || ""}, e && e !== u ? {e} : {}));
  try { localStorage.setItem(KNOWN_LS, JSON.stringify(l.slice(0, 12))); localStorage.setItem(LAST_LS, u); } catch (e) {}
}
const initials = t => { const w = String(t || "?").replace(/@.*/, "").split(/[\s._-]+/).filter(Boolean); return ((w[0] || "?")[0] + (w[1] ? w[1][0] : (w[0] || "").slice(1, 2))).toUpperCase(); };

// a logged-out phone: hide the lists at once (before the database answers)
if (ACCT.on && !ACCT.uid) document.body.dataset.lock = "1";

const navLabel = (b, icon, text) => { b.innerHTML = '<span class="ni"></span><span></span>'; b.firstChild.textContent = icon; b.lastChild.textContent = text; };
function applyRestHeader() {
  paintFolder(); // the folder's name in the top bar (index.html)
  const q = $("mainNav").querySelector('[data-s="qebul"]'); if (q) navLabel(q, "📦", REST.sup ? REST.sup + " qəbul" : "Mal qəbulu");
}
if (!LEGACY) applyRestHeader();

// ---------- "Hesaba keç" (admin views the site as someone else) ----------
window.viewAs = function (uid) {
  try { if (uid) localStorage.setItem(AS_LS, uid); else localStorage.removeItem(AS_LS); localStorage.setItem("tarqovu-section", "qebul"); } catch (e) {}
  location.reload();
};
function renderAsBar() {
  let bar = $("asBar"); const a = window.ACCT;
  if (!a.as) { if (bar) bar.remove(); return; }
  if (!bar) { bar = document.createElement("div"); bar.id = "asBar"; bar.className = "as-bar"; $("appbar").prepend(bar); }
  bar.innerHTML = '<span class="as-i">👁</span><span class="as-t"><b></b> kimi baxırsınız</span><button type="button">Adminə qayıt</button>';
  bar.querySelector("b").textContent = a.as.name; bar.querySelector("button").onclick = () => viewAs(null);
}

// ---------- the account bar in the ☰ menu ----------
function renderAcct() {
  const box = $("acct"); box.textContent = ""; const a = window.ACCT;
  $("whoBtn").hidden = !!a.on; // signed in: the account name is used
  renderAsBar();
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
  const u = document.createElement("span"); u.className = "acct-u";
  u.textContent = "👤 " + (a.name || "") + (a.admin ? " · admin" : a.as ? " · admin (" + a.as.name + " kimi)" : ""); box.append(u);
  if (a.admin && a.people && a.people.length) { // müsahibə-style quick switch
    const s = document.createElement("select"); s.className = "acct-r"; s.setAttribute("aria-label", "Hesaba keç");
    s.innerHTML = '<option value="">👁 Hesaba keç…</option>'; a.people.forEach(p => { const o = document.createElement("option"); o.value = p.uid; o.textContent = p.label; s.append(o); });
    s.onchange = () => { if (s.value) viewAs(s.value); }; box.append(s);
  }
  if (a.as) { const b = document.createElement("button"); b.type = "button"; b.className = "acct-b"; b.textContent = "↩ Adminə qayıt"; b.onclick = () => viewAs(null); box.append(b); }
  const out = document.createElement("button"); out.type = "button"; out.className = "acct-b"; out.textContent = "Çıxış";
  out.onclick = async () => { if (!confirm("Hesabdan çıxılsın?")) return; await FS.au.signOut(FS.A); try { localStorage.removeItem(AS_LS); } catch (e) {} saveAcct({on: true}); location.reload(); };
  box.append(out);
  const nav = $("mainNav"); let ad = nav.querySelector('[data-s="admin"]');
  if (a.admin && !ad) { ad = document.createElement("button"); ad.type = "button"; ad.dataset.s = "admin"; ad.setAttribute("aria-pressed", "false"); navLabel(ad, "⚙️", "İdarə"); nav.append(ad); }
  if (!a.admin && ad) ad.remove();
}

// ---------- full-screen sign-in / waiting screens ----------
// the sign-in list: people of this phone + the admin's public list (_cfg.logins)
function loginChoices() {
  const L = (FS.cfg || {}).logins || {}, out = [], seen = new Set();
  known().forEach(k => { if (seen.has(k.u)) return; seen.add(k.u); const l = L[k.u]; out.push({u: k.u, t: (l && l.r ? l.r + " — " : "") + (l && l.n || k.n || k.u) + (k.u.includes("@") ? "" : " (" + k.u + ")")}); });
  Object.entries(L).sort((a, b) => (a[1].r || "").localeCompare(b[1].r || "") || a[0].localeCompare(b[0])).forEach(([u, l]) => { if (seen.has(u)) return; seen.add(u); out.push({u, t: (l.r ? l.r + " — " : "") + (l.n || u) + " (" + u + ")"}); });
  return out;
}
function lockScreen(mode, closable) {
  let L = $("lock"); if (!L) { L = document.createElement("div"); L.id = "lock"; L.className = "lock"; document.body.append(L); }
  document.body.dataset.lock = closable ? "" : "1";
  if ($("nameDlg").open) $("nameDlg").close();
  const a = FS.A.currentUser;
  const T = {
    login: ["Daxil olun", "İstifadəçi adınızı seçin və ya yazın, sonra parolu daxil edin. Hesabı admin yaradır."],
    setup: ["İlk admin hesabı", "Bu hesab saytın admini olacaq: qovluqlar (restoranlar), istifadəçilər və malların siyahısı onun əlindədir. Hesab yaradılan kimi sayta giriş yalnız parolla olacaq, işçilər üçün hesabları sonra “⚙️ İdarə → İstifadəçilər” bölməsində yaradırsınız."],
    pending: ["Gözləyin", "Hesabınız var, amma admin hələ sizə qovluq (restoran) təyin etməyib və ya girişiniz bağlanıb. Adminə yazın. Sonra bu səhifəni yeniləyin."]
  }[mode];
  const f = (id, label, type, ac, ph) => `<label><span>${label}</span><input id="${id}" type="${type}" autocomplete="${ac}" autocapitalize="none" spellcheck="false" placeholder="${ph || ""}" required></label>`;
  const choices = mode === "login" ? loginChoices() : [];
  const userField = mode === "login" ? `<label><span>İstifadəçi</span><select id="luSel" aria-label="Hesabınızı seçin"${choices.length ? "" : " hidden"}></select>
      <input id="lkMail" type="text" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="istifadəçi adı" required></label>`
    : mode === "setup" ? f("lkMail", "İstifadəçi adı", "text", "username", "məs.: admin") : "";
  L.innerHTML = `<form class="lock-c" novalidate><div class="eyebrow">Avadanlıq yoxlaması</div><h2></h2><p class="lock-t"></p>
    ${mode === "pending" ? `<p class="lock-me">👤 ${esc2(a ? userLabel("", a.email) || a.displayName || "" : "")}</p>` : ""}
    ${mode === "setup" ? f("lkName", "Adınız, soyadınız", "text", "name") : ""}
    ${userField}
    ${mode === "login" || mode === "setup" ? f("lkPass", "Parol" + (mode === "login" ? "" : " (ən azı 6 simvol)"), "password", mode === "login" ? "current-password" : "new-password") : ""}
    <p class="lock-err" id="lkErr" role="alert"></p>
    <button class="tool primary" type="submit" id="lkGo">${{login: "Daxil ol", setup: "Admin hesabını yarat", pending: "Yenilə"}[mode]}</button>
    <div class="lock-l"></div></form>`;
  L.querySelector("h2").textContent = T[0]; L.querySelector(".lock-t").textContent = T[1];
  const sel = $("luSel"), inp = $("lkMail");
  if (sel && choices.length) {
    sel.innerHTML = '<option value="">— Hesabınızı seçin —</option>' + choices.map(c => `<option value="${esc2(c.u)}">${esc2(c.t)}</option>`).join("") + '<option value="*">✎ Başqa istifadəçi adı yazım…</option>';
    const last = localStorage.getItem(LAST_LS) || "";
    const pick = v => { sel.value = v; inp.hidden = v !== "*"; inp.value = v === "*" ? "" : v; };
    pick(choices.some(c => c.u === last) ? last : "");
    sel.onchange = () => { pick(sel.value); (sel.value === "*" ? inp : $("lkPass")).focus(); };
  }
  const links = L.querySelector(".lock-l"), link = (t, fn) => { const b = document.createElement("button"); b.type = "button"; b.className = "lock-a"; b.textContent = t; b.onclick = fn; links.append(b); };
  if (mode === "login") link("Parolu unutmusunuz?", () => { $("lkErr").textContent = "Parolu admin yeniləyir: adminə yazın (⚙️ İdarə → İstifadəçilər → 🔑 Parol)."; });
  if (mode === "pending") link("Başqa hesabla daxil ol", async () => { await FS.au.signOut(FS.A); lockScreen("login"); });
  if (closable) link("Bağla", () => { L.remove(); document.body.dataset.lock = ""; });
  const err = t => { $("lkErr").textContent = t; }, val = id => ($(id) ? $(id).value.trim() : "");
  L.querySelector("form").onsubmit = async e => {
    e.preventDefault(); err(""); const go = $("lkGo"); go.disabled = true;
    const stop = t => { err(t); go.disabled = false; };
    try {
      if (mode === "pending") { location.reload(); return; }
      if (mode === "setup" && !val("lkName")) return stop("Adınızı yazın.");
      const typed = normUser(val("lkMail"));
      if (!typed) return stop(mode === "login" ? "İstifadəçini seçin və ya adını yazın." : "İstifadəçi adını yazın.");
      if (!typed.includes("@") && !validUser(typed)) return stop("İstifadəçi adı yalnız latın hərfləri, rəqəm, nöqtə, “-” və “_” ola bilər (2–30 simvol).");
      if (mode === "login") await FS.au.signInWithEmailAndPassword(FS.A, loginEmail(typed), $("lkPass").value);
      if (mode === "setup") await bootstrapAdmin(val("lkName"), typed, $("lkPass").value);
      remember(typed, mode === "setup" ? val("lkName") : "");
      try { localStorage.removeItem(AS_LS); } catch (x) {}
      saveAcct({on: true, uid: FS.A.currentUser.uid}); location.reload();
    } catch (x) { console.warn(x); stop(authMsg(x)); }
  };
  setTimeout(() => { const i = [...L.querySelectorAll("input")].find(x => !x.hidden && !x.value); if (i) i.focus(); }, 50);
}

// the very first admin: makes the account, turns logins on, registers Tarqovu as the first restaurant
async function bootstrapAdmin(name, login, pass) {
  const {fs, au, A} = FS, uname = login.includes("@") ? "" : login, email = uname ? uname + "@" + U_DOMAIN : login;
  let cred;
  try { cred = await au.createUserWithEmailAndPassword(A, email, pass); }
  catch (e) { if (e.code === "auth/email-already-in-use") cred = await au.signInWithEmailAndPassword(A, email, pass); else throw e; }
  const uid = cred.user.uid; await au.updateProfile(cred.user, {displayName: name});
  const c = await fs.getDoc(ydoc("_cfg"));
  if (c.exists() && c.data().auth) throw new Error("Admin artıq var. “Daxil ol” ilə girin.");
  await fs.setDoc(ydoc("_cfg"), Object.assign({auth: true, admins: [uid], at: fs.serverTimestamp()}, uname ? {logins: {[uname]: {e: email, n: name, r: "Admin"}}} : {}));
  await fs.setDoc(ydoc("_users"), {items: {[uid]: Object.assign({email, name, rests: ["tarqovu"], role: "admin"}, uname ? {username: uname} : {})}}, {merge: true});
  await fs.setDoc(ydoc("_rests"), {items: {tarqovu: {brand: "Popeyes", name: "Tarqovu filialı", addr: "Bakı, Nizami küç. 62A", project: "693107", sup: "Franke", slug: "Tarqovu"}}}, {merge: true});
  try { localStorage.setItem("cur-rest", "tarqovu"); } catch (e) {}
}

// ---------- called by boot() in index.html once Firebase is loaded: true = this person may use this restaurant ----------
window.gate = async function () {
  const {fs, au, A} = FS;
  const user = await new Promise(r => { const un = au.onAuthStateChanged(A, u => { un(); r(u); }); });
  let cfg;
  try { const s = await fs.getDoc(ydoc("_cfg")); cfg = s.exists() ? s.data() : {}; }
  catch (e) { cfg = {auth: !!ACCT.on, admins: (ACCT.admin || ACCT.as) && user ? [user.uid] : []}; }   // offline: what this phone knew
  FS.cfg = cfg; FS.user = user;
  if (!cfg.auth) { saveAcct({on: false}); renderAcct(); document.body.dataset.lock = ""; return true; }   // open mode, as before
  if (!user) { saveAcct({on: true}); lockScreen("login"); return false; }
  const admin = (cfg.admins || []).includes(user.uid);
  let users = null, rests = null;
  try { users = ((await fs.getDoc(ydoc("_users"))).data() || {}).items || {}; rests = ((await fs.getDoc(ydoc("_rests"))).data() || {}).items || {}; }
  catch (e) { if (ACCT.uid === user.uid) { renderAcct(); document.body.dataset.lock = ""; return (ACCT.rests || []).includes(RID); } throw e; }
  const prof = users[user.uid];
  if (!admin && !prof) { saveAcct({on: true, uid: user.uid}); lockScreen("pending"); return false; }
  const sortR = l => l.sort((x, y) => x === "tarqovu" ? -1 : y === "tarqovu" ? 1 : (rests[x].name || "").localeCompare(rests[y].name || ""));
  const restsOf = uid => sortR((cfg.admins || []).includes(uid) ? Object.keys(rests) : ((users[uid] || {}).rests || []).filter(r => rests[r]));
  const names = {}; Object.keys(rests).forEach(r => names[r] = [rests[r].brand, rests[r].name].filter(Boolean).join(" ") || r);
  const name = (prof && prof.name) || user.displayName || userLabel(prof && prof.username, user.email) || "İstifadəçi";
  // "Hesaba keç": the admin's session, the other person's folders
  let asId = null; try { asId = localStorage.getItem(AS_LS); } catch (e) {}
  const as = admin && asId && asId !== user.uid && users[asId] ? {uid: asId, name: users[asId].name || userLabel(users[asId].username, users[asId].email) || "İstifadəçi"} : null;
  if (asId && !as) try { localStorage.removeItem(AS_LS); } catch (e) {}
  const allowed = restsOf(as ? as.uid : user.uid);
  const people = admin ? Object.entries(users).filter(([u]) => u !== user.uid && restsOf(u).length).map(([u, p]) => ({uid: u, label: [p.name, userLabel(p.username, p.email)].filter(Boolean).join(" · ") || "İstifadəçi"})).sort((x, y) => x.label.localeCompare(y.label)) : [];
  saveAcct({on: true, uid: user.uid, email: user.email, name, admin: admin && !as, as, rests: allowed, names, people});
  if (user.email) remember((prof && prof.username) || userLabel("", user.email) || user.email, name, user.email);
  if (!allowed.length && as) { alert(as.name + " üçün hələ qovluq təyin edilməyib."); viewAs(null); return false; }
  if (!allowed.length) { lockScreen("pending"); return false; }
  if (!allowed.includes(RID)) { try { localStorage.setItem("cur-rest", allowed[0]); } catch (e) {} location.reload(); return false; }
  if (!LEGACY && rests[RID]) { Object.assign(REST, rests[RID]); try { localStorage.setItem(lsk("meta"), JSON.stringify(rests[RID])); } catch (e) {} applyRestHeader(); }
  // the person's name goes on every record and act (no separate name question); while viewing as someone, the admin's own name
  me = name; try { localStorage.setItem(LS_NAME, name); } catch (e) {} renderWho(); if ($("nameDlg").open) $("nameDlg").close();
  document.body.dataset.lock = ""; renderAcct(); paintFolder(); window.refreshSection?.();
  return true;
};
