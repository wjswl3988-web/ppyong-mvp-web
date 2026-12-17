/**
 * skills.js — 42종 유닛(고양이 22 + 강아지 20) 고유 스킬 & 상태이상 실행 엔진
 */

function pointToSegmentDistSq(px, py, x1, y1, x2, y2) {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const wx = px - x1;
  const wy = py - y1;
  const lenSq = vx * vx + vy * vy;
  if (lenSq <= 0.0001) return wx * wx + wy * wy;
  const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / lenSq));
  const cx = x1 + t * vx;
  const cy = y1 + t * vy;
  const dx = px - cx;
  const dy = py - cy;
  return dx * dx + dy * dy;
}

/**
 * 명중 시 42종 개별 고유 스킬 계산 및 적용
 * @returns {{ damage, ignoreArmorRatio, isCrit, executeKill, extraTag }}
 */
export function applyUnitSkillOnHit({
  unit,
  target,
  hitX,
  hitY,
  baseDamage,
  enemies,
  track,
  effects,
  gameGold,
  onBonusGold,
  onEnemyKilled,
  onAllySpeedPulse,
  onAdjCritPulse,
  onAllyDmgPulse,
}) {
  unit.hitCounter = (unit.hitCounter || 0) + 1;

  let dmg = baseDamage;
  let ignoreArmorRatio = 0;
  let critChance = unit.tempCritBonus > 0 ? unit.tempCritBonus : 0;
  let critMult = 1.75 + (unit.generalCritDmgBonus || 0);
  let isCrit = false;
  let executeKill = false;
  let extraTag = null;

  if (unit.tempDmgBonus > 0 && unit.tempDmgTimer > 0) dmg *= 1 + unit.tempDmgBonus;

  // 처치 비례 영구 공격력 증가 (사바나캣 아즈텍 전사: 10마리당 +1%)
  if (unit.defId === 'cat_savannah_aztec' && unit.killCount > 0) {
    dmg *= 1 + Math.floor(unit.killCount / 10) * 0.01;
  }

  switch (unit.defId) {
    case 'cat_cheese_mafia':
      target.applyArmorShred(10, 3.0);
      break;
    case 'dog_pomeranian_student':
      target.applyVulnerability(0.08, 3.0);
      break;
    case 'cat_persian_scholar':
      target.applyVulnerability(0.08, 3.0);
      break;
    case 'dog_corgi_baker':
      _forEnemiesInRadius(hitX, hitY, 44, enemies, track, (e) => {
        if (e !== target) {
          const k = e.takeDamage(dmg * 0.6);
          if (k && onEnemyKilled) onEnemyKilled(e, unit);
        }
      });
      if (onBonusGold && Math.random() < 0.12) onBonusGold(2, hitX, hitY);
      break;
    case 'cat_scottish_fisher':
      _forEnemiesInRadius(hitX, hitY, 44, enemies, track, (e) => {
        if (e !== target) {
          const k = e.takeDamage(dmg * 0.6);
          if (k && onEnemyKilled) onEnemyKilled(e, unit);
        }
      });
      if (onBonusGold && Math.random() < 0.12) onBonusGold(2, hitX, hitY);
      break;
    case 'dog_bichon_wrestler':
      _forEnemiesInRadius(hitX, hitY, 44, enemies, track, (e) => {
        if (e !== target) {
          const k = e.takeDamage(dmg * 0.6);
          if (k && onEnemyKilled) onEnemyKilled(e, unit);
        }
      });
      break;
    case 'dog_poodle_pirate':
      _forEnemiesInRadius(hitX, hitY, 44, enemies, track, (e) => {
        if (e !== target) {
          const k = e.takeDamage(dmg * 0.6);
          if (k && onEnemyKilled) onEnemyKilled(e, unit);
        }
      });
      break;
    case 'cat_american_curl_wrestler':
      _forEnemiesInRadius(hitX, hitY, 44, enemies, track, (e) => {
        if (e !== target) {
          const k = e.takeDamage(dmg * 0.6);
          if (k && onEnemyKilled) onEnemyKilled(e, unit);
        }
      });
      break;
    case 'cat_siamese_cleaner':
      _forEnemiesInRadius(hitX, hitY, 44, enemies, track, (e) => {
        if (e !== target) {
          const k = e.takeDamage(dmg * 0.6);
          if (k && onEnemyKilled) onEnemyKilled(e, unit);
        }
      });
      break;
    case 'dog_dachshund_jiangshi':
      break;
    case 'dog_bichon':
      _forEnemiesInRadius(hitX, hitY, 44, enemies, track, (e) => {
        if (e !== target) {
          const k = e.takeDamage(dmg * 0.6);
          if (k && onEnemyKilled) onEnemyKilled(e, unit);
        }
      });
      break;
    case 'dog_pomeranian':
      break;
    case 'cat_american_curl':
      break;
    case 'cat_siamese':
      break;
    // ===== 🐱 냥아치 파 (22종) =====
    case 'cat_tuxedo':
      break;
    case 'cat_cheese':
      break;
    case 'cat_munchkin':
      break;
    case 'cat_scottish':
      _forEnemiesInRadius(hitX, hitY, 44, enemies, track, (e) => {
        if (e !== target) {
          const k = e.takeDamage(dmg * 0.6);
          if (k && onEnemyKilled) onEnemyKilled(e, unit);
        }
      });
      break;
    case 'cat_tuxedo_gun':
      break;
    case 'cat_exotic_boxer':
      break;
    case 'cat_bengal':
      break;
    case 'cat_rusblue':
      target.applySlow(0.25, 2.5);
      break;

    case 'cat_sphynx':
      target.applyArmorShred(10, 3.0);
      break;

    case 'cat_exotic_champ':
      if (Math.random() < 0.22) {
        _forEnemiesInRadius(hitX, hitY, 58, enemies, track, (e) => e.applyStun(1.2));
        if (effects) effects.spawnUnitQuake(hitX, hitY, 58);
        extraTag = { text: 'AOE STUN!', color: '#facc15' };
      }
      break;

    case 'cat_persian':
      break;
    case 'cat_sphynx_shaman':
      _forEnemiesInRadius(hitX, hitY, 64, enemies, track, (e) => {
        e.applyArmorShred(20, 4.0);
        e.applySandDot(unit.damage * 0.35, 2.5);
      });
      if (effects) effects.spawnUnitQuake(hitX, hitY, 64);
      break;

    case 'cat_rusblue_ice':
      _forEnemiesInRadius(hitX, hitY, 62, enemies, track, (e) => {
        e.applySlow(0.35, 2.8, { addChillStack: true, freezeAt: 4 });
      });
      break;

    case 'cat_mainecoon_base':
      target.applyKnockback(30);
      if (Math.random() < 0.15) target.applyStun(1.0);
      break;

    case 'cat_savannah_base':
      target.applyBleed(1, 4.0);
      break;

    case 'cat_mainecoon_cannon':
      if (effects) effects.spawnExplosion(hitX, hitY, 92);
      _forEnemiesInRadius(hitX, hitY, 92, enemies, track, (e) => {
        e.applyStun(1.5);
        e.applyKnockback(68);
        if (e !== target) {
          const k = e.takeDamage(dmg * 0.7);
          if (k && onEnemyKilled) onEnemyKilled(e, unit);
        }
      });
      break;

    case 'cat_savannah_aztec':
      // 관통 황금 투창은 발사 단계에서 경로 타격 + 여기선 추가 출혈
      target.applyBleed(1, 4.0);
      break;

    case 'cat_rusblue_empress':
      _forEnemiesInRadius(hitX, hitY, 85, enemies, track, (e) => {
        e.applySlow(0.35, 3.0);
      });
      break;

    case 'cat_tuxedo_007':
      if (unit.hitCounter % 4 === 0 && target.isBoss) {
        dmg += target.maxHp * 0.15;
        extraTag = { text: '007 SNIPE!', color: '#38bdf8' };
      }
      if (!target.isBoss && target.hp / target.maxHp <= 0.20) {
        executeKill = true;
        extraTag = { text: '즉사!', color: '#f43f5e' };
      }
      break;

    case 'cat_persian_sultan':
      // 보유 골드 100G당 최종 피해 +4%
      dmg *= 1 + Math.floor((gameGold || 0) / 100) * 0.04;
      break;

    case 'cat_sphynx_pharaoh':
      target.applyArmorShred(45, 5.0);
      _chainLightning(hitX, hitY, target, 5, dmg * 0.65, enemies, track, effects, (e) => {
        e.applyArmorShred(45, 5.0);
        const k = e.takeDamage(dmg * 0.65);
        if (k && onEnemyKilled) onEnemyKilled(e, unit);
      });
      break;

    case 'cat_american_curl_champ':
    case 'dog_bichon_champ':
      _forEnemiesInRadius(hitX, hitY, 56, enemies, track, (e) => {
        if (e !== target) {
          const k = e.takeDamage(dmg * 0.6);
          if (k && onEnemyKilled) onEnemyKilled(e, unit);
        }
      });
      if (Math.random() < 0.15) { target.applyStun(0.9); extraTag = { text: 'STUN', color: '#fde047' }; }
      break;

    case 'cat_siamese_captain':
    case 'dog_poodle_captain':
      _forEnemiesInRadius(hitX, hitY, 56, enemies, track, (e) => {
        if (e !== target) {
          const k = e.takeDamage(dmg * 0.6);
          if (k && onEnemyKilled) onEnemyKilled(e, unit);
        }
        e.applySlow(0.25, 2.5);
      });
      target.applySlow(0.25, 2.5);
      break;

    case 'cat_persian_allnighter':
    case 'dog_pomeranian_allnighter':
      target.applyVulnerability(0.12, 3.5);
      break;

    case 'cat_scottish_angler':
    case 'dog_corgi_baker_master':
      if (unit.hitCounter % 8 === 0) {
        const r = Math.random();
        if (r < 0.34) {
          if (onBonusGold) onBonusGold(15, hitX, hitY);
          extraTag = { text: '황금!', color: '#fde047' };
        } else if (r < 0.67) {
          if (onAllySpeedPulse) onAllySpeedPulse(unit, 0.25, 10.0);
          extraTag = { text: '공속 UP', color: '#7dd3fc' };
        } else {
          _forEnemiesInRadius(hitX, hitY, 70, enemies, track, (e) => {
            if (e !== target) {
              const k = e.takeDamage(dmg * 1.3);
              if (k && onEnemyKilled) onEnemyKilled(e, unit);
            }
          });
          extraTag = { text: '펑!', color: '#fb923c' };
        }
      }
      break;

    case 'cat_calico_gold':
    case 'dog_golden_retriever':
      _forEnemiesInRadius(hitX, hitY, 70, enemies, track, (e) => {
        if (e !== target) {
          const k = e.takeDamage(dmg * 0.6);
          if (k && onEnemyKilled) onEnemyKilled(e, unit);
        }
      });
      if (unit.hitCounter % 8 === 0) {
        const r = Math.random();
        if (r < 0.15) {
          if (onBonusGold) onBonusGold(60, hitX, hitY);
          unit.fireTimerBoost = 1;
          extraTag = { text: '대박! +60G', color: '#fde047' };
        } else if (r < 0.55) {
          _forEnemiesInRadius(hitX, hitY, 90, enemies, track, (e) => {
            for (let n = 0; n < 3; n++) { const k = e.takeDamage(dmg * 0.5); if (k && onEnemyKilled) { onEnemyKilled(e, unit); break; } }
            e.applyStun(0.6);
          });
          extraTag = { text: '중박! 다단히트', color: '#fb923c' };
        } else {
          if (onBonusGold) onBonusGold(12, hitX, hitY);
          if (onAllySpeedPulse) onAllySpeedPulse(unit, 0.2, 6.0);
          if (onAdjCritPulse) onAdjCritPulse(unit, 0.15, 6.0);
          extraTag = { text: '소박 +12G', color: '#cbd5e1' };
        }
      }
      break;

    case 'cat_abyssinian':
    case 'dog_bloodhound':
      target.applyArmorShred(35, 4.0);
      if (target.maxHp && target.hp / target.maxHp <= 0.25) { dmg *= 1.8; extraTag = { text: '처형', color: '#f87171' }; }
      break;

    case 'cat_cornish_rex':
    case 'dog_dalmatian':
      _forEnemiesInRadius(hitX, hitY, 72, enemies, track, (e) => {
        if (e !== target) {
          const k = e.takeDamage(dmg * 0.6);
          if (k && onEnemyKilled) onEnemyKilled(e, unit);
        }
        e.applyVulnerability(0.18, 4.0);
      });
      target.applyVulnerability(0.18, 4.0);
      break;

    case 'cat_gumiho_angora':
    case 'dog_shiba_samurai':
      if (unit.defId === 'dog_shiba_samurai') {
        dmg += target.hp * 0.06;
        if (target.isBoss) dmg *= 1.1;
      } else {
        _forEnemiesInRadius(hitX, hitY, 72, enemies, track, (e) => {
          if (e !== target) {
            const k = e.takeDamage(dmg * 0.6);
            if (k && onEnemyKilled) onEnemyKilled(e, unit);
          }
        e.applySlow(0.3, 3.0);
      });
        target.applySlow(0.3, 3.0);
      }
      break;

    case 'cat_bengal_ninja':
      _forEnemiesInRadius(hitX, hitY, 60, enemies, track, (e) => {
        if (e !== target) {
          const k = e.takeDamage(dmg * 0.6);
          if (k && onEnemyKilled) onEnemyKilled(e, unit);
        }
        e.applyArmorShred(35, 4.0);
        e.applyBleed(1, 4.0);
      });
      target.applyArmorShred(35, 4.0);
      target.applyBleed(1, 4.0);
      break;

    case 'dog_werewolf_shepherd':
      _forEnemiesInRadius(hitX, hitY, 76, enemies, track, (e) => {
        if (e !== target) {
          const k = e.takeDamage(dmg * 0.6);
          if (k && onEnemyKilled) onEnemyKilled(e, unit);
        }
        e.applyArmorShred(35, 4.0);
      });
      target.applyArmorShred(35, 4.0);
      break;

    case 'cat_white_thorn':
    case 'dog_hades_rottweiler':
      _forEnemiesInRadius(hitX, hitY, 80, enemies, track, (e) => {
        if (e !== target) {
          const k = e.takeDamage(dmg * 0.65);
          if (k && onEnemyKilled) onEnemyKilled(e, unit);
        }
        e.applyArmorShred(40, 4.0);
        e.applyBleed(2, 4.0);
      });
      target.applyArmorShred(40, 4.0);
      target.applyBleed(2, 4.0);
      break;

    case 'cat_nero_wukong':
    case 'dog_sapsal_hwarang':
      { // 빠른 다단: 추가 2연타
        for (let n = 0; n < 2; n++) { const k = target.takeDamage(dmg * 0.4); if (k && onEnemyKilled) { onEnemyKilled(target, unit); break; } }
      }
      if (Math.random() < 0.18) { target.applyStun(0.8); extraTag = { text: 'STUN', color: '#fde047' }; }
      if (unit.hitCounter % 5 === 0 && onAllySpeedPulse) onAllySpeedPulse(unit, 0.3, 4.0);
      break;

    case 'cat_sphynx_sun_pharaoh':
    case 'dog_collie_golden_mecha':
      _forEnemiesInRadius(hitX, hitY, 86, enemies, track, (e) => {
        if (e !== target) {
          const k = e.takeDamage(dmg * 0.65);
          if (k && onEnemyKilled) onEnemyKilled(e, unit);
        }
        e.applyVulnerability(0.22, 4.0);
        e.applySlow(0.3, 3.0);
      });
      target.applyVulnerability(0.22, 4.0);
      target.applySlow(0.3, 3.0);
      break;

    case 'cat_zeus_maine':
    case 'dog_anubis_doberman':
      _forEnemiesInRadius(hitX, hitY, 86, enemies, track, (e) => {
        if (e !== target) {
          const k = e.takeDamage(dmg * 0.65);
          if (k && onEnemyKilled) onEnemyKilled(e, unit);
        }
        e.applyStun(0.7);
      });
      target.applyStun(0.7);
      dmg += target.hp * 0.05;
      break;

    case 'cat_nezha_bengal':
    case 'dog_thor_husky':
      _forEnemiesInRadius(hitX, hitY, 90, enemies, track, (e) => {
        if (e !== target) {
          const k = e.takeDamage(dmg * 0.8);
          if (k && onEnemyKilled) onEnemyKilled(e, unit);
        }
        e.applyStun(0.8);
      });
      target.applyStun(0.8);
      if (unit.hitCounter % 4 === 0 && onAllyDmgPulse) onAllyDmgPulse(unit, 0.2, 5.0);
      break;

    case 'cat_nyangachi':
    case 'dog_gaeyachi': {
      // 초월 필살: 넓은 광역 폭발 + 방깎(냥아치) / 약점 표식·감속(개야치)
      const isCat = unit.defId === 'cat_nyangachi';
      _forEnemiesInRadius(hitX, hitY, 150, enemies, track, (e) => {
        if (e !== target) {
          const k = e.takeDamage(dmg * 1.0);
          if (k && onEnemyKilled) onEnemyKilled(e, unit);
        }
        if (isCat) e.applyArmorShred(35, 4.0);
        else { e.applyVulnerability(0.2, 4.0); e.applySlow(0.3, 2.0); }
      });
      if (isCat) target.applyArmorShred(35, 4.0);
      else { target.applyVulnerability(0.2, 4.0); target.applySlow(0.3, 2.0); }
      if (effects) effects.spawnUnitQuake(hitX, hitY, 90);
      break;
    }

    case 'cat_dokkaebi_scottish':
    case 'dog_dokkaebi_corgi':
      _forEnemiesInRadius(hitX, hitY, 90, enemies, track, (e) => {
        if (e !== target) {
          const k = e.takeDamage(dmg * 0.8);
          if (k && onEnemyKilled) onEnemyKilled(e, unit);
        }
        e.applyStun(0.7);
      });
      target.applyStun(0.7);
      if (onBonusGold && Math.random() < 0.3) onBonusGold(8, hitX, hitY);
      break;

    case 'cat_vampire_tuxedo':
    case 'dog_yeomra_mastiff':
      target.applyBleed(2, 4.0);
      dmg += target.hp * 0.06;
      if (target.maxHp && target.hp / target.maxHp <= 0.25) { dmg *= 2; extraTag = { text: '처형', color: '#f87171' }; }
      break;

    // ===== 🐶 개야치 파 (20종) =====
    case 'dog_sigor':
      break;
    case 'dog_bulldog':
      break;
    case 'dog_dachshund':
      break;
    case 'dog_corgi':
      _forEnemiesInRadius(hitX, hitY, 44, enemies, track, (e) => {
        if (e !== target) {
          const k = e.takeDamage(dmg * 0.6);
          if (k && onEnemyKilled) onEnemyKilled(e, unit);
        }
      });
      break;
    case 'dog_sigor_gun':
      break;
    case 'dog_bulldog_boxer':
      break;
    case 'dog_baby_husky':
      target.applySlow(0.25, 2.5);
      break;

    case 'dog_shiba':
      target.applyArmorShred(8, 4.0);
      break;

    case 'dog_poodle':
      break;
    case 'dog_bulldog_champ':
      _forEnemiesInRadius(hitX, hitY, 64, enemies, track, (e) => {
        e.applyStun(1.3);
        e.applyKnockback(38);
      });
      if (effects) effects.spawnUnitQuake(hitX, hitY, 64);
      break;

    case 'dog_baekgu':
      ignoreArmorRatio = 1.0;
      break;

    case 'dog_husky_base':
      if (target.isSlowed) dmg *= 1.40;
      if (Math.random() < 0.20) {
        target.applyFreeze(1.5);
        extraTag = { text: 'FREEZE!', color: '#7dd3fc' };
      }
      break;

    case 'dog_collie_lab':
      _forEnemiesInRadius(hitX, hitY, 64, enemies, track, (e) => {
        e.applyArmorShred(22, 4.0);
        e.applySlow(0.15, 3.0);
      });
      if (effects) effects.spawnUnitQuake(hitX, hitY, 64);
      break;

    case 'dog_doberman_base':
      // 닥스훈트 로켓 착탄 시 소형 폭발(AoE) + 미세 넉백
      _forEnemiesInRadius(hitX, hitY, 56, enemies, track, (e) => {
        if (e !== target) {
          const k = e.takeDamage(dmg * 0.15);
          if (k && onEnemyKilled) onEnemyKilled(e, unit);
        }
        e.applyKnockback(22);
      });
      break;

    case 'dog_doberman_yakuza':
      // 3점사는 발사 단계에서 처리, 처치 10마리당 공속 +1%는 Unit.currentFireInterval에서 반영
      break;

    case 'dog_husky_viking':
      _forEnemiesInRadius(hitX, hitY, 82, enemies, track, (e) => {
        if (e.isFrozen) {
          const k = e.takeDamage(dmg * 0.85);
          if (k && onEnemyKilled) onEnemyKilled(e, unit);
        }
        e.applyFreeze(1.5);
      });
      if (effects) effects.spawnUnitQuake(hitX, hitY, 82);
      break;

    case 'dog_collie_mecha':
      ignoreArmorRatio = 0.5;
      if (effects) effects.spawnExplosion(hitX, hitY, 72);
      _forEnemiesInRadius(hitX, hitY, 72, enemies, track, (e) => {
        if (e !== target) {
          const k = e.takeDamage(dmg * 0.65, { ignoreArmorRatio: 0.5 });
          if (k && onEnemyKilled) onEnemyKilled(e, unit);
        }
      });
      break;

    case 'dog_baekgu_general':
      ignoreArmorRatio = 1.0;
      target.applyArmorShred(50, 0, true);
      if (target.isBoss) {
        dmg += target.maxHp * 0.15;
        extraTag = { text: '일월 참격!', color: '#facc15' };
      }
      break;

    case 'cat_cheese_double_champ':
    case 'dog_bulldog_double_champ':
      // 챔피언의 투지: 보스 타격 시 기절 대신 최대 체력 8% 고정 추가 피해 + 3초 받피증 +15%
      if (target.isBoss) {
        target.applyVulnerability(0.15, 3.0);
        const bossTrueDmg = target.maxHp * 0.08;
        const k = target.takeDamage(bossTrueDmg, { ignoreArmorRatio: 1.0 });
        if (k && onEnemyKilled) onEnemyKilled(target, unit);
        extraTag = { text: '챔피언의 투지!', color: '#fb923c' };
      }
      // 원투 어퍼컷 콤보: 4타마다 전방 좁은 범위 1.5초 확정 광역 기절 + 충격파 범위 피해
      if (unit.hitCounter % 4 === 0) {
        if (effects) effects.spawnUnitQuake(hitX, hitY, 102);
        extraTag = { text: '원투 어퍼컷!', color: '#facc15' };
        _forEnemiesInRadius(hitX, hitY, 102, enemies, track, (e) => {
          if (e.isBoss) {
            e.applyVulnerability(0.15, 3.0);
            if (e !== target) {
              const k = e.takeDamage(e.maxHp * 0.08, { ignoreArmorRatio: 1.0 });
              if (k && onEnemyKilled) onEnemyKilled(e, unit);
            }
          } else {
            e.applyStun(1.5);
          }
          if (e !== target) {
            const k = e.takeDamage(dmg * 0.85);
            if (k && onEnemyKilled) onEnemyKilled(e, unit);
          }
        });
      }
      break;

    case 'dog_sigor_sheriff':
      if (target.isBoss) {
        target.applyWanted(50);
        extraTag = { text: 'WANTED!', color: '#facc15' };
      }
      _ricochetHits(hitX, hitY, target, 6, dmg * 0.55, '#fb923c', enemies, track, effects, onEnemyKilled, unit);
      break;
  }

  if (critChance > 0 && Math.random() < critChance) {
    dmg *= critMult;
    isCrit = true;
  }

  // 설계표 보강: 기존 스킬에 덧붙는 상태이상
  switch (unit.defId) {
    case 'cat_tuxedo_007':
    case 'dog_sigor_sheriff':
      target.applyArmorShred(14, 3.0);
      break;
    case 'cat_mainecoon_base':
    case 'dog_doberman_base':
    case 'cat_mainecoon_cannon':
      target.applyArmorShred(unit.defId === 'cat_mainecoon_cannon' ? 35 : 16, 3.5);
      break;
    case 'dog_baekgu':
      target.applyBleed(1, 3.0);
      break;
    case 'cat_savannah_aztec':
      target.takeDamage(Math.min(target.hp * 0.03, unit.damage * 3));
      break;
    case 'dog_collie_lab':
      target.applyVulnerability(0.10, 3.0);
      break;
    default:
      break;
  }

  return { damage: dmg, ignoreArmorRatio, isCrit, executeKill, extraTag };
}

