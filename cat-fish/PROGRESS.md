# 猫猫吃鱼 · 执行进度（PROGRESS）

最后更新：2026-12-27

状态记号：`[x]` 已完成并有证据；`[~]` 有实现/部分验证但未达到原验收的全部字面要求，原因写在条目里；`[ ]` 未做，原因同上。

> 最终口径：**T1–T14、T16 已完成；T15 功能完成（未跑 Lighthouse，保留 `[~]`）。** T14 已在本轮用本地桌面 Edge 的纯 CDP 触控模拟补完竖屏、横屏、小屏、滑动紧接暂停、弹窗、结算与离线 PWA 验证（共 28/28 通过）；尚未在真实手机设备上人工试玩，未做人工长时键鼠试玩、2 万节实际帧率测量和 Lighthouse 跑分，下面均已如实记录。

## 1. T1–T16 清单

### M1：能玩的方块版

- [x] **T1 项目骨架**：最终结构为 `index.html`、`style.css`、`README.md`、`PROGRESS.md`、`manifest.json`、`sw.js`、`js/` 九个模块、`icons/` 四个图标、`tests/logic.test.js`。早期试验版 `core.js`、`game.js`、`tests/core.test.js`、`tools/build-render.mjs` 已删除，不随项目发布。全部脚本普通 `<script>` 顺序加载，无 npm / bundler / ES module。
- [x] **T2 config.js + body.js**：`CELL=24`、`MAX_SEGMENTS=5000`、`FISH_COUNT=12`、四种鱼和三种道具的权重/数值按计划落表。`Occupancy` 带计数，`Body` 为头尾双端队列并同步占用表；插入 1000 删 500 等测试通过。
- [x] **T3 无边界逻辑**：`createGame(opts)`、`queueDir(game, name)`、`step(game)` 已实现并经 `CatFishCore` 导出。初始 3 节在 `(0,0)` 向左、头朝右；禁止反向、队列最多 2；自撞排除即将移走的尾巴但考虑长身体/满 5000；吃鱼与自撞同一步以撞为先。对应单测通过。
- [x] **T4 render.js + input.js + main.js**：固定步长循环（累计时间上限防止跳帧）、键盘映射、`preventDefault`、菜单/暂停/死亡/结束界面全部接通并在真实 Edge 桌面跑通。

### M2：无限长

- [x] **T5 world.js 鱼的刷新**：`refillFish` / `pickFishType` / `fmt` 等纯逻辑在 `world.js`；池中保持 12 条、避开身体、超距回收与补齐、`fmt(12345)='1.2万'` 等测试通过。
- [x] **T6 镜头跟随 + 只画屏幕内**：`render.js` 处理设备像素比、铺满窗口、平滑镜头，背景/身体只画可见格；HUD、提示和动效在独立渲染循环层。**偏差**：没有写示例要求的 `window.game`；浏览器控制台调试入口为 `CatFishApp.instance.state.core`（完整运行状态在 `CatFishApp.instance.state`）。
- [x] **T7 生产级长链性能测试**：固定随机数螺旋走 30000 步，设大 `grow`；清理后最终复跑实测 **113.3 ms**（前次 114.0 ms，均远低于 2 s 要求），结束时 `length=20471`、`body.size=5000`（受 `MAX_SEGMENTS` 限制）。这是逻辑层耗时，不等同于真实显示器上的 FPS。

### M3：更好玩

- [x] **T8 速度曲线 + 多种鱼**：`tickMs=max(minTick, baseTick - log2(length)*decay)` 的难度曲线及测试通过；鱼权重 75/15/3/7，用固定 rng 抽 2 万次验证比例；河豚 -3、最低 3；彩虹 +50 等测试通过。
- [x] **T9 道具与休闲模式**：
  - 道具作为特殊鱼生成，**生成概率 4%**，最多同时 2 个；猫薄荷 40 步加速 ×1.5、毛线球 40 步减速 ×0.6、无敌罐头 30 步可穿身；同类效果上限 200 步，实际 tick 夹在 40–450 ms。4% 边界、权重、倒计时、无敌结束时仍重叠则自动延长至离开，全部单测覆盖。
  - `createGame({casual:true})`、`applyCasualPenalty`、`setCasual(game,on)` 在 `js/logic.js`；撞自己时 `alive` 保持 true、长度减半（最低 3）、清待增长、无敌 `ceil(2000/tickMs)` 步。测试与真实浏览器流程均通过。
  - 设置面板增加休闲开关；游戏暂停后可改且 `core.casual` 同步、写入 `localStorage`。休闲成绩正常计入最高长度/本地排行榜，未加单独休闲标记（简单设计）。

