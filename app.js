const ROWS = 3;
const COLS = 5;
const FIXED_MAX_HP = 1000;
const BASE_DAMAGE_COEFF = 300;
const DAMAGE_EXPONENT = 0.6;
const TURN_INTERVAL_MS = 2000;

function getTileModifier(row, side) {
  const isHero = side === "hero";
  const isFront = isHero ? row === ROWS - 1 : row === 0;
  const isBack = isHero ? row === 0 : row === ROWS - 1;

  if (isFront) {
    return {
      role: "前衛",
      label: "前衛：物防×1.1・特防×1.1",
      physAtkMod: 1.0,
      specAtkMod: 1.0,
      physDefMod: 1.1,
      specDefMod: 1.1,
      type: "mod-def",
    };
  }

  if (isBack) {
    return {
      role: "後衛",
      label: "後衛：物攻×1.1・特攻×1.1",
      physAtkMod: 1.1,
      specAtkMod: 1.1,
      physDefMod: 1.0,
      specDefMod: 1.0,
      type: "mod-atk",
    };
  }

  return {
    role: "中衛",
    label: "中衛：補正なし（×1.0）",
    physAtkMod: 1.0,
    specAtkMod: 1.0,
    physDefMod: 1.0,
    specDefMod: 1.0,
    type: "",
  };
}

function getHpColorClass(hp, maxHp) {
  const ratio = maxHp > 0 ? hp / maxHp : 0;
  if (ratio >= 0.5) return "hp-green";
  if (ratio >= 0.2) return "hp-yellow";
  return "hp-red";
}

const initialUnits = {
  hero: {
    id: "hero",
    side: "hero",
    name: "味方",
    img: "images/hero.png",
    row: 2,
    col: 2,
    maxHp: FIXED_MAX_HP,
    hp: FIXED_MAX_HP,
    physAtk: 120,
    physDef: 100,
    specAtk: 110,
    specDef: 100,
    spd: 105,
  },
  enemy: {
    id: "enemy",
    side: "enemy",
    name: "相手",
    img: "images/enemy.png",
    row: 0,
    col: 2,
    maxHp: FIXED_MAX_HP,
    hp: FIXED_MAX_HP,
    physAtk: 115,
    physDef: 100,
    specAtk: 120,
    specDef: 95,
    spd: 95,
  },
};

let units = structuredClone(initialUnits);
let selectedUnitId = "hero";
let turnCount = 0;
let isRunning = false;
let turnTimerId = null;

const boardPanelEl = document.querySelector(".board-panel");
const heroGridEl = document.getElementById("hero-grid");
const enemyGridEl = document.getElementById("enemy-grid");
const logListEl = document.getElementById("log-list");
const unitInfoEl = document.getElementById("unit-info");
const turnOrderInfoEl = document.getElementById("turn-order-info");
const simBannerEl = document.getElementById("sim-status-banner");

const startSimBtn = document.getElementById("start-sim-btn");
const stopSimBtn = document.getElementById("stop-sim-btn");
const resetHpBtn = document.getElementById("reset-hp-btn");
const resetBtn = document.getElementById("reset-btn");
const resetStatsBtn = document.getElementById("reset-stats-btn");

const STAT_KEYS = ["physAtk", "physDef", "specAtk", "specDef", "spd"];
const STAT_LABELS = {
  physAtk: "物理攻撃",
  physDef: "物理防御",
  specAtk: "特殊攻撃",
  specDef: "特殊防御",
  spd: "素早さ",
};

function addLog(message) {
  const li = document.createElement("li");
  li.className = "log-item";
  const time = new Date().toLocaleTimeString("ja-JP", { hour12: false });
  li.innerHTML = `<span class="log-time">[${time}]</span>${message}`;
  logListEl.prepend(li);
}

function getTurnOrder() {
  return [units.hero, units.enemy].sort((a, b) => {
    if (b.spd !== a.spd) return b.spd - a.spd;
    return a.side === "hero" ? -1 : 1;
  });
}