/**
 * 주기적 발동형 고유 스킬 (예: 설원의 냉기 여제 3초마다 광역 빙결)
 */
export function updatePeriodicUnitSkill(unit, slot, dt, { enemies, track, effects }) {
  if (unit.defId === 'cat_rusblue_empress') {
    unit.empressFreezeTimer = (unit.empressFreezeTimer ?? 3.0) - dt;
    if (unit.empressFreezeTimer <= 0) {
      unit.empressFreezeTimer = 3.0;
      const r = track.getDefaultUnitRange() * 1.15;
      if (effects) effects.spawnUnitQuake(slot.cx, slot.cy, r);
      _forEnemiesInRadius(slot.cx, slot.cy, r, enemies, track, (e) => {
        e.applySlow(0.35, 3.0);
        e.applyFreeze(1.5);
      });
    }
  }
}

/**
 * 관통 선형 공격 유닛 (아즈텍 투창, 백구 조선 대장군 검기, 보더콜리 메카 레이저)
 */
export function firePiercingSkillBeam({
  unit,
  originX,
  originY,
  angle,
  length,
  color,
  width,
  ignoreArmorRatio,
  enemies,
  track,
  effects,
  onEnemyKilled,
}) {
  const endX = originX + Math.cos(angle) * length;
  const endY = originY + Math.sin(angle) * length;
  if (effects) {
    effects.beams.push({ x1: originX, y1: originY, x2: endX, y2: endY, color, width, life: 0.22, maxLife: 0.22 });
  }

  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (e.isDead) continue;
    const pt = track.getPointAtDistance(e.distance);
    const dSq = pointToSegmentDistSq(pt.x, pt.y, originX, originY, endX, endY);
    const th = e.radius + width * 0.65;
    if (dSq <= th * th) {
      let dmg = unit.damage;
      if (unit.defId === 'dog_baekgu_general') {
        e.applyArmorShred(50, 0, true);
        if (e.isBoss) {
          dmg += e.maxHp * 0.15;
          if (effects) effects.spawnFloatingText(pt.x, pt.y - 24, '일월 참격!', '#facc15', 13);
        }
      } else if (unit.defId === 'cat_savannah_aztec' && unit.killCount > 0) {
        dmg *= 1 + Math.floor(unit.killCount / 10) * 0.01;
      }
      const killed = e.takeDamage(dmg, { ignoreArmorRatio });
      if (killed && onEnemyKilled) onEnemyKilled(e, unit);
    }
  }
}

