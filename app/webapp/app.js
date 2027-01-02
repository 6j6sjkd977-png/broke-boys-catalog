const tg = window.Telegram?.WebApp;

function keepMiniAppOpen() {
  if (!tg) return;
  tg.ready();
  tg.expand();
  tg.disableVerticalSwipes?.();
}

keepMiniAppOpen();
tg?.onEvent?.("viewportChanged", keepMiniAppOpen);
tg?.onEvent?.("activated", keepMiniAppOpen);

function nestedScroller(node) {
  let el = node instanceof Element ? node : node?.parentElement;
  while (el && el !== document.body && el !== document.documentElement) {
    const style = getComputedStyle(el);
    const canScroll = /(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1;
    if (canScroll) return el;
    el = el.parentElement;
  }
  return null;
}

function pageScrollTop() {
  return window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;
}

let swipeStartX = 0;
let swipeStartY = 0;
document.addEventListener("touchstart", (event) => {
  if (event.touches.length !== 1) return;
  swipeStartX = event.touches[0].clientX;
  swipeStartY = event.touches[0].clientY;
}, { passive: true });
document.addEventListener("touchmove", (event) => {
  if (event.touches.length !== 1) return;
  const dx = event.touches[0].clientX - swipeStartX;
  const dy = event.touches[0].clientY - swipeStartY;
  if (dy <= 2 || Math.abs(dy) <= Math.abs(dx)) return;
  const scroller = nestedScroller(event.target);
  const atTop = scroller ? scroller.scrollTop <= 0 : pageScrollTop() <= 0;
  if (atTop) event.preventDefault();
}, { passive: false });

const LIKE_KEY = "bbc_likes";
const CART_KEY = "bbc_cart";
const RECENT_KEY = "bbc_recent";
const GUEST_KEY = "bbc_guest";
const BRANDS = [
  "C.P. Company",
  "Palm Angels",
  "Stone Island",
  "Louis Vuitton",
  "Chrome Hearts",
  "Off-White",
  "Timberland",
  "Billionaire Boys Club",
  "BBC",
  "AMIRI",
  "Amiri",
  "Gucci",
  "Nike",
  "Jordan",
];
const SIZE_ORDER = ["XXS", "XS", "XS/S", "S", "S-M", "M", "L", "XL", "XXL", "UNI"];

const state = {
  query: "",
  category: "",
  brand: "",
  size: "",
  price: "",
  sort: "default",
  items: [],
  allItems: [],
  categories: [],
  canEdit: false,
  current: null,
  photos: [],
  photoIndex: 0,
  seller: "workstyle_95",
  reviews: "https://t.me/otzivybroke",
  channel: "br0ke_shop",
  ownerId: "7900189629",
  statsUrl: "",
  liveApi: false,
  tab: "catalog",
  likes: loadIds(LIKE_KEY),
  cart: loadIds(CART_KEY),
  recent: loadIds(RECENT_KEY),
  openedRequested: false,
};

const zoom = {
  scale: 1,
  x: 0,
  y: 0,
  startDist: 0,
  startScale: 1,
  lastX: 0,
  lastY: 0,
  pinching: false,
  panning: false,
  lastTap: 0,
};

const els = {
  search: document.getElementById("search"),
  sort: document.getElementById("sort"),
  chips: document.getElementById("chips"),
  brandChips: document.getElementById("brandChips"),
  sizeChips: document.getElementById("sizeChips"),
  priceChips: document.getElementById("priceChips"),
  resetFilters: document.getElementById("resetFilters"),
  activeFilters: document.getElementById("activeFilters"),
  statsHeadBtn: document.getElementById("statsHeadBtn"),
  statsSheet: document.getElementById("statsSheet"),
  statsOnline: document.getElementById("statsOnline"),
  statsTotal: document.getElementById("statsTotal"),
  statsList: document.getElementById("statsList"),
  statsEmpty: document.getElementById("statsEmpty"),
  recentBlock: document.getElementById("recentBlock"),
  recentRow: document.getElementById("recentRow"),
  favClearSold: document.getElementById("favClearSold"),
  cartClearSold: document.getElementById("cartClearSold"),
  grid: document.getElementById("grid"),
  favGrid: document.getElementById("favGrid"),
  count: document.getElementById("count"),
  favCount: document.getElementById("favCount"),
  cartCount: document.getElementById("cartCount"),
  empty: document.getElementById("empty"),
  favEmpty: document.getElementById("favEmpty"),
  cartEmpty: document.getElementById("cartEmpty"),
  addBtn: document.getElementById("addBtn"),
  detail: document.getElementById("detail"),
  editor: document.getElementById("editor"),
  form: document.getElementById("itemForm"),
  formTitle: document.getElementById("formTitle"),
  detailActions: document.getElementById("detailActions"),
  lightbox: document.getElementById("lightbox"),
  lightboxImg: document.getElementById("lightboxImg"),
  lightboxCount: document.getElementById("lightboxCount"),
  lightboxPrev: document.getElementById("lightboxPrev"),
  lightboxNext: document.getElementById("lightboxNext"),
  catalogPane: document.getElementById("catalogPane"),
  favPane: document.getElementById("favPane"),
  cartPane: document.getElementById("cartPane"),
  cartList: document.getElementById("cartList"),
  cartTotal: document.getElementById("cartTotal"),
  cartSum: document.getElementById("cartSum"),
  cartBuyBtn: document.getElementById("cartBuyBtn"),
  cartBadge: document.getElementById("cartBadge"),
  detailLikeBtn: document.getElementById("detailLikeBtn"),
  detailCartBtn: document.getElementById("detailCartBtn"),
  detailOrderBtn: document.getElementById("detailOrderBtn"),
  orderForm: document.getElementById("orderForm"),
  orderNote: document.getElementById("orderNote"),
};

const ICONS = {
  Футболки: "👕",
  Лонгсливы: "👕",
  Свитшоты: "🧥",
  Худи: "🧥",
  Свитеры: "🧶",
  Джинсы: "👖",
  Шорты: "🩳",
  Штаны: "👖",
  Куртки: "🧥",
  Обувь: "👟",
  Сумки: "🎒",
  Шапки: "🧢",
  Аксессуары: "⌚️",
  Другое: "📦",
};

function loadIds(key) {
  try {
    const raw = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(raw) ? raw.map(Number).filter(Boolean) : [];
  } catch {
    return [];
  }
}

function saveIds(key, ids) {
  localStorage.setItem(key, JSON.stringify(ids));
}

function headers() {
  const initData = tg?.initData || "";
  return initData ? { "X-Telegram-Init-Data": initData } : {};
}

function money(value) {
  if (value == null || value === "") return "Цена не указана";
  return `${Number(value).toLocaleString("ru-RU")} ₽`;
}

function conditionLabel(item) {
  const raw = String(item?.condition || "").trim();
  if (!raw) return "";
  return raw.includes("/") ? raw : `${raw}/10`;
}

function brandOf(item) {
  const title = String(item?.title || "");
  const found = BRANDS.find((brand) => title.toLowerCase().includes(brand.toLowerCase()));
  if (!found) return "";
  if (found === "Amiri") return "AMIRI";
  if (found === "Billionaire Boys Club") return "BBC";
  return found;
}

function sizeOf(item) {
  const raw = String(item?.size || "").trim().toUpperCase().replace(/\s+/g, "");
  if (!raw) return "";
  if (raw === "S/M" || raw === "S-M") return "S-M";
  return raw;
}

function sizeLabel(value) {
  return value === "S-M" ? "S-M" : value;
}

function filtersActive() {
  return Boolean(state.category || state.brand || state.size || state.price || state.query);
}

function isNew(item) {
  const created = Date.parse(item?.created_at || "");
  if (!created) return false;
  const ageDays = (Date.now() - created) / 86400000;
  if (ageDays > 5) return false;
  const newest = [...state.allItems]
    .sort((a, b) => Number(b.id) - Number(a.id))
    .slice(0, 16)
    .map((row) => Number(row.id));
  return newest.includes(Number(item.id));
}

function itemMessage(item) {
  const size = item.size ? `, размер ${item.size}` : "";
  const condition = conditionLabel(item);
  const cond = condition ? `, состояние ${condition}` : "";
  return `Здравствуйте! Хочу купить:\n\n• ${item.title}${size}${cond} — ${money(item.price)}`;
}

function sellerLink(text) {
  return `https://t.me/${state.seller}?text=${encodeURIComponent(text)}`;
}

function requestedItemId() {
  const params = new URLSearchParams(location.search);
  const fromQuery = Number(params.get("item"));
  if (fromQuery) return fromQuery;
  const hash = String(location.hash || "").match(/item=(\d+)/);
  if (hash) return Number(hash[1]);
  const start = String(tg?.initDataUnsafe?.start_param || "");
  const match = start.match(/(\d+)/);
  return match ? Number(match[1]) : 0;
}

function applyReviews() {
  const url = state.reviews || "https://t.me/otzivybroke";
  const header = document.getElementById("reviewsLink");
  const detail = document.getElementById("reviewsDetailBtn");
  if (header) header.href = url;
  if (detail) detail.href = url;
  const channel = document.getElementById("channelLink");
  if (channel) channel.href = `https://t.me/${state.channel || "br0ke_shop"}`;
}

function isAvailable(item) {
  return Boolean(item) && item.in_stock !== false;
}

function itemUrl(item) {
  const path = location.pathname.endsWith("/")
    ? location.pathname
    : location.pathname.replace(/\/[^/]*$/, "/");
  return `${location.origin}${path}?item=${item.id}`;
}

async function shareItem(item) {
  const url = itemUrl(item);
  const text = `${item.title} — ${money(item.price)}`;
  if (tg?.openTelegramLink) {
    tg.openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`);
    return;
  }
  if (navigator.share) {
    try {
      await navigator.share({ title: item.title, text, url });
      return;
    } catch {
      return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
  } catch {
    window.prompt("Ссылка на вещь", url);
  }
}

function haptic(kind = "light") {
  tg?.HapticFeedback?.impactOccurred?.(kind);
}

function itemById(id) {
  return state.allItems.find((row) => Number(row.id) === Number(id))
    || state.items.find((row) => Number(row.id) === Number(id));
}

function itemPhotos(item, thumbs = false) {
  const source = thumbs ? (item.thumbs || item.photos || []) : (item.photos || []);
  const photos = [...source];
  const cover = thumbs ? (item.thumb || item.photo) : item.photo;
  if (cover && !photos.includes(cover)) photos.unshift(cover);
  return photos.filter(Boolean);
}

function pruneSaved() {
  const alive = new Set(state.allItems.map((item) => Number(item.id)));
  state.likes = state.likes.filter((id) => alive.has(id));
  state.cart = state.cart.filter((id) => alive.has(id));
  state.recent = state.recent.filter((id) => alive.has(id));
  saveIds(LIKE_KEY, state.likes);
  saveIds(CART_KEY, state.cart);
  saveIds(RECENT_KEY, state.recent);
}

function rememberRecent(id) {
  const itemId = Number(id);
  if (!itemId) return;
  state.recent = [itemId, ...state.recent.filter((row) => row !== itemId)].slice(0, 8);
  saveIds(RECENT_KEY, state.recent);
}

function soldSaved(ids) {
  return ids.filter((id) => {
    const item = itemById(id);
    return item && !isAvailable(item);
  });
}

function clearSold(kind) {
  if (kind === "likes") {
    state.likes = state.likes.filter((id) => isAvailable(itemById(id)));
    saveIds(LIKE_KEY, state.likes);
  } else {
    state.cart = state.cart.filter((id) => isAvailable(itemById(id)));
    saveIds(CART_KEY, state.cart);
  }
  haptic("light");
  renderSaved();
}

function isLiked(id) {
  return state.likes.includes(Number(id));
}

function inCart(id) {
  return state.cart.includes(Number(id));
}

function toggleLike(id) {
  const itemId = Number(id);
  if (isLiked(itemId)) state.likes = state.likes.filter((row) => row !== itemId);
  else state.likes = [...state.likes, itemId];
  saveIds(LIKE_KEY, state.likes);
  haptic("light");
  renderSaved();
  if (state.current && Number(state.current.id) === itemId) syncDetailActions();
}

function toggleCart(id) {
  const itemId = Number(id);
  const item = itemById(itemId);
  if (!inCart(itemId) && !isAvailable(item)) return;
  if (inCart(itemId)) state.cart = state.cart.filter((row) => row !== itemId);
  else state.cart = [...state.cart, itemId];
  saveIds(CART_KEY, state.cart);
  haptic("medium");
  renderSaved();
  if (state.current && Number(state.current.id) === itemId) syncDetailActions();
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: { ...headers(), ...(options.headers || {}) },
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: "Ошибка запроса" }));
    throw new Error(error.detail || "Ошибка запроса");
  }
  return response.json();
}

function wordFor(n) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return "вещь";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "вещи";
  return "вещей";
}

function renderChips() {
  const names = ["Все", ...state.categories];
  els.chips.innerHTML = names
    .map((name) => {
      const value = name === "Все" ? "" : name;
      const active = state.category === value ? "active" : "";
      return `<button class="chip ${active}" data-category="${value}" type="button">${name}</button>`;
    })
    .join("");
}

function renderPriceChips() {
  const options = [
    ["", "Любая цена"],
    ["under", "До 5 000"],
    ["mid", "5–10 000"],
    ["over", "От 10 000"],
  ];
  els.priceChips.innerHTML = options
    .map(([value, label]) => {
      const active = state.price === value ? "active" : "";
      return `<button class="chip ${active}" data-price="${value}" type="button">${label}</button>`;
    })
    .join("");
}

function stockItems() {
  return state.allItems.filter(isAvailable);
}

function renderBrandChips() {
  const counts = new Map();
  stockItems().forEach((item) => {
    const brand = brandOf(item);
    if (!brand) return;
    counts.set(brand, (counts.get(brand) || 0) + 1);
  });
  const brands = [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ru"))
    .map(([brand]) => brand);
  const names = ["Все бренды", ...brands];
  els.brandChips.innerHTML = names
    .map((name) => {
      const value = name === "Все бренды" ? "" : name;
      const active = state.brand === value ? "active" : "";
      return `<button class="chip ${active}" data-brand="${value}" type="button">${name}</button>`;
    })
    .join("");
}

function renderSizeChips() {
  const sizes = [...new Set(stockItems().map(sizeOf).filter(Boolean))];
  sizes.sort((a, b) => {
    const ai = SIZE_ORDER.indexOf(a);
    const bi = SIZE_ORDER.indexOf(b);
    if (ai !== -1 || bi !== -1) return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
    const an = Number(a);
    const bn = Number(b);
    if (Number.isFinite(an) && Number.isFinite(bn)) return an - bn;
    return a.localeCompare(b, "ru");
  });
  const names = ["Все размеры", ...sizes];
  els.sizeChips.innerHTML = names
    .map((name) => {
      const value = name === "Все размеры" ? "" : name;
      const active = state.size === value ? "active" : "";
      return `<button class="chip ${active}" data-size="${value}" type="button">${name === "Все размеры" ? name : sizeLabel(name)}</button>`;
    })
    .join("");
}

function renderReset() {
  els.resetFilters.hidden = !filtersActive();
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function priceFilterLabel() {
  if (state.price === "under") return "До 5 000";
  if (state.price === "mid") return "5–10 000";
  if (state.price === "over") return "От 10 000";
  return "";
}

function renderActiveFilters() {
  const items = [];
  if (state.query) items.push(["query", `Поиск: ${state.query}`]);
  if (state.category) items.push(["category", state.category]);
  if (state.brand) items.push(["brand", state.brand]);
  if (state.size) items.push(["size", `Размер ${state.size}`]);
  if (state.price) items.push(["price", priceFilterLabel()]);
  els.activeFilters.hidden = items.length === 0;
  els.activeFilters.innerHTML = items
    .map(([key, label]) => `<button class="chip active-filter" data-clear="${key}" type="button">${escapeHtml(label)} ×</button>`)
    .join("");
}

function clearFilter(key) {
  if (key === "query") {
    state.query = "";
    els.search.value = "";
  }
  if (key === "category") state.category = "";
  if (key === "brand") state.brand = "";
  if (key === "size") state.size = "";
  if (key === "price") state.price = "";
  refreshCatalog();
}

function previewCard(item) {
  const photo = item.thumb || item.photo;
  const visual = photo
    ? `<img src="${photo}" alt="">`
    : `<div class="card-fallback">${ICONS[item.category] || "📦"}</div>`;
  const size = item.size ? `размер ${item.size}<br>` : "";
  const sold = isAvailable(item) ? "" : "Продано<br>";
  return `<button class="similar-card" data-open="${item.id}" type="button">${visual}<span>${item.title}<br>${size}${sold}${money(item.price)}</span></button>`;
}

function renderRecent() {
  const items = state.recent.map(itemById).filter(Boolean);
  els.recentBlock.hidden = items.length === 0;
  els.recentRow.innerHTML = items.map(previewCard).join("");
}

function matchesPrice(item) {
  const price = Number(item.price);
  if (!state.price) return true;
  if (!Number.isFinite(price)) return false;
  if (state.price === "under") return price <= 5000;
  if (state.price === "mid") return price > 5000 && price <= 10000;
  if (state.price === "over") return price > 10000;
  return true;
}

function cardMedia(item) {
  const photos = itemPhotos(item, true);
  const slides = photos.length
    ? photos.map((src) => `<img src="${src}" alt="" loading="lazy" decoding="async">`).join("")
    : `<div class="card-fallback">${ICONS[item.category] || "📦"}</div>`;
  const dots = photos.length > 1
    ? `<div class="card-dots">${photos.map((_, index) => `<span class="${index === 0 ? "active" : ""}"></span>`).join("")}</div>`
    : "";
  return `
    <div class="card-media" data-open="${item.id}">
      <div class="card-scroller">${slides}</div>
      ${dots}
      <button class="card-like ${isLiked(item.id) ? "liked" : ""}" data-like="${item.id}" type="button" aria-label="Нравится">${isLiked(item.id) ? "♥" : "♡"}</button>
      ${!isAvailable(item) ? `<span class="card-sold">Продано</span>` : isNew(item) ? `<span class="card-new">Новинка</span>` : ""}
    </div>
  `;
}

function quantityLine(item) {
  const count = Number(item.quantity) || 0;
  return count >= 2 ? `${count} шт. в наличии` : "";
}

function cardHtml(item) {
  const qty = quantityLine(item);
  return `
    <article class="card" data-id="${item.id}">
      ${cardMedia(item)}
      <button class="card-body" data-open="${item.id}" type="button">
        <h3>${item.title}</h3>
        ${qty ? `<p class="qty">${qty}</p>` : ""}
        <p class="price">${money(item.price)}</p>
        <p class="meta">${[item.category, item.size && `размер ${item.size}`, conditionLabel(item) && `состояние ${conditionLabel(item)}`].filter(Boolean).join(" · ")}</p>
      </button>
      ${isAvailable(item)
        ? `<button class="cart-add ${inCart(item.id) ? "in-cart" : ""}" data-cart="${item.id}" type="button">${inCart(item.id) ? "В корзине" : "В корзину"}</button>`
        : `<p class="sold-label">Продано</p>`}
    </article>
  `;
}

function bindScrollers(root) {
  root.querySelectorAll(".card-scroller").forEach((scroller) => {
    const dots = scroller.parentElement.querySelectorAll(".card-dots span");
    scroller.addEventListener("scroll", () => {
      if (!dots.length) return;
      const index = Math.round(scroller.scrollLeft / Math.max(scroller.clientWidth, 1));
      dots.forEach((dot, i) => dot.classList.toggle("active", i === index));
    }, { passive: true });
  });
}

function renderGrid() {
  const n = state.items.length;
  els.count.textContent = n ? `${n} ${wordFor(n)}` : "";
  els.empty.hidden = state.items.length > 0;
  els.grid.innerHTML = state.items.map(cardHtml).join("");
  bindScrollers(els.grid);
}

function renderFavorites() {
  const items = state.allItems.filter((item) => isLiked(item.id));
  els.favCount.textContent = items.length ? `${items.length} ${wordFor(items.length)}` : "";
  els.favEmpty.hidden = items.length > 0;
  els.favClearSold.hidden = soldSaved(state.likes).length === 0;
  els.favGrid.innerHTML = items.map(cardHtml).join("");
  bindScrollers(els.favGrid);
}

function cartMessage() {
  const items = state.cart.map(itemById).filter((item) => isAvailable(item));
  const lines = ["Здравствуйте! Хочу купить:", ""];
  items.forEach((item) => {
    const size = item.size ? `, размер ${item.size}` : "";
    lines.push(`• ${item.title}${size} — ${money(item.price)}`);
  });
  return lines.join("\n");
}

function renderCart() {
  const items = state.cart.map(itemById).filter(Boolean);
  els.cartCount.textContent = items.length ? `${items.length} ${wordFor(items.length)}` : "";
  els.cartEmpty.hidden = items.length > 0;
  els.cartClearSold.hidden = soldSaved(state.cart).length === 0;
  els.cartList.innerHTML = items
    .map((item) => {
      const photo = item.thumb || item.photo;
      const visual = photo
        ? `<img src="${photo}" alt="">`
        : `<div class="card-fallback">${ICONS[item.category] || "📦"}</div>`;
      return `
        <article class="cart-row">
          ${visual}
          <div>
            <h3>${item.title}</h3>
            ${quantityLine(item) ? `<p class="qty">${quantityLine(item)}</p>` : ""}
            <p class="price">${money(item.price)}</p>
            <p class="meta">${[item.category, item.size && `размер ${item.size}`, conditionLabel(item) && `состояние ${conditionLabel(item)}`, !isAvailable(item) && "Продано"].filter(Boolean).join(" · ")}</p>
          </div>
          <button class="cart-remove" data-cart="${item.id}" type="button" aria-label="Убрать">×</button>
        </article>
      `;
    })
    .join("");
  const available = items.filter(isAvailable);
  const sum = available.reduce((total, item) => total + (Number(item.price) || 0), 0);
  els.cartTotal.hidden = available.length === 0;
  els.cartBuyBtn.hidden = available.length === 0;
  els.cartSum.textContent = money(sum);
  els.cartBuyBtn.href = sellerLink(cartMessage());
  if (els.orderForm) els.orderForm.hidden = available.length === 0;
  const terms = document.getElementById("cartTerms");
  if (terms) terms.hidden = available.length === 0;
}

function orderBase() {
  return statsBase();
}

function showOrderNote(text) {
  if (!els.orderNote) return;
  els.orderNote.hidden = !text;
  els.orderNote.textContent = text || "";
}

async function submitOrder(event) {
  event.preventDefault();
  const available = state.cart.map(itemById).filter((item) => isAvailable(item));
  if (!available.length) {
    showOrderNote("В заказе нет вещей в наличии");
    return;
  }
  const phone = els.orderForm.phone.value.trim();
  const pickup = els.orderForm.pickup.value.trim();
  const comment = els.orderForm.comment.value.trim();
  if (!phone) {
    showOrderNote("Укажите номер телефона");
    return;
  }
  if (pickup.length < 5) {
    showOrderNote("Укажите адрес пункта выдачи");
    return;
  }
  const base = orderBase();
  if (!state.liveApi && !base) {
    showOrderNote("Сейчас заказ отправить нельзя. Напишите продавцу.");
    return;
  }
  const button = els.orderForm.querySelector("button[type='submit']");
  button.disabled = true;
  showOrderNote("Отправляю заказ…");
  try {
    const response = await fetch(`${base}/api/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        phone,
        pickup,
        comment,
        init_data: tg?.initData || "",
        item_ids: available.map((item) => Number(item.id)),
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.detail || "Не удалось отправить заказ");
    }
    const ordered = new Set(available.map((item) => Number(item.id)));
    state.cart = state.cart.filter((id) => !ordered.has(Number(id)));
    saveIds(CART_KEY, state.cart);
    els.orderForm.reset();
    renderSaved();
    showOrderNote("Заказ отправлен. Продавец свяжется с вами.");
    haptic("medium");
  } catch (error) {
    showOrderNote(error.message || "Не удалось отправить заказ");
  } finally {
    button.disabled = false;
  }
}

