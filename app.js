const ROWS = 3;
const COLS = 5;
const FIXED_MAX_HP = 1000;
const BASE_DAMAGE_COEFF = 300;
const DAMAGE_EXPONENT = 0.6;

// 各陣営（3x5）内での前衛・後衛判定
// 味方エリア：col 0〜1 が前衛（耐久↑）、col 3〜4 が後衛（火力↑）
// 相手エリア：col 3〜4 が前衛（耐久↑）、col 0〜1 が後衛（火力↑）
function getTileModifier(col, side) {
  const distFromFront = side === "hero" ? col : COLS - 1 - col;

  if (distFromFront <= 1) {
    return {
      role: "前衛",
      label: "前衛：耐久×1.25 / 火力×0.85",
      atk: 0.85,
      def: 1.25,
      type: "mod-def",
    };
  }

  if (distFromFront >= 3) {
    return {
      role: "後衛",
      label: "後衛：火力×1.25 / 耐久×0.85",
      atk: 1.25,
      def: 0.85,
      type: "mod-atk",
    };
  }

  return {
    role: "中央",
    label: "中央：補正なし（×1.0）",
    atk: 1.0,
    def: 1.0,
    type: "",
  };
}

const initialUnits = {
  hero: {
    id: "hero",
    side: "hero",
    name: "味方",
    img: "images/hero.png",
    row: 1,
    col: 1,
    maxHp: FIXED_MAX_HP,
    hp: FIXED_MAX_HP,
    strikeAtk: 120,
    strikeDef: 100,
    slashAtk: 110,
    slashDef: 100,
    spd: 105,
  },
  enemy: {
    id: "enemy",
    side: "enemy",
    name: "相手",
    img: "images/enemy.png",
    row: 1,
    col: 3,
    maxHp: FIXED_MAX_HP,
    hp: FIXED_MAX_HP,
    strikeAtk: 115,
    strikeDef: 100,
    slashAtk: 120,
    slashDef: 95,
    spd: 95,
  },
};

let units = structuredClone(initialUnits);
let selectedUnitId = "hero";
let turnCount = 0;

const heroGridEl = document.getElementById("hero-grid");
const enemyGridEl = document.getElementById("enemy-grid");
const logListEl = document.getElementById("log-list");
const unitInfoEl = document.getElementById("unit-info");
const turnOrderInfoEl = document.getElementById("turn-order-info");

