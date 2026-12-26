/**
 * Home Dashboard – app.js
 * Képgaléria navigáció, beolvasás napló, admin panel, zoom/betűméret kezelés.
 */

// Lokálisan (localhost) → Flask közvetlenül; Docker/NAS-on → nginx proxy
const API = window.location.hostname === "localhost"
  ? "http://localhost:5001/api"
  : "/api";

// ── Állapot ──────────────────────────────────────────────────────────────────
let state = {
  menu: [],
  config: {},
  currentPath: null,
  currentImages: [],
  filteredImages: [],
  showUnreadOnly: false,
  lightboxIndex: -1,
  sidebarOpen: true,
};

// ── DOM hivatkozások ─────────────────────────────────────────────────────────
const $ = id => document.getElementById(id);
const menuContainer   = $("menu-container");
const welcomeScreen   = $("welcome-screen");
const galleryHeader   = $("gallery-header");
const imageGrid       = $("image-grid");
const galleryTitle    = $("gallery-title");
const galleryStats    = $("gallery-stats");
const lightbox        = $("lightbox");
const lightboxImg     = $("lightbox-img");
const lightboxFilename = $("lightbox-filename");
const lightboxCounter = $("lightbox-counter");
const lightboxReadStatus = $("lightbox-read-status");
const adminOverlay    = $("admin-overlay");
const adminPanel      = $("admin-panel");
const sidebar         = $("sidebar");

// ── Inicializálás ────────────────────────────────────────────────────────────
async function init() {
  await loadConfig();
  applyConfig();
  await loadMenu();
  bindEvents();
}

// ── Config betöltés és alkalmazás ───────────────────────────────────────────
async function loadConfig() {
  try {
    const r = await fetch(`${API}/admin`);
    state.config = await r.json();
  } catch {
    // Ha a backend nem elérhető, alapértelmezett értékek
    state.config = {
      font_size_open: 16,
      font_size_collapsed: 13,
      zoom_level: 1.0,
      images_per_row: 4,
      theme: "light",
      sidebar_width: 260,
      show_filename: true,
      show_read_badge: true,
      auto_mark_read: true,
    };
  }
}

function applyConfig() {
  const c = state.config;
  const root = document.documentElement;

  root.style.setProperty("--font-base", `${c.font_size_open}px`);
  root.style.setProperty("--zoom", c.zoom_level);
  root.style.setProperty("--sidebar-w", `${c.sidebar_width}px`);
  root.style.setProperty("--imgs-per-row", c.images_per_row);

  document.body.className = `theme-${c.theme || "light"}`;
}

// ── Menü betöltés ────────────────────────────────────────────────────────────
async function loadMenu() {
  try {
    const r = await fetch(`${API}/menu`);
    const data = await r.json();
    state.menu = data.menu || [];
    renderMenu();
  } catch {
    menuContainer.innerHTML =
      `<div class="menu-loading" style="color:#dc2626">
         Nem sikerült betölteni a menüt.<br>
         <small>Ellenőrizd, hogy a Flask szerver fut-e.</small>
       </div>`;
  }
}

