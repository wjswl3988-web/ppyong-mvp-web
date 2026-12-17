/**
 * lobby.js — 로비 화면: 게임 시작 / 도감·도움말 / 내 기록 / 설정 / 스토리모드 / 난이도 / 랭킹 / 친구 / 우편함
 * 저장은 모두 이 기기(localStorage). 랭킹·친구·우편함은 서버 연결 전까지 이 기기 기준·준비 중 표시.
 */
import { UNIT_ROSTER, RECIPES, GRADES, rangeLabel } from './roster.js';
import { MODES, getMode, setMode, todayRule, getCollection } from './meta.js';
import { buildStages, getStoryProgress } from './story.js';

const KEY_STATS = 'ppyong_stats_v1';
const KEY_DIFF = 'ppyong_diff_v1';
const KEY_SET = 'ppyong_settings_v1';
const KEY_MAIL = 'ppyong_mail_read_v1';

export const DIFFICULTIES = [
  { id: 'easy', label: '쉬움', icon: '🌱', hp: 0.75, growth: 1.15, speed: 1.0, desc: '적 체력 -25% · 처음 해보는 사람에게' },
  { id: 'normal', label: '보통', icon: '⚔️', hp: 1.0, growth: 1.17, speed: 1.0, desc: '기본 난이도' },
  { id: 'hard', label: '어려움', icon: '🔥', hp: 1.5, growth: 1.185, speed: 1.08, desc: '적 체력 +50% · 이동속도 +8%' },
  { id: 'nightmare', label: '악몽', icon: '💀', hp: 2.4, growth: 1.2, speed: 1.15, desc: '적 체력 +140% · 이동속도 +15%' },
];

const MAILS = [
  { id: 'm1', title: '🎉 꿈속 골목에 온 걸 환영해!', body: '냥아치와 개야치가 기다리고 있었어. 조합식을 짜서 꿈속 골목을 지켜줘!', date: '2026-12-14' },
  { id: 'm2', title: '📝 업데이트: 88종 캐릭터', body: '냥아치·개야치 각 44종(일반~초월)이 모두 준비됐어. 일반~신화 능력도 전부 적용 완료!', date: '2026-12-14' },
  { id: 'm3', title: '📣 알림: 웨이브 잠금', body: '뽑기에서 영웅은 5웨이브부터, 전설은 10웨이브부터 나와요.', date: '2026-12-14' },
];

const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 저장 불가 환경 무시 */ } };

export function getDifficulty() {
  const id = read(KEY_DIFF, 'normal');
  return DIFFICULTIES.find((d) => d.id === id) || DIFFICULTIES[1];
}
export function getSettings() { return { vibrate: true, sound: true, debug: false, ...read(KEY_SET, {}) }; }