function calculateDamageByType(attacker, defender, attackType) {
  const isPhysical = attackType === "physical";
  const attackerMod = getTileModifier(attacker.row, attacker.side);
  const defenderMod = getTileModifier(defender.row, defender.side);

  const rawAtk = isPhysical ? attacker.physAtk : attacker.specAtk;
  const rawDef = isPhysical ? defender.physDef : defender.specDef;
  const atkMod = isPhysical ? attackerMod.physAtkMod : attackerMod.specAtkMod;
  const defMod = isPhysical ? defenderMod.physDefMod : defenderMod.specDefMod;

  const effectiveAtk = rawAtk * atkMod;
  const effectiveDef = Math.max(1, rawDef * defMod);

  const ratio = effectiveAtk / effectiveDef;
  const baseDamage = BASE_DAMAGE_COEFF * Math.pow(ratio, DAMAGE_EXPONENT);
  const finalDamage = Math.max(1, Math.round(baseDamage / defMod));

  return {
    type: attackType,
    label: isPhysical ? "物理攻撃" : "特殊攻撃",
    damage: finalDamage,
    baseDamage: Math.round(baseDamage * 10) / 10,
    ratio: Math.round(ratio * 100) / 100,
    atkMod,
    defMod,
    attackerMod,
    defenderMod,
  };
}

function selectBestAttack(attacker, defender) {
  const physical = calculateDamageByType(attacker, defender, "physical");
  const special = calculateDamageByType(attacker, defender, "special");

  // 同値の場合は物理攻撃を優先（特殊優先にしたい場合は > を >= に変更）
  const chosen = special.damage > physical.damage ? special : physical;

  return {
    chosen,
    physical,
    special,
  };
}

function cloneStats(unit) {
  return {
    physAtk: unit.physAtk,
    physDef: unit.physDef,
    specAtk: unit.specAtk,
    specDef: unit.specDef,
    spd: unit.spd,
  };
}

function clearTurnTimer() {
  if (turnTimerId !== null) {
    window.clearInterval(turnTimerId);
    turnTimerId = null;
  }
}

function updateCardHpBars() {
  ["hero", "enemy"].forEach((id) => {
    const u = units[id];
    const pct = Math.max(0, Math.min(100, (u.hp / FIXED_MAX_HP) * 100));
    const colorClass = getHpColorClass(u.hp, FIXED_MAX_HP);
    const barEl = document.getElementById(`hp-bar-${id}`);
    if (barEl) {
      barEl.style.width = `${pct}%`;
      barEl.className = `card-hp-fill ${colorClass}`;
    }
  });
}

function setLockState(locked) {
  boardPanelEl?.classList.toggle("is-locked", locked);

  startSimBtn.disabled = locked;
  stopSimBtn.disabled = !locked;
  resetHpBtn.disabled = locked;
  resetBtn.disabled = locked;
  resetStatsBtn.disabled = locked;

  document.querySelectorAll(".unit-selector .btn").forEach((b) => {
    b.disabled = locked;
  });

  ["hero", "enemy"].forEach((id) => {
    STAT_KEYS.forEach((key) => {
      const input = document.getElementById(`${key}-${id}`);
      if (input) input.disabled = locked;
    });
  });

  if (simBannerEl) {
    if (locked) {
      simBannerEl.textContent = `シミュレーション実行中（${turnCount}ターン経過・2秒1ターン）：配置とステータスはロック中`;
      simBannerEl.classList.add("is-running");
    } else {
      simBannerEl.textContent = `待機中（${turnCount}ターン経過）：配置とステータスを編集できます`;
      simBannerEl.classList.remove("is-running");
    }
  }
}

function finishSimulation(reasonText) {
  clearTurnTimer();
  isRunning = false;
  setLockState(false);
  renderGrids();
  if (reasonText) {
    addLog(reasonText);
  }
}

function executeOneTurn() {
  if (!isRunning) return;

  if (units.hero.hp <= 0 || units.enemy.hp <= 0) {
    finishSimulation("戦闘終了：どちらかのHPが0になりました。");
    return;
  }

  turnCount += 1;
  const order = getTurnOrder();
  addLog(`--- ターン ${turnCount} 開始（行動順：${order.map((u) => u.name).join(" → ")}） ---`);

  for (const attacker of order) {
    if (attacker.hp <= 0) continue;
    const defender = attacker.side === "hero" ? units.enemy : units.hero;
    if (defender.hp <= 0) continue;

    const { chosen, physical, special } = selectBestAttack(attacker, defender);
    defender.hp = Math.max(0, defender.hp - chosen.damage);

    addLog(
      `${attacker.name}の<strong>${chosen.label}</strong> → ${defender.name}に <strong>${chosen.damage}</strong> ダメージ` +
      `（物:${physical.damage} / 特:${special.damage}・攻${chosen.attackerMod.role}×${chosen.atkMod}・防${chosen.defenderMod.role}×${chosen.defMod}／残HP ${defender.hp}）`
    );

    if (defender.hp === 0) {
      syncStatusInputs();
      renderGrids();
      finishSimulation(`<strong>${attacker.name}の勝利！</strong>（${defender.name}のHPが0になりました／全${turnCount}ターン）`);
      return;
    }
  }

  syncStatusInputs();
  renderGrids();
  setLockState(true);
}

