/**
 * HeroDuo — 주인공 듀오(냥아치: 주황색 원, 개야치: 하늘색 원) & 피버 타임 뿅망치 내려찍기 모듈
 *
 * 동작:
 * - 트랙 상단 중앙에 나란히 대기
 * - 피버 중 PERFECT / GOOD 입력 즉시 번갈아가며 가장 앞선 적(distance 최대) 위치로 순간 이동
 * - 딜레이 없이 거대한 뿅망치 내려찍기 + 광역 충격파(AOE) + 반경 내 모든 적 동시 피격 및 트랙 넉백
 */
export class HeroDuo {
  constructor() {
    this.heroes = [
      {
        id: 'cat',
        name: '냥아치',
        color: '#fb923c', // 주황색 원
        stroke: '#7c2d12',
        earType: 'cat',
        homeOffsetX: -28,
        x: 0,
        y: 0,
        slamTimer: 0,
        slamDuration: 0.26,
        slamX: 0,
        slamY: 0,
        hammerScale: 1,
        isPerfect: false,
      },
      {
        id: 'dog',
        name: '개야치',
        color: '#38bdf8', // 하늘색 원
        stroke: '#0c4a6e',
        earType: 'dog',
        homeOffsetX: 28,
        x: 0,
        y: 0,
        slamTimer: 0,
        slamDuration: 0.26,
        slamX: 0,
        slamY: 0,
        hammerScale: 1,
        isPerfect: false,
      },
    ];
    this.nextTurnIndex = 0; // 0: 냥아치, 1: 개야치 번갈아가며 출동
  }

  reset() {
    this.nextTurnIndex = 0;
    for (const h of this.heroes) {
      h.slamTimer = 0;
      h.hammerScale = 1;
      h.isPerfect = false;
    }
  }

  getHomePosition(hero, track) {
    const topEdgeY = track.cy - track.height * 0.5 - track.laneWidth * 0.5;
    return {
      x: track.cx + hero.homeOffsetX,
      y: Math.max(22, topEdgeY - 18),
    };
  }

  update(dt, track) {
    for (const h of this.heroes) {
      if (h.slamTimer > 0) {
        h.slamTimer = Math.max(0, h.slamTimer - dt);
      }
      const home = this.getHomePosition(h, track);
      if (h.slamTimer > 0) {
        h.x = h.slamX;
        h.y = h.slamY;
      } else {
        h.x = home.x;
        h.y = home.y;
      }
    }
  }

  /**
   * 피버 중 정박자(PERFECT/GOOD) 입력 즉시 호출:
   * - 냥아치/개야치 교대 순간 이동
   * - 가장 앞서 나간 적(distance 최대) 지점에 광역 뿅망치 내려찍기
   * - 반경 내 모든 적 즉시 피격 + 트랙 넉백 + 0.03s 히트스톱 + 흔들림 + 파편/충격파
   */
  triggerHammerSlam({ isPerfect, combo, knockbackMultiplier = 1, track, enemies, effects, onEnemyKilled }) {
    const hero = this.heroes[this.nextTurnIndex];
    this.nextTurnIndex = (this.nextTurnIndex + 1) % this.heroes.length;

    let leadEnemy = null;
    let maxDist = -Infinity;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.isDead && e.distance > maxDist) {
        maxDist = e.distance;
        leadEnemy = e;
      }
    }

    const targetPt = leadEnemy
      ? track.getPointAtDistance(leadEnemy.distance)
      : track.getPointAtDistance(track.topStraight * 0.5);

    const comboCapped = Math.min(combo, 25);
    const hammerScale = (isPerfect ? 1.38 : 1.0) + comboCapped * 0.045;
    const aoeRadius = Math.round((isPerfect ? 118 : 76) + comboCapped * 6.5);
    const knockbackDist = Math.round((isPerfect ? 128 : 62) * (1 + comboCapped * 0.1) * knockbackMultiplier);
    const smashDamage = Math.round((isPerfect ? 44 : 24) * (1 + comboCapped * 0.05));

    hero.slamX = targetPt.x;
    hero.slamY = targetPt.y;
    hero.x = targetPt.x;
    hero.y = targetPt.y;
    hero.slamTimer = hero.slamDuration;
    hero.hammerScale = hammerScale;
    hero.isPerfect = isPerfect;

    const radiusSq = aoeRadius * aoeRadius;
    let hitCount = 0;

    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.isDead) continue;

      const pt = track.getPointAtDistance(e.distance);
      const dx = pt.x - targetPt.x;
      const dy = pt.y - targetPt.y;

      if (dx * dx + dy * dy <= radiusSq) {
        hitCount++;
        const killed = e.takeDamage(smashDamage);
        if (killed) {
          if (onEnemyKilled) onEnemyKilled(e);
        } else {
          // 보스는 PERFECT 뿅망치에만 저항을 뚫고 크게 넉백
          e.applyKnockback(knockbackDist, { isPerfectHammer: isPerfect });
        }
      }
    }

    if (effects) {
      effects.spawnHammerSlamImpact(targetPt.x, targetPt.y, {
        aoeRadius,
        isPerfect,
        combo,
        heroColor: hero.color,
      });
    }

    return { targetPt, aoeRadius, knockbackDist, hitCount, heroId: hero.id };
  }
}
