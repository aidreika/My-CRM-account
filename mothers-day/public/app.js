(() => {
  "use strict";

  // ======================================================================
  // Настройки — всё, что захочется поменять, собрано здесь.
  // ======================================================================
  const CONFIG = {
    masthead: "ЯНА", // название «журнала» на обложке
    tagline: "журнал о главной женщине в нашей жизни",
    issueLeft: "СПЕЦИАЛЬНЫЙ ВЫПУСК",
    issueRight: "ДЕНЬ МАТЕРИ · 2026",
    signature: "С любовью — твои дети",
    flowersToWin: 10,
    fileName: "yana-oblozhka.jpg",
  };

  // Порядок и id совпадают с functions/api/cover.js.
  const QUESTIONS = [
    { id: "thanks", title: "За что тебе чаще всего говорят «спасибо»?", hint: "Первое, что приходит в голову.",
      chips: ["за вкусный ужин", "за совет", "за то, что выслушала", "за помощь", "за заботу"] },
    { id: "travel", title: "Завтра можно уехать куда угодно. Куда?", hint: "Билеты и отпуск — не твоя забота.",
      chips: ["на море", "в Италию", "в горы", "в Париж", "на дачу, но в тишине"] },
    { id: "brave", title: "На что тебе когда-то было страшно решиться — а ты решилась?", hint: "",
      chips: ["переезд", "сменить работу", "начать с нуля", "родить двоих", "сказать, что думаю"] },
    { id: "daughter", title: "Опиши дочку тремя словами.", hint: "Можно больше, мы не считаем.", multi: true,
      chips: ["умная", "красивая", "добрая", "упрямая", "самостоятельная", "смешная", "смелая"] },
    { id: "learn", title: "Чему ты давно хочешь научиться, но всё откладываешь?", hint: "",
      chips: ["рисовать", "танцевать", "английскому", "водить", "плавать", "отдыхать"] },
    { id: "son", title: "Теперь сына — тоже тремя словами.", hint: "", multi: true,
      chips: ["умный", "добрый", "надёжный", "упрямый", "весёлый", "заботливый", "самостоятельный"] },
    { id: "advice", title: "Какой совет ты дала бы себе двадцатилетней?", hint: "",
      chips: ["не бойся", "меньше переживай", "слушай себя", "всё будет хорошо", "береги себя"] },
    { id: "become", title: "Какой ты хочешь стать через год?", hint: "", multi: true,
      chips: ["мудрее", "спокойнее", "смелее", "счастливее", "отдохнувшей", "богаче"] },
    { id: "dream", title: "И главное. О чём ты мечтаешь по-настоящему?", hint: "Можно шёпотом. Мы никому.",
      chips: ["путешествовать", "дом у моря", "внуки", "своё дело", "чтобы все были здоровы"] },
  ];

  const REMARKS = ["", "Так. Записали.", "Любопытно…", "Это пойдёт в дело.", "Мы так и думали.",
    "Сильно.", "Редакция кивает.", "Почти всё.", "Последний вопрос."];

  const LOADING_LINES = [
    "Главный редактор читает твои ответы.",
    "Корректор утирает слезу умиления.",
    "Подбираем шрифт покрупнее.",
    "Фотограф говорит, что кадр удался.",
    "Печатаем тираж: один экземпляр. Зато какой.",
  ];

  const TOTAL_STEPS = QUESTIONS.length + 2; // игра + вопросы + селфи
  const STORE_KEY = "mama-cover-v1";
  const W = 1080;
  const H = 1520;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (id) => document.getElementById(id);
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  const state = {
    screen: "intro",
    qIndex: 0,
    answers: {},
    cover: null, // тексты обложки
    photo: null, // canvas 1080×1520 или null
    blob: null,
    rerolls: 0,
    bouquet: [], // цветы, пойманные в игре: они же стоят в вазе на обложке
  };

  // ======================================================================
  // Сохранение прогресса (если страницу случайно обновят)
  // ======================================================================
  function persist() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ answers: state.answers, screen: state.screen, qIndex: state.qIndex, bouquet: state.bouquet }));
    } catch { /* приватный режим — живём без сохранения */ }
  }
  function restore() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
      if (!saved || typeof saved.answers !== "object") return false;
      state.answers = saved.answers || {};
      state.bouquet = (Array.isArray(saved.bouquet) ? saved.bouquet : [])
        .filter((f) => f && FLOWER_COLORS.includes(f.color) && f.petals >= 5 && f.petals <= 7 && f.r >= 10 && f.r <= 30)
        .slice(0, CONFIG.flowersToWin);
      if (saved.screen === "question") {
        state.qIndex = Math.min(Math.max(0, saved.qIndex | 0), QUESTIONS.length - 1);
        return "question";
      }
      if (["selfie", "loading", "cover"].includes(saved.screen)) return "selfie";
    } catch { /* повреждённые данные — начинаем сначала */ }
    return false;
  }
  function forget() {
    try { localStorage.removeItem(STORE_KEY); } catch { /* нечего чистить */ }
  }

  // ======================================================================
  // Экраны и прогресс
  // ======================================================================
  function show(name) {
    state.screen = name;
    document.body.dataset.screen = name;
    document.querySelectorAll(".screen").forEach((el) => el.classList.toggle("is-active", el.dataset.screen === name));
    const step = name === "game" ? 1 : name === "question" ? 2 + state.qIndex : name === "selfie" ? TOTAL_STEPS : 0;
    $("topbar").hidden = step === 0;
    if (step) {
      $("stepLabel").textContent = `${step} / ${TOTAL_STEPS}`;
      const percent = Math.round(((step - 1) / TOTAL_STEPS) * 100);
      $("progressBar").style.width = `${percent}%`;
      $("progress").setAttribute("aria-valuenow", String(percent));
    }
    window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
    persist();
  }

  // ======================================================================
  // Цветок — общий рисунок для игры, конфетти и обложки без фото
  // ======================================================================
  const FLOWER_COLORS = ["#D63A6F", "#F08BA6", "#F7C548", "#FF9F6B", "#FFFFFF", "#B58BE0"];

  function drawFlower(ctx, x, y, r, color, petals = 6, rot = 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = color;
    ctx.strokeStyle = "rgba(43, 18, 32, 0.14)";
    ctx.lineWidth = Math.max(1, r * 0.04);
    for (let i = 0; i < petals; i++) {
      ctx.rotate((Math.PI * 2) / petals);
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.58, r * 0.34, r * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = color === "#F7C548" ? "#D9822B" : "#F7C548";
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.27, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Ваза с букетом. Рисуется в игре и — тот же самый букет — в углу обложки.
  function drawBouquet(ctx, x, rimY, flowers, { scale = 1, sway = 0, squash = 1, lift = 0 } = {}) {
    ctx.save();
    ctx.translate(x, rimY);
    ctx.scale(scale, scale);

    // стебли, потом головки
    const heads = flowers.map((flower, i) => {
      const spread = ((i * 0.618034) % 1) * 2 - 1;
      const angle = spread * 0.95 + sway;
      const len = 46 + (i % 4) * 15 + lift;
      return { ...flower, hx: Math.sin(angle) * len, hy: -Math.cos(angle) * len, angle };
    });
    ctx.lineCap = "round";
    ctx.strokeStyle = "#4E8B5A";
    ctx.lineWidth = 3.5;
    for (const head of heads) {
      ctx.beginPath();
      ctx.moveTo(Math.sin(head.angle) * 6, 8);
      ctx.quadraticCurveTo(Math.sin(head.angle) * 20, -20, head.hx, head.hy);
      ctx.stroke();
    }
    for (const head of heads) drawFlower(ctx, head.hx, head.hy, head.r, head.color, head.petals, head.angle);

    // ваза
    ctx.scale(squash, 2 - squash);
    const body = ctx.createLinearGradient(-44, 0, 44, 0);
    body.addColorStop(0, "#C22C60");
    body.addColorStop(0.45, "#E4558A");
    body.addColorStop(1, "#A81F52");
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(-30, 0);
    ctx.bezierCurveTo(-34, 24, -50, 34, -44, 62);
    ctx.bezierCurveTo(-40, 82, -30, 88, -24, 90);
    ctx.lineTo(24, 90);
    ctx.bezierCurveTo(30, 88, 40, 82, 44, 62);
    ctx.bezierCurveTo(50, 34, 34, 24, 30, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#8E1846";
    ctx.beginPath();
    ctx.ellipse(0, 0, 31, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
    ctx.beginPath();
    ctx.ellipse(-22, 48, 6, 22, 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Цветы для обложки: те, что пойманы в игре; если их меньше полного букета
  // (игру пропустили) — добираем, чтобы ваза не стояла полупустой.
  function bouquetFlowers() {
    const flowers = state.bouquet.slice(0, CONFIG.flowersToWin);
    for (let i = flowers.length; i < CONFIG.flowersToWin; i++) {
      flowers.push({ color: FLOWER_COLORS[(i * 2 + 1) % FLOWER_COLORS.length], petals: 5 + (i % 3), r: 20 });
    }
    return flowers;
  }

  // ======================================================================
  // Мини-игра «Собери букет»
  // ======================================================================
  const game = (() => {
    const canvas = $("gameCanvas");
    const stage = $("gameStage");
    const ctx = canvas.getContext("2d");
    let w = 0, h = 0, raf = 0, last = 0, spawnIn = 0, elapsed = 0;
    let running = false, finished = false, touched = false;
    let vaseX = 0, targetX = 0, bump = 0;
    let falling = [], caught = [], sparks = [];

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const rect = stage.getBoundingClientRect();
      w = rect.width;
      h = rect.height;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!vaseX) vaseX = targetX = w / 2;
    }

    function buildDots() {
      const dots = $("gameDots");
      dots.textContent = "";
      for (let i = 0; i < CONFIG.flowersToWin; i++) dots.appendChild(document.createElement("i"));
      $("gameGoal").textContent = String(CONFIG.flowersToWin);
    }

    function updateHud() {
      $("gameCount").textContent = String(caught.length);
      [...$("gameDots").children].forEach((dot, i) => dot.classList.toggle("on", i < caught.length));
    }

    function spawn() {
      const r = 19 + Math.random() * 6;
      falling.push({
        x: 30 + Math.random() * (w - 60),
        y: -30,
        r,
        vy: h * (0.3 + Math.random() * 0.1) + caught.length * 6,
        color: FLOWER_COLORS[Math.floor(Math.random() * FLOWER_COLORS.length)],
        petals: 5 + Math.floor(Math.random() * 3),
        rot: Math.random() * 6,
        spin: (Math.random() - 0.5) * 2.4,
        phase: Math.random() * 6,
      });
    }

    function onPointer(event) {
      const rect = stage.getBoundingClientRect();
      targetX = Math.min(Math.max(event.clientX - rect.left, 46), w - 46);
      if (!touched) {
        touched = true;
        $("gameSwipe").classList.add("is-gone");
      }
    }

    function onKey(event) {
      if (state.screen !== "game" || finished) return;
      if (event.key === "ArrowLeft") targetX = Math.max(46, targetX - 44);
      else if (event.key === "ArrowRight") targetX = Math.min(w - 46, targetX + 44);
      else return;
      event.preventDefault();
    }

    function finish() {
      finished = true;
      $("gameDone").hidden = false;
      $("gameNext").hidden = false;
      $("gameSkip").hidden = true;
      $("gameHint").textContent = "Готово. Дальше будет интереснее.";
      $("gameSwipe").classList.add("is-gone");
    }

    function frame(now) {
      if (!running) return;
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      elapsed += dt;
      vaseX += (targetX - vaseX) * Math.min(1, dt * 16);
      bump = Math.max(0, bump - dt * 4);
      const rimY = h - 104;

      if (!finished) {
        spawnIn -= dt;
        if (spawnIn <= 0) {
          spawn();
          spawnIn = 0.62 + Math.random() * 0.3;
        }
        if (elapsed > 22 && !caught.length) $("gameSkip").hidden = false;
        if (elapsed > 45) $("gameSkip").hidden = false;
      }

      for (const f of falling) {
        f.y += f.vy * dt;
        f.x += Math.sin(elapsed * 2 + f.phase) * 22 * dt;
        f.rot += f.spin * dt;
        const inMouth = Math.abs(f.x - vaseX) < 42 + f.r * 0.5;
        if (!finished && !f.done && f.y + f.r * 0.6 >= rimY && f.y - f.r <= rimY + 26 && inMouth) {
          f.done = true;
          caught.push({ color: f.color, petals: f.petals, r: f.r * 0.92 });
          bump = 1;
          for (let i = 0; i < 7; i++) {
            const a = Math.random() * Math.PI * 2;
            sparks.push({ x: f.x, y: rimY - 6, vx: Math.cos(a) * 90, vy: Math.sin(a) * 90 - 60, life: 0.6, color: f.color });
          }
          if (navigator.vibrate) navigator.vibrate(12);
          updateHud();
          if (caught.length >= CONFIG.flowersToWin) finish();
        }
      }
      falling = falling.filter((f) => !f.done && f.y < h + 50);
      for (const s of sparks) {
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vy += 260 * dt;
        s.life -= dt;
      }
      sparks = sparks.filter((s) => s.life > 0);

      // рисуем
      ctx.clearRect(0, 0, w, h);
      for (const f of falling) drawFlower(ctx, f.x, f.y, f.r, f.color, f.petals, f.rot);
      for (const s of sparks) {
        ctx.globalAlpha = Math.max(0, s.life / 0.6);
        ctx.fillStyle = s.color === "#FFFFFF" ? "#F08BA6" : s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      drawBouquet(ctx, vaseX, rimY, caught, {
        sway: finished ? Math.sin(elapsed * 2.2) * 0.05 : 0,
        squash: 1 + bump * 0.06,
        lift: finished ? 6 : 0,
      });
      raf = requestAnimationFrame(frame);
    }

    function start() {
      buildDots();
      resize();
      falling = [];
      caught = [];
      sparks = [];
      elapsed = 0;
      spawnIn = 0.5;
      finished = false;
      touched = false;
      running = true;
      $("gameDone").hidden = true;
      $("gameNext").hidden = true;
      $("gameSkip").hidden = true;
      $("gameSwipe").classList.remove("is-gone");
      updateHud();
      last = performance.now();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(frame);
    }

    function stop() {
      running = false;
      cancelAnimationFrame(raf);
    }

    stage.addEventListener("pointerdown", onPointer);
    stage.addEventListener("pointermove", onPointer);
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", () => { if (running) resize(); });
    const flowers = () => caught.map(({ color, petals, r }) => ({ color, petals, r }));
    return { start, stop, flowers };
  })();

  // ======================================================================
  // Вопросы
  // ======================================================================
  const input = $("qInput");

  function splitParts(value) {
    return value.split(",").map((part) => part.trim()).filter(Boolean);
  }

  function renderQuestion() {
    const q = QUESTIONS[state.qIndex];
    $("qCounter").textContent = `Вопрос ${state.qIndex + 1} из ${QUESTIONS.length}`;
    $("qRemark").textContent = REMARKS[state.qIndex] || "";
    $("qTitle").textContent = q.title;
    $("qHint").textContent = q.hint || "";
    input.value = state.answers[q.id] || "";
    const chips = $("qChips");
    chips.textContent = "";
    for (const text of q.chips) {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "chip";
      chip.textContent = text;
      chip.setAttribute("aria-pressed", "false");
      chip.addEventListener("click", () => toggleChip(q, text));
      chips.appendChild(chip);
    }
    $("qBack").hidden = state.qIndex === 0;
    syncQuestion();
  }

  function toggleChip(q, text) {
    let parts = splitParts(input.value);
    const index = parts.findIndex((part) => part.toLowerCase() === text.toLowerCase());
    if (index >= 0) {
      parts.splice(index, 1);
    } else {
      if (!q.multi) parts = parts.filter((part) => !q.chips.some((c) => c.toLowerCase() === part.toLowerCase()));
      parts.push(text);
    }
    input.value = parts.join(", ");
    syncQuestion();
  }

  function syncQuestion() {
    const parts = splitParts(input.value).map((part) => part.toLowerCase());
    for (const chip of $("qChips").children) {
      const on = parts.includes(chip.textContent.toLowerCase());
      chip.classList.toggle("is-on", on);
      chip.setAttribute("aria-pressed", String(on));
    }
    const isLast = state.qIndex === QUESTIONS.length - 1;
    $("qNext").textContent = input.value.trim() ? (isLast ? "Готово" : "Дальше") : "Пропустить";
  }

  function commitAnswer() {
    state.answers[QUESTIONS[state.qIndex].id] = input.value.replace(/\s+/g, " ").trim();
    persist();
  }

  function nextQuestion() {
    commitAnswer();
    input.blur();
    if (state.qIndex < QUESTIONS.length - 1) {
      state.qIndex += 1;
      renderQuestion();
      show("question");
    } else {
      openSelfie();
    }
  }

  function prevQuestion() {
    commitAnswer();
    if (state.qIndex > 0) {
      state.qIndex -= 1;
      renderQuestion();
      show("question");
    }
  }

  // ======================================================================
  // Селфи
  // ======================================================================
  const frameEl = $("frame");
  const video = $("video");
  const shot = $("shot");
  let stream = null;

  function setFrame(mode) {
    frameEl.dataset.state = mode;
    $("snap").hidden = mode !== "live";
    $("shotActions").hidden = mode !== "shot";
    $("zoomRow").hidden = mode !== "shot";
    $("pickFile").hidden = mode === "counting";
    $("noPhoto").hidden = mode === "counting" || mode === "shot";
  }

  function openSelfie() {
    stopCamera();
    $("camNote").textContent = "";
    $("selfieText").textContent = state.cover
      ? "Сделаем кадр ещё раз — заголовки останутся прежними."
      : "Нужно одно селфи. Зачем — сейчас увидишь.";
    setFrame("idle");
    show("selfie");
  }

  async function startCamera() {
    const note = $("camNote");
    note.textContent = "";
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      note.textContent = "Камера в этом браузере недоступна. Выбери фото из галереи — так тоже получится.";
      return;
    }
    $("camOn").disabled = true;
    try {
      // Просим кадр 4:3 — это весь сенсор камеры. Режим 16:9 на телефонах обрезает
      // сенсор по бокам, и лицо получается заметно крупнее. resizeMode: "none" не даёт
      // браузеру вырезать нужный размер из более узкого режима.
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: "user", width: { ideal: 1440 }, height: { ideal: 1080 }, resizeMode: "none" },
      });
      video.srcObject = stream;
      await video.play().catch(() => {});
      live.classList.remove("is-ready");
      setFrame("live");
      if (!previewOn) {
        previewOn = true;
        requestAnimationFrame(previewLoop);
      }
    } catch (error) {
      note.textContent = error && (error.name === "NotAllowedError" || error.name === "SecurityError")
        ? "Нет доступа к камере. Разреши его в настройках браузера или выбери фото из галереи."
        : "Камера не включилась. Выбери фото из галереи — так тоже получится.";
    } finally {
      $("camOn").disabled = false;
    }
  }

  function stopCamera() {
    if (stream) stream.getTracks().forEach((track) => track.stop());
    stream = null;
    video.srcObject = null;
  }

  // ---------- как кадр ложится на обложку ----------
  // Если просто растянуть кадр на всю обложку, лицо выходит слишком крупным, а часть
  // кадра срезается. Поэтому кадр ставится «с отъездом»: он виден целиком (или почти),
  // а поля, которых в нём нет, заполняются его же размытым продолжением с мягкой границей.
  const FACE_Y = 0.405; // центр лица по высоте обложки — там же, где овал-подсказка
  const autoZoom = (sw, sh) => (sw >= sh ? 0.75 : 0.86); // горизонтальному кадру нужен отъезд побольше
  const blurA = document.createElement("canvas");
  const blurB = document.createElement("canvas");
  const sharp = document.createElement("canvas");
  blurA.width = 160; blurA.height = 225;
  blurB.width = 32; blurB.height = 45;

  function composePhoto(ctx, source, sw, sh, { mirror = false, zoom = autoZoom(sw, sh) } = {}) {
    const cw = ctx.canvas.width;
    const ch = ctx.canvas.height;
    const fill = Math.max(cw / sw, ch / sh); // масштаб «заполнить всё», от него и отъезжаем
    const fx = (cw - sw * fill) / 2;
    const fy = (ch - sh * fill) * 0.4;
    const dw = sw * fill * zoom;
    const dh = sh * fill * zoom;
    const dx = cw / 2 - (cw / 2 - fx) * zoom;
    const dy = ch * FACE_Y - (ch * FACE_Y - fy) * zoom;
    const flip = (c) => { if (mirror) { c.translate(cw, 0); c.scale(-1, 1); } };

    // Размытый фон. Поля вокруг кадра заполняем его зеркальными отражениями — так
    // картинка продолжается за край без «двойников», — а потом размываем: уменьшаем
    // в два приёма и растягиваем обратно.
    const a = blurA.getContext("2d");
    const b = blurB.getContext("2d");
    const k = blurA.width / cw;
    const X = dx * k, Y = dy * k, Wd = dw * k, Hd = dh * k;
    a.setTransform(1, 0, 0, 1, 0, 0);
    a.drawImage(source, 0, 0, sw, sh, fx * k, fy * k, sw * fill * k, sh * fill * k);
    const cols = X > 0.1 ? [-1, 0, 1] : [0];
    const rows = [Y > 0.1 ? -1 : 0, 0, Y + Hd < blurA.height - 0.1 ? 1 : 0].filter((v, i, list) => list.indexOf(v) === i);
    for (const i of cols) {
      for (const j of rows) {
        a.setTransform(i ? -1 : 1, 0, 0, j ? -1 : 1, i < 0 ? 2 * X : i > 0 ? 2 * (X + Wd) : 0, j < 0 ? 2 * Y : j > 0 ? 2 * (Y + Hd) : 0);
        a.drawImage(source, 0, 0, sw, sh, X, Y, Wd, Hd);
      }
    }
    a.setTransform(1, 0, 0, 1, 0, 0);
    b.drawImage(blurA, 0, 0, blurB.width, blurB.height);
    a.drawImage(blurB, 0, 0, blurA.width, blurA.height);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    flip(ctx);
    ctx.drawImage(blurA, 0, 0, cw, ch);
    ctx.restore();

    // Резкий кадр с растушёванными краями — там, где у него есть поля.
    if (sharp.width !== cw || sharp.height !== ch) { sharp.width = cw; sharp.height = ch; }
    const l = sharp.getContext("2d");
    l.globalCompositeOperation = "source-over";
    l.clearRect(0, 0, cw, ch);
    l.save();
    flip(l);
    l.drawImage(source, 0, 0, sw, sh, dx, dy, dw, dh);
    l.restore();
    const feather = cw * 0.07;
    const clear = "rgba(0, 0, 0, 0)";
    l.globalCompositeOperation = "destination-in";
    if (dx > 0.5) {
      const t = Math.min(0.45, feather / dw);
      const g = l.createLinearGradient(dx, 0, dx + dw, 0);
      g.addColorStop(0, clear); g.addColorStop(t, "#000"); g.addColorStop(1 - t, "#000"); g.addColorStop(1, clear);
      l.fillStyle = g;
      l.fillRect(0, 0, cw, ch);
    }
    const topInside = dy > 0.5;
    const bottomInside = dy + dh < ch - 0.5;
    if (topInside || bottomInside) {
      const t = Math.min(0.45, feather / dh);
      const g = l.createLinearGradient(0, dy, 0, dy + dh);
      g.addColorStop(0, topInside ? clear : "#000"); g.addColorStop(t, "#000");
      g.addColorStop(1 - t, "#000"); g.addColorStop(1, bottomInside ? clear : "#000");
      l.fillStyle = g;
      l.fillRect(0, 0, cw, ch);
    }
    l.globalCompositeOperation = "source-over";
    ctx.drawImage(sharp, 0, 0);
  }

  // Исходный кадр храним отдельно, чтобы можно было менять масштаб уже после съёмки.
  const raw = document.createElement("canvas");
  const zoomInput = $("zoom");
  let rawMirror = false;

  function setRaw(source, sw, sh, mirror) {
    const k = Math.min(1, 2048 / Math.max(sw, sh));
    raw.width = Math.max(1, Math.round(sw * k));
    raw.height = Math.max(1, Math.round(sh * k));
    raw.getContext("2d").drawImage(source, 0, 0, sw, sh, 0, 0, raw.width, raw.height);
    rawMirror = mirror;
    zoomInput.value = String(Math.round(autoZoom(sw, sh) * 100));
    recompose();
  }

  function recompose() {
    if (!raw.width) return;
    composePhoto(shot.getContext("2d"), raw, raw.width, raw.height, { mirror: rawMirror, zoom: Number(zoomInput.value) / 100 });
  }

  // Живой предпросмотр рисуется той же функцией, что и обложка: что видно — то и получится.
  const live = $("live");
  let previewOn = false;

  function previewLoop() {
    const mode = frameEl.dataset.state;
    if (mode !== "live" && mode !== "counting") { previewOn = false; return; }
    if (video.videoWidth) {
      try {
        composePhoto(live.getContext("2d"), video, video.videoWidth, video.videoHeight, { mirror: true });
        live.classList.add("is-ready");
      } catch {
        live.classList.remove("is-ready"); // под холстом остаётся обычное видео
        previewOn = false;
        return;
      }
    }
    requestAnimationFrame(previewLoop);
  }

  async function snap() {
    if (frameEl.dataset.state !== "live") return;
    setFrame("counting");
    const counter = $("countdown");
    for (const n of [3, 2, 1]) {
      counter.textContent = String(n);
      counter.classList.remove("tick");
      void counter.offsetWidth;
      counter.classList.add("tick");
      await wait(reducedMotion ? 500 : 850);
    }
    counter.textContent = "";
    if (!stream || !video.videoWidth) { setFrame("idle"); return; }
    setRaw(video, video.videoWidth, video.videoHeight, true);
    const flash = $("flash");
    flash.classList.remove("go");
    void flash.offsetWidth;
    flash.classList.add("go");
    stopCamera();
    setFrame("shot");
  }

  async function loadFile(file) {
    if (!file) return;
    try {
      let source, sw, sh;
      if ("createImageBitmap" in window) {
        try {
          source = await createImageBitmap(file, { imageOrientation: "from-image" });
          sw = source.width;
          sh = source.height;
        } catch { source = null; }
      }
      if (!source) {
        source = await new Promise((resolve, reject) => {
          const img = new Image();
          const url = URL.createObjectURL(file);
          img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
          img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("image")); };
          img.src = url;
        });
        sw = source.naturalWidth;
        sh = source.naturalHeight;
      }
      stopCamera();
      setRaw(source, sw, sh, false);
      setFrame("shot");
    } catch {
      $("camNote").textContent = "Не получилось открыть это фото. Попробуй другое.";
      setFrame("idle");
    }
  }

  function acceptShot() {
    const copy = document.createElement("canvas");
    copy.width = W;
    copy.height = H;
    copy.getContext("2d").drawImage(shot, 0, 0);
    state.photo = copy;
    produceCover();
  }

  // ======================================================================
  // Тексты обложки: сервер (Claude) или встроенные шаблоны
  // ======================================================================
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const tidy = (value) => String(value || "").replace(/\s+/g, " ").trim().replace(/^[«"“„']+|[»"”'.!?,;:…\s]+$/g, "");
  const lowerFirst = (s) => (s ? s[0].toLowerCase() + s.slice(1) : s);
  const upperFirst = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
  // Слишком длинный ответ обрезаем по границе слова и не оставляем в конце предлог или союз.
  const shorten = (s, max = 56) => {
    if (s.length <= max) return s;
    const tail = /[\s,;:—-]+$/;
    return s.slice(0, max + 1).replace(/\s+\S*$/, "").replace(tail, "")
      .replace(/\s+(и|а|но|или|что|как|где|в|во|на|с|со|к|ко|по|за|из|у|о|об|от|до|для)$/i, "").replace(tail, "");
  };

  function localCover(answers) {
    const a = (id) => shorten(tidy(answers[id]));
    const daughter = a("daughter"), son = a("son"), brave = a("brave"), thanks = a("thanks");
    const advice = a("advice"), travel = a("travel"), learn = a("learn"), become = a("become"), dream = a("dream");

    const pride = [
      { kicker: "Эксклюзив", text: daughter
        ? pick([`Её дочь — ${lowerFirst(daughter)}. Угадайте, в кого`, `Дочь: ${lowerFirst(daughter)}. Мамина школа`])
        : "Вырастила дочь, которой гордится. И есть чем" },
      { kicker: "Доказано", text: son
        ? pick([`Её сын — ${lowerFirst(son)}. Чьё воспитание? Её`, `Сын: ${lowerFirst(son)}. Мамина работа`])
        : "Вырастила сына, на которого можно положиться" },
      { kicker: "Храбрость", text: brave
        ? pick([`${upperFirst(brave)}: было страшно, но она решилась`, `Не испугалась: ${lowerFirst(brave)}. Вот это характер`])
        : "Боится только одного — за своих детей" },
      { kicker: "Доброта", text: thanks
        ? (/^за\s/i.test(thanks)
          ? pick([`Ей говорят «спасибо» ${lowerFirst(thanks)}. Каждый день`, `«Спасибо» ${lowerFirst(thanks)} — и это только начало списка`])
          : `Ей говорят «спасибо» не зря: ${lowerFirst(thanks)}`)
        : "Помогает раньше, чем успеют попросить" },
    ];

    const dreams = [];
    if (dream) dreams.push({ kicker: "Сенсация", text: pick([`«${upperFirst(dream)}» — уже не мечта, а план`, `Мечта «${lowerFirst(dream)}» вышла на финишную прямую`]) });
    if (travel) dreams.push({ kicker: "Скоро", text: /^(в|во|на|к|ко|за)\s/i.test(travel)
      ? pick([`Яна едет ${lowerFirst(travel)}. Билеты — дело техники`, `Чемодан собран: Яна летит ${lowerFirst(travel)}`])
      : `Маршрут мечты: ${travel}. Чемодан уже ждёт` });
    if (learn) dreams.push({ kicker: "Анонс", text: /(ть|ться|чь)$/i.test(learn.split(" ")[0])
      ? pick([`Яна учится ${lowerFirst(learn)}. Следите внимательно`, `Скоро: Яна умеет ${lowerFirst(learn)}. Проверим через год`])
      : `В планах — ${lowerFirst(learn)}. Первый урок уже скоро` });
    if (become) dreams.push({ kicker: "Прогноз", text: splitParts(become).every((word) => /(ее|ей|ше|че|же)$/i.test(word))
      ? `Через год Яна станет ${lowerFirst(become)}. Хотя куда уж`
      : `План на год: ${lowerFirst(become)}. Уже выполняется` });
    const spare = [
      { kicker: "Сенсация", text: "Все мечты Яны сбываются. Следите внимательно" },
      { kicker: "Скоро", text: "Отпуск, о котором она молчит, уже в календаре" },
      { kicker: "Прогноз", text: "Следующий год — её. Астрологи согласны" },
    ];
    while (dreams.length < 3) dreams.push(spare[dreams.length]);

    return {
      source: "local",
      hero: "Мудрая. Храбрая. Добрая.",
      hero_sub: advice ? `Её главный совет: «${lowerFirst(advice)}»` : "Мама, которой гордятся дочь и сын",
      pride,
      sensations: dreams.slice(0, 3),
      sticker: pick(["Мама года", "Лучшая мама", "Мама №1"]),
      letter: "",
    };
  }

  function mergeCover(remote, answers) {
    const base = localCover(answers);
    const lines = (list, fallback, count) => {
      const good = Array.isArray(list) ? list.filter((item) => item && typeof item.text === "string" && item.text.trim()) : [];
      return [...good, ...fallback.slice(good.length)].slice(0, count)
        .map((item) => ({ kicker: String(item.kicker || "").trim(), text: String(item.text).trim() }));
    };
    return {
      source: "claude",
      hero: (remote.hero || "").trim() || base.hero,
      hero_sub: (remote.hero_sub || "").trim() || base.hero_sub,
      pride: lines(remote.pride, base.pride, 4),
      sensations: lines(remote.sensations, base.sensations, 3),
      sticker: (remote.sticker || "").trim() || base.sticker,
      letter: (remote.letter || "").trim(),
    };
  }

  async function fetchCover(answers) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45000);
    try {
      const response = await fetch("/api/cover", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ answers }),
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`http ${response.status}`);
      const data = await response.json();
      if (!data || !data.ok || !data.cover) throw new Error("empty");
      return mergeCover(data.cover, answers);
    } catch {
      return localCover(answers); // сервер недоступен или не настроен — обложка всё равно будет
    } finally {
      clearTimeout(timer);
    }
  }

  // ======================================================================
  // Отрисовка обложки на canvas
  // ======================================================================
  const INK = "24, 8, 18";
  const SUN = "#F7C548";
  const font = {
    serif: (weight, px) => `${weight} ${px}px "Playfair Display", Georgia, serif`,
    serifItalic: (weight, px) => `italic ${weight} ${px}px "Playfair Display", Georgia, serif`,
    cond: (weight, px) => `${weight} ${px}px "Oswald", "Arial Narrow", sans-serif`,
    hand: (px) => `700 ${px}px "Caveat", cursive`,
  };

  function ensureFonts() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    const sample = "Яна Aa 1 «» —";
    const specs = [font.serif(900, 80), font.serifItalic(600, 40), font.cond(600, 40), font.cond(400, 30), font.hand(40)];
    return Promise.race([
      Promise.all(specs.map((spec) => document.fonts.load(spec, sample).catch(() => {}))),
      wait(4000),
    ]);
  }

  function shadow(ctx, blur = 16, alpha = 0.6) {
    ctx.shadowColor = `rgba(${INK}, ${alpha})`;
    ctx.shadowBlur = blur;
    ctx.shadowOffsetY = 2;
  }
  function noShadow(ctx) {
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
  }

  function spacedWidth(ctx, text, spacing) {
    let width = 0;
    for (const ch of text) width += ctx.measureText(ch).width + spacing;
    return width - spacing;
  }
  function fillSpaced(ctx, text, x, y, spacing, align = "left") {
    const total = spacedWidth(ctx, text, spacing);
    let cx = align === "center" ? x - total / 2 : align === "right" ? x - total : x;
    ctx.textAlign = "left";
    for (const ch of text) {
      ctx.fillText(ch, cx, y);
      cx += ctx.measureText(ch).width + spacing;
    }
  }

  function wrapText(ctx, text, maxW, indent = 0) {
    const words = text.split(/\s+/).filter(Boolean);
    const lines = [];
    let line = "";
    let overflow = false;
    for (const word of words) {
      const limit = maxW - (lines.length === 0 ? indent : 0);
      const candidate = line ? `${line} ${word}` : word;
      if (ctx.measureText(candidate).width <= limit) {
        line = candidate;
      } else if (!line) {
        if (lines.length === 0 && indent && ctx.measureText(word).width <= maxW) {
          lines.push(""); // рубрика заняла первую строку целиком
          line = word;
        } else {
          overflow = true;
          line = word;
        }
      } else {
        lines.push(line);
        line = word;
        if (ctx.measureText(word).width > maxW) overflow = true;
      }
    }
    if (line) lines.push(line);
    return { lines, overflow };
  }

  // Подбираем самый крупный кегль, при котором текст помещается в блок.
  function fitText(ctx, text, fontOf, { maxW, max, min, maxLines = 9, maxH = Infinity, lh = 1.1, indent = 0 }) {
    let size = max;
    let result = null;
    let truncated = false;
    for (; size >= min; size -= 2) {
      ctx.font = fontOf(size);
      result = wrapText(ctx, text, maxW, indent);
      if (!result.overflow && result.lines.length <= maxLines && result.lines.length * size * lh <= maxH) break;
    }
    if (size < min) {
      size = min;
      ctx.font = fontOf(size);
      result = wrapText(ctx, text, maxW, indent);
      const allowed = Math.max(1, Math.min(maxLines, Math.floor(maxH / (size * lh)) || 1));
      if (result.lines.length > allowed) {
        truncated = true;
        result.lines = result.lines.slice(0, allowed);
        let tail = result.lines[allowed - 1];
        while (tail && ctx.measureText(`${tail}…`).width > maxW) tail = tail.slice(0, -1);
        result.lines[allowed - 1] = `${tail.replace(/[\s,.;:—-]+$/, "")}…`;
      }
    }
    return { size, lines: result.lines, truncated, step: size * lh, height: result.lines.length * size * lh };
  }

  function drawLines(ctx, fit, fontOf, x, y, align, color) {
    ctx.font = fontOf(fit.size);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = "alphabetic";
    let baseline = y + fit.size * 0.84;
    for (const line of fit.lines) {
      if (line) ctx.fillText(line, x, baseline);
      baseline += fit.step;
    }
    return y + fit.height;
  }

  function gradient(ctx, x0, y0, x1, y1, stops) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    for (const [offset, alpha] of stops) g.addColorStop(offset, `rgba(${INK}, ${alpha})`);
    return g;
  }

  // Если фото нет — рисуем большой букет.
  function drawPlaceholder(ctx) {
    const bg = ctx.createLinearGradient(0, 0, W * 0.5, H);
    bg.addColorStop(0, "#F3A1B5");
    bg.addColorStop(0.5, "#C2396C");
    bg.addColorStop(1, "#4A1030");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    const glow = ctx.createRadialGradient(W / 2, 640, 40, W / 2, 640, 620);
    glow.addColorStop(0, "rgba(255, 236, 224, 0.75)");
    glow.addColorStop(1, "rgba(255, 236, 224, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    let seed = 7;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    ctx.save();
    ctx.lineCap = "round";
    ctx.strokeStyle = "#3F7A4C";
    ctx.lineWidth = 9;
    for (let i = 0; i < 9; i++) {
      ctx.beginPath();
      ctx.moveTo(W / 2 + (i - 4) * 12, 1130);
      ctx.quadraticCurveTo(W / 2 + (i - 4) * 30, 900, W / 2 + (i - 4) * 62, 700);
      ctx.stroke();
    }
    ctx.fillStyle = "#4E8B5A";
    for (let i = 0; i < 8; i++) {
      const side = i % 2 ? 1 : -1;
      ctx.save();
      ctx.translate(W / 2 + side * (150 + random() * 90), 800 + random() * 160);
      ctx.rotate(side * (0.5 + random() * 0.5));
      ctx.beginPath();
      ctx.ellipse(0, 0, 34, 92, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    for (let i = 0; i < 26; i++) {
      const angle = i * 2.39996;
      const radius = 34 * Math.sqrt(i) * 1.55;
      const x = W / 2 + Math.cos(angle) * radius * 1.05;
      const y = 630 + Math.sin(angle) * radius * 0.92;
      const r = 78 - i * 1.1 + random() * 14;
      drawFlower(ctx, x, y, r, FLOWER_COLORS[i % FLOWER_COLORS.length], 5 + (i % 3), random() * 6);
    }
    ctx.restore();
  }

  function drawSticker(ctx, cx, cy, r, text) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(0.2);
    shadow(ctx, 22, 0.5);
    ctx.beginPath();
    const points = 22;
    for (let i = 0; i < points * 2; i++) {
      const radius = i % 2 ? r * 0.9 : r;
      const angle = (i / (points * 2)) * Math.PI * 2;
      ctx[i ? "lineTo" : "moveTo"](Math.cos(angle) * radius, Math.sin(angle) * radius);
    }
    ctx.closePath();
    ctx.fillStyle = SUN;
    ctx.fill();
    noShadow(ctx);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.76, 0, Math.PI * 2);
    ctx.setLineDash([5, 8]);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "rgba(43, 18, 32, 0.6)";
    ctx.stroke();
    ctx.setLineDash([]);
    const fit = fitText(ctx, text.toUpperCase(), (px) => font.cond(700, px), { maxW: r * 1.22, max: 46, min: 20, maxLines: 3, lh: 1.04 });
    drawLines(ctx, fit, (px) => font.cond(700, px), 0, -fit.height / 2 - fit.size * 0.03, "center", "#2B1220");
    ctx.restore();
  }

  function drawBarcode(ctx, x, y, w, h) {
    const pattern = [3, 1, 2, 1, 1, 3, 1, 2, 2, 1, 3, 1, 1, 2, 1, 3, 2, 1, 1, 2, 3, 1, 2, 1, 1, 3, 1, 2, 3];
    const unit = (w - 20) / pattern.reduce((sum, n) => sum + n, 0);
    ctx.fillStyle = "#FFFDF9";
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = "#2B1220";
    let cx = x + 10;
    pattern.forEach((n, i) => {
      if (i % 2 === 0) ctx.fillRect(cx, y + 8, n * unit, h - 16);
      cx += n * unit;
    });
  }

  function renderCover(photo, cover) {
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    const M = 52; // поля

    // --- фото и тонировка ---
    if (photo) ctx.drawImage(photo, 0, 0, W, H);
    else drawPlaceholder(ctx);
    ctx.globalCompositeOperation = "soft-light";
    ctx.fillStyle = "rgba(255, 176, 150, 0.24)";
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = gradient(ctx, 0, 0, 0, 470, [[0, 0.66], [0.55, 0.3], [1, 0]]);
    ctx.fillRect(0, 0, W, 470);
    ctx.fillStyle = gradient(ctx, 0, 0, 360, 0, [[0, 0.5], [1, 0]]);
    ctx.fillRect(0, 0, 360, H);
    ctx.fillStyle = gradient(ctx, W, 0, W - 360, 0, [[0, 0.5], [1, 0]]);
    ctx.fillRect(W - 360, 0, 360, H);
    ctx.fillStyle = gradient(ctx, 0, 760, 0, H, [[0, 0], [0.3, 0.55], [0.62, 0.9], [1, 0.97]]);
    ctx.fillRect(0, 760, W, H - 760);

    // --- верхняя строка и название ---
    shadow(ctx, 10, 0.55);
    ctx.fillStyle = "#FFFFFF";
    ctx.textBaseline = "alphabetic";
    ctx.font = font.cond(500, 23);
    fillSpaced(ctx, CONFIG.issueLeft, M, 64, 5, "left");
    fillSpaced(ctx, CONFIG.issueRight, W - M, 64, 5, "right");
    ctx.fillRect(M, 82, W - M * 2, 2);

    ctx.font = font.serif(900, 100);
    const mastWidth100 = spacedWidth(ctx, CONFIG.masthead, 5);
    const mastSize = Math.min(336, (100 * (W - M * 2 - 24)) / mastWidth100);
    const mastBase = 104 + mastSize * 0.72;
    ctx.font = font.serif(900, mastSize);
    shadow(ctx, 26, 0.45);
    ctx.fillStyle = "#FFF8F1";
    fillSpaced(ctx, CONFIG.masthead, W / 2, mastBase, mastSize * 0.05, "center");
    shadow(ctx, 10, 0.7);
    ctx.font = font.serifItalic(500, 31);
    ctx.textAlign = "center";
    ctx.fillStyle = "#FFFFFF";
    ctx.fillText(CONFIG.tagline, W / 2, mastBase + 50);

    // --- нижний блок: считаем снизу вверх, при нехватке места ужимаем ---
    const rowW = W - M * 2;
    const STICKER_R = 96;
    // Правый нижний угол занят букетом из игры: строки анонсов и подвал его обходят.
    const BOUQUET = { x: W - 150, rimY: H - 152, scale: 1.36 };
    const bouquetLeft = BOUQUET.x - 122;
    const besideBouquet = bouquetLeft - 14 - M;
    const plan = (scale) => {
      const s = (n) => Math.round(n * scale);
      const heroText = cover.hero.toUpperCase();
      const heroFont = (px) => font.serif(900, px);
      const heroW = rowW - STICKER_R * 2 - 26;
      let hero = fitText(ctx, heroText, heroFont, { maxW: heroW, max: s(100), min: s(52), maxLines: 2, lh: 1.03 });
      // Слишком длинный заголовок лучше набрать мельче в три строки, чем обрезать.
      if (hero.truncated) hero = fitText(ctx, heroText, heroFont, { maxW: heroW, max: s(62), min: s(40), maxLines: 3, lh: 1.05 });
      const sub = cover.hero_sub
        ? fitText(ctx, cover.hero_sub, (px) => font.cond(400, px), { maxW: rowW, max: s(36), min: s(24), maxLines: 2, lh: 1.2 })
        : null;
      ctx.font = font.cond(700, s(24));
      const rows = cover.sensations.map((item) => {
        const kicker = (item.kicker || "Сенсация").toUpperCase();
        ctx.font = font.cond(700, s(24));
        const kickerW = spacedWidth(ctx, kicker, 3) + 18;
        // Сначала пробуем уместить в одну строку, уменьшая кегль, и только потом переносим.
        const rowFont = (px) => font.cond(400, px);
        let fit = fitText(ctx, item.text, rowFont, { maxW: besideBouquet, max: s(33), min: s(27), maxLines: 1, lh: 1.22, indent: kickerW });
        if (fit.truncated) fit = fitText(ctx, item.text, rowFont, { maxW: besideBouquet, max: s(30), min: s(24), maxLines: 2, lh: 1.22, indent: kickerW });
        return { kicker, kickerW, fit };
      });
      const rowGap = s(16);
      const rowsH = rows.reduce((sum, row) => sum + row.fit.height + rowGap, 0);
      const footerH = 112;
      const labelH = s(46);
      const height = hero.height + (sub ? sub.height + s(14) : 0) + s(26) + labelH + rowsH + footerH;
      return { s, hero, sub, rows, rowGap, labelH, top: H - height };
    };
    let layout = plan(1);
    for (const scale of [0.92, 0.85, 0.78]) {
      if (layout.top >= 958) break;
      layout = plan(scale);
    }
    const { s } = layout;

    // --- боковые колонки: то, чем можно гордиться ---
    const colW = 262;
    const sideItem = (item, x, y, align, style, maxH) => {
      const kicker = (item.kicker || "").toUpperCase();
      shadow(ctx, 12, 0.75);
      ctx.fillStyle = SUN;
      ctx.fillRect(align === "left" ? x : x - 44, y, 44, 5);
      let top = y + 20;
      if (kicker) {
        let kickerSize = 22;
        ctx.font = font.cond(700, kickerSize);
        while (kickerSize > 15 && spacedWidth(ctx, kicker, 3) > colW) {
          kickerSize -= 1;
          ctx.font = font.cond(700, kickerSize);
        }
        fillSpaced(ctx, kicker, x, top + 20, 3, align);
        top += 34;
      }
      const isSerif = style === "serif";
      const fontOf = isSerif ? (px) => font.serifItalic(700, px) : (px) => font.cond(600, px);
      const text = isSerif ? item.text : item.text.toUpperCase();
      const fit = fitText(ctx, text, fontOf, { maxW: colW, max: isSerif ? 38 : 40, min: 20, maxH: maxH - (top - y), lh: isSerif ? 1.14 : 1.12 });
      return drawLines(ctx, fit, fontOf, x, top, align, "#FFFFFF");
    };

    // Наклейка стоит справа от главного заголовка; если заголовок в одну строку,
    // она приподнимается над ним, а правая колонка заканчивается раньше.
    const heroBottom = layout.top + layout.hero.height;
    const stickerY = layout.hero.height >= STICKER_R * 2 - 24 ? layout.top + layout.hero.height / 2 : heroBottom - STICKER_R + 6;
    const sideTop = Math.max(450, mastBase + 96);
    const sideBottom = layout.top - 26;
    const leftItems = cover.pride.slice(0, 2);
    const rightItems = cover.pride.slice(2, 4);
    const gap = 40;
    let y = sideTop;
    leftItems.forEach((item, i) => {
      const room = (sideBottom - sideTop - gap) / leftItems.length;
      y = sideItem(item, M, y, "left", i === 0 ? "cond" : "serif", room) + gap;
    });
    const rightTop = sideTop + 30;
    const rightBottom = Math.min(sideBottom, stickerY - STICKER_R - 24);
    y = rightTop;
    rightItems.forEach((item, i) => {
      const room = (rightBottom - rightTop - gap) / rightItems.length;
      y = sideItem(item, W - M, y, "right", i === 0 ? "serif" : "cond", room) + gap;
    });
    noShadow(ctx);
    drawSticker(ctx, W - M - STICKER_R, stickerY, STICKER_R, cover.sticker || "Мама года");

    // --- главный заголовок ---
    shadow(ctx, 18, 0.7);
    y = drawLines(ctx, layout.hero, (px) => font.serif(900, px), M, layout.top, "left", "#FFFFFF");
    if (layout.sub) y = drawLines(ctx, layout.sub, (px) => font.cond(400, px), M, y + s(14), "left", "#FFE9D6");
    noShadow(ctx);

    // --- сенсации ---
    y += s(26);
    ctx.fillStyle = SUN;
    ctx.font = font.cond(600, s(21));
    const label = "СЛЕДИТЕ ВНИМАТЕЛЬНО";
    fillSpaced(ctx, label, M, y + s(22), 5, "left");
    const labelW = spacedWidth(ctx, label, 5);
    ctx.fillStyle = "rgba(255, 255, 255, 0.4)";
    ctx.fillRect(M + labelW + 18, y + s(13), besideBouquet - labelW - 18, 2);
    y += layout.labelH;
    for (const row of layout.rows) {
      ctx.fillStyle = SUN;
      ctx.font = font.cond(700, s(24));
      fillSpaced(ctx, row.kicker, M, y + row.fit.size * 0.84, 3, "left");
      const fontOf = (px) => font.cond(400, px);
      ctx.font = fontOf(row.fit.size);
      ctx.fillStyle = "#FFFFFF";
      ctx.textAlign = "left";
      let baseline = y + row.fit.size * 0.84;
      row.fit.lines.forEach((line, i) => {
        if (line) ctx.fillText(line, M + (i === 0 ? row.kickerW : 0), baseline);
        baseline += row.fit.step;
      });
      y += row.fit.height + layout.rowGap;
    }

    // --- подвал: подпись, «штрихкод» и букет из игры ---
    ctx.fillStyle = "rgba(255, 255, 255, 0.4)";
    ctx.fillRect(M, H - 108, besideBouquet, 2);
    const barcodeX = bouquetLeft - 14 - 150;
    drawBarcode(ctx, barcodeX, H - 92, 150, 56);
    ctx.font = font.cond(500, 17);
    ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
    const priceLeft = barcodeX - 16 - Math.max(spacedWidth(ctx, "ЦЕНА: БЕСЦЕННО", 3), spacedWidth(ctx, "ТИРАЖ: 1 ЭКЗ.", 3));
    fillSpaced(ctx, "ЦЕНА: БЕСЦЕННО", barcodeX - 16, H - 46, 3, "right");
    fillSpaced(ctx, "ТИРАЖ: 1 ЭКЗ.", barcodeX - 16, H - 72, 3, "right");
    // подпись ужимаем, если она не помещается слева от ценника
    let signSize = 50;
    ctx.font = font.hand(signSize);
    while (signSize > 34 && M + ctx.measureText(CONFIG.signature).width > priceLeft - 22) {
      signSize -= 2;
      ctx.font = font.hand(signSize);
    }
    ctx.fillStyle = "#FFFFFF";
    ctx.textAlign = "left";
    ctx.fillText(CONFIG.signature, M, H - 44);

    // мягкая подсветка за букетом и тень под вазой, чтобы он не терялся на тёмном
    const glow = ctx.createRadialGradient(BOUQUET.x, BOUQUET.rimY - 40, 10, BOUQUET.x, BOUQUET.rimY - 40, 200);
    glow.addColorStop(0, "rgba(255, 214, 190, 0.2)");
    glow.addColorStop(1, "rgba(255, 214, 190, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(BOUQUET.x - 200, BOUQUET.rimY - 230, 400, 400);
    ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
    ctx.beginPath();
    ctx.ellipse(BOUQUET.x, BOUQUET.rimY + 90 * BOUQUET.scale, 66, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    drawBouquet(ctx, BOUQUET.x, BOUQUET.rimY, bouquetFlowers(), { scale: BOUQUET.scale, lift: 6 });
    return canvas;
  }

  // ======================================================================
  // Сборка обложки и финальный экран
  // ======================================================================
  let loadingTimer = 0;

  function startLoadingLines() {
    let index = 0;
    $("loadingLine").textContent = LOADING_LINES[0];
    clearInterval(loadingTimer);
    loadingTimer = setInterval(() => {
      index = (index + 1) % LOADING_LINES.length;
      $("loadingLine").textContent = LOADING_LINES[index];
    }, 2200);
  }

  async function produceCover() {
    show("loading");
    startLoadingLines();
    const needTexts = !state.cover;
    const [cover] = await Promise.all([
      needTexts ? fetchCover(state.answers) : Promise.resolve(state.cover),
      wait(needTexts ? 2600 : 900),
      ensureFonts(),
    ]);
    state.cover = cover;
    clearInterval(loadingTimer);

    const canvas = renderCover(state.photo, cover);
    $("coverImg").src = canvas.toDataURL("image/jpeg", 0.92);
    state.blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
    fillLetter();
    $("shareBtn").hidden = isIOS() || !canShareFile();
    $("reroll").hidden = state.rerolls >= 3;
    show("cover");
    celebrate();
  }

  function fillLetter() {
    const a = (id) => tidy(state.answers[id]);
    const kids = [a("daughter"), a("son")].filter(Boolean).join(" · ");
    const dreams = [a("travel"), a("learn"), a("become"), a("dream")].filter(Boolean).join(" · ");
    const items = [
      { q: "«За что тебе говорят спасибо?»", a: a("thanks"), m: "Это было про то, что ты <em>добрая</em>." },
      { q: "«На что было страшно решиться?»", a: a("brave"), m: "А это — про то, что ты <em>храбрая</em>." },
      { q: "«Совет себе двадцатилетней»", a: a("advice"), m: "Это про то, что ты <em>мудрая</em>." },
      { q: "«Дочка и сын тремя словами»", a: kids, m: "А это твоя работа. Мы такие, потому что <em>ты такая</em>." },
      { q: "Куда уехать, чему научиться, какой стать, о чём мечтаешь", a: dreams, m: "Это уже в номере. А что напечатано — <em>то сбывается</em>." },
    ];
    const list = $("reveal");
    list.textContent = "";
    for (const item of items) {
      const li = document.createElement("li");
      const q = document.createElement("span");
      q.className = "q";
      q.textContent = item.q;
      const answer = document.createElement("span");
      answer.className = "a";
      answer.textContent = item.a;
      const meaning = document.createElement("span");
      meaning.className = "m";
      meaning.innerHTML = item.m; // только наш собственный текст
      li.append(q, answer, meaning);
      list.appendChild(li);
    }
    $("editorial").hidden = !state.cover.letter;
    $("editorialText").textContent = state.cover.letter || "";
    $("signature").textContent = CONFIG.signature;
    $("bouquetNote").hidden = state.bouquet.length === 0;
  }

  function isIOS() {
    return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  }
  function coverFile() {
    return state.blob ? new File([state.blob], CONFIG.fileName, { type: "image/jpeg" }) : null;
  }
  function canShareFile() {
    try {
      const file = coverFile();
      return Boolean(file && navigator.canShare && navigator.canShare({ files: [file] }));
    } catch {
      return false;
    }
  }
  async function shareCover() {
    try {
      await navigator.share({ files: [coverFile()], title: "Спецвыпуск ко Дню матери" });
      return true;
    } catch (error) {
      return Boolean(error && error.name === "AbortError"); // человек сам закрыл окно — это не ошибка
    }
  }
  function downloadCover() {
    if (!state.blob) return;
    const url = URL.createObjectURL(state.blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = CONFIG.fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  async function saveCover() {
    // На айфоне «Сохранить изображение» живёт в системном окне «Поделиться».
    if (isIOS() && canShareFile() && (await shareCover())) return;
    downloadCover();
  }

  // Лепестки на финальном экране
  function celebrate() {
    if (reducedMotion) return;
    const canvas = $("confetti");
    const ctx = canvas.getContext("2d");
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth, h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    canvas.classList.add("is-on");
    const bits = Array.from({ length: 46 }, (_, i) => ({
      x: Math.random() * w,
      y: -40 - Math.random() * h * 0.7,
      r: 9 + Math.random() * 12,
      vy: 150 + Math.random() * 190,
      drift: (Math.random() - 0.5) * 70,
      rot: Math.random() * 6,
      spin: (Math.random() - 0.5) * 4,
      color: FLOWER_COLORS[i % FLOWER_COLORS.length],
      petals: 5 + (i % 3),
    }));
    let last = performance.now();
    const started = last;
    const tick = (now) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      ctx.clearRect(0, 0, w, h);
      let alive = false;
      for (const b of bits) {
        b.y += b.vy * dt;
        b.x += b.drift * dt;
        b.rot += b.spin * dt;
        if (b.y < h + 40) {
          alive = true;
          drawFlower(ctx, b.x, b.y, b.r, b.color, b.petals, b.rot);
        }
      }
      if (alive && now - started < 7000) requestAnimationFrame(tick);
      else canvas.classList.remove("is-on");
    };
    requestAnimationFrame(tick);
  }

  // ======================================================================
  // Кнопки
  // ======================================================================
  $("startBtn").addEventListener("click", () => {
    show("game");
    game.start();
  });
  const leaveGame = () => {
    state.bouquet = game.flowers();
    game.stop();
    state.qIndex = 0;
    renderQuestion();
    show("question");
  };
  $("gameNext").addEventListener("click", leaveGame);
  $("gameSkip").addEventListener("click", leaveGame);

  input.addEventListener("input", syncQuestion);
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      nextQuestion();
    }
  });
  $("qNext").addEventListener("click", nextQuestion);
  $("qBack").addEventListener("click", prevQuestion);

  $("camOn").addEventListener("click", startCamera);
  $("snap").addEventListener("click", snap);
  $("retake").addEventListener("click", () => {
    setFrame("idle");
    startCamera();
  });
  $("shotOk").addEventListener("click", acceptShot);
  zoomInput.addEventListener("input", recompose);
  $("pickFile").addEventListener("click", () => $("fileInput").click());
  $("fileInput").addEventListener("change", (event) => {
    loadFile(event.target.files && event.target.files[0]);
    event.target.value = "";
  });
  $("noPhoto").addEventListener("click", () => {
    stopCamera();
    state.photo = null;
    produceCover();
  });

  $("saveBtn").addEventListener("click", saveCover);
  $("shareBtn").addEventListener("click", shareCover);
  $("reshoot").addEventListener("click", openSelfie);
  $("reroll").addEventListener("click", () => {
    state.rerolls += 1;
    state.cover = null;
    produceCover();
  });
  $("restart").addEventListener("click", () => {
    forget();
    window.location.reload();
  });
  window.addEventListener("pagehide", stopCamera);

  // ======================================================================
  // Запуск
  // ======================================================================
  ensureFonts();
  const resumeAt = restore();
  if (resumeAt === "question") {
    renderQuestion();
    show("question");
  } else if (resumeAt === "selfie") {
    openSelfie();
  }
})();
