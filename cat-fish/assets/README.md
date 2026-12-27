# 自定义贴图目录（assets/）

把你想替换的透明背景图片（PNG / WebP / SVG）放进这个目录，然后在 [`js/assets.js`](../js/assets.js) 里填写对应的相对路径，刷新页面就会自动生效。

- 留空为 `null` 的项目会继续使用默认手绘 Canvas 美术，**不会发起请求**（控制台零 404）。
- 如果某张图片路径写错或加载失败，游戏也会自动退回默认美术，不会卡死。
- 若使用 PWA 离线缓存，添加新图片后记得把路径也加入 `sw.js` 的 `ASSETS` 并把 `VERSION` 加一。

## 推荐尺寸与朝向

| 槽位 | `js/assets.js` 配置项 | 建议尺寸 | 说明 |
| --- | --- | --- | --- |
| 猫头（通用） | `cat.head` | 128×128 正方形透明 | 默认正面不旋转；若画成朝右，可设 `cat.headRotate: true` |
| 撞晕表情 | `cat.headDead` | 128×128 | 可选，留空则复用 `cat.head` |
| 身体单节 | `cat.body` | 64×64 正方形透明 | 填写后会沿着平滑身体路径按节绘制；可设 `cat.bodyRotate: true` |
| 尾巴 | `cat.tail` | 64×64 正方形透明 | 可选，留空则复用 `cat.body` |
| 分皮肤覆盖 | `cat.skins.starcat` / `dragoncat` | 同上 | 当前已内置 `starcat`（星芒猫猫）与 `dragoncat`（白龙猫猫）两套切片贴图 |
| 翅膀（可选） | `cat.wing` / `cat.skins.*.wing` | 128×128 透明 | 画在肩膀两侧并轻轻扇动（`dragoncat` 已配置 `assets/dragoncat-wing.png`） |
| 普通鱼 | `fish.normal` | 96×64 透明 | 默认鱼头朝右，游戏会自动镜像并轻轻起伏 |
| 金鱼 | `fish.gold` | 96×64 透明 | 同上 |
| 彩虹鱼 | `fish.rainbow` | 96×64 透明 | 同上 |
| 河豚 | `fish.puffer` | 96×96 透明 | 同上 |
| 道具 | `powerUps.catnip` / `yarn` / `can` | 64×64 透明 | 画在发光圆环中间 |

可在 `scale` 里微调各类贴图大小（默认 `1.0`）。
