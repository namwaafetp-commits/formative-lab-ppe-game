import { scoreLab, scorePpe, stationSteps, sum } from "../exam-simulator/scoring.mjs";

export const MISSIONS = {
  shift: {
    id: "shift",
    title: "เวรเต็มระบบ (Full Shift)",
    subtitle: "สวม PPE → เก็บและแพ็กสิ่งส่งตรวจ → ถอด PPE",
    stages: ["don", "lab", "doff"],
    parSec: 240
  },
  ppe: {
    id: "ppe",
    title: "ด่านปฏิบัติการ PPE",
    subtitle: "สวมชุดป้องกันและถอดชุดในโซนปนเปื้อน",
    stages: ["don", "doff"],
    parSec: 150
  },
  lab: {
    id: "lab",
    title: "ด่านเก็บสิ่งส่งตรวจ (Lab)",
    subtitle: "รับเคสฉุกเฉิน เก็บ แยกขยะ และแพ็กส่งแล็บ",
    stages: ["lab"],
    parSec: 120
  }
};

export const STAGE_META = {
  don: { code: "ZONE 01", title: "ห้องแต่งตัว (Don PPE)", zone: "ANTEROOM" },
  lab: { code: "ZONE 02", title: "ห้องตรวจ & แล็บ (Lab)", zone: "PATIENT BAY" },
  doff: { code: "ZONE 03", title: "ห้องถอดชุด (Doff PPE)", zone: "DECON ZONE" }
};

export function createRun({ missionId = "shift", profile = "noGlasses", caseId = "covid", randomCase = false }) {
  const mission = MISSIONS[missionId] ?? MISSIONS.shift;
  return {
    missionId: mission.id,
    stages: [...mission.stages],
    stageIndex: 0,
    profile,
    caseId,
    randomCase,
    startedAt: Date.now(),
    finishedAt: null,
    integrity: 100,
    streak: 0,
    maxStreak: 0,
    bonusPoints: 0,
    mistakes: 0,
    decoysPicked: 0,
    hintsLeft: 2,
    hintsUsed: 0,
    activeHint: null,
    donEntries: [],
    doffEntries: [],
    pendingDecoys: [],
    labEntries: [],
    requestRead: false,
    kitPicks: [],
    selection: null,
    draft: null,
    lastEvent: null,
    done: false
  };
}

export function currentStage(run) {
  return run.stages[run.stageIndex] ?? null;
}

export function useHint(run, targetId) {
  if (run.hintsLeft <= 0 || run.activeHint === targetId) return false;
  run.hintsLeft -= 1;
  run.hintsUsed += 1;
  run.activeHint = targetId;
  return true;
}

export function applyStepOutcome(run, { perfect, earned, max, damage = 0, label, detail }) {
  run.activeHint = null;
  if (perfect) {
    run.streak += 1;
    if (run.streak > run.maxStreak) run.maxStreak = run.streak;
    const mult = run.streak >= 6 ? 3 : run.streak >= 3 ? 2 : 1;
    const bonus = mult > 1 ? mult * 2 : 0;
    run.bonusPoints += bonus;
    run.lastEvent = { kind: "good", earned, max, bonus, mult, streak: run.streak, label, detail };
  } else {
    run.streak = 0;
    run.mistakes += 1;
    run.integrity = Math.max(0, run.integrity - damage);
    run.lastEvent = { kind: damage >= 12 ? "danger" : "warn", earned, max, damage, label, detail };
  }
  return run.lastEvent;
}

export function applyDecoyHit(run, decoyId, title, feedback) {
  run.pendingDecoys.push(decoyId);
  run.decoysPicked += 1;
  run.streak = 0;
  run.mistakes += 1;
  const damage = 12;
  run.integrity = Math.max(0, run.integrity - damage);
  run.lastEvent = { kind: "danger", earned: 0, max: 0, damage, label: "อุปกรณ์ผิดมาตรฐาน: " + title, detail: feedback };
  return run.lastEvent;
}