function renderMenu() {
  menuContainer.innerHTML = "";

  if (!state.menu.length) {
    menuContainer.innerHTML = `<div class="menu-loading">Nincs adat a /data mappában.</div>`;
    return;
  }

  // PictureDir tartalmát lapítjuk: almenüit főmenü szintre emeljük
  const topItems = [];
  state.menu.filter(item => item.name !== "WWWData").forEach(item => {
    if (item.name === "PictureDir") {
      item.submenus.forEach(sub => topItems.push(sub));
    } else {
      topItems.push(item);
    }
  });

  // Kép nélküli mappákat (pl. script mappák) kiszűrjük a galériából
  const galleryItems = topItems.filter(item => {
    const subs = item.submenus || [];
    const directCount = item.image_count || item.direct_image_count || 0;
    const subCount = subs.reduce((s, sub) => {
      const subSubs = sub.submenus || [];
      return s + sub.image_count + subSubs.reduce((ss, ssItem) => ss + ssItem.image_count, 0);
    }, 0);
    return directCount + subCount > 0;
  });

  galleryItems.forEach(item => {
    const wrapper = document.createElement("div");
    wrapper.className = "main-menu-item";

    const submenus = item.submenus || [];
    const totalImages = submenus.reduce((s, sub) => s + sub.image_count, 0)
                        + (item.image_count || item.direct_image_count || 0);

    const header = document.createElement("div");
    header.className = "main-menu-header";
    header.innerHTML = `
      <span class="menu-arrow">▶</span>
      <span class="menu-name">${escHtml(item.name)}</span>
      <span class="menu-count">${totalImages}</span>
    `;

    const subList = document.createElement("div");
    subList.className = "submenu-list";

    // Ha vannak almenük, azokat jelenítjük meg; ha nincs, az elem maga kattintható
    if (submenus.length > 0) {
      submenus.forEach(sub => {
        const subItem = document.createElement("div");
        subItem.className = "submenu-item";
        subItem.dataset.path = sub.path;

        const readPct = sub.image_count > 0
          ? Math.round((sub.read_count / sub.image_count) * 100)
          : 0;

        subItem.innerHTML = `
          <span class="sub-name">${escHtml(sub.name)}</span>
          <span class="sub-count">${sub.image_count}</span>
          ${state.config.show_read_badge && sub.read_count > 0
            ? `<span class="sub-read-badge">${readPct}%</span>`
            : ""}
        `;

        subItem.addEventListener("click", () => selectSubmenu(sub.path, subItem));
        subList.appendChild(subItem);
      });

      header.addEventListener("click", () => {
        const isOpen = subList.classList.toggle("open");
        header.classList.toggle("open", isOpen);
        const size = isOpen
          ? state.config.font_size_open
          : state.config.font_size_collapsed;
        header.style.fontSize = `${size}px`;
      });
    } else {
      // Nincs almappa: kattintásra közvetlenül betölt
      header.style.cursor = "pointer";
      header.classList.add("leaf-item");
      header.addEventListener("click", () => selectSubmenu(item.path, header));
    }

    wrapper.appendChild(header);
    wrapper.appendChild(subList);
    menuContainer.appendChild(wrapper);
  });
}

// ── Almenü kiválasztás ───────────────────────────────────────────────────────
async function selectSubmenu(path, el) {
  // Kiemelés
  document.querySelectorAll(".submenu-item").forEach(i => i.classList.remove("active"));
  el.classList.add("active");

  state.currentPath = path;
  state.showUnreadOnly = false;
  $("show-unread-only").checked = false;

  await loadImages(path);
}

async function loadImages(path) {
  try {
    const r = await fetch(`${API}/images/${encodeURIComponent(path)}`);
    const data = await r.json();
    state.currentImages = data.images || [];
    renderGallery();
  } catch {
    imageGrid.innerHTML = `<p style="color:#dc2626;padding:20px">Hiba a képek betöltésekor.</p>`;
  }
}

