import { kitUses, labCases, labScenarios, labSelectionGroup, labSelectionGroups, objects, ppeChoices, ppeDecoys, ppeObjects, ppeRubricDetails } from "./content.mjs";
import { scoreLab, scorePpe, stationSteps, sum } from "./scoring.mjs";

const main = document.querySelector("main");
const storeKey = "formative-lab-v1";
const labTestRevision = 5;
const labLearnRevision = 3;
const modeNames = { practice: "ฝึกตอบ", exam: "สอบจำลอง", learn: "เรียนทีละขั้น" };
const labLessonPhases = [
  { id: "select", title: "เลือกสิ่งส่งตรวจ" },
  { id: "collect", title: "เก็บและส่งสิ่งส่งตรวจ" }
];
const specimenExamples = {
  stool: "ในชุดฝึกนี้ใช้กับเคส Salmonella, Norovirus, Giardia และ C. difficile โดยภาชนะส่งอาจต่างกัน",
  throat: "ในชุดฝึกนี้ใช้กับการเพาะเชื้อ Group A Streptococcus จากคอ",
  serum: "ในชุดฝึกนี้ใช้กับการตรวจแอนติบอดี ASO titer",
  nasopharyngeal: "ในชุดฝึกนี้ใช้กับเคสไอกรน ไข้หวัดใหญ่ตามฤดูกาล และ RSV"
};
const sections = {
  ppe: { title: "สถานี PPE", desc: "ฝึกสวมและถอดอุปกรณ์ป้องกัน", alt: "หน้ากาก N95 แว่นครอบตา กระบังหน้า ถุงมือ ชุดป้องกัน และรองเท้าบูทบนโต๊ะฝึก" },
  lab: { title: "สถานี Lab", desc: "ฝึกจัดการสิ่งส่งตรวจ ตั้งแต่ใบส่งตรวจจนถึงส่งมอบ", alt: "ใบส่งตรวจ หลอดตัวอย่าง บัตรผู้ป่วย ฉลาก ถุงบรรจุ และกล่องขนส่งบนโต๊ะฝึก" }
};
const saved = readState();
const questionById = new Map();
const bundle = document.getElementById("simulator-bundle");
const bundled = bundle ? JSON.parse(bundle.textContent) : null;
let data;
let view;
let selection;
let draft;
let currentRoute;

function readState() {
  try {
    const parsed = JSON.parse(localStorage.getItem(storeKey));
    if (parsed?.attempts && parsed?.latest && parsed?.open) {
      const activeLab = parsed.attempts[parsed.open.lab];
      if (activeLab?.kind === "lab" && activeLab.revision !== labRevision(activeLab.mode)) delete parsed.open.lab;
      return parsed;
    }
  } catch {}
  return { attempts: {}, latest: {}, open: {} };
}

function persist() {
  try { localStorage.setItem(storeKey, JSON.stringify(saved)); } catch {}
}

function escape(value) {
  return String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}

function fileUrl(path, page) {
  return "../" + path.split("/").map(encodeURIComponent).join("/") + (page ? "#page=" + page : "");
}

function imageUrl(kind) {
  return bundled?.images[kind] ?? "./assets/" + kind + ".webp";
}

function pageLinks(item, source) {
  const links = [];
  if (item.pages?.length) links.push([fileUrl(data.sources[source], item.pages[0]), (source === "ppe" ? "รูบริก PPE" : "บันทึก Lab") + " หน้า " + item.pages.join(", ")]);
  for (const id of item.referenceIds ?? []) {
    const ref = data.lab.references[id];
    const pages = item.referencePages?.[id];
    links.push([ref.url ?? fileUrl(data.sources[ref.sourceId], pages?.[0]),
      ref.url && ref.publisher === "CDC" ? "CDC · " + ref.title : ref.publisher + (pages?.length ? " หน้า " + pages.join(", ") : "")]);
  }
  return links.length ? '<div class="references">' + links.map(([url, title]) => '<a href="' + escape(url) + '" target="_blank" rel="noopener">' + escape(title) + "</a>").join("") + "</div>" : "";
}

function button(text, action, value, style = "secondary", disabled = false) {
  return '<button type="button" class="btn ' + style + '" data-action="' + action + '" data-value="' + escape(value ?? "") + '"' + (disabled ? " disabled" : "") + ">" + escape(text) + "</button>";
}

function photo(kind, interactive = false, locked = false, donning = false, guide = {}) {
  const items = donning
    ? ["surgical-mask", "boots", "goggles", "household-gloves", "mask", "shield", "suit", "sneakers", "gloves"]
      .map(id => [id, ppeDecoys[id]?.title ?? objects.ppe[id]])
    : Object.entries(objects[kind]);
  const spots = interactive
    ? '<div class="hotspots">' + items.map(([id, label]) => {
      const target = guide.highlight === id && guide.next !== undefined;
      return '<button type="button" class="hotspot" data-action="' + (target ? "lesson-go" : "object") +
        '" data-value="' + (target ? guide.next : id) + '" aria-pressed="' + ((guide.highlight ?? selection) === id) + '"' +
        (target ? ' aria-label="' + escape(label + " · " + guide.actionLabel) + '"' : locked ? " disabled" : "") +
        '><span>' + escape(label) + '</span></button>';
    }).join("") + "</div>"
    : "";
  const asset = donning ? "ppe-donning" : kind;
  const alt = donning ? "โต๊ะอุปกรณ์เก้าชิ้นสำหรับเลือกเข้าสถานีสวม PPE" : sections[kind]?.alt ?? "ถาดอุปกรณ์สถานี Lab";
  const layout = donning ? " ppe-donning-board" : kind === "kit" ? " kit-tray" : "";
  return '<figure class="photo' + layout + (guide.highlight ? " guided-photo" : "") + '"><img src="' + imageUrl(asset) +
    '" alt="' + escape(alt) + '" width="1170" height="780">' + spots + "</figure>";
}

function formatScore(score, max) {
  return score === undefined ? "ยังไม่มีคะแนน" : score + " / " + max;
}

function home() {
  return '<section class="home-intro"><div><h1>ห้องฝึกปฏิบัติ<span>PPE &amp; Lab</span></h1><p>เลือกสถานีแล้วลงมือฝึกกับอุปกรณ์ในภาพ</p></div>' +
    '<aside class="summary" aria-label="คะแนนล่าสุด"><h2>คะแนนล่าสุด</h2><dl><div><dt>PPE</dt><dd>' + formatScore(saved.latest.ppe?.score, saved.latest.ppe?.max) + '</dd></div><div><dt>Lab</dt><dd>' + formatScore(saved.latest.lab?.score, saved.latest.lab?.max) + '</dd></div></dl></aside></section>' +
    '<section class="stations" aria-label="สถานีฝึก">' + Object.entries(sections).map(([id, section]) =>
      '<a class="station-card" href="#' + id + '"><figure class="card-image"><img src="' + imageUrl(id) + '" alt="" width="1170" height="780"></figure><div class="card-copy"><div><h2>' + section.title + '</h2><p>' + section.desc + '</p></div><span class="card-cta">เปิดสถานี</span></div></a>'
    ).join("") + "</section>";
}