function openOrderFromDetail() {
  if (!state.current || !isAvailable(state.current)) return;
  if (!inCart(state.current.id)) toggleCart(state.current.id);
  closeSheets();
  setTab("cart");
}

function renderBadges() {
  els.cartBadge.hidden = state.cart.length === 0;
  els.cartBadge.textContent = String(state.cart.length);
  document.getElementById("favHeadBtn").classList.toggle("liked", state.likes.length > 0);
  document.getElementById("favHeadBtn").textContent = state.likes.length ? "♥" : "♡";
}

function renderSaved() {
  renderRecent();
  renderGrid();
  renderFavorites();
  renderCart();
  renderBadges();
}

function refreshCatalog() {
  state.items = applyLocalFilters(state.allItems);
  renderChips();
  renderBrandChips();
  renderSizeChips();
  renderPriceChips();
  renderReset();
  renderActiveFilters();
  renderSaved();
  if (!state.items.length) {
    els.empty.hidden = false;
    els.empty.textContent = "Ничего не найдено";
  }
}

function resetFilters() {
  state.query = "";
  state.category = "";
  state.brand = "";
  state.size = "";
  state.price = "";
  els.search.value = "";
  refreshCatalog();
}

function setTab(tab) {
  state.tab = tab;
  els.catalogPane.hidden = tab !== "catalog";
  els.favPane.hidden = tab !== "favorites";
  els.cartPane.hidden = tab !== "cart";
  document.querySelectorAll(".tab").forEach((button) => {
    button.classList.toggle("active", button.dataset.tab === tab);
  });
}