// ── Galéria renderelés ───────────────────────────────────────────────────────
function renderGallery() {
  const imgs = state.showUnreadOnly
    ? state.currentImages.filter(img => !img.read)
    : state.currentImages;

  state.filteredImages = imgs;

  welcomeScreen.classList.add("hidden");
  galleryHeader.classList.remove("hidden");
  imageGrid.classList.remove("hidden");

  // Fejléc
  const total = state.currentImages.length;
  const readCount = state.currentImages.filter(i => i.read).length;
  const parts = state.currentPath.split("/");
  galleryTitle.textContent = parts[parts.length - 1];
  galleryStats.textContent = `${total} kép · ${readCount} olvasott · ${total - readCount} olvasatlan`;

  // Rács
  imageGrid.innerHTML = "";
  if (!imgs.length) {
    imageGrid.innerHTML = `<p style="color:var(--text-muted);padding:20px">
      ${state.showUnreadOnly ? "Nincs olvasatlan kép." : "Nincs kép ebben a mappában."}
    </p>`;
    return;
  }

  imgs.forEach((img, idx) => {
    const card = document.createElement("div");
    card.className = `image-card${img.read ? " is-read" : ""}`;
    card.dataset.idx = idx;

    card.innerHTML = `
      <img src="${API}/image/${encodeURIComponent(img.path)}"
           alt="${escHtml(img.name)}"
           loading="lazy" />
      <div class="image-card-footer">
        ${state.config.show_filename
          ? `<span class="img-filename" title="${escHtml(img.name)}">${escHtml(img.name)}</span>`
          : ""}
        ${state.config.show_read_badge
          ? (img.read
              ? `<span class="read-badge">✓</span>`
              : `<span class="unread-badge">új</span>`)
          : ""}
      </div>
    `;

    card.addEventListener("click", () => openLightbox(idx));
    imageGrid.appendChild(card);
  });
}

// ── Lightbox ─────────────────────────────────────────────────────────────────
function openLightbox(idx) {
  state.lightboxIndex = idx;
  lightbox.classList.remove("hidden");
  showLightboxImage(idx);
  document.body.style.overflow = "hidden";
}

function closeLightbox() {
  lightbox.classList.add("hidden");
  document.body.style.overflow = "";
  state.lightboxIndex = -1;
}

function showLightboxImage(idx) {
  const imgs = state.filteredImages;
  if (idx < 0 || idx >= imgs.length) return;

  const img = imgs[idx];
  lightboxImg.src = `${API}/image/${encodeURIComponent(img.path)}`;
  lightboxImg.alt = img.name;
  lightboxFilename.textContent = img.name;
  lightboxCounter.textContent = `${idx + 1} / ${imgs.length}`;
  lightboxReadStatus.textContent = img.read ? "✓ Olvasott" : "";
  lightboxReadStatus.style.color = img.read ? "#4ade80" : "#fbbf24";

  // Auto beolvasás jelölés
  if (state.config.auto_mark_read && !img.read) {
    markRead(img.path);
  }
}

async function markRead(imagePath) {
  try {
    const r = await fetch(`${API}/read-log`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image_path: imagePath }),
    });
    const data = await r.json();

    if (r.ok || data.status === "already_read") {
      // Frissítjük a helyi állapotot
      const all = state.currentImages.find(i => i.path === imagePath);
      const filt = state.filteredImages.find(i => i.path === imagePath);
      if (all) all.read = true;
      if (filt) filt.read = true;

      // Kártya frissítése
      const idx = state.filteredImages.findIndex(i => i.path === imagePath);
      const card = imageGrid.querySelector(`[data-idx="${idx}"]`);
      if (card) card.classList.add("is-read");

      // Stat frissítés
      const readCount = state.currentImages.filter(i => i.read).length;
      const total = state.currentImages.length;
      galleryStats.textContent =
        `${total} kép · ${readCount} olvasott · ${total - readCount} olvasatlan`;

      // Lightbox státusz
      if (state.lightboxIndex === idx) {
        lightboxReadStatus.textContent = "✓ Olvasott";
        lightboxReadStatus.style.color = "#4ade80";
      }
    }
  } catch {}
}

// ── Navigáció a lightboxban ──────────────────────────────────────────────────
function lightboxNext() {
  const next = state.lightboxIndex + 1;
  if (next < state.filteredImages.length) {
    state.lightboxIndex = next;
    showLightboxImage(next);
  }
}

function lightboxPrev() {
  const prev = state.lightboxIndex - 1;
  if (prev >= 0) {
    state.lightboxIndex = prev;
    showLightboxImage(prev);
  }
}