### M4：完善与发布

- [x] **T13 状态机 + 界面**：`menu | playing | paused | over` 用 `body.dataset.state` 与 `.overlay.is-open` 切换，真实浏览器覆盖开始、暂停、继续、设置、死亡、再来一局、回主页、后台自动暂停、刷新恢复；console 零错误。界面采用 HTML 叠加层（计划允许「canvas 或简单 HTML 叠加层，二选一」）；游戏场景和猫/鱼绘制仍由 Canvas 完成。
- [x] **T14 手机触屏**：已通过本地桌面 Edge（headless）纯 CDP 触控模拟补完验收（两套临时脚本共 **28 / 28 通过**，零控制台错误/页面异常，临时脚本未进入项目）：390×844 竖屏菜单无溢出且主标题/开始按钮可见；方向盘四向点按（目标 48×48px ≥44px，在视口内）与触屏四向滑动均能正常转向；`#game` 与 `#dpad` 设置 `touch-action: none` 且无页面滚动；连续 5 轮「滑动后 0ms 紧接点击暂停按钮」5/5 正常进入 `paused`（确认此前 Playwright `.tap()` 混用 CDP 触控未收到 `click` 属测试驱动伪影而非产品 bug）；暂停内打开设置、切换休闲开关、关闭弹窗与继续游戏正常；玩法说明、排行榜弹窗与结算卡片无横向溢出；844×390 与 667×375 横屏菜单一屏无溢出、方向盘不与顶栏重叠、设置弹窗标题未裁切且可滚动；360×640 小屏菜单无溢出；390×844 手机环境下 Service Worker 激活且断网离线刷新后仍可加载菜单并开始游戏。**边界与建议**：未在真机手机上实测；另见审核意见，手机窄屏下顶栏 `.icon-btn`（`max-width: 700px` 为 40px、`max-width: 380px` 为 37px）与弹窗关闭按钮（38px）略低于 44px 触控建议值。
- [~] **T15 PWA（功能完成，未跑 Lighthouse）**：`manifest.json`、`sw.js`、`icons/`（180、192、512、maskable-512）已加；本地 HTTP 实测 manifest 200、图标 200、SW 安装激活并预缓存 17 个条目、断网刷新能从缓存启动菜单并继续游戏。**没有 Lighthouse 报告**：环境未装 Lighthouse 且不引入新依赖；改用本机 Edge 的 DevTools 安装性诊断，在临时非无痕配置中 `Page.getInstallabilityErrors` 返回 `[]`、`Page.getAppManifest().errors` 为 `[]`，但这不是 Lighthouse 跑分。状态保留 `[~]` 以符合计划原来的验收措辞。
- [x] **T16 收尾**：`README.md` 已写运行方式、操作、规则、PWA、部署与测试方法；本文件列全 T1–T16 与 §7.1 核对；最后复跑规则测试 31/31、`node --check` 全部通过、桌面+PWA 端到端 24 项通过。

## 2. 两轮审核意见的整改对照

| 意见 | 最终处理 |
| --- | --- |
| 一次做太多、验收分步 | 已把可独立验收的逻辑整理为无依赖单测，并在真实桌面浏览器按菜单、设置、开始、暂停、休闲、死亡、排行、刷新、PWA 分段验证；如实保留未完成项 |
| 加了 npm 依赖/缓存锁文件 | 最终项目无 `package.json`、`package-lock.json`、`node_modules`、`.npm-cache`；运行不需要任何第三方包。收尾时的 Edge 自动化工具只临时放在项目外并已删除 |
| 没有 `PROGRESS.md` | 本文件，T1–T16 全列与已知问题 |
| 缺休闲模式（T9，设置开关） | 核心逻辑 `createGame`/`step`/`applyCasualPenalty`/`setCasual` + 单测 + 设置开关 + 游戏暂停菜单设置 + 存储；真实浏览器验到 11→5 与无敌 19 步 |
| js/ 应拆九个文件，旧版只有两个大文件 | 最终 `js/` 正好九个计划模块；旧 `core.js`/`game.js` 已移除，`index.html` 按依赖顺序加载 |
| 路径 d:\AI\cat-fish | 项目放在当前工作区 `D:\大肥鱼工作区\cat-fish`，这是环境给定的工作目录 |
| 应有 `createGame` / `step` 接口 | `js/logic.js` 导出 `createGame`、`queueDir`、`step`、`drainEvents`、`setCasual`、`applyCasualPenalty` 等；Node 测试直接调用 |
| 24px / 5000 节 / 4% 概率 | `CELL=24`；实际身体/绘制上限 `MAX_SEGMENTS=5000`（数值长度可继续增长）；道具生成概率 `POWER_CHANCE=0.04`；均有测试 |

