"use strict";

const CHARACTER_DATA = [
  { key: "ruby", name: "Ruby Razzleberry", region: "Razzle Ridge", color: "#ff425e", image: "assets/characters/Ruby_Razzleberry.png", tip: "Ruby says: Go bold — big matches make big magic!", lore: "A fizzy ruby-red ridge where the Heartberry's first spark still glows under crystal vines." },
  { key: "blue", name: "Bubbly Bluebelle", region: "Bluebelle Bay", color: "#4b8dff", image: "assets/characters/Bubbly_Bluebelle.png", tip: "Bluebelle says: Slow down, scan the board, then make the clever move.", lore: "A calm sapphire coast filled with floating libraries, tideglass clues, and clever puzzle currents." },
  { key: "plum", name: "Plumbleberry", region: "Moonplum Hollow", color: "#9453d8", image: "assets/characters/Plumbleberry.png", tip: "Plumbleberry says: The quietest move can reveal the biggest secret.", lore: "A twilight orchard where moonlit fruit reveals hidden paths and mysterious purple footprints." },
  { key: "green", name: "Gooseberry Giggles", region: "Giggle Grove", color: "#82bf3f", image: "assets/characters/Gooseberry_Giggles.png", tip: "Gooseberry says: If the board looks weird, make it weirder!", lore: "A springy green forest of bounceberry bridges, crooked signs, and shortcuts that refuse to behave." },
  { key: "sunny", name: "Sunny Goldenberry", region: "Golden Glow Gardens", color: "#ffd447", image: "assets/characters/Sunny_Goldenberry.png", tip: "Sunny says: Keep shining — every combo is progress!", lore: "A glowing garden where sunbells recharge tired travelers and tiny light-orbs dance between flowers." },
  { key: "orange", name: "Tangerberry", region: "Tangerine Trail", color: "#ff8a32", image: "assets/characters/Tangerberry.png", tip: "Tangerberry says: Try the move nobody else would think of.", lore: "A creative orange canyon full of sketch stations, painted signs, wild inventions, and paths that change with new ideas." }
];

const LEVELS = Array.from({ length: 24 }, (_, i) => {
  const regionIndex = Math.floor(i / 4);
  const within = i % 4;
  const target = 1200 + i * 250 + within * 100;
  const moves = Math.max(16, 24 - Math.floor(i / 5));
  return {
    number: i + 1,
    regionIndex,
    target,
    moves,
    coins: 40 + i * 5
  };
});

const BADGES = [
  { id: "first-bloom", icon: "🌱", name: "FIRST BLOOM", test: s => s.completedLevels >= 1 },
  { id: "razzle-runner", icon: "❤️", name: "RAZZLE RUNNER", test: s => s.completedLevels >= 4 },
  { id: "combo-crafter", icon: "💥", name: "COMBO CRAFTER", test: s => s.maxCombo >= 3 },
  { id: "star-collector", icon: "⭐", name: "STAR COLLECTOR", test: s => s.totalStars >= 15 },
  { id: "power-popper", icon: "🌈", name: "POWER POPPER", test: s => s.powersUsed >= 5 },
  { id: "daily-darling", icon: "🏅", name: "DAILY DARLING", test: s => s.dailyCompleted >= 3 }
];

const DEFAULT_SAVE = {
  profile: { name: "Berry Player", avatar: CHARACTER_DATA[0].image },
  unlocked: 1,
  levelScores: {},
  levelStars: {},
  coins: 150,
  powers: { shuffle: 2, hammer: 2, rainbow: 1 },
  stats: {
    popped: 0,
    scoreEarned: 0,
    completedLevels: 0,
    totalStars: 0,
    maxCombo: 0,
    powersUsed: 0,
    dailyCompleted: 0
  },
  badges: [],
  sound: true,
  daily: null
};