// ── Admin panel ──────────────────────────────────────────────────────────────
function openAdmin() {
  const c = state.config;

  // Mezők feltöltése
  const setVal = (id, val) => { const el = $(id); if (el) el.value = val; };
  setVal("cfg-font-open", c.font_size_open);
  setVal("cfg-font-collapsed", c.font_size_collapsed);
  setVal("cfg-zoom", c.zoom_level);
  setVal("cfg-images-row", c.images_per_row);
  setVal("cfg-sidebar-width", c.sidebar_width);
  setVal("cfg-theme", c.theme);

  const setCheck = (id, val) => { const el = $(id); if (el) el.checked = !!val; };
  setCheck("cfg-show-filename", c.show_filename);
  setCheck("cfg-show-badge", c.show_read_badge);
  setCheck("cfg-auto-read", c.auto_mark_read);

  updateAdminLabels();
  loadLogStats();

  adminOverlay.classList.remove("hidden");
  adminPanel.classList.remove("hidden");
}

function closeAdmin() {
  adminOverlay.classList.add("hidden");
  adminPanel.classList.add("hidden");
}

function updateAdminLabels() {
  const label = (id, suffix) => {
    const el = $(id);
    const lbl = $(`${id}-val`);
    if (el && lbl) lbl.textContent = el.value + suffix;
  };
  label("cfg-font-open", "px");
  label("cfg-font-collapsed", "px");
  label("cfg-zoom", "×");
  label("cfg-images-row", "");
  label("cfg-sidebar-width", "px");
}

async function loadLogStats() {
  try {
    const r = await fetch(`${API}/read-log`);
    const data = await r.json();
    const entries = data.entries || [];

    // Kategóriánkénti bontás
    const byCategory = {};
    entries.forEach(e => {
      byCategory[e.category] = (byCategory[e.category] || 0) + 1;
    });

    const lines = Object.entries(byCategory)
      .map(([k, v]) => `${k}: ${v} db`)
      .join("<br>");

    $("admin-log-stats").innerHTML =
      `Összesen: <strong>${entries.length}</strong> beolvasott kép<br>${lines || "—"}`;
  } catch {
    $("admin-log-stats").textContent = "Nem sikerült betölteni a naplót.";
  }
}

async function saveAdmin() {
  const get = id => $(id)?.value;
  const getNum = id => parseFloat(get(id));
  const getInt = id => parseInt(get(id));
  const getCheck = id => $(id)?.checked;

  const cfg = {
    font_size_open: getInt("cfg-font-open"),
    font_size_collapsed: getInt("cfg-font-collapsed"),
    zoom_level: getNum("cfg-zoom"),
    images_per_row: getInt("cfg-images-row"),
    sidebar_width: getInt("cfg-sidebar-width"),
    theme: get("cfg-theme"),
    show_filename: getCheck("cfg-show-filename"),
    show_read_badge: getCheck("cfg-show-badge"),
    auto_mark_read: getCheck("cfg-auto-read"),
  };

  try {
    const r = await fetch(`${API}/admin`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cfg),
    });
    state.config = (await r.json()).config || cfg;
  } catch {
    state.config = { ...state.config, ...cfg };
  }

  applyConfig();
  closeAdmin();

  // Ha van aktív galéria, újrarendereljük a beállításokkal
  if (state.currentPath) renderGallery();
}

// ── Zoom / betűméret ─────────────────────────────────────────────────────────
function adjustZoom(delta) {
  const newZoom = Math.min(2.0, Math.max(0.5,
    parseFloat((state.config.zoom_level + delta).toFixed(1))
  ));
  state.config.zoom_level = newZoom;
  document.documentElement.style.setProperty("--zoom", newZoom);
  persistConfig();
}

function adjustFontSize(delta) {
  const newSize = Math.min(24, Math.max(12, (state.config.font_size_open || 16) + delta));
  state.config.font_size_open = newSize;
  document.documentElement.style.setProperty("--font-base", `${newSize}px`);
  persistConfig();
}