function applyLocalFilters(items) {
  let rows = [...items];
  rows = rows.filter(isAvailable);
  if (state.category) {
    rows = rows.filter((item) => item.category === state.category);
  }
  if (state.brand) {
    rows = rows.filter((item) => brandOf(item) === state.brand);
  }
  if (state.size) {
    rows = rows.filter((item) => sizeOf(item) === state.size);
  }
  if (state.price) {
    rows = rows.filter(matchesPrice);
  }
  if (state.query) {
    const query = state.query.toLowerCase();
    rows = rows.filter((item) =>
      [item.title, item.description, item.category, item.size, brandOf(item)]
        .join(" ")
        .toLowerCase()
        .includes(query)
    );
  }
  if (state.sort === "new") {
    rows.sort(
      (a, b) =>
        (b.channel_message_id || 0) - (a.channel_message_id || 0) || b.id - a.id
    );
  } else if (state.sort === "price_asc") {
    rows.sort(
      (a, b) =>
        (a.price == null) - (b.price == null) ||
        (a.price || 0) - (b.price || 0) ||
        b.id - a.id
    );
  } else if (state.sort === "price_desc") {
    rows.sort(
      (a, b) =>
        (a.price == null) - (b.price == null) ||
        (b.price || 0) - (a.price || 0) ||
        b.id - a.id
    );
  } else {
    rows.sort((a, b) => b.id - a.id);
  }
  return rows;
}

