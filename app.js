/* 音乐剧世界杯 · v4 · App
 * 赛制：16 组小组赛（每组 4 部选 2）+ 32 强单淘汰 5 轮
 * 每轮内比赛顺序随机打乱
 * ============================================== */
(function () {
  const D = window.MC_DATA;
  const $  = (sel, root=document) => root.querySelector(sel);
  const $$ = (sel, root=document) => Array.from(root.querySelectorAll(sel));
  const el = (tag, attrs, ...kids) => {
    const n = document.createElement(tag);
    if (attrs) for (const [k,v] of Object.entries(attrs)) {
      if (k === 'class') n.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(n.style, v);
      else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
      else if (k === 'html') n.innerHTML = v;
      else n.setAttribute(k, v);
    }
    kids.flat().forEach(k => { if (k == null) return; n.appendChild(k.nodeType ? k : document.createTextNode(k)); });
    return n;
  };
  const svg = (tag, attrs, ...kids) => {
    const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
    if (attrs) for (const [k,v] of Object.entries(attrs)) n.setAttribute(k, v);
    kids.flat().forEach(k => { if (k == null) return; n.appendChild(k); });
    return n;
  };
  const shuffle = arr => {
    const a = arr.slice();
    for (let i=a.length-1; i>0; i--) {
      const j = (Math.random()*(i+1)) | 0;
      [a[i],a[j]] = [a[j],a[i]];
    }
    return a;
  };

  /* ============ 赛制核心 ============ */
  const bracketOrder = n => {
    let arr = [1];
    while (arr.length < n) {
      const m = arr.length * 2;
      const next = [];
      for (const s of arr) next.push(s, m + 1 - s);
      arr = next;
    }
    return arr;
  };

  // 阶段：group → ko(5轮)
  const KO_NAMES = ['32 强', '16 强', '8 强', '半决赛', '决赛'];
  const APP = $('#app');

  /* ============ 撤销栈（runtime，仅本次会话生效） ============ */
  const undoStack = [];
  let koChoosing = false;
  let transitionTimer = null;
  const pushUndo = state => {
    undoStack.push(JSON.stringify(state));
    if (undoStack.length > 100) undoStack.shift();
  };
  const doUndo = () => {
    if (!undoStack.length) return;
    const snap = undoStack.pop();
    const restored = JSON.parse(snap);
    localStorage.setItem(STORE_KEY, snap);
    if (restored.stage === 'done') {
      restored.stage = 'ko';
      restored.r = restored.rounds.length - 1;
      restored.mi = 0;
      localStorage.setItem(STORE_KEY, JSON.stringify(restored));
    }
    renderPool(restored.pool);
  };

  const undoBtn = () => {
    if (!undoStack.length) return null;
    return el('button', {
      class: 'undo-btn',
      onclick: doUndo,
      title: '撤销上一步选择'
    }, '← 返回上一步');
  };

  /* ============ 状态 ============ */
  const STORE_KEY = 'mc_v4b_state';
  const loadState = () => {
    try {
      const s = JSON.parse(localStorage.getItem(STORE_KEY));
      // 版本检测：旧格式直接丢弃
      if (!s || !s.stage) return null;
      return s;
    } catch { return null; }
  };
  const saveState = s => localStorage.setItem(STORE_KEY, JSON.stringify(s));
  const clearState = () => localStorage.removeItem(STORE_KEY);

  const newGame = poolKey => {
    const pool = D.pools[poolKey];
    // 打乱 64 部剧
    const order = shuffle(pool.shows.map((_, i) => i));
    // 分成 16 组，每组 4 部
    const groups = [];
    for (let i=0; i<16; i++) {
      groups.push(order.slice(i*4, i*4+4));
    }
    return {
      version: 4,
      pool: poolKey,
      stage: 'group',
      groups,
      groupPicks: [],  // 每组会 push [idxA, idxB]
      gi: 0,
      rounds: null,
      r: 0,
      mi: 0,
      displayOrder: null
    };
  };

  const buildKnockout = state => {
    // 32 位晋级者：按小组顺序 & 组内选中顺序
    const advancers = state.groupPicks.flat();
    // 标准种子序 32
    const order32 = bracketOrder(32);
    const seeds = order32.map(s => advancers[s - 1]);
    // 构建 5 轮
    const rounds = [];
    rounds.push(Array.from({length:16}, (_,m) => ({ a: seeds[2*m], b: seeds[2*m+1], winner: null })));
    let size = 16;
    while (size >= 2) {
      size /= 2;
      rounds.push(Array.from({length:size}, () => ({ a: null, b: null, winner: null })));
    }
    state.rounds = rounds;
    state.stage = 'ko';
    state.r = 0;
    state.mi = 0;
    // 每轮的显示顺序（随机）
    state.displayOrder = rounds.map(r => shuffle(r.map((_,i)=>i)));
  };

  /* ============ 路由 ============ */
  const route = () => {
    const hash = location.hash.slice(1);
    if (!hash) return renderHome();
    if (hash.startsWith('pool/')) {
      const key = hash.slice(5);
      if (!D.pools[key]) return renderHome();
      return renderPool(key);
    }
    renderHome();
  };
  window.addEventListener('hashchange', route);

  /* ============ 首页 ============ */
  function renderHome() {
    document.title = D.site.cn + ' · ' + D.site.name;
    APP.innerHTML = '';
    APP.appendChild(
      el('div', {class:'home'},
        el('div', {class:'home__hero'},
          el('div', {class:'en'}, 'MUSICAL WORLD CUP'),
          el('h1', null, D.site.cn),
          el('p', {class:'sub'}, '三大赛区各 64 部音乐剧 · 16 组小组赛（4 选 2）· 32 强单淘汰 · 选出你的本命剧目。')
        ),
        el('div', {class:'pools'},
          poolCard('cn', 1),
          poolCard('fg', 2),
          poolCard('mix', 3)
        ),
        buildFooter()
      )
    );
  }

  function poolCard(key, idx) {
    const pool = D.pools[key];
    const descMap = {
      cn:  '中国音乐剧原创、引进中文版、小剧场经典，64 部齐上阵。',
      fg:  '百老汇、伦敦西区、法语系、韩版，全球音乐剧代表作 64 部。',
      mix: '中国音乐剧 24 部 + 外国音乐剧 40 部，异国同台。'
    };
    return el('a', {class:'pool-card', href:'#pool/'+key},
      el('div', {class:'pool-card__num'}, String(idx).padStart(2,'0')),
      el('div', {class:'pool-card__title'}, pool.name),
      el('div', {class:'pool-card__meta'}, `${pool.shows.length} 部 · 小组赛 + 32 强淘汰`),
      el('div', {class:'pool-card__desc'}, descMap[key]),
      el('div', {class:'pool-card__enter'}, '进入赛区')
    );
  }

  function buildFooter() {
    const c = D.credits;
    return el('footer', {class:'footer'},
      el('div', {class:'footer__links'},
        el('a', {class:'footer__link', href:c.xiaohongshu.url, target:'_blank', rel:'noopener'},
          el('span', {html:'📕'}), c.xiaohongshu.handle
        ),
        el('a', {class:'footer__link', href:c.github.url, target:'_blank', rel:'noopener'},
          el('span', {html:'🐙'}), '@'+c.github.handle
        )
      ),
      el('div', {class:'footer__author'}, '音乐剧世界杯 v4')
    );
  }

  /* ============ 池子入口 ============ */
  function renderPool(key) {
    let state = loadState();
    if (!state || state.pool !== key || !isValidStateForPool(state, key)) {
      if (state) console.warn('[MusicCup] Invalid saved state, starting a new game:', state);
      state = newGame(key);
      saveState(state);
    }
    if (state.stage === 'done') return renderResult(state);
    if (state.stage === 'group') return renderGroupStage(state);
    if (state.stage === 'ko') {
      if (state.r >= state.rounds.length) { state.stage = 'done'; saveState(state); return renderResult(state); }
      return renderKO(state);
    }
    renderHome();
  }

  function isValidIndex(pool, idx) {
    return Number.isInteger(idx) && idx >= 0 && idx < pool.shows.length;
  }

  function isValidStateForPool(state, key) {
    const pool = D.pools[key];
    if (!pool || !state || state.pool !== key) return false;
    if (state.stage === 'group') {
      if (!Array.isArray(state.groups) || state.groups.length !== 16) return false;
      if (!Number.isInteger(state.gi) || state.gi < 0 || state.gi >= state.groups.length) return false;
      const group = state.groups[state.gi];
      return Array.isArray(group) && group.length === 4 && group.every(idx => isValidIndex(pool, idx));
    }
    if (state.stage === 'ko') {
      return Array.isArray(state.rounds) && Array.isArray(state.displayOrder) && Number.isInteger(state.r) && Number.isInteger(state.mi);
    }
    if (state.stage === 'done') {
      return Array.isArray(state.rounds) && state.rounds.length > 0;
    }
    return false;
  }

  function renderGroupError(state, detail) {
    const pool = D.pools[state.pool];
    console.error('[MusicCup] Group render failed:', { state, detail });
    APP.appendChild(el('div', {class:'match'},
      el('div', {class:'match__meta'},
        el('div', {class:'match__round'}, '小组赛数据异常'),
        el('div', {class:'match__prog'}, `当前组：${(state.gi || 0) + 1}`)
      ),
      el('div', {class:'group-hint'}, detail.reason),
      el('div', {class:'result__actions'},
        el('button', {class:'btn btn-primary', onclick: () => {
          const poolKey = state.pool;
          clearState();
          location.hash = '';
          setTimeout(() => location.hash = 'pool/' + poolKey, 30);
        }}, '重置进度')
      ),
      el('pre', {style:{whiteSpace:'pre-wrap', marginTop:'16px', fontSize:'12px', opacity:'0.65'}},
        JSON.stringify({ pool: pool && pool.name, detail }, null, 2)
      )
    ));
  }

  function topBar(title, state) {
    return el('div', {class:'topbar'},
      el('a', {class:'topbar__back', href:'#'}, '返回'),
      el('div', {class:'topbar__title'}, title,
        el('small', null, 'MUSICAL WORLD CUP')
      ),
      el('button', {class:'topbar__back', onclick: () => {
        if (confirm('确定要重新开始本赛区吗？当前进度会清空。')) {
          const poolKey = state.pool;
          clearState();
          location.hash = '';
          setTimeout(() => location.hash = 'pool/' + poolKey, 30);
        }
      }}, '重置')
    );
  }

  /* ============ 小组赛 ============ */
  function renderGroupStage(state) {
    const pool = D.pools[state.pool];
    const group = state.groups[state.gi];
    const totalGroups = state.groups.length;
    const progress = Math.round(state.gi / totalGroups * 100);

    APP.innerHTML = '';
    APP.appendChild(topBar(pool.name, state));

    if (!group || !Array.isArray(group) || group.length !== 4) {
      return renderGroupError(state, {
        gi: state.gi,
        group: group || null,
        reason: '小组赛剧目数据丢失或格式错误。'
      });
    }

    // 组内 4 部剧，随机展示顺序
    const displayIdx = shuffle(group.map((_,i)=>i));  // 0..3 打乱
    const shows = displayIdx.map(i => {
      const realIdx = group[i];
      const s = pool.shows[realIdx];
      return { realIdx, show: s };
    });

    if (shows.some(s => !s.show)) {
      return renderGroupError(state, {
        gi: state.gi,
        group,
        reason: '小组赛剧目数据在池中不存在，请重置进度。'
      });
    }

    const selected = new Set();
    let locked = false;

    const cards = shows.map((s, uiIdx) => {
      const c = el('div', {class:'group-card', 'data-idx': String(s.realIdx)},
        el('div', {class:'group-card__no'}, String.fromCharCode(65+uiIdx)),
        el('div', {class:'group-card__title'}, s.show.title)
      );
      c.addEventListener('click', () => {
        if (locked) return;
        const key = String(s.realIdx);
        if (selected.has(key)) {
          selected.delete(key);
          c.classList.remove('selected');
        } else {
          if (selected.size >= 2) return; // 已经选满
          selected.add(key);
          c.classList.add('selected');
        }
        if (selected.size === 2) {
          locked = true;
          // 其余变灰
          cards.forEach(x => { if (!x.classList.contains('selected')) x.classList.add('eliminated'); });
          setTimeout(() => {
            // 保存本组结果（先记录 undo 快照）
            pushUndo(state);
            state.groupPicks.push([...selected].map(Number));
            state.gi++;
            if (state.gi >= state.groups.length) {
              buildKnockout(state);
              saveState(state);
              renderKOTransition(state);
            } else {
              saveState(state);
              renderGroupStage(state);
            }
          }, 500);
        }
      });
      return c;
    });

    const wrap = el('div', {class:'match'},
      el('div', {class:'match__meta'},
        el('div', {class:'match__round'}, '小 组 赛'),
        el('div', {class:'match__prog'}, `第 ${state.gi + 1} / ${totalGroups} 组 · 每组选出 2 部晋级`),
        el('div', {class:'match__bar', style: `--progress:${progress}%`}),
        undoBtn()
      ),
      el('div', {class:'group-hint'}, '选择你更喜欢的 2 部'),
      el('div', {class:'group-grid'}, ...cards)
    );
    APP.appendChild(wrap);
  }

  function renderKOTransition(state) {
    APP.innerHTML = '';
    APP.appendChild(topBar(D.pools[state.pool].name, state));
    APP.appendChild(el('div', {class:'ko-transition'},
      el('div', {class:'ko-transition__hi'}, '小 组 赛 结 束'),
      el('div', {class:'ko-transition__desc'}, '32 部剧目已晋级，即将开始单淘汰赛'),
      el('button', {class:'btn btn-primary', onclick: () => renderKO(state)}, '开始 32 强')
    ));
  }

  /* ============ 淘汰赛 ============ */
  function renderKO(state) {
    koChoosing = false;
    if (transitionTimer) {
      clearTimeout(transitionTimer);
      transitionTimer = null;
    }
    const pool = D.pools[state.pool];
    const roundIdx = state.r;
    const roundMatches = state.rounds && state.rounds[roundIdx];
    const orderArr = state.displayOrder && state.displayOrder[roundIdx];
    const realMatchIdx = orderArr && orderArr[state.mi];
    const m = roundMatches && roundMatches[realMatchIdx];

    // 计算总进度
    const totalMatchesAll = state.rounds.reduce((s,r)=>s+r.length, 0);
    let done = 0;
    for (let i=0; i<roundIdx; i++) done += state.rounds[i].length;
    done += state.mi;
    const progress = Math.round(done / totalMatchesAll * 100);

    APP.innerHTML = '';
    APP.appendChild(topBar(pool.name, state));

    if (!roundMatches || !orderArr || realMatchIdx == null || !m || m.a == null || m.b == null || !pool.shows[m.a] || !pool.shows[m.b]) {
      const recovered = recoverMissingKOMatch(state, roundIdx, realMatchIdx, m);
      if (recovered) {
        saveState(state);
        return renderKO(state);
      }
      return renderKOError(state, {
        roundIdx,
        mi: state.mi,
        realMatchIdx,
        match: m || null,
        reason: '淘汰赛对阵数据缺失，可能是上一次点击被重复触发导致某场比赛被跳过。'
      });
    }

    const a = pool.shows[m.a];
    const b = pool.shows[m.b];

    APP.appendChild(el('div', {class:'match'},
      el('div', {class:'match__meta'},
        el('div', {class:'match__round'}, KO_NAMES[roundIdx]),
        el('div', {class:'match__prog'}, `第 ${state.mi + 1} / ${roundMatches.length} 场 · 淘汰赛 ${done}/${totalMatchesAll}`),
        el('div', {class:'match__bar', style: `--progress:${progress}%`}),
        undoBtn()
      ),
      el('div', {class:'match__vs'},
        buildMatchCard(a, () => chooseKO(state, realMatchIdx, m.a)),
        el('div', {class:'versus'}, 'vs'),
        buildMatchCard(b, () => chooseKO(state, realMatchIdx, m.b))
      )
    ));
  }

  function recoverMissingKOMatch(state, roundIdx, realMatchIdx, match) {
    if (roundIdx <= 0 || realMatchIdx == null || !match) return false;
    const missingSlot = match.a == null ? 'a' : (match.b == null ? 'b' : null);
    if (!missingSlot) return false;
    const sourceRealIdx = realMatchIdx * 2 + (missingSlot === 'a' ? 0 : 1);
    const prevOrder = state.displayOrder && state.displayOrder[roundIdx - 1];
    const prevMi = prevOrder ? prevOrder.indexOf(sourceRealIdx) : -1;
    if (prevMi < 0) return false;
    console.warn('[MusicCup] Recover missing KO match by rewinding:', {
      fromRound: roundIdx,
      fromRealMatchIdx: realMatchIdx,
      missingSlot,
      toRound: roundIdx - 1,
      toMi: prevMi,
      toRealMatchIdx: sourceRealIdx
    });
    state.r = roundIdx - 1;
    state.mi = prevMi;
    const source = state.rounds[state.r] && state.rounds[state.r][sourceRealIdx];
    if (source) source.winner = null;
    return true;
  }

  function renderKOError(state, detail) {
    const pool = D.pools[state.pool];
    console.error('[MusicCup] KO render failed:', { state, detail });
    APP.appendChild(el('div', {class:'match'},
      el('div', {class:'match__meta'},
        el('div', {class:'match__round'}, '对阵数据异常'),
        el('div', {class:'match__prog'}, `轮次：${KO_NAMES[detail.roundIdx] || detail.roundIdx} · 当前场次：${detail.mi + 1} · 实际场次：${detail.realMatchIdx}`)
      ),
      el('div', {class:'group-hint'}, detail.reason),
      el('div', {class:'result__actions'},
        undoStack.length ? el('button', {class:'btn btn-outline', onclick: doUndo}, '← 返回上一步') : null,
        el('button', {class:'btn btn-primary', onclick: () => {
          if (confirm('重置进度并重新开始本赛区？当前记录会清空。')) {
            const poolKey = state.pool;
            clearState();
            location.hash = '';
            setTimeout(() => location.hash = 'pool/' + poolKey, 30);
          }
        }}, '重置进度')
      ),
      el('pre', {style:{whiteSpace:'pre-wrap', marginTop:'16px', fontSize:'12px', opacity:'0.65'}},
        JSON.stringify({ pool: pool && pool.name, detail }, null, 2)
      )
    ));
  }

  function buildMatchCard(show, onclick) {
    return el('div', {class:'match__card', onclick},
      el('div', {class:'title'}, show.title)
    );
  }

  function chooseKO(state, realMatchIdx, winnerIdx) {
    if (koChoosing) {
      console.warn('[MusicCup] ignored duplicate choose', state.r, state.mi, realMatchIdx, winnerIdx);
      return;
    }
    koChoosing = true;
    const currentRoundIdx = state.r;
    const currentMi = state.mi;
    const round = state.rounds[currentRoundIdx];
    const m = round[realMatchIdx];
    console.log('[MusicCup] choose', currentRoundIdx, currentMi, realMatchIdx, winnerIdx);
    if (!m || m.a == null || m.b == null || (winnerIdx !== m.a && winnerIdx !== m.b)) {
      koChoosing = false;
      return renderKOError(state, {
        roundIdx: state.r,
        mi: state.mi,
        realMatchIdx,
        match: m || null,
        reason: '选择的淘汰赛对阵数据异常。'
      });
    }
    pushUndo(state);
    m.winner = winnerIdx;

    // --- 同步状态更新 ---
    if (currentRoundIdx + 1 < state.rounds.length) {
      const nextIdx = Math.floor(realMatchIdx / 2);
      const nextSlot = realMatchIdx % 2 === 0 ? 'a' : 'b';
      state.rounds[currentRoundIdx + 1][nextIdx][nextSlot] = winnerIdx;
      console.log(`[MusicCup] propagate winner to R${currentRoundIdx+1} Match${nextIdx} Slot ${nextSlot}`);
    }
    state.mi++;
    if (state.mi >= round.length) {
      state.r++;
      state.mi = 0;
    }
    saveState(state);

    // 视觉反馈
    const cards = $$('.match__card');
    const pool = D.pools[state.pool];
    cards.forEach(c => {
      const t = $('.title', c).textContent;
      if (t === pool.shows[winnerIdx].title) c.classList.add('chosen');
    });

    if (transitionTimer) clearTimeout(transitionTimer);
    transitionTimer = setTimeout(() => {
      transitionTimer = null;
      if (state.r >= state.rounds.length) {
        state.stage = 'done';
        saveState(state);
        renderResult(state);
      } else {
        renderKO(state);
      }
    }, 320);
  }

  /* ============ 结算页 ============ */
  function renderResult(state) {
    const pool = D.pools[state.pool];
    const final = state.rounds[state.rounds.length - 1][0];
    const champion = pool.shows[final.winner];
    const runnerUp = pool.shows[final.winner === final.a ? final.b : final.a];
    const semis = state.rounds[state.rounds.length - 2];
    const semiLosers = semis.map(m => {
      const loserIdx = m.winner === m.a ? m.b : m.a;
      return pool.shows[loserIdx];
    });

    document.title = `很高兴你也喜欢《${cleanTitle(champion.title)}》 · ${D.site.cn}`;

    APP.innerHTML = '';
    APP.appendChild(topBar(pool.name, state));

    const container = el('div', {class:'result'},
      el('div', {class:'result__hi'}, D.settlementTitle),
      el('div', {class:'result__champion'}, champion.title),
      champion.quote ? el('div', {class:'result__quote'}, champion.quote) : null,
      el('button', {class:'result__toggle', onclick: e => {
        e.currentTarget.classList.toggle('open');
        $('.result__top4').classList.toggle('open');
      }},
        el('span', null, '四强名单'), el('span', {class:'arrow'}, '▾')
      ),
      el('div', {class:'result__top4'},
        el('div', {class:'result__top4-inner'},
          top4Row('冠军', champion.title, true),
          top4Row('亚军', runnerUp.title, false),
          top4Row('季军', semiLosers[0].title, false),
          top4Row('季军', semiLosers[1].title, false)
        )
      ),
      el('div', {class:'result__actions'},
        el('button', {class:'btn btn-primary', id:'btn-share'}, '分享为图片'),
        undoStack.length ? el('button', {class:'btn btn-outline', onclick: doUndo}, '← 返回上一步') : null,
        el('button', {class:'btn btn-outline', onclick: () => {
          if (confirm('重新开始本赛区？当前记录会清空。')) {
            const poolKey = state.pool;
            clearState();
            location.hash = '';
            setTimeout(() => location.hash = 'pool/' + poolKey, 30);
          }
        }}, '重新开始')
      ),
      renderBracket(state),
      buildFooter()
    );

    APP.appendChild(container);

    spawnConfetti();

    $('#btn-share').addEventListener('click', () => shareAsImage(state, champion, runnerUp, semiLosers));
  }

  function top4Row(rank, name, isChamp) {
    return el('div', {class:'top4-row' + (isChamp ? ' champ':'')},
      el('div', {class:'rank'}, rank),
      el('div', {class:'name'}, `《${cleanTitle(name)}》`)
    );
  }

  function cleanTitle(t) {
    const idx = t.indexOf(' · ');
    return idx > 0 ? t.slice(0, idx) : t;
  }

  /* ============ SVG Bracket（32 强适配） ============ */
  function renderBracket(state) {
    const pool = D.pools[state.pool];

    const CARD_W = 140;
    const CARD_H = 28;
    const H_GAP = 24;
    const V_GAP = 8;
    const COL_W = CARD_W + H_GAP;
    const leafH = CARD_H + V_GAP;
    // 半区 16 leaves → 8 → 4 → 2 → 决赛
    const sideRounds = 4;
    const totalH = 16 * leafH;
    const sideW = sideRounds * COL_W;
    const centerW = 280;
    const totalW = sideW * 2 + centerW;

    const yByRound = [];
    yByRound[0] = Array.from({length:16}, (_,i) => i * leafH + CARD_H/2);
    for (let r=1; r<=sideRounds; r++) {
      const prev = yByRound[r-1];
      yByRound[r] = [];
      for (let k=0; k<prev.length/2; k++) {
        yByRound[r].push((prev[2*k] + prev[2*k+1]) / 2);
      }
    }

    // 左右半区拆分
    const leftMatches = state.rounds.map(r => r.slice(0, r.length/2));
    const rightMatches = state.rounds.map(r => r.slice(r.length/2));
    const finalMatch = state.rounds[state.rounds.length - 1][0];

    const g = svg('g', {});
    drawSide(g, 'L', leftMatches, yByRound, pool, 0, CARD_W, CARD_H, COL_W);
    drawSide(g, 'R', rightMatches, yByRound, pool, sideW + centerW, CARD_W, CARD_H, COL_W);
    drawCenter(g, finalMatch, pool, sideW, totalH/2, centerW);

    const svgEl = svg('svg', {
      class: 'bracket-svg',
      viewBox: `0 0 ${totalW} ${totalH}`,
      preserveAspectRatio: 'xMidYMid meet'
    }, g);

    return el('div', {class:'bracket-wrap'},
      el('div', {class:'bracket-title'}, '32 强 对 阵'),
      svgEl
    );
  }

  function drawSide(g, side, matches, yByRound, pool, xOffset, CARD_W, CARD_H, COL_W) {
    const leafPairs = matches[0]; // 8 场
    const leaves = [];
    leafPairs.forEach(m => { leaves.push(m.a); leaves.push(m.b); });

    const sideRounds = 4;
    const colX = (col) => {
      if (side === 'L') return xOffset + col * COL_W;
      else return xOffset + (sideRounds - 1 - col) * COL_W;
    };

    leaves.forEach((idx, i) => {
      const cx = colX(0);
      const cy = yByRound[0][i];
      const winning = matches[0][Math.floor(i/2)] && matches[0][Math.floor(i/2)].winner === idx;
      drawCell(g, cx, cy, CARD_W, CARD_H, idx == null ? '' : (pool.shows[idx]?.title || ''), winning ? 'win' : '');
    });

    for (let col=1; col<=sideRounds-1; col++) {
      const arr = matches[col - 1];
      arr.forEach((m, i) => {
        const cx = colX(col);
        const cy = yByRound[col][i];
        const wi = m.winner;
        const label = wi == null ? '' : (pool.shows[wi]?.title || '');
        const isWin = wi != null;
        drawCell(g, cx, cy, CARD_W, CARD_H, label, isWin ? 'win' : '');
      });
    }

    for (let col=0; col<sideRounds-1; col++) {
      const arr = matches[col];
      arr.forEach((m, i) => {
        const x1 = colX(col) + CARD_W;
        const x2 = colX(col + 1);
        const yA = yByRound[col][2*i];
        const yB = yByRound[col][2*i + 1];
        const yP = yByRound[col + 1][i];
        const midX = side === 'L' ? (x1 + x2) / 2 : (colX(col) + colX(col + 1) + CARD_W) / 2;
        const startX_A = side === 'L' ? x1 : colX(col);
        const startX_B = startX_A;
        const endX = side === 'L' ? x2 : colX(col + 1) + CARD_W;
        const pathA = `M ${startX_A} ${yA} L ${midX} ${yA} L ${midX} ${yP} L ${endX} ${yP}`;
        const pathB = `M ${startX_B} ${yB} L ${midX} ${yB} L ${midX} ${yP}`;
        const winnerIdx = m.winner;
        const winIsA = winnerIdx != null && m.a === winnerIdx;
        const winIsB = winnerIdx != null && m.b === winnerIdx;
        g.appendChild(svg('path', { class: 'link' + (winIsA ? ' win':''), d: pathA }));
        g.appendChild(svg('path', { class: 'link' + (winIsB ? ' win':''), d: pathB }));
      });
    }
  }

  function drawCell(parent, x, y, w, h, label, cls) {
    const g = svg('g', { class: 'cell ' + (cls||''), transform:`translate(${x}, ${y - h/2})` });
    g.appendChild(svg('rect', { x:0, y:0, width:w, height:h, rx:2 }));
    const short = clip(label, 14);
    const t = svg('text', { x: 8, y: h/2 + 4 });
    t.textContent = short;
    g.appendChild(t);
    parent.appendChild(g);
    return g;
  }

  function clip(s, max) {
    if (!s) return '';
    let w = 0, out = '';
    for (const ch of s) {
      const cw = /[\u4e00-\u9fff\u3400-\u4dbf]/.test(ch) ? 1 : 0.55;
      if (w + cw > max) { out += '…'; break; }
      out += ch; w += cw;
    }
    return out;
  }

  function drawCenter(g, finalMatch, pool, xOffset, cy, w) {
    const champIdx = finalMatch.winner;
    const champTitle = champIdx != null ? pool.shows[champIdx].title : '';
    const bx = xOffset + 20;
    const by = cy - 40;
    const bw = w - 40, bh = 80;
    const badge = svg('g', { class:'champ-badge', transform:`translate(${bx}, ${by})` });
    badge.appendChild(svg('rect', { x:0, y:0, width:bw, height:bh, rx:2 }));
    const t1 = svg('text', { x: bw/2, y: 22, 'text-anchor':'middle', 'font-size':10, opacity:0.7 });
    t1.textContent = '冠 军 · CHAMPION';
    badge.appendChild(t1);
    const t2 = svg('text', { x: bw/2, y: 52, 'text-anchor':'middle', 'font-size':16 });
    t2.textContent = clip(champTitle, 20);
    badge.appendChild(t2);
    g.appendChild(badge);
    const crown = svg('text', { x: xOffset + w/2, y: by - 8, 'text-anchor':'middle', 'font-size':16 });
    crown.textContent = '♛';
    crown.setAttribute('fill', '#B91C1C');
    g.appendChild(crown);
  }

  /* ============ 撒花 ============ */
  function spawnConfetti() {
    const layer = el('div', {class:'confetti-layer'});
    document.body.appendChild(layer);
    const types = ['tri','circ','bar'];
    const colors = ['','red'];
    for (let i=0; i<60; i++) {
      const p = el('div', {
        class: 'confetti-piece ' + types[i%3] + ' ' + colors[i%2],
        style: {
          left: (Math.random()*100) + '%',
          animationDelay: (Math.random()*3) + 's',
          animationDuration: (3 + Math.random()*3) + 's'
        }
      });
      layer.appendChild(p);
    }
    setTimeout(() => layer.remove(), 7000);
  }

  /* ============ 分享为图片 ============ */
  async function shareAsImage(state, champion, runnerUp, semiLosers) {
    const btn = $('#btn-share');
    btn.disabled = true;
    btn.textContent = '生成中...';

    const stage = buildShareStage(state, champion, runnerUp, semiLosers);
    document.body.appendChild(stage);

    try {
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      const qrTarget = $('.share-footer .qr', stage);
      const url = location.origin + location.pathname + '#pool/' + state.pool;
      await generateQR(qrTarget, url);
      stage.classList.add('rendering');
      await new Promise(r => setTimeout(r, 100));

      const canvas = await window.html2canvas(stage, {
        backgroundColor: '#FAFAFA',
        scale: 2,
        useCORS: true,
        allowTaint: false,
        logging: false,
        windowWidth: 1080
      });
      canvas.toBlob(blob => {
        const a = document.createElement('a');
        const filename = `music-cup-${state.pool}-${Date.now()}.png`;
        a.href = URL.createObjectURL(blob);
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 3000);
      }, 'image/png');
    } catch (e) {
      alert('生成图片失败：' + e.message);
      console.error(e);
    } finally {
      stage.remove();
      btn.disabled = false;
      btn.textContent = '分享为图片';
    }
  }

  function generateQR(container, text) {
    container.innerHTML = '';
    return new Promise((resolve, reject) => {
      try {
        new window.QRCode(container, {
          text,
          width: 96,
          height: 96,
          colorDark: '#111111',
          colorLight: '#ffffff',
          correctLevel: window.QRCode.CorrectLevel.M
        });
        setTimeout(resolve, 20);
      } catch (e) { reject(e); }
    });
  }

  function buildShareStage(state, champion, runnerUp, semiLosers) {
    const pool = D.pools[state.pool];
    const stage = el('div', {class:'share-stage'});
    stage.appendChild(el('div', {class:'share-header'},
      el('div', {class:'en'}, 'MUSICAL WORLD CUP'),
      el('div', {class:'cn'}, D.site.cn),
      el('div', {class:'pool'}, pool.name + ' · 小组赛 + 32 强淘汰')
    ));
    stage.appendChild(el('div', {class:'share-champion'},
      el('div', {class:'hi'}, D.settlementTitle),
      el('div', {class:'name'}, '《' + cleanTitle(champion.title) + '》'),
      champion.quote ? el('div', {class:'quote'}, champion.quote) : null
    ));
    stage.appendChild(renderBracket(state));
    stage.appendChild(el('div', {style:{marginTop:'32px', textAlign:'center'}},
      el('div', {class:'bracket-title'}, '四 强 名 单'),
      el('div', {style:{display:'grid', gap:'8px', maxWidth:'480px', margin:'0 auto'}},
        top4Row('冠军', champion.title, true),
        top4Row('亚军', runnerUp.title, false),
        top4Row('季军', semiLosers[0].title, false),
        top4Row('季军', semiLosers[1].title, false)
      )
    ));
    stage.appendChild(el('div', {class:'share-footer'},
      el('div', {class:'qr'}),
      el('div', {class:'info'},
        el('div', {class:'brand'}, D.site.cn),
        el('div', null, D.site.name),
        el('div', null, '小红书 ' + D.credits.xiaohongshu.handle + '　·　GitHub @' + D.credits.github.handle),
        el('div', null, '扫码开启你的音乐剧世界杯')
      )
    ));
    return stage;
  }

  /* ============ 启动 ============ */
  route();
})();