function resetZoom() {
  state.config.zoom_level = 1.0;
  state.config.font_size_open = 16;
  document.documentElement.style.setProperty("--zoom", 1);
  document.documentElement.style.setProperty("--font-base", "16px");
  persistConfig();
}

async function persistConfig() {
  try {
    await fetch(`${API}/admin`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(state.config),
    });
  } catch {}
}

// ── Segédfüggvények ──────────────────────────────────────────────────────────
function escHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// ── Esemény kötések ──────────────────────────────────────────────────────────
function bindEvents() {
  // Sidebar toggle
  const sidebarToggleBtn = $("sidebar-toggle");
  if (sidebarToggleBtn) {
    sidebarToggleBtn.addEventListener("click", () => {
      state.sidebarOpen = !state.sidebarOpen;
      sidebar.classList.toggle("collapsed", !state.sidebarOpen);
    });
  }

  // Zoom/betűméret gombok
  $("zoom-in-btn").addEventListener("click", () => adjustFontSize(1));
  $("zoom-out-btn").addEventListener("click", () => adjustFontSize(-1));
  $("zoom-reset-btn").addEventListener("click", resetZoom);

  // Admin
  $("admin-open-btn").addEventListener("click", openAdmin);
  $("admin-close-btn").addEventListener("click", closeAdmin);
  $("admin-cancel-btn").addEventListener("click", closeAdmin);
  adminOverlay.addEventListener("click", closeAdmin);
  $("admin-save-btn").addEventListener("click", saveAdmin);

  // Admin sliders – live labels
  ["cfg-font-open", "cfg-font-collapsed", "cfg-zoom", "cfg-images-row", "cfg-sidebar-width"]
    .forEach(id => {
      const el = $(id);
      if (el) el.addEventListener("input", updateAdminLabels);
    });

  // Beolvasás napló reset
  $("admin-reset-all-log").addEventListener("click", async () => {
    if (!confirm("Biztosan törlöd az összes beolvasási bejegyzést?")) return;
    try {
      await fetch(`${API}/read-log/reset`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      // Helyi állapot frissítése
      state.currentImages.forEach(i => i.read = false);
      if (state.currentPath) renderGallery();
      loadLogStats();
    } catch {}
  });

  // Galéria toolbar
  $("mark-all-read-btn").addEventListener("click", async () => {
    const unread = state.currentImages.filter(i => !i.read);
    for (const img of unread) await markRead(img.path);
    renderGallery();
  });

  $("reset-read-btn").addEventListener("click", async () => {
    if (!state.currentPath) return;
    if (!confirm("Visszaállítod olvasatlanra az összes képet ebben a mappában?")) return;
    try {
      await fetch(`${API}/read-log/reset`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category: state.currentPath }),
      });
      state.currentImages.forEach(i => i.read = false);
      renderGallery();
    } catch {}
  });

  $("show-unread-only").addEventListener("change", e => {
    state.showUnreadOnly = e.target.checked;
    renderGallery();
  });

  // Lightbox
  $("lightbox-close").addEventListener("click", closeLightbox);
  $("lightbox-prev").addEventListener("click", lightboxPrev);
  $("lightbox-next").addEventListener("click", lightboxNext);
  lightbox.addEventListener("click", e => {
    if (e.target === lightbox) closeLightbox();
  });

  // Billentyűzet
  document.addEventListener("keydown", e => {
    if (!lightbox.classList.contains("hidden")) {
      if (e.key === "ArrowRight" || e.key === "ArrowDown") lightboxNext();
      else if (e.key === "ArrowLeft" || e.key === "ArrowUp") lightboxPrev();
      else if (e.key === "Escape") closeLightbox();
    }
  });
}

// ── Indítás ───────────────────────────────────────────────────────────────────
init();
