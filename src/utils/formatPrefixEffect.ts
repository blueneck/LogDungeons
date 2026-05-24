type EffectObj = { type: string; value?: number; value2?: number; effects?: EffectObj[] };

function pct(v: number): string {
  const sign = v >= 0 ? '+' : '';
  return `${sign}${Math.round(v * 100)}%`;
}

function formatSingle(e: EffectObj): string {
  const v = e.value ?? 0;
  switch (e.type) {
    case 'hp_flat':           return `HP ${v > 0 ? '+' : ''}${v}`;
    case 'hp_pct':            return `最大HP ${pct(v)}`;
    case 'atk_pct':           return `ATK ${pct(v)}`;
    case 'def_pct':           return `DEF ${pct(v)}`;
    case 'spd_pct':           return `SPD ${pct(v)}`;
    case 'crit_rate':         return `クリット率 ${pct(v)}`;
    case 'crit_dmg':          return `クリットダメ ${pct(v)}`;
    case 'lifesteal_pct':     return `ライフスティール ${pct(v)}`;
    case 'gold_pct':          return `ゴールド獲得 ${pct(v)}`;
    case 'def_penetration_pct': return `防御貫通 ${pct(v)}`;
    case 'all_stats_pct':     return `全ステータス ${pct(v)}`;
    case 'hp_regen_pct_per_turn': return `毎ターン HP ${pct(v)} 自動回復`;
    case 'phoenix_revival':   return `戦闘不能時 HP ${pct(v)} で1回復活`;
    case 'berserk_atk_scaling': return `HP低下でATK増加 (最大 ${pct(v)})`;
    case 'fixed_dmg_even_turn': return `偶数ターン 固定 ${v} ダメージ追加`;
    case 'boss_dmg_pct':      return `ボスへのダメージ ${pct(v)}`;
    case 'thunder_slow':      return `攻撃時 ${pct(v)} でスロウ付与`;
    case 'sell_price_pct':    return `売却価格 ${pct(v)}`;
    case 'chest_drop_pct':    return `宝箱出現率 ${pct(v)}`;
    case 'high_rare_drop_bonus': return `レアドロップ率 ${pct(v)}`;
    case 'mirage_bundle':     return `DEF ${pct(v)} / 被ダメ ${pct(-(e.value2 ?? 0))} 軽減`;
    case 'transcendent':      return `全ステータス ${pct(v)} / 全耐性 ${pct(v)}`;
    default:                  return e.type;
  }
}

export function formatPrefixEffect(effect: EffectObj): string {
  if (effect.type === 'multi' && effect.effects) {
    return effect.effects.map(formatSingle).join(' / ');
  }
  return formatSingle(effect);
}
