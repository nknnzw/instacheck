// ===== Tab navbar aktif saat scroll =====
const tabLinks = [...document.querySelectorAll(".tabs a")];
const secs = tabLinks.map((a) => document.querySelector(a.getAttribute("href")));
function setActive() {
  let idx = 0;
  secs.forEach((s, i) => { if (s && s.getBoundingClientRect().top < innerHeight * 0.4) idx = i; });
  tabLinks.forEach((a, i) => a.classList.toggle("active", i === idx));
}
addEventListener("scroll", setActive, { passive: true }); setActive();
tabLinks.forEach((a) => a.addEventListener("click", (e) => {
  e.preventDefault();
  const t = document.querySelector(a.getAttribute("href"));
  const top = a.getAttribute("href") === "#home" ? 0 : t.getBoundingClientRect().top + scrollY - 80;
  scrollTo({ top, behavior: "smooth" });
}));

// ===== Upload =====
const dropzone = document.getElementById("dropzone");
const fileInput = document.getElementById("fileInput");

dropzone.addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", () => handleFiles([...fileInput.files]));
["dragenter", "dragover"].forEach((ev) =>
  dropzone.addEventListener(ev, (e) => { e.preventDefault(); dropzone.classList.add("drag"); })
);
["dragleave", "drop"].forEach((ev) =>
  dropzone.addEventListener(ev, (e) => { e.preventDefault(); dropzone.classList.remove("drag"); })
);
dropzone.addEventListener("drop", (e) => handleFiles([...e.dataTransfer.files]));

// ===== Parsing data Instagram =====
// Mengumpulkan semua file .json (dari .zip atau langsung)
async function collectJson(files) {
  const out = []; // {name, data}
  for (const f of files) {
    const lower = f.name.toLowerCase();
    if (lower.endsWith(".zip")) {
      const zip = await JSZip.loadAsync(f);
      for (const path of Object.keys(zip.files)) {
        if (zip.files[path].dir || !path.toLowerCase().endsWith(".json")) continue;
        try { out.push({ name: path, data: JSON.parse(await zip.files[path].async("string")) }); } catch (_) {}
      }
    } else if (lower.endsWith(".json")) {
      try { out.push({ name: f.name, data: JSON.parse(await f.text()) }); } catch (_) {}
    }
  }
  return out;
}

// Ambil username + link dari berbagai format export Instagram
function extractUsers(data) {
  const list = Array.isArray(data) ? data : data.relationships_following || data.relationships_followers || [];
  const users = new Map();
  for (const item of list) {
    const s = (item.string_list_data && item.string_list_data[0]) || {};
    const name = s.value || item.title;
    if (name) users.set(name, s.href || "https://www.instagram.com/" + name);
  }
  return users;
}

async function handleFiles(files) {
  files = files.filter((f) => f.name.toLowerCase().endsWith(".zip"));
  if (!files.length) return showResult("<h2>Ups 😿</h2><p>Hanya file <b>.zip</b> yang bisa diupload. Pakai file zip hasil export data Instagram (format JSON) ya!</p>");
  const jsons = await collectJson(files);
  const followers = new Map(), following = new Map();
  for (const { name, data } of jsons) {
    const base = name.split("/").pop().toLowerCase();
    if (/^followers(_\d+)?\.json$/.test(base)) extractUsers(data).forEach((v, k) => followers.set(k, v));
    else if (base === "following.json") extractUsers(data).forEach((v, k) => following.set(k, v));
  }
  if (!followers.size && !following.size) {
    return showResult("<h2>Ups 😿</h2><p>File followers/following tidak ditemukan. Pastikan kamu export data dalam format <b>JSON</b> lalu upload file .zip-nya (atau followers_1.json &amp; following.json).</p>");
  }

  const notFollowingBack = [...following.keys()].filter((u) => !followers.has(u));
  const fans = [...followers.keys()].filter((u) => !following.has(u));

  // Bandingkan dengan upload sebelumnya (disimpan di browser) untuk deteksi yang unfollow
  let unfollowed = [], prev = null;
  try { prev = JSON.parse(localStorage.getItem("instacheck_followers")); } catch (_) {}
  if (prev && followers.size) unfollowed = prev.filter((u) => !followers.has(u));
  try { if (followers.size) localStorage.setItem("instacheck_followers", JSON.stringify([...followers.keys()])); } catch (_) {}

  const li = (arr, map) => arr.length
    ? "<ul>" + arr.map((u) => `<li><a href="${map.get(u) || "https://www.instagram.com/" + u}" target="_blank" rel="noopener">${esc(u)}</a></li>`).join("") + "</ul>"
    : "<p>Tidak ada 🎉</p>";

  let html = `<h2>Hasil InstaCheck</h2><p>Followers: <b>${followers.size}</b> &nbsp;|&nbsp; Following: <b>${following.size}</b></p>`;
  if (following.size) html += `<h3>Tidak follow balik kamu (${notFollowingBack.length})</h3>` + li(notFollowingBack, following);
  if (following.size && followers.size) html += `<h3>Kamu tidak follow balik (${fans.length})</h3>` + li(fans, followers);
  if (prev) html += `<h3>Unfollow sejak upload terakhir (${unfollowed.length})</h3>` + li(unfollowed, new Map());
  else if (followers.size) html += `<p><i>Upload lagi nanti untuk melihat siapa yang unfollow sejak hari ini.</i></p>`;
  showResult(html);
  fileInput.value = "";
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function showResult(html) {
  const el = document.getElementById("result");
  el.innerHTML = `<div class="box">${html}<button type="button">Tutup</button></div>`;
  el.hidden = false;
  el.querySelector("button").onclick = () => (el.hidden = true);
  el.onclick = (e) => { if (e.target === el) el.hidden = true; };
}