function startSimulation() {
  if (isRunning) return;

  if (units.hero.hp <= 0 || units.enemy.hp <= 0) {
    addLog("HPが0のキャラがいるため開始できません。「HPを1000に戻す」を押してから開始してください。");
    return;
  }

  clearTurnTimer();
  isRunning = true;
  setLockState(true);
  renderGrids();
  addLog("シミュレーションを開始しました（2秒ごとに1ターン自動進行・高打点技を自動選択）。");

  turnTimerId = window.setInterval(() => {
    executeOneTurn();
  }, TURN_INTERVAL_MS);
}

function syncStatusInputs() {
  ["hero", "enemy"].forEach((id) => {
    const u = units[id];
    u.maxHp = FIXED_MAX_HP;
    u.hp = Math.min(u.hp, FIXED_MAX_HP);
    document.getElementById(`hp-${id}`).textContent = u.hp;

    STAT_KEYS.forEach((key) => {
      const input = document.getElementById(`${key}-${id}`);
      input.value = u[key];
    });
  });
  updateCardHpBars();
  renderTurnOrderInfo();
}

function bindStatusInputs() {
  ["hero", "enemy"].forEach((id) => {
    STAT_KEYS.forEach((key) => {
      const input = document.getElementById(`${key}-${id}`);
      input.addEventListener("change", () => {
        if (isRunning) return;
        const parsed = Number.parseInt(input.value, 10);
        const value = Number.isNaN(parsed) ? 0 : Math.max(0, Math.min(9999, parsed));
        units[id][key] = value;
        input.value = value;
        renderUnitInfo();
        renderTurnOrderInfo();
        addLog(`${units[id].name}の${STAT_LABELS[key]}を ${value} に設定しました。`);
      });
    });
  });
}

function renderTurnOrderInfo() {
  const order = getTurnOrder();
  const text = order
    .map((u, idx) => `${idx + 1}. ${u.name}（素早さ: ${u.spd}）`)
    .join(" → ");
  const tieNote = units.hero.spd === units.enemy.spd ? "（同値のため味方優先）" : "";
  turnOrderInfoEl.textContent = `次の行動順：${text}${tieNote}`;
}

function renderUnitInfo() {
  const u = units[selectedUnitId];
  const mod = getTileModifier(u.row, u.side);
  unitInfoEl.textContent =
    `選択中：${u.name}（HP ${u.hp}/${FIXED_MAX_HP}・物攻${u.physAtk}/物防${u.physDef}/特攻${u.specAtk}/特防${u.specDef}/速${u.spd}） ／ ` +
    `位置：${u.name}エリア (${u.row + 1}行, ${u.col + 1}列) ／ ${mod.label}`;
}

function renderSideGrid(targetEl, side) {
  targetEl.innerHTML = "";
  const unit = units[side];

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const cell = document.createElement("button");
      cell.type = "button";
      const mod = getTileModifier(r, side);
      cell.className = `cell ${mod.type}`;
      cell.disabled = isRunning;

      const coord = document.createElement("div");
      coord.className = "cell-coord";
      coord.textContent = `(${r + 1},${c + 1}) ${mod.role}`;

      const modLabel = document.createElement("div");
      modLabel.className = "cell-mod";
      if (mod.role === "前衛") {
        modLabel.textContent = `防×${mod.physDefMod}`;
      } else if (mod.role === "後衛") {
        modLabel.textContent = `攻×${mod.physAtkMod}`;
      } else {
        modLabel.textContent = "補正なし";
      }

      cell.appendChild(coord);

      if (unit.row === r && unit.col === c) {
        const pct = Math.max(0, Math.min(100, (unit.hp / FIXED_MAX_HP) * 100));
        const hpColorClass = getHpColorClass(unit.hp, FIXED_MAX_HP);

        const hpWrap = document.createElement("div");
        hpWrap.className = "unit-hp-wrap";
        hpWrap.innerHTML = `
          <div class="unit-hp-bar">
            <div class="unit-hp-fill ${hpColorClass}" style="width: ${pct}%;"></div>
          </div>
          <div class="unit-hp-text">${unit.hp}</div>
        `;
        cell.appendChild(hpWrap);

        const token = document.createElement("div");
        token.className = "unit-token";

        const img = document.createElement("img");
        img.src = unit.img;
        img.alt = unit.name;
        if (side === "enemy") {
          img.classList.add("flip-x");
        }
        img.onerror = () => {
          console.error("画像読み込み失敗:", img.src);
          token.innerHTML = `<span class="unit-fallback ${unit.id}">${unit.name}</span>`;
        };

        token.appendChild(img);
        cell.appendChild(token);
      }

      cell.appendChild(modLabel);
      cell.addEventListener("click", () => moveUnitInSide(side, r, c));
      targetEl.appendChild(cell);
    }
  }
}

