// ゲームバージョン
const GAME_VERSION = "3.0.1";

// ホーム画面のバージョン表示要素に反映
document.addEventListener("DOMContentLoaded", () => {
  const versionEl = document.getElementById("version");
  if(versionEl) versionEl.textContent = "バージョン: " + GAME_VERSION;
});


/* game.js - 拡張版（特殊マス・マップ・BGM切替・カオス・自動再戦・戦績） */
document.addEventListener("DOMContentLoaded", () => {
  // --- DOM ---
  const homeScreen = document.getElementById("homeScreen");
  const gameScreen = document.getElementById("gameScreen");
  const startBtn = document.getElementById("startBtn");
  const backHomeBtn = document.getElementById("backHomeBtn");
  const boardContainer = document.getElementById("boardContainer");
  const message = document.getElementById("message");
  const scoreboard = document.getElementById("scoreboard");
  const restartBtn = document.getElementById("restart");
  const boardSizeInput = document.getElementById("boardSize");
  const winLengthInput = document.getElementById("winLength");
  const turnTimeInput = document.getElementById("turnTimeInput");
  const charDivs = document.querySelectorAll("#characterSelect .char");
  const randomOrderBtn = document.getElementById("randomOrderBtn");
  const mapSelect = document.getElementById("mapSelect");
  const specialPctInput = document.getElementById("specialPct");
  const chaosToggle = document.getElementById("chaosToggle");
  const autoRematchCheckbox = document.getElementById("autoRematch");
  const rematchDelayInput = document.getElementById("rematchDelay");

  // AUDIO elements
  const bgmEls = {
    bgm1: document.getElementById("bgm1"),
    bgm2: document.getElementById("bgm2"),
    bgm3: document.getElementById("bgm3")
  };
  const bgmSelect = document.getElementById("bgmSelect");
  const bgmToggle = document.getElementById("bgmToggle");
  const bgmVolume = document.getElementById("bgmVolume");
  const seVolume = document.getElementById("seVolume");
  const placeSE = document.getElementById("placeSE");
  const winSE = document.getElementById("winSE");
  const drawSE = document.getElementById("drawSE");
  const chaosSE = document.getElementById("chaosSE");

  const winnerPopup = document.getElementById("winnerPopup");
  const turnBubble = document.getElementById("turnBubble");
  const turnNameEl = document.getElementById("turnName");
  const turnIcon = document.getElementById("turnIcon");
  const turnTimerProgress = document.getElementById("turnTimerProgress");

  // --- game state ---
  const playersSymbols = ["○","×","△","□"];
  let players = []; // {symbol, name}
  let playerCount = 2;
  let currentPlayerIndex = 0;
  let boardSize = 5;
  let winLength = 3;
  let gameState = []; // "" or symbol or "removed"
  let gameActive = true;
  let scores = [];
  let useImages = true;
  let turnTime = 10;
  let timerInterval = null;
  let turnReverse = false; // for reverse-turn chaos
  let specialPct = 10;
  let chaosMode = false;
  let autoRematch = false;
  let rematchDelay = 3;

  // stats
  const STATS_KEY = "oxds_stats_v1";
  let stats = loadStats();

  // --- util ---
  function setBGMVolume(v){ Object.values(bgmEls).forEach(a=>a.volume = v); }
  setBGMVolume(parseFloat(bgmVolume.value));
  function playAudio(a, v=1){ if(!a) return; a.volume = Math.min(parseFloat(seVolume.value||0.8), v); try{ a.currentTime=0; a.play(); }catch(e){} }

  // --- UI helpers ---
  function updateStatsUI(){
    const el = document.getElementById("statsList");
    if(!stats.totalGames){ el.textContent = "まだ試合がありません。"; return; }
    el.innerHTML = `
      総試合数: ${stats.totalGames} / 引き分け: ${stats.draws} <br>
      プレイヤー別勝利: ${JSON.stringify(stats.wins)}
    `;
  }
  updateStatsUI();

  // --- map selection ---
  function applyMap(name){
    document.body.classList.remove("map-grass","map-night","map-space","map-neon");
    if(name==="grass") document.body.classList.add("map-grass");
    if(name==="night") document.body.classList.add("map-night");
    if(name==="space")  document.body.classList.add("map-space");
    if(name==="neon")   document.body.classList.add("map-neon");
  }
  mapSelect.addEventListener("change", ()=> applyMap(mapSelect.value) );

  // --- char select behavior ---
  charDivs.forEach(div=>{
    div.addEventListener("click", ()=> div.classList.toggle("selected"));
  });

  randomOrderBtn.addEventListener("click", ()=>{
    const container = document.getElementById("characterSelect");
    // shuffle only selected elements but keep others in place (we'll place shuffled at end)
    const selected = Array.from(container.querySelectorAll(".char.selected"));
    if(selected.length <= 1) return;
    const shuffled = shuffleArray(selected.slice());
    // fade out animation
    selected.forEach(d=>d.style.opacity=0.3);
    setTimeout(()=>{
      shuffled.forEach(d => container.appendChild(d));
      shuffled.forEach(d=> d.style.opacity = 1);
    }, 220);
  });

  function shuffleArray(arr){
    for(let i=arr.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [arr[i],arr[j]]=[arr[j],arr[i]];
    }
    return arr;
  }

  // --- start game ---
  startBtn.addEventListener("click", ()=>{
    players = [];
    const selected = Array.from(document.querySelectorAll("#characterSelect .char.selected"));
    selected.forEach(div=>{
      const idx = parseInt(div.dataset.player);
      const name = div.querySelector(".charName").value.trim() || playersSymbols[idx];
      players.push({ symbol: playersSymbols[idx], name });
    });
    playerCount = players.length;
    if(playerCount < 2){ alert("プレイヤーを2人以上選択してください"); return; }

    // read settings
    boardSize = parseInt(boardSizeInput.value)||5;
    winLength = parseInt(winLengthInput.value)||3;
    turnTime = parseInt(turnTimeInput.value)||10;
    specialPct = Math.max(0, Math.min(50, parseInt(specialPctInput.value||10)));
    chaosMode = chaosToggle.checked;
    autoRematch = autoRematchCheckbox.checked;
    rematchDelay = parseInt(rematchDelayInput.value)||3;

    // BGM selection & volume
    selectBGM(bgmSelect.value);
    setBGMVolume(parseFloat(bgmVolume.value));

    scores = Array(playerCount).fill(0);
    homeScreen.style.display = "none";
    gameScreen.style.display = "block";

    createBoard();
  });

  // selectBGM
  function selectBGM(val){
    Object.values(bgmEls).forEach(a=>{ a.pause(); a.currentTime = 0; });
    const el = bgmEls[val] || bgmEls.bgm1;
    try{ el.play(); }catch(e){}
  }
  bgmSelect.addEventListener("change", ()=> selectBGM(bgmSelect.value) );
  bgmVolume.addEventListener("input", ()=> setBGMVolume(parseFloat(bgmVolume.value)));

  bgmToggle.addEventListener("click", ()=>{
    const cur = bgmEls[bgmSelect.value] || bgmEls.bgm1;
    if(cur.paused){ cur.play(); bgmToggle.textContent = "BGM: ON"; }
    else { cur.pause(); bgmToggle.textContent = "BGM: OFF"; }
  });

  // --- board creation & special tiles ---
  // special tiles: "double" (2-turns for current player) or "skip" (skip next player) or "removed" (blocked)
  function createBoard(){
    boardContainer.innerHTML = "";
    boardContainer.style.gridTemplateColumns = `repeat(${boardSize},1fr)`;
    boardContainer.style.gridTemplateRows = `repeat(${boardSize},1fr)`;
    gameState = Array(boardSize*boardSize).fill("");
    gameActive = true;
    currentPlayerIndex = 0;
    turnReverse = false;
    winnerPopup.style.display = "none";

    // place special tiles randomly
    const total = boardSize*boardSize;
    const specialsCount = Math.floor(total * (specialPct/100));
    const specialIndices = new Set();
    while(specialIndices.size < specialsCount){
      specialIndices.add(Math.floor(Math.random()*total));
    }

    for(let i=0;i<total;i++){
      const cell = document.createElement("div");
      cell.classList.add("cell");
      cell.dataset.index = i;
      // mark special type
      if(specialIndices.has(i)){
        // random type
        const types = ["double","skip","removed"];
        const t = types[Math.floor(Math.random()*types.length)];
        cell.dataset.special = t;
        cell.title = "特殊マス: " + t;
        if(t==="removed"){ cell.classList.add("removed"); cell.dataset.removed = "true"; } // initially blocked
      }
      cell.addEventListener("click", handleCellClick);
      boardContainer.appendChild(cell);
    }

    updateScoreboard();
    updateTurnUI();
    startTurnTimer();
  }

  // --- UI updates ---
  function updateScoreboard(){
    scoreboard.innerHTML = "";
    players.forEach((p, idx)=>{
      const el = document.createElement("div");
      el.classList.add("scoreItem");
      const img = document.createElement("img");
      img.src = `img/${symbolToFile(p.symbol)}.png`;
      const span = document.createElement("span");
      span.textContent = `${p.name}: ${scores[idx]||0}`;
      el.appendChild(img); el.appendChild(span);
      scoreboard.appendChild(el);
    });
  }

  function updateTurnUI(){
    if(winnerPopup.style.display === "block"){ turnBubble.style.display = "none"; return; }
    turnBubble.style.display = "flex";
    const cur = players[currentPlayerIndex];
    turnNameEl.textContent = `${cur.name} の番`;
    turnIcon.src = `img/${symbolToFile(cur.symbol)}.png`;
  }

  function symbolToFile(sym){ return {"○":"circle","×":"cross","△":"triangle","□":"square"}[sym]||"circle"; }

  // --- click handler ---
  function handleCellClick(e){
    if(!gameActive) return;
    const idx = parseInt(e.currentTarget.dataset.index);
    if(gameState[idx] !== "") return; // already placed
    if(e.currentTarget.dataset.removed === "true") return; // blocked
    placeMark(idx);
  }

  // --- place mark + effects ---
  function placeMark(index){
    // safety: if index < 0 => time out skip/auto move
    const actor = players[currentPlayerIndex];
    if(index >= 0){
      gameState[index] = actor.symbol;
      const cell = boardContainer.querySelector(`.cell[data-index='${index}']`);
      if(cell){
        if(cell.dataset.special && cell.dataset.special === "removed"){ /* shouldn't happen */ }
        // render
        cell.classList.add("pop");
        setTimeout(()=> cell.classList.remove("pop"), 250);
        if(useImages) cell.innerHTML = `<img src="img/${symbolToFile(actor.symbol)}.png" alt="">`;
        else cell.textContent = actor.symbol;
      }
      playAudio(placeSE);
    } else {
      // time-out auto-skip: no placement
      message.textContent = `${actor.name} は時間切れ！`;
    }

    // special tile activation when landing
    if(index >= 0){
      const c = boardContainer.querySelector(`.cell[data-index='${index}']`);
      const special = c && c.dataset.special;
      if(special){
        // apply special effect
        runSpecial(special, index);
      }
    }

    // chaos event check (1% each turn start)
    if(chaosMode && Math.random() < 0.01){ runChaosEvent(); }

    // win check only when placed
    if(index >= 0){
      const winLine = checkResultAndGetLine(index, actor.symbol);
      if(winLine){
        gameActive = false; clearInterval(timerInterval);
        scores[currentPlayerIndex] = (scores[currentPlayerIndex]||0) + 1;
        updateScoreboard();
        highlightWinCells(winLine);
        announceWinner(actor.name);
        playAudio(winSE, 0.9);
        saveStatsWin(actor.name);
        return;
      }
    }

    // draw check
    if(!gameState.includes("")){
      gameActive = false; clearInterval(timerInterval);
      announceWinner("引き分け");
      playAudio(drawSE, 0.8);
      saveStatsDraw();
      return;
    }

    // normal next turn handling
    if(index >= 0 && boardContainer.querySelector(`[data-index='${index}']`)?.dataset.special === "double"){
      // current player gets another immediate turn (do not advance currentPlayerIndex)
      message.textContent = `${actor.name} は特殊効果で連続ターン！`;
      // do not advance index, restart timer
      updateTurnUI();
      startTurnTimer();
      return;
    }

    // if special was "skip", nextPlayer will skip the following player in runSpecial implementation
    nextPlayer();
    updateTurnUI();
  }

  // --- special tile effects ---
  function runSpecial(type, index){
    const actor = players[currentPlayerIndex];
    if(type === "double"){
      // just visual: handled by placeMark (we keep current player)
      const cell = boardContainer.querySelector(`[data-index='${index}']`);
      if(cell) cell.classList.add("special-double");
    } else if(type === "skip"){
      // mark next player to be skipped: set a flag on next player's index
      const nxt = (currentPlayerIndex + 1) % playerCount;
      // encode in gameState meta: use object? We'll use an array skipFlags
      skipFlags[nxt] = (skipFlags[nxt] || 0) + 1;
      message.textContent = `${players[nxt].name} は次のターンを飛ばされます！`;
    } else if(type === "removed"){
      // this special was placed as removed (blocked). We can unblock it randomly later — for now just apply no effect.
      message.textContent = `そのマスは壊れていました...`;
    }
  }

  // skip flags
  let skipFlags = {};

  // override nextPlayer to handle skip and reverse
  function nextPlayer(){
    // normal increment or decrement when reversed
    const step = turnReverse ? -1 : 1;
    let tries = 0;
    do{
      currentPlayerIndex = (currentPlayerIndex + step + playerCount) % playerCount;
      // if this player has skip flags, consume one and continue
      if(skipFlags[currentPlayerIndex] && skipFlags[currentPlayerIndex] > 0){
        skipFlags[currentPlayerIndex]--;
        message.textContent = `${players[currentPlayerIndex].name} のターンはスキップされました！`;
        // loop to next
      } else break;
      tries++;
    } while(tries < playerCount);
    startTurnTimer();
  }

  // --- chaos events (1% chance) ---
  function runChaosEvent(){
    // choose random event among a few
    const events = ["removeCell","reverseTurns","doubleScoreNext","shuffleOrder"];
    const pick = events[Math.floor(Math.random()*events.length)];
    playAudio(chaosSE, 0.9);
    if(pick === "removeCell"){
      // choose a random unfilled cell and mark removed
      const emptyIndices = gameState.map((v,i)=> v==="" ? i : -1).filter(i=>i>=0);
      if(emptyIndices.length==0) return;
      const idx = emptyIndices[Math.floor(Math.random()*emptyIndices.length)];
      const c = boardContainer.querySelector(`[data-index='${idx}']`);
      if(c){ c.classList.add("removed"); c.dataset.removed = "true"; gameState[idx] = "removed"; message.textContent = "カオス：盤の1マスが消失！"; }
    } else if(pick === "reverseTurns"){
      turnReverse = !turnReverse; // toggle for next entire round
      message.textContent = "カオス：ターン順が逆になります（次ターン）！";
      // we will flip direction; startTurnTimer continues as normal
    } else if(pick === "doubleScoreNext"){
      // next placement by whoever gets to place will count double (we track flag)
      doubleScoreFlag = true;
      message.textContent = "カオス：次の勝利はポイント2倍！";
    } else if(pick === "shuffleOrder"){
      // shuffle players array but keep current player by index mapping: shuffle order visually and mapping
      const old = players.slice();
      const selected = players.slice();
      shuffleArray(selected);
      players = selected;
      // fix scores mapping accordingly (simple: permute scores map to new player order)
      // For simplicity, we reset scores here (or we could remap). We'll remap according to names.
      const newScores = players.map(p => {
        const idx = old.findIndex(o=>o.name === p.name);
        return idx>=0 ? scores[idx]||0 : 0;
      });
      scores = newScores;
      message.textContent = "カオス：プレイヤー順がシャッフルされました！";
      updateScoreboard();
    }
  }
  let doubleScoreFlag = false;

  // --- win/draw handling ---
  function checkResultAndGetLine(index, symbol){
    const row = Math.floor(index/boardSize);
    const col = index % boardSize;
    function checkDirection(dr,dc){
      let cells = [{r:row,c:col}];
      let r = row+dr, c = col+dc;
      while(r>=0 && r<boardSize && c>=0 && c<boardSize && gameState[r*boardSize+c]===symbol){
        cells.push({r,c}); r+=dr; c+=dc;
      }
      r = row-dr; c = col-dc;
      while(r>=0 && r<boardSize && c>=0 && c<boardSize && gameState[r*boardSize+c]===symbol){
        cells.push({r,c}); r-=dr; c-=dc;
      }
      return cells.length >= winLength ? cells : null;
    }
    return checkDirection(0,1)||checkDirection(1,0)||checkDirection(1,1)||checkDirection(1,-1);
  }

  function highlightWinCells(line){
    line.forEach(p=>{
      const idx = p.r*boardSize + p.c;
      const c = boardContainer.querySelector(`[data-index='${idx}']`);
      if(c) c.classList.add("win");
    });
  }

  function announceWinner(name){
    winnerPopup.textContent = (name==="引き分け")? "引き分け！" : `${name} の勝ち！`;
    winnerPopup.style.display = "block";
    // jump animation for winner char on home screen (if present)
    // save stats handled earlier (already called)
    if(autoRematch){
      setTimeout(()=> {
        winnerPopup.style.display = "none";
        createBoard();
      }, rematchDelay*1000);
    }
  }

  // --- stats persistence ---
  function loadStats(){
    try{
      const s = localStorage.getItem(STATS_KEY);
      if(!s) return { totalGames:0, wins:{}, draws:0 };
      return JSON.parse(s);
    }catch(e){ return { totalGames:0, wins:{}, draws:0 }; }
  }
  function saveStats(){
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
    updateStatsUI();
  }
  function saveStatsWin(name){
    stats.totalGames = (stats.totalGames||0) + 1;
    stats.wins = stats.wins || {};
    stats.wins[name] = (stats.wins[name]||0) + ((doubleScoreFlag)?2:1);
    doubleScoreFlag = false;
    saveStats();
  }
  function saveStatsDraw(){
    stats.totalGames = (stats.totalGames||0) + 1;
    stats.draws = (stats.draws||0) + 1;
    saveStats();
  }
  document.getElementById("resetStatsBtn").addEventListener("click", ()=>{
    if(!confirm("戦績をリセットしますか？")) return;
    stats = { totalGames:0, wins:{}, draws:0 };
    saveStats();
  });

  // --- restart/back ---
  restartBtn.addEventListener("click", ()=>{ clearInterval(timerInterval); createBoard(); });
  backHomeBtn.addEventListener("click", ()=>{ clearInterval(timerInterval); gameScreen.style.display="none"; homeScreen.style.display="block"; });

  // --- home screen state (設定保持用) ---
  let homeState = {
  selectedChars: [],    // 選択したキャラクターのインデックス
  charNames: [],        // キャラクター名
  boardSize: 5,
  winLength: 3,
  turnTime: 10,
  map: "grass",
  specialPct: 10,
  chaosMode: false,
  autoRematch: false,
  rematchDelay: 3
};

// --- start gameで設定を保存 ---
startBtn.addEventListener("click", () => {
  // 選択キャラクター取得
  const selected = Array.from(document.querySelectorAll("#characterSelect .char.selected"));

  // ホーム画面状態を保存
  homeState.selectedChars = selected.map(d => parseInt(d.dataset.player));
  homeState.charNames = selected.map(d => d.querySelector(".charName").value.trim() || "");
  homeState.boardSize = parseInt(boardSizeInput.value) || 5;
  homeState.winLength = parseInt(winLengthInput.value) || 3;
  homeState.turnTime = parseInt(turnTimeInput.value) || 10;
  homeState.map = mapSelect.value;
  homeState.specialPct = parseInt(specialPctInput.value) || 10;
  homeState.chaosMode = chaosToggle.checked;
  homeState.autoRematch = autoRematchCheckbox.checked;
  homeState.rematchDelay = parseInt(rematchDelayInput.value) || 3;

  // ここからゲーム画面へ
  homeScreen.style.display = "none";
  gameScreen.style.display = "block";
});

// --- ホーム画面に戻ったときに設定を復元 ---
backHomeBtn.addEventListener("click", () => {
  gameScreen.style.display = "none";
  homeScreen.style.display = "flex";

  // キャラクター選択を復元
  charDivs.forEach((div, idx) => {
    div.classList.toggle("selected", homeState.selectedChars.includes(idx));
    const nameInput = div.querySelector(".charName");
    if (nameInput) nameInput.value = homeState.charNames[idx] || "";
  });

  // 各設定を復元
  boardSizeInput.value = homeState.boardSize;
  winLengthInput.value = homeState.winLength;
  turnTimeInput.value = homeState.turnTime;
  mapSelect.value = homeState.map;
  applyMap(homeState.map);
  specialPctInput.value = homeState.specialPct;
  chaosToggle.checked = homeState.chaosMode;
  autoRematchCheckbox.checked = homeState.autoRematch;
  rematchDelayInput.value = homeState.rematchDelay;
});


  // --- turn timer ---
  function startTurnTimer(){
    clearInterval(timerInterval);
    let timeLeft = turnTime;
    turnTimerProgress.style.width = "100%";
    timerInterval = setInterval(()=>{
      timeLeft -= 0.1;
      if(timeLeft <= 0){
        clearInterval(timerInterval);
        // time up => auto skip (placeMark with -1)
        placeMark(-1);
        return;
      }
      turnTimerProgress.style.width = (timeLeft/turnTime*100) + "%";
    }, 100);
  }

  // helper image name for scoreboard
  function symbolToFile(sym){ return {"○":"circle","×":"cross","△":"triangle","□":"square"}[sym]||"circle"; }

  // --- initial small setup ---
  // turnBubble subtree elements are created in HTML; ensure progress element is present
  // ensure bgm default selection
  bgmSelect.value = "bgm1";
  selectBGM("bgm1");

  // apply initial map (none)
  applyMap(mapSelect.value);

  // end DOMContentLoaded
});
