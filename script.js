/* =====================================================================
   여기만 고치면 됩니다
   ===================================================================== */

// 주차별 상품
// - name     : 상품명. 아직 정해지지 않았으면 "???" 로 두세요.
// - image    : images 폴더에 넣은 상품 사진 (정사각형 권장)
// - openDate : 그 주 월요일 날짜(한국 시간). 이날 오전 10시 전까지는 화면에 "???" 로 나옵니다.
const GIFTS = [
  { week: 1, name: "파이어핏맥스", image: "images/week1.png", openDate: "2026-12-21" },
  { week: 2, name: "???",          image: "images/week2.png", openDate: "2026-12-28" },
  { week: 3, name: "???",          image: "images/week3.png", openDate: "2027-01-04" },
];

const CONFIG = {
  prizeFormUrl: "#",   // "경품 받기 정보 입력" 버튼 주소. 예: "https://forms.gle/xxxx"
  timeLimit: false,    // false = 언제든 긁을 수 있음 (테스트 중)
                       // true  = 매주 월요일 10~11시에만, 그 외에는 카운트다운 표시 (실제 오픈 때)
  allowTest: true,     // timeLimit 이 true 일 때도 주소 뒤에 ?test=1 을 붙여 긁어볼 수 있게 할지
  eventDay: 1,         // 이벤트 요일 (0=일, 1=월, 2=화 ... 6=토)
  startHour: 10,       // 시작 시각 (한국 시간)
  endHour: 11,         // 종료 시각 (한국 시간)
  revealRatio: 0.5,    // 이만큼(50%) 긁으면 상품이 등장
};