async function loadCatalogData() {
  try {
    const meta = await api("/api/meta");
    const all = await api("/api/items");
    return { meta, items: all.items, live: true };
  } catch {
    const response = await fetch("catalog.json", { cache: "no-store" });
    if (!response.ok) throw new Error("Каталог недоступен");
    const data = await response.json();
    return { meta: data.meta || {}, items: data.items || [], live: false };
  }
}

async function load() {
  if (!state.items.length) {
    els.empty.hidden = false;
    els.empty.textContent = "Загружаю наличие…";
  }
  const catalogData = await loadCatalogData();
  const meta = catalogData.meta;
  state.categories = meta.categories || [];
  state.canEdit = Boolean(meta.can_edit) && catalogData.live;
  state.liveApi = Boolean(catalogData.live);
  state.seller = meta.seller || "workstyle_95";
  state.reviews = meta.reviews || "https://t.me/otzivybroke";
  state.channel = meta.channel || "br0ke_shop";
  state.ownerId = String(meta.owner_id || "7900189629");
  state.statsUrl = String(meta.stats_url || "");
  applyReviews();
  els.addBtn.hidden = !state.canEdit;
  syncStatsButton();
  startPresence();
  if (meta.title) document.querySelector("h1").textContent = meta.title;
  state.allItems = catalogData.items;
  pruneSaved();
  refreshCatalog();
  openRequestedItem();
}