function heading(title, desc) {
  return '<div class="page-title"><h1 tabindex="-1">' + escape(title) + '</h1>' + (desc ? '<p>' + escape(desc) + '</p>' : '') + '</div>';
}

function radios(name, legend, values) {
  return '<fieldset><legend>' + escape(legend) + '</legend><div class="segment">' +
    Object.entries(values).map(([value, title], i) =>
      '<label><input type="radio" name="' + name + '" value="' + escape(value) + '"' + (i === 0 ? " checked" : "") + '><span>' + escape(title) + '</span></label>'
    ).join("") + "</div></fieldset>";
}

function setup(kind) {
  const section = sections[kind];
  const hasDraft = Object.values(saved.attempts).some(run => run.kind === kind && !run.done &&
    (run.entries.length || run.lessonIndex || Object.values((run.rubric ?? run.labLesson)?.positions ?? {}).some(Boolean)) &&
    (kind !== "lab" || run.revision === labRevision(run.mode)));
  const settings = kind === "ppe"
    ? radios("profile", "แว่นสายตา", data.ppe.profiles)
    : radios("caseId", "กรณีจำลอง", { random: "สุ่มจาก " + Object.keys(labCases).length + " เคส",
      ...Object.fromEntries(Object.entries(labCases).map(([id, item]) => [id, item.title])) });
  return heading(section.title, section.desc) + '<div class="split"><div>' + photo(kind) + '</div>' +
    '<form class="panel setup" data-setup="' + kind + '"><h2>ตั้งค่าการฝึก</h2>' +
    radios("mode", "โหมด", kind === "ppe" ? { ...modeNames, learn: "เรียนรูบริกทีละขั้น" } : modeNames) + settings +
    '<p>เรียนทีละขั้นเพื่อดูวิธีที่ถูกต้องก่อน ฝึกตอบเพื่อรับเฉลยทันที หรือสอบจำลองเพื่อดูผลหลังส่ง</p>' +
    (hasDraft ? '<p>มีงานค้าง เลือกการตั้งค่าเดิมเพื่อฝึกต่อ</p>' : '') +
    '<div class="actions"><button class="btn primary" type="submit">เริ่มหรือฝึกต่อ</button>' +
    (kind === "lab" ? button("แบบทบทวน 24 ข้อ", "quiz") : "") + '</div></form></div>';
}

function labRevision(mode) {
  return mode === "learn" ? labLearnRevision : labTestRevision;
}

function runKey(kind, mode, profile, caseId, random) {
  const key = [kind === "lab" ? kind + "-v" + labRevision(mode) : kind, mode, profile ?? caseId ?? ""].join(":");
  return random ? key + ":random" : key;
}

function start(kind, mode, profile, caseId, random = false) {
  const key = runKey(kind, mode, profile, caseId, random);
  const old = saved.attempts[key];
  if (!old || (old.done && mode !== "learn")) {
    saved.attempts[key] = { kind, mode, profile, caseId, phase: 0, entries: [], done: false, feedback: false };
    if (kind === "lab") saved.attempts[key].revision = labRevision(mode);
    if (random) saved.attempts[key].random = true;
  }
  selection = saved.attempts[key].selection ?? null;
  draft = saved.attempts[key].draft ?? null;
  saved.open[kind === "quiz" ? "lab" : kind] = key;
  persist();
  redraw(true);
}

function startRandomLab(mode, next = false) {
  const draws = saved.labDraws ??= {};
  const draw = draws[mode] ??= { seen: [], last: null };
  const prior = saved.attempts[runKey("lab", mode, null, draw.last, true)];
  if (!next && prior && !prior.done) {
    start("lab", mode, null, draw.last, true);
    return;
  }

  const ids = Object.keys(labCases);
  let eligible = ids.filter(id => !draw.seen.includes(id));
  if (!eligible.length) {
    draw.seen = [];
    eligible = ids.filter(id => id !== draw.last);
  }
  const caseId = eligible[Math.floor(Math.random() * eligible.length)];
  draw.seen.push(caseId);
  draw.last = caseId;
  start("lab", mode, null, caseId, true);
}

