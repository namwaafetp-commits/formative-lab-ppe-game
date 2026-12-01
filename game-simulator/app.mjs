import {
  labCases,
  labScenarios,
  labSelectionGroup,
  labSelectionGroups,
  objects,
  ppeChoices,
  ppeDecoys,
  ppeObjects
} from "../exam-simulator/content.mjs";
import { scoreLab, scorePpe, stationSteps } from "../exam-simulator/scoring.mjs";
import { renderAvatar, wornGearFromRun } from "./avatar.mjs";
import {
  MISSIONS,
  STAGE_META,
  applyDecoyHit,
  applyStepOutcome,
  createRun,
  currentStage,
  evaluateRun,
  formatTime,
  sfx,
  useHint
} from "./engine.mjs";

const appEl = document.getElementById("app");
const soundBtn = document.getElementById("sound-toggle");
const bgmBtn = document.getElementById("bgm-toggle");
const fxLayer = document.getElementById("fx-layer");
const hazardFlash = document.getElementById("hazard-flash");
const STORE_KEY = "formative-game-shift-v1";
const bundleEl = document.getElementById("game-bundle");
const bundled = bundleEl ? JSON.parse(bundleEl.textContent) : null;

let data = null;
let questionById = new Map();
let run = null;
let interstitial = null;
let timerId = null;

const prefs = loadPrefs();
sfx.enabled = prefs.sound;
syncAudioBtns();

function loadPrefs() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORE_KEY));
    if (parsed && typeof parsed === "object") {
      return {
        sound: parsed.sound ?? true,
        bgm: parsed.bgm ?? false,
        records: Array.isArray(parsed.records) ? parsed.records : [],
        lastMission: parsed.lastMission ?? "shift",
        lastProfile: parsed.lastProfile ?? "noGlasses",
        lastCase: parsed.lastCase ?? "random"
      };
    }
  } catch {}
  return { sound: true, bgm: false, records: [], lastMission: "shift", lastProfile: "noGlasses", lastCase: "random" };
}

function savePrefs() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(prefs)); } catch {}
}

function syncAudioBtns() {
  if (soundBtn) {
    soundBtn.setAttribute("aria-pressed", String(sfx.enabled));
    soundBtn.textContent = sfx.enabled ? "🔊 เสียงเปิด" : "🔇 ปิดเสียง";
  }
  if (bgmBtn) {
    bgmBtn.setAttribute("aria-pressed", String(sfx.bgmEnabled));
    bgmBtn.textContent = sfx.bgmEnabled ? "🎵 เพลงเปิด" : "🎵 เพลงปิด";
  }
}

function spawnPopup(text, kind = "good") {
  if (!fxLayer) return;
  const el = document.createElement("div");
  el.className = "float-pop " + kind;
  el.textContent = text;
  fxLayer.appendChild(el);
  setTimeout(() => el.remove(), 1200);
}

function triggerHazardFlash() {
  if (hazardFlash) {
    hazardFlash.classList.remove("active");
    void hazardFlash.offsetWidth;
    hazardFlash.classList.add("active");
  }
  appEl.classList.remove("shake");
  void appEl.offsetWidth;
  appEl.classList.add("shake");
}

function triggerEquipPop() {
  requestAnimationFrame(() => {
    const card = appEl.querySelector(".avatar-card");
    if (!card) return;
    card.classList.remove("equip-pop");
    void card.offsetWidth;
    card.classList.add("equip-pop");
  });
}

function spawnConfetti(count = 36) {
  if (!fxLayer) return;
  const colors = ["#10b981", "#38bdf8", "#f59e0b", "#a78bfa", "#f43f5e", "#fde047"];
  for (let i = 0; i < count; i++) {
    const p = document.createElement("div");
    p.className = "confetti-piece";
    p.style.left = Math.random() * 100 + "vw";
    p.style.background = colors[i % colors.length];
    p.style.setProperty("--dur", (1200 + Math.random() * 1100) + "ms");
    p.style.animationDelay = (Math.random() * 280) + "ms";
    fxLayer.appendChild(p);
    setTimeout(() => p.remove(), 2600);
  }
}