function openRequestedItem() {
  if (state.openedRequested) return;
  const itemId = requestedItemId();
  if (!itemId) return;
  state.openedRequested = true;
  const item = itemById(itemId);
  setTab("catalog");
  if (item) {
    showDetail(item);
    return;
  }
  els.empty.hidden = false;
  els.empty.textContent = "Этой вещи уже нет в наличии";
}

function openSheet(node) {
  node.hidden = false;
  tg?.BackButton.show();
}

function closeLightbox() {
  els.lightbox.hidden = true;
  resetZoom();
  if (els.detail.hidden && els.editor.hidden && els.statsSheet.hidden) tg?.BackButton.hide();
}

function closeSheets() {
  closeLightbox();
  els.detail.hidden = true;
  els.editor.hidden = true;
  if (els.statsSheet) els.statsSheet.hidden = true;
  tg?.BackButton.hide();
}

function guestId() {
  let value = localStorage.getItem(GUEST_KEY) || "";
  if (!value) {
    value = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(GUEST_KEY, value);
  }
  return value;
}

function statsBase() {
  if (state.statsUrl) return state.statsUrl.replace(/\/$/, "");
  if (state.liveApi) return "";
  return "";
}

function isOwner() {
  if (state.canEdit) return true;
  const userId = tg?.initDataUnsafe?.user?.id;
  return Boolean(userId && state.ownerId && String(userId) === String(state.ownerId));
}

