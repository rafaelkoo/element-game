// 地區設定。加新地區 = 喺呢度加一個 RegionDef。
import { ElementId } from './elements';

export interface Circle { x: number; y: number; r: number }

export interface RegionDef {
  id: number;
  name: string;
  icon: string;
  temp: number; // °C
  missing: ElementId; // 冇咗嘅元素 = Boss 嘅元素
  bossName: string;
  seaY: number | null; // 有海嘅話，呢條線以上係海
  water: Circle[]; // 水氹
  lava: Circle[]; // 熔岩（玩家企入去會扣血）
  boss: { hp: number; speed: number; dash: boolean; toxic: boolean };
  minion: { hp: number; speed: number };
  story: string;
  hint: string;
}

export const REGIONS: RegionDef[] = [
  {
    id: 1, name: '海邊小鎮', icon: '🏖', temp: 20, missing: 'Na', bossName: '鈉怪',
    seaY: 200,
    water: [{ x: 150, y: 520, r: 62 }, { x: 570, y: 640, r: 70 }, { x: 260, y: 840, r: 48 }, { x: 520, y: 950, r: 40 }],
    lava: [],
    boss: { hp: 700, speed: 58, dash: true, toxic: false },
    minion: { hp: 30, speed: 92 },
    story: '小鎮入面嘅鈉（Na）突然變咗怪物。冇咗鈉，連海水都唔鹹。你要令鈉怪「穩定」落嚟，鈉先會返嚟。',
    hint: '鈉最外層得 1 粒電子，好想送走佢。用一個<b>想攞電子</b>嘅元素打佢，兩個就會結合成化合物，安定落嚟。兩個都想送電子嘅話，就<b>冇反應</b>，點打都冇用。<br>⚠️ 鈉一掂水就會爆。唔好企喺水隔籬引佢過嚟。',
  },
  {
    id: 2, name: '火山口', icon: '🌋', temp: 300, missing: 'Cl', bossName: '氯怪',
    seaY: null,
    water: [],
    lava: [{ x: 170, y: 470, r: 70 }, { x: 560, y: 600, r: 64 }, { x: 330, y: 780, r: 56 }, { x: 120, y: 980, r: 50 }, { x: 600, y: 1000, r: 46 }],
    boss: { hp: 900, speed: 54, dash: false, toxic: true },
    minion: { hp: 25, speed: 112 },
    story: '火山口嘅氯（Cl）變咗一團黃綠色毒氣怪。冇咗氯，連食鹽（NaCl）都造唔到。你上一區救返嘅鈉，而家可以用喇。',
    hint: '氯最外層差 1 粒電子就滿，好想攞 1 粒。搵一個<b>想送電子</b>嘅元素。<br>🌡 呢度 300°C：武器形態同海邊唔同，出發前睇清楚下面個表。喺熱嘅地方，冷凍道具維持時間減半。<br>☠️ 氯氣有毒：佢行過會留低毒霧，唔好企入去。熔岩都會燒傷你。',
  },
];
