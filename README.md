# SKYBREAK / スカイブレイク

敵の攻撃をかわしながら、標高82.5mの山頂を目指す一人用の3D登山FPSです。森の小径で体力を回復したり、天空の岩塔で攻撃力を上げたりしながら、45か所の足場を自由につなげて登れます。

## 遊び方

1. [オフライン版をダウンロード](https://github.com/suuuuuu1/fpsGame/raw/refs/heads/main/Skybreak.zip)して展開します。
2. `Skybreak.html` をWebGL 2対応のブラウザで開き、「登山開始」を選びます。

ゲーム本体、効果音、フォントはHTMLに同梱しています。リポジトリを取得した場合は、ルートの `index.html` からも遊べます。

| 操作 | キー |
| --- | --- |
| 移動・視点 | WASD・マウス |
| 射撃・リロード | 左クリック長押し・R |
| 壁登り | 壁に近づいて Space 長押し |
| 二段ジャンプ | ジャンプ後、空中でもう一度 Space |
| 風の鉤 | 水色の輪に照準を合わせて E または右クリック |
| 回避・衝撃波 | Shift・Q |
| 登山マップ・一時停止 | M・P または Esc |

## 開発

`src/game.js` にゲームロジックと3D描画、`src/ui.html` に画面とスタイル、`src/sounds.mp3` に効果音を収録しています。Node.js と npm でHTMLをビルドし、Python 3 の標準ライブラリで配布用ZIPを作成します。

```sh
npm ci
npm run build
python3 scripts/package.py
```

ローカルでブラウザ保存機能を確認する場合は、リポジトリのルートで次のコマンドを実行します。

```sh
python3 -m http.server 3000 --bind 127.0.0.1
```

- [ゲーム本体](http://localhost:3000/)
- [ブラウザにオフライン版を保存・更新](http://localhost:3000/offline/index.html)した後は、同じブラウザで [保存済みゲーム](http://localhost:3000/offline/) を開けます。Service Worker の利用には localhost または HTTPS が必要です。
- [HTMLファイルの保存](http://localhost:3000/save.html)

## クレジット

- [Three.js](https://threejs.org/)（MIT）
- Russo One、Barlow Condensed（SIL Open Font License 1.1）
- [CC0](https://creativecommons.org/publicdomain/zero/1.0/) 音源を編集して使用しています。[Kenney の Sci-Fi Sounds](https://opengameart.org/content/sci-fi-sounds) と [Interface Sounds](https://opengameart.org/content/interface-sounds)、[GboxMikeFozzy の Footsteps](https://opengameart.org/content/footsteps-0)、[wipics の Winter Wind](https://opengameart.org/content/winter-wind)、[artisticdude の RPG Sound Pack](https://opengameart.org/content/rpg-sound-pack)

Three.js とフォントのライセンス全文は配布用HTMLに収録しています。