function syncStatsButton() {
  if (els.statsHeadBtn) els.statsHeadBtn.hidden = !isOwner() || (!state.liveApi && !state.statsUrl);
}

async function sendPresence() {
  const base = statsBase();
  if (!state.liveApi && !base) return;
  try {
    await fetch(`${base}/api/presence`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        init_data: tg?.initData || "",
        guest_id: guestId(),
      }),
    });
  } catch {
    return;
  }
}

function startPresence() {
  if (startPresence.started) return;
  startPresence.started = true;
  sendPresence();
  setInterval(() => {
    if (document.hidden) return;
    sendPresence();
  }, 25000);
}

function renderStats(data) {
  const online = data.online || [];
  els.statsOnline.textContent = `Сейчас смотрят: ${data.online_count || 0}`;
  els.statsTotal.textContent = `Всего пользователей: ${data.total || 0}`;
  els.statsEmpty.hidden = online.length > 0;
  els.statsList.innerHTML = online
    .map((row) => {
      const handle = row.username ? `@${row.username}` : "без username";
      return `<div class="stats-row"><strong>${escapeHtml(row.name || "Гость")}</strong><span>${escapeHtml(handle)}</span></div>`;
    })
    .join("");
}

async function loadStats() {
  const base = statsBase();
  if (!state.liveApi && !base) throw new Error("Статистика недоступна");
  const response = await fetch(`${base}/api/stats`, { headers: headers() });
  if (!response.ok) throw new Error("Статистика доступна только владельцу");
  renderStats(await response.json());
}

async function openStats() {
  if (!isOwner()) return;
  els.statsSheet.hidden = false;
  tg?.BackButton.show();
  const refresh = async () => {
    try {
      await loadStats();
    } catch (error) {
      els.statsOnline.textContent = error.message;
      els.statsTotal.textContent = "";
      els.statsList.innerHTML = "";
      els.statsEmpty.hidden = true;
    }
  };
  await refresh();
  if (openStats.timer) clearInterval(openStats.timer);
  openStats.timer = setInterval(() => {
    if (els.statsSheet.hidden) {
      clearInterval(openStats.timer);
      openStats.timer = 0;
      return;
    }
    refresh();
  }, 10000);
}

function applyZoom() {
  els.lightboxImg.style.transform = `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.scale})`;
  els.lightbox.classList.toggle("zoomed", zoom.scale > 1.02);
}

function resetZoom() {
  zoom.scale = 1;
  zoom.x = 0;
  zoom.y = 0;
  zoom.pinching = false;
  zoom.panning = false;
  applyZoom();
}

function touchDistance(touches) {
  const dx = touches[0].clientX - touches[1].clientX;
  const dy = touches[0].clientY - touches[1].clientY;
  return Math.hypot(dx, dy);
}

function renderLightbox() {
  const total = state.photos.length;
  els.lightboxImg.src = state.photos[state.photoIndex] || "";
  els.lightboxCount.textContent = total ? `${state.photoIndex + 1} / ${total}` : "";
  els.lightboxPrev.hidden = total < 2;
  els.lightboxNext.hidden = total < 2;
  resetZoom();
}

function openLightbox(index) {
  if (!state.photos.length) return;
  state.photoIndex = (index + state.photos.length) % state.photos.length;
  renderDetailPhotos();
  renderLightbox();
  els.lightbox.hidden = false;
  tg?.BackButton.show();
}

function stepPhoto(delta) {
  if (state.photos.length < 2) return;
  openLightbox(state.photoIndex + delta);
}

function renderDetailPhotos() {
  const photos = state.photos;
  const slides = photos.length
    ? `<div class="detail-scroller" id="detailScroller">${photos
        .map((src, index) => `<img src="${src}" alt="" data-photo="${index}">`)
        .join("")}</div>`
    : `<div class="hero">${ICONS[state.current?.category] || "📦"}</div>`;
  const gallery = photos.length > 1
    ? `<div class="gallery">${photos
        .map(
          (photo, index) => `
            <button class="gallery-thumb ${index === state.photoIndex ? "active" : ""}" type="button" data-photo="${index}">
              <img src="${photo}" alt="">
            </button>
          `
        )
        .join("")}</div>`
    : "";
  const dots = photos.length > 1
    ? `<div class="card-dots detail-dots">${photos.map((_, index) => `<span class="${index === state.photoIndex ? "active" : ""}"></span>`).join("")}</div>`
    : "";
  document.getElementById("detailHero").innerHTML = `<div class="card-media detail-media">${slides}${dots}</div>${gallery}`;
  const scroller = document.getElementById("detailScroller");
  if (scroller) {
    scroller.scrollLeft = state.photoIndex * scroller.clientWidth;
    scroller.addEventListener("scroll", () => {
      const index = Math.round(scroller.scrollLeft / Math.max(scroller.clientWidth, 1));
      if (index === state.photoIndex) return;
      state.photoIndex = index;
      document.querySelectorAll("#detailHero .gallery-thumb").forEach((thumb, i) => {
        thumb.classList.toggle("active", i === index);
      });
      document.querySelectorAll("#detailHero .detail-dots span").forEach((dot, i) => {
        dot.classList.toggle("active", i === index);
      });
    }, { passive: true });
  }
}

