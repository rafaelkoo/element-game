import { ELEMENTS, ElementId } from './elements';

export type Phase = 'solid' | 'liquid' | 'gas';

export const PHASE_ZH: Record<Phase, string> = { solid: '固體', liquid: '液體', gas: '氣體' };
export const PHASE_SHORT: Record<Phase, string> = { solid: '固', liquid: '液', gas: '氣' };
export const PHASE_WEAPON: Record<Phase, string> = { solid: '近戰', liquid: '中距離', gas: '範圍' };

/** 某元素喺某溫度係咩形態 */
export function phaseAt(el: ElementId, tempC: number): Phase {
  const e = ELEMENTS[el];
  if (tempC < e.melt) return 'solid';
  if (tempC < e.boil) return 'liquid';
  return 'gas';
}

/** 一個想送電子、一個想攞電子，先會結合 */
export function canBond(a: ElementId, b: ElementId): boolean {
  return ELEMENTS[a].charge * ELEMENTS[b].charge < 0;
}

const SUB = '₀₁₂₃₄₅₆₇₈₉';
const sub = (n: number) => (n === 1 ? '' : String(n).split('').map((d) => SUB[+d]).join(''));
const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

/** 化學式：正離子行先，數量用最小公倍數計（例如 Na + Cl → NaCl、Fe + Cl → FeCl₃） */
export function formula(a: ElementId, b: ElementId): string {
  const [pos, neg] = ELEMENTS[a].charge > 0 ? [a, b] : [b, a];
  const cp = Math.abs(ELEMENTS[pos].charge);
  const cn = Math.abs(ELEMENTS[neg].charge);
  const l = (cp * cn) / gcd(cp, cn);
  return `${pos}${sub(l / cp)}${neg}${sub(l / cn)}`;
}

/** 武器（以化學式計）入面有冇呢個元素 */
export function containsElement(weaponFormula: string, el: ElementId): boolean {
  return new RegExp(`${el}(?![a-z])`).test(weaponFormula);
}