function renderGrids() {
  renderSideGrid(heroGridEl, "hero");
  renderSideGrid(enemyGridEl, "enemy");
  renderUnitInfo();
  renderTurnOrderInfo();
}

function setSelectedUnit(unitId) {
  if (isRunning) return;
  selectedUnitId = unitId;
  document.querySelectorAll(".unit-selector .btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.unit === unitId);
  });
  renderUnitInfo();
}

function moveUnitInSide(side, row, col) {
  if (isRunning) {
    addLog("シミュレーション実行中は配置を変更できません。");
    return;
  }
  setSelectedUnit(side);
  const unit = units[side];
  if (unit.row === row && unit.col === col) return;

  const prev = `(${unit.row + 1}, ${unit.col + 1})`;
  unit.row = row;
  unit.col = col;
  const mod = getTileModifier(row, side);

  addLog(`${unit.name}が自陣 ${prev} → (${row + 1}, ${col + 1}) に移動［${mod.label}］`);
  renderGrids();
}

startSimBtn.addEventListener("click", startSimulation);
stopSimBtn.addEventListener("click", () => {
  finishSimulation(`シミュレーションを中断しました（${turnCount}ターン時点）。`);
});

document.querySelectorAll(".unit-selector .btn").forEach((btn) => {
  btn.addEventListener("click", () => setSelectedUnit(btn.dataset.unit));
});

resetHpBtn.addEventListener("click", () => {
  if (isRunning) return;
  units.hero.hp = FIXED_MAX_HP;
  units.enemy.hp = FIXED_MAX_HP;
  turnCount = 0;
  syncStatusInputs();
  renderGrids();
  setLockState(false);
  addLog("味方・相手のHPを1000に戻し、ターン数をリセットしました。");
});

resetBtn.addEventListener("click", () => {
  if (isRunning) return;
  const saved = {
    hero: cloneStats(units.hero),
    enemy: cloneStats(units.enemy),
  };
  units = structuredClone(initialUnits);
  ["hero", "enemy"].forEach((id) => {
    Object.assign(units[id], saved[id]);
    units[id].hp = FIXED_MAX_HP;
  });
  turnCount = 0;
  syncStatusInputs();
  setLockState(false);
  addLog("盤面を初期配置にリセットしました（入力ステータスは維持）。");
  renderGrids();
});

resetStatsBtn.addEventListener("click", () => {
  if (isRunning) return;
  const savedPos = {
    hero: { row: units.hero.row, col: units.hero.col },
    enemy: { row: units.enemy.row, col: units.enemy.col },
  };
  units = structuredClone(initialUnits);
  ["hero", "enemy"].forEach((id) => {
    Object.assign(units[id], savedPos[id]);
    units[id].hp = FIXED_MAX_HP;
  });
  turnCount = 0;
  syncStatusInputs();
  setLockState(false);
  addLog("ステータス入力値を初期値に戻しました（HP 1000固定）。");
  renderGrids();
});

document.getElementById("clear-log-btn").addEventListener("click", () => {
  logListEl.innerHTML = "";
});

window.addEventListener("beforeunload", clearTurnTimer);

clearTurnTimer();
isRunning = false;
bindStatusInputs();
syncStatusInputs();
setLockState(false);
renderGrids();
addLog("物理・特殊のダメージ比較による自動攻撃選択を反映しました。");