function syncDetailActions() {
  if (!state.current) return;
  const liked = isLiked(state.current.id);
  els.detailLikeBtn.classList.toggle("liked", liked);
  els.detailLikeBtn.textContent = liked ? "♥" : "♡";
  const available = isAvailable(state.current);
  els.detailCartBtn.hidden = !available;
  els.detailCartBtn.textContent = inCart(state.current.id) ? "В корзине" : "В корзину";
  if (els.detailOrderBtn) els.detailOrderBtn.hidden = !available;
  document.getElementById("buyBtn").hidden = !available;
}

function showDetail(item) {
  state.current = item;
  rememberRecent(item.id);
  renderRecent();
  state.photos = itemPhotos(item);
  state.photoIndex = 0;
  renderDetailPhotos();
  document.getElementById("detailCategory").textContent = [item.category, item.size && `размер ${item.size}`, conditionLabel(item) && `состояние ${conditionLabel(item)}`]
    .filter(Boolean)
    .join(" · ");
  document.getElementById("detailTitle").textContent = item.title;
  const detailQty = document.getElementById("detailQty");
  const qty = quantityLine(item);
  detailQty.hidden = !qty;
  detailQty.textContent = qty;
  document.getElementById("detailPrice").textContent = money(item.price);
  const desc = (item.description || "")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && line !== item.title && !/^#/.test(line) && !/связь\/покупка/i.test(line))
    .join("\n");
  document.getElementById("detailDesc").textContent = desc || "Без описания";
  document.getElementById("detailDesc").style.whiteSpace = "pre-wrap";
  document.getElementById("buyBtn").href = sellerLink(itemMessage(item));
  applyReviews();
  els.detailActions.hidden = !state.canEdit;
  renderSimilar(item);
  syncDetailActions();
  openSheet(els.detail);
}

function renderSimilar(item) {
  const block = document.getElementById("similarBlock");
  const row = document.getElementById("similarRow");
  const similar = state.allItems
    .filter((entry) => isAvailable(entry) && entry.category === item.category && Number(entry.id) !== Number(item.id))
    .slice(0, 6);
  block.hidden = similar.length === 0;
  row.innerHTML = similar
    .map((entry) => {
      const photo = entry.thumb || entry.photo;
      const visual = photo
        ? `<img src="${photo}" alt="">`
        : `<div class="card-fallback">${ICONS[entry.category] || "📦"}</div>`;
      const size = entry.size ? `<br>размер ${entry.size}` : "";
      return `<button class="similar-card" data-open="${entry.id}" type="button">${visual}<span>${entry.title}${size}<br>${money(entry.price)}</span></button>`;
    })
    .join("");
}

function fillForm(item) {
  els.formTitle.textContent = item ? "Изменить вещь" : "Новая вещь";
  els.form.title.value = item?.title || "";
  els.form.category.value = item?.category || "Другое";
  els.form.price.value = item?.price ?? "";
  els.form.description.value = item?.description || "";
  els.form.photo.value = "";
  els.form.dataset.id = item?.id || "";
}

function onCardAreaClick(event) {
  const like = event.target.closest("[data-like]");
  if (like) {
    event.preventDefault();
    toggleLike(like.dataset.like);
    return;
  }
  const cart = event.target.closest("[data-cart]");
  if (cart) {
    event.preventDefault();
    toggleCart(cart.dataset.cart);
    return;
  }
  const open = event.target.closest("[data-open]");
  if (!open) return;
  const scroller = open.classList.contains("card-media") ? open.querySelector(".card-scroller") : null;
  if (scroller && scroller.dataset.swiped === "1") {
    scroller.dataset.swiped = "0";
    return;
  }
  const item = itemById(open.dataset.open);
  if (item) showDetail(item);
}

function markSwipe(scroller) {
  let startX = 0;
  let startLeft = 0;
  scroller.addEventListener("pointerdown", (event) => {
    startX = event.clientX;
    startLeft = scroller.scrollLeft;
    scroller.dataset.swiped = "0";
  });
  scroller.addEventListener("pointerup", (event) => {
    if (Math.abs(event.clientX - startX) > 12 || Math.abs(scroller.scrollLeft - startLeft) > 12) {
      scroller.dataset.swiped = "1";
    }
  });
}

els.search.addEventListener("input", (event) => {
  state.query = event.target.value.trim();
  refreshCatalog();
});

els.sort.addEventListener("change", (event) => {
  state.sort = event.target.value;
  refreshCatalog();
});

els.chips.addEventListener("click", (event) => {
  const button = event.target.closest("[data-category]");
  if (!button) return;
  state.category = button.dataset.category;
  refreshCatalog();
});

els.brandChips.addEventListener("click", (event) => {
  const button = event.target.closest("[data-brand]");
  if (!button) return;
  state.brand = button.dataset.brand;
  refreshCatalog();
});

els.sizeChips.addEventListener("click", (event) => {
  const button = event.target.closest("[data-size]");
  if (!button) return;
  state.size = button.dataset.size;
  refreshCatalog();
});

els.priceChips.addEventListener("click", (event) => {
  const button = event.target.closest("[data-price]");
  if (!button) return;
  state.price = button.dataset.price;
  refreshCatalog();
});

els.resetFilters.addEventListener("click", resetFilters);
els.activeFilters.addEventListener("click", (event) => {
  const button = event.target.closest("[data-clear]");
  if (!button) return;
  clearFilter(button.dataset.clear);
});
els.statsHeadBtn?.addEventListener("click", openStats);
els.favClearSold.addEventListener("click", () => clearSold("likes"));
els.cartClearSold.addEventListener("click", () => clearSold("cart"));
els.recentRow.addEventListener("click", (event) => {
  const button = event.target.closest("[data-open]");
  if (!button) return;
  const item = itemById(button.dataset.open);
  if (item) showDetail(item);
});

els.grid.addEventListener("click", onCardAreaClick);
els.favGrid.addEventListener("click", onCardAreaClick);
els.cartList.addEventListener("click", onCardAreaClick);

