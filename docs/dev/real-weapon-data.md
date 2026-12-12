# 现实武器与弹道数据（Asaka 数值参照）

> **数据用途：把游戏内数值改成现实量级；UI 显示焦耳/初速/下坠。**
>
> 本文只给现实世界对应型号与可核查数值，不写玩法/平衡建议。
> 每节末尾列来源；正文中的 `[n]` 对应本节来源编号。
> “未找到可靠来源”= 没有查到可核查的公开值，**不用估算数字填充**；确需估算的地方会明确写“估算”。

## 读法

- **空枪重**：不含弹匣、瞄具、附件。不同资料对“空枪/含空弹匣/带瞄具”定义不同，差异在备注里写明。
- **理论射速**：厂家/数据库的循环射速（cyclic）。半自动、泵动、栓动写“无循环射速”或实用射速。
- **有效射程**：按来源；尽量区分点目标/面目标。
- **枪口初速**：必须连同弹种与枪管长度一起看；同一弹种换枪管不能直接对比。
- **精度 MOA**：只填有来源的值；没有就写“未找到可靠来源”，不拿“大概 2 MOA”冒充数据。
- **100 m / 300 m 存速与落差**：优先用厂家弹道表；没有表的用 G1 标准阻力函数数值积分（自建计算器，海平面 15 °C、无风、枪口水平）。落差是**从枪口水平线起算的绝对下坠**，不含瞄具高度，也不是“归零后下坠”。

## 0. 映射总表

| 游戏 id | 新名 | 现实原型 | 选型/备注 |
|---|---|---|---|
| ar556 | **Zanta-16A 突击步枪** | M4A1 卡宾枪（AR-15 系） | 5.56×45，14.5" 管，30 发 |
| sr762 | **Zanta-STER 狙击枪** | SV-98（7.62×54R 栓动） | 选 SV-98 而非 SVD，见 §2 |
| lmg556 | **Bricker 轻机枪** | M249 SAW / FN Minimi | 5.56×45 弹链，100/200 发 |
| mk18 | Mk18 | Mk18 CQBR | 10.3" 短管 AR |
| ak762 | AK762 | AKM | 7.62×39，30 发 |
| dmr762 | DMR762 | SVD | 7.62×54R 半自动，10 发 |
| hmg50 | HMG50 | M2HB | 12.7×99 重机枪，弹链 |
| saw762 | SAW762 | M240B | 7.62×51 通用机枪，见 §3 |
| am50 | AM50 | Barrett M107 / M82A1 | 12.7×99 半自动反器材 |
| sg12 | SG12 | Remington M870 | 12 号泵动，5+1 |
| p9 | P9 | Glock 17 | 9×19，17 发 |
| p45 | P45 | M1911A1 | .45 ACP，7 发 |
| rev357 | REV357 | S&W Model 686 4" | .357 Mag，6 发，见 §6 |
| smg9 | SMG9 | MP5A3 | 9×19，30 发 |
| smg45 | SMG45 | UMP45 | .45 ACP，25 发 |
| vss9 | VSS9 | VSS Vintorez | **9×39mm，不是 9×19** |
| gl4 | GL4 | M32 MGL | 40×46mm LV，6 发转轮 |

---

## 1. 突击步枪 / 卡宾枪

| 游戏 id → 新名 | 现实原型 | 口径 | 空枪重 kg | 枪管 mm | 射速 RPM | 容量 | 初速 m/s（弹种/枪管） | 有效射程 m | 精度 MOA | 后坐/操作 | 来源 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| ar556 → **Zanta-16A** | M4A1 卡宾枪（Colt R0921FMS，AR-15 系） | 5.56×45 NATO | 2.9（2.886 空枪；Colt 表 3.4 kg 标注 empty magazine，定义不同） | 368（14.5"） | 700–950 | 30 发 STANAG | 884（M855，14.5"）；948（M855，20"） | 300–400 实战；500 点 / 600 面（M855） | 约 2（军用弹，rack-grade；无原厂 MOA 保证） | 后坐中等；导气直吹、轻、指向快；连发可控性一般 | [1][2][5][6][7] |
| mk18 | Mk18 CQBR（Close Quarters Battle Receiver） | 5.56×45 NATO | 2.72 | 262（10.3"） | 700–950 | 30 发 STANAG | 788（M855，10.3"） | 300 | 未找到可靠来源 | 后坐略高于 M4；短、室内转向快；火光/噪声大 | [3][1] |
| ak762 | AKM | 7.62×39 | 3.15 | 415 | 600–650 | 30（40/75 发 RPK 弹匣可用） | 715（M43） | 300 | 未找到可靠来源 | 后坐中偏高；长行程活塞、可靠、操控粗犷 | [4] |

**说明**

