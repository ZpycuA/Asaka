/* ============================================================
   LaiAsaka · 主模式剧情 · 序章「沙尘里的第一间房」
   ------------------------------------------------------------
   剧情文件只描述谁说了什么、给玩家什么选择、产生什么长期效果，
   不包含运行逻辑。支持字段见 story.js：
     text / speaker / next / choices / end
     timeLimit + timeoutNext + timeoutEffects   → 限时问答/沉默分支
     effects: flags / affection / stats / items / abilities / party /
              partyGear / credits / home / planNode / mission / command / rhythm
     requires: flags / notFlags / affectionMin / affectionMax / party / items
     rhythm: { character, title, duration, requires }
     summary / summaryText → 章节结算框的回览文字
   语音：node.voice = { audio, tts:'browser', rate, pitch }；也可直接 node.audio。

   ★ 流程契约（GameApp.onStoryEnd 只认章节 id，不读节点内部文案）：
     asaka.monologue  → 队长独白，播完进入 to_meet（任务 opening_meet）
     asaka.meet       → 接头长对话，播完两人入队，进入 to_office
     asaka.purchase   → 土地管理部谈价，播完买房，进入 to_home
     asaka.firstnight → 第一晚，播完进入 free（住所自由活动）
   文本可以继续扩写，但 chapters 的 id、start、autoSaveNode、end.nextNode
   不要改；节点 id 可以新增，旧的 next 指向必须始终有效。
   ============================================================ */

