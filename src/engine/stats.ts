import { GameState, ComputedStats, EquipmentItem, PrefixEffect } from '../types';
import { PREFIX_DATA } from '../constants/masterdata';
import { calcRefineMultiplier, calcArtifactStackMult } from '../constants/formulas';

function applyPrefixEffect(stats: ComputedStats, effect: PrefixEffect, item: EquipmentItem): void {
  if (!effect) return;
  const b = 1 + 0.1 * (item.prefixBoostLevel ?? 0);
  const v = (effect.value ?? 0) * b;
  switch (effect.type) {
    case 'hp_flat': stats.maxHp += Math.round(v); break;
    case 'hp_pct': stats.maxHp = Math.round(stats.maxHp * (1 + v)); break;
    case 'atk_pct': stats.atk = Math.round(stats.atk * (1 + v)); break;
    case 'def_pct': stats.def = Math.round(stats.def * (1 + v)); break;
    case 'spd_pct': stats.speed *= (1 + v); break;
    case 'crit_rate': stats.critRate += v; break;
    case 'crit_dmg': stats.critDmgMult += v; break;
    case 'lifesteal_pct': stats.lifestealPct += v; break;
    case 'gold_pct': stats.goldPct += v; break;
    case 'def_penetration_pct': stats.defPenetrationPct += v; break;
    case 'all_stats_pct':
      stats.atk = Math.round(stats.atk * (1 + v));
      stats.def = Math.round(stats.def * (1 + v));
      stats.speed *= (1 + v);
      stats.maxHp = Math.round(stats.maxHp * (1 + v));
      break;
    case 'hp_regen_pct_per_turn': stats.immortalHpPct += v; break;
    case 'phoenix_revival':
      stats.hasPhoenix = true;
      stats.phoenixRevivalPct = Math.max(stats.phoenixRevivalPct, v);
      break;
    case 'berserk_atk_scaling': stats.berserkMaxPct = Math.max(stats.berserkMaxPct, (effect.maxPct ?? 0) * b); break;
    case 'fixed_dmg_even_turn': stats.evenTurnBonusDmg += Math.round(v); break;
    case 'boss_dmg_pct': stats.bossAtkBonusPct += v; break;
    case 'thunder_slow': stats.thunderChance = Math.max(stats.thunderChance, (effect.chance ?? 0) * b); break;
    case 'sell_price_pct': break; // item-level modifier, applied at sell time
    case 'chest_drop_pct': stats.chestDropPct += effect.value!; break;
    case 'high_rare_drop_bonus': stats.highRareDropBonus += effect.value!; break;
    case 'mirage_bundle':
      stats.def = Math.round(stats.def * (1 + v));
      stats.dmgReductionPct = Math.min(0.90, stats.dmgReductionPct + (effect.value2 ?? 0) * b);
      break;
    case 'transcendent':
      stats.atk   = Math.round(stats.atk   * (1 + v));
      stats.def   = Math.round(stats.def   * (1 + v));
      stats.speed *= (1 + v);
      stats.maxHp = Math.round(stats.maxHp * (1 + v));
      stats.dmgReductionPct = Math.min(0.90, stats.dmgReductionPct + v);
      break;
    case 'multi':
      if (effect.effects) {
        effect.effects.forEach(e => applyPrefixEffect(stats, e, item));
      }
      break;
  }
}

