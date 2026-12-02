# 元素失落（暫名）

世界上有啲地方突然冇咗某個元素，因為嗰個元素變咗怪物。玩家要用真嘅化學邏輯打敗佢，令元素返嚟、地區復原。

- 設計文件：[docs/game-concept.md](docs/game-concept.md)
- 狀態：Beta 0（網頁版）。之後打算用 Unity 做成 app

## 開發

```bash
npm install
npm run dev     # 本機試玩
npm run build   # 出 dist/index.html（單一檔案）
npm run sim     # 機械人平衡測試
```

## 結構

- `src/rules/`：遊戲規則（元素數據、溫度 → 形態、化學式、狀態更新）。唔掂畫面，之後可以搬去 Unity（C#）
- `src/render.ts`：Canvas 畫面
- `src/main.ts`：操作、按鈕、說明同結果畫面
- `tools/sim.ts`：機械人測試唔同打法