export const STORY_CHAPTERS = {
  /* ==========================================================
     一 · 独白（新档进入城北，站在城南旧公路）
     ========================================================== */
  'asaka.monologue': {
    id: 'asaka.monologue',
    title: '序章 · 沙尘里的第一间房',
    start: 'm01',
    autoSaveNode: 'prologue_start',
    summary: {
      title: '第一根枝',
      text: '你把话说完，风把沙吹进领口。计划树还没长出叶子，但至少有一条路从脚下开始。',
    },
    nodes: {
      m01: {
        speaker: '队长',
        text: '我不信旗子。\n旗子插在城里，只能证明插旗的人来过，不能证明住在城里的人愿意留下。',
        next: 'm02',
      },
      m02: {
        speaker: '队长',
        text: 'Asaka 的问题从来不是旗子太少。是规矩太多，而每一条最后都只保护写规矩的人。\n他们把这种规矩叫秩序，把反对它的人叫混乱。两样东西都很好卖。',
        next: 'm03',
      },
      m03: {
        speaker: '队长',
        text: '我想要的秩序很简单：\n写下规矩的人，要先被规矩约束；拿枪的人，要先知道枪口不能对着交税的人；不愿意守规矩的人，就付代价。\n如果这只能算天真，那我宁愿天真得具体一点。',
        next: 'm04',
      },
      m04: {
        speaker: '队长',
        text: '具体的意思是：先有一间房，一条街，几个愿意把后背交出来的人。\n地图上的城北还剩半座空城。检查线后面是市场，市场后面是土地管理部，土地管理部还认旧契，也还收旧钱。\n只要这三样东西还在，秩序就还有地方落脚。',
        next: 'm05',
      },
      m05: {
        speaker: '队长',
        text: '信是半个月前寄出去的。收信人一个叫凯特，一个叫玲娜。\n她们看过我写的东西，回信只有两行：\n可以见。旧公路检查线，市场口。别带旗子。',
        next: 'm06',
      },
      m06: {
        speaker: '队长',
        text: '我把信折好放进内袋。身上这套不是制式装备：一把用了很多年的 Zanta-16A，一把 Glock 17，三级壳盔和纤维背心，两个弹匣，一百多发子弹。\n不多，但足够走到市场口，也足够让半路想动手的人先想清楚。',
        next: 'q01',
      },
      q01: {
        prompt: '出发前，你最后检查了一遍——先想的是哪件事？',
        timeLimit: 10,
        timeoutNext: 'm07_silent',
        timeoutEffects: { flags: { opening_hesitated: true } },
        choices: [
          {
            text: '规矩能不能对写规矩的人生效。',
            next: 'm07_rule',
            tone: '理念',
            effects: { flags: { opening_inner: 'rule' } },
          },
          {
            text: '跟着我的人能不能活着回来。',
            next: 'm07_live',
            tone: '护短',
            effects: { flags: { opening_inner: 'live' } },
          },
          {
            text: '今晚有没有一张床。',
            next: 'm07_bed',
            tone: '务实',
            effects: { flags: { opening_inner: 'bed' } },
          },
        ],
      },
      m07_silent: {
        speaker: '队长',
        text: '……想得太久了。风把脚印盖掉了一半，再站下去，连自己走到哪儿都说不清。',
        next: 'm08',
      },
      m07_rule: {
        speaker: '队长',
        text: '如果规矩连我都约束不了，那它就只是又一面旗子。行，先记着。',
        next: 'm08',
      },
      m07_live: {
        speaker: '队长',
        text: '人先活着，理念才有下一次被讨论的机会。活不下来的人不会替自己辩护。',
        next: 'm08',
      },
      m07_bed: {
        speaker: '队长',
        text: '对。先有一张床。政治这种东西，站着谈和躺着谈，说出口的话不一样。',
        next: 'm08',
      },
      m08: {
        text: '城南的旧公路把你和城北隔开。检查线的探照灯还在转，只是已经没人认真看它照亮了什么。\n路两侧的楼一半还亮着灯，窗口挂着晾不干的衣服；再往前，市场街的塑料棚在风里响。\n有人推着车从你身边经过，看了你一眼，加快了脚步。',
        next: 'm09',
      },
      m09: {
        speaker: '队长',
        text: '城里还有人。只要还有人，就不算废墟。\n往北走。市场口，旧检查线。凯特和玲娜在那里等我。',
        next: 'm10',
      },
      m10: {
        text: '你把枪口压低，沿着路边往北。市场街的棚布在风里响，有人在收摊，有人蹲在墙根下点火。\n旧公路检查线的灯还在转。凯特和玲娜在市场的棚子下面等。',
        effects: {
          flags: { opening_intro_done: true },
          mission: { start: 'opening_meet' },
        },
        next: 'm11',
      },
      m11: {
        text: '风把沙吹进领口。你把信按在内袋上，确认它还在。\n城里还有人。只要还有人，规矩就还有地方落脚。',
        end: true,
        nextNode: 'prologue_start',
        effects: { flags: { opening_walking: true } },
        summaryText: '城北的市场街就在前面。凯特和玲娜在旧检查线旁等你。',
      },
    },
  },

  /* ==========================================================
     二 · 接头（市场口，长对话）
     ========================================================== */
  'asaka.meet': {
    id: 'asaka.meet',
    title: '序章 · 接头',
    start: 'k01',
    autoSaveNode: 'squad_formed',
    requires: { flags: { opening_intro_done: true } },
    summary: {
      title: '两个人',
      text: '凯特把狙击枪背回肩上，玲娜把弹匣塞回胸挂。从今天起，这间还没买下来的房子里，有三个人。',
    },
    nodes: {
      k01: {
        text: '市场口的塑料棚下面，两个人已经站了很久。\n矮个子的猫耳少女坐在水果摊的箱子上，狙击枪横在膝头，枪口朝上；高个子的狐耳女人靠在棚柱边，正在擦一把 AR，动作很慢，像在数弹匣里的每一发。\n棚布被风掀起一角，露出市场街尽头那盏还在转的检查线探照灯。',
        next: 'k02',
      },
      k02: {
        speaker: '玲娜',
        text: '队长？\n……比信里写的矮一点。别误会，这不是贬低。矮一点的人，目标小。',
        next: 'k03',
      },
      k03: {
        speaker: '凯特',
        text: '玲娜，别一见面就说人家矮。\n——不过她说得对，目标小是好事。我们看过你写的那几页东西。不是全部同意，但至少不是那种只会喊口号的疯子。',
        next: 'k04',
      },
      k04: {
        speaker: '队长',
        text: '那你们来，是想听我继续喊，还是想看看我能不能做？',
        next: 'k05',
      },
      k05: {
        speaker: '凯特',
        text: '先回答一个问题。你为什么想改变 Asaka？说快点——我不喜欢想太久的人。',
        timeLimit: 9,
        timeoutNext: 'k05_silent',
        timeoutEffects: { flags: { meet_hesitated: true }, affection: { kate: -1 } },
        choices: [
          {
            text: '因为现在的规矩只保护写规矩的人。',
            next: 'k05_rule',
            tone: '坚定',
            effects: { flags: { meet_answer: 'rule' }, affection: { kate: 1 } },
          },
          {
            text: '因为我想让跟着我的人活着回来。',
            next: 'k05_live',
            tone: '护短',
            effects: { flags: { meet_answer: 'live' }, affection: { kate: 1, lingna: 1 } },
          },
          {
            text: '因为总得有人先把第一间房买下来。',
            next: 'k05_home',
            tone: '务实',
            effects: { flags: { meet_answer: 'home' }, affection: { lingna: 1 } },
          },
        ],
      },
      k05_silent: {
        speaker: '凯特',
        text: '……九秒，一个字都没说。行，我记住你了。\n不是好印象，但至少是印象。',
        next: 'k06',
      },
      k05_rule: {
        speaker: '凯特',
        text: '这句话写在纸上很好看。写在尸体旁边就不太好看了。\n不过，至少你知道问题在哪。',
        next: 'k06',
      },
      k05_live: {
        speaker: '凯特',
        text: '活着回来。说得轻巧。\n但如果你真能做到，我不介意替你挡第一轮子弹。',
        next: 'k06',
      },
      k05_home: {
        speaker: '玲娜',
        text: '买房子？我还以为你要先买枪。\n……不过也对，子弹总得有个地方放。',
        next: 'k06',
      },
      k06: {
        speaker: '玲娜',
        text: '我叫玲娜。近身、压制、把人从掩体后面赶出来，这些归我。\n她把 AR 的枪机拉了一下，又松手，让它自己弹回去。\n你呢？你打算先打谁？',
        next: 'k07',
      },
      k07: {
        speaker: '凯特',
        text: '凯特。远距离归我。Zanta-STER，一枪一个，前提是有人把距离给我留出来。\n她看了你一眼。\n先说清楚：我不打平民。饿急了抢东西是一回事，拿枪把人赶出家门是另一回事。',
        next: 'q02',
      },
      q02: {
        prompt: '如果一条街的人不肯守你的规矩，你怎么办？',
        timeLimit: 12,
        timeoutNext: 'k08_silent',
        timeoutEffects: { flags: { meet_street: 'silent' }, affection: { lingna: -1 } },
        choices: [
          {
            text: '先问他们为什么不守，再改规矩。',
            next: 'k08_ask',
            tone: '耐心',
            effects: { flags: { meet_street: 'ask' }, affection: { kate: 1, lingna: 1 } },
          },
          {
            text: '断掉补给，让他们自己来找我谈。',
            next: 'k08_pressure',
            tone: '强硬',
            effects: { flags: { meet_street: 'pressure' }, affection: { kate: 1, lingna: -1 } },
          },
          {
            text: '不管。只要不碰我的人。',
            next: 'k08_ignore',
            tone: '收缩',
            effects: { flags: { meet_street: 'ignore' }, affection: { lingna: 1, kate: -1 } },
          },
        ],
      },
      k08_silent: {
        speaker: '玲娜',
        text: '沉默也是一种答案。只是这种答案通常要别人替你付账。',
        next: 'k09',
      },
      k08_ask: {
        speaker: '凯特',
        text: '先问，再改。听着不错。\n但你得知道，问问题的时候，对方可能在装填。',
        next: 'k09',
      },
      k08_pressure: {
        speaker: '凯特',
        text: '断补给。好。这比挨家挨户敲门省子弹。\n但饿死的人不会记得是谁改的规矩，只会记得是谁关的门。',
        next: 'k09',
      },
      k08_ignore: {
        speaker: '玲娜',
        text: '只要不碰你的人。我喜欢这句。\n不过队长，街上的事会自己走过来。你不管它，它也会来敲你的门。',
        next: 'k09',
      },
      k09: {
        speaker: '玲娜',
        text: '还有一件事。\n如果我们跟着你，打下来的东西怎么分？别跟我说按需分配，那种话我在三个组织里听过，最后都按枪口大小分。',
        next: 'q03',
      },
      q03: {
        prompt: '战利品怎么分？',
        choices: [
          {
            text: '谁扛回来的归谁，仓库只做登记。',
            next: 'k10_own',
            tone: '清楚',
            effects: { flags: { meet_loot: 'own' }, affection: { lingna: 1 } },
          },
          {
            text: '统一进仓库，出战前按任务配给。',
            next: 'k10_pool',
            tone: '集体',
            effects: { flags: { meet_loot: 'pool' }, affection: { kate: 1 } },
          },
          {
            text: '先活下来，剩下的到时候再说。',
            next: 'k10_later',
            tone: '回避',
            effects: { flags: { meet_loot: 'later' } },
          },
        ],
      },
      k10_own: {
        speaker: '玲娜',
        text: '记名。行，这个我听得懂。\n那我的东西谁都不许翻，包括你。',
        next: 'k11',
      },
      k10_pool: {
        speaker: '凯特',
        text: '统一仓库。可以。\n但登记的人不能既管账又管钥匙。这一点写下来。',
        next: 'k11',
      },
      k10_later: {
        speaker: '凯特',
        text: '到时候再说通常意味着到时候会打起来。\n行，先记着，但你最好想清楚。',
        next: 'k11',
      },
      k11: {
        speaker: '凯特',
        text: '最后一件事。\n你说要去土地管理部买房。那地方我路过过，柜台后面的人只认两样东西：旧契，还有现钱。\n你有多少？',
        next: 'k12',
      },
      k12: {
        speaker: '队长',
        text: '四千二。够一间偏僻的旧仓库。',
        next: 'k13',
      },
      k13: {
        speaker: '玲娜',
        text: '四千二……听说城北那几间没人要的房子，够。\n不过别急着高兴。买了房还得有床、有灯、有能上锁的门。\n她把 AR 挎到身前。\n带路吧，队长。我还没看过我们的房子。',
        next: 'k14',
      },
      k14: {
        speaker: '凯特',
        text: '等等。\n她抬起下巴，看了看街对面那些半开的窗户。\n先说好：我跟着你，不是因为你写得好。是因为你至少敢把‘规矩’两个字写在自己头上。\n别让我后悔。',
        next: 'k15',
      },
      k15: {
        speaker: '队长',
        text: '不会。\n走吧。土地管理部还开着门。',
        effects: {
          party: ['kate', 'lingna'],
          partyGear: { kate: { main: 'sr762', side: 'p9' }, lingna: { main: 'ar556', side: 'smg45' } },
          flags: { recruited_kate: true, recruited_lingna: true, opening_meet_done: true, opening_answer: 'meet' },
          affection: { kate: 1, lingna: 1 },
          planNode: 'squad_formed',
        },
        next: 'k16',
      },
      k16: {
        text: '三个人沿着市场街往东走。\n凯特走在最前面，玲娜落后半步，时不时回头看一眼摊位上的人。你把枪背到身后，让手空出来。\n前面的路口，一栋掉漆的三层楼挂着褪色的牌子：Asaka 土地管理部。',
        end: true,
        nextNode: 'squad_formed',
        effects: { mission: { complete: 'opening_meet', start: 'opening_home' } },
        summaryText: '凯特和玲娜入队。她们不认同你全部的想法，但愿意先跟你走一段。\n前面那栋掉漆的三层楼，就是土地管理部。',
      },
    },
  },

  /* ==========================================================
     三 · 买房（土地管理部登记大厅）
     ========================================================== */
  'asaka.purchase': {
    id: 'asaka.purchase',
    title: '序章 · 一间没人要的房子',
    start: 'p01',
    // 谈价开始前还没买房：关键帧写 squad_formed，等章节结束再写 base_purchased。
    autoSaveNode: 'squad_formed',
    requires: { party: ['kate', 'lingna'] },
    summary: {
      title: '房契',
      text: '一张没有盖章的房契，三个人的名字。办事员说这房子没人要；你说，现在有人要了。',
    },
    nodes: {
      p01: {
        text: '登记大厅里只有两盏灯亮着。柜台后面的人正在用胶水粘一张撕开的价目表，抬头看了你们一眼，又低头继续粘。\n墙上挂着一张城北地图，图钉掉了大半，剩下的地方用铅笔画满了叉。',
        next: 'p02',
      },
      p02: {
        speaker: '办事员',
        text: '买房？\n他放下胶水，把手在裤子上擦了擦。\n城北还有几处没人要的。一栋两层，带院子，旧仓库改的。\n价钱不便宜，而且不赊账。你们确定？',
        next: 'p03',
      },
      p03: {
        speaker: '玲娜',
        text: '先看看契。',
        next: 'p04',
      },
      p04: {
        speaker: '办事员',
        text: '契在这儿。三条街以外，靠西墙，门牌被拆了，找的时候看院墙缺口。\n他把一张泛黄的纸推到柜台上，手指压住一角。\n两千八。现钱。契上写谁的名字你们自己商量。',
        next: 'q01',
      },
      q01: {
        prompt: '两千八。你准备怎么谈？',
        choices: [
          {
            text: '先问城北还有多少人愿意住。',
            next: 'p05_ask',
            tone: '试探',
            effects: { flags: { purchase_open: 'ask' } },
          },
          {
            text: '直接还价：那一片没人要。',
            next: 'p05_haggle',
            tone: '强硬',
            effects: { flags: { purchase_open: 'haggle' } },
          },
          {
            text: '不还价。问清楚产权和欠税。',
            next: 'p05_terms',
            tone: '稳妥',
            effects: { flags: { purchase_open: 'terms' } },
          },
        ],
      },
      p05_ask: {
        speaker: '办事员',
        text: '愿意住的？\n他笑了一下，笑得很短。\n上个月走了七户。剩下的都在等下一班车。你们要是买下来，就是这条街上唯一一户新住户。',
        next: 'p06',
      },
      p05_haggle: {
        speaker: '办事员',
        text: '没人要，所以便宜。没人要，所以也没人修。\n他把契往回收了收。\n按没人要的价，两千八。不能再低。',
        effects: { flags: { purchase_price_round1: 2800 } },
        next: 'p06',
      },
      p05_terms: {
        speaker: '办事员',
        text: '产权清楚，旧契还在档。欠税三年，加起来一百二。\n你们要是肯接这笔账，我可以在总价里抵掉一半。两千八，写清楚了。',
        next: 'p06',
      },
      p06: {
        speaker: '凯特',
        text: '她一直没有说话，这时才把契拿起来，对着灯看了一会儿。\n纸是真的。章是旧的。\n不过办事员，你这价目表是九年前的。九年前的价，今天还认？',
        next: 'p07',
      },
      p07: {
        speaker: '办事员',
        text: '认。也只认到月底。\n他把手收回去，交叉放在柜台上。\n上面说要清理城北的空置房，下个月开始统一封存。你们现在买，还来得及。',
        next: 'q02',
      },
      q02: {
        prompt: '最后一步。怎么付？',
        choices: [
          {
            text: '按谈好的价付清，契上写三个人的名字。',
            next: 'p08_full',
            tone: '公平',
            effects: {
              credits: -2800,
              affection: { kate: 1, lingna: 1 },
            },
          },
          {
            text: '先付一半，剩下的用接下来的活抵。',
            next: 'p08_debt',
            tone: '务实',
            effects: {
              credits: -1400,
              affection: { lingna: 1 },
            },
          },
          {
            text: '私下把两百塞进办事员袖口，让他把账做低。',
            next: 'p08_bribe',
            tone: '灰色',
            effects: {
              credits: -2200,
              flags: { purchase_bribed: true },
              affection: { kate: -1 },
            },
          },
        ],
      },
      p08_full: {
        speaker: '办事员',
        text: '三个人的名字。\n他一笔一笔写，写得很慢。\n行。房契一式两份，你们一份，档里一份。别弄丢了。补办要钱，而且很麻烦。',
        next: 'p09',
      },
      p08_debt: {
        speaker: '办事员',
        text: '欠一半。\n他在契角上按了个指印。\n我不催。但下个月封存的时候，欠款的房子优先封。你们自己看着办。',
        effects: { flags: { home_debt: 1400 } },
        next: 'p09',
      },
      p08_bribe: {
        speaker: '办事员',
        text: '他把钱收进袖子，动作熟练得像收过很多次。\n两千二。账上写的是旧契折价。\n……你们最好别到处说。也别再来找我第二次。',
        next: 'p09',
      },
      p09: {
        speaker: '凯特',
        text: '凯特在门口等你。她没有问价，只问了一句：\n契上写了几个人的名字？',
        next: 'q03',
      },
      q03: {
        prompt: '你怎么回答？',
        choices: [
          {
            text: '三个。你们的也写了。',
            next: 'p10_three',
            tone: '坦白',
            effects: { flags: { deed_three: true }, affection: { kate: 1, lingna: 1 } },
          },
          {
            text: '先写我的。以后再加。',
            next: 'p10_one',
            tone: '保留',
            effects: { flags: { deed_one: true }, affection: { kate: -1 } },
          },
        ],
      },
      p10_three: {
        speaker: '凯特',
        text: '她看了你一会儿，把枪背带重新扣好。\n好。那我今晚可以睡在自己家里了。',
        next: 'p11',
      },
      p10_one: {
        speaker: '玲娜',
        text: '玲娜从后面跟上来，正好听见，笑了一声。\n先写你的。行啊，反正门锁也是你的。\n凯特没笑。',
        next: 'p11',
      },
      p11: {
        speaker: '队长',
        text: '钥匙给我。\n今天开始，这里叫据点。\n大厅放仓库，电脑放流动信用点，门是出战口——谁想进来，得先问过我们。',
        effects: {
          home: { purchased: true, price: 2800, node: 'base_purchased' },
          flags: { base_purchased: true, base_ready: false },
          planNode: 'base_purchased',
        },
        next: 'p12',
      },
      p12: {
        text: '钥匙串上只有两把钥匙，一把开院门，一把开大厅。\n你们走出登记大厅的时候，天已经暗了。市场街的灯一盏一盏亮起来，风里有一点煤烟味。\n玲娜把钥匙挂在手指上转了一圈：走吧，队长。去看看我们的墙。',
        end: true,
        nextNode: 'base_purchased',
        effects: { mission: { advance: 'opening_home', stage: 3 } },
        summaryText: '房契上写了三个人的名字。城北那间没人要的旧仓库，从今天起是你们的据点。\n天已经暗了，巷子尽头的那扇门还锁着。',
      },
    },
  },

  /* ==========================================================
     四 · 第一晚（住所内，进门触发一次）
     ========================================================== */
  'asaka.firstnight': {
    id: 'asaka.firstnight',
    title: '序章 · 第一晚',
    start: 'f01',
    autoSaveNode: 'base_purchased',
    summary: {
      title: '第一根枝',
      text: '房子是空的，门能锁上。你们把枪靠在墙边，第一次有了能回去的地方。',
    },
    nodes: {
      f01: {
        text: '（空房子。旧木箱，落灰的终端，窗外的围墙。玲娜已经蹲上箱子，凯特在查门框。）',
        next: 'f02',
      },
      f02: {
        speaker: '凯特',
        text: '门框变形了。窗子得从里面钉死，留条缝。\n（她没抬头）半夜有人砸门，就靠这些小事。',
        next: 'f03',
      },
      f03: {
        speaker: '玲娜',
        text: '终端还能亮。\n（她挥手拨开灰）上面只有信用点。以后归你看？',
        next: 'q01',
      },
      q01: {
        prompt: '第一晚，先做什么？',
        choices: [
          {
            text: '和玲娜一起把终端接上电。',
            next: 'f04_lingna',
            tone: '靠近',
            effects: { affection: { lingna: 1 } },
          },
          {
            text: '陪凯特检查门窗和院墙。',
            next: 'f04_kate',
            tone: '稳妥',
            effects: { affection: { kate: 1 } },
          },
          {
            text: '一个人把大箱子推到墙边，先整理装备。',
            next: 'f04_alone',
            tone: '独处',
            effects: { flags: { opening_alone: true } },
          },
        ],
      },
      f04_lingna: {
        speaker: '玲娜',
        text: '（屏幕闪了一下）看，它还记得自己是谁。\n（她敲了两下键盘，停住）你写的那些东西里，有没有一句是写给活人的？',
        next: 'q02_lingna',
      },
      q02_lingna: {
        prompt: '她没起身。收音机里还有半张唱片。',
        choices: [
          {
            text: '留下来，陪她坐一会儿。',
            next: 'f04_lingna_close',
            tone: '靠近',
            requires: { affectionMin: { lingna: 3 } },
            effects: { affection: { lingna: 1 }, flags: { firstnight_lingna: true } },
          },
          {
            text: '问她为什么愿意留下。',
            next: 'f04_lingna_why',
            tone: '试探',
            effects: { flags: { firstnight_asked_lingna: true } },
          },
          {
            text: '让她早点睡，明天还要出门。',
            next: 'f05_lingna',
            tone: '克制',
          },
        ],
      },
      f04_lingna_why: {
        speaker: '玲娜',
        text: '（她把键盘往前推）你有一句，我以前没听过。不是我会保护你，也不是跟着我有肉吃。是规矩要先约束写规矩的人。\n（她看你）我想看看，说这种话的人能撑到第几天。\n（又回到刚才）所以，有没有一句是写给活人的？',
        next: 'f05_lingna',
      },
      f04_lingna_close: {
        speaker: '玲娜',
        text: '（她往桌边挪了挪，让你坐。收音机声音拧得很小）就坐一会儿。\n（你们没说话。她的手停在桌沿，离你只有一点。）',
        next: 'f05_lingna',
      },
      f05_lingna: {
        speaker: '队长',
        text: '有。\n活着的人不用等人来救。他们只需要一条能走的规矩。',
        next: 'f06',
      },
      f04_kate: {
        speaker: '凯特',
        text: '（门轴上油，窗子钉好，院墙用废车堵上）这里能守。就一扇门，被围住没退路。\n（她拍掉手上的灰）别把人都带出去。留一个看家。',
        next: 'q02_kate',
      },
      q02_kate: {
        prompt: '她坐在门槛上，没回头。',
        choices: [
          {
            text: '在她旁边坐下，再待一会儿。',
            next: 'f04_kate_close',
            tone: '靠近',
            requires: { affectionMin: { kate: 3 } },
            effects: { affection: { kate: 1 }, flags: { firstnight_kate: true } },
          },
          {
            text: '问她刚才检查门框时在想什么。',
            next: 'f04_kate_why',
            tone: '试探',
            effects: { flags: { firstnight_asked_kate: true } },
          },
          {
            text: '把门关上，让她去睡。',
            next: 'f05_kate',
            tone: '克制',
          },
        ],
      },
      f04_kate_why: {
        speaker: '凯特',
        text: '（她敲敲门框）想以前那间房子。也有一扇门。后来被人从外面踹开了。\n（她回头）别嫌我烦。门得天天看。',
        next: 'f05_kate',
      },
      f04_kate_close: {
        speaker: '凯特',
        text: '（她让出半级台阶）坐。别说话。\n（你们看街对面那盏灯）今晚的月亮，好像比昨天圆。',
        next: 'f05_kate',
      },
      f05_kate: {
        speaker: '凯特',
        text: '（她起身拍灰）行，今晚就这样。明天你要是把队伍带进死路，我第一个骂你。\n（走到门边，停了下）不过……这扇门是我们自己的。',
        next: 'f06',
      },
      f04_alone: {
        text: '（你把箱子推到墙边，一件件摆好。凯特在查门锁，玲娜在终端前。没人说话。屋里第一次有了放回原处的声音。）',
        next: 'f06',
      },
      f06: {
        speaker: '玲娜',
        text: '（她跳下箱子，走到窗边）外面有人。\n（凯特的手已经放在枪上。你们看向窗外——只有风。）',
        next: 'f07',
      },
      f07: {
        speaker: '凯特',
        text: '是风。\n（她把手拿开）但她说得对。以后每天都会有人从这条街过。有些只是路过，有些不是。',
        next: 'f08',
      },
      f08: {
        speaker: '队长',
        text: '门要能锁，枪要能拿，人要能回来。大箱子当仓库，终端记账。\n至于现在——',
        effects: {
          flags: { base_ready: true, opening_done: true },
          planNode: 'base_purchased',
          mission: { complete: 'opening_home', start: 'first_deployment' },
        },
        next: 'f09',
      },
      f09: {
        speaker: '玲娜',
        text: '现在睡觉。\n（她裹上外套，占了椅子）我值夜。谁打呼噜，我记一辈子。',
        next: 'f10',
      },
      f10: {
        text: '（灯关了。只剩终端的一点光和远处的探照灯。枪在墙边，门在身后。）',
        end: true,
        nextNode: 'base_purchased',
        summaryText: '据点建立。从今天起，每次活着回来，都要回到这里。',
      },
    },
  },
  /* ==========================================================
     五 · 第一次出击前（据点，天亮）
     ========================================================== */
  'asaka.first_deployment': {
    id: 'asaka.first_deployment',
    title: '第一章 · 把名字挂上门口',
    start: 'd01',
    autoSaveNode: 'base_purchased',
    requires: { party: ['kate', 'lingna'] },
    summary: {
      title: '第一次出门',
      text: '你把第一次出门说成一次普通的巡逻。凯特信了一半，玲娜一个字都没信。\n但门还是要开。',
    },
    nodes: {
      d01: {
        text: '天亮得很慢。窗缝里先透进一层灰白，然后才听见街上的推车声。\n凯特把昨晚烧开的水倒进三个杯子，最后一杯放在你手边，没说话。\n玲娜已经坐在终端前，屏幕上是一张被放大的巡逻路线图。',
        next: 'd02',
      },
      d02: {
        speaker: '凯特',
        text: '你昨晚说明天开始。现在是明天了。\n她抿了一口水，皱了皱眉。\n先说明白：第一次出门，我不指望你带我们打赢谁。我只想知道，你打算让我们怎么回来。',
        next: 'd03',
      },
      d03: {
        speaker: '玲娜',
        text: '尼珀斯尔在城北有一条巡逻线。三个人，一辆车，每四十分钟过一次旧检查站。\n她用指节敲了敲屏幕。\n车上有货。箱子的封条是新的，印的不是尼珀斯尔的标记。',
        next: 'd04',
      },
      d04: {
        speaker: '队长',
        text: '第一次出门，不打据点，不占地方。\n我们只做一件事：让他们知道这条街上有人会还手。\n但还手不等于送死。',
        next: 'd05',
      },
      d05: {
        speaker: '凯特',
        text: '说得好听。\n她把杯子放下，声音比刚才快。\n巡逻线就三个人。我架在旧水塔上，玲娜从侧面压过去，你把车胎打掉。五分钟，够不够？',
        next: 'd06',
      },
      d06: {
        speaker: '玲娜',
        text: '不够。\n她没抬头。\n车上有货，就可能有增援。我们不知道他们多久发一次报。先看，再打。或者只打一半，留一半回去报信——让他们自己把恐惧带回去。',
        next: 'q01',
      },
      q01: {
        prompt: '第一次出门，你打算怎么打？',
        timeLimit: 12,
        timeoutNext: 'd07_silent',
        timeoutEffects: { flags: { first_route: 'silent' }, affection: { kate: -1 } },
        choices: [
          {
            text: '打。按凯特的方案，快进快出。',
            next: 'd07_hit',
            tone: '激进',
            effects: { flags: { first_route: 'hit' }, affection: { kate: 2, lingna: -1 } },
          },
          {
            text: '先侦察。看清楚他们怎么换班。',
            next: 'd07_scout',
            tone: '谨慎',
            effects: { flags: { first_route: 'scout' }, affection: { lingna: 2, kate: -1 } },
          },
          {
            text: '绕开。第一次出门，不该用命试。',
            next: 'd07_avoid',
            tone: '保守',
            effects: { flags: { first_route: 'avoid' }, affection: { lingna: 1 } },
          },
        ],
      },
      d07_silent: {
        speaker: '凯特',
        text: '又不说话。\n她把杯子往桌上一磕。\n行啊。第一次出门，队长连个方向都不给。那我们就跟着你走，走到哪算哪。\n玲娜看了你一眼，什么也没说，把路线图收了起来。',
        next: 'd08',
      },
      d07_hit: {
        speaker: '凯特',
        text: '这才像句话。\n她已经站起来去拿枪了，走到门口又回头。\n不过听好：我说五分钟，是打完就撤。你别打上瘾。',
        next: 'd08_hit',
      },
      d07_scout: {
        speaker: '玲娜',
        text: '嗯。先看。\n她把路线图放大，手指沿着一条排水渠划过去。\n水塔视线好，但太显眼。我们先去这里。看清楚再决定谁先开第一枪。',
        next: 'd08_scout',
      },
      d07_avoid: {
        speaker: '凯特',
        text: '绕开？\n她笑了一声，不太好看。\n第一次出门就绕，第二次呢？他们迟早会知道这条街上有人买了房。\n玲娜把枪背带调紧了一点：知道，不等于现在就要让他们看见。',
        next: 'd08_avoid',
      },
      d08: {
        speaker: '队长',
        text: '今天听我的。先看，再动。\n如果看错了，就退回来，明天再看。\n凯特，你负责最后面的那双眼；玲娜，你负责最前面的那双眼。',
        next: 'd09',
      },
      d08_hit: {
        speaker: '队长',
        text: '五分钟。打完就撤。\n如果增援先到，谁都不许回头救人。包括我。\n这句话你们记住，等会儿别跟我吵。',
        next: 'd09',
      },
      d08_scout: {
        speaker: '队长',
        text: '先看。但看清楚之后，要有人敢开第一枪。\n凯特，你负责找他们的眼睛。玲娜，你负责让他们的眼睛闭上一会儿。\n我看他们的手。',
        next: 'd09',
      },
      d08_avoid: {
        speaker: '队长',
        text: '今天绕开，不代表以后不见。\n我要知道他们多久来一次，从哪条路来，车上装的是什么。这比打掉三个人有用。\n凯特，你同意吗？',
        next: 'd09',
      },
      d09: {
        text: '玲娜把一张从巡逻车上拍下来的货运单摊在桌上。纸边被烧焦了一块，但编号还在。\n最下面一行不是尼珀斯尔的鹰徽，而是一串印刷体：\n大陆银行 · 物资结算 · 第 7 区。',
        next: 'd10',
      },
      d10: {
        speaker: '凯特',
        text: '银行？\n她凑近看了一眼，眉头皱起来。\n尼珀斯尔的巡逻车，为什么要用银行的结算单？',
        next: 'd11',
      },
      d11: {
        speaker: '玲娜',
        text: '因为车是银行的，或者货是。\n她把纸翻过来，背面还有一行小字：\n失窃自负。\n要么他们在替银行运东西，要么银行在替他们记账。两种都不干净。',
        next: 'q02',
      },
      q02: {
        prompt: '这张单据，怎么处理？',
        choices: [
          {
            text: '收好。回来再查。',
            next: 'd12_keep',
            tone: '留证',
            effects: { flags: { kept_bank_manifest: true }, affection: { lingna: 1 } },
          },
          {
            text: '烧掉。第一次出门，别节外生枝。',
            next: 'd12_burn',
            tone: '求稳',
            effects: { flags: { burned_bank_manifest: true }, affection: { kate: 1 } },
          },
          {
            text: '放回车上。让该看见的人看见。',
            next: 'd12_plant',
            tone: '算计',
            effects: { flags: { planted_bank_manifest: true } },
          },
        ],
      },
      d12_keep: {
        speaker: '玲娜',
        text: '她把单据折成四折，塞进内袋。\n我留着。不是为了告谁，是为了以后有人问‘你们怎么知道’的时候，我能把纸拍在他脸上。',
        next: 'd13',
      },
      d12_burn: {
        speaker: '凯特',
        text: '她拿过单据，在烟灰缸里点着，看着它烧到手指才松。\n第一次出门，知道得越少，回来得越快。\n玲娜没反对，只把灰拨平。',
        next: 'd13',
      },
      d12_plant: {
        speaker: '队长',
        text: '放回去。别让尼珀斯尔知道我们看过。\n让银行自己发现货少了，比我们拿着纸去问有用。\n玲娜看了你一会儿：你比我想的会算计。',
        next: 'd13',
      },
      d13: {
        text: '出门前，三个人在门厅里最后一次检查装备。\n凯特拉了拉你的背心带子，确认插板没有移位；玲娜把两个弹匣塞进你的胸挂，什么也没说。\n门外的街很安静。安静得像有人提前把声音收走了。',
        next: 'q03',
      },
      q03: {
        prompt: '推开门之前，你最后看了一眼谁？',
        choices: [
          {
            text: '凯特。她站在门边，手指在枪机上来回摩。',
            next: 'd14_kate',
            tone: '默契',
            effects: { affection: { kate: 1 }, flags: { first_look: 'kate' } },
          },
          {
            text: '玲娜。她已经在看街对面那扇半开的窗。',
            next: 'd14_lingna',
            tone: '默契',
            effects: { affection: { lingna: 1 }, flags: { first_look: 'lingna' } },
          },
          {
            text: '门外。看路线，看阴影，看哪里能退。',
            next: 'd14_road',
            tone: '专注',
            effects: { flags: { first_look: 'road' } },
          },
        ],
      },
      d14_kate: {
        speaker: '凯特',
        text: '看我干什么？\n她别过脸，耳朵却动了一下。\n……看路。我就在你后面。别回头，回头会慢半拍。',
        next: 'd15',
      },
      d14_lingna: {
        speaker: '玲娜',
        text: '那扇窗有问题。\n她收回目光。\n但也可能只是有人晾衣服。走吧。我会替你看后面。',
        next: 'd15',
      },
      d14_road: {
        speaker: '队长',
        text: '路线记住：出门右转，沿墙走，过两个路口进排水渠。\n回来的路只有一条。如果走散了，就回这里。',
        next: 'd15',
      },
      d15: {
        text: '门轴响了一声。\n城北的街在你们面前展开：卖水的老太太、蹲在路边修车的小孩、远处检查站还没熄的灯。\n没有人看你们。但你知道，从今天起，会有人开始看。',
        end: true,
        nextNode: 'first_deployment',
        effects: {
          flags: { first_deployment_briefed: true },
          mission: { advance: 'first_deployment', stage: 1 },
        },
        summaryText: '第一次出击的方向定了。你们推开门，走进城北的早晨。\n下一步：从大门出战，按计划打掉巡逻线或摸清它。',
      },
    },
  },

  /* ==========================================================
     六 · 第一次回来（据点，夜里）
     ========================================================== */
  'asaka.after_first': {
    id: 'asaka.after_first',
    title: '第一章 · 回来的人',
    start: 'a01',
    autoSaveNode: 'first_deployment',
    requires: { party: ['kate', 'lingna'] },
    summary: {
      title: '第一次回来',
      text: '三个人都回来了。枪还在，门还锁得上。\n但你在巡逻车的货箱里看见了一枚不该出现在这里的印章。',
    },
    nodes: {
      a01: {
        text: '回到据点的时候，天已经黑透了。\n凯特把狙击枪往墙边一靠，坐在门槛上，很久没有动。玲娜先检查了门锁，然后才摘下耳塞。\n屋子里有一股火药和汗混在一起的味道。',
        next: 'a02',
      },
      a02: {
        speaker: '凯特',
        text: '别看我。我没受伤。\n她把手套扯下来，指节上有一道被弹片划开的口子，血已经干了。\n……好吧，擦了一下。你那边的洞比我大。',
        next: 'a03',
      },
      a03: {
        speaker: '玲娜',
        text: '车上的货不是尼珀斯尔的。\n她把一只从货箱里带回来的封条放在桌上。封条是深蓝色的，边缘压着一枚小小的金印。\n我见过这个印。大陆银行，第七区结算处。',
        next: 'a04',
      },
      a04: {
        speaker: '队长',
        text: '说清楚。',
        next: 'a05',
      },
      a05: {
        speaker: '玲娜',
        text: '尼珀斯尔的巡逻车，替银行运东西。\n她看着你，语速很慢。\n要么他们缺钱，要么银行在替他们发工资。无论哪一种，我们在街上打的那个人，可能只是替别人看门的。',
        next: 'q01',
      },
      q01: {
        prompt: '这枚封条，你准备怎么办？',
        choices: [
          {
            text: '顺着封条查下去。银行不会无缘无故给巡逻车发货。',
            next: 'a06_trace',
            tone: '追查',
            effects: { flags: { after_first: 'trace', factory_lead: true }, affection: { lingna: 1 } },
          },
          {
            text: '先不管。把伤员处理好，把门修好。',
            next: 'a06_heal',
            tone: '务实',
            effects: { flags: { after_first: 'heal' }, affection: { kate: 1 } },
          },
          {
            text: '拿去问尼珀斯尔的人。看他们怎么解释。',
            next: 'a06_ask',
            tone: '强硬',
            effects: { flags: { after_first: 'ask', factory_lead: true }, affection: { kate: 1, lingna: -1 } },
          },
        ],
      },
      a06_trace: {
        speaker: '玲娜',
        text: '查，可以。但别从银行两个字查起。\n她把封条翻到背面，指着一串模糊的编号。\n从这串号查起。先查它送到哪儿，再查谁签收。',
        next: 'a07_trace',
      },
      a06_heal: {
        speaker: '凯特',
        text: '先把人弄干净。\n她把你按在椅子上，拿过绷带，动作不太温柔。\n你刚才在外面站了整整三秒没动。下次那三秒够你死两次。记住了。',
        next: 'a07_heal',
      },
      a06_ask: {
        speaker: '凯特',
        text: '拿这个去问尼珀斯尔？\n她吹了一声口哨，不知道是佩服还是嘲讽。\n他们会说这是缴获，然后顺手把我们也缴了。行，你要去，我陪。但我先说好：我不负责讲道理。',
        next: 'a07_ask',
      },
      a07_trace: {
        speaker: '队长',
        text: '明天，玲娜去城里打听编号。凯特留在家里看门。\n我不管这枚封条最后指向谁，先弄清楚谁在付钱。',
        next: 'a08',
      },
      a07_heal: {
        speaker: '队长',
        text: '先活着，再算账。\n门轴明天换，窗子再加一道。封条先锁进箱子。\n玲娜，你做记录；凯特，你盯着街口。',
        next: 'a08',
      },
      a07_ask: {
        speaker: '队长',
        text: '明天我带着它去城西北的货运站。不找他们的官，找一个会说话的人。\n凯特，你在我后面五百米。如果谈崩了，别冲进来，先带玲娜走。',
        next: 'a08',
      },
      a08: {
        text: '夜深了。\n凯特靠在门边，把受伤的手搭在膝盖上，眼睛半闭着；玲娜在桌上写东西，笔尖很轻。\n你站在窗边，看见街对面那盏路灯下站着一个人。他抬头看了这边一眼，又慢慢走开。',
        next: 'a09',
      },
      a09: {
        speaker: '队长',
        text: '从今晚起，门口留一盏灯。\n不是为了照亮街，是为了让街上的人知道，这里有人醒着。',
        next: 'q02',
      },
      q02: {
        prompt: '今晚，你想和谁说一句多余的话？',
        choices: [
          {
            text: '对凯特说：今天最后那一枪，你没打偏。',
            next: 'a10_kate',
            tone: '直白',
            requires: { affectionMin: { kate: 3 } },
            effects: { affection: { kate: 1 }, flags: { after_first_words: 'kate' } },
          },
          {
            text: '对玲娜说：谢谢你看住了后面。',
            next: 'a10_lingna',
            tone: '直白',
            requires: { affectionMin: { lingna: 3 } },
            effects: { affection: { lingna: 1 }, flags: { after_first_words: 'lingna' } },
          },
          {
            text: '什么也不说，把灯点上。',
            next: 'a10_silent',
            tone: '沉默',
            effects: { flags: { after_first_words: 'silent' } },
          },
        ],
      },
      a10_kate: {
        speaker: '凯特',
        text: '她没睁眼，过了两秒才说：\n……最后一枪是补枪。你数错了。\n又过了一会儿。\n不过，谢谢。',
        next: 'a11',
      },
      a10_lingna: {
        speaker: '玲娜',
        text: '她笔尖停了一下。\n后面本来就是我该看的。\n她把纸翻了一页。\n不过你说了，我记住了。',
        next: 'a11',
      },
      a10_silent: {
        text: '你点上门灯，把门闩落下。\n凯特睁开一只眼看了看灯光，玲娜把写好的纸压在杯子下面。\n没有人问那张纸上写了什么。',
        next: 'a11',
      },
      a11: {
        speaker: '玲娜',
        text: '她把那张纸翻过来。背面是一张从巡逻车上撕下来的货运单。\n签收人：布克尔·谢廖沙顿。尼珀斯尔在城西北有个工厂，NF-17C。\n车是从那里开出来的。他替银行看门，也替自己留了东西。',
        effects: { flags: { factory_lead: true }, mission: { start: 'factory_job' } },
        next: 'a12',
      },
      a12: {
        text: '你把货运单折好，放进内袋。\n窗外的人已经走远了。门灯在风里晃了一下，没有灭。\n城西北的工厂在地图上只是一个灰点。但那个灰点里有谢廖沙顿，也有一笔账。',
        end: true,
        nextNode: 'first_deployment',
        summaryText: '第一次行动回来了。三个人都在。\n下一步：回据点，准备突袭城西北的 NF-17C 工厂。',
      },
    },
  },
  /* ==========================================================
     七 · NF-17C 工厂（出击前）
     ========================================================== */
  'asaka.factory_brief': {
    id: 'asaka.factory_brief',
    title: '第一章 · 铁与账本',
    start: 'h01',
    autoSaveNode: 'first_deployment',
    requires: { party: ['kate', 'lingna'], flags: { factory_lead: true } },
    summary: {
      title: '工厂',
      text: '城西北的工厂在地图上只是一个灰点。\n你们把它的每一道门都画了一遍，还是不知道门后面有什么。',
    },
    nodes: {
      h01: {
        text: '据点里多了一张从土地管理部抄来的旧厂区图。\n玲娜把它铺在桌上，用杯子压住四个角。凯特蹲在旁边，把弹匣一个一个摆到图边上。\nNF-17C。玲娜说，尼珀斯尔在城西北的旧化工厂。三道门，两个装卸区，一个生活区。',
        next: 'h02',
      },
      h02: {
        speaker: '凯特',
        text: '生活区？\n她抬起头。\n工厂里住人？\n玲娜用铅笔点了点图上的几排小方块：家属区。工人、技术员、守卫的家人。情报里写的。',
        next: 'h03',
      },
      h03: {
        speaker: '玲娜',
        text: '谢廖沙顿在那里。\n她把一张模糊的照片推到桌子中间。照片上是一个穿外骨骼的男人，站在厂房门口，面罩没有戴。\n尼珀斯尔的领导之一。管生产，也管处决。货运单上所有货都是他签收的。',
        next: 'h04',
      },
      h04: {
        speaker: '队长',
        text: '这次不是巡逻线。\n里面有守卫、有外骨骼、有家属区。我们只有三个人。\n所以先把怎么进去和怎么出来定下来，再谈打谁。',
        next: 'q01',
      },
      q01: {
        prompt: '工厂有三道门。你打算从哪进？',
        timeLimit: 12,
        timeoutNext: 'h05_silent',
        timeoutEffects: { flags: { factory_route: 'silent' }, affection: { kate: -1 } },
        choices: [
          {
            text: '走排水渠。先摸进厂房，再找谢廖沙顿。',
            next: 'h05_drain',
            tone: '潜入',
            effects: { flags: { factory_route: 'drain' }, affection: { lingna: 2 } },
          },
          {
            text: '正门破袭。快进快出，打掉指挥层。',
            next: 'h05_front',
            tone: '强攻',
            effects: { flags: { factory_route: 'front' }, affection: { kate: 2, lingna: -1 } },
          },
          {
            text: '先断电源和通讯，让他们自己乱。',
            next: 'h05_cut',
            tone: '算计',
            effects: { flags: { factory_route: 'cut' }, affection: { kate: 1, lingna: 1 } },
          },
        ],
      },
      h05_silent: {
        speaker: '凯特',
        text: '又来了。\n她把弹匣往桌上一推。\n队长，你每次不说话，最后都是我们替你选。行，这次我先说：正门。你要是不拦，我就当你也同意。\n玲娜没有抬头：他没同意。他只是还没想好。',
        next: 'h06',
      },
      h06: {
        speaker: '队长',
        text: '都不对。\n我把手指按在排水渠的入口上。\n从渠里进去，但只在厂房外面停。看清楚再决定打不打。凯特，你留在渠口，给我们留一条退路。\n凯特盯了我一会儿，把弹匣收回去：行。这次听你的。',
        next: 'h07',
      },
      h05_drain: {
        speaker: '玲娜',
        text: '排水渠能进厂房，但只能两个人并排。\n她用铅笔沿着渠线画了一条细线。\n进去之后没有退路。前面的人要是倒了，后面的人只能踩过去。\n凯特看了你一眼：你走前面还是我走前面？',
        next: 'h06_drain',
      },
      h05_front: {
        speaker: '凯特',
        text: '正门。好。\n她把狙击枪横在膝上，语速快起来。\n我先打掉岗楼，玲娜压住院墙，你带炸药过大门。五分钟。五分钟之后不管打没打完，都撤。\n玲娜冷冷地补了一句：五分钟够你死三次。',
        next: 'h06_front',
      },
      h05_cut: {
        speaker: '玲娜',
        text: '断电。\n她点头，第一次没有反对。\n厂房会黑，通讯会断，他们的外骨骼也会失去一部分辅助。但生活区会一起黑。家属区里有老人和孩子。\n她看着你：你确定要按这个开关？',
        next: 'h06_cut',
      },
      h06_drain: {
        speaker: '队长',
        text: '我走前面。凯特在中间，玲娜殿后。\n进去之后不许开灯，不许喊名字。看到谢廖沙顿之前，谁都不许先开枪。',
        next: 'h07',
      },
      h06_front: {
        speaker: '队长',
        text: '五分钟。但第一分钟用来找掩体，不是用来冲。\n凯特打岗楼，玲娜压院墙，我过大门。谁倒下，剩下的人继续打，不回头。',
        next: 'h07',
      },
      h06_cut: {
        speaker: '队长',
        text: '断电源，但不断生活区。只切厂房和通讯。\n玲娜，你负责找总闸；凯特，你盯着生活区那扇门。里面的人要是往外跑，不要开枪。',
        next: 'h07',
      },
      h07: {
        speaker: '玲娜',
        text: '还有一件事。\n她把工厂图翻到背面，上面贴着一张货运单的复印件。\n所有货都从银行来，所有签收都是谢廖沙顿。他不是替尼珀斯尔看门。他是在替银行看一条生产线。\n凯特皱起眉：那银行为什么不自己管？\n因为脏。玲娜说。',
        next: 'q02',
      },
      q02: {
        prompt: '如果家属区的人挡在路上，怎么办？',
        choices: [
          {
            text: '绕开。他们不是目标。',
            next: 'h08_around',
            tone: '克制',
            effects: { flags: { factory_civ: 'around' }, affection: { kate: 1 } },
          },
          {
            text: '先控制住，不伤人，等打完再放。',
            next: 'h08_control',
            tone: '务实',
            effects: { flags: { factory_civ: 'control' }, affection: { lingna: 1 } },
          },
          {
            text: '不管。挡路的就是敌人。',
            next: 'h08_ignore',
            tone: '冷硬',
            effects: { flags: { factory_civ: 'ignore' }, affection: { kate: -2, lingna: -2 } },
          },
        ],
      },
      h08_around: {
        speaker: '凯特',
        text: '绕开。\n她重复了一遍，像在确认你不是在说漂亮话。\n行。但绕路会多花时间。多花的时间可能够谢廖沙顿穿上那套甲。',
        next: 'h09',
      },
      h08_control: {
        speaker: '玲娜',
        text: '控制住。不伤人。\n她点头。\n我可以做。但我要先说清楚：如果他们先开枪，我不会站着挨打。',
        next: 'h09',
      },
      h08_ignore: {
        speaker: '凯特',
        text: '她没说话，只是把弹匣收进胸挂，动作比刚才重。\n玲娜看了你一会儿。\n挡路的就是敌人。她重复了一遍，那打完以后，别回头看。',
        next: 'h09',
      },
      h09: {
        text: '出门前，三个人在门厅里检查装备。\n凯特把狙击枪的镜盖打开又合上；玲娜把两个弹匣塞进你的胸挂；你把工厂图折成四折，放进内袋。\n门外的天还没亮。',
        next: 'q03',
      },
      q03: {
        prompt: '出发前，你想对谁说一句什么？',
        choices: [
          {
            text: '对凯特：五分钟之后，不管打没打完，我都出来。',
            next: 'h10_kate',
            tone: '承诺',
            requires: { affectionMin: { kate: 4 } },
            effects: { affection: { kate: 1 } },
          },
          {
            text: '对玲娜：总闸交给你。你比我稳。',
            next: 'h10_lingna',
            tone: '托付',
            requires: { affectionMin: { lingna: 4 } },
            effects: { affection: { lingna: 1 } },
          },
          {
            text: '什么也不说。把门打开。',
            next: 'h10_silent',
            tone: '沉默',
            effects: { flags: { factory_silent: true } },
          },
        ],
      },
      h10_kate: {
        speaker: '凯特',
        text: '她看了你一会儿，把镜盖合上。\n你上次也这么说。\n她走到门口，背对着你。\n行。我等你五分钟。第六分钟我进去找你。到时候别嫌我踩到你。',
        next: 'h11',
      },
      h10_lingna: {
        speaker: '玲娜',
        text: '她把总闸的草图折好，塞进袖口。\n稳不稳，要等断完电才知道。\n她走到门口，停了一下。\n你也是。别在厂房里站太久。',
        next: 'h11',
      },
      h10_silent: {
        text: '你拉开门。冷风从门缝里灌进来。\n凯特先走出去，玲娜跟在你身后，把门轻轻带上。\n没有人再说话。',
        next: 'h11',
      },
      h11: {
        text: '城西北的路比地图上更长。\n工厂的烟囱在灰蓝色的天里立着，没有冒烟。远处的围墙下停着一辆卸了一半的货车。\n玲娜压低声音：到了。',
        end: true,
        nextNode: 'first_deployment',
        effects: {
          flags: { factory_briefed: true },
          mission: { advance: 'factory_job', stage: 1 },
          credits: 300,
          items: [
            { table: 'ammo', id: '5.56', qty: 120 },
            { table: 'medical', id: 'bandage', qty: 2 },
          ],
        },
        summaryText: '工厂的路线定了。\n下一步：从大门出击，打进 NF-17C 工厂，找谢廖沙顿。',
      },
    },
  },

  /* ==========================================================
     八 · 工厂之后（回据点）
     ========================================================== */
  'asaka.factory_after': {
    id: 'asaka.factory_after',
    title: '第一章 · 画册',
    start: 'i01',
    autoSaveNode: 'first_deployment',
    requires: { party: ['kate', 'lingna'], flags: { factory_done: true } },
    summary: {
      title: '画册',
      text: '你们打掉了 NF-17C，也打掉了一个父亲。\n他留下的不是遗言，是一本画册。',
    },
    nodes: {
      i01: {
        text: '回据点的路上，没有人说话。\n耳朵里还在响，像有人把工厂的警报塞进了脑袋。凯特靠在车厢边，狙击枪横在膝上，眼睛闭着；玲娜把一只沾了灰的帆布包抱在怀里。',
        next: 'i02',
      },
      i02: {
        speaker: '凯特',
        text: '他最后没求饶。\n她睁开眼。\n外骨骼都烧成那样了，他还在骂。骂的不是我们。\n玲娜没有接话。她把帆布包放在膝盖上，拉开拉链。',
        next: 'i03',
      },
      i03: {
        speaker: '玲娜',
        text: '生活区塌了一半。\n她的声音很平。\n我们没找到那个孩子。只找到这个。\n她把一本画册放在桌上。封皮是硬纸板，边角被火烧焦了一块，上面用蜡笔画着一个穿外骨骼的人，旁边歪歪扭扭写着：爸爸。',
        next: 'i04',
      },
      i04: {
        speaker: '队长',
        text: '……谢廖沙顿的女儿？',
        next: 'i05',
      },
      i05: {
        speaker: '玲娜',
        text: '朗妮娜。七岁。\n她翻开画册。第一页是工厂的烟囱，第二页是穿外骨骼的爸爸，第三页是一家人站在一栋房子前面。\n最后一页有字。不是孩子写的。',
        next: 'i06',
      },
      i06: {
        text: '最后一页贴着一张货运单的角。旁边有一行钢笔字，写得很用力：\n赞助人：大陆银行第七区结算处。朗妮娜的学费从这笔账里出。\n下面还有一行更小的字，像是后来补的：\n等这场仗打完，就带她离开。',
        next: 'i07',
      },
      i07: {
        speaker: '凯特',
        text: '她盯着那行字看了很久，然后把手套摘下来。\n他有女儿。\n他替银行杀人，也替女儿画画。玲娜说，两件事都是真的。\n凯特抬起头：那我们呢？我们杀了他，也是真的。',
        next: 'q01',
      },
      q01: {
        prompt: '这本画册，怎么处理？',
        choices: [
          {
            text: '带走。它是账本的一部分。',
            next: 'i08_keep',
            tone: '留证',
            effects: {
              flags: { kept_sketchbook: true },
              items: [{ table: 'valuables', id: 'sketchbook', qty: 1 }],
            },
          },
          {
            text: '留在他身边。别把死人的东西带回家。',
            next: 'i08_leave',
            tone: '克制',
            effects: { flags: { left_sketchbook: true }, affection: { kate: 1 } },
          },
          {
            text: '烧掉。看了只会让人手软。',
            next: 'i08_burn',
            tone: '冷硬',
            effects: { flags: { burned_sketchbook: true }, affection: { lingna: -1 } },
          },
        ],
      },
      i08_keep: {
        speaker: '玲娜',
        text: '她把画册重新包进帆布，动作很轻。\n我会把它放在仓库最上面。不是战利品。\n凯特看了她一眼，没反对。',
        next: 'i09',
      },
      i08_leave: {
        speaker: '凯特',
        text: '留在那儿吧。\n她把画册合上，放回帆布包。\n他女儿要是还活着，会有人回去找。要是没有……\n她没说完，把包推回座位底下。',
        next: 'i09',
      },
      i08_burn: {
        text: '玲娜没有拦你。\n火苗从画册的边角舔上去，把爸爸两个字烧成黑色。凯特别过脸。\n你最好记住这一页。玲娜说，别烧完就忘了。',
        next: 'i09',
      },
      i09: {
        speaker: '玲娜',
        text: '还有一件事。\n她把一张从画册夹层里抽出来的纸摊开。是一张货运单的复印件，编号和巡逻车上那张对得上。\n第七区结算处。和银行给我们的地址是同一个。\n谢廖沙顿替银行管工厂，替银行签货，替银行养女儿。银行知道他的一切。',
        next: 'i10',
      },
      i10: {
        speaker: '队长',
        text: '所以银行也知道我们会去工厂。\n玲娜点头。\n他们知道。他们没拦。要么他们想借我们的手除掉谢廖沙顿，要么他们想看看我们能打成什么样。',
        next: 'i11',
      },
      i11: {
        speaker: '凯特',
        text: '两种都不是好消息。\n她把狙击枪背回肩上。\n现在怎么办？去银行问？他们会承认吗？\n玲娜把货运单折好：不承认。但银行的人会报价。只要报价，就说明他们有东西可卖。',
        next: 'i12',
      },
      i12: {
        speaker: '队长',
        text: '明天去城东。\n带上画册，带上封条，别带枪。\n我们去开一个账户。',
        effects: {
          flags: { factory_done: true, bank_lead: true, know_bank_serial: true },
          mission: { complete: 'factory_job', start: 'bank_job' },
        },
        next: 'i13',
      },
      i13: {
        text: '夜深了。\n画册被放在仓库最上面，或者留在了工厂的废墟里，或者已经变成一小堆灰。\n窗外的街很安静。你第一次觉得，安静也可能是一种报价。',
        end: true,
        nextNode: 'first_deployment',
        summaryText: 'NF-17C 没了。谢廖沙顿死了。\n下一步：带着画册里的编号，去城东的大陆银行，看看是谁在替这笔账签字。',
      },
    },
  },

  /* ==========================================================
     九 · 大陆银行 · 城北支行（雪乃）
     ========================================================== */
  'asaka.bank': {
    id: 'asaka.bank',
    title: '第二章 · 存款的客人',
    start: 'b01',
    autoSaveNode: 'first_deployment',
    requires: { party: ['kate', 'lingna'], flags: { bank_lead: true } },
    summary: {
      title: '账户',
      text: '你在银行开了一个账户，存进去的不是钱，是一枚不该出现在巡逻车上的封条。\n雪乃记住了你的名字——或者说，记住了你的账户余额。',
    },
    nodes: {
      b01: {
        text: '城东的大陆银行是一栋太新的楼。\n玻璃门擦得能照出街对面的破房子，门口站着两个不穿制服的守卫，枪藏在西装下面。凯特在街角停下，把狙击枪留在车里。\n我在外面。她说，你进去以后，每十分钟给我一个信号。',
        effects: { mission: { advance: 'bank_job', stage: 1 } },
        next: 'b02',
      },
      b02: {
        text: '大厅里铺着深色地毯，空气凉得不像这座城。\n柜台后面坐着三个职员，只有一个在接待客人。墙上的铜牌写着：\n大陆银行 · 存取 · 结算 · 信用 · 绝不赊欠。\n最后四个字擦得最亮。',
        next: 'b03',
      },
      b03: {
        speaker: '柜台职员',
        text: '存取业务请取号。\n他抬头看了你一眼，目光在你还沾着灰的袖口上停了一下。\n如果是贵重物品寄存，请到二楼。总经理今天在。',
        next: 'b04',
      },
      b04: {
        text: '二楼比一楼安静。走廊尽头是一扇半开的门，门里有人在打电话。\n声音很轻，语尾带着笑，和柜台那种礼貌完全不是一回事。\n……嗯，主人，这笔账我会处理好的。不会让您久等。\n你走到门口时，电话已经挂断了。',
        next: 'b05',
      },
      b05: {
        speaker: '二里缘雪乃',
        text: '欢迎。\n她站在窗边，茶色的长发用一根细簪挽着，女仆装的裙摆垂到脚踝。\n大陆银行城北支行总经理，二里缘雪乃。客人怎么称呼？\n她笑得很好看，像在欢迎一笔存款。',
        next: 'b06',
      },
      b06: {
        speaker: '队长',
        text: '我有一件东西，想请银行看看。',
        next: 'b07',
      },
      b07: {
        speaker: '二里缘雪乃',
        text: '她把封条接过去，没有立刻看，先闻了一下。\n火药味。尼珀斯尔的巡逻车？\n她终于低头，指尖压在那枚金印上。笑容没有变，但眼睛停了一瞬。\n第七区结算处。这东西不该在客人手里。',
        next: 'b08',
      },
      b08: {
        speaker: '队长',
        text: '所以我来问，它该在谁手里。',
        next: 'b09',
      },
      b09: {
        speaker: '二里缘雪乃',
        text: '她笑出了声，很短。\n问得好。不过银行不做免费的回答。\n她把封条放回桌上，推到你面前，手指没有离开。\n存进来。开一个账户。存满三个月，我可以告诉你这枚封条走了哪条线。存不满，我也可以告诉你——按次收费。',
        effects: { mission: { advance: 'bank_job', stage: 2 } },
        next: 'q01',
      },
      q01: {
        prompt: '她在等你开价。',
        timeLimit: 12,
        timeoutNext: 'b10_silent',
        timeoutEffects: { flags: { yukino_first: 'silent' }, affection: { kate: -1 } },
        choices: [
          {
            text: '开账户。只存东西，不问多余的话。',
            next: 'b10_account',
            tone: '稳妥',
            effects: { flags: { yukino_first: 'account' }, credits: -120 },
          },
          {
            text: '买情报。问她这枚封条最终送到哪里。',
            next: 'b10_buy',
            tone: '交易',
            effects: { flags: { yukino_first: 'buy', yukino_credit: true }, credits: -500 },
          },
          {
            text: '问她刚才电话里的主人是谁。',
            next: 'b10_probe',
            tone: '冒犯',
            effects: { flags: { yukino_first: 'probe', heard_master: true }, affection: { kate: 1 } },
          },
          {
            text: '把上次留下的货运单也推过去。',
            next: 'b10_manifest',
            tone: '筹码',
            requires: { flags: { kept_bank_manifest: true } },
            effects: { flags: { yukino_manifest: true }, credits: -300 },
          },
        ],
      },
      b10_silent: {
        speaker: '二里缘雪乃',
        text: '沉默不是报价，客人。\n她把封条收回抽屉，动作很轻。\n我替你把东西存着。想清楚了再来。下次来的时候，价格会不一样。',
        next: 'b11',
      },
      b10_account: {
        speaker: '二里缘雪乃',
        text: '她在一张表格上写了几笔，推给你。\n账户号，密码，签名。存满三个月，年费一百二。提前取回，按百分之十五结算。\n她抬起头。\n欢迎成为大陆银行的客户。',
        next: 'b11',
      },
      b10_buy: {
        speaker: '二里缘雪乃',
        text: '五百。先付。\n她把封条举到灯下，金印的边缘反出一线光。\n这辆车从第七区出发，往北，过旧检查站，最后进尼珀斯尔的仓库。签收人不是尼珀斯尔，是一个叫‘谢廖沙顿’的人。\n她顿了顿。\n再多一句，要加钱。',
        next: 'b11',
      },
      b10_probe: {
        speaker: '二里缘雪乃',
        text: '笑容第一次从她脸上退干净。\n客人，银行不讨论家事。\n她把手收回袖口，声音仍然很轻，却没有刚才的温度。\n你听到的半个句子，值不了五百，也不值一条命。把它忘掉，我可以当没发生。',
        next: 'b11',
      },
      b10_manifest: {
        speaker: '二里缘雪乃',
        text: '她把两张纸并排放在桌上，看了一会儿。\n货运单，签收人，结算处。\n她抬起头，第一次认真打量你。\n三百。我把这条线补全。不过客人，知道得越多，账户上的数字就越不好看。',
        next: 'b11',
      },
      b11: {
        speaker: '二里缘雪乃',
        text: '她站起来，走到窗边，背对着你。\n城北最近不太平。有一支三个人组成的小队，打了一辆不属于他们的车。\n她转过身，笑容又回来了。\n如果客人碰巧认识那三个人，替我带句话：银行不记仇，银行只记账。',
        next: 'b12',
      },
      b12: {
        speaker: '队长',
        text: '我会带到。',
        next: 'b13',
      },
      b13: {
        text: '你走出银行时，凯特正靠在街对面的墙上，玲娜蹲在路边看一张地图。\n凯特第一句话不是问情报，而是：\n她有没有碰你？',
        next: 'q02',
      },
      q02: {
        prompt: '凯特盯着你，等一个回答。',
        choices: [
          {
            text: '没有。只谈了生意。',
            next: 'b14_plain',
            tone: '直白',
            effects: { affection: { kate: 1 } },
          },
          {
            text: '她提到了‘主人’。这银行上面还有人。',
            next: 'b14_master',
            tone: '情报',
            effects: { flags: { heard_master: true }, affection: { lingna: 1 } },
          },
          {
            text: '先走。路上说。',
            next: 'b14_walk',
            tone: '回避',
            effects: { flags: { bank_dodged: true } },
          },
        ],
      },
      b14_plain: {
        speaker: '凯特',
        text: '她看了你两秒，像在判断你有没有说谎。\n行。生意就好。\n她转身走在前面，走了几步又补了一句：\n下次别一个人进去。那栋楼里没有一个人是干净的。',
        next: 'b15',
      },
      b14_master: {
        speaker: '玲娜',
        text: '主人。\n她收起地图，站了起来。\n银行总经理上面还有主人。这句话比五百块值钱。\n凯特皱起眉：值钱，也值命。你最好知道自己在查什么。',
        next: 'b15',
      },
      b14_walk: {
        speaker: '凯特',
        text: '她没动。\n路上说，通常就是不说。\n但她还是跟了上来，和玲娜一左一右，把你夹在中间。',
        next: 'b15',
      },
      b15: {
        text: '回据点的路上，玲娜把封条上的编号和银行给的地址对了一遍。\n谢廖沙顿。尼珀斯尔的领导之一，管着西北的工厂区。\n她合上本子。\n还有一件事。银行的人说城北有支三人小队。她不是在提醒你，她是在告诉你：她已经知道我们是谁了。',
        effects: {
          flags: { bank_met: true, yukino_known: true, buwen_lead: true },
          mission: { complete: 'bank_job', start: 'buwen_job' },
        },
        next: 'b16',
      },
      b16: {
        speaker: '队长',
        text: '所以从今天起，我们不止要防尼珀斯尔。\n还有人在账本上给我们留了一行。',
        end: true,
        nextNode: 'first_deployment',
        summaryText: '银行之行结束了。你们知道了封条的去向，也知道了有人在记账。\n下一步：城东废车场传来消息——有个穿重甲的人在那里和尼珀斯尔打了起来。',
      },
    },
  },

  /* ==========================================================
     八 · 城东废车场（布雯·叶）
     ========================================================== */
  'asaka.buwen': {
    id: 'asaka.buwen',
    title: '第二章 · 铁罐头',
    start: 'c01',
    autoSaveNode: 'first_deployment',
    requires: { party: ['kate', 'lingna'], flags: { buwen_lead: true } },
    summary: {
      title: '废车场',
      text: '一套贵得离谱的重甲，一个把冲锋当战术的姑娘。\n你们没有杀她。至于这是不是一个错误，要等以后才知道。',
    },
    nodes: {
      c01: {
        text: '城东废车场在两条高架之间，堆着几十辆被拆空的车壳。\n你们还没走近，就听见一声金属撞击，像有人把一整座铁砧从楼上扔下来。\n然后是一串冲锋枪的连射，和一句被扩音器放大的喊声：\n别跑！我还没打完！',
        effects: { mission: { advance: 'buwen_job', stage: 1 } },
        next: 'c02',
      },
      c02: {
        text: '一辆报废的公交车后面，站着一个穿重甲的人。\n那套甲是黄绿色的，肩甲上镶着宝石，胸口有一道被子弹擦出来的白痕。她正在用一只卡住的冲锋枪砸另一只卡住的冲锋枪，脚边躺着三个尼珀斯尔士兵。\n她听见你们的脚步，猛地转身，把枪口对准这边。\n尼珀斯尔？来啊！我这甲今天还没吃饱！',
        next: 'c03',
      },
      c03: {
        speaker: '凯特',
        text: '她把狙击枪抬起来，又放下。\n那套甲……至少值一座房子。她是谁？\n玲娜已经散开，枪口压低：不管是谁，她快没子弹了。先让她把枪放下。',
        next: 'c04',
      },
      c04: {
        speaker: '队长',
        text: '放下枪。我们不是尼珀斯尔。',
        next: 'c05',
      },
      c05: {
        speaker: '布雯·叶',
        text: '她眯起眼，透过面罩看了很久。\n不是？那你们是谁？穿得这么穷，还带猫带狐狸。\n她把那把卡住的枪又拍了一下，弹匣掉在地上。\n……好吧。我的枪卡了。这不是我的问题，是枪的问题。',
        next: 'c06',
      },
      c06: {
        speaker: '凯特',
        text: '枪的问题。\n她走过去，一脚把地上的弹匣踢开，枪口仍然指着对方。\n你一个人冲三个尼珀斯尔，就为了试枪？',
        next: 'c07',
      },
      c07: {
        speaker: '布雯·叶',
        text: '为了试甲。\n她说得理直气壮。\n我爸说这套甲能扛步枪。我不信，就来找人打我一枪。他们打了很多枪。你看，都没穿。\n她拍了拍胸口，甲里传来一声闷响。\n就是……我好像把腿卡住了。',
        next: 'c08',
      },
      c08: {
        text: '玲娜绕到她背后看了一眼，回来时脸色不太好。\n她的小腿被自己的甲片压住了。甲太重，她坐不下去，也站不起来。再拖半个小时，腿就废了。\n凯特没有放下枪。\n她穿着这套甲，一个人打死了三个尼珀斯尔。你觉得她是傻子，还是疯子？',
        next: 'q01',
      },
      q01: {
        prompt: '布雯·叶靠在废公交上，等你们决定。',
        choices: [
          {
            text: '救她。先把甲卸了，把腿弄出来。',
            next: 'c09_save',
            tone: '救人',
            effects: { flags: { buwen_spared: true, buwen_helping: true }, affection: { kate: -1 }, credits: -200 },
          },
          {
            text: '问清楚她是谁，再决定。',
            next: 'c09_ask',
            tone: '谨慎',
            effects: { flags: { buwen_questioned: true } },
          },
          {
            text: '走。她自己选的甲，自己扛。',
            next: 'c09_leave',
            tone: '冷硬',
            effects: { flags: { buwen_left: true }, affection: { kate: 1, lingna: -1 } },
          },
          {
            text: '杀了她。穿这种甲的人，迟早会替某一方挡路。',
            next: 'c09_kill',
            tone: '处决',
            effects: { flags: { buwen_dead: true }, affection: { kate: -2, lingna: -2 } },
          },
        ],
      },
      c09_save: {
        speaker: '布雯·叶',
        text: '卸甲？不行！这甲是定做的，卸一次要重新校准！\n她挣扎了一下，甲片发出刺耳的摩擦声，然后疼得倒吸一口气。\n……好吧。轻点。特别是左边那块，别刮花。',
        next: 'c10_save',
      },
      c09_ask: {
        speaker: '布雯·叶',
        text: '布雯·叶。叶家的人。我爸做矿石生意，我妈做保险。\n她想了想，又补了一句：\n我不太会打仗。但我会穿甲。你们要是缺一个能站在前面的，我可以。\n凯特在旁边轻轻啧了一声。',
        next: 'c10_ask',
      },
      c09_leave: {
        text: '你们转身往外走。\n身后传来甲片摩擦的声音，还有她喊的一句：喂！至少帮我把枪捡起来！\n没有人回头。走出废车场时，凯特说了一句：\n她穿着那套甲，死不了。但会有人替她死。',
        next: 'c11',
      },
      c09_kill: {
        text: '枪声在废车场里回荡了很久。\n那套黄绿色的重甲倒在废公交旁边，胸口的白痕上多了一个洞。\n凯特没有看你。玲娜把地上的弹匣一个一个捡起来，装进袋子。\n走吧。她说，这里没有别的事了。',
        next: 'c11',
      },
      c10_save: {
        text: '你们花了二十分钟才把那套甲的小腿锁扣撬开。\n布雯的腿已经肿了，但骨头没断。她坐在地上，看着自己那套被拆开一半的甲，表情像看着一只受伤的宠物。\n谢谢。她说得很小声，然后立刻补了一句，我欠你们一次。甲修好了就还。',
        next: 'c10b',
      },
      c10_ask: {
        text: '你们把她从甲里弄出来，花了二十分钟。\n她坐在地上，一边揉腿一边看你们，像在确认这几个人是不是真的。\n你们不是尼珀斯尔，也不是银行的人。\n那你们是什么？',
        next: 'c10b',
      },
      c10b: {
        speaker: '队长',
        text: '想在这座城里立规矩的人。\n布雯眨了眨眼。\n规矩？我爸说规矩是给买不起枪的人用的。\n她看了看自己那套甲，又看了看你们。\n不过你们刚才没把我扔下。行，那你们的规矩，我先听听。',
        effects: { mission: { advance: 'buwen_job', stage: 2 } },
        next: 'q02',
      },
      q02: {
        prompt: '布雯在等你的下一句话。',
        choices: [
          {
            text: '跟我们走。甲我们帮你修，但你得听指挥。',
            next: 'c11_join',
            tone: '收编',
            effects: {
              party: ['buwen'],
              partyGear: { buwen: { main: 'sg12', side: 'p9' } },
              flags: { buwen_spared: true, recruited_buwen: true },
              affection: { kate: -1, lingna: 1 },
            },
          },
          {
            text: '你先回家。想清楚了再来找我们。',
            next: 'c11_home',
            tone: '放走',
            effects: { flags: { buwen_released: true } },
          },
          {
            text: '你的甲是谁卖给你的？',
            next: 'c11_armor',
            tone: '刺探',
            effects: { flags: { buwen_armor_lead: true } },
          },
        ],
      },
      c11: {
        text: '废车场里只剩下风吹过铁皮的声音。\n玲娜把能用的弹匣和证件收进袋子，凯特最后看了一眼那套重甲。\n走吧。你说。没有人问下一站是哪里。',
        next: 'c12',
      },
      c11_join: {
        speaker: '布雯·叶',
        text: '听指挥。\n她重复了一遍，像在记一个陌生的词。\n行。但先说好：如果前面有墙，我可能会先撞上去。这是甲的问题，不是我的问题。\n凯特在她背后翻了个白眼。玲娜把她的枪捡起来，递过去：弹匣先装满。撞墙之前，先学会换弹。',
        next: 'c12_join',
      },
      c11_home: {
        speaker: '布雯·叶',
        text: '回家。\n她低头看了看那套甲。\n我家在城西。走路要两个小时。穿着这个，要四个。\n她站起来，朝你们摆了摆手。\n我会想清楚的。不过你们最好别死。我还欠你们一次。',
        next: 'c12',
      },
      c11_armor: {
        speaker: '布雯·叶',
        text: '银行拍卖会。我爸买的。\n她拍了拍胸甲，语气里还有点骄傲。\n说是从旧沙城运出来的东西，贵得离谱。不过你看，真能挡子弹。\n玲娜在旁边抬起头。\n旧沙城。',
        next: 'c12',
      },
      c12_join: {
        text: '回据点的路上，布雯的甲每一步都踩得很响。\n凯特走在最前面，忍了很久，终于回头：\n你能不能走轻点？整条街都知道我们回来了。\n不能。布雯说，这是甲的问题。',
        next: 'c13_join',
      },
      c12: {
        text: '废车场安静下来。\n玲娜把从尼珀斯尔士兵身上收到的证件摊在车盖上，一张一张看过去。\n都是第七区结算处的雇佣兵。不是正规军。\n她停在一张纸上。\n上面有个地址。陲延镇。',
        next: 'c13',
      },
      c13_join: {
        speaker: '玲娜',
        text: '她把从尼珀斯尔士兵身上收到的证件摊在车盖上。\n第七区结算处的雇佣兵。还有一张纸条，写着陲延镇。\n她看了布雯一眼。\n你确定要跟？我们接下来要去的地方，甲不一定救得了你。\n布雯把头盔抱在怀里：那你们呢？你们靠什么？',
        next: 'c14',
      },
      c13: {
        speaker: '玲娜',
        text: '陲延镇。\n她把纸条折好。\n南边的小镇。我听说那里最近有个狼族女人在找尼珀斯尔的人，找得很凶。\n凯特把枪背回肩上：那就去看看。总不能让她先把人杀光。',
        next: 'c14',
      },
      c14: {
        text: '你们离开废车场时，天边起了沙。\n远处的高架上有辆巡逻车驶过，没有停。\n车里的人看了你们一眼，记下了人数，然后加速离开。',
        end: true,
        nextNode: 'first_deployment',
        effects: {
          flags: { buwen_done: true, krona_lead: true },
          mission: { complete: 'buwen_job', start: 'krona_job' },
        },
        summaryText: '废车场的铁罐头做出了选择。\n下一步：城南的告示牌下有人留了话——陲延镇，狼族女人，沙城。',
      },
    },
  },

  /* ==========================================================
     九 · 陲延镇（黑奈契）
     ========================================================== */
  'asaka.krona': {
    id: 'asaka.krona',
    title: '第二章 · 雪夜的幸存者',
    start: 'e01',
    autoSaveNode: 'first_deployment',
    requires: { party: ['kate', 'lingna'], flags: { krona_lead: true } },
    summary: {
      title: '狼',
      text: '陲延镇的风里有一股铁锈味。\n那个狼族女人没有问你想要什么，只问你知道多少。',
    },
    nodes: {
      e01: {
        text: '往南走了两天。\n公路在沙漠边缘断成一截一截，路牌只剩下半块，上面还能认出两个字：陲延。\n镇子比想象中安静。钟楼的指针停在三点，旅店的招牌被风刮掉了一半，街上没有人。',
        next: 'e02',
      },
      e02: {
        text: '镇口的第一具尸体已经干了。尼珀斯尔的制服，胸口中了一刀，伤口很窄，很深。\n再往里走，第二具、第三具。都是一个人干的。\n凯特把狙击枪端起来，玲娜指了指钟楼。\n上面。',
        next: 'e03',
      },
      e03: {
        text: '钟楼顶层，一个狼族女人坐在窗台上，一条腿垂在外面。\n灰白色的长裙上沾着干涸的血，冰蓝色的眼睛看着你们，像在看三件会走路的行李。\n她手里那把短匕首还在滴血。\n尼珀斯尔的人？',
        next: 'e04',
      },
      e04: {
        speaker: '队长',
        text: '不是。我们也在找他们。',
        next: 'e05',
      },
      e05: {
        speaker: '黑奈契',
        text: '找他们做什么？\n她跳下窗台，落地几乎没有声音。\n他们杀了我家的人。你们呢？抢地盘？立规矩？还是收钱办事？\n她的目光在凯特和玲娜身上停了一下。\n猫，狐。你们替人类卖命，图什么？',
        next: 'e06',
      },
      e06: {
        speaker: '凯特',
        text: '图他说话算话。\n凯特没有放下枪，但枪口偏向地面。\n你呢？你一个人杀到这里，图什么？',
        next: 'e07',
      },
      e07: {
        speaker: '黑奈契',
        text: '图一个名字。\n她把匕首在袖口上擦干净。\n二里缘。',
        next: 'e08',
      },
      e08: {
        text: '这个名字让钟楼里安静了一拍。\n玲娜先开口：二里缘是沙城的旧贵族。现在的大陆银行。\n黑奈契笑了一下，笑意没有到眼睛里。\n看来你们不是完全瞎。',
        next: 'q01',
      },
      q01: {
        prompt: '她在等你们先亮底牌。',
        choices: [
          {
            text: '把银行的封条给她看。告诉她你们在查同一条线。',
            next: 'e09_seal',
            tone: '结盟',
            requires: { flags: { bank_met: true } },
            effects: { flags: { krona_ally: true }, affection: { lingna: 1 } },
          },
          {
            text: '问她沙城那晚发生了什么。',
            next: 'e09_ask',
            tone: '追问',
            effects: { flags: { krona_asked: true } },
          },
          {
            text: '把枪口抬起来。她杀的人太多，不能留。',
            next: 'e09_hostile',
            tone: '敌对',
            effects: { flags: { krona_hostile: true }, affection: { kate: -1 } },
          },
          {
            text: '让她走。今天不结盟，也不结仇。',
            next: 'e09_release',
            tone: '放走',
            effects: { flags: { krona_released: true } },
          },
        ],
      },
      e09_seal: {
        speaker: '黑奈契',
        text: '她接过封条，看了很久。\n第七区结算处。\n她把封条扔回来。\n银行给尼珀斯尔发钱，尼珀斯尔替银行杀人。这个顺序，我花了十年才弄明白。你们花了一辆巡逻车。\n她重新看向你。\n行。我暂时信你。但只是暂时。',
        next: 'e10_ally',
      },
      e09_ask: {
        speaker: '黑奈契',
        text: '你想听哪一段？\n她靠在窗框上，语气平得像在念一份旧账。\n雪夜。火铳。三排人。我家的院墙很矮，他们翻进来用了不到一分钟。\n她停了一下。\n你问这个，是想同情我，还是想确认我说的是真话？',
        next: 'e10_ask',
      },
      e09_hostile: {
        text: '枪响之前，她已经不在窗台上了。\n匕首从一个很刁钻的角度切过来，凯特侧身避开，玲娜的枪口追过去，只打碎了钟楼的一块玻璃。\n黑奈契没有恋战，从钟楼另一侧翻了出去，落进沙里，很快消失在废屋之间。\n地上留下一样东西：一枚蓝白色的碎宝石。',
        next: 'e10_hostile',
      },
      e09_release: {
        speaker: '黑奈契',
        text: '她看了你一会儿，像在判断这是不是一个陷阱。\n放我走？\n她把匕首收回袖子里。\n行。那我留你一句：你们查银行，查到最后，会查到自己头上。到那时候，别怪没人提醒过你。\n她转身走向楼梯，没有回头。',
        next: 'e10_release',
      },
      e10_ally: {
        speaker: '黑奈契',
        text: '她坐下来，把匕首放在膝上。\n沙城那晚，我四岁半。\n我娘把我塞进密道，说不管看到什么都不要出声。我看到了。猫娘贵族踩着我家人的尸体走进院子，说‘把院子烧了，别留下痕迹’。\n她看着你。\n带头的那个人，袖口绣着二里缘的家徽。',
        next: 'e11_ally',
      },
      e10_ask: {
        speaker: '黑奈契',
        text: '真话不需要你确认。\n她转过身，看着窗外的沙。\n二里缘用火铳杀了我们。现在他们用银行养着尼珀斯尔。你们打的每一座工厂，背后都有他们的账。\n她回过头。\n你想知道沙城为什么是空的？因为那本来就是他们留给别人死的坟。',
        next: 'e11_ask',
      },
      e10_hostile: {
        text: '玲娜捡起那枚碎宝石，对着光看了看。\n蓝白宝石。旧沙城的东西。\n凯特把枪收起来，脸色不太好：她知道我们会追。她是故意留下这个的。\n你看向钟楼外。沙面上有一串很浅的脚印，往北。',
        next: 'e11_common',
      },
      e10_release: {
        speaker: '凯特',
        text: '你就这么放她走了？\n她把狙击枪背回肩上，语气里有火。\n她刚才看我们的眼神，像在看三具还没埋的尸体。\n玲娜把钟楼上的弹壳捡起来，装进口袋：她至少告诉了我们一件事：二里缘还活着。',
        next: 'e11_common',
      },
      e11_ally: {
        speaker: '队长',
        text: '你想要什么？',
        next: 'e12_ally',
      },
      e11_ask: {
        speaker: '队长',
        text: '你想要什么？',
        next: 'e12_ask',
      },
      e11_common: {
        text: '你们在钟楼里又待了一会儿。\n风从破掉的窗口灌进来，带着沙和铁锈的味道。\n玲娜在一张旧报纸上写下一个日期，那是沙城雪夜之后的第三天。',
        next: 'e12_common',
      },
      e12_ally: {
        speaker: '黑奈契',
        text: '二里缘的人头。\n她说得很平常。\n但我知道我杀不完一整个银行。所以退一步：谁坐在二里缘的账桌后面，谁就得死。你们要是也走这条路，我可以帮你们带路。\n她伸出手。\n不结盟，只同路。到了分岔口，各走各的。',
        next: 'q02_ally',
      },
      e12_ask: {
        speaker: '黑奈契',
        text: '我要二里缘死。但我不急。\n她把匕首收进袖子。\n你们要去沙城，就得先知道沙城是什么地方。我可以告诉你们。作为交换，你们欠我一次。\n欠我的东西，我会来取。',
        next: 'q02_ally',
      },
      e12_common: {
        text: '你回头看了一眼钟楼。\n那个狼族女人已经不在窗边了。\n但沙地上多了一行字，用匕首刻的：\n沙城。等你们。',
        next: 'e13_common',
      },
      q02_ally: {
        prompt: '她伸出手，等你的回答。',
        choices: [
          {
            text: '同路。但规矩由我定。',
            next: 'e13_ally_lead',
            tone: '主导',
            effects: { flags: { krona_ally: true, krona_terms: 'lead' }, affection: { kate: 1 } },
          },
          {
            text: '同路。到分岔口之前，听我的。',
            next: 'e13_ally_even',
            tone: '平等',
            effects: { flags: { krona_ally: true, krona_terms: 'even' }, affection: { lingna: 1 } },
          },
          {
            text: '我欠你一次。但我不替你杀人。',
            next: 'e13_ally_refuse',
            tone: '划界',
            effects: { flags: { krona_ally: true, krona_terms: 'debt' } },
          },
        ],
      },
      e13_ally_lead: {
        speaker: '黑奈契',
        text: '她看着你伸出的手，没有马上握。\n规矩。\n她重复了一遍，像在尝一个不熟悉的词。\n行。你的规矩管你的队伍。我的刀管我的仇。\n她握住你的手，力道大得指节发响。',
        next: 'e14_ally',
      },
      e13_ally_even: {
        speaker: '黑奈契',
        text: '分岔口之前。\n她握住你的手，很快放开。\n记住你说的。到了分岔口，谁都别拦谁。',
        next: 'e14_ally',
      },
      e13_ally_refuse: {
        speaker: '黑奈契',
        text: '不替我杀人。\n她笑了一下，这次笑意到了眼睛里，很冷。\n那你最好祈祷，别让我和你的人站到同一条线上。\n她没有握你的手，转身走向门口。\n跟上。我只等你们到天亮。',
        next: 'e14_ally',
      },
      e13_common: {
        text: '你们走出钟楼。镇口的风把沙吹成一条一条的线。\n凯特忽然停下脚步，看向身后。\n她跟上来了。\n远处，一个灰白色的影子落在队伍最后，不紧不慢。',
        next: 'e14_common',
      },
      e14_ally: {
        speaker: '黑奈契',
        text: '还有一件事。\n她走到楼梯口，回头。\n旧沙城拍卖过一批贵金属甲，镶蓝白宝石。二里缘卖的。\n她看了你一眼。\n你们要是见过那种东西，最好知道自己在穿什么。\n她从袖子里摸出一样东西，放在窗台上：一只细颈玻璃瓶，里面装着黑沙。\n沙城的沙。到了那里，它会告诉你风从哪边来。',
        effects: {
          flags: { krona_gift: true },
          items: [{ table: 'valuables', id: 'sandglass', qty: 1 }],
        },
        next: 'e15',
      },
      e14_common: {
        speaker: '玲娜',
        text: '她跟着我们。\n玲娜把枪背带调了一下，没有回头。\n不是坏事。至少她知道路。\n凯特哼了一声：也可能是在等我们走错路。',
        next: 'e15',
      },
      e15: {
        text: '回城北的路上，没有人说话。\n沙城的名字第一次被说出口，就没有再消失。\n你想起银行二楼那扇半开的门，想起雪乃对着电话说的那半个句子。\n主人。',
        end: true,
        nextNode: 'first_deployment',
        effects: {
          flags: { krona_done: true, before_sandcity_ready: true },
          mission: { complete: 'krona_job', start: 'before_sandcity' },
        },
        summaryText: '陲延镇之行带回了沙城的名字，也带回了一个不会轻易交底的同行者。\n下一步：回据点，在出发去沙城之前，把该清点的人和事清点一遍。',
      },
    },
  },

  /* ==========================================================
     十 · 沙城之前（据点，最后一夜）
     ========================================================== */
  'asaka.before_sandcity': {
    id: 'asaka.before_sandcity',
    title: '第三章 · 沙城之前',
    start: 'g01',
    autoSaveNode: 'before_sandcity',
    requires: { party: ['kate', 'lingna'], flags: { before_sandcity_ready: true } },
    summary: {
      title: '最后一夜',
      text: '该清点的都清点了。该问的也问了。\n门外的车已经装好，沙城在地图的西北角等着。你们还有最后一晚，可以反悔。',
    },
    nodes: {
      g01: {
        text: '据点里第一次这么整齐。\n弹药按口径码在箱子上，医疗包放在门边，三把主武器都擦过。凯特在桌上摊开一张手绘地图，玲娜在给每个弹匣贴标签。\n地图的西北角画着一座城，城墙很厚，城里是空的。',
        effects: { mission: { advance: 'before_sandcity', stage: 1 } },
        next: 'g02',
      },
      g02: {
        speaker: '玲娜',
        text: '沙城。旧都，二里缘的故地。\n她用铅笔点了点城中心。\n尼珀斯尔最后的聚集地。至少情报是这么说的。守备空虚，适合一次夜袭。\n她停了一下。\n太适合了。',
        next: 'g03',
      },
      g03: {
        speaker: '凯特',
        text: '太适合是什么意思？\n凯特把铅笔从她手里抽走。\n你是说情报有问题？\n玲娜没有立刻回答。她把那张从巡逻车上撕下来的货运单放在地图旁边。',
        next: 'g04',
      },
      g04: {
        speaker: '玲娜',
        text: '我不知道。\n但我知道一件事：从我们打第一辆巡逻车开始，每一步都有人替我们铺好。银行知道我们是谁，尼珀斯尔知道我们在哪，连沙城的情报都自己送上门。\n她抬起头。\n太好走的路，通常不是路。',
        next: 'q01',
      },
      q01: {
        prompt: '出发前，你想先看哪一样东西？',
        choices: [
          {
            text: '银行的封条。那枚金印一直没解释清楚。',
            next: 'g05_bank',
            tone: '查账',
            requires: { flags: { bank_met: true } },
            effects: { flags: { before_review: 'bank' } },
          },
          {
            text: '黑奈契的话。沙城那晚到底发生了什么。',
            next: 'g05_krona',
            tone: '查旧账',
            requires: { flags: { krona_ally: true } },
            effects: { flags: { before_review: 'krona' } },
          },
          {
            text: '布雯的甲。旧沙城的东西，怎么会流到拍卖会。',
            next: 'g05_buwen',
            tone: '查来路',
            requires: { flags: { recruited_buwen: true } },
            effects: { flags: { before_review: 'buwen' } },
          },
          {
            text: '地图。先把进城的路和退路画出来。',
            next: 'g05_map',
            tone: '务实',
            effects: { flags: { before_review: 'map' } },
          },
        ],
      },
      g05_bank: {
        speaker: '玲娜',
        text: '封条上的结算处编号，和银行给我们的地址对不上。\n她把两样东西并排放好。\n第七区结算处，在沙城。不在城北。\n凯特抬起头：所以那辆车是从沙城开出来的？\n或者，是开回沙城的。',
        next: 'g06',
      },
      g05_krona: {
        speaker: '队长',
        text: '黑奈契说过，二里缘用火铳杀了她的家族。\n玲娜点头。\n如果她说的是真的，那沙城就不是尼珀斯尔的老巢。是二里缘的老巢。\n凯特把铅笔放下：那我们打进去，打的是谁？',
        next: 'g06',
      },
      g05_buwen: {
        speaker: '布雯·叶',
        text: '我爸说，这套甲是从沙城拍卖会买的。\n她坐在箱子上，把头盔翻过来，指着内衬里一枚小小的印记。\n这里有个编号。我查过，是二里缘家的库存号。\n玲娜接过头盔，看了很久。\n二里缘在卖自己家的东西。说明他们缺钱，或者——在清空一座城。',
        next: 'g06',
      },
      g05_map: {
        speaker: '凯特',
        text: '进城三条路。\n她用铅笔在城墙上画了三个箭头。\n正门，旧水渠，北面的商道。正门最宽，也最像陷阱。水渠能摸进去，但退不出来。商道绕远，要过一片没有掩体的沙地。\n她抬头看你。\n你选哪条，我跟着。但别选最像陷阱的那条。',
        next: 'g06',
      },
      g06: {
        speaker: '队长',
        text: '你们说的都对。\n我把地图折起来，放回桌上。\n所以今晚不决定怎么打。先决定一件事：去，还是不去。',
        effects: { mission: { advance: 'before_sandcity', stage: 2 } },
        next: 'g07',
      },
      g07: {
        text: '屋子里安静下来。\n凯特先开口，声音比平时低：\n我跟着你，是因为你说要让守规矩的人有地方站。沙城要是真有二里缘，那就不是尼珀斯尔的事，是账本的事。账本得有人去翻。\n玲娜把最后一个弹匣放进箱子，合上盖子。\n我不喜欢‘太适合’这三个字。但如果你决定去，我会把退路留好。',
        next: 'q02',
      },
      q02: {
        prompt: '去沙城，还是不去？',
        timeLimit: 20,
        timeoutNext: 'g08_silent',
        timeoutEffects: { flags: { sandcity_choice: 'silent' } },
        choices: [
          {
            text: '去。不是为了尼珀斯尔，是为了账本后面的名字。',
            next: 'g08_attack',
            tone: '强攻',
            effects: { flags: { sandcity_choice: 'attack' }, affection: { kate: 1, lingna: 1 } },
          },
          {
            text: '不去。把人带走，把枪埋了。',
            next: 'g08_walk',
            tone: '回头',
            effects: { flags: { sandcity_choice: 'walk' }, affection: { kate: -1 } },
          },
          {
            text: '先去。但要先想好怎么回来。',
            next: 'g08_prepare',
            tone: '谨慎',
            effects: { flags: { sandcity_choice: 'prepare' }, affection: { lingna: 2 } },
          },
        ],
      },
      g08_silent: {
        speaker: '凯特',
        text: '你不说话，她也不催。\n过了很久，她把地图卷起来。\n行。那就当没这回事。明天早上你要是改主意，记得早点说。\n她走到门口，又停下。\n不过队长，沉默也是一种决定。只是代价通常不由你一个人付。',
        next: 'g09',
      },
      g08_attack: {
        speaker: '凯特',
        text: '账本。\n她重复了一遍，笑了一下。\n行。那我就替你把账本翻到最后一页。\n玲娜把箱子推到你脚边：弹药我按三条路线配好了。你选哪条，我改哪条。',
        next: 'g09',
      },
      g08_walk: {
        speaker: '凯特',
        text: '不去。\n她看着你，像在确认你是不是认真的。\n你知道你在说什么吗？我们走到这里，死了人，欠了账，你说不去？\n玲娜把手放在她肩上。凯特甩开，但没有再说。\n……行。你是指挥。我去收东西。',
        next: 'g09',
      },
      g08_prepare: {
        speaker: '玲娜',
        text: '先想好怎么回来。\n她点头，把地图重新摊开。\n那就不是一次攻城。是一次进去、看完、出来。我们不打巷战，不占地方，不在城里过夜。\n凯特皱眉：那还叫打沙城？\n叫看账本。玲娜说。',
        next: 'g09',
      },
      g09: {
        text: '夜深了。\n凯特在门边检查最后一遍装备，玲娜在桌边写东西。\n门外有风，也有别的什么。你听见屋顶上有一声很轻的响动，像是有人翻了个身。',
        next: 'q03',
      },
      q03: {
        prompt: '最后一晚，你想把时间留给谁？',
        choices: [
          {
            text: '去门口，陪凯特坐一会儿。',
            next: 'g10_kate',
            tone: '陪伴',
            requires: { affectionMin: { kate: 5 } },
            effects: { affection: { kate: 1 } },
          },
          {
            text: '留在桌边，看玲娜写完那张纸。',
            next: 'g10_lingna',
            tone: '陪伴',
            requires: { affectionMin: { lingna: 5 } },
            effects: { affection: { lingna: 1 } },
          },
          {
            text: '一个人上屋顶，看看沙城的方向。',
            next: 'g10_roof',
            tone: '独处',
            effects: { flags: { before_alone: true } },
          },
        ],
      },
      g10_kate: {
        speaker: '凯特',
        text: '她往旁边挪了挪，给你留出半级台阶。\n别劝我。\n我没打算劝你。\n她沉默了一会儿。\n明天要是打起来，你别又站在最前面。你站中间。我和玲娜能看见你，才敢往前走。',
        next: 'q04_kate',
      },
      q04_kate: {
        prompt: '她没有起身。门外的风把灯吹得晃了一下。',
        choices: [
          {
            text: '低头，亲一下她的额头。',
            next: 'g10_kate_night',
            tone: '靠近',
            requires: { affectionMin: { kate: 7 } },
            effects: { affection: { kate: 1 }, flags: { before_kate_night: true } },
          },
          {
            text: '让她睡。明天要早起。',
            next: 'g11',
            tone: '克制',
          },
        ],
      },
      g10_kate_night: {
        speaker: '凯特',
        text: '她怔了一下，没有躲。\n过了两秒，她偏过头，额头抵着你的肩，声音闷闷的。\n你这个人……明天都要去那种地方了，还这么稳。\n她的手抓住你的袖口，很轻，像怕你突然消失。',
        next: 'g11',
      },
      g10_lingna: {
        speaker: '玲娜',
        text: '她把纸写完，折好，递给你。\n上面是沙城的地形、三条路、两个撤退点，还有一行小字：\n如果走散，去北门外的枯井。\n别弄丢。她说。\n也别让我用上它。',
        next: 'q04_lingna',
      },
      q04_lingna: {
        prompt: '她把笔放下，没有催你走。',
        choices: [
          {
            text: '从背后轻轻环住她。',
            next: 'g10_lingna_night',
            tone: '靠近',
            requires: { affectionMin: { lingna: 7 } },
            effects: { affection: { lingna: 1 }, flags: { before_lingna_night: true } },
          },
          {
            text: '让她写完。明天还要早起。',
            next: 'g11',
            tone: '克制',
          },
        ],
      },
      g10_lingna_night: {
        speaker: '玲娜',
        text: '她没回头，只是停下手里的笔。\n你的手臂从她身后环过去，她没有挣开，反而把背往后靠了靠，像终于找到一个能靠的地方。\n就一下。她说。\n明天之后，也许就没有这样的时候了。',
        next: 'g11',
      },
      g10_roof: {
        text: '屋顶上风很大。\n你看见城南的检查线、城北的围墙、远处那条通向西北的公路。\n沙城在地图上只是一个小点。但你知道，那个点里有一本账，账上写着很多人的名字。\n其中一行，可能是你的。',
        next: 'g11',
      },
      g11: {
        text: '天快亮的时候，你回到屋里。\n凯特已经靠在门边睡着了，枪还抱在怀里。玲娜把灯调暗，给你留了一杯水。\n地图摊在桌上，西北角的沙城被铅笔圈了三遍。',
        end: true,
        nextNode: 'before_sandcity',
        effects: { flags: { before_sandcity_done: true, common_route_done: true }, mission: { advance: 'before_sandcity', stage: 2 } },
        summaryText: '最后一夜过去了。\n沙城在西北，路已经画好。至于明天开不开门，是另一件事。',
      },
    },
  },

  /* ==========================================================
     个人线 · 凯特（好感足够后，从战术板进入）
     ========================================================== */
  'asaka.kate_route': {
    id: 'asaka.kate_route',
    title: '凯特线 · 只在你面前',
    start: 'kr01',
    autoSaveNode: 'first_deployment',
    requires: { party: ['kate'], flags: { recruited_kate: true }, affectionMin: { kate: 12 } },
    summary: {
      title: '只在你面前',
      text: '她把枪放在一边，第一次没有用玩笑把你推开。',
    },
    nodes: {
      kr01: {
        text: '（后半夜，她一个人坐在门口的石阶上，狙击枪靠在墙边。你走过去，她没回头。）',
        next: 'kr02',
      },
      kr02: {
        speaker: '凯特',
        text: '（先开口）睡不着。别问我为什么，也别摆出一副要开导我的样子。今天就是有点烦。',
        next: 'q01',
      },
      q01: {
        prompt: '她抱着膝盖，等你说话。',
        choices: [
          { text: '坐下，陪她看一会儿街。', next: 'kr03a', tone: '陪伴', effects: { affection: { kate: 1 } } },
          { text: '问她是不是在担心明天。', next: 'kr03b', tone: '直接', effects: { affection: { kate: 1 }, flags: { kate_asked_tomorrow: true } } },
          { text: '（回屋拿件外套，披她肩上。）', next: 'kr03c', tone: '体贴', effects: { affection: { kate: 2 } } },
        ],
      },
      kr03a: {
        speaker: '凯特',
        text: '（她往旁边挪了挪）坐就坐。别靠太近。\n（过了两秒，她肩膀还是轻轻碰过来。）',
        next: 'kr04',
      },
      kr03b: {
        speaker: '凯特',
        text: '明天就是去沙城，或者不去。我烦的不是这个。是……算了，说出来矫情。',
        next: 'kr04',
      },
      kr03c: {
        speaker: '凯特',
        text: '（她僵了一下，没躲）我又不是冷。\n（说完却把外套拢得更紧。）',
        next: 'kr04',
      },
      kr04: {
        speaker: '凯特',
        text: '队长。你记不记得第一次见面，你说要让守规矩的人有地方站。我当时只信一半。现在信得多一点了。不是因为你那些道理，是因为你没把我当枪使。',
        next: 'q02',
      },
      q02: {
        prompt: '她低下头，手搭在膝盖上。',
        choices: [
          { text: '（握住她的手。）', next: 'kr05', tone: '靠近', requires: { affectionMin: { kate: 13 } }, effects: { affection: { kate: 2 } } },
          { text: '（把外套再往她肩上拉。）', next: 'kr05b', tone: '克制', effects: { affection: { kate: 1 } } },
          { text: '（什么也不做，听她说。）', next: 'kr05c', tone: '倾听', effects: { flags: { kate_listened: true } } },
        ],
      },
      kr05: {
        speaker: '凯特',
        text: '（你的手盖上去，她手指僵了一下，又慢慢翻过来扣住）你的手比我凉。\n（她没抬头）那你别放开。',
        next: 'kr06',
      },
      kr05b: {
        speaker: '凯特',
        text: '（她把外套往上扯，遮住半张脸）别老做这种让人多想的事。虽然……挺管用的。',
        next: 'kr06',
      },
      kr05c: {
        speaker: '凯特',
        text: '（她说了很多。以前那间被人踹开门的房子，一个人躲在天台数枪声的晚上。）我不怕死。我怕死了以后，没人记得我为什么打这场仗。\n（她看向你）现在有你了。',
        next: 'kr06',
      },
      kr06: {
        speaker: '凯特',
        text: '（她突然凑近）喂。如果明天我们都没死，你打算怎么办？',
        next: 'q03',
      },
      q03: {
        prompt: '她的呼吸很近。',
        choices: [
          { text: '（吻她。）', next: 'kr07', tone: '直白', requires: { affectionMin: { kate: 15 } }, effects: { affection: { kate: 4 } } },
          { text: '我不走。', next: 'kr07b', tone: '承诺', effects: { affection: { kate: 2 } } },
          { text: '（把她额前的头发拨开。）', next: 'kr07c', tone: '温柔', effects: { affection: { kate: 2 } } },
        ],
      },
      kr07: {
        speaker: '凯特',
        text: '（你吻下去，她没躲，还轻轻回了一下。分开时她耳朵红透了。）这、这算什么意思？明天要是有个三长两短，你负责啊。',
        next: 'kr08',
      },
      kr07b: {
        speaker: '凯特',
        text: '（她盯着你）我不走。你最好说到做到。\n（她的声音有点抖）我最恨别人答应了我，又把我一个人留下。',
        next: 'kr08',
      },
      kr07c: {
        speaker: '凯特',
        text: '（你的指尖碰到她额头，她整个人静下来）别这样。你越这样，我越不知道怎么办。',
        next: 'kr08',
      },
      kr08: {
        speaker: '凯特',
        text: '（她靠过来，额头抵着你的肩，很久没说话。然后闷闷地开口）我这个人，越在乎越嘴硬。今晚……不想嘴硬了。',
        next: 'q04',
      },
      q04: {
        prompt: '她抬起头看你。',
        choices: [
          { text: '（认真）凯特，我想和你在一起。你不愿意，我们就到这里。', next: 'kr09_req', tone: '请求', requires: { affectionMin: { kate: 20 } }, effects: { affection: { kate: 1 } } },
          { text: '（抱紧她）今晚到此为止。', next: 'kr_soft', tone: '克制', effects: { affection: { kate: 2 }, flags: { kate_route_soft: true } } },
        ],
      },
      kr09_req: {
        speaker: '队长',
        text: '凯特。我不说我爱你，怕说出来就变了味。但今晚，我想和你在一起。你不愿意，我们就到这里。',
        next: 'q05',
      },
      q05: {
        prompt: '她看着你，慢慢点了点头。',
        timeLimit: 9,
        timeoutNext: 'kr_soft',
        timeoutEffects: { flags: { kate_consent_silent: true } },
        choices: [
          { text: '（牵她回屋，把门关好。）', next: 'kr10_rhythm', tone: '继续', effects: { flags: { kate_consummated: true }, affection: { kate: 1 } } },
          { text: '停下。今晚就抱到这里。', next: 'kr_soft', tone: '停下', effects: { affection: { kate: 2 } } },
        ],
      },
      kr10_rhythm: {
        speaker: '凯特',
        text: '（门在身后关上，街灯被窗帘挡住。她没说话，只是把呼吸放慢，跟着你。）',
        rhythm: { character: 'kate', title: '个人献礼 · 凯特', duration: 75, requires: { affectionMin: { kate: 20 } } },
        next: 'kr11',
      },
      kr11: {
        speaker: '凯特',
        text: '（天没亮。她靠在你肩上，声音很轻）明天……也要一起回来。\n（你应了一声）我在。\n（她笑了一下，没再反驳。）',
        end: true,
        nextNode: 'first_deployment',
        effects: { flags: { kate_route_done: true }, compatibility: { kate: 3 } },
        summaryText: '凯特线告一段落。她把最软的那一面，只留给了你。',
      },
      kr_soft: {
        speaker: '凯特',
        text: '（她没失望，反而松了口气，靠回你肩上）好。今晚这样，就够了。',
        end: true,
        nextNode: 'first_deployment',
        effects: { flags: { kate_route_soft_done: true } },
        summaryText: '你抱住了她，没有更进一步。',
      },
    },
  },

  /* ==========================================================
     个人线 · 玲娜（好感足够后，从战术板进入）
     ========================================================== */
  'asaka.lingna_route': {
    id: 'asaka.lingna_route',
    title: '玲娜线 · 不用说话的晚上',
    start: 'ln01',
    autoSaveNode: 'first_deployment',
    requires: { party: ['lingna'], flags: { recruited_lingna: true }, affectionMin: { lingna: 12 } },
    summary: {
      title: '不用说话的晚上',
      text: '她不是一个会先说爱的人。但今晚，她先握住了你的手。',
    },
    nodes: {
      ln01: {
        text: '（后半夜，她坐在终端前，屏幕的光映在脸上。你走近，她把椅子往旁边让了让，没回头。）',
        next: 'ln02',
      },
      ln02: {
        speaker: '玲娜',
        text: '（没看你）还没睡。不用管我。我习惯了醒着。',
        next: 'q01',
      },
      q01: {
        prompt: '她没让你走，也没让你留。',
        choices: [
          { text: '（拉把椅子，坐她旁边。）', next: 'ln03a', tone: '陪伴', effects: { affection: { lingna: 1 } } },
          { text: '（把她的杯子续满水。）', next: 'ln03b', tone: '体贴', effects: { affection: { lingna: 2 } } },
          { text: '问她是不是在等谁。', next: 'ln03c', tone: '试探', effects: { affection: { lingna: 1 }, flags: { lingna_asked_waiting: true } } },
        ],
      },
      ln03a: {
        speaker: '玲娜',
        text: '（她把屏幕亮度调低）坐吧。今晚不赶你。',
        next: 'ln04',
      },
      ln03b: {
        speaker: '玲娜',
        text: '（你把她那杯凉水换成温的。她接过去，指尖在你手背停了一下）谢谢。',
        next: 'ln04',
      },
      ln03c: {
        speaker: '玲娜',
        text: '（她笑了一下，没真的在笑）我谁也没等。我只是想确认这屋里的人都还活着。',
        next: 'ln04',
      },
      ln04: {
        speaker: '玲娜',
        text: '队长。你有没有想过，我们这样的人，最后会是什么下场。\n（没等你回答）我以前从不想这些。现在会想了。因为我不想再一个人醒着。',
        next: 'q02',
      },
      q02: {
        prompt: '她把手放在桌沿，没有看你。',
        choices: [
          { text: '（把手覆在她手上。）', next: 'ln05', tone: '靠近', requires: { affectionMin: { lingna: 13 } }, effects: { affection: { lingna: 2 } } },
          { text: '以后我陪你醒着。', next: 'ln05b', tone: '承诺', effects: { affection: { lingna: 2 } } },
          { text: '（保持安静，等她说。）', next: 'ln05c', tone: '倾听', effects: { flags: { lingna_listened: true } } },
        ],
      },
      ln05: {
        speaker: '玲娜',
        text: '（你的手覆上去，她没躲。过了一会儿反过来，手指插进你指缝）你的手很稳。和我想的一样。',
        next: 'ln06',
      },
      ln05b: {
        speaker: '玲娜',
        text: '（她抬头看过来）这种话不能乱说。\n（停了一下）但你可以再说一遍。',
        next: 'ln06',
      },
      ln05c: {
        speaker: '玲娜',
        text: '（她继续说，声音很平）我跟过三个组织，每个都说会保护我，最后都让我一个人断后。\n（她看向你）你是第一个，让我想看看你能不能走到最后的人。',
        next: 'ln06',
      },
      ln06: {
        speaker: '玲娜',
        text: '（她走到你面前，很近）我不喜欢先说的人。所以这次我先问：你确定吗？',
        next: 'q03',
      },
      q03: {
        prompt: '她等着你的回答。',
        choices: [
          { text: '（吻她。）', next: 'ln07', tone: '直白', requires: { affectionMin: { lingna: 15 } }, effects: { affection: { lingna: 4 } } },
          { text: '确定。', next: 'ln07b', tone: '肯定', effects: { affection: { lingna: 2 } } },
          { text: '（把她拉进怀里。）', next: 'ln07c', tone: '温柔', effects: { affection: { lingna: 2 } } },
        ],
      },
      ln07: {
        speaker: '玲娜',
        text: '（你吻下去，她回应得很慢，很认真。分开时呼吸有点乱）答案，我收到了。',
        next: 'ln08',
      },
      ln07b: {
        speaker: '玲娜',
        text: '（她盯着你）确定。\n（像是松了口气）好。那我就不问了。',
        next: 'ln08',
      },
      ln07c: {
        speaker: '玲娜',
        text: '（你把她拉进怀里，她先是一僵，然后慢慢放松，把脸埋进你颈窝）别松开。至少现在别。',
        next: 'ln08',
      },
      ln08: {
        speaker: '玲娜',
        text: '（她靠着你，过了很久）我这个人，不会说漂亮话，也不会先爱上谁。\n（她抬起头）但如果是你，我可以先迈一步。',
        next: 'q04',
      },
      q04: {
        prompt: '她看着你。',
        choices: [
          { text: '（认真）玲娜，我想和你在一起。你不愿意，我就停在原地。', next: 'ln09_req', tone: '请求', requires: { affectionMin: { lingna: 20 } }, effects: { affection: { lingna: 1 } } },
          { text: '（抱紧她）今晚先到这里。', next: 'ln_soft', tone: '克制', effects: { affection: { lingna: 2 }, flags: { lingna_route_soft: true } } },
        ],
      },
      ln09_req: {
        speaker: '队长',
        text: '玲娜。我不会随便给你承诺。但今晚，我想和你在一起。你不愿意，我就停在原地。',
        next: 'q05',
      },
      q05: {
        prompt: '她看着你，慢慢点了点头。',
        timeLimit: 9,
        timeoutNext: 'ln_soft',
        timeoutEffects: { flags: { lingna_consent_silent: true } },
        choices: [
          { text: '（牵她回屋，把门关好。）', next: 'ln10_rhythm', tone: '继续', effects: { flags: { lingna_consummated: true }, affection: { lingna: 1 } } },
          { text: '停下。今晚就到这里。', next: 'ln_soft', tone: '停下', effects: { affection: { lingna: 2 } } },
        ],
      },
      ln10_rhythm: {
        speaker: '玲娜',
        text: '（门轻轻关上。她把额头抵着你的额头，呼吸和你落进同一个节奏。）',
        rhythm: { character: 'lingna', title: '个人献礼 · 玲娜', duration: 75, requires: { affectionMin: { lingna: 20 } } },
        next: 'ln11',
      },
      ln11: {
        speaker: '玲娜',
        text: '（天没亮。她枕在你肩上，尾巴搭在你腿上）明天之后，我不想再一个人醒着了。\n（你应了一声）不会了。\n（她嗯了一声，靠得更近。）',
        end: true,
        nextNode: 'first_deployment',
        effects: { flags: { lingna_route_done: true }, compatibility: { lingna: 3 } },
        summaryText: '玲娜线告一段落。她第一次，把后背和整颗心都交了出来。',
      },
      ln_soft: {
        speaker: '玲娜',
        text: '（她靠着你，没进一步，也没松开）今晚能这样，我已经很好了。睡吧。我陪你到天亮。',
        end: true,
        nextNode: 'first_deployment',
        effects: { flags: { lingna_route_soft_done: true } },
        summaryText: '你抱住了她，没有更进一步。',
      },
    },
  },

  /* ==========================================================
     个人线 · 二里缘雪乃（公共剧情结束后，主动去大陆银行找她）
     ========================================================== */
  'asaka.yukino_route': {
    id: 'asaka.yukino_route',
    title: '雪乃线 · 存款的客人',
    start: 'yr01',
    autoSaveNode: 'first_deployment',
    requires: { flags: { common_route_done: true } },
    summary: {
      title: '存款的客人',
      text: '你在她的账本上，从来不是一个名字，而是一行数字。\n今晚，你花钱买了一行数字的服务。',
    },
    nodes: {
      yr01: {
        text: '银行二楼，总经理办公室的门半掩着。\n雪乃坐在窗边，没有抬头，只在一本深色账本上写着什么。\n公共剧情结束了，才想起我。她说，语气像在念一份日程。\n进来吧。门没锁。',
        effects: { mission: { start: 'yukino_job' } },
        next: 'yr02',
      },
      yr02: {
        speaker: '二里缘雪乃',
        text: '她合上账本，转过身，脸上是那种很标准的笑。\n客人找我，是为了业务，还是……别的？\n她顿了顿，补了一句。\n如果是‘别的’，我也按业务算。',
        next: 'q01',
      },
      q01: {
        prompt: '她端起茶杯，等你开口。',
        choices: [
          {
            text: '只谈业务。',
            next: 'yr03_biz',
            tone: '公事',
            effects: { flags: { yukino_first: 'biz' } },
          },
          {
            text: '说想见她。',
            next: 'yr03_want',
            tone: '直白',
            effects: { flags: { yukino_first: 'want' } },
          },
          {
            text: '问她到底是谁。',
            next: 'yr03_who',
            tone: '试探',
            effects: { flags: { yukino_first: 'who' } },
          },
        ],
      },
      yr03_biz: {
        speaker: '二里缘雪乃',
        text: '业务。好。\n她似乎有点失望，又似乎松了口气。\n请坐。账本就在这里，你要存什么，还是想贷什么？',
        next: 'yr04',
      },
      yr03_want: {
        speaker: '二里缘雪乃',
        text: '想见我？\n她笑出声，很短。\n那我也不得不提醒你：银行经理的时间，按小时计费。\n她把手搭在椅背上。\n你现在见到的这一分钟，已经开始了。',
        next: 'yr04',
      },
      yr03_who: {
        speaker: '二里缘雪乃',
        text: '我是谁？\n她歪了歪头，笑得更深了。\n我是二里缘雪乃，大陆银行城北支行总经理。\n至于你真正想问的那个问题——那要另外加钱。',
        next: 'yr04',
      },
      yr04: {
        speaker: '二里缘雪乃',
        text: '她把一张薄薄的价目表推到你面前。\n聊天，一小时五百。信息，按条计价。至于更私人的事……\n她抬起眼睛，笑意未减。\n那要看客人有多少信用点，以及愿意为‘私人’这个词付多少。',
        next: 'q02',
      },
      q02: {
        prompt: '价目表摆在你们之间。',
        choices: [
          {
            text: '付 500，听她聊私人。',
            next: 'yr05_paid',
            tone: '付钱',
            effects: { credits: -500, flags: { yukino_talk: true } },
          },
          {
            text: '不付。只谈正事。',
            next: 'yr05_biz',
            tone: '克制',
            effects: { flags: { yukino_strict: true } },
          },
          {
            text: '问她电话里的主人。',
            next: 'yr05_master',
            tone: '冒犯',
            effects: { flags: { yukino_probe_master: true } },
          },
        ],
      },
      yr05_paid: {
        speaker: '二里缘雪乃',
        text: '她收下钱，笑容真诚了一点——但也只有一点。\n我的私人生活，其实很无聊。\n她讲起来，语调平稳，像在念一份别人的简历。\n无非是账本、客户、还有那个不会老去的‘主人’。\n她停住，不说了。',
        next: 'yr06',
      },
      yr05_biz: {
        speaker: '二里缘雪乃',
        text: '正事。\n她点头，把价目表收回。\n好。那我们就只谈数字。数字不会骗人，也不会让人心动。',
        next: 'yr06',
      },
      yr05_master: {
        speaker: '二里缘雪乃',
        text: '主人。\n她重复了一遍，笑容没有变，但眼睛冷了下去。\n客人，我说过，银行不讨论家事。\n她把账本往自己这边挪了挪。\n再问一次，我们的谈话就到此为止。',
        next: 'yr06',
      },
      yr06: {
        speaker: '二里缘雪乃',
        text: '她忽然向前倾了一点，离你很近，语气却像在念一份合同。\n队长，你以为你在攻略我。\n可在我这里，你的‘好感度’从来不是爱情。它是一串信用数字。我记住你，是因为你的账户。\n她笑了笑。\n所以，别爱上我。那会让你亏本。',
        next: 'q03',
      },
      q03: {
        prompt: '她靠回椅背，等你决定。',
        choices: [
          {
            text: '继续加钱，要更深入的服务。',
            next: 'yr07',
            tone: '付钱',
            requires: { flags: { yukino_talk: true } },
            effects: { credits: -1500, flags: { yukino_deeper: true } },
          },
          {
            text: '质疑她到底有没有真心。',
            next: 'yr07_master',
            tone: '追问',
            effects: { flags: { yukino_questioned: true } },
          },
          {
            text: '停下。这局是你输了。',
            next: 'yr_soft',
            tone: '退出',
            effects: { flags: { yukino_route_soft: true } },
          },
        ],
      },
      yr07: {
        speaker: '二里缘雪乃',
        text: '她翻开账本，指着一页写满数字的地方。\n更深入的服务，分三档。\n普通、换装、还有……你刚才一直盯着我的那种。\n她抬头，笑容像在报价。\n最贵的那一档，四千。先付。概不赊账，也不讲价。',
        next: 'q04',
      },
      yr07_master: {
        speaker: '二里缘雪乃',
        text: '真心？\n她笑出了声，这次是真的觉得好笑。\n真心是这世上最不值钱的东西，客人。因为它不能兑现。\n她看着你。\n我唯一会珍惜的，只有‘财产’。而你，还不是。',
        next: 'yr_soft',
      },
      q04: {
        prompt: '她把价目表最后一行用指甲划了一道。',
        choices: [
          {
            text: '把钱放下，要她最贵的那一档。',
            next: 'yr08_req',
            tone: '付钱',
            requires: { flags: { yukino_deeper: true } },
            effects: { flags: { yukino_asked: true } },
          },
          {
            text: '反悔。今晚就到这里。',
            next: 'yr_soft',
            tone: '反悔',
            effects: { flags: { yukino_route_soft: true } },
          },
        ],
      },
      yr08_req: {
        speaker: '二里缘雪乃',
        text: '她看着你，没有半点羞涩，只有职业性的确认。\n成交。\n她把账本推到你面前，指了指空白的一行。\n先付。四千。记在你名下，还是记在你队伍名下？',
        next: 'q05',
      },
      q05: {
        prompt: '她的手指点在账本上，等你签字付钱。',
        timeLimit: 9,
        timeoutNext: 'yr_soft',
        timeoutEffects: { flags: { yukino_consent_silent: true } },
        choices: [
          {
            text: '把钱交给她。',
            next: 'yr09_rhythm',
            tone: '成交',
            effects: { credits: -4000, flags: { yukino_paid: true, yukino_consummated: true } },
          },
          {
            text: '反悔。不买了。',
            next: 'yr_soft',
            tone: '反悔',
            effects: { flags: { yukino_route_soft: true } },
          },
        ],
      },
      // ★ 雪乃的献礼是付费服务：扣钱、待遇不咋好、全程像在上班。
      yr09_rhythm: {
        speaker: '二里缘雪乃',
        text: '她站起来，把窗帘拉上，动作不紧不慢，像在做一件做过很多次的事。\n接下来，请客人专心。\n我按秒计费。',
        rhythm: { character: 'yukino', title: '付费的演出', duration: 75, requires: { flags: { yukino_paid: true } } },
        next: 'yr10',
      },
      yr10: {
        speaker: '二里缘雪乃',
        text: '结束得比想象中快。\n她已经坐回窗边，重新翻开账本，像什么都没发生。\n时间到。谢谢惠顾，出门右转。\n她抬头，笑了一下。\n要续费，明天再来。要投诉，也明天再来。',
        end: true,
        nextNode: 'first_deployment',
        effects: { flags: { yukino_route_done: true }, mission: { complete: 'yukino_job' } },
        summaryText: '雪乃线告一段落。你花了一笔钱，买了一晚服务。\n她始终没有把你当成别的东西。',
      },
      yr_soft: {
        speaker: '二里缘雪乃',
        text: '（端起茶杯吹了吹，没半点挽留）聪明的选择。省下来的钱，可以存进我们银行。年费一百二，现在就能开。',
        end: true,
        nextNode: 'first_deployment',
        effects: { flags: { yukino_route_soft_done: true }, mission: { complete: 'yukino_job' } },
        summaryText: '你及时刹了车。雪乃连失望都没有，只顺便推销了下一个账户。',
      },
    },
  },

  /* ==========================================================
     个人线 · 布雯（好感足够后，从战术板进入）
     ========================================================== */
  'asaka.buwen_route': {
    id: 'asaka.buwen_route',
    title: '布雯线 · 把甲脱下来',
    start: 'bw01',
    autoSaveNode: 'first_deployment',
    requires: { party: ['buwen'], flags: { recruited_buwen: true }, affectionMin: { buwen: 12 } },
    summary: {
      title: '把甲脱下来',
      text: '她一直以为，你留下她，只是因为她那套甲能挡子弹。',
    },
    nodes: {
      bw01: {
        text: '（她在擦那套甲，擦得很慢，像在跟一块铁说话。你走过去，她抬起头。）',
        next: 'bw02',
      },
      bw02: {
        speaker: '布雯·叶',
        text: '（把抹布往地上一扔）队长！你来得正好，帮我看看这里是不是凹了一块。',
        next: 'q01',
      },
      q01: {
        prompt: '她指着胸甲上一道擦痕，等你过去。',
        choices: [
          { text: '（蹲下）我看看。', next: 'bw03a', tone: '靠近', effects: { affection: { buwen: 1 } } },
          { text: '别擦了，先陪我坐一会儿。', next: 'bw03b', tone: '陪伴', effects: { affection: { buwen: 2 } } },
          { text: '你一个人躲这儿干嘛？', next: 'bw03c', tone: '直接', effects: { flags: { buwen_asked_alone: true } } },
        ],
      },
      bw03a: {
        speaker: '布雯·叶',
        text: '你看，就这儿。上次撞门留下的。我擦了半天也擦不掉。',
        next: 'bw04',
      },
      bw03b: {
        speaker: '布雯·叶',
        text: '坐？行。不过我这甲一坐下去，地会响。',
        next: 'bw04',
      },
      bw03c: {
        speaker: '布雯·叶',
        text: '我没躲。就是这甲得擦。它是我身上最值钱的东西。',
        next: 'bw04',
      },
      bw04: {
        speaker: '布雯·叶',
        text: '队长，你上次为什么没把我扔下？我那么能惹麻烦。',
        next: 'q02',
      },
      q02: {
        prompt: '她问得很认真，不像在撒娇。',
        choices: [
          { text: '（握住她的手）因为你值得。', next: 'bw05', tone: '直白', requires: { affectionMin: { buwen: 13 } }, effects: { affection: { buwen: 2 } } },
          { text: '队伍里需要一个能站在前面的。', next: 'bw05b', tone: '务实', effects: { affection: { buwen: 1 } } },
          { text: '我没想那么多。', next: 'bw05c', tone: '随性', effects: { flags: { buwen_casual: true } } },
        ],
      },
      bw05: {
        speaker: '布雯·叶',
        text: '（没躲，反而把你的手握得更紧）值得……这两个字，没人跟我说过。',
        next: 'bw06',
      },
      bw05b: {
        speaker: '布雯·叶',
        text: '站在前面。对，我就只会这个。',
        next: 'bw06',
      },
      bw05c: {
        speaker: '布雯·叶',
        text: '没想那么多。那也好。想多了，我反而不会打仗。',
        next: 'bw06',
      },
      bw06: {
        speaker: '布雯·叶',
        text: '（突然抬起头）队长，我这个人笨，不会绕弯子。我喜欢你。不是喜欢你的枪，是喜欢你。',
        next: 'q03',
      },
      q03: {
        prompt: '她说完，脸已经红了，但没躲你的眼睛。',
        choices: [
          { text: '（亲她一下）我知道了。', next: 'bw07', tone: '直白', requires: { affectionMin: { buwen: 15 } }, effects: { affection: { buwen: 4 } } },
          { text: '（抱住她）我也是。', next: 'bw07b', tone: '回应', effects: { affection: { buwen: 2 } } },
          { text: '（揉她头发）笨蛋。', next: 'bw07c', tone: '温柔', effects: { affection: { buwen: 2 } } },
        ],
      },
      bw07: {
        speaker: '布雯·叶',
        text: '（整个人僵住，脸更红了）你、你亲我？那、那我也要亲回去！',
        next: 'bw08',
      },
      bw07b: {
        speaker: '布雯·叶',
        text: '（把你抱得很紧，甲都硌到你）我也是……是什么？是喜欢我的意思吗？',
        next: 'bw08',
      },
      bw07c: {
        speaker: '布雯·叶',
        text: '（小声）笨、笨蛋也是个人啊。',
        next: 'bw08',
      },
      bw08: {
        speaker: '布雯·叶',
        text: '（声音越来越小）那……今晚，你能不能别走？',
        next: 'q04',
      },
      q04: {
        prompt: '她低着头，手指绞着抹布。',
        choices: [
          { text: '（认真）布雯，我想和你在一起。你不愿意就说。', next: 'bw09_req', tone: '请求', requires: { affectionMin: { buwen: 20 } }, effects: { affection: { buwen: 1 } } },
          { text: '今晚先到这儿。', next: 'bw_soft', tone: '克制', effects: { affection: { buwen: 2 }, flags: { buwen_route_soft: true } } },
        ],
      },
      bw09_req: {
        speaker: '队长',
        text: '我不会让你做你不想做的事。',
        next: 'q05',
      },
      q05: {
        prompt: '她用力点了点头。',
        timeLimit: 9,
        timeoutNext: 'bw_soft',
        timeoutEffects: { flags: { buwen_consent_silent: true } },
        choices: [
          { text: '（牵她回屋）', next: 'bw10_rhythm', tone: '继续', effects: { flags: { buwen_consummated: true }, affection: { buwen: 1 } } },
          { text: '停下。今晚就到这儿。', next: 'bw_soft', tone: '停下', effects: { affection: { buwen: 2 } } },
        ],
      },
      bw10_rhythm: {
        speaker: '布雯·叶',
        text: '（进门前，她小声问）那个……甲，要脱吗？',
        rhythm: { character: 'buwen', title: '个人献礼 · 布雯', duration: 75, requires: { affectionMin: { buwen: 20 } } },
        next: 'bw11',
      },
      bw11: {
        speaker: '布雯·叶',
        text: '（天没亮。她靠在你旁边，甲脱在墙角。）队长，以后我还能站你前面吗？',
        end: true,
        nextNode: 'first_deployment',
        effects: { flags: { buwen_route_done: true }, compatibility: { buwen: 3 } },
        summaryText: '布雯线告一段落。她把最沉的那套甲，脱在了你面前。',
      },
      bw_soft: {
        speaker: '布雯·叶',
        text: '（有点失落，但没多问）好。那你早点睡。明天……我还站你前面。',
        end: true,
        nextNode: 'first_deployment',
        effects: { flags: { buwen_route_soft_done: true } },
        summaryText: '你抱了抱她，没有更进一步。',
      },
    },
  },

  /* ==========================================================
     个人线 · 黑奈契（不浪漫、不归顺；沙城真相）
     ========================================================== */
  'asaka.krona_route': {
    id: 'asaka.krona_route',
    title: '黑奈契线 · 别替我说向前看',
    start: 'kn01',
    autoSaveNode: 'first_deployment',
    requires: { flags: { krona_ally: true } },
    summary: {
      title: '别替我说向前看',
      text: '她不需要你替她原谅。她只需要你把沙城的事听完。',
    },
    nodes: {
      kn01: {
        text: '（她在屋顶，背对着你。听见你上来，没回头。）',
        next: 'kn02',
      },
      kn02: {
        speaker: '黑奈契',
        text: '让开。',
        next: 'q01',
      },
      q01: {
        prompt: '风很大。她没有要跟你说话的意思。',
        choices: [
          { text: '（没动）我是来听你把话说完的。', next: 'kn03', tone: '耐心', effects: { flags: { krona_listen: true } } },
          { text: '（坐下）我不会再劝你向前看。', next: 'kn03b', tone: '克制', effects: { flags: { krona_no_forward: true } } },
          { text: '（转身）你不想说，我不勉强。', next: 'kn03c', tone: '退让', effects: { flags: { krona_left: true } } },
        ],
      },
      kn03: {
        speaker: '黑奈契',
        text: '（过了很久才开口）沙城那一夜，我四岁半。我娘把我塞进密道，说：别出声。',
        next: 'kn04',
      },
      kn03b: {
        speaker: '黑奈契',
        text: '（没看你）你比我想的聪明一点。向前看这三个字，最廉价。',
        next: 'kn04',
      },
      kn03c: {
        speaker: '黑奈契',
        text: '（你转身时，她开口了）我娘说，别出声。我听了。所以我活到现在。',
        next: 'kn04',
      },
      kn04: {
        speaker: '黑奈契',
        text: '我看到猫娘贵族踩着我家人的尸体走进院子，说：把院子烧了，别留痕迹。带头那个，袖口绣着二里缘的家徽。',
        next: 'q02',
      },
      q02: {
        prompt: '她讲得很平，像在念一份很久以前的名单。',
        choices: [
          { text: '所以你才不认二里缘的账。', next: 'kn05', tone: '理解', effects: { affection: { krona: 1 } } },
          { text: '你想让我做什么？', next: 'kn05b', tone: '直接', effects: { flags: { krona_ask_role: true } } },
          { text: '（沉默）', next: 'kn05c', tone: '沉默', effects: { flags: { krona_silent: true } } },
        ],
      },
      kn05: {
        speaker: '黑奈契',
        text: '账。对。我不杀钱，我杀坐在账桌后面的人。',
        next: 'kn06',
      },
      kn05b: {
        speaker: '黑奈契',
        text: '做什么？我要你在我把刀架到二里缘脖子上之前，别挡我。',
        next: 'kn06',
      },
      kn05c: {
        speaker: '黑奈契',
        text: '（也没再说话。过了很久）你这个人，至少不会假装懂我。',
        next: 'kn06',
      },
      kn06: {
        speaker: '黑奈契',
        text: '我会和你们去沙城。但我不是你的队员。到了那里，我要先找二里缘的人。你要是拦我，别怪我不客气。',
        next: 'q03',
      },
      q03: {
        prompt: '她把手按在刀柄上，等你一个答复。',
        choices: [
          { text: '好。分岔口，各走各的。', next: 'kn07', tone: '划界', effects: { flags: { krona_terms_clear: true }, affection: { krona: 2 } } },
          { text: '我不拦你，但我要活着把队伍带出来。', next: 'kn07b', tone: '交易', effects: { flags: { krona_terms_team: true } } },
          { text: '如果我拦你呢？', next: 'kn07c', tone: '挑衅', effects: { flags: { krona_provoked: true } } },
        ],
      },
      kn07: {
        speaker: '黑奈契',
        text: '（看了你一眼，松开刀柄）行。你比那些只会喊口号的人，诚实一点。',
        next: 'kn08',
      },
      kn07b: {
        speaker: '黑奈契',
        text: '（冷笑）你的队伍。行。等你的人死在我前面，别来找我哭。',
        next: 'kn08',
      },
      kn07c: {
        speaker: '黑奈契',
        text: '（刀没出鞘，但她的手没离开）你可以试试。',
        next: 'kn08',
      },
      kn08: {
        speaker: '黑奈契',
        text: '（转身要走，又停下）还有一句。你们查银行，查到最后，会查到自己头上。到那时候，记住我今天的话。',
        end: true,
        nextNode: 'first_deployment',
        effects: { flags: { krona_route_done: true }, affection: { krona: 2 } },
        summaryText: '黑奈契线告一段落。她不归顺，也不原谅。',
      },
    },
  },

  /* ==========================================================
     七半 · 第七区结算账本（金库可选线索）
     ----------------------------------------------------------
     Phase 2：银行金库不是又一个“贵重品箱子”。账本把银行、
     第七区结算处和沙城的补给线接起来；不改变主线顺序，只补
     一条可以在终端回看的证据链。
     ========================================================== */
  'asaka.bank_ledger': {
    id: 'asaka.bank_ledger',
    title: '第二章 · 第七区结算账本',
    start: 'l01',
    requires: { flags: { bank_ledger_taken: true } },
    summary: {
      title: '账本',
      text: '金库里的黑皮账本记的不是存款，是补给。第七区结算处每个月把枪、药和钱拆成十几条线，最后都汇到同一个地名：沙城。',
    },
    nodes: {
      l01: {
        text: '金库的灯是冷的。黑皮账本摊在桌上，纸页边缘被翻得发毛。\n第一页不是账户，是一张路线表：城北、银行、第七区、沙城。\n每个地名后面都跟着同一个缩写：N-17。',
        next: 'l02',
      },
      l02: {
        speaker: '队长',
        text: '谢廖沙顿的工厂在给这条线供货。\n银行不是在洗钱，是在结算。\n每一批枪、每一箱药，最后都有人签字。',
        next: 'l03',
      },
      l03: {
        speaker: '玲娜',
        text: '（她翻到最后一页，手指停住）\n这不是三个月的账。这是三年的。\n沙城那边每个月都收同样的东西——弹药、血浆、裹尸袋。\n裹尸袋的数量比血浆多。',
        next: 'l04',
      },
      l04: {
        speaker: '凯特',
        text: '（靠在金库门框上）\n所以银行上面那位“主人”，一直在给沙城养一支不打旗帜的兵。\n我们查工厂，查银行，最后查到一支军队的账上。',
        next: 'q_ledger',
      },
      q_ledger: {
        prompt: '账本怎么处理？',
        timeLimit: 14,
        timeoutNext: 'l05_take',
        timeoutEffects: { flags: { ledger_choice: 'take' } },
        choices: [
          {
            text: '带走。这是证据，也是下一步的地图。',
            next: 'l05_take',
            tone: '带走',
            effects: { flags: { ledger_choice: 'take', ledger_evidence: true } },
          },
          {
            text: '只记下编号，把账本留在原处。',
            next: 'l05_copy',
            tone: '谨慎',
            effects: { flags: { ledger_choice: 'copy', ledger_evidence: true, bank_ledger_left: true } },
          },
          {
            text: '烧掉。让这条线自己断。',
            next: 'l05_burn',
            tone: '断线',
            effects: { flags: { ledger_choice: 'burn', ledger_burned: true }, affection: { kate: -1 } },
          },
        ],
      },
      l05_take: {
        text: '你把账本塞进内袋。纸页贴着胸口，比枪还沉。\n出门的时候，二楼传来一声很轻的笑。你没有回头。',
        next: 'l06',
      },
      l05_copy: {
        text: '你把关键的几页编号抄在手臂内侧，又把账本放回原处。\n如果有人来查，它还会在这里；如果没有人来，至少你带走了该带的东西。',
        next: 'l06',
      },
      l05_burn: {
        text: '火从最后一页烧起来，金库的烟味盖过了纸味。\n凯特看着你，什么也没说。\n证据没了，但“裹尸袋比血浆多”这句话还在你脑子里。',
        next: 'l06',
      },
      l06: {
        speaker: '玲娜',
        text: '沙城。\n她把路线表折好，放进自己的本子。\n不管银行上面是谁，这条线的终点在西北。我们早晚要去。',
        end: true,
        nextNode: 'first_deployment',
        effects: { flags: { bank_ledger_read: true }, affection: { lingna: 1 } },
        summaryText: '第七区结算账本已经读过。银行、工厂和沙城被同一条补给线连在一起。',
      },
    },
  },

};

// 兼容旧存档/旧触发点：旧 id 指向独白，不再维护重复文本。
STORY_CHAPTERS['asaka.opening'] = STORY_CHAPTERS['asaka.monologue'];
STORY_CHAPTERS['asaka.prologue'] = STORY_CHAPTERS['asaka.monologue'];

export function getStoryChapter(id){
  return STORY_CHAPTERS[id] || null;
}