const els = {};
let save = loadSave();
let board = [];
let selectedIndex = null;
let activeLevel = 1;
let currentScore = 0;
let currentMoves = 0;
let resolving = false;
let hammerMode = false;
let currentCombo = 0;
let audioContext = null;

function $(id) { return document.getElementById(id); }
function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }
function delay(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }
function todayKey() { return new Date().toISOString().slice(0, 10); }

function loadSave() {
  try {
    const raw = localStorage.getItem("heartberryQuestSaveV1");
    if (!raw) return structuredClone(DEFAULT_SAVE);
    const parsed = JSON.parse(raw);
    return {
      ...structuredClone(DEFAULT_SAVE),
      ...parsed,
      profile: { ...DEFAULT_SAVE.profile, ...(parsed.profile || {}) },
      powers: { ...DEFAULT_SAVE.powers, ...(parsed.powers || {}) },
      stats: { ...DEFAULT_SAVE.stats, ...(parsed.stats || {}) },
      levelScores: parsed.levelScores || {},
      levelStars: parsed.levelStars || {},
      badges: Array.isArray(parsed.badges) ? parsed.badges : []
    };
  } catch (error) {
    console.warn("Save data could not be read. Starting fresh.", error);
    return structuredClone(DEFAULT_SAVE);
  }
}

function persist() {
  localStorage.setItem("heartberryQuestSaveV1", JSON.stringify(save));
}

function cacheElements() {
  [
    "mapView","gameView","worldMap","challengeGrid","badgeRow","profileBadgeRow","coinCount","starCount","headerName","headerAvatar",
    "profileOpen","badgeProfileOpen","profileModal","profileForm","profileAvatarPreview","playerName","avatarPresets","avatarUpload","profileStars",
    "profileLevels","profileBadges","profileCoins","continueButton","dailyJump","dailySection","dailyStreak","brandHome","soundToggle","backToMap",
    "gameRegion","gameLevelTitle","gameScore","gameMoves","goalText","goalBar","goalCurrent","goalTarget","levelMascot","mascotTip","gameBoard",
    "shufflePower","hammerPower","rainbowPower","shuffleCount","hammerCount","rainbowCount","comboBanner","liveStars","resultModal","resultMascot",
    "resultEyebrow","resultTitle","resultStars","resultMessage","resultScore","resultMap","resultNext","toastStack","particleLayer","mobileMap",
    "mobileDaily","mobileProfile"
  ].forEach(id => { els[id] = $(id); });
}

function initDaily() {
  const key = todayKey();
  if (!save.daily || save.daily.date !== key) {
    const daySeed = Number(key.replaceAll("-", ""));
    const variants = [
      { type: "popped", icon: "🍓", title: "BERRY BINGE", text: "Pop berries in any level", target: 70 + (daySeed % 4) * 10, reward: 60 },
      { type: "score", icon: "✨", title: "SPARKLE SCORE", text: "Earn score across your runs", target: 4200 + (daySeed % 3) * 800, reward: 80 },
      { type: "levels", icon: "🏆", title: "TRAIL TREKKER", text: "Complete levels today", target: 2 + (daySeed % 2), reward: 100 }
    ];
    save.daily = { date: key, challenges: variants.map(v => ({ ...v, progress: 0, claimed: false })) };
    persist();
  }
}

function renderAll() {
  updateProfileUI();
  updateStatsUI();
  renderDaily();
  renderWorldMap();
  updateBadges();
  renderBadges();
  updatePowerUI();
}

function updateProfileUI() {
  els.headerName.textContent = save.profile.name || "Berry Player";
  els.headerAvatar.src = save.profile.avatar;
  els.profileAvatarPreview.src = save.profile.avatar;
  els.playerName.value = save.profile.name || "Berry Player";
  els.profileStars.textContent = save.stats.totalStars;
  els.profileLevels.textContent = save.stats.completedLevels;
  els.profileBadges.textContent = save.badges.length;
  els.profileCoins.textContent = save.coins;
}

