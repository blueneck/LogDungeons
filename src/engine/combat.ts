const uuidv4 = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
import { CombatState, CombatLogEntry, ComputedStats, MonsterStyle } from '../types';
import {
  calcEnemyHp, calcEnemyAtk, calcEnemyDef, calcEnemySpd,
  calcBossHpMult, calcBossAtkDefMult, calcDamage, STYLE_MULTIPLIERS,
} from '../constants/formulas';
import { AREAS } from '../constants/masterdata';

export function createCombatState(
  floor: number,
  isBoss: boolean,
  areaId: number,
  playerHp: number,
  stats: ComputedStats,
): CombatState {
  const ef = (areaId - 1) * 5 + floor;
  const area = AREAS.find(a => a.id === areaId);
  let enemyName = '名無しの魔物';
  let enemyStyle: MonsterStyle | undefined;

  if (area) {
    if (isBoss) {
      enemyName = `【BOSS】${area.bossName}`;
    } else {
      const monster = area.monsters[Math.floor(Math.random() * area.monsters.length)];
      enemyName = monster.name;
      enemyStyle = monster.style;
    }
  }

  const mults = enemyStyle ? STYLE_MULTIPLIERS[enemyStyle] : { hp: 1, atk: 1, def: 1, spd: 1 };

  let hp  = Math.round(calcEnemyHp(ef)  * mults.hp);
  let atk = Math.round(calcEnemyAtk(ef) * mults.atk);
  let def = Math.round(calcEnemyDef(ef) * mults.def);

  if (isBoss) {
    hp  = Math.round(calcEnemyHp(ef)  * calcBossHpMult(ef));
    atk = Math.round(calcEnemyAtk(ef) * calcBossAtkDefMult(ef));
    def = Math.round(calcEnemyDef(ef) * calcBossAtkDefMult(ef));
  }

  return {
    enemyName,
    enemyFloor: ef,
    enemyStyle,
    isBoss,
    enemyHpMax: hp,
    enemyHpCurrent: hp,
    playerHpCurrent: playerHp,
    turn: 0,
    playerGauge: 0,
    enemyGauge: 0,
    combatLog: [],
    phoenixTriggered: false,
    thunderSlowTurnsLeft: 0,
    isFinished: false,
    playerWon: false,
  };
}

const MAX_COMBAT_LOG = 100;

function addLog(combat: CombatState, entry: CombatLogEntry): void {
  const e = entry.id ? entry : { ...entry, id: uuidv4() };
  if (combat.combatLog.length >= MAX_COMBAT_LOG) {
    combat.combatLog = [...combat.combatLog.slice(1), e];
  } else {
    combat.combatLog = [...combat.combatLog, e];
  }
}

export function runCombatTick(combat: CombatState, stats: ComputedStats): CombatState {
  if (combat.isFinished) return combat;

  const ef = combat.enemyFloor;
  const result = { ...combat, combatLog: [...combat.combatLog] };
  const styleMults = combat.enemyStyle ? STYLE_MULTIPLIERS[combat.enemyStyle] : { hp: 1, atk: 1, def: 1, spd: 1 };
  const enemySpd = Math.round(calcEnemySpd(ef) * (combat.isBoss ? 1 : styleMults.spd));

  // ゲージをアクションが1回起きるまで内部でスキップする。
  // これにより tickStep 1回 = 戦闘行動1回 が保証され、
  // COMBAT_TURN_INTERVAL_MS ごとに均等に表示される。
  const prevLogLen = result.combatLog.length;
  while (result.combatLog.length === prevLogLen && !result.isFinished) {
    const effectiveEnemySpd = result.thunderSlowTurnsLeft > 0 ? Math.round(enemySpd * 0.8) : enemySpd;
    result.playerGauge += stats.speed;
    result.enemyGauge += effectiveEnemySpd;

    if (result.playerGauge >= 100 && result.enemyGauge >= 100) {
      result.playerGauge -= 100;
      executePlayerTurn(result, stats, ef);
    } else if (result.playerGauge >= 100) {
      result.playerGauge -= 100;
      executePlayerTurn(result, stats, ef);
    } else if (result.enemyGauge >= 100) {
      result.enemyGauge -= 100;
      executeEnemyTurn(result, stats, ef);
    }
  }

  return result;
}