## 3. 验证证据

### 3.1 逻辑、语法（可复现）

```text
> node tests\logic.test.js
· T7 实测：30000 步 113.3 ms，length=20471，body.size=5000（另一次 114.0 ms）
全部通过：31 / 31，失败 0
> node --check ...（js/ 九个脚本 + sw.js）
全部退出码 0
```

测试文件自身无依赖，直接 `node tests/logic.test.js`。覆盖静态数值、Body/Occupancy、方向队列/急转、自撞与尾巴例外、吃鱼/碰撞优先级、fmt、鱼刷新与回收、30k 步性能、速度公式、道具概率/效果、休闲模式等。随机测试使用固定随机数发生源。

### 3.2 真实浏览器端到端（收尾实跑，24 项全过）

- 桌面 1280×800、Microsoft Edge headless、`file://` 直开：九个脚本与主菜单插画加载；设置六项（难度/皮肤/声音/音量/网格/休闲）即时生效并持久化；play 状态应用所选难度和皮肤。
- 输入与状态：开始、同 tick 快速连按 ↑ 再 ← 安全急转、W 映射、P 暂停冻结步数、继续恢复、暂停菜单打开设置、Esc 只关设置保持暂停。
- 休闲模式：撞自己后仍 playing/alive、长度 11→5、size=5、invincible 剩余 19 步、提示特效、HUD=5、未结束未记分；局内切开关同步到 `core.casual` 并持久化。
- 结束与数据：结算显示长度/得分/吃鱼统计/新纪录；最高值和本地榜保存；再来一局重置并开始；返回主页保留最高；刷新后设置/最高/榜恢复；清空需第二次点击确认，清空后列表空、按钮禁用、best=0。
- 帮助含 4% 道具与休闲说明；菜单 Enter 开始；合成 `visibilitychange` 自动暂停且 350 ms 内步数不变，回来由玩家继续；全程 console/pageerror/requestfailed 为空。
- HTTP + PWA：manifest 名称/display/3 图标有效，图标返回 200；SW activated，`catfish-v1.0.0` 预缓存 17 项，controller 为 true；PWA 环境开始游戏成功；`context.setOffline(true)` 后 reload，菜单仍由 SW 从缓存启动，断网下开始游戏步数继续增长，离线阶段零 pageerror。HTTP online 阶段零错误。
- 额外安装性诊断：临时 Edge 非无痕配置、本地 HTTP，`Page.getInstallabilityErrors=[]`、manifest `errors=[]`、`primaryIcon` 可由 Edge取得。

**测试边界**：以上 24 项只含桌面和 PWA，不含手机端；自动化工具是收尾临时安装，不进项目产物。

### 3.3 未执行 / 不能声称的验证

- Lighthouse：未运行，因此没有 PWA/Lighthouse 分数、没有「Lighthouse 显示可安装」的原始证据，只有上述 Edge CDP 安装性诊断替代。
- 真人手动试玩：未做；由真实浏览器自动化流程替代。没有人工感受键盘长按手感、长时间游玩或 UI 动效偏好。
- 2 万节实际渲染帧率/Performance 面板：未测；只有逻辑层 30k 步约 113–114 ms 的测试结果。渲染器只画视口内身体/网格，但未量化 FPS。
- T14 手机端（真机）：已完成 Edge headless 纯 CDP 触控模拟 28/28 验证（见上），尚未在真实手机硬件上人工试玩。

## 4. 指南 §7.1 必测场景核对

