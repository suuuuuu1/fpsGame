# SKYBREAK / スカイブレイク

敵の攻撃をかわしながら、高低差99mの山を登る一人用の3D登山FPSです。横幅は最大128m。5つの登山ルートにある123か所の足場を、11本の山道や吊り橋、グラップルで行き来できます。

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
| 風の鉤 | 23m以内の壁・足場・輪を狙って E または右クリック |
| 壁につかまったら | Space 長押しで登る・Shift で壁を蹴る |
| 回避・衝撃波 | Shift・Q |
| 登山マップ・一時停止 | M・P または Esc |

## 谷を渡るコツ

- 広場から正面の3ルートに加え、西の「滝の回廊」と東の「雷晶の環」に進めます。外周へ向かうときは、広場の左右にある矢印を目印にしてください。
- Mで地図を開き、足場を選ぶと、ゲーム画面の上部に方角と距離が表示されます。もう一度同じ足場を選ぶと解除できます。
- 地図上の茶色の線は、歩いて渡れる山道です。麓では、広場の左前にある赤白の杭が目印です。稜線をつなぐ道は、途中でいったん下ってから登り返します。
- 中央尾根の中盤以降には5〜5.5mの下りと、最大11.5mの急登があります。下の足場に飛び降りるか、縁から下の輪を狙ってください。登り返すときは金色の輪や岩壁の上端を狙います。
- 中央尾根には4つの谷があります。対岸が遠ければ崖の縁に近づき、照準の横に距離が表示されたらグラップルを使いましょう。
- 崖の上端を狙うとそのまま乗り越えます。低い場所ではスタミナが続く間だけ壁につかまれます。壁を蹴ったあとに二段ジャンプや次のグラップルを使うこともできます。
- 金色の輪では鉤の待ち時間がなくなります。着地直前に別の輪を狙ってもう一度使うと、そのまま空中で方向転換できます。
- 上に進むと足場や吊り橋が細くなります。オレンジ色の「!」が付いた薄氷は、乗ってから中盤は4.6秒、終盤は3.6秒で崩れ、3秒後に戻ります。

## 下山と復帰

- いったん登った後でも、下の足場へ飛び降りたり、鉤で前の区間に戻ったりできます。着地によるダメージはありません。足場を外して谷に落ちると、HPを保ったまま最後の安全な足場に復帰します。
- 下山しても最高到達点と攻略状況が残ります。未クリアの広場から前の区間に戻ると戦闘は一時停止します。広場に戻ると、残っている敵との戦いが続きます。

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