- M4A1 的 2.886 kg 是 GunSpec 的空枪数据；Colt 自己的 M4A1 数据表写 7.4 lb（3.4 kg）并注明 “empty magazine”。两者不是同一定义：本文取 2.9 kg 作为裸枪值，3.4 kg 作为厂方“含空弹匣/附件”值保留，引用时不要混用。
- M855 从 20" 管约 948 m/s，从 M4A1 的 14.5" 管约 884 m/s；这是枪管差异，不是弹种差异。
- Mk18 的 788 m/s 是 10.3" 管的实测/公开值；有效射程 300 m 来自 CQBR 规格，不代表 300 m 仍有高终点效能。

**来源**

1. [WeaponSystems: Colt M4](https://weaponsystems.net/system/244-Colt+M4) — 2.68 kg 空枪、370 mm、700–950 rpm、884 m/s、300–400 m。
2. [Colt M4A1 Carbine 产品数据表（PDF）](https://www.colt.com/wp-content/uploads/2026/04/25-COLT-2043-COLLATERAL-MLE-Smart_Sheet-RND8-Web-1.pdf) — 5.56×45、30 发、7.4 lb（3.4 kg，empty magazine）。
3. [Wikipedia: Close Quarters Battle Receiver（CQBR）](https://en.wikipedia.org/wiki/Close_Quarters_Battle_Receiver) — 2.72 kg、262 mm、700–950 rpm、788 m/s、300 m。
4. [WeaponSystems: Kalashnikov AKM](https://weaponsystems.net/system/606-Kalashnikov+AKM) — 3.15 kg、415 mm、600–650 rpm、715 m/s、300 m。
5. [Wikipedia: M4 carbine](https://en.wikipedia.org/wiki/M4_carbine) — M855 的 500 m 点目标 / 600 m 面目标。
6. [US Army: M16/M4 Accuracy Error（PDF）](https://www.usar.army.mil/Portals/98/Documents/Marksmanship/ARM_FY20-4.pdf) — rack-grade + 军用弹“sub 2 MOA”。
7. [GunSpec: M4A1 Carbine](https://gunspec.io/en/firearms/m4a1-carbine) — 2886 g 空枪、3456 g loaded。

---

## 2. 狙击步枪

| 游戏 id → 新名 | 现实原型 | 口径 | 空枪重 kg | 枪管 mm | 射速 RPM | 容量 | 初速 m/s（弹种/枪管） | 有效射程 m | 精度 MOA | 后坐/操作 | 来源 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| sr762 → **Zanta-STER** | SV-98 | 7.62×54R | 5.8（无瞄具；另有 6.5 kg 说法） | 650 | 栓动，实用 10–20 | 10 发可拆（游戏 5 发内仓，见注） | 820（7N1/7N14） | 1000 最大；600 机械瞄具 | <1（比赛弹；WeaponSystems 称 sub-MOA） | 后坐大；栓动循环慢、精度优先 | [1][2] |
| dmr762 | SVD | 7.62×54R | 4.3（含 PSO-1） | 620 | 半自动，实用约 30 | 10 发 | 830（7N1/LPS） | 600–800（最大 1000） | 2（WeaponSystems） | 后坐大；长重、半自动、依赖支撑 | [3] |

**选型说明（sr762）**

- 选 **SV-98**：sr762 是栓动、单发、低射速，SV-98 正是 7.62×54R 栓动精度路线；SVD 是半自动且已经是 dmr762，重复。
- 现实 SV-98 是 **10 发可拆弹匣**，游戏 sr762 是 5 发内仓——这一点不一致。若 5 发内仓是硬设定，更接近的是 Mosin 91/30 PU（5 发内仓、730 mm 管、约 4.0 kg、865 m/s）[4]，但它不属于现代狙击枪；本文仍按任务给 SV-98 数据，并明确这个差异。
- SV-98 重量有 5.8 kg（WeaponSystems，无瞄具）与 6.5 kg（Kalashnikov，含空弹匣、无瞄具/附件）两种口径，差别在附件/弹匣定义。

**来源**

1. [WeaponSystems: SV-98](https://old.weaponsystems.net/weaponsystem/AA05%20-%20SV-98.html) — 5.8 kg、820 m/s、10 发、sub-MOA、1000 m。
2. [Kalashnikov Group: SV-98](https://en.kalashnikovgroup.ru/catalog/boevoe-strelkovoe-oruzhie/neavtomaticheskie-vintovki/snayperskaya-vintovka-sv-98) — 6.5 kg、650 mm、815 m/s（最低）。
3. [WeaponSystems: SVD](https://old.weaponsystems.net/weaponsystem/AA05%20-%20SVD.html) — 4.3 kg（含镜）、620 mm、830 m/s、2 MOA、600–800 m。
4. [Wikipedia: Mosin–Nagant](https://en.wikipedia.org/wiki/Mosin%E2%80%93Nagant) — 91/30 约 4.0 kg、730 mm、865 m/s、5 发。

---

## 3. 轻机枪 / 通用机枪

| 游戏 id → 新名 | 现实原型 | 口径 | 空枪重 kg | 枪管 mm | 射速 RPM | 容量 | 初速 m/s（弹种/枪管） | 有效射程 m | 精度 MOA | 后坐/操作 | 来源 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| lmg556 → **Bricker** | M249 SAW / FN Minimi | 5.56×45 NATO | 6.87（Minimi Mk1 空枪） | 465 | 700–850（adverse 900–1000） | 100/200 发弹链；30 发 STANAG | 915（M855，465 mm） | 500 点 / 800 面 | 未找到可靠来源 | 后坐低–中；重、双脚架、持续火力 | [1][2] |
| saw762 | M240B | 7.62×51 NATO | 12.25 | 627 | 750 | 100 发弹链 | 853（M80，627 mm） | 600 双脚架 / 1000 三脚架 | 未找到可靠来源 | 后坐大；很重、需副射手/脚架 | [3][4] |

**选型说明（saw762）**

- 选 **M240B**：美军现役 7.62×51 通用机枪，750 rpm、627 mm、12.25 kg；游戏 saw762 的 100 发弹链、700 rpm 更接近它。
- M60E4 更轻（约 10.5 kg）、射速约 550 rpm、枪管 560 mm、初速约 838 m/s[5]，但已逐步退居二线；若强调“轻机枪”而不是“通用机枪”，M60E4 也可作为备选。
- M249 的公开空枪重是 6.87 kg（Minimi Mk1）；PIP 因枪托/隔热罩等会更重，本文没有找到统一的 PIP 重量值。引用时注意型号，不要默认 9 kg 级。

**来源**

1. [WeaponSystems: FN Minimi（M249 SAW）](https://weaponsystems.net/system/1298-FN+Minimi) — 6.87 kg、465 mm、700–850 rpm、915 m/s、500/800 m。
2. [Wikipedia: M249 light machine gun](https://en.wikipedia.org/wiki/M249_light_machine_gun) — 5.56×45、弹链/弹匣两用。
3. [WeaponSystems: FN MAG（M240）](https://old.weaponsystems.net/weaponsystem/AA06%20-%20MAG.html) — M240B 12.25 kg、627 mm、750 rpm、853 m/s。
4. [Wikipedia: M240 machine gun](https://en.wikipedia.org/wiki/M240_machine_gun) — 7.62×51、100 发弹链。
5. [Wikipedia: M60 machine gun](https://en.wikipedia.org/wiki/M60_machine_gun) — M60E4 约 10.5 kg、560 mm、550 rpm、838 m/s。

---

## 4. 重机枪 / 反器材步枪

| 游戏 id → 新名 | 现实原型 | 口径 | 空枪重 kg | 枪管 mm | 射速 RPM | 容量 | 初速 m/s（弹种/枪管） | 有效射程 m | 精度 MOA | 后坐/操作 | 来源 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| hmg50 | M2HB | 12.7×99 NATO | 38（不含三脚架） | 1143（45"） | 450–575 | 100/200 发弹链 | 887（M33） | 1800 面 / 1500 点 | 未找到可靠来源（资料只称 “accurate”） | 后坐极大；仅三脚架/载具 | [1][2] |
| am50 | Barrett M107 / M82A1 | 12.7×99 NATO | 12.9 | 737（29"） | 半自动，实用约 10 | 10 发 | 853（M33，737 mm） | 1800 | ≤3（比赛弹 <1；WeaponSystems） | 后坐大但枪口制退器有效；很重 | [3][4] |

**说明**

- M2HB 的 38 kg 是不含三脚架的枪身；整套三脚架/枪架还要再加。
- M107 的 “≤3 MOA” 是 WeaponSystems 的汇总值，不是 Barrett 原厂对每支枪的保证；比赛弹可低于 1 MOA。
- 12.7×99 的 M33 初速随枪管变化：M2HB 的 1143 mm 管约 887–896 m/s，M107 的 737 mm 管约 853 m/s。

**来源**

1. [WeaponSystems: M2HB](https://weaponsystems.net/system/411-BB03%20-%20M2HB) — 38 kg、1143 mm、450–575 rpm、887 m/s、1.8 km。
2. [General Dynamics: M2HB 数据表（PDF）](https://www.gd-ots.com/wp-content/uploads/2017/11/M2HB-50-Caliber-Heavy-Machine-Gun.pdf) — 1830 m 面目标 / 1500 m 点目标。
3. [WeaponSystems: Barrett M82 / M107](https://weaponsystems.net/system/475-AA05%20-%20M82) — 12.9 kg、737 mm、853 m/s、≤3 MOA、1.8 km。
4. [Wikipedia: Barrett M82](https://en.wikipedia.org/wiki/Barrett_M82) — M107/M82A1 基本参数。

---

## 5. 霰弹枪

| 游戏 id → 新名 | 现实原型 | 口径 | 空枪重 kg | 枪管 mm | 射速 RPM | 容量 | 初速 m/s（弹种/枪管） | 有效射程 m | 精度 MOA | 后坐/操作 | 来源 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| sg12 | Remington M870（Police / MCS） | 12 ga 2.75"/3" | 3.4（18" 管） | 457（18"） | 泵动，熟练 60–90 | 5+1（延长管 6+1/7+1；游戏 6） | 400–450（00 鹿弹/独头，18"，见 §9） | 40–50 鹿弹；约 100 独头 | 未找到可靠来源 | 后坐大；泵动、可靠、容量小 | [1][2] |

**说明**

- 标准 M870 Police 是 5 发管式弹仓 + 1 发膛内；战术型加延长管可到 6+1 或 7+1。游戏 sg12 的 6 发对应 6+1 配置是合理的。
- 12 号霰弹的“有效射程”取决于弹种：00 鹿弹 40–50 m 是常见实战值；独头弹可到 100 m，但弹道下坠大。
- 精度 MOA 对霰弹枪不是常用指标；没有统一的原厂 MOA 值。

**来源**

1. [WeaponSystems: Remington M870](https://weaponsystems.net/system/712-AA03%20-%20M870) — 3.4 kg（18"）、457 mm、5 发管仓、泵动。
2. [Wikipedia: Remington Model 870](https://en.wikipedia.org/wiki/Remington_Model_870) — 12 ga、管式弹仓、泵动。

---

## 6. 手枪 / 转轮

| 游戏 id → 新名 | 现实原型 | 口径 | 空枪重 kg | 枪管 mm | 射速 RPM | 容量 | 初速 m/s（弹种/枪管） | 有效射程 m | 精度 MOA | 后坐/操作 | 来源 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| p9 | Glock 17（Gen5） | 9×19 | 0.625 | 114 | 半自动（无循环射速） | 17（19/33 可用） | 375–390（115 gr，见 §9） | 50 | 未找到可靠来源 | 后坐低；轻、扳机短、易控 | [1][2] |
| p45 | M1911A1 | .45 ACP | 1.1 | 127 | 半自动（无循环射速） | 7（8 发延长） | 253（230 gr） | 50 | 未找到可靠来源 | 后坐中；单动、握把大、容量低 | [3][4] |
| rev357 | S&W Model 686 4" | .357 Magnum | 1.11（39.2 oz） | 105（4.13"） | 双动/单动，60–120 | 6 | 380–400（158 gr；1247–1309 fps） | 50–100 | 未找到可靠来源 | 后坐大；双动扳机重、单动精度好 | [5][6] |

**选型说明**

- **p9 选 Glock 17**：0.625 kg、17 发、375–390 m/s，重量和容量都比重 0.95 kg、15 发的 M9 更贴近现代主流。若必须坚持 15 发，M9 更匹配容量（0.95 kg、125 mm、381 m/s）[7]。
- **rev357 选 S&W 686 4"**：39.2 oz（1.11 kg）、4.13"（105 mm）、6 发，和游戏 rev357 的 1.0 kg、95 m 最接近。Colt Python 6" 是 1.30 kg、152 mm[8]，更长更重；若强调“6 英寸全尺寸转轮”的图标感，可用 Python，但重量要按 1.3 kg。
- 686 的 1247–1309 fps 来自 4" 管、158 gr 弹的实测；不同厂弹差异可达 ±5%。

**来源**

1. [WeaponSystems: Glock 17](https://weaponsystems.net/system/841-AA01%20-%20Glock) — 0.625 kg、114 mm、17 发、9×19。
2. [Wikipedia: Glock](https://en.wikipedia.org/wiki/Glock) — Glock 17 基本参数。
3. [Small Arms Survey: Colt M1911（PDF）](https://www.smallarmssurvey.org/sites/default/files/SAS_weapons-pistols-Colt_M1911.pdf) — 1.13 kg、127 mm、253 m/s、7 发。
4. [Wikipedia: M1911 pistol](https://en.wikipedia.org/wiki/M1911_pistol) — .45 ACP、50 m。
5. [Smith & Wesson: Model 686 Plus 4"](https://www.smith-wesson.com/product/l-frame-164194) — 39.2 oz、4.13"、6/7 发。
6. [Shooting Illustrated: .357 Mag 158 gr Gold Dot](https://www.shootingillustrated.com/content/357-mag-speer-158-grain-gold-dot) — 4" 686 实测 1247 fps。
7. [Wikipedia: Beretta M9](https://en.wikipedia.org/wiki/Beretta_M9) — 0.95 kg、125 mm、15 发、381 m/s。
8. [Wikipedia: Colt Python](https://en.wikipedia.org/wiki/Colt_Python) — 6" 约 1.30 kg、152 mm、6 发。

---

## 7. 冲锋枪 / 微声步枪

| 游戏 id → 新名 | 现实原型 | 口径 | 空枪重 kg | 枪管 mm | 射速 RPM | 容量 | 初速 m/s（弹种/枪管） | 有效射程 m | 精度 MOA | 后坐/操作 | 来源 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| smg9 | MP5A3 | 9×19 | 3.08（伸缩托） | 225 | 800 | 30（15/30） | 400（9×19） | 150–200 | 未找到可靠来源 | 后坐低；滚柱延迟、精度好、偏重 | [1][3] |
| smg45 | UMP45 | .45 ACP | 2.2 | 200 | 600 | 25 | 260（230 gr） | 100 | 未找到可靠来源 | 后坐中；轻、聚合物、低射速易控 | [2][4] |
| vss9 | VSS Vintorez | **9×39mm**（不是 9×19） | 2.6（无瞄具；含 PSO-1 3.41） | 200 | 900 | 10/20/30 | 290（SP-5） | 400（200–300 实用） | 约 2 @200 m（Cutshaw） | 后坐低–中；集成消声、亚音速、弹道弯曲 | [5][6][7] |

**说明**

- **vss9 的口径是 9×39mm**，不是 9×19mm。两者的弹头质量、初速、动能、弹道系数完全不同；把 VSS 当 9mm 冲锋枪会得到完全错误的弹道。
- VSS 的 200 mm 是枪管长度，不是消声器长度；它是一体化消声结构。
- VSS 的 2 MOA 是 Cutshaw 在 200 m 的实测/评估，不是厂家保证；400 m 是有效射程，200–300 m 更实用。

**来源**

1. [WeaponSystems: HK MP5](https://weaponsystems.net/system/227-AA02%20-%20MP5) — 3.08 kg（A3）、225 mm、800 rpm、400 m/s、150–200 m。
2. [WeaponSystems: HK UMP](https://weaponsystems.net/system/986-AA02%20-%20UMP) — 2.2 kg、200 mm、600 rpm、25 发、100 m。
3. [Wikipedia: Heckler & Koch MP5](https://en.wikipedia.org/wiki/Heckler_%26_Koch_MP5) — 9×19、30 发。
4. [Wikipedia: Heckler & Koch UMP](https://en.wikipedia.org/wiki/Heckler_%26_Koch_UMP) — UMP45 260 m/s、600–700 rpm。
5. [WeaponSystems: VSS Vintorez](https://weaponsystems.net/system/263-VSS+Vintorez) — 2.6 kg、200 mm、900 rpm、290 m/s、400 m。
6. [Wikipedia: VSS Vintorez](https://en.wikipedia.org/wiki/VSS_Vintorez) — 9×39mm、10/20 发。
7. [Cutshaw: The New World of Russian Small Arms and Ammo（archive.org）](https://archive.org/details/CharlieCutshawTheNewWorldOfRussianSmallArmsAndAmmo) — VSS 200 m 约 2 MOA；400 m 有效射程。

---

## 8. 榴弹发射器

| 游戏 id → 新名 | 现实原型 | 口径 | 空枪重 kg | 枪管 mm | 射速 RPM | 容量 | 初速 m/s（弹种/枪管） | 有效射程 m | 精度 MOA | 后坐/操作 | 来源 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| gl4 | M32 MGL（MGL-140） | 40×46mm LV | 5.2 | 300（12"） | 双动转轮，30–60 | 6 发转轮 | 76（M433 HEDP） | 400（面目标） | 不适用（面杀伤/曲射） | 后坐中；6 发转轮、笨重、装填慢 | [1][2][3] |

**说明**

- M32 是 40×46mm **低速**榴弹，不是 40×53mm 高速弹；两者不能混用。
- 76 m/s 是 M433 HEDP 的初速；40 mm 榴弹的弹道是明显弯曲的，100 m 水平射击的绝对下坠约 9 m，不能按平射步枪弹理解。
- 精度 MOA 对曲射榴弹不适用；它的“精度”更适合按面目标散布/瞄准距离描述。

**来源**

1. [WeaponSystems: M32 MGL](https://weaponsystems.net/system/1495-M32+MGL) — 5.2 kg、300 mm、6 发、76 m/s、40×46mm。
2. [Wikipedia: M32 MGL](https://en.wikipedia.org/wiki/M32_MGL) — MGL-140 / M32 基本参数。
3. [ST Engineering: 40mm Low Velocity（PDF）](https://www.stengg.com/getmedia/cf53a4f6-3fa2-4f02-8dcb-b1a3f0cc44d1/40mm-low-velocity.pdf) — 76 m/s；HEDP 对 RHA 的穿透数据。

---

## 9. 弹药物理表

> 初速为对应枪管/测试管的公开值；动能按 `E = ½mv²` 计算。
> 100 m/300 m 存速与落差：优先取厂家弹道表并做 1 m 步长积分；无表者用 G1 积分（BC 见表）。“不适用”表示该弹种的有效射程/弹道形态不适合按平射 300 m 讨论。

| 弹种 | 弹头质量 g | 枪口初速 m/s（枪管/弹种） | 枪口动能 J | G1 BC | 100 m 存速 / 落差 | 300 m 存速 / 落差 | 典型侵彻 | 来源 |
|---|---|---|---|---|---|---|---|---|
| 9×19 Parabellum | 7.45（115 gr FMJ） | 390（150 mm 测试管） | 567 | 0.144 | 298 / 0.43 m | 222 / 5.0 m（G1 外推） | NIJ II 级（9 mm FMJ 398 m/s 是标准测试弹）；无统一 RHA 值 | [a][b][u] |
| 5.56×45 M855 | 4.02（62 gr） | 948（20" 管） | 1806 | 0.304 | 843 / 0.06 m | 677 / 0.70 m | 3.5 mm 钢板 @570 m | [c][d][y] |
| 7.62×39 M43 | 8.0（123 gr） | 715（AKM 415 mm；610 mm 测试管 750） | 2045 | 0.30 | 629 / 0.11 m | 463 / 1.32 m | 3 mm 软钢 @400 m | [e][f][z] |
| 7.62×54R LPS | 9.6（148 gr） | 830（SVD 620 mm） | 3307 | 0.379 | 771 / 0.08 m | 651 / 0.81 m | 10 mm 2P 装甲（7N13 穿甲弹；LPS 较低） | [g][h][w] |
| .357 Magnum | 10.2（158 gr） | 381（6–8" 管） | 740 | 0.184（FMJ；LFN 0.272） | 313 / 0.41 m | 245 / 5.0 m（G1 外推） | NIJ II 级测试威胁（158 gr @436 m/s）；无统一 RHA 值 | [i][j][u][aa] |
| .45 ACP | 14.9（230 gr） | 263（S&B 测试管；M1911 5" 为 253） | 515 | 0.213 | 244 / 0.76 m | 200 / 8.2 m（G1 外推） | 非 NIJ 标准测试弹；II 级通常可挡（未找到 RHA） | [k][u] |
| 12 号 00 鹿弹 | 3.49 × 9 丸（53.8 gr/丸） | 366（1200 fps） | 234/丸；2103 总 | 未找到可靠来源 | 230 / 0.58 m | 不适用（有效射程 <50 m） | 未找到可靠 RHA 数据 | [l][m] |
| 12 号 独头弹 | 28.4（1 oz） | 488（1600 fps） | 3382 | 未找到可靠来源 | 304 / 0.31 m | 不适用（100 m 外弹道急剧下坠） | 未找到可靠 RHA 数据 | [n] |
| 12.7×99 M33 | 42.8（660 gr） | 896（1143 mm 管） | 17180 | 0.62 | 852 / 0.06 m | 767 / 0.64 m | AP-S 22 mm RHA @100 m；M33 普通弹 RHA 未找到 | [o][p][x] |
| 9×39 SP-5 | 16.1（248 gr） | 290 | 677 | 未找到可靠来源（弹道估算用 0.35，不是厂家值） | 271 / 0.62 m | 242 / 6.3 m | 5 mm 钢板 @100 m；SP-6 为 7 mm | [q][r] |
| 40 mm M433 HEDP | 230 | 76 | 664 | 未找到可靠来源 | 未找到 / 9.2 m（按 76 m/s 估算） | 不适用（曲射弹道） | 63.5 mm（2.5"）RHA；同类 HEDP 可到 78 mm | [s][t][v] |

**弹药来源**

- [a] [Sellier & Bellot 9mm Luger 115 gr FMJ 弹道表](https://www.sellier-bellot.cz/en/products/pistol-and-revolver-ammunition/pistol-and-revolver-cartridges/pdf/290/) — 390/358/333/298 m/s @0/25/50/100 m，570/480/415/333 J。
- [b] [Magtech 9mm 115 gr FMJ](https://magtechammunition.com/products/ammunition/9mm-luger-115gr-fmj/) — BC 0.144。
- [c] [Winchester M855 62 gr 弹道表（Cheaper Than Dirt 商品页）](https://www.cheaperthandirt.com/winchester-lake-city-m855-5.56-nato-ammunition-1000-rounds-fmj-62-grains-green-tip-wm855500/fc-amm-1027-822.html) — 3060/2786/2529/2285/2055 fps @0/100/200/300/400 yd。
- [d] [NAMMO 5.56mm Ball 数据表（PDF）](https://www.nammo.com/wp-content/uploads/2020/05/nammo_ammo_handbook_aw_screen_updated.pdf) — 3.5 mm NATO 钢板 @570 m；M855 型。
- [e] [PPU 7.62×39 123 gr FMJ 弹道表](https://www.henrykrank.com/762-x-39-fmj-123gr-ppu-prvi-partizan-rifle-ammunition-pack-100-a041/) — 750/701/655/610/566/526/487 m/s @0–300 m。
- [f] [Sentinel Global: 7.62×39 M43 数据表（PDF）](https://sentinelgloballtd.com/en/specifications/sentinel-global-762x39-ball-m43-product-datasheet-rev-01.pdf) — 3 mm 软钢 @400 m。
- [g] [Sellier & Bellot 7.62×54R 148 gr FMJ 弹道表](https://www.sellier-bellot.cz/produkty/kulove-naboje/kulove-naboje-fmj/pdf/130) — 786/728/673/620/570 m/s @0/100/200/300/400 m。
- [h] [UCW 7.62×54R 148 gr FMJ](https://ulnammo.com/pso/7_62x54rfmj/) — 9.65 g、BC G1 0.379、768 m/s（最低）。
- [i] [Sellier & Bellot .357 Magnum 158 gr 弹道表](https://www.sellierbellot.us/products/pistol-and-revolver-ammunition/pistol-and-revolver-cartridges/detail/303/) — 1125/1095/1068/1022 fps @0/25/50/100 yd；BC 0.272（LFN）。
- [j] [Hornady .357 Mag 158 gr XTP](https://www.hornady.com/ammunition/handgun/357-mag-158-gr-xtp) — 8" 管 1250/1149/1072 fps @0/50/100 yd。
- [k] [Sellier & Bellot .45 ACP 230 gr 弹道表](https://www.sellierbellot.us/products/pistol-and-revolver-ammunition/nontox-cartridges/detail/254/) — 263/258/253/244 m/s；BC 0.213。
- [l] [NRA Shooting Illustrated: 00 鹿弹能量表](https://www.shootingillustrated.com/articles/2017/4/4/maximum-effective-range-for-a-home-defense-shotgun) — 1200 fps、9 丸；0/25/50/100 yd 能量 1547/1093/872/615 ft·lb。
- [m] [SAAMI 霰弹参考表（PDF）](https://saami.org/wp-content/uploads/2018/09/Shotshell-Reference-Ammunition-Supplemental-Information-Table-Revised-10-10-2016.pdf) — 12 号弹壳/弹丸基准。
- [n] [Hornady 12 ga 1 oz 独头弹](https://www.hornady.com/ammunition/shotgun/12-ga-american-whitetail-1-ounce-rifled-slug) — 1600 fps；100 yd 997 fps。
- [o] [Lake City .50 BMG M33 660 gr 弹道表（商品页）](https://www.ammunitiontogo.com/100rds-50-bmg-lake-city-660gr-fmj-m33-ammo) — 2940/2806/2677/2551/2428/2309 fps @0/100/200/300/400/500 yd；弹头 660 gr。
- [p] [NAMMO 12.7×99 AP-S 数据表（PDF）](https://www.nammo.com/wp-content/uploads/2020/05/nammo_ammo_handbook_aw_screen_updated.pdf) — AP-S 22 mm RHA @100 m；API-T 903 m/s。
- [q] [Wikipedia: 9×39mm（C.I.P. 数据）](https://en.wikipedia.org/wiki/9%C3%9739mm) — SP-5 16.1 g、290 m/s、677 J。
- [r] [Firearms News: Soviet Subsonic Cartridges and 9×39mm](https://www.firearmsnews.com/editorial/soviet-subsonic-cartridges-9x39mm/461042) — SP-5 5 mm 钢板 @100 m；SP-6 7 mm。
- [s] [ST Engineering: 40mm Low Velocity（PDF）](https://www.stengg.com/getmedia/cf53a4f6-3fa2-4f02-8dcb-b1a3f0cc44d1/40mm-low-velocity.pdf) — 76 m/s；HEDP 对 RHA 穿透。
- [t] [TM 43-0001-28（M433 数据）](https://archive.org/stream/milmanual-tm-43-0001-28-army-ammunition-data-sheets/tm_43-0001-28_army_ammunition_data_sheets_djvu.txt) — M433 0.507 lb、76 m/s。
- [u] [NIJ 0101.06 防弹衣标准（PDF）](https://www.ojp.gov/pdffiles1/nij/223054.pdf) — II 级测试威胁：9 mm FMJ 398 m/s、.357 Mag 436 m/s。
- [v] [NDIA: 40mm M433 HEDP（PDF）](https://ndia.dtic.mil/wp-content/uploads/2005/smallarms/thursday/pizza.pdf) — 2.5"（63.5 mm）RHA @0°。
- [w] [Russian ordnance & munitions（PDF）](https://www.bulletpicker.com/pdf/ordnance-and-munitions.pdf) — 7N13 对 10 mm 2P 装甲板的侵彻。
- [x] [GunSpec: M33 Ball](https://gunspec.io/en/ammunition/m33-ball) — BC G1 0.62；42.8 g；1143 mm 参考管。
- [y] [Winchester USA M855 62 gr（SMKW 商品页）](https://smkw.com/winchester-usa-white-box-5-56-mm-m855-62-fmj-win-lc-20rd-green-tip-20-rds/) — 0.304 G1 BC；3060 fps。
- [z] [Haag: Contemporary Russian 7.62×39mm Ammunition（PDF）](https://arch.ies.gov.pl/images/PDF/2001/vol_46/46_haag.pdf) — M43 的 G1 BC 约 0.30。
- [aa] [Schaefer Defense: S&B .357 Mag 158 gr FMJ](https://schaeferdefense.com/shop/sb-357mag-158gr-fmj-50-20/) — G1 BC 0.184。

**关于 100 m/300 m 数字的误差**

- 厂家弹道表通常给 0/100/200/300 m 或 0/100/200/300 yd；把 yd 换算成 m 时做了插值，存速误差约 ±2–3%。
- 7.62×39 的 100/300 m 存速按 PPU 750 m/s 表以 715/750 比例换算；7.62×54R 的 100/300 m 按 S&B 786 m/s 表以 830/786 比例换算。两者都是近似，误差约 ±2%。
- 12.7×99 的 300 m 存速/落差按 Lake City 表在 300–400 yd 之间插值到 328 yd（300 m），不是直接取 300 yd 行。
- 12 号 00 鹿弹的 100 m 存速由 NRA 表的 100 yd 能量（615 ft·lb / 9 丸）按 `E=½mv²` 反推，不是直接测速。
- .357 的 BC 随弹头差异大（FMJ 0.184 / XTP 0.206 / LFN 0.272）；表中 300 m 用 0.184 计算，属保守值。
- 40 mm M433 的 230 g 是 TM 0.507 lb 的换算；另有资料给 190 g 战斗部，差异可能是“全弹重 vs 战斗部重”。
- 落差用 `½gt²` 加分段速度积分；没有计垂直阻力、风、气温、气压和瞄具高度。300 m 处与完整 6DOF/风偏表相比，通常在 ±5–10% 内。
- 9×19、.357、.45 的 300 m 已超出常用有效射程，只作为“如果硬要打 300 m”的弹道参考。
- 12 号鹿弹/独头弹、40 mm 榴弹的 300 m 不按平射讨论；表中写“不适用”。

---

## 10. 交叉核对记录（关键数字）

| 数字 | 来源 A | 来源 B | 结论 |
|---|---|---|---|
| M4A1 空枪重 | GunSpec：2886 g 空枪 | Colt 数据表：7.4 lb（3.4 kg，empty magazine） | 定义不同；本文取 2.9 kg 裸枪，3.4 kg 作为厂方含空弹匣/附件值保留。 |
| M855 62 gr 初速 | Winchester：3060 fps（20"） | PMC：3100 fps（20"） | 933–945 m/s，差约 ±2%；本文取 948 m/s（NATO 20" 典型值）。 |
| AKM 7.62×39 初速 | WeaponSystems：715 m/s（415 mm） | PPU：750 m/s（610 mm 测试管） | 枪管差异导致；本文取 AKM 的 715 m/s，并在弹药表注明 610 mm 的 750 m/s。 |
| M2HB 重量/枪管/射速 | WeaponSystems：38 kg、1143 mm、450–575 rpm | General Dynamics：M2HB 现役、1830 m 面目标 | 一致。 |
| SVD 重量/枪管/初速/精度 | WeaponSystems：4.3 kg、620 mm、830 m/s、2 MOA | Wikipedia：4.3 kg、620 mm、830 m/s | 一致。 |
| 12.7×99 M33 弹头/初速 | Lake City：660 gr、2940 fps | ATS：42.31 g（653 gr）、890 m/s | 一致（42.3–42.8 g、890–896 m/s）。 |
| VSS 9×39 初速/射速/重量 | WeaponSystems：290 m/s、900 rpm、2.6 kg | C.I.P.（Wikipedia 引）：290 m/s、16.1 g、677 J | 一致。 |

---

## 11. 未找到可靠来源 / 需要标注的项

- **原厂 MOA**：Mk18、M249、M240B、M2HB、M870、G17、M1911、S&W 686、MP5、UMP45、AKM 均未查到可核查的厂家 MOA 保证；表中写“未找到可靠来源”，没有用估算填充。
- **12 号 00 鹿弹 / 独头弹**：G1 BC、mm RHA 侵彻均未找到可靠公开值；只有速度/能量表。
- **9×39 SP-5**：G1 BC 未找到厂家值；表中写“估算用 0.35”，仅用于本文弹道积分，不是可引用的厂家值。
- **40 mm M433**：G1 BC 未找到；精度 MOA 不适用。
- **M2HB 精度**：资料只称 “accurate”，没有 MOA；本文不填具体数。
- **M107 精度**：3 MOA 是 WeaponSystems 汇总，不是 Barrett 原厂逐枪保证；比赛弹可 <1 MOA。
- **重量口径差异**：M4A1 2.886 vs 3.4 kg；SV-98 5.8 vs 6.5 kg；M249 6.87 kg（Minimi Mk1，PIP 配置不同，未列统一值）。引用时必须带“含不含弹匣/瞄具/附件”的限定。
- **12.7 mm 侵彻**：22 mm RHA @100 m 是 NAMMO AP-S 穿甲弹，不是 M33 普通弹；M33 普通弹的 RHA 未找到可靠值，表中不写具体毫米数。
- **7.62×54R 侵彻**：10 mm 2P 装甲的数据对应 7N13 穿甲弹；LPS 普通弹更低，表中已注明。
