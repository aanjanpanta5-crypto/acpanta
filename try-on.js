/*
 * ACPANTA virtual try-on
 * Adds a "Try it on me" button to every product card in `.grid > .group`.
 * The shopper answers 4 quick questions (fit, height/weight, build, fit preference),
 * sees an avatar wearing the item and gets a recommended size, then can add that
 * size straight to the existing cart via window.addToCart().
 */
(function () {
  "use strict";

  /* ---------- product settings (match by the card's <h3> name) ---------- */
  // type: top | coat | dress   color: garment colour used on the avatar
  const PRODUCTS = {
    "Relaxed Fit Trench Coat":      { type: "coat",  color: "#b89a74", sleeve: "long" },
    "Classic Leather Biker Jacket": { type: "top",   color: "#1c1c1c", sleeve: "long", zip: true },
    "Minimalist Knit Sweater":      { type: "top",   color: "#d8cfc0", sleeve: "long" },
    "Silk Slip Evening Dress":      { type: "dress", color: "#2a2a2a" },
  };
  const DEFAULT = { type: "top", color: "#444", sleeve: "long" };

  const SIZES = ["XS", "S", "M", "L", "XL", "XXL"];
  // Chest circumference (cm) each size fits best. Replace with your own size chart.
  const CHEST = { XS: 86, S: 92, M: 98, L: 104, XL: 110, XXL: 116 };

  /* ---------- state ---------- */
  const STORE_KEY = "acpanta_tryon_profile";
  let profile = { gender: null, height: 175, weight: 72, shape: null, fit: null };
  try { Object.assign(profile, JSON.parse(localStorage.getItem(STORE_KEY)) || {}); } catch (e) {}
  const saveProfile = () => { try { localStorage.setItem(STORE_KEY, JSON.stringify(profile)); } catch (e) {} };

  let product = null; // {id,name,price,img,cfg}
  let step = 0;       // 0-3 questions, 4 loading, 5 result
  let picked = null;
  let timer = null;

  /* ---------- styles ---------- */
  const css = `
  .to-btn{position:absolute;top:12px;right:12px;z-index:11;width:38px;height:38px;border-radius:50%;background:#2563eb;color:#fff;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 8px rgba(0,0,0,.25);border:0;cursor:pointer;transition:transform .15s}
  .to-btn:hover{transform:scale(1.08)}
  .to-link{margin-top:6px;font-size:13px;color:#2563eb;background:none;border:0;padding:0;cursor:pointer;display:inline-flex;gap:6px;align-items:center}
  .to-link:hover{text-decoration:underline}
  .to-scrim{position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:60;opacity:0;pointer-events:none;transition:opacity .25s}
  .to-scrim.open{opacity:1;pointer-events:auto}
  .to-sheet{position:fixed;left:50%;bottom:0;z-index:61;width:100%;max-width:440px;max-height:92vh;overflow-y:auto;background:#fff;color:#111;border-radius:16px 16px 0 0;padding:16px 18px 22px;transform:translate(-50%,105%);transition:transform .3s cubic-bezier(.2,.8,.2,1);font-family:inherit;font-size:14px}
  .to-sheet.open{transform:translate(-50%,0)}
  @media(min-width:768px){.to-sheet{top:50%;bottom:auto;border-radius:16px;transform:translate(-50%,-45%);opacity:0;pointer-events:none;transition:transform .25s,opacity .25s}.to-sheet.open{transform:translate(-50%,-50%);opacity:1;pointer-events:auto}}
  .to-sheet *{box-sizing:border-box}
  .to-sheet button{font:inherit;cursor:pointer;color:inherit}
  .to-top{display:grid;grid-template-columns:34px 1fr 34px;align-items:center;margin-bottom:10px}
  .to-top h3{text-align:center;font-weight:700;font-size:15px;margin:0}
  .to-icon{width:34px;height:34px;border-radius:50%;border:0;background:none;display:flex;align-items:center;justify-content:center}
  .to-icon:hover{background:#f3f4f6}
  .to-steps{display:flex;align-items:center;justify-content:center;margin:4px 0 14px}
  .to-steps i{width:22px;height:22px;border-radius:50%;border:1px solid #d1d5db;font-style:normal;font-size:11px;display:flex;align-items:center;justify-content:center;color:#9ca3af;background:#fff}
  .to-steps i.on{background:#111;border-color:#111;color:#fff}
  .to-steps s{width:24px;height:1px;background:#e5e7eb}
  .to-steps s.on{background:#111}
  .to-q{text-align:center;font-weight:600;margin:0 0 12px}
  .to-fig{display:flex;justify-content:center;margin-bottom:6px}
  .to-field{margin:14px 0}
  .to-fh{display:flex;justify-content:space-between;align-items:center;font-weight:600;margin-bottom:4px}
  .to-val{border:1px solid #e5e7eb;border-radius:999px;padding:3px 10px;font-size:12px;font-weight:400}
  .to-field input{width:100%;accent-color:#111}
  .to-rl{display:flex;justify-content:space-between;font-size:11px;color:#9ca3af}
  .to-choices{display:grid;gap:8px}
  .to-choice{display:flex;justify-content:space-between;align-items:center;text-align:left;border:1px solid #e5e7eb;border-radius:10px;padding:12px 14px;background:#fff}
  .to-choice small{color:#6b7280;font-size:12px}
  .to-choice.on{border-color:#111;box-shadow:inset 0 0 0 1px #111}
  .to-main{display:block;width:100%;margin-top:16px;padding:14px;border:0;border-radius:10px;background:#000;color:#fff !important;font-weight:600}
  .to-main:hover{background:#1f2937}
  .to-main:disabled{opacity:.4;cursor:default}
  .to-priv{font-size:11px;color:#6b7280;text-align:center;margin-top:10px}
  .to-load{text-align:center;padding:6px 0}
  .to-load h4{font-weight:700;margin:6px 0 8px}
  .to-floor{width:150px;height:22px;border:1px solid #d1d5db;border-radius:50%;margin:-14px auto 0;animation:to-p 1.2s infinite}
  @keyframes to-p{50%{opacity:.3}}
  .to-bar{height:3px;background:#e5e7eb;border-radius:2px;overflow:hidden;margin:18px 0 10px}
  .to-bar div{height:100%;width:0;background:#111;transition:width .1s linear}
  .to-load p{font-size:12px;color:#6b7280;margin:0}
  .to-rh{display:flex;justify-content:space-between;align-items:center;font-size:13px;margin-bottom:10px}
  .to-rh button{border:0;background:none;display:flex;gap:6px;align-items:center;padding:0}
  .to-rh span{color:#6b7280;font-size:12px}
  .to-res{display:grid;grid-template-columns:1fr 1.15fr;gap:12px;align-items:start}
  .to-stage{background:linear-gradient(#f5f5f4,#e7e5e4);border-radius:10px;display:flex;justify-content:center;padding:8px 0}
  .to-mini{display:flex;gap:8px;border:1px solid #e5e7eb;border-radius:10px;padding:8px;margin-bottom:12px}
  .to-mini img{width:42px;height:50px;object-fit:cover;border-radius:6px}
  .to-mini b{display:block;font-size:12px;font-weight:600;line-height:1.3}
  .to-mini span{font-size:12px;color:#6b7280}
  .to-rt{font-size:12px;font-weight:700;margin-bottom:6px}
  .to-opt{display:flex;justify-content:space-between;align-items:center;width:100%;border:1px solid #e5e7eb;border-radius:8px;padding:9px 10px;margin-bottom:6px;font-size:13px;background:#fff}
  .to-opt small{font-size:11px;color:#6b7280}
  .to-opt.rec{border-color:#15803d;box-shadow:inset 0 0 0 1px #15803d}
  .to-opt.rec small{color:#15803d}
  .to-opt.sel{background:#f0fdf4}
  `;
  const style = document.createElement("style");
  style.textContent = css;
  document.head.appendChild(style);

  const PERSON_ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="4.5" r="2.5"/><path d="M12 8v7M7.5 10l4.5 1 4.5-1M9.5 21l2.5-6 2.5 6"/></svg>';

  /* ---------- sheet DOM ---------- */
  const scrim = document.createElement("div");
  scrim.className = "to-scrim";
  const sheet = document.createElement("div");
  sheet.className = "to-sheet";
  sheet.setAttribute("role", "dialog");
  sheet.setAttribute("aria-modal", "true");
  sheet.setAttribute("aria-label", "Try it on me");
  sheet.innerHTML = `
    <div class="to-top">
      <button class="to-icon" data-act="back" aria-label="Back"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 6l-6 6 6 6"/></svg></button>
      <h3>Try it on me</h3>
      <button class="to-icon" data-act="close" aria-label="Close"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    </div>
    <div class="to-body"></div>`;
  document.body.append(scrim, sheet);
  const body = sheet.querySelector(".to-body");
  const backBtn = sheet.querySelector('[data-act="back"]');

  /* ---------- avatar drawing ---------- */
  function avatar(p, cfg, sizeOffset, width) {
    const bmi = p.weight / Math.pow(p.height / 100, 2);
    let k = Math.min(1.45, Math.max(0.78, (bmi - 15) / 9));
    if (p.shape === "slim") k *= 0.92;
    if (p.shape === "broad") k *= 1.08;
    const f = p.gender === "women";
    const sh = (f ? 17 : 20) * k, wa = (f ? 11 : 15) * k, hp = (f ? 17 : 15) * k;
    const s = 0.86 + (p.height - 150) / 300;
    const y = v => 18 + (v - 18) * s;
    const Y = { sh: y(34), wa: y(78), hip: y(92), knee: y(140), foot: y(186) };
    const cx = 50, skin = "#d7b9a0", legs = "#c4b39c";
    const arm = Y.hip - Y.sh;
    let out = `
      <ellipse cx="50" cy="${Y.foot + 2}" rx="26" ry="4" fill="#0000001a"/>
      <ellipse cx="${cx}" cy="${y(14)}" rx="9" ry="11" fill="${skin}"/>
      <rect x="${cx - 4}" y="${y(23)}" width="8" height="${Y.sh - y(23)}" fill="${skin}"/>
      <path d="M${cx - sh} ${Y.sh}Q${cx} ${Y.sh - 6} ${cx + sh} ${Y.sh}L${cx + wa} ${Y.wa}L${cx + hp} ${Y.hip}L${cx - hp} ${Y.hip}L${cx - wa} ${Y.wa}Z" fill="${skin}"/>
      <path d="M${cx - sh} ${Y.sh}l${-6 * k} ${arm + 6}l5 1l${5 * k} ${-(arm - 4)}Z M${cx + sh} ${Y.sh}l${6 * k} ${arm + 6}l-5 1l${-5 * k} ${-(arm - 4)}Z" fill="${skin}"/>
      <path d="M${cx - hp} ${Y.hip}L${cx - hp * 0.75} ${Y.foot}L${cx - 3} ${Y.foot}L${cx - 1} ${Y.hip + 8}L${cx + 1} ${Y.hip + 8}L${cx + 3} ${Y.foot}L${cx + hp * 0.75} ${Y.foot}L${cx + hp} ${Y.hip}Z" fill="${legs}"/>`;
    if (cfg) {
      const c = cfg.color, e = 1 + sizeOffset * 0.07;
      const s2 = sh * e + 1.5, w2 = wa * e + 2, h2 = hp * e + 1.5;
      if (cfg.type === "dress") {
        out += `<path d="M${cx - s2 * 0.8} ${Y.sh + 2}L${cx + s2 * 0.8} ${Y.sh + 2}L${cx + w2} ${Y.wa}L${cx + h2 * 1.6} ${Y.knee + 22}L${cx - h2 * 1.6} ${Y.knee + 22}L${cx - w2} ${Y.wa}Z" fill="${c}"/>`;
      } else {
        const len = cfg.type === "coat" ? Y.knee + 4 + sizeOffset * 3 : Y.hip + 6 + sizeOffset * 3;
        const hem = cfg.type === "coat" ? h2 * 1.25 : h2;
        const sl = cfg.sleeve === "short" ? 22 : arm + 6 + sizeOffset * 2;
        out += `
          <path d="M${cx - s2} ${Y.sh - 1}l${-7 * k * e} ${sl}l7 1l${5 * k} ${-(sl - 4)}Z M${cx + s2} ${Y.sh - 1}l${7 * k * e} ${sl}l-7 1l${-5 * k} ${-(sl - 4)}Z" fill="${c}"/>
          <path d="M${cx - s2} ${Y.sh - 1}Q${cx} ${Y.sh - 7} ${cx + s2} ${Y.sh - 1}L${cx + w2} ${Y.wa}L${cx + hem} ${len}L${cx - hem} ${len}L${cx - w2} ${Y.wa}Z" fill="${c}"/>
          ${cfg.zip || cfg.type === "coat" ? `<path d="M${cx} ${Y.sh - 4}V${len}" stroke="#00000040" stroke-width="1"/>` : ""}
          ${cfg.type === "coat" ? `<path d="M${cx - w2} ${Y.wa}H${cx + w2}" stroke="#00000035" stroke-width="2.5"/>` : ""}`;
      }
    }
    return `<svg width="${width}" viewBox="0 0 100 ${Y.foot + 8}" role="img" aria-label="Your avatar">${out}</svg>`;
  }

  /* ---------- sizing ---------- */
  function recommend() {
    let chest = 30 + 0.6 * profile.weight + 0.14 * profile.height;
    if (profile.gender === "women") chest -= 6;
    if (profile.shape === "slim") chest -= 3;
    if (profile.shape === "broad") chest += 4;
    if (profile.fit === "relaxed") chest += 3;
    if (profile.fit === "fitted") chest -= 2;
    let best = SIZES[0], diff = Infinity;
    SIZES.forEach(s => { const d = Math.abs(CHEST[s] - chest); if (d < diff) { diff = d; best = s; } });
    return best;
  }
  function fitLabel(size, rec) {
    const d = SIZES.indexOf(size) - SIZES.indexOf(rec);
    if (d === 0) return "Recommended";
    if (d === -1) return "Snug fit";
    if (d === 1) return "Loose fit";
    return d < 0 ? "Too tight" : "Oversized";
  }

  /* ---------- open / close ---------- */
  const complete = () => profile.gender && profile.shape && profile.fit;
  function open(p) {
    product = p;
    picked = null;
    step = complete() ? 5 : 0;
    scrim.classList.add("open");
    sheet.classList.add("open");
    render();
  }
  function close() {
    clearInterval(timer);
    scrim.classList.remove("open");
    sheet.classList.remove("open");
  }
  scrim.addEventListener("click", close);
  document.addEventListener("keydown", e => { if (e.key === "Escape" && sheet.classList.contains("open")) close(); });

  /* ---------- rendering ---------- */
  const stepper = () => {
    let h = "";
    for (let i = 0; i < 4; i++) {
      h += `<i class="${i <= step ? "on" : ""}">${i < step ? "✓" : i + 1}</i>`;
      if (i < 3) h += `<s class="${i < step ? "on" : ""}"></s>`;
    }
    return `<div class="to-steps">${h}</div>`;
  };
  const choices = (key, list) => `<div class="to-choices">${list.map(([v, t, s]) =>
    `<button class="to-choice ${profile[key] === v ? "on" : ""}" data-k="${key}" data-v="${v}"><span>${t}</span><small>${s || ""}</small></button>`).join("")}</div>`;
  const next = ok => `<button class="to-main" data-act="next" ${ok ? "" : "disabled"}>Continue</button>
    <div class="to-priv">🔒 Your answers stay on this device.</div>`;
  const money = n => "£" + Number(n).toFixed(2);

  function render() {
    backBtn.style.visibility = step === 4 ? "hidden" : "visible";
    if (step === 0) {
      body.innerHTML = stepper() + `<p class="to-q">Which fit do you usually shop?</p>` +
        choices("gender", [["men", "Menswear"], ["women", "Womenswear"]]) + next(!!profile.gender);
    } else if (step === 1) {
      body.innerHTML = stepper() + `<p class="to-q">Enter your height and weight</p>
        <div class="to-fig">${avatar(profile, null, 0, 60)}</div>
        <div class="to-field"><div class="to-fh">Height <span class="to-val" data-out="height">${profile.height} cm</span></div>
          <input type="range" min="140" max="210" value="${profile.height}" data-in="height" aria-label="Height in centimetres">
          <div class="to-rl"><span>140</span><span>210</span></div></div>
        <div class="to-field"><div class="to-fh">Weight <span class="to-val" data-out="weight">${profile.weight} kg</span></div>
          <input type="range" min="40" max="150" value="${profile.weight}" data-in="weight" aria-label="Weight in kilograms">
          <div class="to-rl"><span>40</span><span>150</span></div></div>` + next(true);
    } else if (step === 2) {
      body.innerHTML = stepper() + `<p class="to-q">How would you describe your build?</p>` +
        choices("shape", [["slim", "Slim", "Narrow shoulders & chest"], ["average", "Average", "Balanced proportions"], ["broad", "Broad", "Wide shoulders & chest"]]) + next(!!profile.shape);
    } else if (step === 3) {
      body.innerHTML = stepper() + `<p class="to-q">How do you like your clothes to fit?</p>` +
        choices("fit", [["fitted", "Fitted", "Close to the body"], ["regular", "Regular", "True to size"], ["relaxed", "Relaxed", "Room to move"]]) + next(!!profile.fit);
    } else if (step === 4) {
      body.innerHTML = `<div class="to-load">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M8 3l-5 4 3 3 2-1v12h8V9l2 1 3-3-5-4c0 2-2 3-4 3S8 5 8 3z"/></svg>
        <h4>Creating your avatar</h4>
        <div>${avatar(profile, null, 0, 90)}</div><div class="to-floor"></div>
        <div class="to-bar"><div></div></div><p>Measuring proportions…</p></div>`;
      const bar = body.querySelector(".to-bar div"), msg = body.querySelector(".to-load p");
      const msgs = ["Measuring proportions…", "Building your silhouette…", "Fitting the garment…", "Almost ready…"];
      let pct = 0;
      clearInterval(timer);
      timer = setInterval(() => {
        pct += 4;
        bar.style.width = pct + "%";
        msg.textContent = msgs[Math.min(3, Math.floor(pct / 26))];
        if (pct >= 100) { clearInterval(timer); step = 5; render(); }
      }, 70);
    } else {
      const rec = recommend(), sel = picked || rec, i = SIZES.indexOf(rec);
      const shown = SIZES.slice(Math.max(0, i - 1), Math.min(SIZES.length, i + 2));
      body.innerHTML = `
        <div class="to-rh"><button data-act="edit">${PERSON_ICON} Change my avatar</button>
          <span>${profile.height} cm · ${profile.weight} kg</span></div>
        <div class="to-res">
          <div class="to-stage">${avatar(profile, product.cfg, SIZES.indexOf(sel) - i, 140)}</div>
          <div>
            <div class="to-mini"><img src="${product.img}" alt=""><div><b>${product.name}</b><span>${money(product.price)}</span></div></div>
            <div class="to-rt">Recommended size: ${rec}</div>
            ${shown.map(s => `<button class="to-opt ${s === rec ? "rec" : ""} ${s === sel ? "sel" : ""}" data-size="${s}"><span>${s}</span><small>${fitLabel(s, rec)}</small></button>`).join("")}
          </div>
        </div>
        <button class="to-main" data-act="add">Add to cart — Size ${sel}</button>`;
    }
  }

  /* ---------- events inside the sheet ---------- */
  sheet.addEventListener("click", e => {
    const t = e.target.closest("button");
    if (!t) return;
    const act = t.dataset.act;
    if (t.dataset.k) { profile[t.dataset.k] = t.dataset.v; saveProfile(); render(); }
    else if (t.dataset.size) { picked = t.dataset.size; render(); }
    else if (act === "close") close();
    else if (act === "back") {
      if (step === 5) step = 3; else if (step > 0 && step < 4) step--; else return close();
      render();
    }
    else if (act === "next") { step++; saveProfile(); render(); }
    else if (act === "edit") { step = 1; render(); }
    else if (act === "add") {
      const size = picked || recommend();
      close();
      if (typeof window.addToCart === "function") {
        window.addToCart(`${product.id}-${size}`, `${product.name} (Size ${size})`, product.price, product.img);
      }
    }
  });
  sheet.addEventListener("input", e => {
    const key = e.target.dataset.in;
    if (!key) return;
    profile[key] = +e.target.value;
    sheet.querySelector(`[data-out="${key}"]`).textContent = profile[key] + (key === "height" ? " cm" : " kg");
    sheet.querySelector(".to-fig").innerHTML = avatar(profile, null, 0, 60);
  });

  /* ---------- attach to product cards ---------- */
  function attach() {
    document.querySelectorAll(".grid > .group").forEach((card, idx) => {
      if (card.dataset.tryon) return;
      card.dataset.tryon = "1";
      const name = (card.querySelector("h3") || {}).textContent?.trim() || "Item";
      const imgEl = card.querySelector("img");
      const priceText = (card.querySelector(".font-bold") || {}).textContent || "0";
      // Prefer the id used by the existing Add To Cart button, e.g. addToCart('p1', ...)
      const onclick = (card.querySelector("button[onclick*='addToCart']") || {}).getAttribute?.("onclick") || "";
      const id = (onclick.match(/addToCart\('([^']+)'/) || [])[1] || "item" + (idx + 1);
      const p = {
        id, name,
        price: parseFloat(priceText.replace(/[^0-9.]/g, "")) || 0,
        img: imgEl ? imgEl.src : "",
        cfg: PRODUCTS[name] || DEFAULT,
      };
      const imgBox = imgEl && imgEl.parentElement;
      if (imgBox) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "to-btn";
        btn.setAttribute("aria-label", `Try ${name} on me`);
        btn.innerHTML = PERSON_ICON;
        btn.addEventListener("click", ev => { ev.stopPropagation(); open(p); });
        imgBox.appendChild(btn);
      }
      const link = document.createElement("button");
      link.type = "button";
      link.className = "to-link";
      link.innerHTML = `${PERSON_ICON.replace(/18/g, "14")} Try it on me · find my size`;
      link.addEventListener("click", () => open(p));
      card.appendChild(link);
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", attach);
  else attach();
})();
