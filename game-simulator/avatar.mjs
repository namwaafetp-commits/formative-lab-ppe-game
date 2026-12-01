// Live layered SVG operator avatar that equips/unequips PPE gear as steps complete.

export function wornGearFromRun(run, stage) {
  const donned = new Set(run.donEntries.map(e => e.stepId).filter(Boolean));
  const doffed = new Set(run.doffEntries.map(e => e.stepId).filter(Boolean));

  if (stage === "don") {
    return {
      n95: donned.has("don-n95"),
      legCovers: donned.has("don-leg-covers"),
      innerGloves: donned.has("don-inner-gloves"),
      coverall: donned.has("don-coverall"),
      boots: donned.has("don-boots"),
      goggles: donned.has("don-goggles"),
      glasses: run.profile === "glasses",
      hood: donned.has("don-hood"),
      outerGloves: donned.has("don-outer-gloves"),
      shield: donned.has("don-shield"),
      checked: donned.has("don-final-check")
    };
  }

  // In Lab or Doffing, start fully geared (for the chosen profile) and remove items as doffed.
  return {
    n95: !doffed.has("doff-n95"),
    legCovers: !doffed.has("doff-foot-covers"),
    innerGloves: !doffed.has("doff-inner-gloves"),
    coverall: !doffed.has("doff-coverall"),
    boots: !doffed.has("doff-boots"),
    goggles: run.profile === "noGlasses" && !doffed.has("doff-goggles"),
    glasses: run.profile === "glasses",
    hood: !doffed.has("doff-coverall"),
    outerGloves: !doffed.has("doff-outer-gloves"),
    shield: !doffed.has("doff-shield"),
    checked: stage === "lab"
  };
}

