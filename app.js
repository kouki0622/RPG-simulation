const ROWS = 3;
const COLS = 5;

// 陣営（hero / enemy）を基準にした「前衛＝耐久アップ / 後衛＝火力アップ」補正
// col: 0(左端) 〜 4(右端)
function getTileModifier(row, col, side = "hero") {
  // 味方：左(0,1)が前衛、右(3,4)が後衛
  // 敵：右(4,3)が前衛、左(0,1)が後衛
  const distFromFront = side === "hero" ? col : COLS - 1 - col;

  if (distFromFront <= 1) {
    // 前衛：耐久アップ（被ダメ軽減イメージで def 1.25 / atk 0.85）
    return {
      role: "前衛",
      label: "前衛：耐久×1.25 / 火力×0.85",
      atk: 0.85,
      def: 1.25,
      type: "mod-def",
    };
  }

  if (distFromFront >= 3) {
    // 後衛：火力アップ（atk 1.25 / def 0.85）
    return {
      role: "後衛",
      label: "後衛：火力×1.25 / 耐久×0.85",
      atk: 1.25,
      def: 0.85,
      type: "mod-atk",
    };
  }

  // 中央（2列目）：基準マス
  return {
    role: "中央",
    label: "中央：補正なし（×1.0）",
    atk: 1.0,
    def: 1.0,
    type: "",
  };
}

// キャラクター定義（images/ フォルダに画像を置くと自動表示）
const initialUnits = {
  hero: { id: "hero", side: "hero", name: "味方", img: "images/hero.png", row: 1, col: 1 },
  enemy: { id: "enemy", side: "enemy", name: "敵", img: "images/enemy.png", row: 1, col: 3 },
};

let units = structuredClone(initialUnits);
let selectedUnitId = "hero";

const gridEl = document.getElementById("grid");
const logListEl = document.getElementById("log-list");
const unitInfoEl = document.getElementById("unit-info");

function addLog(message) {
  const li = document.createElement("li");
  li.className = "log-item";
  const time = new Date().toLocaleTimeString("ja-JP", { hour12: false });
  li.innerHTML = `<span class="log-time">[${time}]</span>${message}`;
  logListEl.prepend(li);
}

function renderUnitInfo() {
  const u = units[selectedUnitId];
  const mod = getTileModifier(u.row, u.col, u.side);
  unitInfoEl.textContent =
    `選択中：${u.name}（基準：${u.side === "hero" ? "味方陣営" : "敵陣営"}） ／ ` +
    `位置：(${u.row + 1}行目, ${u.col + 1}列目) ／ ${mod.label}`;
}

function renderGrid() {
  gridEl.innerHTML = "";
  const activeSide = units[selectedUnitId].side;

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const cell = document.createElement("button");
      cell.type = "button";
      // 選択中キャラの陣営基準で盤面の補正表示を切り替える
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

document.querySelectorAll(".unit-selector .btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    selectedUnitId = btn.dataset.unit;
    document.querySelectorAll(".unit-selector .btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    renderGrid(); // 陣営に合わせて盤面の前衛/後衛表示も更新
  });
});

document.getElementById("reset-btn").addEventListener("click", () => {
  units = structuredClone(initialUnits);
  addLog("盤面を初期配置にリセットしました。");
  renderGrid();
});

document.getElementById("clear-log-btn").addEventListener("click", () => {
  logListEl.innerHTML = "";
});

renderGrid();
addLog("サンドボックスを起動しました（前衛＝耐久アップ／後衛＝火力アップ）。");
