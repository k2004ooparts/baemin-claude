// ===================================================================
// 배달의 민족 — Claude Edition · 앱 로직
// 빌드 도구 없이 동작하는 해시 라우터 기반 SPA입니다.
// ===================================================================

(function () {
  "use strict";

  const { CATEGORIES, STORES, MENUS, COUPONS, DEFAULT_USER } = DATA;

  // ---------------- 저장소 ----------------
  const KEY = {
    cart: "bmclaude_cart",
    orders: "bmclaude_orders",
    likes: "bmclaude_likes",
    coupons: "bmclaude_coupons",
    user: "bmclaude_user",
  };

  function load(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function save(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  // ---------------- 상태 ----------------
  const state = {
    cart: load(KEY.cart, { storeId: null, items: [] }),
    orders: load(KEY.orders, []),
    likes: load(KEY.likes, []),
    coupons: load(KEY.coupons, { owned: [], used: [] }),
    user: load(KEY.user, { ...DEFAULT_USER }),
    ui: {
      category: "all",
      search: "",
      sort: "recommend",
      sheet: null, // { menuId, qty }
      conflict: null, // { menuId, qty }
      splashDone: false,
    },
  };

  const saveCart = () => save(KEY.cart, state.cart);
  const saveOrders = () => save(KEY.orders, state.orders);
  const saveLikes = () => save(KEY.likes, state.likes);
  const saveCoupons = () => save(KEY.coupons, state.coupons);
  const saveUser = () => save(KEY.user, state.user);

  let appliedCouponId = null; // 장바구니에서만 유효 (주문 시 소비)
  let trackTimer = null;

  // ---------------- 헬퍼 ----------------
  const $app = document.getElementById("app");
  const $overlay = document.getElementById("overlay-root");
  const $toast = document.getElementById("toast");

  const findStore = (id) => STORES.find((s) => s.id === id);
  const findMenu = (id) => MENUS.find((m) => m.id === id);
  const menusOf = (storeId) => MENUS.filter((m) => m.storeId === storeId);
  const findCoupon = (id) => COUPONS.find((c) => c.id === id);

  const won = (n) => `${Number(n).toLocaleString("ko-KR")}원`;

  function escapeHtml(value) {
    return String(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }

  function formatDate(iso) {
    const d = new Date(iso);
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    return `${d.getMonth() + 1}월 ${d.getDate()}일 ${hh}:${mm}`;
  }

  let toastTimer = null;
  function toast(message) {
    $toast.textContent = message;
    $toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $toast.classList.remove("show"), 2200);
  }

  // ---------------- 장바구니 ----------------
  const cartCount = () => state.cart.items.reduce((sum, i) => sum + i.qty, 0);
  const cartTotal = () =>
    state.cart.items.reduce((sum, i) => sum + i.price * i.qty, 0);

  function addToCart(menuId, qty, force = false) {
    const menu = findMenu(menuId);
    if (!menu) return;

    const hasOtherStore =
      state.cart.storeId &&
      state.cart.storeId !== menu.storeId &&
      state.cart.items.length > 0;

    if (hasOtherStore && !force) {
      state.ui.conflict = { menuId, qty };
      renderOverlay();
      return;
    }

    if (force || !state.cart.storeId || state.cart.items.length === 0) {
      if (hasOtherStore) appliedCouponId = null;
      state.cart = { storeId: menu.storeId, items: force ? [] : state.cart.items };
      state.cart.storeId = menu.storeId;
    }

    const existing = state.cart.items.find((i) => i.menuId === menuId);
    if (existing) {
      existing.qty += qty;
    } else {
      state.cart.items.push({
        menuId,
        name: menu.name,
        price: menu.price,
        emoji: menu.emoji,
        qty,
      });
    }

    state.ui.sheet = null;
    state.ui.conflict = null;
    saveCart();
    renderOverlay();
    render();
    toast(`🛒 ${menu.name} ${qty}개를 담았어요`);
  }

  function changeQty(menuId, delta) {
    const item = state.cart.items.find((i) => i.menuId === menuId);
    if (!item) return;
    item.qty += delta;
    if (item.qty <= 0) {
      state.cart.items = state.cart.items.filter((i) => i.menuId !== menuId);
    }
    if (state.cart.items.length === 0) {
      state.cart.storeId = null;
      appliedCouponId = null;
    }
    saveCart();
    render();
  }

  function removeFromCart(menuId) {
    state.cart.items = state.cart.items.filter((i) => i.menuId !== menuId);
    if (state.cart.items.length === 0) {
      state.cart.storeId = null;
      appliedCouponId = null;
    }
    saveCart();
    render();
  }

  // ---------------- 쿠폰 ----------------
  function couponCondText(coupon) {
    const min = `${won(coupon.minOrder)} 이상 주문 시`;
    if (coupon.type === "amount") return `${min} · ${won(coupon.value)} 할인`;
    if (coupon.type === "percent")
      return `${min} · ${coupon.value}% (최대 ${won(coupon.maxDiscount)})`;
    return `${min} · 배달팁 무료`;
  }

  function couponDiscount(coupon, itemsTotal, deliveryFee) {
    if (!coupon || itemsTotal < coupon.minOrder) return 0;
    if (coupon.type === "amount") return Math.min(coupon.value, itemsTotal);
    if (coupon.type === "percent")
      return Math.min(Math.floor((itemsTotal * coupon.value) / 100), coupon.maxDiscount);
    if (coupon.type === "delivery") return deliveryFee;
    return 0;
  }

  // ---------------- 주문 / 배달 상태 ----------------
  // 데모용 타임라인(초): 0~10 접수, 10~25 조리, 25~55 배달, 55~ 완료
  const PHASE = { accept: 10, cooking: 25, deliver: 55 };

  function orderElapsed(order) {
    return (Date.now() - new Date(order.createdAt).getTime()) / 1000;
  }

  function orderStep(order) {
    const t = orderElapsed(order);
    if (t < PHASE.accept) return 0;
    if (t < PHASE.cooking) return 1;
    if (t < PHASE.deliver) return 2;
    return 3;
  }

  function statusChip(order) {
    const step = orderStep(order);
    if (step <= 1) return `<span class="status-chip preparing">조리 중</span>`;
    if (step === 2) return `<span class="status-chip delivering">배달 중</span>`;
    return `<span class="status-chip done">배달 완료</span>`;
  }

  function checkout() {
    const store = findStore(state.cart.storeId);
    if (!store || state.cart.items.length === 0) return;

    const itemsTotal = cartTotal();
    if (itemsTotal < store.minOrder) {
      toast(`최소주문금액까지 ${won(store.minOrder - itemsTotal)} 남았어요`);
      return;
    }

    const coupon = findCoupon(appliedCouponId);
    const discount = couponDiscount(coupon, itemsTotal, store.deliveryFee);

    const order = {
      id: `order_${Date.now()}`,
      storeId: store.id,
      storeName: store.name,
      storeEmoji: store.emoji,
      items: state.cart.items.map((i) => ({ ...i })),
      itemsTotal,
      deliveryFee: store.deliveryFee,
      discount,
      couponId: coupon ? coupon.id : null,
      total: Math.max(0, itemsTotal + store.deliveryFee - discount),
      createdAt: new Date().toISOString(),
    };

    state.orders.unshift(order);
    saveOrders();

    if (coupon) {
      state.coupons.used.push(coupon.id);
      saveCoupons();
    }
    appliedCouponId = null;

    state.cart = { storeId: null, items: [] };
    saveCart();

    location.hash = `#/done/${order.id}`;
  }

  function reorder(orderId) {
    const order = state.orders.find((o) => o.id === orderId);
    if (!order) return;
    const available = order.items.filter((i) => {
      const m = findMenu(i.menuId);
      return m && !m.soldOut;
    });
    if (available.length === 0) {
      toast("지금 주문 가능한 메뉴가 없어요 😢");
      return;
    }
    appliedCouponId = null;
    state.cart = {
      storeId: order.storeId,
      items: available.map((i) => ({ ...i })),
    };
    saveCart();
    location.hash = "#/cart";
    toast("이전 주문을 장바구니에 담았어요");
  }

  // ---------------- 라우터 ----------------
  function route() {
    return location.hash.replace(/^#/, "") || "/";
  }

  function go(path) {
    location.hash = `#${path}`;
  }

  // ---------------- 공통 UI 조각 ----------------
  function headerBar(title, { right = "" } = {}) {
    return `
      <header class="header">
        <button class="icon-btn" data-action="back" aria-label="뒤로가기">←</button>
        <div class="title">${title}</div>
        ${right || `<div class="spacer"></div>`}
      </header>`;
  }

  function bottomTab(active) {
    const count = cartCount();
    const tabs = [
      { id: "home", to: "/", icon: "🏠", label: "홈" },
      { id: "likes", to: "/likes", icon: "❤️", label: "찜" },
      { id: "cart", to: "/cart", icon: "🛒", label: "장바구니" },
      { id: "orders", to: "/orders", icon: "🧾", label: "주문내역" },
      { id: "my", to: "/my", icon: "👤", label: "My배민" },
    ];
    return `
      <nav class="bottom-tab">
        ${tabs
          .map(
            (t) => `
          <button class="${active === t.id ? "active" : ""}" data-action="nav" data-to="${t.to}">
            <span class="t-icon">${t.icon}</span>
            <span>${t.label}</span>
            ${t.id === "cart" && count > 0 ? `<span class="cart-dot">${count}</span>` : ""}
          </button>`
          )
          .join("")}
      </nav>`;
  }

  function emptyView(emoji, title, desc, btnLabel, btnTo) {
    return `
      <div class="empty">
        <div class="e-emoji">${emoji}</div>
        <h3>${title}</h3>
        <p>${desc}</p>
        ${btnLabel ? `<button class="e-btn" data-action="nav" data-to="${btnTo}">${btnLabel}</button>` : ""}
      </div>`;
  }

  function storeCardHtml(store) {
    const liked = state.likes.includes(store.id);
    return `
      <article class="store-card ${store.isOpen ? "" : "closed"}" data-action="open-store" data-store="${store.id}">
        ${store.isOpen ? "" : `<span class="closed-badge">준비 중</span>`}
        <div class="thumb tone-${store.tone}">
          ${store.emoji}
          <button class="like-btn" data-action="toggle-like" data-store="${store.id}" aria-label="찜하기">
            ${liked ? "❤️" : "🤍"}
          </button>
        </div>
        <div class="body">
          <div class="name-row">
            <span class="name">${store.name}</span>
            <span class="rating"><span class="star">★</span> ${store.rating}</span>
            <span style="font-size:.72rem;color:var(--ink-3)">(${store.reviewCount.toLocaleString()})</span>
          </div>
          <div class="meta">
            <span>🕐 <b>${store.deliveryTime[0]}~${store.deliveryTime[1]}분</b></span>
            <span>배달팁 <b>${store.deliveryFee === 0 ? "무료" : won(store.deliveryFee)}</b></span>
            <span>최소주문 <b>${won(store.minOrder)}</b></span>
          </div>
          ${store.deliveryFee <= 1500 ? `<div style="margin-top:8px"><span class="badge-mint">배달팁 혜택가</span></div>` : ""}
        </div>
      </article>`;
  }

  // ---------------- 페이지: 스플래시 ----------------
  function renderSplash() {
    $app.className = "app-shell no-tab";
    $app.innerHTML = `
      <div class="splash">
        <div class="logo">🛵</div>
        <h1>배달의 민족</h1>
        <p>Claude Edition · 우리가 어떤 민족입니까</p>
        <div class="dots"><span></span><span></span><span></span></div>
      </div>`;
    setTimeout(() => {
      state.ui.splashDone = true;
      render();
    }, 1700);
  }

  // ---------------- 페이지: 홈 ----------------
  function visibleStores() {
    const { category, search, sort } = state.ui;
    let list = STORES.filter((s) => {
      const matchCat = category === "all" || s.category === category;
      const q = search.trim().toLowerCase();
      const matchSearch =
        !q ||
        s.name.toLowerCase().includes(q) ||
        menusOf(s.id).some((m) => m.name.toLowerCase().includes(q));
      return matchCat && matchSearch;
    });

    if (sort === "rating") list = [...list].sort((a, b) => b.rating - a.rating);
    else if (sort === "fee") list = [...list].sort((a, b) => a.deliveryFee - b.deliveryFee);
    else if (sort === "fast")
      list = [...list].sort((a, b) => a.deliveryTime[0] - b.deliveryTime[0]);
    else list = [...list].sort((a, b) => Number(b.isOpen) - Number(a.isOpen));

    return list;
  }

  function storeListHtml() {
    const list = visibleStores();
    if (list.length === 0) {
      return emptyView("🔍", "검색 결과가 없어요", "다른 키워드나 카테고리로 찾아보세요.");
    }
    return list.map(storeCardHtml).join("");
  }

  function renderHome() {
    $app.className = "app-shell";
    $app.innerHTML = `
      <div class="addr-bar">
        <div class="addr" data-action="nav" data-to="/my" style="cursor:pointer">
          <span>📍</span>
          <span class="text">${escapeHtml(state.user.address)}</span>
          <span style="opacity:.75;font-size:.7rem">▼</span>
        </div>
        <div class="profile">🐯</div>
      </div>

      <div class="search-wrap">
        <div class="search-box">
          <span>🔍</span>
          <input id="search-input" type="text" placeholder="찾는 맛집이나 메뉴가 있나요?"
            value="${escapeHtml(state.ui.search)}" autocomplete="off" />
        </div>
      </div>

      <div class="banner">
        <span class="tag">오늘의 혜택</span>
        <h3>첫 주문 3,000원 할인 쿠폰<br/>지금 바로 받아가세요!</h3>
        <p>장바구니 · My배민에서 쿠폰을 받을 수 있어요</p>
        <span class="deco">🎁</span>
      </div>

      <div class="cat-row">
        ${CATEGORIES.map(
          (c) => `
          <button class="cat-chip ${state.ui.category === c.id ? "active" : ""}"
            data-action="category" data-cat="${c.id}">
            <span>${c.emoji}</span><span>${c.label}</span>
          </button>`
        ).join("")}
      </div>

      <div class="sort-row">
        <h2 id="store-count-title">우리 동네 인기 맛집</h2>
        <select id="sort-select">
          <option value="recommend" ${state.ui.sort === "recommend" ? "selected" : ""}>추천순</option>
          <option value="rating" ${state.ui.sort === "rating" ? "selected" : ""}>별점 높은순</option>
          <option value="fee" ${state.ui.sort === "fee" ? "selected" : ""}>배달팁 낮은순</option>
          <option value="fast" ${state.ui.sort === "fast" ? "selected" : ""}>배달 빠른순</option>
        </select>
      </div>

      <div class="store-list" id="store-list">${storeListHtml()}</div>
      ${bottomTab("home")}`;
  }

  function refreshHomeList() {
    const el = document.getElementById("store-list");
    if (el) el.innerHTML = storeListHtml();
  }

  // ---------------- 페이지: 가게 상세 ----------------
  function renderStore(storeId) {
    const store = findStore(storeId);
    if (!store) return renderNotFound();

    const menus = menusOf(storeId);
    const popular = menus.filter((m) => m.popular && !m.soldOut);
    const liked = state.likes.includes(store.id);
    const count = cartCount();

    const menuCard = (m) => `
      <article class="menu-card ${m.soldOut ? "soldout" : ""}"
        ${m.soldOut ? "" : `data-action="open-menu" data-menu="${m.id}"`}>
        <div class="menu-thumb tone-${store.tone}">${m.emoji}</div>
        <div class="info">
          <div class="name">
            <span>${m.name}</span>
            ${m.popular ? `<span class="tag-popular">인기</span>` : ""}
            ${m.soldOut ? `<span class="tag-soldout">품절</span>` : ""}
          </div>
          <div class="desc">${m.desc}</div>
          <div class="price">${won(m.price)}</div>
        </div>
        ${m.soldOut ? "" : `<span style="color:var(--ink-3);font-size:1.1rem">+</span>`}
      </article>`;

    $app.className = "app-shell no-tab";
    $app.innerHTML = `
      ${headerBar(store.name, {
        right: `<button class="icon-btn" data-action="toggle-like" data-store="${store.id}">${liked ? "❤️" : "🤍"}</button>`,
      })}
      <div class="store-hero tone-${store.tone}">${store.emoji}</div>

      <div class="store-head">
        <h2>${store.name}</h2>
        <div class="sub">★ ${store.rating} (${store.reviewCount.toLocaleString()})  ·  ${store.hours}</div>
        <div class="info-grid">
          <div class="cell"><span>배달시간</span><b>${store.deliveryTime[0]}~${store.deliveryTime[1]}분</b></div>
          <div class="cell"><span>배달팁</span><b>${store.deliveryFee === 0 ? "무료" : won(store.deliveryFee)}</b></div>
          <div class="cell"><span>최소주문</span><b>${won(store.minOrder)}</b></div>
        </div>
      </div>

      <div class="notice"><span>📢</span><span>${store.notice}</span></div>

      ${
        store.isOpen
          ? `
        ${
          popular.length
            ? `<div class="menu-section" style="padding-bottom:0">
                <h3>🔥 인기 메뉴</h3>
                <div class="menu-list">${popular.map(menuCard).join("")}</div>
              </div>`
            : ""
        }
        <div class="menu-section" style="padding-bottom:110px">
          <h3>📋 전체 메뉴</h3>
          <div class="menu-list">${menus.map(menuCard).join("")}</div>
        </div>`
          : emptyView("🌙", "지금은 준비 중이에요", `영업시간: ${store.hours}<br/>영업이 시작되면 다시 만나요!`)
      }

      ${
        count > 0
          ? `<div class="float-cta">
              <button class="cta-btn" data-action="nav" data-to="/cart">
                <span class="count-badge">${count}</span>
                장바구니 보기 · ${won(cartTotal())}
              </button>
            </div>`
          : ""
      }`;
  }

  // ---------------- 페이지: 장바구니 ----------------
  function renderCart() {
    const items = state.cart.items;

    if (items.length === 0) {
      $app.className = "app-shell";
      $app.innerHTML = `
        ${headerBar("장바구니")}
        ${emptyView("🛒", "장바구니가 비어있어요", "우리 동네 맛집의 메뉴를 담아보세요!", "맛집 구경가기", "/")}
        ${bottomTab("cart")}`;
      return;
    }

    const store = findStore(state.cart.storeId);
    const itemsTotal = cartTotal();
    const deliveryFee = store.deliveryFee;

    // 적용 중인 쿠폰이 더 이상 조건에 안 맞으면 자동 해제
    const applied = findCoupon(appliedCouponId);
    if (applied && couponDiscount(applied, itemsTotal, deliveryFee) === 0) {
      appliedCouponId = null;
    }
    const discount = couponDiscount(findCoupon(appliedCouponId), itemsTotal, deliveryFee);
    const total = Math.max(0, itemsTotal + deliveryFee - discount);
    const short = store.minOrder - itemsTotal;

    const couponRow = (c) => {
      const owned = state.coupons.owned.includes(c.id);
      const used = state.coupons.used.includes(c.id);
      const eligible = couponDiscount(c, itemsTotal, deliveryFee) > 0;
      const isApplied = appliedCouponId === c.id;

      let btn;
      if (used) {
        btn = `<button class="c-btn" disabled>사용완료</button>`;
      } else if (!owned) {
        btn = `<button class="c-btn" data-action="get-coupon" data-coupon="${c.id}">받기</button>`;
      } else if (isApplied) {
        btn = `<button class="c-btn applied" data-action="unapply-coupon">적용됨 ✓</button>`;
      } else if (eligible) {
        btn = `<button class="c-btn" data-action="apply-coupon" data-coupon="${c.id}">적용</button>`;
      } else {
        btn = `<button class="c-btn" disabled>조건 미달</button>`;
      }

      return `
        <div class="coupon-row">
          <div class="c-info">
            <div class="c-title">🎟️ ${c.title} ${c.badge ? `<span class="badge-hot">${c.badge}</span>` : ""}</div>
            <div class="c-cond">${couponCondText(c)}</div>
          </div>
          ${btn}
        </div>`;
    };

    $app.className = "app-shell";
    $app.innerHTML = `
      ${headerBar("장바구니")}

      <div class="cart-store">
        <div class="store-name" data-action="open-store" data-store="${store.id}" style="cursor:pointer">
          ${store.emoji} ${store.name} <span style="color:var(--ink-3);font-size:.75rem">›</span>
        </div>
        ${items
          .map(
            (i) => `
          <div class="cart-item">
            <div class="menu-thumb tone-${store.tone}">${i.emoji}</div>
            <div class="info">
              <div class="name">${i.name}</div>
              <div class="price">${won(i.price * i.qty)}</div>
              <div><button class="remove" data-action="cart-remove" data-menu="${i.menuId}">삭제</button></div>
            </div>
            <div class="stepper">
              <button data-action="cart-dec" data-menu="${i.menuId}">−</button>
              <span class="num">${i.qty}</span>
              <button data-action="cart-inc" data-menu="${i.menuId}">+</button>
            </div>
          </div>`
          )
          .join("")}
      </div>

      <div class="coupon-panel">
        <h4>할인 쿠폰</h4>
        ${COUPONS.map(couponRow).join("")}
      </div>

      <div class="pay-summary">
        <div class="row"><span>주문 금액</span><span>${won(itemsTotal)}</span></div>
        <div class="row"><span>배달팁</span><span>${deliveryFee === 0 ? "무료" : won(deliveryFee)}</span></div>
        ${discount > 0 ? `<div class="row discount"><span>쿠폰 할인</span><span>−${won(discount)}</span></div>` : ""}
        <div class="row total"><span>결제 예정 금액</span><span>${won(total)}</span></div>
      </div>

      ${short > 0 ? `<div class="min-warn">⚠️ 최소주문금액까지 ${won(short)} 남았어요</div>` : ""}

      <div style="height:90px"></div>
      <div class="float-cta" style="bottom:64px">
        <button class="cta-btn" data-action="checkout" ${short > 0 ? "disabled" : ""}>
          ${won(total)} 결제하고 주문하기
        </button>
      </div>
      ${bottomTab("cart")}`;
  }

  // ---------------- 페이지: 주문 완료 ----------------
  function renderDone(orderId) {
    const order = state.orders.find((o) => o.id === orderId);
    if (!order) return renderNotFound();

    $app.className = "app-shell no-tab";
    $app.innerHTML = `
      <div class="done-wrap">
        <div class="check">✅</div>
        <h2>주문이 완료되었어요!</h2>
        <p class="sub">${order.storeName}에서 주문을 확인하고 있어요.<br/>맛있는 음식이 곧 출발합니다 🛵</p>

        <div class="done-card">
          <div class="row"><span>주문 가게</span><b>${order.storeEmoji} ${order.storeName}</b></div>
          <div class="row"><span>주문 메뉴</span><b>${order.items[0].name}${order.items.length > 1 ? ` 외 ${order.items.length - 1}건` : ""}</b></div>
          ${order.discount > 0 ? `<div class="row"><span>쿠폰 할인</span><b style="color:var(--red)">−${won(order.discount)}</b></div>` : ""}
          <div class="row"><span>결제 금액</span><b>${won(order.total)}</b></div>
        </div>

        <div class="done-actions">
          <button class="primary" data-action="nav" data-to="/track/${order.id}">🛵 실시간 배달 현황 보기</button>
          <button class="ghost" data-action="nav" data-to="/">홈으로 돌아가기</button>
        </div>
      </div>`;
  }

  // ---------------- 페이지: 배달 추적 ----------------
  const TRACK_STEPS = [
    { icon: "📝", title: "주문 접수", desc: "가게에서 주문을 확인하고 있어요" },
    { icon: "👨‍🍳", title: "조리 중", desc: "주문하신 메뉴를 맛있게 조리하고 있어요" },
    { icon: "🛵", title: "배달 중", desc: "라이더가 음식을 픽업해서 이동 중이에요" },
    { icon: "🎉", title: "배달 완료", desc: "음식이 도착했어요. 맛있게 드세요!" },
  ];

  function renderTrack(orderId) {
    const order = state.orders.find((o) => o.id === orderId);
    if (!order) return renderNotFound();

    $app.className = "app-shell no-tab";
    $app.innerHTML = `
      ${headerBar("배달 현황")}

      <div class="track-map">
        <svg viewBox="0 0 400 230" xmlns="http://www.w3.org/2000/svg">
          <rect x="24" y="120" width="52" height="42" rx="6" fill="#d7e8dc"/>
          <rect x="100" y="30" width="64" height="48" rx="6" fill="#d7e8dc"/>
          <rect x="230" y="22" width="56" height="40" rx="6" fill="#d7e8dc"/>
          <rect x="312" y="86" width="58" height="44" rx="6" fill="#d7e8dc"/>
          <rect x="150" y="160" width="70" height="48" rx="6" fill="#d7e8dc"/>
          <circle cx="60" cy="200" r="14" fill="#cfe5d6"/>
          <circle cx="296" cy="196" r="18" fill="#cfe5d6"/>
          <path id="route-path" d="M 60 60 C 130 36, 170 120, 215 112 S 320 186, 344 178"
            fill="none" stroke="#2ac1bc" stroke-width="5" stroke-linecap="round"
            stroke-dasharray="2 12" />
        </svg>
        <span class="map-pin" style="left:15%;top:26%">🏪</span>
        <span class="map-pin" style="left:86%;top:77%">🏠</span>
        <span class="rider" id="rider">🛵</span>
      </div>

      <div class="eta-card">
        <div class="eta-label">도착 예정 시간</div>
        <div class="eta-time" id="eta-time">--:--</div>
      </div>

      <div class="track-steps" id="track-steps"></div>

      <div style="padding:0 16px 28px">
        <button class="ghost" style="width:100%;background:var(--card);border:1px solid var(--line);color:var(--ink-2);border-radius:14px;padding:15px;font-size:.92rem;font-weight:800"
          data-action="nav" data-to="/orders">주문 내역으로 이동</button>
      </div>`;

    const update = () => {
      const step = orderStep(order);
      const elapsed = orderElapsed(order);

      // 단계 타임라인
      const stepsEl = document.getElementById("track-steps");
      if (stepsEl) {
        stepsEl.innerHTML = TRACK_STEPS.map((s, i) => {
          const cls = i < step ? "on" : i === step ? "on now" : "";
          return `
            <div class="t-step ${cls}">
              <div class="dot">${s.icon}</div>
              <div class="t-info">
                <div class="t-title">${s.title}</div>
                <div class="t-desc">${s.desc}</div>
              </div>
            </div>`;
        }).join("");
      }

      // 남은 시간
      const etaEl = document.getElementById("eta-time");
      if (etaEl) {
        const remain = Math.max(0, PHASE.deliver - elapsed);
        if (remain <= 0) {
          etaEl.textContent = "배달 완료! 🎉";
        } else {
          const m = Math.floor(remain / 60);
          const s = Math.floor(remain % 60);
          etaEl.textContent = `약 ${m}분 ${String(s).padStart(2, "0")}초 후 도착`;
        }
      }

      // 라이더 위치
      const riderEl = document.getElementById("rider");
      const path = document.getElementById("route-path");
      if (riderEl && path) {
        let progress = 0;
        if (step >= 3) progress = 1;
        else if (step === 2)
          progress = (elapsed - PHASE.cooking) / (PHASE.deliver - PHASE.cooking);
        progress = Math.min(1, Math.max(0, progress));

        const len = path.getTotalLength();
        const pt = path.getPointAtLength(len * progress);
        riderEl.style.left = `${(pt.x / 400) * 100}%`;
        riderEl.style.top = `${(pt.y / 230) * 100}%`;
        riderEl.textContent = step >= 3 ? "🎉" : "🛵";
      }

      if (orderStep(order) >= 3 && trackTimer) {
        clearInterval(trackTimer);
        trackTimer = null;
      }
    };

    update();
    trackTimer = setInterval(update, 1000);
  }

  // ---------------- 페이지: 주문 내역 ----------------
  function renderOrders() {
    $app.className = "app-shell";

    const body =
      state.orders.length === 0
        ? emptyView("🧾", "아직 주문 내역이 없어요", "첫 주문을 하고 혜택 쿠폰도 받아보세요!", "주문하러 가기", "/")
        : `<div class="page-pad">
            ${state.orders
              .map((o) => {
                const active = orderStep(o) < 3;
                return `
                <div class="order-card">
                  <div class="top">
                    <div>
                      <div class="o-store">${o.storeEmoji} ${o.storeName}</div>
                      <div class="o-date">${formatDate(o.createdAt)} 주문</div>
                    </div>
                    ${statusChip(o)}
                  </div>
                  <div class="o-items">${o.items.map((i) => `${i.name} × ${i.qty}`).join(", ")}</div>
                  <div class="o-total">${won(o.total)}</div>
                  <div class="o-actions">
                    ${active ? `<button class="o-track" data-action="nav" data-to="/track/${o.id}">🛵 배달 현황</button>` : ""}
                    <button class="o-reorder" data-action="reorder" data-order="${o.id}">재주문</button>
                  </div>
                </div>`;
              })
              .join("")}
          </div>`;

    $app.innerHTML = `
      ${headerBar("주문 내역")}
      ${body}
      ${bottomTab("orders")}`;
  }

  // ---------------- 페이지: 찜 ----------------
  function renderLikes() {
    $app.className = "app-shell";
    const likedStores = STORES.filter((s) => state.likes.includes(s.id));

    $app.innerHTML = `
      ${headerBar("찜한 가게")}
      ${
        likedStores.length === 0
          ? emptyView("💔", "찜한 가게가 없어요", "마음에 드는 가게의 하트를 눌러<br/>나만의 맛집 리스트를 만들어보세요.", "맛집 구경가기", "/")
          : `<div class="store-list" style="padding-top:16px">${likedStores.map(storeCardHtml).join("")}</div>`
      }
      ${bottomTab("likes")}`;
  }

  // ---------------- 페이지: My배민 ----------------
  function renderMy() {
    $app.className = "app-shell";
    const ownedActive = COUPONS.filter(
      (c) => state.coupons.owned.includes(c.id) && !state.coupons.used.includes(c.id)
    );

    const couponRow = (c) => {
      const owned = state.coupons.owned.includes(c.id);
      const used = state.coupons.used.includes(c.id);
      let btn;
      if (used) btn = `<button class="c-btn" disabled>사용완료</button>`;
      else if (owned) btn = `<button class="c-btn applied">보유 중 ✓</button>`;
      else btn = `<button class="c-btn" data-action="get-coupon" data-coupon="${c.id}">받기</button>`;
      return `
        <div class="coupon-row">
          <div class="c-info">
            <div class="c-title">🎟️ ${c.title} ${c.badge ? `<span class="badge-hot">${c.badge}</span>` : ""}</div>
            <div class="c-cond">${couponCondText(c)}</div>
          </div>
          ${btn}
        </div>`;
    };

    $app.innerHTML = `
      ${headerBar("My 배민")}

      <div class="my-head">
        <div class="avatar">🐯</div>
        <div class="who">
          <h3>${escapeHtml(state.user.nickname)}님</h3>
          <p>${escapeHtml(state.user.name)} · ${state.user.grade} 등급</p>
        </div>
      </div>

      <div class="my-stats">
        <div class="stat"><div class="num">${state.orders.length}</div><div class="lbl">주문</div></div>
        <div class="stat"><div class="num">${state.likes.length}</div><div class="lbl">찜한 가게</div></div>
        <div class="stat"><div class="num">${ownedActive.length}</div><div class="lbl">보유 쿠폰</div></div>
      </div>

      <div class="my-section">
        <h4>📍 배달 주소</h4>
        <form class="addr-form" id="addr-form">
          <input id="addr-input" type="text" value="${escapeHtml(state.user.address)}" placeholder="배달받을 주소를 입력하세요" />
          <button type="submit">변경</button>
        </form>
      </div>

      <div class="my-section" style="margin-bottom:24px">
        <h4>🎟️ 쿠폰함</h4>
        ${COUPONS.map(couponRow).join("")}
      </div>
      ${bottomTab("my")}`;
  }

  // ---------------- 404 ----------------
  function renderNotFound() {
    $app.className = "app-shell";
    $app.innerHTML = `
      ${headerBar("페이지를 찾을 수 없어요")}
      ${emptyView("🤔", "길을 잃었어요", "요청하신 페이지가 존재하지 않아요.", "홈으로 가기", "/")}
      ${bottomTab("home")}`;
  }

  // ---------------- 오버레이 (바텀시트 / 모달) ----------------
  function renderOverlay() {
    const { sheet, conflict } = state.ui;

    if (conflict) {
      const menu = findMenu(conflict.menuId);
      const currentStore = findStore(state.cart.storeId);
      const newStore = findStore(menu.storeId);
      $overlay.innerHTML = `
        <div class="modal-backdrop" data-action="close-modal">
          <div class="modal" data-stop="1">
            <div class="modal-emoji">🛒</div>
            <h3>장바구니를 비울까요?</h3>
            <p><b>${currentStore ? currentStore.name : "다른 가게"}</b>의 메뉴가 담겨 있어요.<br/>
            한 번에 한 가게의 메뉴만 주문할 수 있어요.<br/>
            비우고 <b>${newStore.name}</b> 메뉴를 담을까요?</p>
            <div class="modal-actions">
              <button class="btn-ghost" data-action="close-modal">아니요</button>
              <button class="btn-primary" data-action="confirm-conflict">비우고 담기</button>
            </div>
          </div>
        </div>`;
      return;
    }

    if (sheet) {
      const menu = findMenu(sheet.menuId);
      const store = findStore(menu.storeId);
      $overlay.innerHTML = `
        <div class="sheet-backdrop" data-action="close-sheet">
          <div class="sheet" data-stop="1">
            <div class="grab"></div>
            <div class="sheet-head">
              <div class="menu-thumb tone-${store.tone}">${menu.emoji}</div>
              <div>
                <h3>${menu.name}</h3>
                <p>${menu.desc}</p>
              </div>
            </div>
            <div class="qty-row">
              <span class="label">수량</span>
              <div class="stepper">
                <button data-action="sheet-dec">−</button>
                <span class="num">${sheet.qty}</span>
                <button data-action="sheet-inc">+</button>
              </div>
            </div>
            <button class="add-btn" data-action="sheet-add">
              <span>${sheet.qty}개 담기</span>
              <span>${won(menu.price * sheet.qty)}</span>
            </button>
          </div>
        </div>`;
      return;
    }

    $overlay.innerHTML = "";
  }

  // ---------------- 렌더 디스패치 ----------------
  function render() {
    if (trackTimer) {
      clearInterval(trackTimer);
      trackTimer = null;
    }

    const path = route();

    if (!state.ui.splashDone) return renderSplash();

    if (path === "/" || path === "") return renderHome();
    if (path.startsWith("/store/")) return renderStore(path.split("/")[2]);
    if (path === "/cart") return renderCart();
    if (path.startsWith("/done/")) return renderDone(path.split("/")[2]);
    if (path.startsWith("/track/")) return renderTrack(path.split("/")[2]);
    if (path === "/orders") return renderOrders();
    if (path === "/likes") return renderLikes();
    if (path === "/my") return renderMy();
    return renderNotFound();
  }

  // ---------------- 이벤트 위임 ----------------
  document.addEventListener("click", (e) => {
    const stopEl = e.target.closest("[data-stop]");
    const actionEl = e.target.closest("[data-action]");
    if (!actionEl) return;
    // 시트/모달 내부 클릭이 backdrop 닫기로 번지지 않게 처리
    if (stopEl && !stopEl.contains(actionEl)) return;

    const { action } = actionEl.dataset;

    switch (action) {
      case "nav":
        go(actionEl.dataset.to);
        break;

      case "back":
        if (history.length > 1) history.back();
        else go("/");
        break;

      case "category":
        state.ui.category = actionEl.dataset.cat;
        render();
        break;

      case "open-store": {
        // 카드 내부의 찜 버튼 클릭은 카드 이동으로 번지지 않게
        if (e.target.closest('[data-action="toggle-like"]')) return;
        go(`/store/${actionEl.dataset.store}`);
        break;
      }

      case "toggle-like": {
        e.stopPropagation();
        const id = actionEl.dataset.store;
        const i = state.likes.indexOf(id);
        if (i > -1) {
          state.likes.splice(i, 1);
          toast("찜 목록에서 삭제했어요");
        } else {
          state.likes.push(id);
          toast("❤️ 찜 목록에 추가했어요");
        }
        saveLikes();
        render();
        break;
      }

      case "open-menu":
        state.ui.sheet = { menuId: actionEl.dataset.menu, qty: 1 };
        renderOverlay();
        break;

      case "close-sheet":
        if (e.target !== actionEl) return; // backdrop 직접 클릭만
        state.ui.sheet = null;
        renderOverlay();
        break;

      case "sheet-inc":
        state.ui.sheet.qty += 1;
        renderOverlay();
        break;

      case "sheet-dec":
        state.ui.sheet.qty = Math.max(1, state.ui.sheet.qty - 1);
        renderOverlay();
        break;

      case "sheet-add":
        addToCart(state.ui.sheet.menuId, state.ui.sheet.qty);
        break;

      case "close-modal":
        if (actionEl.classList.contains("modal-backdrop") && e.target !== actionEl) return;
        state.ui.conflict = null;
        renderOverlay();
        break;

      case "confirm-conflict":
        addToCart(state.ui.conflict.menuId, state.ui.conflict.qty, true);
        break;

      case "cart-inc":
        changeQty(actionEl.dataset.menu, 1);
        break;

      case "cart-dec":
        changeQty(actionEl.dataset.menu, -1);
        break;

      case "cart-remove":
        removeFromCart(actionEl.dataset.menu);
        toast("메뉴를 삭제했어요");
        break;

      case "get-coupon": {
        const id = actionEl.dataset.coupon;
        if (!state.coupons.owned.includes(id)) {
          state.coupons.owned.push(id);
          saveCoupons();
          toast("🎟️ 쿠폰을 받았어요!");
          render();
        }
        break;
      }

      case "apply-coupon":
        appliedCouponId = actionEl.dataset.coupon;
        toast("쿠폰을 적용했어요");
        render();
        break;

      case "unapply-coupon":
        appliedCouponId = null;
        render();
        break;

      case "checkout":
        checkout();
        break;

      case "reorder":
        reorder(actionEl.dataset.order);
        break;
    }
  });

  // 검색 입력 (홈 리스트만 부분 갱신해 포커스 유지)
  document.addEventListener("input", (e) => {
    if (e.target.id === "search-input") {
      state.ui.search = e.target.value;
      refreshHomeList();
    }
  });

  // 정렬 변경
  document.addEventListener("change", (e) => {
    if (e.target.id === "sort-select") {
      state.ui.sort = e.target.value;
      refreshHomeList();
    }
  });

  // 주소 변경 폼
  document.addEventListener("submit", (e) => {
    if (e.target.id === "addr-form") {
      e.preventDefault();
      const input = document.getElementById("addr-input");
      const value = input.value.trim();
      if (!value) {
        toast("주소를 입력해 주세요");
        return;
      }
      state.user.address = value;
      saveUser();
      toast("📍 배달 주소를 변경했어요");
      render();
    }
  });

  window.addEventListener("hashchange", () => {
    state.ui.sheet = null;
    state.ui.conflict = null;
    renderOverlay();
    render();
    window.scrollTo(0, 0);
  });

  // 시작!
  render();
})();