function getStats() {
  return { plays: 0, kills: 0, bestWave: 0, clears: 0, runs: [], ...read(KEY_STATS, {}) };
}
/** 게임 종료 시 호출: 기록 저장 */
export function recordRun({ wave, kills, victory, faction }) {
  const s = getStats();
  const prevBest = s.bestWave;
  s.plays += 1;
  s.kills += kills;
  s.bestWave = Math.max(s.bestWave, wave);
  if (victory) s.clears += 1;
  s.runs.unshift({ wave, kills, victory: !!victory, faction, diff: getDifficulty().id, t: Date.now() });
  s.runs = s.runs.slice(0, 50);
  write(KEY_STATS, s);
  return prevBest;
}

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmtDate = (t) => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}`; };

export function initLobby({ onStart, onStory }) {
  const root = document.getElementById('lobby-overlay');
  if (!root) return;
  const modal = document.getElementById('lobby-modal');
  const modalTitle = document.getElementById('lobby-modal-title');
  const modalBody = document.getElementById('lobby-modal-body');
  const $ = (id) => document.getElementById(id);

  // 메인 화면 뒤쪽에 신화 유닛들을 보여준다: 넓은 화면은 좌우 2×2, 세로 화면은 머리 위 한 줄(서로·주인공을 가리지 않게)
  function buildMythics() {
    const hero = root.querySelector('.lb-hero');
    if (!hero) return;
    hero.querySelector('.lb-mythics')?.remove();
    const wide = hero.clientWidth > 700;
    const wrap = document.createElement('div');
    wrap.className = 'lb-mythics';
    const pick = (side) => UNIT_ROSTER.filter((u) => u.side === side && u.grade === 'mythic').slice(0, 4);
    const add = (u, side, x, y, h, back) => {
      const im = document.createElement('img');
      im.src = u.spritePath; im.alt = ''; im.draggable = false;
      im.className = `lb-my ${side} ${back ? 'back' : 'front'}`;
      im.style.left = `${x}%`; im.style.bottom = `${y}%`; im.style.height = `${h}%`;
      im.style.animationDelay = `${-Math.random() * 4}s`;
      wrap.appendChild(im);
    };
    if (wide) {
      const slots = [[9, 3, 30, false], [22, 12, 27, false], [6, 38, 24, true], [19, 46, 22, true]];
      ['cat', 'dog'].forEach((side) => pick(side).forEach((u, i) => {
        const [x, y, h, back] = slots[i];
        add(u, side, side === 'cat' ? x : 100 - x, y, h, back);
      }));
    } else {
      // 머리 위 한 줄: 고양이 4(왼쪽→가운데), 강아지 4(가운데→오른쪽)
      const xs = [9, 21, 33, 44];
      ['cat', 'dog'].forEach((side) => pick(side).forEach((u, i) => {
        const x = side === 'cat' ? xs[i] : 100 - xs[i];
        add(u, side, x, 66 + (i % 2) * 6, 17, i % 2 === 1);
      }));
    }
    hero.insertBefore(wrap, hero.firstChild);
  }
  buildMythics();
  window.addEventListener('resize', () => { clearTimeout(buildMythics._t); buildMythics._t = setTimeout(buildMythics, 200); });

  function refreshChips() {
    const s = getStats();
    const d = getDifficulty();
    $('lb-best').textContent = s.bestWave ? `최고 WAVE ${s.bestWave}` : '아직 기록 없음';
    $('lb-diff-chip').textContent = `${d.icon} ${d.label}`;
    const m = getMode();
    $('lb-mode-chip').textContent = `${m.icon} ${m.label}`;
    const r = todayRule();
    $('lb-rule').innerHTML = `${r.icon} 오늘의 규칙 · <b>${r.label}</b> — ${r.desc}`;
    const unread = MAILS.filter((m) => !read(KEY_MAIL, []).includes(m.id)).length;
    $('lb-mail-dot').classList.toggle('hidden', unread === 0);
    $('lb-mail-dot').textContent = unread;
  }

  function openModal(title, html, cls = '') {
    modalTitle.textContent = title;
    modalBody.innerHTML = html;
    modal.className = `lobby-modal ${cls}`;
    modal.classList.remove('hidden');
    modalBody.scrollTop = 0;
  }
  const closeModal = () => { modal.classList.add('hidden'); refreshChips(); };
  $('lobby-modal-close').addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });

  /* ---------- 도감 / 도움말 ---------- */
  function codexHtml(side, openId) {
    const grades = ['transcendent', 'mythic', 'legendary', 'epic', 'rare', 'common'];
    const units = UNIT_ROSTER.filter((u) => u.side === side);
    const col = getCollection();
    const mine = units.filter((u) => col.has(u.id)).length;
    let h = `<p class="lb-collect">🗂 수집 <b>${mine}</b> / ${units.length} <small>(직접 만나본 유닛만 불이 켜져요)</small></p><div class="lb-tabs"><button data-codex="cat" class="${side === 'cat' ? 'on' : ''}">🐱 냥아치</button><button data-codex="dog" class="${side === 'dog' ? 'on' : ''}">🐶 개야치</button></div>`;
    for (const g of grades) {
      const list = units.filter((u) => u.grade === g);
      if (!list.length) continue;
      h += `<h4 class="lb-grade" style="color:${GRADES[g].color}">${GRADES[g].label} <small>${list.length}</small></h4><div class="lb-grid">`;
      for (const u of list) {
        h += `<button class="lb-unit ${u.id === openId ? 'sel' : ''} ${col.has(u.id) ? 'got' : 'nog'}" data-unit="${u.id}" style="--gc:${GRADES[g].color}"><img src="${u.spritePath}" alt="" loading="lazy"><span>${esc(u.name.replace(/\(.*\)/, '').trim())}</span></button>`;
      }
      h += '</div>';
    }
    return h;
  }
  function unitDetail(id) {
    const u = UNIT_ROSTER.find((x) => x.id === id);
    if (!u) return '';
    const name = (uid) => UNIT_ROSTER.find((x) => x.id === uid)?.name || uid;
    const rec = RECIPES.find((r) => r.resultId === id);
    const usedIn = RECIPES.filter((r) => r.ingredients.some((i) => i.id === id)).map((r) => name(r.resultId));
    return `<div class="lb-detail" style="--gc:${GRADES[u.grade].color}"><img src="${u.spritePath}" alt=""><div>
      <b>${esc(u.name)}</b> <em>${GRADES[u.grade].label}</em>
      <p>${esc(u.skillDesc)}</p>
      <p class="lb-rec">🎯 사거리: ${rangeLabel(u.rangeMult)} (×${u.rangeMult})</p>
      <p class="lb-rec">${rec ? '🔧 조합: ' + rec.ingredients.map((i) => `${esc(name(i.id))}${i.count > 1 ? ' ×' + i.count : ''}`).join(' + ') : '🎲 소환·합성으로 얻어요'}</p>
      ${usedIn.length ? `<p class="lb-rec">➡️ 재료로 쓰이는 곳: ${usedIn.map(esc).join(', ')}</p>` : ''}
    </div></div>`;
  }
  function treeNode(id, count, depth, path, openSet, allOpen) {
    const u = UNIT_ROSTER.find((x) => x.id === id);
    const rec = depth < 6 ? RECIPES.find((r) => r.resultId === id) : null;
    const gc = u ? GRADES[u.grade].color : '#888';
    const isOpen = rec && (allOpen || openSet.has(path));
    let h = `<div class="tr-node"><button class="tr-card ${rec ? 'has' : 'leaf'}" ${rec ? `data-path="${path}"` : ''} style="--gc:${gc}">${count > 1 ? `<i class="tr-n">×${count}</i>` : ''}<img src="${u ? u.spritePath : ''}" alt=""><span>${esc((u ? u.name : id).replace(/\(.*\)/, '').trim())}</span>${rec ? `<b class="tr-t">${isOpen ? '−' : '+'}</b>` : ''}</button>`;
    if (isOpen) {
      h += '<div class="tr-kids">' + rec.ingredients.map((i, k) => `<div class="tr-kid">${treeNode(i.id, i.count, depth + 1, path + '.' + k, openSet, allOpen)}</div>`).join('') + '</div>';
    }
    return h + '</div>';
  }
  function openTree(id, side) {
    const u = UNIT_ROSTER.find((x) => x.id === id);
    if (!u) return;
    const hasRec = RECIPES.some((r) => r.resultId === id);
    openModal('🌳 ' + u.name.replace(/\(.*\)/, '').trim(),
      `<button class="lb-back" id="lb-tree-back">← 도감으로</button>${unitDetail(id)}
       <h4 class="lb-grade">조합 트리 <small>${hasRec ? '＋ 카드를 누르면 재료가 펼쳐져요' : '기본 유닛이에요'}</small></h4>
       ${hasRec ? '<div class="tr-ctl"><button id="tr-all">전체 펼치기</button><button id="tr-one">처음 상태로</button></div>' : ''}
       <div class="tr-scroll"><div class="tr-root"></div></div>`, 'tall');
    const openSet = new Set(['r']);
    let allOpen = false;
    const sc = modalBody.querySelector('.tr-scroll');
    const root = modalBody.querySelector('.tr-root');
    function render(center) {
      const left = sc.scrollLeft;
      root.innerHTML = treeNode(id, 1, 0, 'r', openSet, allOpen);
      sc.scrollLeft = center ? (sc.scrollWidth - sc.clientWidth) / 2 : left;
      root.querySelectorAll('[data-path]').forEach((b) => b.addEventListener('click', () => {
        const pth = b.dataset.path;
        if (allOpen) { /* unused */ }
        if (openSet.has(pth)) openSet.delete(pth); else openSet.add(pth);
        render(false);
      }));
    }
    // 전체 펼침 상태에서 개별 접기를 하려면 현재 열린 경로를 모두 set에 담는다
    function collectAll() {
      openSet.clear();
      (function walk(cid, depth, pth) {
        const rec = depth < 6 ? RECIPES.find((r) => r.resultId === cid) : null;
        if (!rec) return;
        openSet.add(pth);
        rec.ingredients.forEach((i, k) => walk(i.id, depth + 1, pth + '.' + k));
      })(id, 0, 'r');
    }
    render(true);
    $('lb-tree-back').addEventListener('click', () => openCodex(u.side || side, 'codex', id));
    const all = $('tr-all'), one = $('tr-one');
    if (all) all.addEventListener('click', () => { collectAll(); render(true); });
    if (one) one.addEventListener('click', () => { openSet.clear(); openSet.add('r'); render(true); });
  }
  const helpHtml = `
    <div class="lb-help">
      <h4>🎮 기본 규칙</h4>
      <ul><li>적은 러그 위를 빙글빙글 돌아요. 트랙 위 적이 <b>50마리</b>를 넘으면 패배!</li>
      <li><b>유닛 소환(50G)</b>으로 방석에 유닛을 놓아요. 처치할 때마다 골드를 얻어요.</li>
      <li>10 · 20 · 30 · 40 웨이브는 <b>보스</b>! 60초 안에 쓰러뜨려야 해요.</li></ul>
      <h4>🔧 합성과 조합</h4>
      <ul><li>같은 유닛 <b>3마리</b> → 합성하면 한 단계 위(일반→희귀→영웅).</li>
      <li>전설·신화·초월은 <b>조합식</b>으로 재료를 모아 만들어요. 도감에서 확인!</li>
      <li>영웅은 5웨이브, 전설은 10웨이브부터 뽑기에 나와요.</li></ul>
      <h4>⭐ 등급</h4>
      <p>${['common', 'rare', 'epic', 'legendary', 'mythic', 'transcendent'].map((g) => `<span style="color:${GRADES[g].color};font-weight:800">${GRADES[g].label}</span>`).join(' → ')}</p>
      <h4>📱 팁</h4>
      <ul><li>유닛을 끌어서 자리를 바꿀 수 있어요.</li><li>유닛을 누르면 정보·판매·합성 버튼이 떠요.</li></ul>
    </div>`;
  function openCodex(side = 'cat', tab = 'codex', openId = null) {
    const tabs = `<div class="lb-tabs top"><button data-top="codex" class="${tab === 'codex' ? 'on' : ''}">📖 도감</button><button data-top="help" class="${tab === 'help' ? 'on' : ''}">❓ 도움말</button></div>`;
    openModal('도감 · 도움말', tabs + (tab === 'help' ? helpHtml : `<div id="lb-codex">${codexHtml(side, openId)}</div><div id="lb-detail-slot">${openId ? unitDetail(openId) : '<p class="lb-hint">캐릭터를 누르면 능력과 조합 트리가 보여요</p>'}</div>`), 'tall');
    modalBody.querySelectorAll('[data-top]').forEach((b) => b.addEventListener('click', () => openCodex(side, b.dataset.top)));
    modalBody.querySelectorAll('[data-codex]').forEach((b) => b.addEventListener('click', () => openCodex(b.dataset.codex, 'codex')));
    modalBody.querySelectorAll('[data-unit]').forEach((b) => b.addEventListener('click', () => openTree(b.dataset.unit, side)));
  }

  /* ---------- 내 기록 / 랭킹 ---------- */
  function openStats() {
    const s = getStats();
    const rows = s.runs.slice(0, 8).map((r) => `<li><span>${r.faction === 'cat' ? '🐱' : '🐶'} ${DIFFICULTIES.find((d) => d.id === r.diff)?.label || ''}</span><b>WAVE ${r.wave}${r.victory ? ' 🏆' : ''}</b><em>${r.kills}마리 · ${fmtDate(r.t)}</em></li>`).join('');
    openModal('내 기록', `
      <div class="lb-stat-grid">
        <div><small>최고 웨이브</small><b>${s.bestWave || '-'}</b></div>
        <div><small>플레이 횟수</small><b>${s.plays}</b></div>
        <div><small>총 처치 수</small><b>${s.kills}</b></div>
        <div><small>40웨이브 클리어</small><b>${s.clears}</b></div>
      </div>
      <h4>최근 플레이</h4>
      ${rows ? `<ul class="lb-list">${rows}</ul>` : '<p class="lb-hint">아직 플레이 기록이 없어요. 첫 판을 시작해 볼까요?</p>'}`);
  }
  function openRank() {
    const s = getStats();
    const top = [...s.runs].sort((a, b) => b.wave - a.wave || b.kills - a.kills).slice(0, 5);
    const medals = ['🥇', '🥈', '🥉', '4️⃣', '5️⃣'];
    openModal('랭킹', `
      <p class="lb-note">🌐 온라인 랭킹은 서버 연결 후 열려요. 지금은 <b>이 기기의 TOP 5</b>예요.</p>
      ${top.length ? `<ul class="lb-list rank">${top.map((r, i) => `<li><span>${medals[i]}</span><b>WAVE ${r.wave}${r.victory ? ' 🏆' : ''}</b><em>${r.faction === 'cat' ? '🐱' : '🐶'} ${DIFFICULTIES.find((d) => d.id === r.diff)?.label || ''} · ${r.kills}마리</em></li>`).join('')}</ul>` : '<p class="lb-hint">기록이 생기면 여기에 나와요</p>'}`);
  }

  /* ---------- 난이도 ---------- */
  function openDifficulty() {
    const cur = getDifficulty().id;
    openModal('난이도 선택', `<div class="lb-diffs">${DIFFICULTIES.map((d) => `<button class="lb-diff ${d.id === cur ? 'on' : ''}" data-diff="${d.id}"><span class="ic">${d.icon}</span><div><b>${d.label}</b><small>${d.desc}</small></div><i>${d.id === cur ? '✔' : ''}</i></button>`).join('')}</div>`);
    modalBody.querySelectorAll('[data-diff]').forEach((b) => b.addEventListener('click', () => { write(KEY_DIFF, b.dataset.diff); openDifficulty(); refreshChips(); }));
  }

  function openMode() {
    const cur = getMode().id;
    openModal('모드 선택', `<div class="lb-diffs">${MODES.map((m) => `<button class="lb-diff ${m.id === cur ? 'on' : ''}" data-mode="${m.id}"><span class="ic">${m.icon}</span><div><b>${m.label}</b><small>${m.desc}</small></div><i>${m.id === cur ? '✔' : ''}</i></button>`).join('')}</div>`);
    modalBody.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => { setMode(b.dataset.mode); openMode(); refreshChips(); }));
  }

  /* ---------- 우편함 ---------- */
  function openMail() {
    const readIds = read(KEY_MAIL, []);
    openModal('우편함', `<ul class="lb-mail">${MAILS.map((m) => `<li class="${readIds.includes(m.id) ? 'read' : ''}"><b>${m.title}</b><p>${m.body}</p><small>${m.date}</small></li>`).join('')}</ul><p class="lb-note">📮 선물 우편과 친구 메시지는 서버 연결 후 열려요.</p>`);
    write(KEY_MAIL, MAILS.map((m) => m.id));
  }

  /* ---------- 설정 ---------- */
  function openSettings() {
    const st = getSettings();
    const row = (k, label, sub, dis) => `<label class="lb-switch ${dis ? 'dis' : ''}"><div><b>${label}</b><small>${sub}</small></div><input type="checkbox" data-set="${k}" ${st[k] ? 'checked' : ''} ${dis ? 'disabled' : ''}><span></span></label>`;
    openModal('설정', `
      ${row('vibrate', '진동', '합성·보스 처치 때 진동 (지원 기기만)')}
      ${row('sound', '소리', '효과음 · 배경음을 켜고 꺼요')}
      ${row('debug', '개발자 버튼 보기', '테스트용 버튼(골드 +500 등)을 게임 화면에 표시')}
      <button class="lb-danger" id="lb-reset">🗑 저장 데이터 초기화 (기록·설정)</button>
      <p class="lb-note">버전 프로토타입 · 데이터는 이 기기에만 저장돼요.</p>`);
    modalBody.querySelectorAll('[data-set]').forEach((i) => i.addEventListener('change', () => {
      write(KEY_SET, { ...getSettings(), [i.dataset.set]: i.checked });
      applySettings();
    }));
    $('lb-reset').addEventListener('click', () => {
      if (confirm('기록과 설정을 모두 지울까요?')) { [KEY_STATS, KEY_SET, KEY_MAIL, KEY_DIFF].forEach((k) => localStorage.removeItem(k)); applySettings(); closeModal(); }
    });
  }
  function applySettings() {
    const st = getSettings();
    document.body.classList.toggle('debug', !!st.debug);
    document.body.classList.toggle('debug-off', !st.debug && window.matchMedia('(min-width: 900px) and (hover: hover)').matches);
  }
  applySettings();

  /* ---------- 기타 ---------- */
  const soon = (title, icon, text) => openModal(title, `<div class="lb-soon"><div class="big">${icon}</div><p>${text}</p><small>준비 중이에요. 조금만 기다려 줘!</small></div>`);

  $('lb-start').addEventListener('click', () => { root.classList.add('leaving'); setTimeout(() => { root.classList.add('gone'); onStart && onStart(); }, 350); });
  $('lb-codex').addEventListener('click', () => openCodex('cat'));
  $('lb-stats').addEventListener('click', openStats);
  $('lb-rank').addEventListener('click', openRank);
  $('lb-friends').addEventListener('click', () => soon('친구', '🤝', '친구를 추가하고 서로의 최고 기록을 구경하거나, 같은 방에서 대결하는 기능이에요.'));
  $('lb-mail').addEventListener('click', openMail);
  $('lb-settings').addEventListener('click', openSettings);
  /* ---------- 튜토리얼(스토리) ---------- */
  const KEY_STORY_SIDE = 'ppyong_story_side_v1';
  function openStory() {
    const side = read(KEY_STORY_SIDE, 'cat');
    const done = getStoryProgress().cleared.includes('t1');
    openModal('📖 3분 튜토리얼', `<p class="st-note">소환 · 3합성 · 조합 · 연구소 · 리롤 · 창고를 목표를 따라 하며 직접 해봐요. 약 3분이면 끝나요! ${done ? '(이미 완료했어요 ✅ 다시 해도 돼요)' : ''}</p>
      <div class="st-side"><button data-side="cat" class="${side === 'cat' ? 'on' : ''}">🐱 냥아치로 배우기</button><button data-side="dog" class="${side === 'dog' ? 'on' : ''}">🐶 개야치로 배우기</button></div>
      <button class="lb-start" id="st-go" style="width:100%">${done ? '다시 해보기' : '튜토리얼 시작'}</button>`);
    modalBody.querySelectorAll('[data-side]').forEach((b) => b.addEventListener('click', () => { write(KEY_STORY_SIDE, b.dataset.side); openStory(); }));
    $('st-go').addEventListener('click', () => {
      modal.classList.add('hidden');
      root.classList.add('leaving');
      setTimeout(() => { root.classList.add('gone'); onStory && onStory('t1', side); }, 350);
    });
  }
  $('lb-story').addEventListener('click', openStory);
  if (sessionStorage.getItem('ppyong_open_story')) { sessionStorage.removeItem('ppyong_open_story'); setTimeout(openStory, 60); }
  $('lb-story-chip').textContent = getStoryProgress().cleared.includes('t1') ? '✅ 튜토리얼 완료' : '📖 튜토리얼';
  $('lb-diff').addEventListener('click', openDifficulty);
  $('lb-mode').addEventListener('click', openMode);
  refreshChips();
}