function executePlayerTurn(combat: CombatState, stats: ComputedStats, floor: number): void {
  combat.turn += 1;
  const styleMults = combat.enemyStyle ? STYLE_MULTIPLIERS[combat.enemyStyle] : { hp: 1, atk: 1, def: 1, spd: 1 };

  // [不滅の] ターン開始時回復
  if (stats.immortalHpPct > 0) {
    const heal = Math.round(stats.maxHp * stats.immortalHpPct);
    combat.playerHpCurrent = Math.min(stats.maxHp, combat.playerHpCurrent + heal);
  }

  // 攻撃
  const enemyDef = Math.round(calcEnemyDef(floor) * (combat.isBoss ? calcBossAtkDefMult(floor) : styleMults.def));
  let atk = stats.atk;

  // [狂戦士の] HP比例攻撃力
  if (stats.berserkMaxPct > 0) {
    const hpLostPct = 1 - (combat.playerHpCurrent / stats.maxHp);
    const bonus = Math.min(stats.berserkMaxPct, hpLostPct * stats.berserkMaxPct);
    atk = Math.round(atk * (1 + bonus));
  }

  // ボスダメージボーナス
  if (combat.isBoss && stats.bossAtkBonusPct > 0) {
    atk = Math.round(atk * (1 + stats.bossAtkBonusPct));
  }

  let dmg = calcDamage(atk, enemyDef, floor, stats.defPenetrationPct);

  // 偶数ターン追加ダメージ
  if (combat.turn % 2 === 0 && stats.evenTurnBonusDmg > 0) {
    dmg += stats.evenTurnBonusDmg;
  }

  // クリティカル判定
  const isCrit = Math.random() < stats.critRate;
  if (isCrit) {
    dmg = Math.round(dmg * stats.critDmgMult);
  }

  combat.enemyHpCurrent = Math.max(0, combat.enemyHpCurrent - dmg);

  // 吸血
  if (stats.lifestealPct > 0) {
    const lifeHeal = Math.round(dmg * stats.lifestealPct);
    combat.playerHpCurrent = Math.min(stats.maxHp, combat.playerHpCurrent + lifeHeal);
  }

  // [雷電の] スロー
  if (stats.thunderChance > 0 && Math.random() < stats.thunderChance) {
    combat.thunderSlowTurnsLeft = 2;
  }
  if (combat.thunderSlowTurnsLeft > 0) {
    combat.thunderSlowTurnsLeft = Math.max(0, combat.thunderSlowTurnsLeft - 1);
  }

  const critText = isCrit ? '【会心】' : '';
  const isDead = combat.enemyHpCurrent <= 0;
  addLog(combat, {
    turn: combat.turn,
    actor: 'player',
    text: isDead
      ? `▶ ${critText}${combat.enemyName}に ${dmg.toLocaleString()} ダメージ！ 撃破！`
      : `▶ ${critText}${combat.enemyName}に ${dmg.toLocaleString()} ダメージ！（残HP: ${combat.enemyHpCurrent.toLocaleString()}）`,
    damage: dmg,
    isCrit,
  });

  if (isDead) {
    combat.isFinished = true;
    combat.playerWon = true;
  }
}

function executeEnemyTurn(combat: CombatState, stats: ComputedStats, floor: number): void {
  const styleMults = combat.enemyStyle ? STYLE_MULTIPLIERS[combat.enemyStyle] : { hp: 1, atk: 1, def: 1, spd: 1 };
  const enemyAtk = Math.round(calcEnemyAtk(floor) * (combat.isBoss ? calcBossAtkDefMult(floor) : styleMults.atk));
  let dmg = calcDamage(enemyAtk, stats.def, floor);
  if (stats.dmgReductionPct > 0) {
    dmg = Math.max(1, Math.round(dmg * (1 - stats.dmgReductionPct)));
  }

  combat.playerHpCurrent -= dmg;

  if (combat.playerHpCurrent <= 0) {
    // [不死鳥の] 発動チェック
    if (stats.hasPhoenix && !combat.phoenixTriggered) {
      const reviveHp = Math.round(stats.maxHp * stats.phoenixRevivalPct);
      combat.playerHpCurrent = reviveHp;
      combat.phoenixTriggered = true;
      addLog(combat, {
        turn: combat.turn,
        actor: 'player',
        text: `◀ ${combat.enemyName}の攻撃！ ${dmg.toLocaleString()} ダメージ。▶ [不死鳥の加護] HP ${reviveHp.toLocaleString()} で復活！`,
        damage: dmg,
        heal: reviveHp,
      });
    } else {
      combat.playerHpCurrent = 0;
      combat.isFinished = true;
      combat.playerWon = false;
      addLog(combat, {
        turn: combat.turn,
        actor: 'enemy',
        text: `◀ ${combat.enemyName}の攻撃！ ${dmg.toLocaleString()} ダメージ。力尽きた...`,
        damage: dmg,
      });
    }
  } else {
    addLog(combat, {
      turn: combat.turn,
      actor: 'enemy',
      text: `◀ ${combat.enemyName}の攻撃！ ${dmg.toLocaleString()} ダメージを受けた。（残HP: ${combat.playerHpCurrent.toLocaleString()}）`,
      damage: dmg,
    });
  }
}