document.getElementById("tabs").addEventListener("click", (event) => {
  const button = event.target.closest("[data-tab]");
  if (!button) return;
  setTab(button.dataset.tab);
});

document.getElementById("favHeadBtn").addEventListener("click", () => setTab("favorites"));
document.getElementById("cartHeadBtn").addEventListener("click", () => setTab("cart"));
els.detailLikeBtn.addEventListener("click", () => state.current && toggleLike(state.current.id));
els.detailCartBtn.addEventListener("click", () => state.current && toggleCart(state.current.id));
els.detailOrderBtn?.addEventListener("click", openOrderFromDetail);
els.orderForm?.addEventListener("submit", submitOrder);
document.getElementById("shareBtn").addEventListener("click", () => state.current && shareItem(state.current));
document.getElementById("similarRow").addEventListener("click", (event) => {
  const button = event.target.closest("[data-open]");
  if (!button) return;
  const item = itemById(button.dataset.open);
  if (item) showDetail(item);
});

els.addBtn.addEventListener("click", () => {
  fillForm(null);
  openSheet(els.editor);
});

document.getElementById("editBtn").addEventListener("click", () => {
  fillForm(state.current);
  els.detail.hidden = true;
  openSheet(els.editor);
});

document.getElementById("deleteBtn").addEventListener("click", async () => {
  if (!state.current) return;
  if (!confirm("Удалить эту вещь из каталога?")) return;
  await api(`/api/items/${state.current.id}`, { method: "DELETE" });
  closeSheets();
  await load();
});

els.form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const body = new FormData(els.form);
  const id = els.form.dataset.id;
  await api(id ? `/api/items/${id}` : "/api/items", { method: "POST", body });
  closeSheets();
  await load();
});

document.getElementById("detailHero").addEventListener("click", (event) => {
  const thumb = event.target.closest(".gallery-thumb");
  if (thumb) {
    state.photoIndex = Number(thumb.dataset.photo);
    renderDetailPhotos();
    return;
  }
  const image = event.target.closest("[data-photo]");
  if (!image) return;
  const scroller = document.getElementById("detailScroller");
  if (scroller && scroller.dataset.swiped === "1") {
    scroller.dataset.swiped = "0";
    return;
  }
  openLightbox(Number(image.dataset.photo));
});

document.getElementById("lightboxClose").addEventListener("click", closeLightbox);
els.lightboxPrev.addEventListener("click", () => stepPhoto(-1));
els.lightboxNext.addEventListener("click", () => stepPhoto(1));
els.lightbox.addEventListener("click", (event) => {
  if (event.target === els.lightbox) closeLightbox();
});

let touchX = 0;
els.lightbox.addEventListener("touchstart", (event) => {
  if (event.touches.length === 2) {
    zoom.pinching = true;
    zoom.panning = false;
    zoom.startDist = touchDistance(event.touches);
    zoom.startScale = zoom.scale;
    return;
  }
  touchX = event.changedTouches[0].clientX;
  zoom.lastX = event.changedTouches[0].clientX;
  zoom.lastY = event.changedTouches[0].clientY;
  zoom.panning = zoom.scale > 1.02;
  const now = Date.now();
  if (now - zoom.lastTap < 280) {
    if (zoom.scale > 1.02) resetZoom();
    else {
      zoom.scale = 2.4;
      applyZoom();
    }
  }
  zoom.lastTap = now;
}, { passive: true });
els.lightbox.addEventListener("touchmove", (event) => {
  if (zoom.pinching && event.touches.length === 2) {
    event.preventDefault();
    const next = zoom.startScale * (touchDistance(event.touches) / Math.max(zoom.startDist, 1));
    zoom.scale = Math.min(4, Math.max(1, next));
    if (zoom.scale === 1) {
      zoom.x = 0;
      zoom.y = 0;
    }
    applyZoom();
    return;
  }
  if (zoom.panning && event.touches.length === 1) {
    event.preventDefault();
    const touch = event.touches[0];
    zoom.x += touch.clientX - zoom.lastX;
    zoom.y += touch.clientY - zoom.lastY;
    zoom.lastX = touch.clientX;
    zoom.lastY = touch.clientY;
    applyZoom();
  }
}, { passive: false });
els.lightbox.addEventListener("touchend", (event) => {
  if (zoom.pinching) {
    zoom.pinching = event.touches.length === 2;
    if (zoom.scale < 1.05) resetZoom();
    return;
  }
  if (zoom.scale > 1.02) {
    zoom.panning = false;
    return;
  }
  const dx = event.changedTouches[0].clientX - touchX;
  if (dx > 40) stepPhoto(-1);
  if (dx < -40) stepPhoto(1);
}, { passive: true });
els.lightbox.addEventListener("wheel", (event) => {
  if (els.lightbox.hidden) return;
  event.preventDefault();
  const next = zoom.scale + (event.deltaY < 0 ? 0.2 : -0.2);
  zoom.scale = Math.min(4, Math.max(1, next));
  if (zoom.scale === 1) {
    zoom.x = 0;
    zoom.y = 0;
  }
  applyZoom();
}, { passive: false });

document.addEventListener("keydown", (event) => {
  if (els.lightbox.hidden) return;
  if (event.key === "Escape") closeLightbox();
  if (event.key === "ArrowLeft") stepPhoto(-1);
  if (event.key === "ArrowRight") stepPhoto(1);
});

document.querySelectorAll("[data-close]").forEach((node) => {
  node.addEventListener("click", closeSheets);
});

tg?.BackButton.onClick(() => {
  if (!els.lightbox.hidden) {
    closeLightbox();
    return;
  }
  closeSheets();
});

const observer = new MutationObserver(() => {
  document.querySelectorAll(".card-scroller, .detail-scroller").forEach((scroller) => {
    if (scroller.dataset.bound === "1") return;
    scroller.dataset.bound = "1";
    markSwipe(scroller);
  });
});
observer.observe(document.body, { childList: true, subtree: true });

load().catch((error) => {
  els.empty.hidden = false;
  els.empty.textContent = error.message;
});