const STAT_KEYS = ["strikeAtk", "strikeDef", "slashAtk", "slashDef", "spd"];
const STAT_LABELS = {
  strikeAtk: "打撃攻撃",
  strikeDef: "打撃防御",
  slashAtk: "斬撃攻撃",
  slashDef: "斬撃防御",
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

function calculateDamage(attacker, defender, attackType) {
  const isStrike = attackType === "打撃";
  const atkStat = isStrike ? attacker.strikeAtk : attacker.slashAtk;
  const defStat = Math.max(1, isStrike ? defender.strikeDef : defender.slashDef);

  const attackerMod = getTileModifier(attacker.col, attacker.side);
  const defenderMod = getTileModifier(defender.col, defender.side);

  const ratio = atkStat / defStat;
  const baseDamage = BASE_DAMAGE_COEFF * Math.pow(ratio, DAMAGE_EXPONENT);

  const finalDamage = Math.max(
    1,
    Math.round(baseDamage * attackerMod.atk * (1 / defenderMod.def))
  );

  return {
    damage: finalDamage,
    baseDamage: Math.round(baseDamage * 10) / 10,
    ratio: Math.round(ratio * 100) / 100,
    attackType,
    attackerMod,
    defenderMod,
  };
}

function cloneStats(unit) {
  return {
    strikeAtk: unit.strikeAtk,
    strikeDef: unit.strikeDef,
    slashAtk: unit.slashAtk,
    slashDef: unit.slashDef,
    spd: unit.spd,
  };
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
  renderTurnOrderInfo();
}

function bindStatusInputs() {
  ["hero", "enemy"].forEach((id) => {
    STAT_KEYS.forEach((key) => {
      const input = document.getElementById(`${key}-${id}`);
      input.addEventListener("change", () => {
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
  const mod = getTileModifier(u.col, u.side);
  unitInfoEl.textContent =
    `選択中：${u.name}（HP ${u.hp}/${FIXED_MAX_HP}・打攻${u.strikeAtk}/打防${u.strikeDef}/斬攻${u.slashAtk}/斬防${u.slashDef}/速${u.spd}） ／ ` +
    `位置：${u.name}エリア (${u.row + 1}行, ${u.col + 1}列) ／ ${mod.label}`;
}

function renderSideGrid(targetEl, side) {
  targetEl.innerHTML = "";
  const unit = units[side];

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const cell = document.createElement("button");
      cell.type = "button";
      const mod = getTileModifier(c, side);
      cell.className = `cell ${mod.type}`;

      const coord = document.createElement("div");
      coord.className = "cell-coord";
      coord.textContent = `(${r + 1},${c + 1}) ${mod.role}`;

      const modLabel = document.createElement("div");
      modLabel.className = "cell-mod";
      modLabel.textContent = `攻×${mod.atk} / 防×${mod.def}`;

      cell.appendChild(coord);

      if (unit.row === r && unit.col === c) {
        const token = document.createElement("div");
        token.className = "unit-token";

        const img = document.createElement("img");
        img.src = unit.img;
        img.alt = unit.name;
        if (side === "enemy") {
          img.classList.add("flip-x");
        }
        img.onerror = () => {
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
  selectedUnitId = unitId;
  document.querySelectorAll(".unit-selector .btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.unit === unitId);
  });
  renderUnitInfo();
}

function moveUnitInSide(side, row, col) {
  setSelectedUnit(side);
  const unit = units[side];
  if (unit.row === row && unit.col === col) return;

  const prev = `(${unit.row + 1}, ${unit.col + 1})`;
  unit.row = row;
  unit.col = col;
  const mod = getTileModifier(col, side);

  addLog(`${unit.name}が自陣 ${prev} → (${row + 1}, ${col + 1}) に移動［${mod.label}］`);
  renderGrids();
}

document.getElementById("step-turn-btn").addEventListener("click", () => {
  if (units.hero.hp <= 0 || units.enemy.hp <= 0) {
    addLog("どちらかのHPが0です。「HPを1000に戻す」でリセットしてから進めてください。");
    return;
  }

  turnCount += 1;
  const order = getTurnOrder();
  addLog(`--- ターン ${turnCount} 開始（行動順：${order.map((u) => u.name).join(" → ")}） ---`);

  for (const attacker of order) {
    if (attacker.hp <= 0) continue;
    const defender = attacker.side === "hero" ? units.enemy : units.hero;
    if (defender.hp <= 0) continue;

    const attackType = attacker.strikeAtk >= attacker.slashAtk ? "打撃" : "斬撃";
    const result = calculateDamage(attacker, defender, attackType);
    defender.hp = Math.max(0, defender.hp - result.damage);

    addLog(
      `${attacker.name}の${attackType}攻撃 → ${defender.name}に <strong>${result.damage}</strong> ダメージ` +
      `（基礎${result.baseDamage}・比${result.ratio}・攻×${result.attackerMod.atk}・防×${result.defenderMod.def}／残HP ${defender.hp}）`
    );

    if (defender.hp === 0) {
      addLog(`${defender.name}のHPが0になりました！`);
      break;
    }
  }

  syncStatusInputs();
  renderUnitInfo();
});

document.querySelectorAll(".unit-selector .btn").forEach((btn) => {
  btn.addEventListener("click", () => setSelectedUnit(btn.dataset.unit));
});

document.getElementById("reset-hp-btn").addEventListener("click", () => {
  units.hero.hp = FIXED_MAX_HP;
  units.enemy.hp = FIXED_MAX_HP;
  turnCount = 0;
  syncStatusInputs();
  renderUnitInfo();
  addLog("味方・相手のHPを1000に戻し、ターン数をリセットしました。");
});

document.getElementById("reset-btn").addEventListener("click", () => {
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
  addLog("盤面を初期配置にリセットしました（入力ステータスは維持）。");
  renderGrids();
});

document.getElementById("reset-stats-btn").addEventListener("click", () => {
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
  addLog("ステータス入力値を初期値に戻しました（HP 1000固定）。");
  renderGrids();
});

document.getElementById("clear-log-btn").addEventListener("click", () => {
  logListEl.innerHTML = "";
});

bindStatusInputs();
syncStatusInputs();
renderGrids();
addLog("対向3×5（味方・相手）盤面と hero.png / enemy.png 表示を反映しました。");