- [x] **快速连按两个方向不自杀**：单测「连续两步 up→left 合法且存活」；Edge 真实键盘同一 tick 内 ↑ 再 ← 后仍 playing，方向为左上合法推进。
- [ ] **按住方向键不加速/不出错**：未做真人物理键盘长按。逻辑层 `queueDir` 忽略同向/反向且待转队列最多 2，浏览器 keydown 仅排队转向不直接改 tick；但未实测 OS 重复 keydown 连续到达的完整表现，按要求记录为未手动验证。
- [x] **头进入尾巴刚离开的格不判死**：单测尾巴例外；还补测长身体/满 5000 时尾巴不会让位则死亡。
- [x] **吃鱼同一步撞身体以撞为先**：单测确认不进食、不得分、不获得道具、触发死亡。
- [x] **切标签页回来不瞬移**：真实浏览器派发 `visibilitychange` hidden 后自动 paused，350 ms 内步数冻结；恢复 visible 后仍需点继续，继续后正常推进。未真的等 10 秒人工观察，但暂停分支在步进/循环之前。
- [ ] **长度 2 万以上帧率仍流畅**：已完成逻辑层 30k 步约 113–114 ms、length=20471/body.size=5000；未在真实屏幕长度 2 万时用 F12 Performance 看 FPS，不能据逻辑耗时宣称帧率。
- [x] **河豚缩短不低于 3**：单测河豚 -3 最低 3；在长度 3 时不小于 3。
- [x] **无敌结束时与身体重叠的处理**：单测确认自动延长 1 步保护，直到离开身体才正常解除。
- [x] **手机竖屏/横屏都能玩**：Edge headless 纯 CDP 触控模拟已覆盖 390×844 竖屏、360×640 小屏、844×390 与 667×375 横屏，方向盘/滑动四向、滑动紧接暂停（5/5）、设置/帮助/排行/结算弹窗及离线 PWA 刷新共 28/28 通过（未做真机实测）。

## 5. 与参考实现的偏差及已知问题

1. **真机手机未实测**：T14 已通过 Edge headless 纯 CDP 触控模拟 28/28（含 390×844 / 360×640 / 844×390 / 667×375 与离线 PWA），但尚未在真实 iOS/Android 手机上人工试玩；另手机窄屏下顶栏 `.icon-btn`（40px/37px）与 `.modal-close`（38px）略小于 44px。
2. **PWA 验收措辞**：功能实测与 Edge 安装性诊断通过，Lighthouse 未跑；不声称 Lighthouse 分数或 PWA 100 分。
3. **美术/音频实现方式**：为保持无外部依赖，猫、鱼、池塘和菜单插画由 Canvas 路径程序化绘制（三种猫皮肤），音效由 Web Audio 合成；因此计划 T10/T11 中「外部图片/音频加载失败时退回方块/静默」的文件加载路径没有实际外部文件可失败。无资源文件的正常路径已实测零错误，音频不可用时也做了静默防护。
4. **调试入口**：用 `CatFishApp.instance.state.core` 代替 `window.game`。
5. **布局及文案小差异**：标题品牌、UI 卡片、设置新增皮肤/音量等属于计划外的体验增强；规则数值与计划固定项一致。帮助文字把 4% 描述为池塘出现道具的机会，代码实际是道具鱼生成时按 0.04 概率；单测覆盖了实际边界。
6. **休闲成绩不单独标记**：休闲模式会记最高与排行榜，列表只显示难度/分数/时间；没有按模式分榜。
7. **PWA 缓存更新**：改动静态文件后需递增 `sw.js` 的 `VERSION` 才能在已有安装上清旧缓存；当前版本已递增至 `v1.1.0`（预缓存 18 项，含新增 `js/assets.js`），并修复了 `navigate` 与静态分支 `cache.put` 未完整挂入 `event.waitUntil` 的竞态。
8. **此前 Playwright + CDP 混合触控现象已复核**：改用纯 CDP `Input.dispatchTouchEvent` 连续 5 轮「滑动后 0ms 紧接点击暂停按钮」均完整触发 `pointerdown`/`touchstart`/`pointerup`/`touchend`/`mousedown`/`mouseup`/`click` 并进入 `paused`（5/5 通过），确认先前现象属混合触控驱动伪影。

## 6. 最终目录与依赖核对

- 成品目录 `D:\大肥鱼工作区\cat-fish`：`index.html`、`style.css`、`manifest.json`、`sw.js`、`README.md`、`PROGRESS.md`、`icons/`（4 png）、`js/`（9 js）、`tests/logic.test.js`。
- 没有 `package.json`、lock 文件、`node_modules` 或 npm 缓存进入交付目录；没有在线服务或后台依赖。
- 本地验证用的 `.catfish-test`（含临时 Playwright Core、Edge 临时配置、截图与脚本）和 `.npm-cache` 均在工作区根目录，**已移除**，不属于游戏。