function esc(v) {
  return String(v ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
}

function imageUrl(kind) {
  return bundled?.images?.[kind] ?? "../exam-simulator/assets/" + kind + ".webp";
}

function fileUrl(path, page) {
  return "../" + path.split("/").map(encodeURIComponent).join("/") + (page ? "#page=" + page : "");
}

function pageLinks(item, source) {
  if (!item) return "";
  const links = [];
  if (item.pages?.length) {
    links.push([fileUrl(data.sources[source], item.pages[0]), (source === "ppe" ? "รูบริก PPE" : "บันทึก Lab") + " หน้า " + item.pages.join(", ")]);
  }
  for (const id of item.referenceIds ?? []) {
    const ref = data.lab.references[id];
    if (!ref) continue;
    const pages = item.referencePages?.[id];
    links.push([ref.url ?? fileUrl(data.sources[ref.sourceId], pages?.[0]),
      ref.url && ref.publisher === "CDC" ? "CDC · " + ref.title : ref.publisher + (pages?.length ? " หน้า " + pages.join(", ") : "")]);
  }
  return links.length
    ? '<div class="ref-links">' + links.map(([u, t]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)} ↗</a>`).join("") + "</div>"
    : "";
}

function orderedOptions(values, key) {
  const slot = Array.from(key).reduce((acc, ch) => acc + ch.codePointAt(0), 0) % values.length;
  const list = values.map((text, value) => ({ text, value }));
  return list.slice(slot).concat(list.slice(0, slot));
}

function correctPpeText(criterion) {
  const specific = {
    "don-goggles-fit": "สวมแว่นครอบตาให้กระชับ",
    "don-shield-fit": "จัดแผ่นกระบังให้อยู่ด้านหน้าเพื่อบังใบหน้า",
    "don-boots-overlap": "จัดชายชุดให้คลุมบูทและจัดถุงหุ้มเท้าให้อยู่เหนือบูท",
    "don-n95-check": "ปรับขอบบริเวณจมูกและทำ Fit Check เพื่อตรวจลมรั่ว"
  };
  return specific[criterion.id] ?? criterion.text;
}

function pickRandomCase(exclude) {
  const ids = Object.keys(labCases).filter(id => id !== exclude);
  return ids[Math.floor(Math.random() * ids.length)];
}

function startTimer() {
  stopTimer();
  timerId = setInterval(() => {
    const el = document.getElementById("hud-timer");
    if (el && run && !run.done) {
      el.textContent = "⏱ " + formatTime(Math.floor((Date.now() - run.startedAt) / 1000));
    }
  }, 1000);
}

function stopTimer() {
  if (timerId) {
    clearInterval(timerId);
    timerId = null;
  }
}

function launchMission({ missionId, profile, caseChoice }) {
  const randomCase = caseChoice === "random";
  const caseId = randomCase ? pickRandomCase(null) : caseChoice;
  prefs.lastMission = missionId;
  prefs.lastProfile = profile;
  prefs.lastCase = caseChoice;
  savePrefs();

  run = createRun({ missionId, profile, caseId, randomCase });
  interstitial = null;
  sfx.equip();
  if (prefs.bgm) {
    sfx.setBgm(true, false);
    syncAudioBtns();
  }
  startTimer();
  render();
}

function advanceStageOrFinish() {
  const clearedStage = currentStage(run);
  if (run.stageIndex + 1 < run.stages.length) {
    run.stageIndex += 1;
    run.selection = null;
    run.draft = null;
    run.pendingDecoys = [];
    run.activeHint = null;
    run.lastEvent = null;
    interstitial = { clearedStage, nextStage: currentStage(run) };
    sfx.zoneClear();
    spawnConfetti(28);
  } else {
    run.done = true;
    run.finishedAt = Date.now();
    stopTimer();
    sfx.setBgm(false);
    syncAudioBtns();
    const summary = evaluateRun(run, data, labCases);
    prefs.records.unshift({
      date: new Date().toLocaleDateString("th-TH", { day: "numeric", month: "short" }),
      mission: MISSIONS[run.missionId].title,
      caseTitle: run.stages.includes("lab") ? labCases[run.caseId].title : data.ppe.profiles[run.profile],
      rank: summary.rank,
      score: summary.totalScore,
      rubric: summary.rubricEarned + "/" + summary.rubricMax,
      time: formatTime(summary.elapsedSec)
    });
    prefs.records = prefs.records.slice(0, 8);
    savePrefs();
    sfx.debrief(summary.rank);
    if (summary.rank === "S" || summary.rank === "A") spawnConfetti(55);
  }
  render();
}

// Compute the next correct hotspot ID for the Hint Lifeline
function nextHintTarget() {
  if (!run || run.done || interstitial) return null;
  const stage = currentStage(run);
  if (stage === "don" || stage === "doff") {
    const station = data.ppe.stations[stage === "don" ? 0 : 1];
    const steps = stationSteps(station, run.profile);
    const entries = stage === "don" ? run.donEntries : run.doffEntries;
    const expected = steps[entries.length];
    if (!expected) return null;
    return Object.keys(ppeObjects).find(objId => ppeObjects[objId].includes(expected.id)) ?? null;
  }
  const item = labCases[run.caseId];
  const index = run.labEntries.length;
  if (index > 0 && !run.requestRead) return "request";
  const task = item.tasks[index];
  if (!task) return null;
  if (task.kit) return task.kit.find(id => !run.kitPicks.includes(id)) ?? task.kit[0];
  if (task.specimen || task.answer) return task.specimen ?? task.answer;
  return task.object ?? null;
}

// ---------- Rendering ----------

function render() {
  if (!data) return;
  if (!run) {
    appEl.innerHTML = renderLobby();
    return;
  }
  if (run.done) {
    appEl.innerHTML = renderDebrief();
    return;
  }
  if (interstitial) {
    appEl.innerHTML = renderHud() + renderInterstitial();
    return;
  }
  const stage = currentStage(run);
  appEl.innerHTML = renderHud() + (stage === "lab" ? renderLabStage() : renderPpeStage(stage));
}

function renderLobby() {
  const missionCards = Object.values(MISSIONS).map(m => `
    <label class="mission-opt">
      <input type="radio" name="missionId" value="${m.id}"${prefs.lastMission === m.id ? " checked" : ""}>
      <div class="mission-box">
        <span class="mission-badge">${m.stages.length} ZONE${m.stages.length > 1 ? "S" : ""}</span>
        <strong>${esc(m.title)}</strong>
        <span>${esc(m.subtitle)}</span>
      </div>
    </label>
  `).join("");

  const profileRadios = Object.entries(data.ppe.profiles).map(([id, label]) => `
    <label class="seg-opt">
      <input type="radio" name="profile" value="${id}"${prefs.lastProfile === id ? " checked" : ""}>
      <span>${esc(label)}</span>
    </label>
  `).join("");

  const caseOptions = `<option value="random"${prefs.lastCase === "random" ? " selected" : ""}>🎲 สุ่มเคสฉุกเฉิน (11 เคส)</option>` +
    Object.entries(labCases).map(([id, c]) => `<option value="${id}"${prefs.lastCase === id ? " selected" : ""}>${esc(c.title)}</option>`).join("");

  const recordsHtml = prefs.records.length
    ? `<ul class="records-list">${prefs.records.slice(0, 5).map(r => `
        <li class="record-row">
          <span class="rank-pill rank-${r.rank}">${r.rank}</span>
          <div><strong>${esc(r.mission)}</strong><div class="record-meta">${esc(r.caseTitle)} · เกณฑ์ ${esc(r.rubric)} · ${esc(r.time)}</div></div>
          <span class="record-pts">${r.score} pts</span>
        </li>`).join("")}</ul>`
    : `<p class="muted" style="margin-top:10px">ยังไม่มีประวัติการปฏิบัติเวร เริ่มภารกิจแรกเพื่อปลดล็อกเหรียญรางวัลและแรงก์ S / A / B / C</p>`;

  return `
    <div class="lobby-hero">
      <form class="hero-card" id="launch-form">
        <span class="eyebrow">CLINICAL SIMULATION GAME</span>
        <h1 class="hero-title">OUTBREAK SHIFT</h1>
        <p class="hero-sub">สวมบทบาทเจ้าหน้าที่ปฏิบัติการ รักษาค่าความปลอดภัยทางชีวภาพ (Biosafety Integrity) ทำคอมโบต่อเนื่อง ใช้ตัวช่วยฉุกเฉิน และเก็บคะแนนตามรูบริก PPE &amp; Lab จริงทุกข้อ</p>

        <div class="mission-grid">${missionCards}</div>

        <div class="config-row">
          <div>
            <span class="field-label">โปรไฟล์แว่นสายตา (PPE)</span>
            <div class="seg-group">${profileRadios}</div>
          </div>
          <div>
            <label class="field-label" for="case-select">เคสสิ่งส่งตรวจ (Lab)</label>
            <select class="game-select" id="case-select" name="caseChoice">${caseOptions}</select>
          </div>
        </div>

        <button type="submit" class="btn primary wide">▶ เริ่มปฏิบัติเวร (DEPLOY)</button>
      </form>

      <aside class="panel">
        <h2>🏆 สถิติเวรล่าสุด</h2>
        <p class="muted">คะแนนรวม = รูบริกจริง + โบนัสคอมโบ + โบนัสเวลา + ความปลอดเชื้อ</p>
        ${recordsHtml}
      </aside>
    </div>
  `;
}

function renderHud() {
  const pills = run.stages.map((st, idx) => {
    const cls = idx < run.stageIndex ? "done" : idx === run.stageIndex ? "active" : "";
    const check = idx < run.stageIndex ? "✓ " : "";
    return `<span class="stage-pill ${cls}">${check}${STAGE_META[st].title}</span>`;
  }).join("");

  const hpCls = run.integrity <= 35 ? "danger" : run.integrity < 70 ? "warn" : "";
  const mult = run.streak >= 6 ? 3 : run.streak >= 3 ? 2 : 1;
  const elapsed = formatTime(Math.floor((Date.now() - run.startedAt) / 1000));
  const summary = evaluateRun(run, data, labCases);

  return `
    <section class="shift-hud" aria-label="สถานะภารกิจ">
      <div class="stage-pills">${pills}</div>
      <div class="hp-block">
        <div class="hp-top">
          <span>🛡 BIOSAFETY INTEGRITY</span>
          <span>${run.integrity}%</span>
        </div>
        <div class="hp-track"><div class="hp-fill ${hpCls}" style="width:${run.integrity}%"></div></div>
      </div>
      <div class="hud-stats">
        <span class="stat-chip${run.streak >= 2 ? " combo" : ""}">🔥 ${run.streak} (x${mult})</span>
        <span class="stat-chip">⭐ ${summary.rubricEarned}/${summary.rubricMax}</span>
        <span class="stat-chip" id="hud-timer">⏱ ${elapsed}</span>
        <button type="button" class="btn danger" style="min-height:34px;padding:4px 10px;font-size:.8rem" data-action="go-lobby">ออกจากเวร</button>
      </div>
    </section>
  `;
}

function renderEventBanner() {
  const ev = run.lastEvent;
  if (!ev) return "";
  const badge = ev.kind === "good"
    ? `+${ev.earned} คะแนน${ev.bonus ? ` (+${ev.bonus} COMBO x${ev.mult})` : ""}`
    : ev.damage ? `-${ev.damage}% INTEGRITY · ได้ ${ev.earned}/${ev.max}` : `ได้ ${ev.earned}/${ev.max}`;
  return `
    <div class="event-banner ${ev.kind}" role="status">
      <strong>${esc(ev.label)} · ${esc(badge)}</strong>
      ${ev.detail ? `<p>${esc(ev.detail)}</p>` : ""}
    </div>
  `;
}

function renderHintButton() {
  return `<button type="button" class="btn hint-btn" data-action="use-hint"${run.hintsLeft <= 0 || run.activeHint ? " disabled" : ""}>💡 ขอคำใบ้ (${run.hintsLeft})</button>`;
}

function renderInterstitial() {
  const cleared = STAGE_META[interstitial.clearedStage];
  const next = STAGE_META[interstitial.nextStage];
  const labHint = interstitial.nextStage === "lab"
    ? `<div class="scenario-card" style="margin:16px auto;max-width:540px;text-align:left"><strong>INCOMING LAB CASE</strong>${esc(labScenarios[run.caseId])}</div>`
    : "";
  return `
    <section class="interstitial">
      <span class="eyebrow">ZONE CLEARED 🎉</span>
      <h1 style="font-size:1.8rem;margin-bottom:8px">ผ่าน${esc(cleared.title)}แล้ว!</h1>
      <p class="muted">Biosafety Integrity คงเหลือ <strong>${run.integrity}%</strong> · สตรีคปัจจุบัน <strong>🔥 ${run.streak}</strong></p>
      ${labHint}
      <div style="margin-top:20px">
        <button type="button" class="btn primary" data-action="enter-next-stage">เข้าสู่ ${esc(next.title)} →</button>
      </div>
    </section>
  `;
}

// ---------- PPE Stage ----------

function renderPhotoBoard(kind, interactive, locked, donning) {
  const items = donning
    ? ["surgical-mask", "boots", "goggles", "household-gloves", "mask", "shield", "suit", "sneakers", "gloves"]
        .map(id => [id, ppeDecoys[id]?.title ?? objects.ppe[id]])
    : Object.entries(objects[kind]);
  const asset = donning ? "ppe-donning" : kind;
  const layout = donning ? " ppe-donning-board" : kind === "kit" ? " kit-tray" : "";
  const spots = interactive
    ? `<div class="hotspots">${items.map(([id, label]) => `
        <button type="button" class="hotspot${run.activeHint === id ? " hint-glow" : ""}" data-action="pick-object" data-value="${id}" aria-pressed="${run.selection === id}"${locked ? " disabled" : ""}>
          <span>${esc(label)}</span>
        </button>`).join("")}</div>`
    : "";
  return `<figure class="photo${layout}"><img src="${imageUrl(asset)}" alt="" width="1170" height="780">${spots}</figure>`;
}

function renderPpeStage(stage) {
  const donning = stage === "don";
  const station = data.ppe.stations[donning ? 0 : 1];
  const steps = stationSteps(station, run.profile);
  const entries = donning ? run.donEntries : run.doffEntries;
  const used = new Set(entries.map(e => e.stepId).filter(Boolean));
  const gear = wornGearFromRun(run, stage);

  const selectedDecoy = donning && run.selection ? ppeDecoys[run.selection] : null;
  const actionCandidates = run.selection
    ? steps.filter(s => ppeObjects[run.selection]?.includes(s.id) && !used.has(s.id))
    : [];
  const picked = steps.find(s => s.id === run.draft?.stepId);
  const criterion = picked?.criteria.find(c => run.draft.answers[c.id] === undefined);

  let controls = "";
  if (criterion) {
    const [prompt, ...alts] = ppeChoices[criterion.id];
    const opts = orderedOptions([correctPpeText(criterion), ...alts], criterion.id);
    controls = `
      <h3>${esc(picked.title)}</h3>
      <p class="muted">${esc(prompt)}</p>
      <div class="choice-list">
        ${opts.map(o => `<button type="button" class="choice-btn" data-action="ppe-answer" data-value="${o.value}">${esc(o.text)}</button>`).join("")}
      </div>
      <div class="actions-row"><button type="button" class="btn secondary" data-action="clear-selection">เปลี่ยนอุปกรณ์</button></div>
    `;
  } else if (selectedDecoy) {
    controls = `
      <h3>${esc(selectedDecoy.title)}</h3>
      <p class="muted">ยืนยันว่าจะหยิบอุปกรณ์ชิ้นนี้เข้าปฏิบัติการหรือไม่?</p>
      <div class="actions-row">
        <button type="button" class="btn primary" data-action="ppe-decoy" data-value="${run.selection}">ยืนยันการเลือก</button>
        <button type="button" class="btn secondary" data-action="clear-selection">วางคืน</button>
      </div>
    `;
  } else if (run.selection) {
    const label = objects.ppe[run.selection] ?? "ตรวจความเรียบร้อย";
    controls = `<h3>${esc(label)}</h3>` + (actionCandidates.length
      ? `<p class="muted">เลือกการกระทำในขั้นนี้</p><div class="choice-list">${actionCandidates.map(s =>
          `<button type="button" class="choice-btn" data-action="ppe-step" data-value="${s.id}">${esc(s.title)}</button>`
        ).join("")}</div>`
      : `<p class="muted">อุปกรณ์ชิ้นนี้ไม่มีขั้นตอนที่เหลือแล้ว</p>`);
  } else {
    controls = `
      <h3>${donning ? "เลือกอุปกรณ์สวม PPE ขั้นถัดไป" : "เลือกอุปกรณ์ถอด PPE ขั้นถัดไป"}</h3>
      <p class="muted">${donning
        ? "แตะอุปกรณ์บนโต๊ะตามลำดับรูบริก ระวังอุปกรณ์หลอก (Decoys) ที่ทำให้เสีย Biosafety Integrity!"
        : "แตะอุปกรณ์เพื่อถอดตามลำดับปลอดเชื้อ ลดความเสี่ยงปนเปื้อน"}</p>
    `;
  }

  const showTools = !picked && !selectedDecoy;
  const finalCheckCls = run.activeHint === "check" ? " hint-btn" : " secondary";
  const finalCheckBtn = donning && steps.some(s => s.id === "don-final-check")
    ? `<button type="button" class="btn${finalCheckCls}" data-action="pick-object" data-value="check"${used.has("don-final-check") ? " disabled" : ""}>✓ ตรวจความเรียบร้อย (Final Check)</button>`
    : "";

  return `
    <div class="arena">
      ${renderAvatar(gear, run.integrity)}

      <div class="board-wrap">
        <div class="board-header">
          <span class="board-title">${STAGE_META[stage].code} · ${esc(station.title)} (${esc(data.ppe.profiles[run.profile])})</span>
          <span class="step-counter">STEP ${entries.length + 1} / ${steps.length}</span>
        </div>
        ${renderPhotoBoard("ppe", true, Boolean(picked), donning)}
        <div class="board-footer">
          <span class="board-caption">${donning ? "โต๊ะอุปกรณ์ 9 ชิ้น (มีของหลอกปะปน 3 ชิ้น)" : "อุปกรณ์ PPE ที่สวมอยู่บนตัว"}</span>
          ${finalCheckBtn}
        </div>
      </div>

      <section class="panel action-panel">
        ${renderEventBanner()}
        ${controls}
        ${showTools ? `<div class="actions-row">${renderHintButton()}<button type="button" class="btn secondary" data-action="ppe-skip">ข้ามขั้นนี้ (-15%)</button></div>` : ""}
      </section>
    </div>
  `;
}

// ---------- Lab Stage ----------

function renderKitTray(picked) {
  return `
    <figure class="photo kit-tray">
      <img src="${imageUrl("kit")}" alt="" width="1170" height="780">
      <div class="hotspots">
        ${Object.entries(objects.kit).map(([id, label]) => `
          <button type="button" class="hotspot${run.activeHint === id ? " hint-glow" : ""}" data-action="kit-toggle" data-value="${id}" aria-pressed="${picked.includes(id)}">
            <span>${esc(label)}</span>
          </button>`).join("")}
      </div>
    </figure>
  `;
}

function renderLabTray(groupId) {
  const group = labSelectionGroups[groupId];
  return `
    <figure class="photo lab-tray${groupId === "specimen" ? " specimen-tray" : ""}">
      <img src="${imageUrl(group.asset)}" alt="" width="1170" height="780">
      <div class="hotspots">
        ${Object.entries(group.choices).map(([id, title]) => `
          <button type="button" class="hotspot${run.activeHint === id ? " hint-glow" : ""}" data-action="lab-select" data-value="${id}">
            <span>${esc(title)}</span>
          </button>`).join("")}
      </div>
    </figure>
  `;
}

function renderCaseSheet(item) {
  return `
    <details class="drawer" open>
      <summary>📋 ใบส่งตรวจจำลอง (${esc(item.test)})</summary>
      <dl class="case-sheet">
        <dt>ผู้ป่วย</dt><dd>${esc(item.patient)}</dd>
        <dt>วิธีตรวจ</dt><dd>${esc(item.test)}</dd>
        <dt>รายการตรวจ</dt><dd>${esc(item.target)}</dd>
        <dt>ข้อกำหนดแล็บ</dt><dd>${esc(item.requirements)}</dd>
        <dt>การนำส่ง</dt><dd>${esc(item.delivery)}</dd>
      </dl>
    </details>
  `;
}

function renderLabStage() {
  const item = labCases[run.caseId];
  const index = run.labEntries.length;
  const task = item.tasks[index];
  const needsRequest = index > 0 && !run.requestRead;
  const gear = wornGearFromRun(run, "lab");

  let sceneHtml;
  let caption;
  let controls;

  if (needsRequest) {
    sceneHtml = renderPhotoBoard("lab", true, false, false);
    caption = "แตะ 'ใบส่งตรวจ' บนโต๊ะเพื่อเปิดอ่านคำสั่งแล็บ";
    controls = `
      <h3>เปิดอ่านใบส่งตรวจ</h3>
      <p class="muted">แตะที่ <strong>ใบส่งตรวจ</strong> บนโต๊ะปฏิบัติการเพื่อดูข้อมูลผู้ป่วยและข้อกำหนดห้องแล็บ</p>
      ${run.selection ? `<p class="muted" style="color:var(--amber)">ใบส่งตรวจอยู่บนคลิปบอร์ดด้านซ้ายบน</p>` : ""}
    `;
  } else if (task.kit) {
    sceneHtml = renderKitTray(run.kitPicks);
    caption = "แตะเลือกอุปกรณ์ทั้งหมดที่ต้องใช้ในสถานี (ระวังของไม่เกี่ยวข้อง)";
    controls = `
      <h3>${esc(task.title)}</h3>
      <p class="muted">${esc(task.prompt)}</p>
      <p class="muted">เลือกแล้ว <strong>${run.kitPicks.length}</strong> ชิ้น</p>
      <div class="actions-row">
        <button type="button" class="btn primary" data-action="kit-confirm"${run.kitPicks.length ? "" : " disabled"}>ยืนยันชุดอุปกรณ์</button>
        ${renderHintButton()}
      </div>
    `;
  } else if (labSelectionGroup(task)) {
    const groupId = labSelectionGroup(task);
    sceneHtml = renderLabTray(groupId);
    caption = "เลือก" + labSelectionGroups[groupId].title + "ให้ตรงตามใบส่งตรวจ";
    controls = `
      <h3>${esc(task.title)}</h3>
      <p class="muted">ตรวจสอบวิธีตรวจและข้อกำหนดแล็บในใบส่งตรวจ แล้วแตะเลือกจากถาดอุปกรณ์</p>
      <div class="actions-row">${renderHintButton()}</div>
    `;
  } else {
    const sceneKind = task.scene ?? "lab";
    sceneHtml = renderPhotoBoard(sceneKind, true, false, false);
    caption = "แตะอุปกรณ์ที่เกี่ยวข้องในภาพ แล้วเลือกวิธีปฏิบัติที่ถูกต้อง";
    const pickedChoices = task.collection
      ? run.labEntries.flatMap((e, i) => {
          const g = labSelectionGroup(item.tasks[i]);
          return g ? [labSelectionGroups[g].choices[e.selected]] : [];
        })
      : [];
    controls = `
      <h3>${esc(task.title)}</h3>
      <p class="muted">${esc(task.prompt)}</p>
      ${pickedChoices.length ? `<p class="muted">ชุดที่เลือก: <strong>${esc(pickedChoices.join(" · "))}</strong></p>` : ""}
      ${run.selection ? `
        <p class="muted">เลือกจุด: <strong style="color:var(--emerald)">${esc(objects[sceneKind][run.selection])}</strong></p>
        <p style="font-weight:700">${esc(task.question)}</p>
        <div class="choice-list">
          ${orderedOptions(task.choices, run.caseId + index).map(o =>
            `<button type="button" class="choice-btn" data-action="lab-choice" data-value="${o.value}">${esc(o.text)}</button>`
          ).join("")}
        </div>
      ` : `<div class="actions-row">${renderHintButton()}</div>`}
    `;
  }

  return `
    <div class="arena">
      ${renderAvatar(gear, run.integrity)}

      <div class="board-wrap">
        <div class="board-header">
          <span class="board-title">${STAGE_META.lab.code} · ${esc(run.requestRead ? item.title : "เคสฉุกเฉิน (รอเปิดใบส่งตรวจ)")}</span>
          <span class="step-counter">TASK ${index + 1} / ${item.tasks.length}</span>
        </div>
        ${sceneHtml}
        <div class="board-footer"><span class="board-caption">${esc(caption)}</span></div>
      </div>

      <section class="panel action-panel">
        <div class="scenario-card">
          <strong>PATIENT DISPATCH</strong>
          ${esc(labScenarios[run.caseId])}
        </div>
        ${run.requestRead ? renderCaseSheet(item) : ""}
        ${renderEventBanner()}
        ${controls}
      </section>
    </div>
  `;
}

// ---------- Debrief ----------

function renderDebrief() {
  const s = evaluateRun(run, data, labCases);
  const medalsHtml = s.badges.length
    ? `<div class="badge-grid">${s.badges.map(b => `<span class="medal-chip">${b.icon} ${esc(b.title)} <small>· ${esc(b.desc)}</small></span>`).join("")}</div>`
    : "";

  const ppeReview = [...s.donRows, ...s.doffRows].map(row => {
    const ok = row.sequence && !row.decoys.length && row.criteria.every(c => c.technique);
    return `
      <li class="review-item${ok ? "" : " miss"}">
        <strong>${esc(row.expected.title)} · ${row.earned} คะแนน</strong>
        <p class="muted">${row.sequence ? "ลำดับถูกต้อง" : "ควรทำขั้นนี้ก่อน (คุณเลือก: " + esc(row.selected?.title ?? "ข้ามขั้น") + ")"}</p>
        ${row.decoys.length ? `<p style="color:#fca5a5">หยิบของหลอก: ${esc(row.decoys.map(d => ppeDecoys[d]?.title).join(", "))}</p>` : ""}
        ${row.criteria.map(c => `<p>${c.technique ? "✓" : "✗"} ${esc(correctPpeText(c.criterion))}</p>`).join("")}
        ${pageLinks(row.selected ?? row.expected, "ppe")}
      </li>
    `;
  }).join("");

  const labReview = s.labRows.map(row => {
    const ok = row.earned === row.max;
    const ref = row.task.questionId ? questionById.get(row.task.questionId) : row.task;
    let detail = "";
    if (row.task.kit) {
      detail = ok ? "เลือกชุดอุปกรณ์ครบถ้วน" : `ขาด: ${row.missing.map(id => objects.kit[id]).join(", ") || "-"} | เกิน: ${row.extra.map(id => objects.kit[id]).join(", ") || "-"}`;
    } else if (labSelectionGroup(row.task)) {
      const g = labSelectionGroups[labSelectionGroup(row.task)];
      detail = `คำตอบที่ถูก: ${g.choices[row.task.specimen ?? row.task.answer]} (คุณเลือก: ${g.choices[row.entry?.selected] ?? "-"})`;
    } else {
      detail = `วิธีที่ถูก: ${row.task.choices[0]}`;
    }
    return `
      <li class="review-item${ok ? "" : " miss"}">
        <strong>${esc(row.task.title)} · ${row.earned}/${row.max} คะแนน</strong>
        <p class="muted">${esc(detail)}</p>
        ${ref?.feedback ? `<p>${esc(ref.feedback)}</p>` : ""}
        ${pageLinks(ref, "lab")}
      </li>
    `;
  }).join("");

  return `
    <section class="debrief-hero">
      <div class="rank-big rank-${s.rank}">${s.rank}</div>
      <span class="eyebrow">SHIFT DEBRIEF · ${esc(MISSIONS[run.missionId].title)}</span>
      <h1 style="font-size:1.9rem;margin-bottom:6px">${esc(s.rankTitle)}</h1>
      <p class="muted">คะแนนรวมเกม <strong>${s.totalScore} pts</strong> (โบนัสคอมโบ +${s.bonusPoints}${s.speedBonus ? ` · โบนัสเวลา +${s.speedBonus}` : ""})</p>
      ${medalsHtml}

      <div class="debrief-stats">
        <div class="debrief-tile"><span>คะแนนรูบริก</span><strong>${s.rubricEarned} / ${s.rubricMax}</strong></div>
        <div class="debrief-tile"><span>ความปลอดเชื้อ</span><strong>${s.integrity}%</strong></div>
        <div class="debrief-tile"><span>สตรีคสูงสุด</span><strong>🔥 ${s.maxStreak}</strong></div>
        <div class="debrief-tile"><span>เวลาปฏิบัติเวร</span><strong>${formatTime(s.elapsedSec)}</strong></div>
      </div>

      <div class="actions-row" style="justify-content:center;margin-bottom:18px">
        <button type="button" class="btn primary" data-action="replay-random">▶ เล่นเวรถัดไป (สุ่มเคสใหม่)</button>
        <button type="button" class="btn secondary" data-action="go-lobby">กลับศูนย์บัญชาการ</button>
      </div>

      ${ppeReview ? `<details class="drawer" style="text-align:left;margin-bottom:10px"><summary>ทบทวนขั้นตอน PPE (${s.donRows.length + s.doffRows.length} ขั้น)</summary><ol class="review-ol">${ppeReview}</ol></details>` : ""}
      ${labReview ? `<details class="drawer" style="text-align:left"><summary>ทบทวนขั้นตอน Lab · ${esc(labCases[run.caseId].title)} (${s.labRows.length} ขั้น)</summary><ol class="review-ol">${labReview}</ol></details>` : ""}
    </section>
  `;
}

// ---------- Actions ----------

function commitPpeEntry(stage, entry) {
  const donning = stage === "don";
  const station = data.ppe.stations[donning ? 0 : 1];
  const steps = stationSteps(station, run.profile);
  const entries = donning ? run.donEntries : run.doffEntries;
  entries.push(entry);

  const rows = scorePpe(steps, entries, run.profile, data.ppe.practiceRatingMultipliers);
  const row = rows[entries.length - 1];
  const max = row.expected.criteria.reduce((acc, c) => acc + (typeof c.points === "number" ? c.points : c.points[run.profile]), 0);
  const perfect = row.sequence && !row.decoys.length && row.criteria.every(c => c.technique);

  if (!entry.stepId) {
    applyStepOutcome(run, {
      perfect: false,
      earned: 0,
      max,
      damage: 15,
      label: "ข้ามขั้น: " + row.expected.title,
      detail: "ขั้นที่ควรทำคือ " + row.expected.title
    });
    sfx.danger();
    triggerHazardFlash();
    spawnPopup("☣ SKIPPED -15%", "danger");
  } else if (perfect) {
    applyStepOutcome(run, {
      perfect: true,
      earned: row.earned,
      max,
      label: "สมบูรณ์แบบ · " + row.selected.title,
      detail: "ลำดับและวิธีปฏิบัติตรงตามรูบริก"
    });
    sfx.good(run.streak);
    triggerEquipPop();
    spawnPopup(
      run.streak >= 3 ? `🔥 COMBO x${run.streak >= 6 ? 3 : 2}! +${row.earned}` : `✓ +${row.earned} PERFECT!`,
      run.streak >= 3 ? "combo" : "good"
    );
  } else {
    const damage = (!row.sequence ? 10 : 0) + (row.criteria.some(c => !c.technique) ? 10 : 0);
    const reason = !row.sequence
      ? `ลำดับคลาดเคลื่อน (ควรทำ "${row.expected.title}" ก่อน)`
      : "ทบทวนวิธีปฏิบัติ: " + row.criteria.map(c => correctPpeText(c.criterion)).join(" / ");
    applyStepOutcome(run, {
      perfect: false,
      earned: row.earned,
      max,
      damage: Math.max(8, damage),
      label: "มีข้อผิดพลาด · " + row.selected.title,
      detail: reason
    });
    sfx.warn();
    triggerHazardFlash();
    spawnPopup(`⚠ -${Math.max(8, damage)}% INTEGRITY`, "danger");
  }

  sfx.setUrgent(run.integrity <= 35);
  run.pendingDecoys = [];
  run.selection = null;
  run.draft = null;

  if (entries.length >= steps.length) {
    advanceStageOrFinish();
  } else {
    render();
  }
}

function commitLabEntry(entry) {
  const item = labCases[run.caseId];
  run.labEntries.push(entry);
  const rows = scoreLab(item.tasks, run.labEntries);
  const row = rows[run.labEntries.length - 1];
  const perfect = row.earned === row.max;
  const ref = row.task.questionId ? questionById.get(row.task.questionId) : row.task;

  if (perfect) {
    applyStepOutcome(run, {
      perfect: true,
      earned: row.earned,
      max: row.max,
      label: "ถูกต้อง · " + row.task.title,
      detail: ref?.feedback ?? ""
    });
    sfx.good(run.streak);
    spawnPopup(
      run.streak >= 3 ? `🔥 COMBO x${run.streak >= 6 ? 3 : 2}! +${row.earned}` : `✓ +${row.earned} PERFECT!`,
      run.streak >= 3 ? "combo" : "good"
    );
  } else {
    const dmg = row.earned === 0 ? 12 : 6;
    applyStepOutcome(run, {
      perfect: false,
      earned: row.earned,
      max: row.max,
      damage: dmg,
      label: "คลาดเคลื่อน · " + row.task.title,
      detail: ref?.feedback ?? "ตรวจสอบข้อกำหนดในใบส่งตรวจ"
    });
    sfx.warn();
    triggerHazardFlash();
    spawnPopup(`⚠ -${dmg}% INTEGRITY`, "danger");
  }

  sfx.setUrgent(run.integrity <= 35);
  run.selection = null;
  run.kitPicks = [];

  if (run.labEntries.length >= item.tasks.length) {
    advanceStageOrFinish();
  } else {
    render();
  }
}

document.addEventListener("submit", event => {
  const form = event.target.closest("#launch-form");
  if (!form) return;
  event.preventDefault();
  const fd = new FormData(form);
  launchMission({
    missionId: fd.get("missionId"),
    profile: fd.get("profile"),
    caseChoice: fd.get("caseChoice")
  });
});

document.addEventListener("click", event => {
  const btn = event.target.closest("[data-action]");
  if (!btn) return;
  const { action, value } = btn.dataset;

  if (action === "toggle-sound") {
    sfx.enabled = !sfx.enabled;
    prefs.sound = sfx.enabled;
    if (!sfx.enabled) sfx.setBgm(false);
    savePrefs();
    syncAudioBtns();
    if (sfx.enabled) sfx.tap();
    return;
  }

  if (action === "toggle-bgm") {
    const next = !sfx.bgmEnabled;
    if (next && !sfx.enabled) {
      sfx.enabled = true;
      prefs.sound = true;
    }
    prefs.bgm = next;
    sfx.setBgm(next, Boolean(run && run.integrity <= 35));
    savePrefs();
    syncAudioBtns();
    if (next) sfx.tap();
    return;
  }

  if (action === "go-lobby") {
    stopTimer();
    sfx.setBgm(false);
    syncAudioBtns();
    run = null;
    interstitial = null;
    sfx.tap();
    render();
    return;
  }

  if (!run) return;

  if (action === "enter-next-stage") {
    interstitial = null;
    sfx.equip();
    render();
    return;
  }

  if (action === "replay-random") {
    launchMission({
      missionId: run.missionId,
      profile: run.profile,
      caseChoice: run.randomCase ? "random" : pickRandomCase(run.caseId)
    });
    return;
  }

  if (action === "use-hint") {
    const target = nextHintTarget();
    if (target && useHint(run, target)) {
      sfx.hint();
      spawnPopup("💡 ไฮไลต์เป้าหมายแล้ว!", "good");
      render();
    }
    return;
  }

  const stage = currentStage(run);

  if (action === "pick-object") {
    sfx.tap();
    if (stage === "lab" && run.labEntries.length > 0 && !run.requestRead) {
      if (value === "request") {
        run.requestRead = true;
        run.selection = null;
        run.activeHint = null;
        sfx.equip();
        spawnPopup("📋 เปิดใบส่งตรวจแล้ว!", "good");
      } else {
        run.selection = value;
      }
      render();
      return;
    }
    run.selection = value;
    run.draft = null;
    render();
    return;
  }

  if (action === "clear-selection") {
    sfx.tap();
    run.selection = null;
    run.draft = null;
    render();
    return;
  }

  if (action === "ppe-decoy") {
    const decoy = ppeDecoys[value];
    if (decoy) {
      applyDecoyHit(run, value, decoy.title, decoy.feedback);
      sfx.danger();
      sfx.setUrgent(run.integrity <= 35);
      triggerHazardFlash();
      spawnPopup("☣ DECOY! -12%", "danger");
    }
    run.selection = null;
    render();
    return;
  }

  if (action === "ppe-step") {
    sfx.tap();
    run.draft = { stepId: value, answers: {} };
    render();
    return;
  }

  if (action === "ppe-answer") {
    const station = data.ppe.stations[stage === "don" ? 0 : 1];
    const steps = stationSteps(station, run.profile);
    const picked = steps.find(s => s.id === run.draft?.stepId);
    const criterion = picked?.criteria.find(c => run.draft.answers[c.id] === undefined);
    if (!criterion) return;
    run.draft.answers[criterion.id] = Number(value);
    const nextCrit = picked.criteria.find(c => run.draft.answers[c.id] === undefined);
    if (nextCrit) {
      sfx.tap();
      render();
    } else {
      commitPpeEntry(stage, { stepId: picked.id, answers: run.draft.answers, decoys: [...run.pendingDecoys] });
    }
    return;
  }

  if (action === "ppe-skip") {
    commitPpeEntry(stage, { stepId: null, answers: {}, decoys: [...run.pendingDecoys] });
    return;
  }

  if (action === "kit-toggle") {
    sfx.tap();
    run.kitPicks = run.kitPicks.includes(value)
      ? run.kitPicks.filter(id => id !== value)
      : [...run.kitPicks, value];
    if (run.activeHint === value) run.activeHint = null;
    render();
    return;
  }

  if (action === "kit-confirm") {
    commitLabEntry({ kit: [...run.kitPicks] });
    return;
  }

  if (action === "lab-select") {
    commitLabEntry({ selected: value });
    return;
  }

  if (action === "lab-choice") {
    commitLabEntry({ object: run.selection, choice: Number(value) });
  }
});

// Boot
async function boot() {
  try {
    data = bundled?.data ?? await (await fetch("../exam-simulator-data.json")).json();
    questionById = new Map(data.lab.questions.map(q => [q.id, q]));
    render();
  } catch (err) {
    appEl.innerHTML = `<div class="panel"><h2>ไม่สามารถโหลดฐานข้อมูลเกมได้</h2><p class="muted">โปรดเปิดผ่านเซิร์ฟเวอร์ในโฟลเดอร์หลัก (เช่น <code>python3 -m http.server 8765</code>) หรือเปิดไฟล์ <code>game-simulator/standalone.html</code></p></div>`;
  }
}

boot();