function redraw(focus = false) {
  let route = location.hash.slice(1);
  if (!Object.hasOwn(sections, route)) route = "home";
  const routeChanged = route !== currentRoute;
  currentRoute = route;
  document.querySelectorAll("[data-nav]").forEach(link => {
    if (link.dataset.nav === route) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  const key = saved.open[route];
  view = key && saved.attempts[key];
  if (routeChanged) {
    selection = view?.selection ?? null;
    draft = view?.draft ?? null;
  }
  main.innerHTML = route === "home" ? home() : view ? work(view) : setup(route);
  if (focus) {
    const anchor = main.querySelector("[data-focus]") ?? main.querySelector("h1") ?? main;
    anchor.setAttribute("tabindex", "-1");
    anchor.focus({ preventScroll: true });
    const position = anchor.getBoundingClientRect();
    if (position.bottom > innerHeight || position.top < 0) anchor.scrollIntoView({ block: "nearest" });
  }
}

function work(run) {
  if (run.mode === "learn") return run.kind === "ppe" ? ppeRubric(run) : labLesson(run);
  if (run.kind === "ppe") return ppeWork(run);
  if (run.kind === "lab") return labWork(run);
  return quizWork(run);
}

function workHeader(kind, mode, title, note, index, max) {
  return '<a class="sub-link" href="#' + kind + '" data-action="setup">ตั้งค่าสถานี</a>' +
    heading(title, note) + '<div class="workbench-toolbar"><p>' + modeNames[mode] + '</p>' +
    '<div class="progress-area"><progress aria-label="ความคืบหน้า" max="' + max + '" value="' + index + '"></progress><span>' + index + ' / ' + max + '</span></div></div>';
}

function orderedOptions(values, key) {
  const slot = Array.from(key).reduce((total, letter) => total + letter.codePointAt(0), 0) % values.length;
  const options = values.map((text, value) => ({ text, value }));
  return options.slice(slot).concat(options.slice(0, slot));
}

function choices(list, action, selected) {
  return '<div class="choice-list">' + list.map(option =>
    '<button type="button" class="choice" data-action="' + action + '" data-value="' + escape(option.value) + '"' +
    (selected === undefined ? "" : ' aria-pressed="' + (String(selected) === String(option.value)) + '"') +
    ">" + escape(option.text) + "</button>"
  ).join("") + "</div>";
}

function feedbackBox(positive, title, body) {
  return '<div class="feedback' + (positive ? '' : ' miss') + '"><strong>' + escape(title) + '</strong><p>' + escape(body) + '</p></div>';
}

function stationContext(run, phase = run.phase) {
  const station = data.ppe.stations[phase];
  const steps = stationSteps(station, run.profile);
  const countBefore = data.ppe.stations.slice(0, phase).reduce((n, item) => n + stationSteps(item, run.profile).length, 0);
  const entries = run.entries.slice(countBefore, countBefore + steps.length);
  const rows = scorePpe(steps, entries, run.profile, data.ppe.practiceRatingMultipliers);
  const used = new Set(entries.map(entry => entry.stepId).filter(Boolean));
  return { station, steps, entries, rows, used };
}

function ppeWork(run) {
  if (run.done) return ppeResult(run);
  const { station, steps, entries, rows, used } = stationContext(run);
  const donning = run.phase === 0;
  const complete = entries.length === steps.length;
  const showing = run.feedback;
  const next = showing ? rows[entries.length - 1] : null;
  const equipmentNotice = run.decoyNotice ? ppeDecoys[run.decoyNotice] : null;
  const selectedDecoy = donning && selection ? ppeDecoys[selection] : null;
  const actionCandidates = selection ? steps.filter(step => ppeObjects[selection]?.includes(step.id) && !used.has(step.id)) : [];
  const picked = steps.find(step => step.id === draft?.stepId);
  const criterion = picked?.criteria.find(entry => draft.answers[entry.id] === undefined);
  let controls;

  if (equipmentNotice) {
    controls = '<h2 data-focus>ลองเลือกอุปกรณ์อีกครั้ง</h2>' +
      feedbackBox(false, equipmentNotice.title, equipmentNotice.feedback) + pageLinks(equipmentNotice, "ppe") +
      '<div class="actions toolbar-actions">' + button("กลับไปเลือกอุปกรณ์", "ppe-decoy-continue", "", "primary") + '</div>';
  } else if (showing && next) {
    controls = '<h2 data-focus>ผลของขั้นนี้</h2>' + ppeFeedback(next) +
      '<div class="actions toolbar-actions">' + button(complete ? (run.phase === 0 ? "ไปขั้นถอด PPE" : "ดูผลคะแนน") : "ฝึกต่อ", "ppe-continue", "", "primary") + '</div>';
  } else if (complete) {
    controls = '<h2 data-focus>บันทึกครบทุกขั้นแล้ว</h2><p>เมื่อพร้อม ให้ยืนยันเพื่อดำเนินการต่อ</p><div class="actions toolbar-actions">' +
      button(run.phase === 0 ? "ยืนยันและไปขั้นถอด PPE" : "ส่งคำตอบและดูคะแนน", "ppe-continue", "", "primary") + '</div>';
  } else if (criterion) {
    const [prompt, ...alternatives] = ppeChoices[criterion.id];
    const speak = donning && !draft.spoken;
    controls = '<h2 data-focus>' + escape(picked.title) + '</h2><p>' + escape(prompt) + '</p>' + (speak
      ? '<p class="muted">พูดบอกผู้คุมสอบว่าคุณจะทำอย่างไร พร้อมทำท่าตาม แล้วกดเมื่อพูดจบ</p>' +
        '<p class="muted">ระบบให้คะแนนจากตัวเลือกและไม่บันทึกเสียง</p><div class="actions toolbar-actions">' + button("พูดจบแล้ว", "ppe-spoken", "", "primary") + '</div>'
      : (donning ? '<p class="muted">เลือกวิธีที่ตรงกับสิ่งที่คุณพูดและสาธิต</p>' : '') +
        choices(orderedOptions([correctPpeText(criterion), ...alternatives], criterion.id), "ppe-technique")) +
      '<div class="actions toolbar-actions">' + button("เลือกอุปกรณ์ใหม่", "clear-selection") + '</div>';
  } else if (selectedDecoy) {
    controls = '<h2 data-focus>' + escape(selectedDecoy.title) + '</h2><p>จะใช้อุปกรณ์ชิ้นนี้ในขั้นนี้หรือไม่?</p>' +
      '<div class="actions toolbar-actions">' + button("ยืนยันการเลือก", "ppe-decoy", selection, "primary") +
      button("เลือกอุปกรณ์ใหม่", "clear-selection") + '</div>';
  } else if (selection) {
    const label = objects.ppe[selection] ?? "ตรวจความเรียบร้อย";
    controls = '<h2 data-focus>' + escape(label) + '</h2>' +
      (actionCandidates.length
        ? '<p>เลือกการกระทำที่จะทำในขั้นนี้</p>' + choices(actionCandidates.map(step => ({ text: step.title, value: step.id })), "ppe-step")
        : '<p>ไม่มีการกระทำที่เหลือสำหรับอุปกรณ์ชิ้นนี้</p>');
  } else {
    controls = '<h2 data-focus>เลือกอุปกรณ์สำหรับขั้นถัดไป</h2><p>' + (donning
      ? "เลือกอุปกรณ์จากภาพ แล้วพูดและทำท่าตามเหมือนสอบปฏิบัติ"
      : "เลือกอุปกรณ์จากภาพ แล้วตอบคำถามวิธีถอด") + '</p>' +
      (run.pendingDecoys?.length ? '<p role="status" class="muted">บันทึกการเลือกแล้ว</p>' : '');
  }
  if (!showing && !complete && !picked && !selectedDecoy && !equipmentNotice) {
    controls += '<div class="actions toolbar-actions">' + button("ข้ามขั้นนี้", "ppe-skip") + '</div>';
  }

  const locked = showing || complete || Boolean(equipmentNotice);
  return workHeader("ppe", run.mode, station.title, data.ppe.profiles[run.profile], entries.length, steps.length) +
    '<div class="split"><div>' + photo("ppe", true, locked, donning) +
    '<div class="control-line"><p class="photo-caption">โต๊ะอุปกรณ์จำลอง</p>' +
    (steps.some(step => step.id === "don-final-check") ? button("ตรวจความเรียบร้อยของอุปกรณ์", "object", "check", "secondary", locked || used.has("don-final-check")) : "") +
    '</div></div><section class="panel">' + controls + ppeLog(rows, entries.length, run.mode === "practice") + '</section></div>';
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

function ppeFeedback(row) {
  const score = String(row.earned) + " คะแนน";
  const message = row.sequence
    ? "เลือกขั้นถูกลำดับ"
    : "ขั้นที่คาดไว้คือ " + row.expected.title + (row.selected ? " · คุณเลือก " + row.selected.title : " · คุณข้ามขั้นนี้");
  const technique = row.criteria.map(entry => '<li><p>' +
    escape(entry.technique ? "วิธีถูกต้อง" : "ทบทวนวิธี") + ' <span class="muted">· ' + entry.earned + ' คะแนน</span></p><p>' +
    escape((row.selected?.id.startsWith("don-") ? "ตัวอย่างคำพูด · จะ" : "") + correctPpeText(entry.criterion)) + '</p></li>').join("");
  const decoys = row.decoys.map(id => ppeDecoys[id]?.title).filter(Boolean);
  return feedbackBox(row.sequence && !decoys.length && row.criteria.every(entry => entry.technique), score, message) +
    (decoys.length ? '<p class="warning">อุปกรณ์ที่ยืนยันก่อนเลือกใหม่ · ' + escape(decoys.join(", ")) + '</p>' : "") +
    (technique ? '<ul class="review-list">' + technique + '</ul>' : "") +
    pageLinks(row.selected ?? row.expected, "ppe");
}

function ppeLog(rows, count, reveal) {
  if (!count) return "";
  return '<details class="review"><summary>ขั้นที่บันทึกแล้ว (' + count + ')</summary><ol class="review-list">' +
    rows.slice(0, count).map(row => '<li>' + escape(row.selected?.title ?? "ข้ามขั้น") + (reveal ? ' · ' + row.earned + ' คะแนน' : '') + '</li>').join("") + '</ol></details>';
}

function ppeResult(run) {
  const phases = data.ppe.stations.map((station, index) => stationContext(run, index));
  const totals = phases.map(phase => sum(phase.rows));
  return heading("ผลการฝึก PPE", modeNames[run.mode] + " · " + data.ppe.profiles[run.profile]) +
    '<div class="split"><div>' + photo("ppe") + '</div><section class="panel"><h2>คะแนนรวม</h2><p class="result-score">' +
    (totals[0] + totals[1]) + ' / 100</p><p>สวม PPE ' + totals[0] + ' / 50 · ถอด PPE ' + totals[1] +
    ' / 50</p><p class="muted">พลาดอุปกรณ์ ลำดับ หรือวิธีปฏิบัติอย่างเดียวได้ครึ่งคะแนน พลาดมากกว่าหนึ่งด้านได้ 0</p>' +
    phases.map(({ station, rows }) => '<details class="review"><summary>ทบทวนการ' + escape(station.title) + '</summary><ol class="review-list">' +
      rows.map(row => '<li>' + ppeFeedback(row) + '</li>').join("") + '</ol></details>').join("") + resultActions() + '</section></div>';
}

function rubricItem(criterion) {
  const points = criterion.sourcePoints ?? criterion.points;
  const score = typeof points === "number" ? points + " คะแนน" :
    Object.entries(data.ppe.profiles).map(([id, label]) =>
      label + " " + (points[id] === null ? "ข้ามเกณฑ์นี้" : points[id] + " คะแนน")).join(" · ");
  return '<li><span>' + escape(ppeRubricDetails[criterion.id] ?? criterion.text) + '</span>' +
    '<small class="rubric-points">' + escape(score) + '</small></li>';
}

function rubricState(run) {
  if (run.rubric) return run.rubric;
  const [donning, doffing] = data.ppe.stations;
  const previous = run.lessonIndex ?? 0;
  const inDoffing = previous >= donning.steps.length;
  run.rubric = {
    station: inDoffing ? doffing.id : donning.id,
    positions: inDoffing
      ? { [doffing.id]: run.done ? doffing.steps.length : previous - donning.steps.length }
      : { [donning.id]: previous }
  };
  // Older PPE lessons stored one index and a single completion flag.
  delete run.lessonIndex;
  run.done = false;
  return run.rubric;
}

function ppeRubric(run) {
  const state = rubricState(run);
  const station = data.ppe.stations.find(item => item.id === state.station);
  const { steps } = station;
  const index = state.positions[station.id] ?? 0;
  const header = workHeader("ppe", run.mode, station.title, "", Math.min(index + 1, steps.length), steps.length) +
    lessonPicker("rubric-phase", data.ppe.stations, station.id, "เลือกบทเรียน PPE");
  const report = '<a href="' + escape(fileUrl(data.sources.ppe)) + '" target="_blank" rel="noopener">เปิดรูบริกฉบับเต็ม</a>';
  if (index === steps.length) {
    return header +
      '<div class="split"><div>' + photo("ppe") + '</div><section class="panel"><h2 data-focus>ดูครบทุกขั้นแล้ว</h2>' +
      '<div class="actions toolbar-actions">' + button("กลับไปขั้นสุดท้าย", "lesson-go", steps.length - 1) +
      button("เริ่มจากขั้นแรก", "lesson-go", 0, "primary") + '</div><div class="references">' + report + '</div></section></div>';
  }

  const step = steps[index];
  const object = Object.keys(objects.ppe).find(id => ppeObjects[id].includes(step.id));
  const actionLabel = index === steps.length - 1 ? "จบบทเรียน" : "ขั้นถัดไป";
  const scene = object ? photo("ppe", true, true, false, { highlight: object, next: index + 1, actionLabel }) : photo("ppe");
  const hint = object ? "แตะอุปกรณ์ที่ไฮไลต์ หรือกด " + actionLabel : "อ่านเกณฑ์แล้วกด " + actionLabel;
  const scoreNote = step.id === "doff-shield"
    ? '<p class="muted">โหมดสอบจำลองใช้ 5 คะแนนสำหรับผู้สวมแว่นสายตา เพื่อให้การถอดรวมเป็น 50 คะแนน</p>' : "";
  const stepList = '<ol class="lesson-index">' + steps.map((item, i) =>
    '<li>' + button(item.title, "lesson-go", i, "secondary", i === index) + '</li>'
  ).join("") + '</ol>';
  return header +
    '<div class="split"><div>' + scene + '<p class="photo-caption">' + hint + '</p></div>' +
    '<section class="panel"><h2 data-focus>' + escape(step.title) + '</h2><ul class="rubric-criteria">' +
    step.criteria.map(rubricItem).join("") + '</ul>' + scoreNote + pageLinks(step, "ppe") +
    '<div class="actions toolbar-actions">' + button("ย้อนกลับ", "lesson-go", index - 1, "secondary", index === 0) +
    button(actionLabel, "lesson-go", index + 1, "primary") + '</div>' +
    '<details class="review rubric-index"><summary>เลือกดูขั้นอื่น</summary>' + stepList + '<p class="references">' + report +
    '</p></details></section></div>';
}

function lessonPicker(action, phases, active, label, additional = "") {
  return '<div class="actions lesson-phases" role="group" aria-label="' + escape(label) + '">' +
    phases.map(item => '<button type="button" class="btn ' + (item.id === active ? "primary" : "secondary") +
      '" data-action="' + action + '" data-value="' + item.id + '" aria-pressed="' + (item.id === active) + '">' +
      escape(item.title) + '</button>').join("") + additional + '</div>';
}

function labLessonState(run) {
  if (run.labLesson) {
    const state = run.labLesson;
    if (!state.fullFlow) {
      const prior = state.positions.collect ?? 0;
      state.positions.collect = ({ 8: 11, 9: 12, 10: 14, 11: 15 })[prior] ?? prior;
      state.fullFlow = true;
    }
    return state;
  }
  const tasks = labCases[run.caseId].tasks;
  const past = run.lessonIndex ?? 0;
  const selectionIndex = tasks.findIndex(task => task.specimen);
  const phase = run.done || (past > 0 && past !== selectionIndex) ? "collect" : "select";
  const collectionLength = tasks.filter(task => !labSelectionGroup(task)).length;
  const position = phase === "select" ? Number(past === selectionIndex)
    : run.done ? collectionLength : past - Number(past > selectionIndex);
  run.labLesson = { phase, positions: { [phase]: position } };
  if (run.done) run.labLesson.fullFlow = true;
  delete run.lessonIndex;
  run.done = false;
  return labLessonState(run);
}

function labLessonSteps(labCase, phase) {
  if (phase === "select") {
    return [
      {
        title: "อ่านวิธีตรวจและรายการตรวจ",
        scene: "lab",
        object: "request",
        directions: ["ดูวิธีตรวจและสิ่งที่ต้องการตรวจหาในใบส่งตรวจ แล้วใช้ข้อมูลทั้งสองอย่างเพื่อเลือกสิ่งส่งตรวจ"],
        reference: questionById.get("lab-doe-coordinate")
      },
      ...labCase.tasks.filter(labSelectionGroup).map(task => {
        const answer = task.specimen ?? task.answer;
        const group = labSelectionGroups[labSelectionGroup(task)];
        return {
          ...task,
          title: task.specimen ? "เทียบตัวเลือกสิ่งส่งตรวจ" : task.title,
          directions: ["สำหรับใบส่งตรวจนี้ เลือก " + group.choices[answer]],
          explanation: task.feedback,
          reference: task
        };
      })
    ];
  }
  return labCase.tasks.filter(task => !labSelectionGroup(task)).map(task => {
    const reference = task.questionId ? questionById.get(task.questionId) : task;
    return {
      title: task.title,
      scene: task.scene ?? "lab",
      object: task.object,
      kit: task.kit,
      directions: task.kit ? task.kit.map(id => objects.kit[id]) : [task.choices[0]],
      explanation: reference.feedback,
      reference
    };
  });
}

function labLesson(run) {
  const state = labLessonState(run);
  const labCase = labCases[run.caseId];
  const phase = labLessonPhases.find(item => item.id === state.phase);
  const steps = labLessonSteps(labCase, phase.id);
  const index = state.positions[phase.id] ?? 0;
  const header = workHeader("lab", run.mode, phase.title, labCase.title, Math.min(index + 1, steps.length), steps.length) +
    lessonPicker("lab-lesson-phase", labLessonPhases, phase.id, "เลือกบทเรียน Lab",
      run.random ? button("สุ่มเคสถัดไป", "lab-random-next") : "");
  if (index === steps.length) {
    return header +
      '<div class="split"><div>' + photo(run.kind) + '</div><section class="panel"><h2 data-focus>เรียนครบทุกขั้นแล้ว</h2>' +
      '<div class="actions toolbar-actions">' +
      button("ไปสอบจำลอง", "lesson-exam", "", "primary") + button("เรียนใหม่", "lesson-go", 0) + '</div></section></div>';
  }
  const step = steps[index];
  const groupId = labSelectionGroup(step);
  const group = labSelectionGroups[groupId];
  const answer = step.specimen ?? step.answer;
  const preview = state.preview ?? answer;
  const actionLabel = index === steps.length - 1 ? "จบบทเรียน" : "ขั้นถัดไป";
  const scene = step.kit ? kitTray(step.kit, "inspect-kit") : group ? labTray(groupId, preview, true)
    : photo(step.scene, true, true, false, { highlight: step.object, next: index + 1, actionLabel });
  const caption = step.kit ? "แตะอุปกรณ์เพื่อดูหน้าที่ของแต่ละชิ้น" : groupId === "medium" ? "แตะเพื่อเปรียบเทียบ โดยดูชื่อสื่อบนฉลาก" :
    group ? "แตะตัวเลือกในภาพเพื่อเปรียบเทียบ" : "แตะ " + objects[step.scene][step.object] + " หรือกด " + actionLabel;
  const previewCopy = step.kit && state.kitPreview ? [objects.kit[state.kitPreview], kitUses[state.kitPreview]] :
    group ? [group.choices[preview], preview === answer ? "ตรงกับใบส่งตรวจของเคสนี้" : (group.comparisons ?? specimenExamples)[preview]] : null;
  const comparison = previewCopy ? '<div class="specimen-comparison"><h3 data-focus>' + escape(previewCopy[0]) +
    '</h3><p>' + escape(previewCopy[1]) + '</p></div>' : "";
  const whatToDo = '<ol class="lesson-directions">' + step.directions.map(line => '<li>' + escape(line) + '</li>').join("") + '</ol>';
  const reference = pageLinks(step.reference, run.kind);
  const jump = '<details class="review"><summary>ดูทุกขั้น</summary><ol class="lesson-index">' +
    steps.map((item, i) => '<li>' + button(item.title, "lesson-go", i, "secondary", i === index) + '</li>').join("") + '</ol></details>';
  return header +
    '<div class="split"><div>' + scene + '<p class="photo-caption">' + escape(caption) + '</p>' +
    (phase.id === "select" ? wastePreview() : "") + '</div>' +
    '<section class="panel"><details class="review case-details" open><summary>ใบส่งตรวจจำลอง</summary>' + caseSheet(labCase) + '</details>' +
    '<h2' + (previewCopy ? "" : " data-focus") + '>' + escape(step.title) + '</h2>' + whatToDo +
    (step.explanation ? '<p class="muted">' + escape(step.explanation) + '</p>' : '') + comparison +
    reference + '<div class="actions toolbar-actions">' + button("ย้อนกลับ", "lesson-go", index - 1, "secondary", index === 0) +
    button(actionLabel, "lesson-go", index + 1, "primary") + '</div>' + jump + '</section></div>';
}

function caseSheet(item) {
  return '<dl class="case-sheet"><dt>ผู้ป่วย</dt><dd>' + escape(item.patient) + '</dd><dt>วิธีตรวจ</dt><dd>' +
    escape(item.test) + '</dd><dt>รายการตรวจ</dt><dd>' + escape(item.target) + '</dd><dt>ข้อกำหนดแล็บ</dt><dd>' +
    escape(item.requirements) + '</dd><dt>การนำส่ง</dt><dd>' + escape(item.delivery) + '</dd></dl>';
}

function wastePreview() {
  return '<div class="waste-preview" role="group" aria-label="ถุงขยะในสถานี" style="--kit-picture:url(' + imageUrl("kit") + ')">' +
    ["infectious", "general"].map(id =>
      '<details><summary><span class="waste-thumb ' + id + '" aria-hidden="true"></span><span>' +
      escape(objects.kit[id]) + '</span></summary><p>' + escape(kitUses[id]) + '</p></details>'
    ).join("") + '</div>';
}

function kitTray(picked, action, locked = false) {
  return '<figure class="photo kit-tray"><img src="' + imageUrl("kit") +
    '" alt="ถาดอุปกรณ์เตรียมเก็บ แยกขยะ ติดฉลาก และบรรจุสิ่งส่งตรวจ" width="1170" height="780">' +
    '<div class="hotspots">' + Object.entries(objects.kit).map(([id, label]) =>
      '<button type="button" class="hotspot" data-action="' + action + '" data-value="' + id + '" aria-pressed="' +
      picked.includes(id) + '"' + (locked ? " disabled" : "") + '><span>' + escape(label) + '</span></button>'
    ).join("") + '</div></figure>';
}

function labTray(groupId, recorded, inspect = false) {
  const group = labSelectionGroups[groupId];
  return '<figure class="photo lab-tray ' + (groupId === "specimen" ? "specimen-tray" : "") + '"><img src="' + imageUrl(group.asset) +
    '" alt="' + escape("ถาดตัวเลือก" + group.title) + '" width="1170" height="780">' +
    '<div class="hotspots">' + Object.entries(group.choices).map(([id, title]) =>
      '<button type="button" class="hotspot" data-action="' + (inspect ? "inspect-lab-choice" : "lab-selection") + '" data-value="' + id + '"' +
      (recorded ? ' aria-pressed="' + (recorded === id) + '"' + (inspect ? "" : " disabled") : '') +
      '><span>' + escape(title) + '</span></button>'
    ).join("") + '</div></figure>';
}

function labWork(run) {
  const item = labCases[run.caseId];
  const rows = scoreLab(item.tasks, run.entries);
  const complete = run.entries.length === item.tasks.length;
  if (run.done) {
    return heading("ผลการฝึก Lab", modeNames[run.mode] + " · " + item.title) +
      '<div class="split"><div>' + photo("lab") + '</div><section class="panel"><h2>คะแนนรวม</h2><p class="result-score">' +
      sum(rows) + ' / ' + rows.reduce((max, row) => max + row.max, 0) + '</p><p>สิ่งส่งตรวจ อุปกรณ์เก็บ และสื่อหรือภาชนะนำส่งได้อย่างละ 1 คะแนน การจัดชุดอุปกรณ์และแต่ละขั้นปฏิบัติได้สูงสุดขั้นละ 2 คะแนน</p>' +
      '<details class="review" open><summary>ทบทวนทีละขั้น</summary><ol class="review-list">' +
      rows.map(row => '<li><strong>' + escape(row.task.title) + '</strong>' + labFeedback(row) + '</li>').join("") +
      '</ol></details>' + resultActions(run.random) + '</section></div>';
  }

  const index = run.entries.length;
  const task = item.tasks[index];
  const needsRequest = index > 0 && !run.requestRead && !run.feedback;
  let controls;
  if (needsRequest) {
    controls = '<h2 data-focus>อ่านใบส่งตรวจ</h2><p>เลือกใบส่งตรวจบนโต๊ะเพื่อเปิดข้อมูลผู้ป่วยจำลอง</p>' +
      (selection ? '<p role="status" class="warning">ใบส่งตรวจอยู่บนคลิปบอร์ด</p>' : '');
  } else if (run.feedback) {
    controls = '<h2 data-focus>ผลของขั้นนี้</h2>' + labFeedback(rows[index - 1]) +
      '<div class="actions toolbar-actions">' + button(complete ? "ดูผลคะแนน" : "ฝึกต่อ", "lab-continue", "", "primary") + '</div>';
  } else if (complete) {
    controls = '<h2 data-focus>พร้อมส่งคำตอบ</h2><p>บันทึกการปฏิบัติครบทุกขั้นแล้ว</p><div class="actions toolbar-actions">' +
      button("ส่งคำตอบและดูคะแนน", "lab-continue", "", "primary") + '</div>';
  } else if (task.kit) {
    const picked = run.kitPicks ?? [];
    controls = '<h2 data-focus>' + escape(task.title) + '</h2><p>' + escape(task.prompt) + '</p>' +
      '<p class="muted" role="status">เลือกแล้ว ' + picked.length + ' ชิ้น</p>' +
      '<div class="actions toolbar-actions">' + button("ยืนยันชุดอุปกรณ์", "kit-confirm", "", "primary", !picked.length) + '</div>';
  } else if (labSelectionGroup(task)) {
    controls = '<h2 data-focus>' + escape(task.title) + '</h2><p>ดูรายการตรวจและข้อกำหนดของแล็บ แล้วเลือกจากภาพ</p>';
  } else {
    controls = '<h2 data-focus>' + escape(task.title) + '</h2><p>' + escape(task.prompt) + '</p>';
    if (task.collection) {
      const picks = run.entries.flatMap((entry, i) => {
        const groupId = labSelectionGroup(item.tasks[i]);
        return groupId ? [labSelectionGroups[groupId].choices[entry.selected]] : [];
      });
      controls += '<p class="muted">รายการที่เลือก · ' + escape(picks.join(" · ")) + '</p>';
    }
    if (selection) controls += '<p class="muted">เลือกแล้ว · ' + escape(objects[task.scene ?? "lab"][selection]) + '</p><h3 class="toolbar-actions">' +
      escape(task.question) + '</h3>' + choices(orderedOptions(task.choices, run.caseId + index), "lab-choice");
  }

  const sceneTask = run.feedback ? item.tasks[index - 1] : task;
  const tray = run.requestRead && labSelectionGroup(sceneTask);
  const kit = run.requestRead && sceneTask?.kit;
  const sceneKind = sceneTask?.scene ?? "lab";
  const scene = kit ? kitTray(run.feedback ? run.entries[index - 1].kit : run.kitPicks ?? [], "kit-toggle", run.feedback) :
    tray ? labTray(tray, run.feedback ? run.entries[index - 1].selected : null) : photo(sceneKind, true, run.feedback || complete);
  const caption = kit || sceneKind === "kit" ? "ถาดอุปกรณ์สถานี Lab" : tray ? "ตัวเลือก" + labSelectionGroups[tray].title :
    sceneKind === "ppe" ? "โต๊ะอุปกรณ์ PPE" : "โต๊ะสิ่งส่งตรวจจำลอง";
  const title = run.random && !run.requestRead ? "เคส Lab แบบสุ่ม" : item.title;
  return workHeader("lab", run.mode, title, labScenarios[run.caseId], index, item.tasks.length) +
    '<div class="split"><div>' + scene + '<p class="photo-caption">' + caption + '</p></div>' +
    '<section class="panel">' + (run.requestRead ? '<details class="review case-details"' +
      (index <= 2 || labSelectionGroup(task) || task?.collection || task?.object === "cooler" ? ' open' : '') +
      '><summary>ใบส่งตรวจจำลอง</summary>' + caseSheet(item) + '</details>' : '') +
    controls + '</section></div>';
}

function labFeedback(row) {
  const { task, entry } = row;
  const reference = task.questionId ? questionById.get(task.questionId) : task;
  if (task.kit) {
    const missing = row.missing.map(id => objects.kit[id]);
    const extra = row.extra.map(id => objects.kit[id]);
    const message = missing.length || extra.length ? "ตรวจรายการที่ยังขาดหรือเลือกเกิน" : "เลือกชุดอุปกรณ์ครบ";
    return feedbackBox(row.earned === row.max, row.earned + " / " + row.max + " คะแนน", message) +
      (missing.length ? '<p>ยังขาด · ' + escape(missing.join(", ")) + '</p>' : '') +
      (extra.length ? '<p>เลือกเกิน · ' + escape(extra.join(", ")) + '</p>' : '') +
      '<p>' + escape(reference.feedback) + '</p>' + pageLinks(reference, "lab");
  }
  const equipment = objects[task.scene ?? "lab"];
  const group = labSelectionGroups[labSelectionGroup(task)];
  const expected = group
    ? "คำตอบ · " + group.choices[task.specimen ?? task.answer]
    : "จุดที่เลือกในภาพ · " + equipment[task.object] + " | วิธีปฏิบัติ · " + task.choices[0];
  const actual = group
    ? group.choices[entry.selected]
    : equipment[entry.object] + " | " + task.choices[entry.choice];
  return feedbackBox(row.earned === row.max, row.earned + " / " + row.max + " คะแนน", expected) +
    '<p class="muted">คุณเลือก · ' + escape(actual) + '</p><p>' + escape(reference.feedback) + '</p>' + pageLinks(reference, "lab");
}

function quizWork(run) {
  const questions = data.lab.questions;
  const index = run.entries.length;
  if (run.done) {
    const correct = run.entries.filter((entry, i) => entry === questions[i].answer).length;
    return heading("ผลแบบทบทวน Lab") + '<div class="split"><div>' + photo("lab") +
      '</div><section class="panel"><h2>ตอบถูก</h2><p class="result-score">' + correct + ' / ' + questions.length +
      '</p><details class="review"><summary>เฉลยทั้งหมด</summary><ol class="review-list">' +
      questions.map((question, i) => '<li><strong>' + escape(question.prompt) + '</strong>' + quizFeedback(question, run.entries[i]) + '</li>').join("") +
      '</ol></details>' + resultActions() + '</section></div>';
  }

  const question = questions[run.feedback ? index - 1 : index];
  return workHeader("lab", run.mode, "แบบทบทวน Lab", "", index, questions.length) + '<div class="split"><div>' + photo("lab") +
    '</div><section class="panel"><h2 data-focus>' + escape(question.prompt) + '</h2>' +
    (run.feedback
      ? quizFeedback(question, run.entries[index - 1]) + '<div class="actions toolbar-actions">' +
        button(index === questions.length ? "ดูผลคะแนน" : "ข้อต่อไป", "quiz-continue", "", "primary") + '</div>'
      : choices(Object.entries(question.options).map(([value, text]) => ({ value, text })), "quiz-choice")) + '</section></div>';
}

function quizFeedback(question, reply) {
  return feedbackBox(reply === question.answer, reply === question.answer ? "ถูกต้อง" : "เฉลย",
    question.options[question.answer]) + "<p>" + escape(question.feedback) + "</p>" + pageLinks(question, "lab");
}

function resultActions(random = false) {
  return '<div class="actions toolbar-actions">' + (random ? button("สุ่มเคสถัดไป", "lab-random-next", "", "primary") :
    button("ฝึกอีกครั้ง", "restart", "", "primary")) + (random ? button("เลือกเคส", "setup") : "") +
    '<a class="btn secondary" href="#home">หน้าหลัก</a></div>';
}

function finish(run, score, max) {
  run.done = true;
  if (run.kind !== "quiz") saved.latest[run.kind] = { score, max };
}

function commitPpe(entry) {
  view.entries.push({ ...entry, decoys: view.pendingDecoys ?? [] });
  delete view.pendingDecoys;
  view.feedback = view.mode === "practice";
  selection = null;
  draft = null;
}

main.addEventListener("submit", event => {
  const kind = event.target.dataset.setup;
  if (!kind) return;
  event.preventDefault();
  const values = new FormData(event.target);
  selection = null;
  draft = null;
  const mode = values.get("mode");
  const caseId = values.get("caseId");
  if (kind === "lab" && caseId === "random") startRandomLab(mode);
  else start(kind, mode, values.get("profile"), caseId);
});

main.addEventListener("click", event => {
  const control = event.target.closest("[data-action]");
  if (!control) return;
  event.preventDefault();
  const { action, value } = control.dataset;
  if (action === "quiz") {
    start("quiz", "practice");
    return;
  }
  if (!view) return;

  switch (action) {
    case "lab-random-next":
      if (view.kind !== "lab" || !view.random) return;
      startRandomLab(view.mode, true);
      return;
    case "setup":
    case "restart":
      delete saved.open[view.kind === "quiz" ? "lab" : view.kind];
      selection = null;
      draft = null;
      break;
    case "lesson-go": {
      if (view.mode !== "learn") return;
      const index = Number(value);
      if (view.kind === "ppe") {
        const state = rubricState(view);
        const count = data.ppe.stations.find(item => item.id === state.station).steps.length;
        if (!Number.isInteger(index) || index < 0 || index > count) return;
        state.positions[state.station] = index;
        break;
      }
      const state = labLessonState(view);
      const count = labLessonSteps(labCases[view.caseId], state.phase).length;
      if (!Number.isInteger(index) || index < 0 || index > count) return;
      state.positions[state.phase] = index;
      if (state.phase === "select") delete state.preview;
      else delete state.kitPreview;
      break;
    }
    case "rubric-phase":
      if (view.kind !== "ppe" || view.mode !== "learn" || !data.ppe.stations.some(item => item.id === value)) return;
      rubricState(view).station = value;
      break;
    case "lab-lesson-phase": {
      if (view.kind !== "lab" || view.mode !== "learn" || !labLessonPhases.some(item => item.id === value)) return;
      labLessonState(view).phase = value;
      break;
    }
    case "inspect-lab-choice": {
      if (view.kind !== "lab" || view.mode !== "learn") return;
      const state = labLessonState(view);
      const task = labLessonSteps(labCases[view.caseId], state.phase)[state.positions[state.phase] ?? 0];
      const group = labSelectionGroups[labSelectionGroup(task)];
      if (!group || !Object.hasOwn(group.choices, value)) return;
      state.preview = value;
      break;
    }
    case "inspect-kit":
      if (view.kind !== "lab" || view.mode !== "learn" || !Object.hasOwn(objects.kit, value)) return;
      labLessonState(view).kitPreview = value;
      break;
    case "kit-toggle": {
      if (view.kind !== "lab" || view.mode === "learn" || !Object.hasOwn(objects.kit, value)) return;
      const picked = view.kitPicks ?? [];
      view.kitPicks = picked.includes(value) ? picked.filter(id => id !== value) : [...picked, value];
      break;
    }
    case "kit-confirm":
      if (view.kind !== "lab" || !labCases[view.caseId].tasks[view.entries.length]?.kit || !view.kitPicks?.length) return;
      view.entries.push({ kit: view.kitPicks });
      delete view.kitPicks;
      view.feedback = view.mode === "practice";
      selection = null;
      break;
    case "lesson-exam":
      if (view.mode !== "learn" || view.kind !== "lab") return;
      start(view.kind, "exam", view.profile, view.caseId);
      return;
    case "object":
      if (view.kind === "lab" && view.entries.length > 0 && !view.requestRead && value === "request") {
        view.requestRead = true;
        selection = null;
      } else {
        selection = value;
      }
      draft = null;
      break;
    case "clear-selection":
      selection = null;
      draft = null;
      break;
    case "ppe-step":
      draft = { stepId: value, answers: {} };
      break;
    case "ppe-decoy":
      if (view.kind !== "ppe" || view.phase !== 0 || !Object.hasOwn(ppeDecoys, value)) return;
      view.pendingDecoys = [...new Set([...(view.pendingDecoys ?? []), value])];
      if (view.mode === "practice") view.decoyNotice = value;
      selection = null;
      draft = null;
      break;
    case "ppe-decoy-continue":
      delete view.decoyNotice;
      break;
    case "ppe-spoken":
      if (view.kind !== "ppe" || view.phase !== 0 || !draft) return;
      draft.spoken = true;
      break;
    case "ppe-technique": {
      if (!draft || (view.phase === 0 && !draft.spoken)) return;
      const step = stationContext(view).steps.find(item => item.id === draft.stepId);
      const criterion = step.criteria.find(item => draft.answers[item.id] === undefined);
      if (!criterion) return;
      draft.answers[criterion.id] = Number(value);
      draft.spoken = false;
      if (step.criteria.every(item => draft.answers[item.id] !== undefined)) commitPpe(draft);
      break;
    }
    case "ppe-skip":
      commitPpe({ stepId: null, answers: {} });
      break;
    case "ppe-continue": {
      const active = stationContext(view);
      view.feedback = false;
      if (active.entries.length === active.steps.length) {
        if (view.phase === 0) view.phase = 1;
        else finish(view, sum(stationContext(view, 0).rows) + sum(active.rows), 100);
      }
      break;
    }
    case "lab-choice":
      if (!selection) return;
      view.entries.push({ object: selection, choice: Number(value) });
      view.feedback = view.mode === "practice";
      selection = null;
      break;
    case "lab-selection": {
      if (view.kind !== "lab" || view.mode === "learn") return;
      const group = labSelectionGroups[labSelectionGroup(labCases[view.caseId].tasks[view.entries.length])];
      if (!group || !Object.hasOwn(group.choices, value)) return;
      view.entries.push({ selected: value });
      view.feedback = view.mode === "practice";
      selection = null;
      break;
    }
    case "lab-continue": {
      const tasks = labCases[view.caseId].tasks;
      view.feedback = false;
      if (view.entries.length === tasks.length) {
        const rows = scoreLab(tasks, view.entries);
        finish(view, sum(rows), rows.reduce((max, row) => max + row.max, 0));
      }
      break;
    }
    case "quiz-choice":
      view.entries.push(value);
      view.feedback = true;
      break;
    case "quiz-continue":
      view.feedback = false;
      if (view.entries.length === data.lab.questions.length) finish(view);
      break;
    default:
      return;
  }
  if (action !== "setup" && action !== "restart") {
    view.selection = selection;
    view.draft = draft;
  }
  persist();
  redraw(true);
});

try {
  if (bundled) {
    data = bundled.data;
  } else {
    const response = await fetch("../exam-simulator-data.json");
    if (!response.ok) throw new Error("dataset " + response.status);
    data = await response.json();
  }
  for (const item of data.lab.questions) questionById.set(item.id, item);
  addEventListener("hashchange", () => redraw(true));
  redraw();
} catch (error) {
  console.error(error);
  main.innerHTML = '<section class="panel"><h1>เปิดสถานีฝึกไม่ได้</h1><p>โหลดข้อมูลข้อสอบไม่สำเร็จ กรุณาเปิดผ่านเซิร์ฟเวอร์ของโปรเจกต์แล้วลองอีกครั้ง</p><p><a href="">โหลดใหม่</a></p></section>';
}
