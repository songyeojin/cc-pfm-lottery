/* =====================================================================
   여기만 고치면 됩니다
   ===================================================================== */

// 주차별 상품
// - name     : 상품명. 아직 정해지지 않았으면 "???" 로 두세요.
// - image    : images 폴더에 넣은 상품 사진 (정사각형 권장)
// - openDate : 그 주 월요일 날짜(한국 시간). 이날 오전 10시 전까지는 화면에 "???" 로 나옵니다.
// - shadow   : 공개 전에 보여줄 실루엣 이미지. 정중앙에 "?" 가 얹힙니다. "" 로 두면 "?" 만 나옵니다.
//              같은 이름으로 그림을 바꿨다면 뒤의 ?v= 숫자를 올리면 바로 반영됩니다.
// - teaser   : 공개 전에 "???" 대신 보여줄 문구 (\n 은 줄바꿈). "" 로 두면 "???" 가 나옵니다.
// 아래는 "이번 주 행운의 선물" 소개에 나오는 내용입니다. 빼고 싶은 것은 "" 로 두면 화면에서 사라집니다.
// - nameEn   : 크게 나오는 영문 이름
// - intro    : 영문 이름 위 소개 문구 (\n 은 줄바꿈)
// - badge    : 상품 카드 왼쪽 위 별 스티커 (두 줄로 나오게 하려면 띄어쓰기)
// - desc     : 상품 카드 설명 (\n 은 줄바꿈)
// - link     : "상품 보러가기" 버튼 주소
const GIFTS = [
  {
    week: 1, name: "파이어핏맥스", image: "images/week1.png", openDate: "2026-12-21",
    shadow: "", teaser: "",
    nameEn: "FIRE PIT MAX",
    intro: "캠핑의 밤을 밝혀줄\n카고컨테이너 BEST 아이템",
    badge: "BEST 판매",
    desc: "원액션으로 설치 끝\n불꽃이 오래가는 이중연소 화로대",
    link: "https://cargocontainer.camp/product/cc-fire-pit-max/732/",
  },
  {
    week: 2, name: "???", image: "images/week2.png", openDate: "2026-12-28",
    shadow: "images/week2-shadow.png?v=2", teaser: "다음 주 월요일에\n만나요!",
    nameEn: "", intro: "", badge: "", desc: "", link: "",
  },
  {
    week: 3, name: "???", image: "images/week3.png", openDate: "2027-01-04",
    shadow: "images/week3-shadow.png?v=2", teaser: "경품을\n기대해주세요!",
    nameEn: "", intro: "", badge: "", desc: "", link: "",
  },
];

const CONFIG = {
  maxTries: 2,         // 1인당 하루에 긁을 수 있는 횟수 (당첨되면 그날은 끝)
  winLimit: null,      // 주차별 당첨 수량. 예: 10 (정해지기 전에는 유의사항에 "N개"로 보입니다)
  drawApi: "",         // 당첨 수량을 세는 서버 주소. 비어 있으면 실제 이벤트(timeLimit: true)는 열리지 않습니다.
  prizeFormUrl: "#",   // "경품 받기 정보 입력" 버튼 주소. 예: "https://forms.gle/xxxx"
  timeLimit: false,    // false = 언제든 긁을 수 있고, 1번째 꽝 → 2번째 당첨 (테스트 중)
                       // true  = 매주 월요일 10~11시에만, 결과는 서버가 결정 (실제 오픈 때)
  allowTest: true,     // timeLimit 이 true 일 때도 주소 뒤에 ?test=1 을 붙여 긁어볼 수 있게 할지
  eventDay: 1,         // 이벤트 요일 (0=일, 1=월, 2=화 ... 6=토)
  startHour: 10,       // 시작 시각 (한국 시간)
  endHour: 11,         // 종료 시각 (한국 시간)
  revealRatio: 0.5,    // 이만큼(50%) 긁으면 결과가 등장
};