export function computeBadges(run, summary) {
  const badges = [];
  if (summary.integrity === 100) badges.push({ icon: "🛡", title: "ZERO BREACH", desc: "ปลอดเชื้อ 100%" });
  if (summary.rubricEarned === summary.rubricMax && summary.rubricMax > 0) badges.push({ icon: "🏆", title: "PERFECT RUBRIC", desc: "คะแนนรูบริกเต็ม" });
  if (summary.maxStreak >= 6) badges.push({ icon: "🔥", title: "UNSTOPPABLE", desc: `สตรีคต่อเนื่อง ${summary.maxStreak}` });
  if (run.stages.includes("don") && run.decoysPicked === 0) badges.push({ icon: "🎯", title: "DECOY DODGER", desc: "ไม่หลงหยิบของหลอก" });
  const par = MISSIONS[run.missionId]?.parSec ?? 180;
  if (summary.elapsedSec <= par && summary.accuracyPct >= 80) badges.push({ icon: "⚡", title: "RAPID RESPONSE", desc: "ทำเวลาต่ำกว่าเกณฑ์" });
  if (run.hintsUsed === 0 && summary.accuracyPct >= 80) badges.push({ icon: "🧠", title: "NO HINTS", desc: "ผ่านโดยไม่ใช้คำใบ้" });
  return badges;
}

export function evaluateRun(run, data, labCases) {
  let rubricEarned = 0;
  let rubricMax = 0;
  let donRows = [];
  let doffRows = [];
  let labRows = [];

  if (run.stages.includes("don")) {
    const steps = stationSteps(data.ppe.stations[0], run.profile);
    donRows = scorePpe(steps, run.donEntries, run.profile, data.ppe.practiceRatingMultipliers);
    rubricEarned += sum(donRows);
    rubricMax += data.ppe.stations[0].itemTotals[run.profile];
  }
  if (run.stages.includes("doff")) {
    const steps = stationSteps(data.ppe.stations[1], run.profile);
    doffRows = scorePpe(steps, run.doffEntries, run.profile, data.ppe.practiceRatingMultipliers);
    rubricEarned += sum(doffRows);
    rubricMax += data.ppe.stations[1].itemTotals[run.profile];
  }
  if (run.stages.includes("lab")) {
    const labCase = labCases[run.caseId];
    labRows = scoreLab(labCase.tasks, run.labEntries);
    rubricEarned += sum(labRows);
    rubricMax += labRows.reduce((acc, row) => acc + row.max, 0);
  }

  const accuracy = rubricMax > 0 ? rubricEarned / rubricMax : 0;
  const elapsedSec = Math.max(1, Math.round(((run.finishedAt ?? Date.now()) - run.startedAt) / 1000));
  const par = MISSIONS[run.missionId]?.parSec ?? 180;
  const speedBonus = accuracy >= 0.7 && elapsedSec < par ? Math.min(60, Math.round((par - elapsedSec) * 0.4)) : 0;
  const totalScore = Math.round(rubricEarned * 10 + run.bonusPoints + run.integrity * 2 + speedBonus);

  let rank = "C";
  let rankTitle = "ต้องทบทวนมาตรฐาน";
  if (run.integrity <= 0) {
    rank = "F";
    rankTitle = "ปนเปื้อนระดับวิกฤต (Breach)";
  } else if (accuracy >= 0.95 && run.integrity >= 85) {
    rank = "S";
    rankTitle = "ผู้เชี่ยวชาญปลอดเชื้อ (Elite)";
  } else if (accuracy >= 0.85 && run.integrity >= 65) {
    rank = "A";
    rankTitle = "ผ่านเกณฑ์ดีเยี่ยม";
  } else if (accuracy >= 0.7 && run.integrity >= 40) {
    rank = "B";
    rankTitle = "ผ่านเกณฑ์มาตรฐาน";
  }

  const summary = {
    rubricEarned,
    rubricMax,
    accuracyPct: Math.round(accuracy * 100),
    integrity: run.integrity,
    maxStreak: run.maxStreak,
    bonusPoints: run.bonusPoints,
    speedBonus,
    totalScore,
    elapsedSec,
    rank,
    rankTitle,
    donRows,
    doffRows,
    labRows
  };
  summary.badges = computeBadges(run, summary);
  return summary;
}

