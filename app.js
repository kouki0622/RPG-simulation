const ROWS = 3;
const COLS = 5;
const FIXED_MAX_HP = 1000;

function getTileModifier(row, col, side = "hero") {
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
    name: "敵",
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

const gridEl = document.getElementById("grid");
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

// 素早さ順の行動順（同値時は味方優先）
function getTurnOrder() {
  return [units.hero, units.enemy].sort((a, b) => {
    if (b.spd !== a.spd) return b.spd - a.spd;
    return a.side === "hero" ? -1 : 1;
  });
}

// ダメージ計算式（共有待ちのプレースホルダー）
function calculateDamage(attacker, defender, attackType) {
  return {
    damage: 0,
    formulaPending: true,
    attackType,
    attackerMod: getTileModifier(attacker.row, attacker.col, attacker.side),
    defenderMod: getTileModifier(defender.row, defender.col, defender.side),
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
  const mod = getTileModifier(u.row, u.col, u.side);
  unitInfoEl.textContent =
    `選択中：${u.name}（HP ${u.hp}/${FIXED_MAX_HP}・打攻${u.strikeAtk}/打防${u.strikeDef}/斬攻${u.slashAtk}/斬防${u.slashDef}/速${u.spd}） ／ ` +
    `位置：(${u.row + 1}, ${u.col + 1}) ／ ${mod.label}`;
}

function renderGrid() {
  gridEl.innerHTML = "";
  const activeSide = units[selectedUnitId].side;

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const cell = document.createElement("button");
      cell.type = "button";
      const mod = getTileModifier(r, c, activeSide);
      cell.className = `cell ${mod.type}`;

      const coord = document.createElement("div");
      coord.className = "cell-coord";
      coord.textContent = `(${r + 1}, ${c + 1}) ${mod.role}`;

      const modLabel = document.createElement("div");
      modLabel.className = "cell-mod";
      modLabel.textContent = `攻×${mod.atk} / 防×${mod.def}`;

      cell.appendChild(coord);

      const unitHere = Object.values(units).find((u) => u.row === r && u.col === c);
      if (unitHere) {
        const token = document.createElement("div");
        token.className = "unit-token";

        const img = document.createElement("img");
        img.src = unitHere.img;
        img.alt = unitHere.name;
        img.onerror = () => {
          token.innerHTML = `<span class="unit-fallback ${unitHere.id}">${unitHere.name}</span>`;
        };

        token.appendChild(img);
        cell.appendChild(token);
      }

      cell.appendChild(modLabel);
      cell.addEventListener("click", () => moveSelectedUnit(r, c));
      gridEl.appendChild(cell);
    }
  }

  renderUnitInfo();
  renderTurnOrderInfo();
}

function moveSelectedUnit(row, col) {
  const unit = units[selectedUnitId];
  if (unit.row === row && unit.col === col) return;

  const occupied = Object.values(units).some(
    (u) => u.id !== unit.id && u.row === row && u.col === col
  );
  if (occupied) {
    addLog(`${unit.name}は (${row + 1}, ${col + 1}) に移動できません（他のキャラが存在）。`);
    return;
  }

  const prev = `(${unit.row + 1}, ${unit.col + 1})`;
  unit.row = row;
  unit.col = col;
  const mod = getTileModifier(row, col, unit.side);

  addLog(`${unit.name}が ${prev} → (${row + 1}, ${col + 1}) に移動［${mod.label}］`);
  renderGrid();
}

document.getElementById("step-turn-btn").addEventListener("click", () => {
  turnCount += 1;
  const order = getTurnOrder();
  addLog(`--- ターン ${turnCount} 開始（行動順：${order.map((u) => u.name).join(" → ")}） ---`);

  order.forEach((attacker) => {
    const defender = attacker.side === "hero" ? units.enemy : units.hero;
    const attackType = attacker.strikeAtk >= attacker.slashAtk ? "打撃" : "斬撃";
    const result = calculateDamage(attacker, defender, attackType);
    addLog(
      `${attacker.name}の${attackType}行動（計算式未設定のためダメージ仮0／攻補正×${result.attackerMod.atk}・被防補正×${result.defenderMod.def}）`
    );
  });
});

document.querySelectorAll(".unit-selector .btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    selectedUnitId = btn.dataset.unit;
    document.querySelectorAll(".unit-selector .btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    renderGrid();
  });
});

document.getElementById("reset-hp-btn").addEventListener("click", () => {
  units.hero.hp = FIXED_MAX_HP;
  units.enemy.hp = FIXED_MAX_HP;
  turnCount = 0;
  syncStatusInputs();
  renderUnitInfo();
  addLog("味方・敵のHPを1000に戻し、ターン数をリセットしました。");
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
  renderGrid();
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
  renderGrid();
});

document.getElementById("clear-log-btn").addEventListener("click", () => {
  logListEl.innerHTML = "";
});

bindStatusInputs();
syncStatusInputs();
renderGrid();
addLog("5ステータス（打撃/斬撃・素早さ）と行動順プレビューを反映しました。");