export function renderAvatar(gear, integrity = 100) {
  const alert = integrity <= 35;
  const ringColor = alert ? "#ef4444" : integrity < 70 ? "#f59e0b" : "#10b981";
  const equippedList = [
    ["N95", gear.n95],
    ["ถุงหุ้มขา", gear.legCovers],
    ["ถุงมือใน", gear.innerGloves],
    ["ชุด PPE", gear.coverall],
    ["บูท", gear.boots],
    [gear.glasses ? "แว่นสายตา" : "แว่นครอบ", gear.glasses || gear.goggles],
    ["หมวก+ซีล", gear.hood],
    ["ถุงมือนอก", gear.outerGloves],
    ["กระบังหน้า", gear.shield]
  ];

  return `
  <div class="avatar-card${alert ? " alert" : ""}">
    <div class="avatar-head">
      <span class="avatar-tag">OPERATOR STATUS</span>
      <span class="avatar-hp" style="color:${ringColor}">${integrity}% SAFE</span>
    </div>
    <svg class="avatar-svg" viewBox="0 0 180 260" role="img" aria-label="ภาพจำลองการสวมใส่อุปกรณ์ PPE ของผู้ปฏิบัติงาน">
      <defs>
        <radialGradient id="aura" cx="50%" cy="45%" r="50%">
          <stop offset="0%" stop-color="${ringColor}" stop-opacity="0.22"/>
          <stop offset="100%" stop-color="${ringColor}" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <ellipse cx="90" cy="135" rx="76" ry="108" fill="url(#aura)"/>

      <!-- Base scrubs / body -->
      <rect x="65" y="168" width="20" height="64" rx="8" fill="#334155"/>
      <rect x="95" y="168" width="20" height="64" rx="8" fill="#334155"/>
      <rect x="54" y="88" width="72" height="86" rx="18" fill="#0f766e"/>
      <!-- Arms -->
      <rect x="33" y="92" width="22" height="68" rx="10" fill="#0f766e"/>
      <rect x="125" y="92" width="22" height="68" rx="10" fill="#0f766e"/>
      <!-- Hands -->
      <circle cx="44" cy="166" r="10" fill="#f1c29b"/>
      <circle cx="136" cy="166" r="10" fill="#f1c29b"/>
      <!-- Feet -->
      <ellipse cx="75" cy="236" rx="14" ry="8" fill="#475569"/>
      <ellipse cx="105" cy="236" rx="14" ry="8" fill="#475569"/>

      <!-- Leg covers -->
      ${gear.legCovers ? `
        <rect x="63" y="190" width="24" height="44" rx="6" fill="#93c5fd" stroke="#3b82f6" stroke-width="1.5"/>
        <rect x="93" y="190" width="24" height="44" rx="6" fill="#93c5fd" stroke="#3b82f6" stroke-width="1.5"/>
      ` : ""}

      <!-- Inner nitrile gloves -->
      ${gear.innerGloves ? `
        <rect x="34" y="146" width="20" height="24" rx="8" fill="#38bdf8"/>
        <rect x="126" y="146" width="20" height="24" rx="8" fill="#38bdf8"/>
      ` : ""}

      <!-- Waterproof coverall body -->
      ${gear.coverall ? `
        <rect x="50" y="84" width="80" height="92" rx="18" fill="#e2e8f0" stroke="#94a3b8" stroke-width="2"/>
        <rect x="62" y="168" width="25" height="58" rx="7" fill="#e2e8f0" stroke="#94a3b8" stroke-width="1.5"/>
        <rect x="93" y="168" width="25" height="58" rx="7" fill="#e2e8f0" stroke="#94a3b8" stroke-width="1.5"/>
        <rect x="30" y="88" width="24" height="66" rx="10" fill="#e2e8f0" stroke="#94a3b8" stroke-width="1.5"/>
        <rect x="126" y="88" width="24" height="66" rx="10" fill="#e2e8f0" stroke="#94a3b8" stroke-width="1.5"/>
        <line x1="90" y1="${gear.hood ? 86 : 112}" x2="90" y2="174" stroke="${gear.hood ? "#0ea5e9" : "#64748b"}" stroke-width="${gear.hood ? 4 : 2.5}" stroke-dasharray="${gear.hood ? "0" : "4 3"}"/>
      ` : ""}

      <!-- Boots -->
      ${gear.boots ? `
        <path d="M60 212 h27 v24 c0 6 -27 6 -30 0 z" fill="#facc15" stroke="#ca8a04" stroke-width="2"/>
        <path d="M93 212 h27 l3 24 c-3 6 -30 6 -30 0 z" fill="#facc15" stroke="#ca8a04" stroke-width="2"/>
      ` : ""}

      <!-- Outer rubber gloves -->
      ${gear.outerGloves ? `
        <rect x="30" y="142" width="25" height="32" rx="9" fill="#14b8a6" stroke="#0f766e" stroke-width="2"/>
        <rect x="125" y="142" width="25" height="32" rx="9" fill="#14b8a6" stroke="#0f766e" stroke-width="2"/>
      ` : ""}

      <!-- Head & Hood -->
      ${gear.hood ? `<circle cx="90" cy="52" r="34" fill="#e2e8f0" stroke="#94a3b8" stroke-width="2"/>` : ""}
      <circle cx="90" cy="52" r="24" fill="#f1c29b"/>
      <!-- Eyes -->
      <circle cx="81" cy="48" r="2.4" fill="#1e293b"/>
      <circle cx="99" cy="48" r="2.4" fill="#1e293b"/>

      <!-- Eyeglasses -->
      ${gear.glasses ? `
        <rect x="72" y="42" width="15" height="11" rx="3" fill="none" stroke="#1e293b" stroke-width="2"/>
        <rect x="93" y="42" width="15" height="11" rx="3" fill="none" stroke="#1e293b" stroke-width="2"/>
        <line x1="87" y1="47" x2="93" y2="47" stroke="#1e293b" stroke-width="2"/>
      ` : ""}

      <!-- Goggles -->
      ${gear.goggles ? `
        <rect x="69" y="40" width="42" height="15" rx="6" fill="#38bdf8" fill-opacity="0.45" stroke="#0284c7" stroke-width="2.2"/>
      ` : ""}

      <!-- N95 Mask -->
      ${gear.n95 ? `
        <path d="M72 56 Q90 48 108 56 Q104 75 90 76 Q76 75 72 56 Z" fill="#f8fafc" stroke="#0ea5e9" stroke-width="2"/>
        <line x1="76" y1="62" x2="104" y2="62" stroke="#cbd5e1" stroke-width="1.5"/>
      ` : `
        <path d="M83 63 Q90 67 97 63" fill="none" stroke="#9a3412" stroke-width="2" stroke-linecap="round"/>
      `}

      <!-- Face Shield -->
      ${gear.shield ? `
        <rect x="64" y="25" width="52" height="8" rx="4" fill="#0284c7"/>
        <path d="M66 33 h48 v38 q-24 14 -48 0 z" fill="#bae6fd" fill-opacity="0.28" stroke="#38bdf8" stroke-width="1.8"/>
      ` : ""}

      ${gear.checked ? `
        <rect x="46" y="6" width="88" height="18" rx="9" fill="#10b981"/>
        <text x="90" y="18.5" text-anchor="middle" fill="#022c22" font-size="10" font-weight="800" font-family="system-ui, sans-serif">SEAL VERIFIED ✓</text>
      ` : ""}
    </svg>
    <div class="gear-chips">
      ${equippedList.map(([name, on]) => `<span class="gear-chip${on ? " on" : ""}">${name}</span>`).join("")}
    </div>
  </div>`;
}