function updateStatsUI() {
  els.coinCount.textContent = save.coins;
  els.starCount.textContent = save.stats.totalStars;
}

function renderAvatarPresets() {
  els.avatarPresets.innerHTML = "";
  CHARACTER_DATA.forEach(char => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "avatar-preset";
    if (save.profile.avatar === char.image) button.classList.add("selected");
    button.title = char.name;
    button.innerHTML = `<img src="${char.image}" alt="${char.name}" />`;
    button.addEventListener("click", () => {
      save.profile.avatar = char.image;
      els.profileAvatarPreview.src = char.image;
      renderAvatarPresets();
    });
    els.avatarPresets.appendChild(button);
  });
}

function renderDaily() {
  initDaily();
  els.challengeGrid.innerHTML = "";
  const completed = save.daily.challenges.filter(c => c.claimed).length;
  els.dailyStreak.textContent = Math.max(1, completed);
  save.daily.challenges.forEach((challenge, index) => {
    const pct = clamp((challenge.progress / challenge.target) * 100, 0, 100);
    const card = document.createElement("article");
    card.className = `challenge-card${challenge.claimed ? " complete" : ""}`;
    card.innerHTML = `
      <div class="challenge-icon">${challenge.claimed ? "✅" : challenge.icon}</div>
      <h3>${challenge.title}</h3>
      <p>${challenge.claimed ? `Complete! +${challenge.reward} coins added.` : challenge.text}</p>
      <div class="challenge-progress"><span style="width:${pct}%"></span></div>
      <div class="challenge-meta"><span>${Math.min(challenge.progress, challenge.target)} / ${challenge.target}</span><span>🪙 ${challenge.reward}</span></div>
    `;
    card.dataset.index = index;
    els.challengeGrid.appendChild(card);
  });
}

function renderWorldMap() {
  els.worldMap.innerHTML = "";
  CHARACTER_DATA.forEach((char, regionIndex) => {
    const region = document.createElement("article");
    region.className = "region-block";
    region.style.setProperty("--region", char.color);
    const start = regionIndex * 4;
    const levelsMarkup = LEVELS.slice(start, start + 4).map(level => {
      const unlocked = level.number <= save.unlocked;
      const stars = Number(save.levelStars[level.number] || 0);
      const current = level.number === save.unlocked && unlocked;
      return `<button class="level-node${current ? " current" : ""}" data-level="${level.number}" ${unlocked ? "" : "disabled"} aria-label="${unlocked ? `Play level ${level.number}` : `Level ${level.number} locked`}">
        <strong>${level.number}</strong>
        <small>${current ? "NEXT" : unlocked ? "PLAY" : "LOCKED"}</small>
        <div class="node-stars">${"★".repeat(stars)}${"☆".repeat(3-stars)}</div>
      </button>`;
    }).join("");

    region.innerHTML = `
      <div class="region-story">
        <img src="${char.image}" alt="${char.name}" />
        <div><span class="eyebrow">WORLD ${regionIndex + 1}</span><h3>${char.region}</h3><p>${char.lore}</p></div>
      </div>
      <div class="region-levels">${levelsMarkup}</div>
    `;
    els.worldMap.appendChild(region);
  });

  els.worldMap.querySelectorAll(".level-node:not(:disabled)").forEach(button => {
    button.addEventListener("click", () => startLevel(Number(button.dataset.level)));
  });
}

function updateBadges() {
  let changed = false;
  BADGES.forEach(badge => {
    if (!save.badges.includes(badge.id) && badge.test(save.stats)) {
      save.badges.push(badge.id);
      save.coins += 75;
      changed = true;
      toast(`🏅 Badge unlocked: ${badge.name} (+75 coins)`);
      burstParticles(window.innerWidth * .5, window.innerHeight * .35, badge.icon);
      playTone(620, .12);
    }
  });
  if (changed) persist();
}