function _forEnemiesInRadius(cx, cy, radius, enemies, track, fn) {
  const rSq = radius * radius;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (e.isDead) continue;
    const pt = track.getPointAtDistance(e.distance);
    const dx = pt.x - cx;
    const dy = pt.y - cy;
    if (dx * dx + dy * dy <= rSq) fn(e, pt);
  }
}

function _chainLightning(startX, startY, firstTarget, maxBounces, dmg, enemies, track, effects, onBounce) {
  const visited = new Set([firstTarget]);
  let currX = startX;
  let currY = startY;

  for (let b = 0; b < maxBounces; b++) {
    let nearest = null;
    let bestSq = 135 * 135;
    let bestPt = null;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.isDead || visited.has(e)) continue;
      const pt = track.getPointAtDistance(e.distance);
      const dSq = (pt.x - currX) ** 2 + (pt.y - currY) ** 2;
      if (dSq < bestSq) {
        bestSq = dSq;
        nearest = e;
        bestPt = pt;
      }
    }
    if (!nearest) break;
    visited.add(nearest);
    if (effects) {
      effects.beams.push({
        x1: currX,
        y1: currY,
        x2: bestPt.x,
        y2: bestPt.y,
        color: '#facc15',
        width: 4,
        life: 0.16,
        maxLife: 0.16,
      });
    }
    onBounce(nearest, bestPt);
    currX = bestPt.x;
    currY = bestPt.y;
  }
}

function _ricochetHits(startX, startY, firstTarget, maxBounces, dmg, color, enemies, track, effects, onEnemyKilled, unit) {
  _chainLightning(startX, startY, firstTarget, maxBounces, dmg, enemies, track, effects, (e) => {
    const killed = e.takeDamage(dmg);
    if (killed && onEnemyKilled) onEnemyKilled(e, unit);
  });
}