export function computeStats(state: GameState): ComputedStats {
  const { player, equipped, upgrades, ownedArtifacts, equippedArtifactIds } = state;

  const getStacks = (id: number): number => {
    if (!equippedArtifactIds.includes(id)) return 0;
    return ownedArtifacts.find(a => a.id === id)?.stacks ?? 0;
  };
  const sm = (id: number) => calcArtifactStackMult(getStacks(id));

  let baseHp    = player.baseHp;
  let baseAtk   = player.baseAtk;
  let baseDef   = player.baseDef;
  let baseSpeed = player.baseSpeed;

  const stats: ComputedStats = {
    maxHp: baseHp,
    atk: baseAtk,
    def: baseDef,
    speed: baseSpeed,
    critRate: 0.05 + (upgrades.critLevel ?? 0) * 0.005,
    critDmgMult: 1.50,
    lifestealPct: 0,
    goldPct: 0,
    defPenetrationPct: 0,
    immortalHpPct: 0,
    phoenixRevivalPct: 0,
    hasPhoenix: false,
    evenTurnBonusDmg: 0,
    bossAtkBonusPct: 0,
    berserkMaxPct: 0,
    thunderChance: 0,
    chestDropPct: 0,
    highRareDropBonus: (upgrades.luckLevel ?? 0) * 0.01,
    dmgReductionPct: 0,
  };

  // ── Pass 1: アーティファクト加算ボーナス（装備前）─────────────────────
  // D grade
  if (getStacks(5))  stats.maxHp  += Math.round(80  * sm(5));
  if (getStacks(6))  stats.goldPct         += 0.05  * sm(6);
  if (getStacks(7))  stats.atk   += Math.round(4    * sm(7));
  if (getStacks(8))  stats.atk   += Math.round(5    * sm(8));
  if (getStacks(9))  stats.def   += Math.round(3    * sm(9));
  if (getStacks(10)) stats.maxHp += Math.round(150  * sm(10));
  if (getStacks(11)) stats.speed +=              2   * sm(11);
  if (getStacks(14)) stats.critRate         += 0.010 * sm(14);
  if (getStacks(15)) stats.maxHp += Math.round(100  * sm(15));
  if (getStacks(16)) stats.def   += Math.round(4    * sm(16));
  if (getStacks(17)) stats.goldPct         += 0.04  * sm(17);
  if (getStacks(18)) stats.speed +=            1.5  * sm(18);
  if (getStacks(19)) stats.critRate         += 0.015 * sm(19);
  if (getStacks(21)) stats.def   += Math.round(3    * sm(21));
  if (getStacks(22)) stats.maxHp += Math.round(100  * sm(22));
  if (getStacks(23)) stats.goldPct         += 0.03  * sm(23);
  // C grade — flat only
  if (getStacks(26)) stats.goldPct         += 0.08  * sm(26);
  if (getStacks(32)) stats.critRate         += 0.020 * sm(32);
  if (getStacks(33)) stats.chestDropPct     += 0.03  * sm(33);
  if (getStacks(34)) stats.dmgReductionPct = Math.min(0.90, stats.dmgReductionPct + 0.03 * sm(34));
  if (getStacks(36)) stats.highRareDropBonus += 0.05 * sm(36);
  if (getStacks(37)) stats.dmgReductionPct = Math.min(0.90, stats.dmgReductionPct + 0.03 * sm(37));
  if (getStacks(38)) stats.evenTurnBonusDmg += Math.round(20 * sm(38));
  if (getStacks(40)) stats.critRate         += 0.025 * sm(40);
  if (getStacks(43)) stats.maxHp += Math.round(150  * sm(43));
  if (getStacks(44)) stats.speed +=            3.0  * sm(44);
  if (getStacks(50)) stats.evenTurnBonusDmg += Math.round(15 * sm(50));
  // B grade — flat only
  if (getStacks(51)) stats.goldPct          += 0.10  * sm(51);
  if (getStacks(52)) stats.lifestealPct     += 0.015 * sm(52);
  if (getStacks(53)) stats.chestDropPct     += 0.05  * sm(53);
  if (getStacks(55)) stats.maxHp += Math.round(300  * sm(55));
  if (getStacks(57)) stats.defPenetrationPct += 0.05 * sm(57);
  if (getStacks(58)) stats.dmgReductionPct = Math.min(0.90, stats.dmgReductionPct + 0.05 * sm(58));
  if (getStacks(59)) {
    stats.chestDropPct      += 0.04 * sm(59);
    stats.highRareDropBonus += 0.05 * sm(59);
  }
  if (getStacks(61)) stats.evenTurnBonusDmg += Math.round(80 * sm(61));
  if (getStacks(62)) stats.goldPct          += 0.15  * sm(62);
  if (getStacks(64)) stats.critDmgMult       += 0.12 * sm(64);
  if (getStacks(65)) stats.dmgReductionPct = Math.min(0.90, stats.dmgReductionPct + 0.06 * sm(65));
  if (getStacks(66)) stats.critDmgMult       += 0.05 * sm(66);
  if (getStacks(67)) stats.bossAtkBonusPct   += 0.10 * sm(67);
  // A grade — flat only
  if (getStacks(71)) stats.goldPct           += 0.25 * sm(71);
  if (getStacks(72)) {
    stats.critRate    += 0.05 * sm(72);
    stats.critDmgMult += 0.10 * sm(72);
  }
  if (getStacks(73)) stats.critRate          += 0.05 * sm(73);
  if (getStacks(74)) stats.dmgReductionPct = Math.min(0.90, stats.dmgReductionPct + 0.08 * sm(74));
  if (getStacks(76)) stats.berserkMaxPct = Math.max(stats.berserkMaxPct, 0.30 * sm(76));
  if (getStacks(77)) stats.lifestealPct      += 0.03 * sm(77);
  if (getStacks(78)) stats.bossAtkBonusPct   += 0.20 * sm(78);
  if (getStacks(80)) stats.immortalHpPct     += 0.03 * sm(80);
  if (getStacks(81)) {
    stats.chestDropPct      += 0.06 * sm(81);
    stats.highRareDropBonus += 0.08 * sm(81);
  }
  if (getStacks(82)) {
    stats.dmgReductionPct = Math.min(0.90, stats.dmgReductionPct + 0.06 * sm(82));
    stats.maxHp += Math.round(200 * sm(82));
  }
  if (getStacks(83)) {
    stats.hasPhoenix = true;
    stats.phoenixRevivalPct = Math.max(stats.phoenixRevivalPct, 0.20 + (getStacks(83) - 1) * 0.05);
  }
  if (getStacks(84)) stats.maxHp += Math.round(200 * sm(84)); // def% applied in pass 2
  if (getStacks(85)) stats.lifestealPct      += 0.025 * sm(85);
  // S grade — flat only
  if (getStacks(86)) stats.lifestealPct      += 0.05 * sm(86);
  if (getStacks(87)) stats.goldPct           += 0.30 * sm(87);
  if (getStacks(89)) {
    stats.hasPhoenix = true;
    stats.phoenixRevivalPct = Math.max(stats.phoenixRevivalPct, 0.50 + (getStacks(89) - 1) * 0.10);
    stats.immortalHpPct += 0.02 * sm(89);
  }
  if (getStacks(90)) stats.defPenetrationPct += 0.15 * sm(90); // atk% applied in pass 2
  if (getStacks(92)) {
    stats.highRareDropBonus += 0.30 * sm(92);
    stats.chestDropPct      += 0.08 * sm(92);
  }
  if (getStacks(93)) stats.maxHp += Math.round(500 * sm(93)); // def% applied in pass 2
  // SS grade — flat only
  if (getStacks(95)) stats.defPenetrationPct += 0.15 * sm(95);
  if (getStacks(96)) {
    stats.chestDropPct      += 0.10 * sm(96);
    stats.highRareDropBonus += 0.50 * sm(96);
  }
  // SSS grade — flat only
  if (getStacks(99)) {
    stats.critRate += 0.10 * sm(99);
    stats.critDmgMult += 0.30 * sm(99);
    stats.dmgReductionPct = Math.min(0.90, stats.dmgReductionPct + 0.10 * sm(99));
  }

  // ── 装備ボーナス（加算） ──────────────────────────────────────────────
  const slots = Object.values(equipped).filter(Boolean) as EquipmentItem[];
  for (const item of slots) {
    const refineMult = calcRefineMultiplier(item.refineLevel);
    if (item.slot === 'Weapon') {
      stats.atk += Math.round(item.baseAtk * refineMult);
    } else if (item.slot === 'Necklace' || item.slot === 'Ring') {
      const hp = item.baseHp ?? 0;
      if (hp > 0) {
        stats.maxHp += Math.round(hp * refineMult);
      } else {
        stats.def += Math.round(item.baseDef * refineMult);
      }
    } else {
      stats.def += Math.round(item.baseDef * refineMult);
    }
  }

  // ── 訓練所強化（%乗算、装備後・アーティファクト%前）──────────────────────
  if (upgrades.strengthLevel  > 0)
    stats.atk   = Math.round(stats.atk   * (1 + upgrades.strengthLevel  * 0.02));
  if (upgrades.fortitudeLevel > 0) {
    stats.def   = Math.round(stats.def   * (1 + upgrades.fortitudeLevel * 0.015));
    stats.maxHp = Math.round(stats.maxHp * (1 + upgrades.fortitudeLevel * 0.015));
  }

  // ── Pass 2: アーティファクト乗算ボーナス（装備後・プレフィックス前）────
  // C grade — % multipliers
  if (getStacks(27)) stats.atk = Math.round(stats.atk * (1 + 0.05 * sm(27)));
  if (getStacks(29)) stats.def = Math.round(stats.def * (1 + 0.05 * sm(29)));
  if (getStacks(30)) stats.atk = Math.round(stats.atk * (1 + 0.06 * sm(30)));
  if (getStacks(31)) stats.speed *= (1 + 0.05 * sm(31));
  if (getStacks(39)) stats.def = Math.round(stats.def * (1 + 0.04 * sm(39)));
  if (getStacks(41)) stats.atk = Math.round(stats.atk * (1 + 0.06 * sm(41)));
  if (getStacks(42)) stats.def = Math.round(stats.def * (1 + 0.06 * sm(42)));
  // B grade — % multipliers
  if (getStacks(56)) stats.atk = Math.round(stats.atk * (1 + 0.08 * sm(56)));
  if (getStacks(60)) stats.atk = Math.round(stats.atk * (1 + 0.10 * sm(60)));
  if (getStacks(63)) stats.def = Math.round(stats.def * (1 + 0.08 * sm(63)));
  if (getStacks(69)) stats.maxHp = Math.round(stats.maxHp * (1 + 0.05 * sm(69)));
  // A grade — % multipliers
  if (getStacks(79)) stats.atk = Math.round(stats.atk * (1 + 0.15 * sm(79)));
  if (getStacks(84)) stats.def = Math.round(stats.def * (1 + 0.10 * sm(84)));
  // S grade — % multipliers
  if (getStacks(88)) stats.speed *= (1 + 0.12 * sm(88));
  if (getStacks(90)) stats.atk = Math.round(stats.atk * (1 + 0.10 * sm(90)));
  if (getStacks(93)) stats.def = Math.round(stats.def * (1 + 0.15 * sm(93)));
  // SS grade — % multipliers
  if (getStacks(97)) {
    stats.atk = Math.round(stats.atk * (1 + 0.10 * sm(97)));
    stats.def = Math.round(stats.def * (1 + 0.10 * sm(97)));
    stats.speed *= (1 + 0.08 * sm(97));
  }
  // SSS grade — % multipliers
  if (getStacks(100)) {
    const b = 0.25 * sm(100);
    stats.atk   = Math.round(stats.atk   * (1 + b));
    stats.def   = Math.round(stats.def   * (1 + b));
    stats.speed *= (1 + b);
    stats.maxHp = Math.round(stats.maxHp * (1 + b));
  }

  // ── プレフィックス効果 ────────────────────────────────────────────────
  for (const item of slots) {
    if (item.prefixId) {
      const prefix = PREFIX_DATA.find(p => p.id === item.prefixId);
      if (prefix) applyPrefixEffect(stats, prefix.effect, item);
    }
  }

  stats.critRate = Math.min(0.75, stats.critRate);
  stats.speed = Math.max(1, stats.speed);

  return stats;
}