function renderBadges() {
  const markup = BADGES.map(badge => {
    const unlocked = save.badges.includes(badge.id);
    return `<div class="badge-item${unlocked ? "" : " locked"}"><div class="badge-medal">${unlocked ? badge.icon : "?"}</div><strong>${badge.name}</strong></div>`;
  }).join("");
  els.badgeRow.innerHTML = markup;
  els.profileBadgeRow.innerHTML = markup;
}

function showView(view) {
  els.mapView.classList.toggle("active", view === "map");
  els.gameView.classList.toggle("active", view === "game");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function startLevel(levelNumber) {
  activeLevel = clamp(levelNumber, 1, LEVELS.length);
  const level = LEVELS[activeLevel - 1];
  const char = CHARACTER_DATA[level.regionIndex];
  currentScore = 0;
  currentMoves = level.moves;
  selectedIndex = null;
  resolving = false;
  hammerMode = false;
  currentCombo = 0;
  board = createStartingBoard();

  els.gameRegion.textContent = char.region.toUpperCase();
  els.gameLevelTitle.textContent = `LEVEL ${activeLevel}`;
  els.goalText.textContent = `Reach ${level.target.toLocaleString()} points`;
  els.goalTarget.textContent = level.target;
  els.levelMascot.src = char.image;
  els.mascotTip.textContent = char.tip;
  updateGameHUD();
  renderBoard();
  showView("game");
  playTone(420, .08);
}

function createStartingBoard() {
  const arr = new Array(64).fill(0);
  for (let i = 0; i < 64; i++) {
    let type;
    let attempts = 0;
    do {
      type = Math.floor(Math.random() * 6);
      attempts++;
    } while (attempts < 20 && wouldCreateImmediateMatch(arr, i, type));
    arr[i] = type;
  }
  return arr;
}

function wouldCreateImmediateMatch(arr, index, type) {
  const row = Math.floor(index / 8);
  const col = index % 8;
  if (col >= 2 && arr[index - 1] === type && arr[index - 2] === type) return true;
  if (row >= 2 && arr[index - 8] === type && arr[index - 16] === type) return true;
  return false;
}

function renderBoard() {
  els.gameBoard.innerHTML = "";
  board.forEach((type, index) => {
    const tile = document.createElement("button");
    tile.type = "button";
    tile.className = `berry-tile type-${type}`;
    if (selectedIndex === index) tile.classList.add("selected");
    if (hammerMode) tile.classList.add("hammer-mode");
    tile.dataset.index = index;
    tile.setAttribute("role", "gridcell");
    tile.setAttribute("aria-label", `${CHARACTER_DATA[type].name} berry, row ${Math.floor(index/8)+1}, column ${(index%8)+1}`);
    tile.addEventListener("click", () => onTileClick(index));
    els.gameBoard.appendChild(tile);
  });
}

async function onTileClick(index) {
  if (resolving) return;
  if (hammerMode) {
    if (save.powers.hammer <= 0) return;
    hammerMode = false;
    usePower("hammer");
    await hammerTile(index);
    return;
  }

  if (selectedIndex === null) {
    selectedIndex = index;
    renderBoard();
    playTone(300, .03);
    return;
  }
  if (selectedIndex === index) {
    selectedIndex = null;
    renderBoard();
    return;
  }
  if (!areAdjacent(selectedIndex, index)) {
    selectedIndex = index;
    renderBoard();
    return;
  }

  const first = selectedIndex;
  selectedIndex = null;
  await attemptSwap(first, index);
}

function areAdjacent(a, b) {
  const ar = Math.floor(a/8), ac = a%8, br = Math.floor(b/8), bc = b%8;
  return Math.abs(ar-br) + Math.abs(ac-bc) === 1;
}

async function attemptSwap(a, b) {
  resolving = true;
  [board[a], board[b]] = [board[b], board[a]];
  renderBoard();
  await delay(130);
  const matches = findMatches();
  if (matches.size === 0) {
    [board[a], board[b]] = [board[b], board[a]];
    renderBoard();
    playTone(160, .08);
    resolving = false;
    return;
  }

  currentMoves--;
  currentCombo = 0;
  await resolveBoard();
  resolving = false;
  updateGameHUD();
  checkLevelState();
}

function findMatches() {
  const matched = new Set();
  for (let row = 0; row < 8; row++) {
    let start = 0;
    for (let col = 1; col <= 8; col++) {
      const same = col < 8 && board[row*8+col] === board[row*8+start] && board[row*8+start] !== null;
      if (!same) {
        if (col - start >= 3) for (let c = start; c < col; c++) matched.add(row*8+c);
        start = col;
      }
    }
  }
  for (let col = 0; col < 8; col++) {
    let start = 0;
    for (let row = 1; row <= 8; row++) {
      const same = row < 8 && board[row*8+col] === board[start*8+col] && board[start*8+col] !== null;
      if (!same) {
        if (row - start >= 3) for (let r = start; r < row; r++) matched.add(r*8+col);
        start = row;
      }
    }
  }
  return matched;
}

async function resolveBoard() {
  let matches = findMatches();
  while (matches.size > 0) {
    currentCombo++;
    save.stats.maxCombo = Math.max(save.stats.maxCombo, currentCombo);
    const multiplier = 1 + (currentCombo - 1) * .5;
    const points = Math.round(matches.size * 60 * multiplier);
    currentScore += points;
    save.stats.popped += matches.size;
    save.stats.scoreEarned += points;
    advanceDaily("popped", matches.size);
    advanceDaily("score", points);

    const tiles = [...els.gameBoard.children];
    matches.forEach(i => tiles[i]?.classList.add("matched"));
    if (matches.size >= 4) matches.forEach(i => tiles[i]?.classList.add("sparkle-match"));
    showCombo(currentCombo, matches.size);
    playTone(420 + currentCombo * 70, .07);
    createBoardParticles(matches);
    updateGameHUD();
    await delay(230);

    matches.forEach(i => { board[i] = null; });
    collapseBoard();
    refillBoard();
    renderBoard();
    await delay(210);
    matches = findMatches();
  }
  persist();
  renderDaily();
  updateBadges();
  renderBadges();
}

function collapseBoard() {
  for (let col = 0; col < 8; col++) {
    const values = [];
    for (let row = 7; row >= 0; row--) {
      const val = board[row*8+col];
      if (val !== null) values.push(val);
    }
    for (let row = 7, k = 0; row >= 0; row--, k++) board[row*8+col] = k < values.length ? values[k] : null;
  }
}

function refillBoard() {
  for (let i = 0; i < board.length; i++) {
    if (board[i] === null) board[i] = Math.floor(Math.random() * 6);
  }
}

function showCombo(combo, count) {
  let text = "BERRY POP!";
  if (count >= 6 || combo >= 4) text = "HEARTBERRY HAVOC!";
  else if (combo >= 3) text = "BERRY BLAST!";
  else if (combo >= 2) text = "JUICY COMBO!";
  els.comboBanner.textContent = text;
  els.comboBanner.classList.remove("show");
  void els.comboBanner.offsetWidth;
  els.comboBanner.classList.add("show");
}

function updateGameHUD() {
  const level = LEVELS[activeLevel - 1];
  els.gameScore.textContent = currentScore.toLocaleString();
  els.gameMoves.textContent = currentMoves;
  els.goalCurrent.textContent = currentScore.toLocaleString();
  els.goalBar.style.width = `${clamp((currentScore/level.target)*100,0,100)}%`;
  const stars = liveStarCount(currentScore, level.target);
  els.liveStars.textContent = "★".repeat(stars) + "☆".repeat(3-stars);
}

function liveStarCount(score, target) {
  if (score < target) return 0;
  if (score >= target * 1.55) return 3;
  if (score >= target * 1.25) return 2;
  return 1;
}

function checkLevelState() {
  const level = LEVELS[activeLevel - 1];
  if (currentScore >= level.target) {
    finishLevel(true);
  } else if (currentMoves <= 0) {
    finishLevel(false);
  }
}

function finishLevel(won) {
  const level = LEVELS[activeLevel - 1];
  const char = CHARACTER_DATA[level.regionIndex];
  els.resultMascot.src = won ? char.image : CHARACTER_DATA[2].image;
  els.resultEyebrow.textContent = won ? "LEVEL COMPLETE" : "OUT OF MOVES";
  els.resultTitle.textContent = won ? ["BERRY BRILLIANT!","JUICY WORK!","SPARKLE RESTORED!"][activeLevel % 3] : "SO CLOSE!";
  els.resultScore.textContent = currentScore.toLocaleString();

  if (won) {
    const stars = liveStarCount(currentScore, level.target);
    const oldStars = Number(save.levelStars[activeLevel] || 0);
    const oldScore = Number(save.levelScores[activeLevel] || 0);
    save.levelStars[activeLevel] = Math.max(oldStars, stars);
    save.levelScores[activeLevel] = Math.max(oldScore, currentScore);
    save.unlocked = Math.min(LEVELS.length, Math.max(save.unlocked, activeLevel + 1));
    save.coins += level.coins;
    save.stats.completedLevels = Object.keys(save.levelStars).filter(k => Number(save.levelStars[k]) > 0).length;
    save.stats.totalStars = Object.values(save.levelStars).reduce((sum,n) => sum + Number(n || 0), 0);
    advanceDaily("levels", 1);
    els.resultStars.textContent = "★".repeat(stars) + "☆".repeat(3-stars);
    els.resultMessage.textContent = `${char.name} restored another spark to ${char.region}. You earned ${level.coins} coins!`;
    els.resultNext.textContent = activeLevel < LEVELS.length ? "NEXT LEVEL ▶" : "BACK TO MAP ✨";
    burstParticles(window.innerWidth/2, window.innerHeight/2, "✨", 42);
    playWinFanfare();
  } else {
    els.resultStars.textContent = "☆☆☆";
    els.resultMessage.textContent = "The Heartberry spark is still close. Shuffle your strategy and give this level another pop!";
    els.resultNext.textContent = "RETRY ↻";
    playTone(170, .18);
  }

  persist();
  renderAll();
  els.resultModal.dataset.won = won ? "true" : "false";
  if (!els.resultModal.open) els.resultModal.showModal();
}

function advanceDaily(type, amount) {
  initDaily();
  let completedNow = 0;
  save.daily.challenges.forEach(challenge => {
    if (challenge.type !== type || challenge.claimed) return;
    challenge.progress = Math.min(challenge.target, challenge.progress + amount);
    if (challenge.progress >= challenge.target) {
      challenge.claimed = true;
      save.coins += challenge.reward;
      completedNow++;
      toast(`✅ Daily complete: ${challenge.title} (+${challenge.reward} coins)`);
    }
  });
  if (completedNow) {
    save.stats.dailyCompleted += completedNow;
    updateStatsUI();
  }
}

function updatePowerUI() {
  els.shuffleCount.textContent = save.powers.shuffle;
  els.hammerCount.textContent = save.powers.hammer;
  els.rainbowCount.textContent = save.powers.rainbow;
  els.shufflePower.disabled = save.powers.shuffle <= 0;
  els.hammerPower.disabled = save.powers.hammer <= 0;
  els.rainbowPower.disabled = save.powers.rainbow <= 0;
}

function usePower(kind) {
  if (save.powers[kind] <= 0) return false;
  save.powers[kind]--;
  save.stats.powersUsed++;
  persist();
  updatePowerUI();
  updateBadges();
  renderBadges();
  return true;
}

async function shuffleBoard() {
  if (resolving || save.powers.shuffle <= 0) return;
  resolving = true;
  if (!usePower("shuffle")) { resolving = false; return; }
  playTone(520, .1);
  for (let i = board.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [board[i], board[j]] = [board[j], board[i]];
  }
  renderBoard();
  await delay(250);
  while (findMatches().size > 0) {
    board = createStartingBoard();
  }
  renderBoard();
  resolving = false;
  toast("🔀 Board shuffled!");
}

function activateHammer() {
  if (resolving || save.powers.hammer <= 0) return;
  hammerMode = !hammerMode;
  selectedIndex = null;
  renderBoard();
  toast(hammerMode ? "🔨 Tap one berry to bonk it away." : "Hammer cancelled.");
}

async function hammerTile(index) {
  resolving = true;
  const tile = els.gameBoard.children[index];
  tile?.classList.add("matched");
  createBoardParticles(new Set([index]));
  await delay(220);
  board[index] = null;
  currentScore += 90;
  save.stats.popped += 1;
  save.stats.scoreEarned += 90;
  advanceDaily("popped", 1);
  advanceDaily("score", 90);
  collapseBoard();
  refillBoard();
  renderBoard();
  await resolveBoard();
  resolving = false;
  updateGameHUD();
  checkLevelState();
}

async function rainbowPop() {
  if (resolving || save.powers.rainbow <= 0) return;
  resolving = true;
  if (!usePower("rainbow")) { resolving = false; return; }
  const counts = Array(6).fill(0);
  board.forEach(t => counts[t]++);
  const targetType = counts.indexOf(Math.max(...counts));
  const matches = new Set();
  board.forEach((t,i) => { if (t === targetType) matches.add(i); });
  const tiles = [...els.gameBoard.children];
  matches.forEach(i => tiles[i]?.classList.add("matched"));
  showCombo(4, matches.size);
  createBoardParticles(matches);
  playTone(780, .14);
  await delay(250);
  const points = matches.size * 75;
  currentScore += points;
  save.stats.popped += matches.size;
  save.stats.scoreEarned += points;
  advanceDaily("popped", matches.size);
  advanceDaily("score", points);
  matches.forEach(i => { board[i] = null; });
  collapseBoard();
  refillBoard();
  renderBoard();
  await resolveBoard();
  resolving = false;
  updateGameHUD();
  checkLevelState();
}

function createBoardParticles(matchSet) {
  const boardRect = els.gameBoard.getBoundingClientRect();
  matchSet.forEach(index => {
    const tile = els.gameBoard.children[index];
    if (!tile) return;
    const rect = tile.getBoundingClientRect();
    burstParticles(rect.left + rect.width/2, rect.top + rect.height/2, "", 5, CHARACTER_DATA[board[index] ?? 0].color);
  });
}

function burstParticles(x, y, symbol = "", count = 14, color = null) {
  for (let i = 0; i < count; i++) {
    const p = document.createElement("span");
    p.className = "particle";
    p.style.left = `${x}px`;
    p.style.top = `${y}px`;
    p.style.setProperty("--dx", `${(Math.random()-.5)*180}px`);
    p.style.setProperty("--dy", `${(Math.random()-.65)*180}px`);
    p.style.setProperty("--rot", `${(Math.random()-.5)*540}deg`);
    p.style.background = color || CHARACTER_DATA[Math.floor(Math.random()*6)].color;
    if (symbol) { p.textContent = symbol; p.style.background = "transparent"; p.style.fontSize = "18px"; }
    els.particleLayer.appendChild(p);
    setTimeout(() => p.remove(), 950);
  }
}

function toast(message) {
  const div = document.createElement("div");
  div.className = "toast";
  div.textContent = message;
  els.toastStack.appendChild(div);
  setTimeout(() => {
    div.style.opacity = "0";
    div.style.transform = "translateX(30px)";
    setTimeout(() => div.remove(), 250);
  }, 2600);
}

function getAudioContext() {
  if (!save.sound) return null;
  if (!audioContext) audioContext = new (window.AudioContext || window.webkitAudioContext)();
  return audioContext;
}

function playTone(freq, duration = .07) {
  const ctx = getAudioContext();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(.045, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(.001, ctx.currentTime + duration);
  osc.connect(gain); gain.connect(ctx.destination);
  osc.start(); osc.stop(ctx.currentTime + duration);
}

function playWinFanfare() {
  if (!save.sound) return;
  [523,659,784,1047].forEach((freq,i) => setTimeout(() => playTone(freq,.12), i*90));
}

function toggleSound() {
  save.sound = !save.sound;
  persist();
  els.soundToggle.textContent = save.sound ? "🔊" : "🔇";
  els.soundToggle.setAttribute("aria-label", save.sound ? "Turn sound off" : "Turn sound on");
  if (save.sound) playTone(520,.08);
}

function openProfile() {
  updateProfileUI();
  renderAvatarPresets();
  renderBadges();
  if (!els.profileModal.open) els.profileModal.showModal();
}

function saveProfileForm(event) {
  event.preventDefault();
  const name = els.playerName.value.trim().replace(/\s+/g, " ").slice(0,18) || "Berry Player";
  save.profile.name = name;
  persist();
  updateProfileUI();
  els.profileModal.close();
  toast(`✨ Profile saved, ${name}!`);
}

function onAvatarUpload(event) {
  const file = event.target.files?.[0];
  if (!file || !file.type.startsWith("image/")) return;
  const reader = new FileReader();
  reader.onload = () => {
    const source = new Image();
    source.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 256; canvas.height = 256;
      const ctx = canvas.getContext("2d");
      const scale = Math.max(256/source.width, 256/source.height);
      const w = source.width * scale, h = source.height * scale;
      ctx.drawImage(source, (256-w)/2, (256-h)/2, w, h);
      save.profile.avatar = canvas.toDataURL("image/jpeg", .82);
      els.profileAvatarPreview.src = save.profile.avatar;
      renderAvatarPresets();
    };
    source.src = reader.result;
  };
  reader.readAsDataURL(file);
}

function bindEvents() {
  els.profileOpen.addEventListener("click", openProfile);
  els.badgeProfileOpen.addEventListener("click", openProfile);
  els.mobileProfile.addEventListener("click", openProfile);
  els.profileForm.addEventListener("submit", saveProfileForm);
  els.avatarUpload.addEventListener("change", onAvatarUpload);
  els.soundToggle.addEventListener("click", toggleSound);
  els.brandHome.addEventListener("click", () => showView("map"));
  els.backToMap.addEventListener("click", () => { showView("map"); renderWorldMap(); });
  els.continueButton.addEventListener("click", () => startLevel(save.unlocked));
  els.dailyJump.addEventListener("click", () => els.dailySection.scrollIntoView({ behavior: "smooth", block: "start" }));
  els.mobileMap.addEventListener("click", () => showView("map"));
  els.mobileDaily.addEventListener("click", () => { showView("map"); setTimeout(() => els.dailySection.scrollIntoView({ behavior: "smooth" }), 100); });
  els.shufflePower.addEventListener("click", shuffleBoard);
  els.hammerPower.addEventListener("click", activateHammer);
  els.rainbowPower.addEventListener("click", rainbowPop);
  els.resultMap.addEventListener("click", () => { els.resultModal.close(); showView("map"); renderWorldMap(); });
  els.resultNext.addEventListener("click", () => {
    const won = els.resultModal.dataset.won === "true";
    els.resultModal.close();
    if (won && activeLevel < LEVELS.length) startLevel(activeLevel + 1);
    else if (won) showView("map");
    else startLevel(activeLevel);
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && hammerMode) { hammerMode = false; renderBoard(); }
  });
}

function init() {
  cacheElements();
  initDaily();
  bindEvents();
  els.soundToggle.textContent = save.sound ? "🔊" : "🔇";
  renderAvatarPresets();
  renderAll();
}

document.addEventListener("DOMContentLoaded", init);