export function formatTime(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return String(mins).padStart(2, "0") + ":" + String(secs).padStart(2, "0");
}

// Rich Web Audio API synth (SFX + optional subtle clinical-tech BGM pulse, zero external files)
class SoundFX {
  constructor() {
    this.enabled = true;
    this.bgmEnabled = false;
    this.ctx = null;
    this.bgmTimer = null;
    this.bgmStep = 0;
    this.urgent = false;
  }

  _ctx() {
    if (typeof window === "undefined") return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    this.ctx ??= new AudioCtx();
    if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  _tone(freq, duration, type = "sine", gainVal = 0.08, delay = 0, slideTo = null) {
    if (!this.enabled) return;
    const ctx = this._ctx();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = ctx.currentTime + delay;
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + duration);
      gain.gain.setValueAtTime(gainVal, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + duration);
    } catch {}
  }

  tap() { this._tone(580, 0.05, "triangle", 0.06, 0, 420); }
  equip() {
    this._tone(360, 0.08, "sine", 0.07, 0, 620);
    this._tone(780, 0.11, "triangle", 0.07, 0.06);
  }
  hint() {
    this._tone(880, 0.14, "sine", 0.07, 0);
    this._tone(1320, 0.2, "sine", 0.06, 0.09);
  }
  good(streak = 1) {
    const step = Math.min(streak, 8) * 35;
    this._tone(523 + step, 0.09, "triangle", 0.08, 0);
    this._tone(659 + step, 0.11, "triangle", 0.08, 0.06);
    if (streak === 3 || streak === 6 || streak === 9) {
      // Combo milestone sparkle!
      this._tone(784 + step, 0.13, "sine", 0.09, 0.12);
      this._tone(1046 + step, 0.2, "sine", 0.09, 0.18);
    }
  }
  warn() {
    this._tone(290, 0.13, "sawtooth", 0.055, 0, 220);
    this._tone(220, 0.17, "sawtooth", 0.05, 0.12);
  }
  danger() {
    // Biohazard klaxon pulse
    this._tone(240, 0.14, "square", 0.065, 0, 175);
    this._tone(240, 0.14, "square", 0.065, 0.16, 150);
    this._tone(145, 0.22, "sawtooth", 0.06, 0.32);
  }
  zoneClear() {
    [523, 659, 784, 1046].forEach((f, i) => this._tone(f, 0.19, "triangle", 0.09, i * 0.085));
  }
  debrief(rank) {
    if (rank === "S" || rank === "A") {
      [523, 659, 784, 1046, 1318].forEach((f, i) => this._tone(f, 0.24, "triangle", 0.09, i * 0.09));
    } else if (rank === "F") {
      [330, 277, 233, 185].forEach((f, i) => this._tone(f, 0.22, "sawtooth", 0.06, i * 0.11));
    } else {
      [440, 523, 659].forEach((f, i) => this._tone(f, 0.18, "triangle", 0.07, i * 0.1));
    }
  }

  setBgm(on, urgent = false) {
    this.bgmEnabled = on;
    this.urgent = urgent;
    this._restartBgm();
  }

  setUrgent(urgent) {
    if (this.urgent === urgent) return;
    this.urgent = urgent;
    if (this.bgmEnabled) this._restartBgm();
  }

  _restartBgm() {
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    if (!this.bgmEnabled || typeof window === "undefined") return;
    const pattern = this.urgent ? [146, 0, 165, 146, 174, 0, 146, 131] : [131, 0, 165, 0, 196, 0, 165, 146];
    const intervalMs = this.urgent ? 280 : 380;
    this.bgmTimer = setInterval(() => {
      if (!this.bgmEnabled || !this.enabled) return;
      const note = pattern[this.bgmStep % pattern.length];
      this.bgmStep += 1;
      if (note) this._tone(note, 0.16, "sine", 0.025, 0);
      if (this.bgmStep % 4 === 0) this._tone(note ? note * 2 : 330, 0.09, "triangle", 0.014, 0.04);
    }, intervalMs);
  }
}

export const sfx = new SoundFX();