/* =====================================================================
   아래는 동작 코드입니다
   ===================================================================== */
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const MINUTE = 60e3, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
  const KST = 9 * HOUR; // 한국은 서머타임이 없어 항상 UTC+9

  // 테스트 상태: 시간 제한 없이 긁을 수 있고, 참여 기록을 남기지 않음 (새로고침하면 다시 긁기)
  const TEST = !CONFIG.timeLimit ||
    (CONFIG.allowTest && new URLSearchParams(location.search).get("test") === "1");
  const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- 일정 (모두 한국 시간 기준) ---------- */

  const kstMidnight = (iso) => Date.parse(`${iso}T00:00:00+09:00`);
  const kstDate = (ms) => new Date(ms + KST); // getUTC*() 로 읽으면 한국 시간

  // 상품마다 긁을 수 있는 시간: openDate 당일 또는 그 뒤 첫 번째 월요일 10~11시
  const SESSIONS = GIFTS.map((gift) => {
    const midnight = kstMidnight(gift.openDate);
    const wait = (CONFIG.eventDay - kstDate(midnight).getUTCDay() + 7) % 7;
    const day = midnight + wait * DAY;
    return { gift, start: day + CONFIG.startHour * HOUR, end: day + CONFIG.endHour * HOUR };
  }).sort((a, b) => a.start - b.start);

  const isOpenedGift = (gift, now) => now >= kstMidnight(gift.openDate) + CONFIG.startHour * HOUR;

  /* ---------- 참여 기록 (같은 브라우저에서 주차당 1번) ---------- */

  const doneKey = (gift) => `scratch-lottery:${gift.openDate}:week${gift.week}`;
  const memory = new Set(); // 테스트 상태이거나 localStorage 가 막힌 브라우저용

  const isDone = (gift) => {
    if (TEST) return memory.has(doneKey(gift));
    try { return localStorage.getItem(doneKey(gift)) !== null; }
    catch { return memory.has(doneKey(gift)); }
  };
  const setDone = (gift, done) => {
    const key = doneKey(gift);
    if (TEST) { done ? memory.add(key) : memory.delete(key); return; }
    try { done ? localStorage.setItem(key, new Date().toISOString()) : localStorage.removeItem(key); }
    catch { done ? memory.add(key) : memory.delete(key); }
  };

  /* ---------- 지금 어떤 화면을 보여줄지 ---------- */

  function currentView(now) {
    const started = SESSIONS.filter((s) => s.start <= now);
    const latest = started[started.length - 1];
    const next = SESSIONS.find((s) => s.start > now);

    if (TEST) {
      const { gift } = latest || SESSIONS[0];
      return { mode: isDone(gift) ? "done" : "open", gift };
    }
    if (latest && isDone(latest.gift)) return { mode: "done", gift: latest.gift, next };
    if (latest && now < latest.end) return { mode: "open", gift: latest.gift, next };
    if (next) return { mode: "locked", next };
    return { mode: "ended" };
  }

  function timeLeft(ms) {
    const min = Math.max(1, Math.ceil(ms / MINUTE)); // 마지막 1분도 "1분"으로 표시
    return { d: Math.floor(min / 1440), h: Math.floor((min % 1440) / 60), m: min % 60 };
  }

  /* ---------- 화면 그리기 ---------- */

  const box = $("scratch");
  const coat = $("coat");
  const brush = $("brush");
  const cta = $("cta");
  let view = null;
  let viewKey = "";

  function photo(gift) {
    const img = new Image();
    img.alt = gift.name;
    img.draggable = false;
    img.onerror = () => { // 이미지 파일이 없으면 글자로 자리만 표시
      const empty = document.createElement("span");
      empty.className = "photo-empty";
      empty.textContent = "상품 이미지";
      img.replaceWith(empty);
    };
    img.src = gift.image;
    return img;
  }

  function fillPrize(gift) {
    $("prizePhoto").replaceChildren(photo(gift));
    $("prizeWeek").textContent = `${gift.week}주차 상품`;
    $("prizeName").textContent = gift.name;
    $("prizeName").classList.toggle("long", gift.name.length > 8);
  }

  function showDone(tag) {
    box.dataset.mode = "done";
    $("prizeTag").textContent = tag;
    $("prize").removeAttribute("aria-hidden");
    cta.hidden = false;
  }

  function render() {
    const { mode, gift } = view;
    box.dataset.mode = mode;
    box.classList.remove("celebrate");
    cta.hidden = true;
    $("status").textContent = "";
    $("prize").setAttribute("aria-hidden", "true");

    if (gift) fillPrize(gift);
    if (mode === "done") showDone("이번 주 상품 확인 완료");
    else resetCoat();

    if (mode === "locked") {
      $("lockTitle").textContent = "다음 오픈까지";
      $("lockNote").textContent = "매주 월요일 오전 10시~11시에만 긁을 수 있어요";
    }
    if (mode === "ended") {
      $("lockTitle").textContent = "이벤트가 종료되었습니다";
      $("lockNote").textContent = "참여해 주셔서 감사합니다";
    }
  }

  function renderGifts(now) {
    const items = GIFTS.map((gift) => {
      // 테스트 모드에서는 지금 긁는 상품도 함께 공개
      const open = isOpenedGift(gift, now) || (TEST && view.gift === gift);
      const li = document.createElement("li");
      li.className = open ? "gift" : "gift is-secret";

      const week = document.createElement("p");
      week.className = "gift-week";
      week.textContent = `${gift.week}주차`;

      const pic = document.createElement("div");
      pic.className = "photo";
      if (open) pic.append(photo(gift));
      else pic.innerHTML = '<span class="photo-secret" aria-hidden="true">?</span>';

      const body = document.createElement("div");
      body.className = "gift-body";
      const name = document.createElement("p");
      name.className = "gift-name";
      name.textContent = open ? gift.name : "???";
      name.classList.toggle("long", open && gift.name.length > 7);
      body.append(name);

      li.append(week, pic, body);
      return li;
    });
    $("gifts").replaceChildren(...items);
  }

  let giftsKey = "";
  function tick() {
    const now = Date.now();

    // 긁는 도중에 11시가 지나도 끝까지 긁을 수 있게 둡니다
    if (!scratch.started) {
      const nextView = currentView(now);
      const key = `${nextView.mode}:${nextView.gift ? nextView.gift.week : ""}`;
      view = nextView;
      if (key !== viewKey) { viewKey = key; render(); }
    }

    const openedKey = GIFTS.map((g) => isOpenedGift(g, now)).join() + (view.gift ? view.gift.week : "");
    if (openedKey !== giftsKey) { giftsKey = openedKey; renderGifts(now); }

    if (view.next) {
      const { d, h, m } = timeLeft(view.next.start - now);
      if (view.mode === "locked") {
        $("cdD").textContent = d;
        $("cdH").textContent = h;
        $("cdM").textContent = m;
      }
      if (view.mode === "done" && !noticeShown) {
        $("status").textContent = `다음 오픈까지 ${d}일 ${h}시간 ${m}분`;
      }
    }
  }

  /* ---------- 스크래치 ---------- */

  const ctx = coat.getContext("2d");
  const COLS = 36, ROWS = 36; // 얼마나 긁혔는지 재는 칸
  const scratch = {
    started: false, auto: false, w: 0, h: 0, r: 0,
    cells: new Uint8Array(COLS * ROWS), hit: 0,
  };
  let pointer = null; // 지금 누르고 있는 손가락/마우스

  function resetCoat() {
    const w = box.clientWidth, h = box.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    coat.width = Math.round(w * dpr);
    coat.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    Object.assign(scratch, { started: false, auto: false, w, h, r: w * 0.085, hit: 0 });
    scratch.cells.fill(0);
    box.classList.remove("is-scratching");
    paintCoat(w, h);
  }

  // 코팅: 샌드색 컨테이너 철판
  function paintCoat(w, h) {
    const u = w / 295;
    ctx.globalCompositeOperation = "source-over";

    // 골판: 튀어나온 면 - 꺾인 면(그늘) - 들어간 면 - 꺾인 면(빛)
    const rib = w / 8;
    const face = ctx.createLinearGradient(0, 0, rib, 0);
    [[0, "#cdb582"], [0.4, "#c8b07c"], [0.4, "#94804f"], [0.5, "#a38e5b"],
     [0.5, "#b49c69"], [0.9, "#b8a06c"], [0.9, "#e2cf9f"], [1, "#d8c390"]]
      .forEach(([at, color]) => face.addColorStop(at, color));
    ctx.fillStyle = face;
    for (let i = 0; i < 8; i++) {
      ctx.save();
      ctx.translate(i * rib, 0);
      ctx.fillRect(0, 0, rib + 0.5, h);
      ctx.restore();
    }

    // 위아래 철골
    ctx.fillStyle = "#bfa772";
    ctx.fillRect(0, 0, w, 7 * u);
    ctx.fillRect(0, h - 7 * u, w, 7 * u);
    ctx.fillStyle = "rgba(0,0,0,.35)";
    ctx.fillRect(0, 7 * u, w, 2 * u);
    ctx.fillRect(0, h - 9 * u, w, 2 * u);

    // 스텐실 문구와 사선
    ctx.fillStyle = "#383b21";
    ctx.textBaseline = "top";
    ctx.font = `${17 * u}px "Bebas Neue", sans-serif`;
    ctx.fillText("CARGO CONTAINER", 12 * u, 17 * u);
    ctx.fillText("BUILT FOR THE WILD", 12 * u, 33 * u);
    for (let i = 0; i < 6; i++) slash(w - (82 - i * 12) * u, h - 18 * u, 15 * u);
  }

  // 아래 왼쪽 꼭짓점이 (x, y)인 사선 하나
  function slash(x, y, size) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + size * 0.42, y - size);
    ctx.lineTo(x + size * 0.8, y - size);
    ctx.lineTo(x + size * 0.38, y);
    ctx.fill();
  }

  // a → b 를 한 번 긁기
  function rub(a, b) {
    const { w, h, r, cells } = scratch;
    ctx.globalCompositeOperation = "destination-out";
    ctx.strokeStyle = ctx.fillStyle = "#000"; // 불투명해야 완전히 지워짐
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.lineWidth = r * 2;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x + 0.01, b.y);
    ctx.stroke();

    // 가장자리를 거칠게
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    ctx.beginPath();
    for (let i = 0; i <= len; i += 5) {
      const t = len ? i / len : 0;
      const ang = Math.random() * Math.PI * 2, d = r * (0.92 + Math.random() * 0.2);
      const x = a.x + (b.x - a.x) * t + Math.cos(ang) * d;
      const y = a.y + (b.y - a.y) * t + Math.sin(ang) * d;
      ctx.moveTo(x, y);
      ctx.arc(x, y, 1 + Math.random() * 3, 0, Math.PI * 2);
    }
    ctx.fill();

    // 긁힌 칸 세기
    const cw = w / COLS, ch = h / ROWS;
    const x0 = Math.max(0, Math.floor((Math.min(a.x, b.x) - r) / cw));
    const x1 = Math.min(COLS - 1, Math.floor((Math.max(a.x, b.x) + r) / cw));
    const y0 = Math.max(0, Math.floor((Math.min(a.y, b.y) - r) / ch));
    const y1 = Math.min(ROWS - 1, Math.floor((Math.max(a.y, b.y) + r) / ch));
    const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const i = cy * COLS + cx;
        if (cells[i]) continue;
        const px = (cx + 0.5) * cw, py = (cy + 0.5) * ch;
        const t = l2 ? Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / l2)) : 0;
        if (Math.hypot(px - a.x - dx * t, py - a.y - dy * t) <= r) { cells[i] = 1; scratch.hit++; }
      }
    }
  }

  const scratchedRatio = () => scratch.hit / scratch.cells.length;

  function begin() {
    scratch.started = true;
    box.classList.add("is-scratching");
  }

  function finish() {
    const { gift } = view;
    setDone(gift, true);
    pointer = null;
    view = currentView(Date.now());
    if (view.gift !== gift) view = { mode: "done", gift }; // 긁는 사이 주차가 넘어간 경우
    viewKey = `done:${gift.week}`;
    box.classList.add("celebrate");
    showDone("축하합니다! 100% 당첨");
    hideBrush();
    scratch.started = scratch.auto = false;
    confetti();
    tick();
  }

  function toBox(e) {
    const r = box.getBoundingClientRect();
    const s = scratch.w / box.clientWidth;
    return { x: (e.clientX - r.left - box.clientLeft) * s, y: (e.clientY - r.top - box.clientTop) * s };
  }

  function moveBrush(p) {
    const s = box.clientWidth / scratch.w;
    brush.style.transform = `translate(${p.x * s}px, ${p.y * s}px) translate(-50%, -50%) rotate(${(p.x + p.y) * 0.6}deg)`;
    box.classList.add("has-brush");
  }
  const hideBrush = () => box.classList.remove("has-brush");

  const canScratch = () => view.mode === "open" && !scratch.auto;
  const onButton = (e) => e.target.closest && e.target.closest("#autoBtn");

  box.addEventListener("pointerdown", (e) => {
    if (!canScratch() || pointer || (e.pointerType === "mouse" && e.button !== 0)) return;
    const p = toBox(e);
    pointer = { id: e.pointerId, last: p, from: p, waiting: Boolean(onButton(e)) };
    if (!pointer.waiting) { // 동전 버튼 위에서는 움직이기 시작해야 긁기로 봅니다
      box.setPointerCapture(e.pointerId);
      begin();
      rub(p, p);
      moveBrush(p);
    }
  });

  box.addEventListener("pointermove", (e) => {
    if (!canScratch()) return;
    const p = toBox(e);
    if (!pointer) {
      if (e.pointerType === "mouse") onButton(e) ? hideBrush() : moveBrush(p);
      return;
    }
    if (e.pointerId !== pointer.id) return;
    if (pointer.waiting) {
      if (Math.hypot(p.x - pointer.from.x, p.y - pointer.from.y) < 8) return;
      pointer.waiting = false;
      box.setPointerCapture(e.pointerId);
      begin();
    }
    rub(pointer.last, p);
    pointer.last = p;
    moveBrush(p);
    if (scratchedRatio() >= CONFIG.revealRatio) finish();
  });

  const release = (e) => {
    if (!pointer || e.pointerId !== pointer.id) return;
    pointer = null;
    if (e.pointerType !== "mouse") hideBrush();
  };
  box.addEventListener("pointerup", release);
  box.addEventListener("pointercancel", release);
  box.addEventListener("pointerleave", () => { if (!pointer && !scratch.auto) hideBrush(); });

  // 긁는 동안 페이지가 움직이지 않게 (CSS touch-action 을 지원하지 않는 앱 내 브라우저 대비)
  box.addEventListener("touchmove", (e) => { if (view.mode === "open") e.preventDefault(); }, { passive: false });
  box.addEventListener("dragstart", (e) => e.preventDefault());

  // Click! → 자동으로 긁기
  $("autoBtn").addEventListener("click", () => {
    if (!canScratch() || scratch.started) return;
    pointer = null;
    begin();
    scratch.auto = true;

    const { w, h } = scratch;
    const rows = 7, path = [];
    for (let i = 0; i <= rows; i++) {
      path.push({ x: i % 2 ? w * 0.93 : w * 0.07, y: h * (0.06 + (0.88 * i) / rows) });
    }
    const seg = path.slice(1).map((p, i) => Math.hypot(p.x - path[i].x, p.y - path[i].y));
    const total = seg.reduce((a, b) => a + b, 0);
    const at = (dist) => {
      let i = 0;
      while (i < seg.length - 1 && dist > seg[i]) dist -= seg[i++];
      const t = Math.min(1, dist / seg[i]);
      return { x: path[i].x + (path[i + 1].x - path[i].x) * t, y: path[i].y + (path[i + 1].y - path[i].y) * t };
    };

    const duration = REDUCED ? 300 : 1900;
    let t0 = 0, done = 0, last = path[0];
    const step = (t) => {
      t0 = t0 || t;
      const goal = total * Math.min(1, (t - t0) / duration);
      while (done < goal) {
        done = Math.min(goal, done + 12);
        const p = at(done);
        rub(last, p);
        last = p;
      }
      moveBrush(last);
      if (done < total) requestAnimationFrame(step);
      else finish();
    };
    requestAnimationFrame(step);
  });

  // 화면 크기가 바뀌면 코팅을 다시 그림 (이미 긁기 시작했다면 그대로 늘려서 유지)
  new ResizeObserver(() => {
    if (view && view.mode !== "done" && !scratch.started && box.clientWidth !== scratch.w) resetCoat();
  }).observe(box);

  // 영문 글꼴을 다 받은 뒤 코팅 문구를 다시 그림
  if (document.fonts) {
    const redraw = () => { if (view.mode !== "done" && !scratch.started) resetCoat(); };
    document.fonts.addEventListener("loadingdone", redraw);
    window.addEventListener("load", () => {
      document.fonts.load('17px "Bebas Neue"', "CARGO").then(redraw, () => {});
    });
  }

  /* ---------- 축하 컨페티 ---------- */

  function confetti() {
    if (REDUCED) return;
    const cv = $("confetti"), c = cv.getContext("2d");
    const W = (cv.width = innerWidth), H = (cv.height = innerHeight);
    const r = box.getBoundingClientRect();
    const colors = ["#ff4224", "#ff4224", "#ede2d0", "#c3ab7a", "#000000"];
    const bits = Array.from({ length: 150 }, (_, i) => {
      const side = i % 2 ? 1 : -1;
      const ang = -Math.PI / 2 + side * (0.1 + Math.random() * 0.75);
      const v = 9 + Math.random() * 13;
      return {
        x: r.left + r.width / 2 + side * r.width * 0.2, y: r.top + r.height * 0.6,
        vx: Math.cos(ang) * v, vy: Math.sin(ang) * v,
        size: 6 + Math.random() * 8, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.35,
        flip: Math.random() * 6, color: colors[i % colors.length], slash: i % 4 === 0,
      };
    });
    let prev = performance.now(), age = 0;
    cv.style.display = "block";
    (function frame(t) {
      const dt = Math.min(3, Math.max(0, (t - prev) / 16.7));
      prev = t; age += dt;
      c.clearRect(0, 0, W, H);
      for (const b of bits) {
        b.vy += 0.42 * dt; b.vx *= 0.985 ** dt; b.vy *= 0.985 ** dt;
        b.x += b.vx * dt; b.y += b.vy * dt; b.rot += b.vr * dt; b.flip += 0.16 * dt;
        c.save();
        c.globalAlpha = Math.max(0, Math.min(1, (170 - age) / 40));
        c.translate(b.x, b.y);
        c.rotate(b.rot);
        c.fillStyle = b.color;
        c.strokeStyle = "#000";
        if (b.slash) {
          const s = b.size;
          c.beginPath();
          c.moveTo(-s * 0.7, s); c.lineTo(0, -s); c.lineTo(s * 0.7, -s); c.lineTo(0, s);
          c.closePath(); c.stroke(); c.fill();
        } else {
          c.scale(1, Math.cos(b.flip));
          c.fillRect(-b.size / 2, -b.size / 3, b.size, b.size * 0.66);
          c.strokeRect(-b.size / 2, -b.size / 3, b.size, b.size * 0.66);
        }
        c.restore();
      }
      if (age < 170) requestAnimationFrame(frame);
      else cv.style.display = "none";
    })(prev);
  }

  /* ---------- 버튼 ---------- */

  let noticeShown = false;
  cta.href = CONFIG.prizeFormUrl;
  cta.addEventListener("click", (e) => {
    if (CONFIG.prizeFormUrl !== "#") return;
    e.preventDefault();
    noticeShown = true;
    $("status").textContent = "정보 입력 페이지를 준비 중이에요. 잠시 후 다시 눌러 주세요.";
  });

  if (TEST) {
    $("testTools").hidden = false;
    $("resetBtn").addEventListener("click", () => {
      if (scratch.auto) return;
      setDone(view.gift, false);
      scratch.started = false;
      noticeShown = false;
      viewKey = "";
      tick();
    });
  }

  tick();
  setInterval(tick, 1000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) tick(); });
})();
