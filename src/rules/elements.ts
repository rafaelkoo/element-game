// 元素數據（真實數字）。呢個檔同 chem.ts / game.ts 唔掂畫面，之後可以照搬去 Unity（C#）。

export type ElementId = 'Fe' | 'Br' | 'Cl' | 'Na';

export interface ElementData {
  id: ElementId;
  nameZh: string;
  /** 離子電荷：正數 = 想送走幾粒電子，負數 = 想攞幾粒電子 */
  charge: number;
  /** 熔點 °C */
  melt: number;
  /** 沸點 °C */
  boil: number;
  /** 武器基礎傷害倍數 */
  power: number;
  color: string;
  /** 液體 / 熔化時嘅顏色（冇就用 color） */
  hotColor?: string;
}

export const ELEMENTS: Record<ElementId, ElementData> = {
  Fe: { id: 'Fe', nameZh: '鐵', charge: 3, melt: 1538, boil: 2862, power: 1.2, color: '#8a8f98', hotColor: '#ff7a1a' },
  Br: { id: 'Br', nameZh: '溴', charge: -1, melt: -7.2, boil: 58.8, power: 1.0, color: '#a5372a' },
  Cl: { id: 'Cl', nameZh: '氯', charge: -1, melt: -101.5, boil: -34.0, power: 0.9, color: '#b8d43a' },
  Na: { id: 'Na', nameZh: '鈉', charge: 1, melt: 97.8, boil: 883, power: 1.0, color: '#d9dde0' },
};