/* =====================================================================
   아래는 동작 코드입니다
   ===================================================================== */
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const MINUTE = 60e3, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
  const KST = 9 * HOUR; // 한국은 서머타임이 없어 항상 UTC+9

  // 테스트 상태: 시간 제한 없이 긁을 수 있고, 참여 기록을 실제와 따로 저장 (버튼으로 초기화)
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

  /* ---------- 참여 기록 (같은 브라우저에서 하루 maxTries 번) ---------- */

  const memory = new Map(); // localStorage 가 막힌 브라우저용
  const store = {
    get(key) {
      try { return localStorage.getItem(key) ?? memory.get(key) ?? null; }
      catch { return memory.get(key) ?? null; }
    },
    set(key, value) {
      memory.set(key, value);
      try { localStorage.setItem(key, value); } catch { /* memory 로 대신함 */ }
    },
  };

  // 이벤트는 주차마다 하루만 열리므로 주차별 기록이 곧 "오늘" 기록입니다. 테스트는 날짜별로 셉니다.
  const playKey = (gift) => TEST
    ? `scratch-lottery:test:${kstDate(Date.now()).toISOString().slice(0, 10)}`
    : `scratch-lottery:${gift.openDate}:week${gift.week}`;

  // 지금까지의 결과. 예: ["lose", "win"]
  const plays = (gift) => (store.get(playKey(gift)) || "").split(",").filter((r) => r === "win" || r === "lose");
  const hasWon = (gift) => plays(gift).includes("win");
  const chancesLeft = (gift) => (hasWon(gift) ? 0 : Math.max(0, CONFIG.maxTries - plays(gift).length));

  let soldOutGift = null; // 이번 주 수량이 다 나간 상품

  /* ---------- 추첨 ---------- */

  // 브라우저마다 임의로 만든 번호. 같은 주에 다시 요청해도 서버가 같은 결과를 돌려주게 합니다.
  function clientId() {
    let id = store.get("scratch-lottery:id");
    if (!id) {
      id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
      store.set("scratch-lottery:id", id);
    }
    return id;
  }

  async function askServer(options) {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 10e3);
    try {
      const res = await fetch(CONFIG.drawApi, { ...options, signal: abort.signal });
      if (!res.ok) throw new Error(`추첨 서버 오류 ${res.status}`);
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  // "win" | "lose" | "soldout"
  async function draw(gift) {
    const count = plays(gift).length;
    if (TEST) return count % 2 ? "win" : "lose"; // 1번째 꽝, 2번째 당첨
    const { result } = await askServer({ method: "POST", body: JSON.stringify({ id: clientId(), n: count + 1 }) });
    if (!["win", "lose", "soldout"].includes(result)) throw new Error("추첨 서버 응답 오류");
    return result;
  }

  // 긁기 전에 이미 수량이 다 나갔는지 확인
  function checkSoldOut(gift) {
    if (TEST) return;
    askServer().then(({ soldOut }) => {
      if (!soldOut || scratch.started) return;
      soldOutGift = gift;
      tick();
    }).catch(() => {}); // 실패해도 긁을 때 서버가 다시 확인합니다
  }

  /* ---------- 지금 어떤 화면을 보여줄지 ---------- */

  function currentView(now) {
    const started = SESSIONS.filter((s) => s.start <= now);
    const latest = started[started.length - 1];
    const next = SESSIONS.find((s) => s.start > now);

    if (TEST) {
      const { gift } = latest || SESSIONS[0];
      return { mode: playMode(gift), gift };
    }
    if (!CONFIG.drawApi) return { mode: "closed" };
    if (latest && now < latest.end) return { mode: playMode(latest.gift), gift: latest.gift, next };
    if (latest && hasWon(latest.gift)) return { mode: "done", gift: latest.gift, next };
    if (next) return { mode: "locked", next };
    return { mode: "ended" };
  }

  function playMode(gift) {
    if (chancesLeft(gift) === 0) return "nochance";
    return soldOutGift === gift ? "soldout" : "open";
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

  function photo(gift, src = gift.image, alt = gift.name) {
    const img = new Image();
    img.alt = alt;
    img.draggable = false;
    img.onerror = () => { // 이미지 파일이 없으면 글자로 자리만 표시
      const empty = document.createElement("span");
      empty.className = "photo-empty";
      empty.textContent = "상품 이미지";
      img.replaceWith(empty);
    };
    img.src = src;
    return img;
  }

  function fillPrize(gift) {
    $("prizePhoto").replaceChildren(photo(gift));
    $("prizeWeek").textContent = `${gift.week}주차 상품`;
    $("prizeName").textContent = gift.name;
    $("prizeName").classList.toggle("long", gift.name.length > 8);
  }

  const isLastWeek = (gift) => SESSIONS[SESSIONS.length - 1].gift === gift;

  function showChance(gift) {
    $("chance").textContent = `1인당 하루 ${CONFIG.maxTries}번까지 · 오늘 남은 기회 ${chancesLeft(gift)}번`;
  }

  // fresh: 방금 긁었는지, 다시 방문했는지
  function showDone(gift, result, fresh) {
    const win = result === "win", left = chancesLeft(gift);
    box.dataset.mode = "done";
    box.dataset.result = result;
    $("prizeTag").textContent = fresh ? "축하합니다! 당첨" : "이번 주 상품 확인 완료";
    $("loseTag").textContent = "아쉬워요!";
    $("loseNext").textContent = left ? `아직 기회가 ${left}번 남았어요!`
      : isLastWeek(gift) ? "참여해 주셔서 감사합니다" : "다음 주 월요일에 다시 도전해 주세요!";
    $(win ? "prize" : "lose").removeAttribute("aria-hidden");
    cta.hidden = !win;
    $("againBtn").hidden = !fresh;
    if (fresh) showChance(gift);
  }

  function render() {
    const { mode, gift } = view;
    box.dataset.mode = mode;
    box.classList.remove("celebrate", "thud");
    cta.hidden = !(gift && hasWon(gift));
    $("againBtn").hidden = true;
    $("status").textContent = $("chance").textContent = $("lockStamp").textContent = "";
    $("eventWhen").textContent = mode === "open" ? "지금 바로" : "매주 월요일";
    $("prize").setAttribute("aria-hidden", "true");
    $("lose").setAttribute("aria-hidden", "true");

    if (gift) fillPrize(gift);
    if (mode === "done") return showDone(gift, "win", false);
    resetCoat();

    if (mode === "open") {
      showChance(gift);
      checkSoldOut(gift);
      return;
    }

    const nextTime = gift && (isLastWeek(gift) ? "참여해 주셔서 감사합니다" : "다음 주 월요일에 다시 도전해 주세요!");
    const [title, note, stamp = ""] = {
      locked: ["다음 오픈까지", "매주 월요일 오전 10시~11시에만 긁을 수 있어요"],
      ended: ["이벤트가 종료되었습니다", "참여해 주셔서 감사합니다"],
      closed: ["이벤트 준비 중입니다", "잠시 후 다시 확인해 주세요"],
      soldout: ["이번 주 수량 소진!", nextTime, "SOLD OUT"],
      nochance: ["오늘 기회는 모두 종료되었습니다.", gift && hasWon(gift) ? `당첨 상품: ${gift.name}` : nextTime, "CLOSED"],
    }[mode];
    $("lockTitle").textContent = title;
    $("lockNote").textContent = note;
    $("lockStamp").textContent = stamp;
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
      else {
        pic.innerHTML = '<span class="photo-secret" aria-hidden="true">?</span>';
        if (gift.shadow) {
          pic.classList.add("has-shadow");
          pic.prepend(photo(gift, gift.shadow, "공개 전 상품의 실루엣"));
        }
      }

      const body = document.createElement("div");
      body.className = "gift-body";
      const name = document.createElement("p");
      name.className = "gift-name";
      const line = document.createElement("span");
      line.textContent = open ? gift.name : gift.teaser || "???";
      name.append(line);
      name.classList.toggle("teaser", !open && Boolean(gift.teaser));
      name.classList.toggle("long", open && gift.name.length > 7);
      body.append(name);

      li.append(week, pic, body);
      return li;
    });
    $("gifts").replaceChildren(...items);
  }

  // "이번 주 행운의 선물" 소개: 지금 주차의 상품. 공개 전이면 "???"
  function renderPick(gift, open) {
    const known = open && gift.name !== "???";
    const { nameEn, intro, badge, desc, link } = known ? gift : {};
    const put = (id, text) => { $(id).textContent = text || ""; $(id).hidden = !text; };
    put("pickIntro", known ? intro : "월요일 오전 10시에 공개됩니다");
    put("pickEn", known ? nameEn : "???");
    $("pickEn").classList.toggle("long", known && (nameEn || "").length > 13);
    $("pick").hidden = !known;
    const prize = document.createElement("b");
    prize.textContent = known ? nameEn || gift.name : "이번 주 선물";
    $("eventGift").replaceChildren(prize, known ? josa(gift.name) : "이");
    if (!known) return;

    put("pickName", gift.name);
    put("pickDesc", desc);
    $("pickPhoto").replaceChildren(photo(gift));
    const [top, ...rest] = (badge || "").split(" ");
    $("pickBadge").hidden = !badge;
    $("pickBadge").querySelector("b").textContent = top;
    $("pickBadge").querySelector("span").textContent = rest.join(" ");
    $("pickLink").hidden = !link;
    if (link) $("pickLink").href = link;
  }

  // "파이어핏맥스가", "랜턴이": 한글 상품명의 받침에 맞는 이/가
  function josa(name) {
    const code = name.charCodeAt(name.length - 1) - 0xac00;
    return code >= 0 && code < 11172 && code % 28 ? "이" : "가";
  }

  let giftsKey = "";
  let holding = false; // 방금 나온 결과를 보여주는 중
  function tick() {
    const now = Date.now();

    // 긁는 도중에 11시가 지나도 끝까지 긁을 수 있게 둡니다
    const nextView = currentView(now);
    if (holding && nextView.mode === "open" && nextView.gift !== view.gift) holding = false; // 다음 주차가 열림
    if (!scratch.started && !holding) {
      const key = `${nextView.mode}:${nextView.gift ? nextView.gift.week : ""}`;
      view = nextView;
      if (key !== viewKey) { viewKey = key; render(); }
    }

    const started = SESSIONS.filter((s) => s.start <= now);
    const pick = (started[started.length - 1] || SESSIONS[0]).gift;
    const openedKey = [...GIFTS.map((g) => isOpenedGift(g, now)), view.gift && view.gift.week, pick.week].join();
    if (openedKey !== giftsKey) {
      giftsKey = openedKey;
      renderGifts(now);
      renderPick(pick, TEST || isOpenedGift(pick, now));
    }

    if (view.next) {
      const { d, h, m } = timeLeft(view.next.start - now);
      if (view.mode === "locked") {
        $("cdD").textContent = d;
        $("cdH").textContent = h;
        $("cdM").textContent = m;
      }
      if (view.mode === "done" && !noticeShown && !chancesLeft(view.gift)) {
        $("status").textContent = `다음 오픈까지 ${d}일 ${h}시간 ${m}분`;
      }
    }
  }

  /* ---------- 스크래치 ---------- */

  const ctx = coat.getContext("2d");
  const COLS = 36, ROWS = 36; // 얼마나 긁혔는지 재는 칸
  const scratch = {
    started: false, auto: false, enough: false, result: null, run: 0, w: 0, h: 0, r: 0,
    cells: new Uint8Array(COLS * ROWS), hit: 0,
  };
  let pointer = null; // 지금 누르고 있는 손가락/마우스

  function resetCoat() {
    const w = box.clientWidth, h = box.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    coat.width = Math.round(w * dpr);
    coat.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    Object.assign(scratch, { started: false, auto: false, enough: false, result: null, run: scratch.run + 1, w, h, r: w * 0.085, hit: 0 });
    delete box.dataset.result;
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

  // 긁기 시작하는 순간 추첨하고, 결과가 오면 코팅 아래에 깔아 둡니다
  function begin() {
    scratch.started = true;
    box.classList.add("is-scratching");
    $("status").textContent = "";
    const { run } = scratch;
    const { gift } = view;
    draw(gift).then((result) => {
      if (run !== scratch.run) return;
      if (result === "soldout") { // 긁는 사이 마지막 수량이 나감 (기회는 줄지 않음)
        soldOutGift = gift;
        pointer = null;
        hideBrush();
        scratch.started = scratch.auto = false;
        return tick();
      }
      scratch.result = result;
      box.dataset.result = result;
      if (scratch.enough) finish();
    }).catch(() => {
      if (run !== scratch.run) return;
      pointer = null;
      hideBrush();
      resetCoat();
      $("status").textContent = "연결이 원활하지 않아요. 다시 긁어 주세요.";
    });
  }

  // 충분히 긁음: 결과가 이미 왔으면 공개, 아니면 올 때까지 기다림
  function enough() {
    if (scratch.enough) return;
    scratch.enough = true;
    if (scratch.result) finish();
  }

  function finish() {
    const { gift } = view;
    const { result } = scratch;
    store.set(playKey(gift), [...plays(gift), result].join());
    pointer = null;
    holding = true;
    view = { ...view, mode: "done" };
    box.classList.add(result === "win" ? "celebrate" : "thud");
    showDone(gift, result, true);
    hideBrush();
    scratch.started = scratch.auto = false;
    if (result === "win") confetti();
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
    if (scratchedRatio() >= CONFIG.revealRatio) enough();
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
      else enough();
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

  // 화면을 지금 상태에 맞게 처음부터 다시 그림
  function restart() {
    if (scratch.auto) return;
    scratch.started = holding = noticeShown = false;
    viewKey = "";
    tick();
  }

  $("againBtn").addEventListener("click", restart);

  if (TEST) {
    const clear = () => store.set(playKey(), "");
    $("testTools").hidden = false;
    $("resetBtn").addEventListener("click", () => { clear(); soldOutGift = null; restart(); });
    $("soldoutBtn").addEventListener("click", () => { clear(); soldOutGift = view.gift; restart(); });
  }

  $("maxTries").textContent = CONFIG.maxTries;
  if (CONFIG.winLimit) $("winLimit").textContent = CONFIG.winLimit;

  tick();
  setInterval(tick, 1000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) tick(); });
})();
