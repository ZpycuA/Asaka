/* ============================================================
   LaiAsaka Engine · AI 队友 NPC 导演（主模式专用）
   ------------------------------------------------------------
   · 有 API 时用结构化 JSON 生成设定，失败/超时/无 key 一律回退本地模板；
   · 本地模板本身就是完整档案，接线方可以完全不配置 API；
   · order() 是纯解析函数，不依赖 DOM、不访问全局状态；
   · 模块顶层不访问 window / document / localStorage。
   ============================================================ */

import {
  providerFromSettings,
  parseLooseJson,
  readAiSettings,
} from './providers.js';

const ROLES = ['rifleman', 'medic', 'support', 'scout', 'sniper'];
const BARK_EVENTS = ['spawn', 'contact', 'hit', 'lowHp', 'reload', 'orderAck', 'revive', 'clear'];

// AI NPC 可以给自己安排的动作/表情。白名单之外的值一律丢弃，防止模型输出乱码动作。
export const NPC_ACTIONS = ['none', 'nod', 'wave', 'point', 'salute', 'aim', 'lower_weapon', 'crouch', 'stand', 'look_around', 'step_back', 'kneel'];
export const NPC_EXPRESSIONS = ['neutral', 'serious', 'worried', 'angry', 'relieved', 'smiling', 'tired', 'alert'];

export const AI_GENERATED_WARNING = '未经审核的 AI 生成内容';

const NAME_POOL = [
  '林晚', '陈默', '周肆', '赵青', '沈铎', '许岚', '韩彻', '楚河',
  '叶鸣', '顾言', '白露', '宋辞', '梁秋', '秦野', '苏禾', '程砚',
];
const CALLSIGN_POOL = [
  'ROOK', 'MOTH', 'ASH', 'PINE', 'VIPER', 'KILO', 'ECHO', 'BRAVO',
  'NOVA', 'HATCH', 'SLATE', 'FROST', 'JACKAL', 'ORCA', 'WRAITH', 'TALON',
];

const ROLE_ALIASES = {
  rifleman: ['步枪', '突击', 'rifleman', 'rifle', 'assault'],
  medic: ['医护', '医疗', '医生', 'medic', 'corpsman', 'healer'],
  support: ['支援', '机枪', '重装', 'support', 'machinegun', 'mg'],
  scout: ['侦察', '先锋', '探路', 'scout', 'recon', 'pointman'],
  sniper: ['狙击', '射手', 'sniper', 'marksman'],
};

const ROLE_TEMPLATES = {
  rifleman: {
    tone: '沉稳',
    traits: ['可靠', '守纪律'],
    speechStyle: '短句，少废话',
    weapon: 'AR 卡宾枪',
    armor: 'II 级防弹衣',
    items: ['破片手雷', '急救包'],
    behavior: { aggression: 0.55, cohesion: 0.7, riskTolerance: 0.4, coverPreference: 0.6 },
    greeting: '已就位，听你指挥。',
    orders: ['收到，跟我走。', '队形别散。'],
    lowHp: '我中弹了，还能撑。',
    contact: '前方接触，注意掩体。',
  },
  medic: {
    tone: '温和',
    traits: ['细心', '抗压'],
    speechStyle: '简洁，先报处置',
    weapon: 'MP5 冲锋枪',
    armor: '轻量防弹衣',
    items: ['医疗包', '止血带', '肾上腺素'],
    behavior: { aggression: 0.35, cohesion: 0.85, riskTolerance: 0.3, coverPreference: 0.75 },
    greeting: '医疗包带够了，有伤就喊我。',
    orders: ['明白，我压后。', '别硬撑，交给我。'],
    lowHp: '我还能动，先救别人。',
    contact: '有伤员吗？先找掩体。',
  },
  support: {
    tone: '豪爽',
    traits: ['耐打', '讲义气'],
    speechStyle: '大嗓门，爱报弹药',
    weapon: 'M249 轻机枪',
    armor: 'III 级防弹衣',
    items: ['弹链箱', '烟雾弹', '急救包'],
    behavior: { aggression: 0.75, cohesion: 0.6, riskTolerance: 0.5, coverPreference: 0.45 },
    greeting: '火力就位，需要压制就说话。',
    orders: ['收到，我架枪。', '弹药够，放心打。'],
    lowHp: '弹链还在，人快不行了。',
    contact: '重火力来了，都低头。',
  },
  scout: {
    tone: '机敏',
    traits: ['警觉', '嘴快'],
    speechStyle: '语速快，先报方位',
    weapon: 'MP7 冲锋枪',
    armor: '轻量防弹衣',
    items: ['侦察无人机', '闪光弹', '急救包'],
    behavior: { aggression: 0.5, cohesion: 0.5, riskTolerance: 0.65, coverPreference: 0.5 },
    greeting: '我先摸前面，别跟太紧。',
    orders: ['明白，我去探路。', '脚步放轻，跟我。'],
    lowHp: '我挂彩了，别管我，先看前面。',
    contact: '发现动静，不止一个。',
  },
  sniper: {
    tone: '冷峻',
    traits: ['耐心', '寡言'],
    speechStyle: '低声，只报结果',
    weapon: 'M24 狙击步枪',
    armor: '伪装服',
    items: ['备用弹匣', '观察镜', '绷带'],
    behavior: { aggression: 0.45, cohesion: 0.4, riskTolerance: 0.3, coverPreference: 0.85 },
    greeting: '视野清空，等你给目标。',
    orders: ['收到，进入射位。', '给我一点时间。'],
    lowHp: '位置暴露，我需要撤。',
    contact: '高价值目标出现。',
  },
};

const GENERAL_BARKS = {
  spawn: ['已就位，听你指挥。', '进入位置，武器上膛。', '小队就位，随时能动。'],
  contact: ['前方接触，注意掩体。', '发现敌人，别贸然露头。', '有动静，准备交火。'],
  hit: ['中弹了，还能动！', '擦伤，不碍事。', '挨了一下，火力太密。'],
  lowHp: ['我撑不住了，掩护我！', '伤太重，需要止血。', '别管我，先稳住阵线。'],
  reload: ['换弹，掩护我三秒。', '弹匣空了，正在装填。', '换弹中，别让我暴露。'],
  orderAck: ['收到。', '明白，执行。', '照你说的办。'],
  revive: ['撑住，我拉你起来。', '别睡，看着我。', '医疗包到了。'],
  clear: ['区域安全。', '敌人清空，可以推进。', '干净了，继续。'],
};

const BARK_ROLE_LINES = {
  medic: {
    revive: ['按住伤口，我数到三。', '别动，先给你止血。'],
    lowHp: ['我自己能处理，先救别人。'],
  },
  support: {
    reload: ['弹链还长，等我换完。', '机枪过热，给我几秒。'],
    contact: ['重火力压制，你们跟紧。'],
  },
  scout: {
    contact: ['侧翼有人，两个以上。', '脚步不对，不止一队。'],
    clear: ['前面干净，我先过。'],
  },
  sniper: {
    contact: ['目标进入射界。', '风偏修正，等我开枪。'],
    clear: ['视野内无目标。'],
  },
};

const GENERIC_TARGETS = new Set([
  '火力', '敌人', '敌方', '目标', '他们', '她们', '这里', '那里', '那边',
  '前方', '队友', '人', '他', '她', '大家', 'the enemy', 'enemies', 'enemy',
  'target', 'them', 'it', 'area', 'position', 'all',
]);

const GENERIC_CASUALTY = new Set([
  '队友', '他', '她', '人', '伤员', '倒下的人', 'downed', 'casualty', 'him', 'her',
]);

const AI_DISCLAIMER = /作为一个?\s*(?:AI|人工智能|语言模型)|我是(?:一个)?\s*(?:AI|人工智能|语言模型)|as an ai\b|language model|提示词|系统提示/i;

function isObject(v) {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

function clamp(n, min, max, fallback) {
  const num = Number(n);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function clamp01(n, fallback) {
  let num = Number(n);
  if (!Number.isFinite(num)) return fallback;
  if (num > 1 && num <= 10) num /= 10;
  return Math.min(1, Math.max(0, num));
}

function round2(n) {
  return Math.round(Number(n) * 100) / 100;
}

function cleanText(v, maxLength) {
  return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

function asString(v, fallback, maxLength) {
  const text = cleanText(v, maxLength);
  if (!text || AI_DISCLAIMER.test(text)) return fallback;
  return text;
}

function asLines(v, fallback, maxCount) {
  const source = Array.isArray(v) ? v : (typeof v === 'string' ? [v] : []);
  const out = [];
  for (const item of source) {
    const line = cleanText(item, 80);
    if (line && !AI_DISCLAIMER.test(line)) out.push(line);
    if (out.length >= maxCount) break;
  }
  return out.length ? out : fallback.slice();
}

function normalizeSettings(settings) {
  const source = readAiSettings(settings);
  const ai = isObject(source.ai) ? source.ai : {};
  const npc = isObject(source.npc) ? source.npc : {};
  return Object.assign({}, source, ai, npc);
}

function normalizeRole(role, archetype) {
  const raw = String(role == null ? '' : role).trim().toLowerCase();
  if (ROLES.includes(raw)) return raw;
  const text = `${role == null ? '' : role} ${archetype == null ? '' : archetype}`.toLowerCase();
  for (const id of ROLES) {
    if (ROLE_ALIASES[id].some((alias) => text.includes(alias))) return id;
  }
  return 'rifleman';
}

function normalizeTeam(team) {
  if (Array.isArray(team)) return team.filter(isObject);
  if (isObject(team)) {
    for (const key of ['members', 'allies', 'units', 'npcs']) {
      if (Array.isArray(team[key])) return team[key].filter(isObject);
    }
  }
  return [];
}

function collectTaken(existing) {
  const taken = new Set();
  const add = (v) => {
    if (v != null && v !== '') taken.add(String(v).toLowerCase());
  };
  if (Array.isArray(existing)) {
    for (const item of existing) {
      if (isObject(item)) {
        add(item.name);
        add(item.callsign);
        add(item.id);
      } else {
        add(item);
      }
    }
  }
  return taken;
}

function npcIdentity(npc) {
  if (!npc) return 'npc';
  if (typeof npc === 'string') return npc;
  return String(npc.id || npc.callsign || npc.name || 'npc');
}

function command(type, extra = {}) {
  const out = { type };
  if (extra.targetId) out.targetId = extra.targetId;
  if (extra.position) out.position = extra.position;
  if (extra.npcId) out.npcId = extra.npcId;
  if (extra.style) out.style = extra.style;
  if (extra.formation) out.formation = extra.formation;
  if (extra.note) out.note = extra.note;
  out.urgency = extra.urgency || 'normal';
  return out;
}

function cleanToken(raw) {
  let token = String(raw == null ? '' : raw).trim();
  token = token.replace(/[。！？!?，,；;：:]/g, ' ').trim();
  token = token.split(/\s+/)[0] || '';
  token = token.replace(/^(?:一下|这个|那个)/, '');
  token = token.replace(/(?:一下|吧|啊|呀|了|嘛)$/, '');
  return token.slice(0, 24);
}

function normalizeHistory(history) {
  if (!Array.isArray(history)) return [];
  const out = [];
  for (const item of history.slice(-8)) {
    if (!isObject(item)) continue;
    let content = cleanText(item.content != null ? item.content : item.text, 200);
    if (!content) continue;
    let role = item.role;
    if (role !== 'user' && role !== 'assistant') {
      const speaker = String(item.speaker || item.from || '').toLowerCase();
      role = speaker === 'player' || speaker === 'user' ? 'user' : 'assistant';
    }
    out.push({ role, content });
  }
  return out;
}

export class NpcDirector {
  constructor(options = {}) {
    const opts = isObject(options) ? options : {};
    this.world = opts.world || null;
    this.rng = typeof opts.rng === 'function'
      ? opts.rng
      : (opts.rng && typeof opts.rng.next === 'function' ? () => opts.rng.next() : Math.random);
    this.settings = normalizeSettings(opts.settings);
    this.provider = opts.provider || null;
    this._providerInjected = !!opts.provider;
    if (!this.provider) this.provider = providerFromSettings(this.settings);
    this._lastCall = new Map();
    this._barkCache = new Map();
    this._usedNames = new Set();
    this._usedCallsigns = new Set();
    this._seq = 0;
  }

  configure(settings) {
    this.settings = normalizeSettings(settings);
    if (settings && isObject(settings.provider) && typeof settings.provider.chat === 'function') {
      this.provider = settings.provider;
      this._providerInjected = true;
    } else if (!this._providerInjected) {
      this.provider = providerFromSettings(this.settings);
    }
    return this;
  }

  isEnabled() {
    const s = this.settings;
    if (s.mode === 'off') return false;
    if (s.enabled === false || s.aiEnabled === false) return false;
    if (s.disabled === true || s.masterSwitch === false || s.master === false) return false;
    if (s.npcEnabled === false || s.npcDirector === false) return false;
    return true;
  }

  _apiAllowed() {
    return this.isEnabled()
      && this.settings.mode !== 'local'
      && !!this.provider
      && typeof this.provider.chat === 'function';
  }

  _rand() {
    try {
      const value = Number(this.rng());
      if (Number.isFinite(value)) return Math.min(0.999999, Math.max(0, value));
    } catch (e) {
      // 落到 Math.random
    }
    return Math.random();
  }

  _pick(list) {
    if (!Array.isArray(list) || list.length === 0) return '';
    return list[Math.floor(this._rand() * list.length)];
  }

  _nextSuffix() {
    this._seq += 1;
    return `${this._seq.toString(36)}${Math.floor(this._rand() * 0xffff).toString(36)}`;
  }

  _uniqueName(existingNames) {
    const taken = collectTaken(existingNames);
    for (const used of this._usedNames) taken.add(used);
    for (let i = 0; i < 40; i++) {
      const name = this._pick(NAME_POOL);
      if (name && !taken.has(name.toLowerCase())) return name;
    }
    return `${this._pick(NAME_POOL)}-${this._seq + 1}`;
  }

  _uniqueCallsign(existingNames) {
    const taken = collectTaken(existingNames);
    for (const used of this._usedCallsigns) taken.add(used);
    for (let i = 0; i < 40; i++) {
      const callsign = this._pick(CALLSIGN_POOL);
      if (callsign && !taken.has(callsign.toLowerCase())) return callsign;
    }
    return `${this._pick(CALLSIGN_POOL)}${this._seq + 1}`;
  }

  _reserve(profile) {
    if (!profile) return;
    if (profile.name) this._usedNames.add(String(profile.name).toLowerCase());
    if (profile.callsign) this._usedCallsigns.add(String(profile.callsign).toLowerCase());
  }

  _localProfile(role, playerLevel, existingNames) {
    const template = ROLE_TEMPLATES[role] || ROLE_TEMPLATES.rifleman;
    const level = clamp(playerLevel, 1, 60, 1);
    const levelBonus = level * 0.002;
    return {
      id: `npc_${role}_${this._nextSuffix()}`,
      name: this._uniqueName(existingNames),
      callsign: this._uniqueCallsign(existingNames),
      role,
      personality: {
        tone: template.tone,
        traits: template.traits.slice(),
        speechStyle: template.speechStyle,
      },
      loadout: {
        weapon: template.weapon,
        armor: template.armor,
        items: template.items.slice(),
      },
      behavior: {
        aggression: round2(clamp01(template.behavior.aggression + levelBonus, 0.5)),
        cohesion: round2(clamp01(template.behavior.cohesion + levelBonus / 2, 0.6)),
        riskTolerance: round2(clamp01(template.behavior.riskTolerance, 0.4)),
        coverPreference: round2(clamp01(template.behavior.coverPreference, 0.6)),
      },
      dialogue: {
        greeting: template.greeting,
        orders: template.orders.slice(),
        lowHp: template.lowHp,
        contact: template.contact,
      },
      meta: { provider: 'local' },
    };
  }

  _mergeProfile(template, data, existingNames) {
    const personality = isObject(data.personality) ? data.personality : {};
    const loadout = isObject(data.loadout) ? data.loadout : {};
    const behavior = isObject(data.behavior) ? data.behavior : {};
    const dialogue = isObject(data.dialogue) ? data.dialogue : {};

    const taken = collectTaken(existingNames);
    for (const used of this._usedNames) taken.add(used);
    let name = asString(data.name, template.name, 12);
    if (taken.has(name.toLowerCase())) name = template.name;

    const callsignSeed = asString(data.callsign, template.callsign, 12)
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, '');
    let callsign = callsignSeed || template.callsign;
    const takenCallsigns = collectTaken(existingNames);
    for (const used of this._usedCallsigns) takenCallsigns.add(used);
    if (takenCallsigns.has(callsign.toLowerCase())) callsign = template.callsign;

    return {
      id: template.id,
      name,
      callsign,
      role: template.role,
      personality: {
        tone: asString(personality.tone, template.personality.tone, 24),
        traits: asLines(personality.traits, template.personality.traits, 4),
        speechStyle: asString(personality.speechStyle, template.personality.speechStyle, 40),
      },
      loadout: {
        weapon: asString(loadout.weapon, template.loadout.weapon, 30),
        armor: asString(loadout.armor, template.loadout.armor, 30),
        items: asLines(loadout.items, template.loadout.items, 4),
      },
      behavior: {
        aggression: round2(clamp01(behavior.aggression, template.behavior.aggression)),
        cohesion: round2(clamp01(behavior.cohesion, template.behavior.cohesion)),
        riskTolerance: round2(clamp01(behavior.riskTolerance, template.behavior.riskTolerance)),
        coverPreference: round2(clamp01(behavior.coverPreference, template.behavior.coverPreference)),
      },
      dialogue: {
        greeting: asString(dialogue.greeting, template.dialogue.greeting, 80),
        orders: asLines(dialogue.orders, template.dialogue.orders, 3),
        lowHp: asString(dialogue.lowHp, template.dialogue.lowHp, 80),
        contact: asString(dialogue.contact, template.dialogue.contact, 80),
      },
      meta: { provider: 'local' },
    };
  }

  _generateMessages(role, playerLevel, scene = {}) {
    const schema = {
      name: '2-4 字中文姓名',
      callsign: '大写英文代号',
      personality: { tone: '两个字', traits: ['2-3 个词'], speechStyle: '一句话' },
      loadout: { weapon: '武器名', armor: '护甲名', items: ['2-3 件物品'] },
      behavior: {
        aggression: '0-1',
        cohesion: '0-1',
        riskTolerance: '0-1',
        coverPreference: '0-1',
      },
      dialogue: {
        greeting: '见面台词',
        orders: ['2 句服从命令的短句'],
        lowHp: '低血量台词',
        contact: '接敌台词',
      },
    };
    return [
      {
        role: 'system',
        content: '你是硬核战术游戏的队友设定生成器。只输出 JSON，不要解释，不要 Markdown。台词必须是中文口语，不要提及 AI。角色要能与给定剧情参数自然共存，不冒充已有剧情角色，不改写剧情。',
      },
      {
        role: 'user',
        content: [
          `生成一名队友，定位 ${role}，玩家等级 ${playerLevel}。`,
          '剧情参数（角色、章节、队伍、好感、旗标；可能不完整）：' + JSON.stringify(scene, null, 0).slice(0, 2000),
          '性格要能由定位与剧情参数自然推出，装备符合定位，不要超人化。',
          `严格按这个结构输出：${JSON.stringify(schema)}`,
        ].join('\n'),
      },
    ];
  }

  async _callApi(messages, options = {}) {
    if (!this.provider || typeof this.provider.chat !== 'function') {
      throw new Error('没有可用的 AI provider');
    }
    const callOptions = {};
    if (options.json) callOptions.json = true;
    const configuredTimeout = Number(this.settings.apiTimeoutMs);
    if (Number.isFinite(configuredTimeout) && configuredTimeout > 0) {
      callOptions.timeoutMs = configuredTimeout;
    }
    // 导演层再兜一次底：即便注入的 provider 不实现超时，也不会卡住游戏循环。
    const limit = Number.isFinite(configuredTimeout) && configuredTimeout > 0
      ? configuredTimeout
      : 30000;
    let timer = null;
    try {
      const pending = Promise.resolve(this.provider.chat(messages, callOptions));
      const timeoutPromise = new Promise((resolve, reject) => {
        timer = setTimeout(() => reject(new Error('AI 调用超时')), limit);
      });
      const text = await Promise.race([pending, timeoutPromise]);
      if (typeof text === 'string') return text;
      if (text == null) return '';
      return String(text);
    } finally {
      clearTimeout(timer);
    }
  }

  async generateTeammate(input = {}) {
    const opts = isObject(input) ? input : {};
    const role = normalizeRole(opts.role, opts.archetype);
    const playerLevel = clamp(opts.playerLevel, 1, 60, 1);
    const existingNames = Array.isArray(opts.existingNames) ? opts.existingNames : [];
    const scene = isObject(opts.scene) ? opts.scene : {};
    let profile = this._localProfile(role, playerLevel, existingNames);

    if (this._apiAllowed() && this._canCall('generate')) {
      try {
        const reply = await this._callApi(this._generateMessages(role, playerLevel, scene), { json: true });
        const data = parseLooseJson(reply);
        const usable = isObject(data) && ['name', 'callsign', 'personality', 'loadout', 'behavior', 'dialogue']
          .some((key) => isObject(data[key]) || (typeof data[key] === 'string' && data[key].trim()));
        if (usable) {
          profile = this._mergeProfile(profile, data, existingNames);
          profile.meta = { provider: 'api' };
        }
      } catch (e) {
        // 网络、超时、鉴权或 JSON 异常都静默回退本地模板
      }
    }
    // 初始提示词：把角色设定 + 剧情参数固化下来，后续对话/演出/延长剧情都复用它。
    profile.scene = scene;
    profile.systemPrompt = this.buildInitialPrompt(profile, scene);
    profile.meta = Object.assign({ provider: 'local', promptVersion: 1 }, profile.meta || {});
    this._reserve(profile);
    return profile;
  }

  // ── 剧情/对话 AI：初始提示词 + 结构化回复（台词 + 动作 + 表情） ──
  // scene 来自剧情文件与当前战局：章节、节点、说话人、好感、伤势、最近行为。
  buildInitialPrompt(profile = {}, scene = {}) {
    const p = isObject(profile) ? profile : {};
    const personality = isObject(p.personality) ? p.personality : {};
    const behavior = isObject(p.behavior) ? p.behavior : {};
    const lines = [
      '你在《Asaka》这款硬核战术游戏里扮演一个角色，不是助手，不要解释设定，不要提及 AI、模型或提示词。',
      `角色名：${asString(p.name, '队友', 24)}；代号：${asString(p.callsign, '—', 24)}；定位：${asString(p.role, 'rifleman', 16)}。`,
      `语气：${asString(personality.tone, '克制', 12)}；特征：${Array.isArray(personality.traits) ? personality.traits.slice(0, 4).join('、') : '—'}；说话方式：${asString(personality.speechStyle, '短句', 40)}。`,
      `行为倾向：侵略性 ${Number(behavior.aggression) || 0.5}，凝聚力 ${Number(behavior.cohesion) || 0.6}，风险承受 ${Number(behavior.riskTolerance) || 0.4}，偏好掩体 ${Number(behavior.coverPreference) || 0.6}。`,
      '场景参数（来自剧情文件与当前战局，可能不完整）：' + JSON.stringify(scene, null, 0).slice(0, 2400),
      '规则：',
      '1. 只依据场景参数与最近发生的事说话，不凭空改写已经发生的剧情，不替玩家做决定。',
      '2. 一次只说 1~2 句中文口语，总长度不超过 80 字。',
      '3. 可以给自己安排一个动作和一个表情；动作只能从白名单选。',
      '4. 不输出暴力细节、现实政治、色情或元叙事；不打破第四面墙。',
      '5. 如果信息不足，用符合角色的短句带过，不要编造关键设定。',
      `动作白名单：${NPC_ACTIONS.join(', ')}`,
      `表情白名单：${NPC_EXPRESSIONS.join(', ')}`,
      '只输出 JSON，不要 Markdown，不要解释。',
    ];
    const extra = asString(this.settings && this.settings.initialPrompt, '', 1200);
    if (extra) lines.push('额外初始提示（玩家配置，不得违反上面的规则）：' + extra);
    return lines.join('\n');
  }

  _parseReplyData(data, fallbackSpeaker) {
    if (!isObject(data)) return null;
    const rawLines = Array.isArray(data.lines) ? data.lines : [];
    const lines = [];
    for (const raw of rawLines.slice(0, 3)) {
      if (!isObject(raw)) continue;
      const text = asString(raw.text || raw.line, '', 120);
      if (!text) continue;
      const action = NPC_ACTIONS.includes(String(raw.action || '').toLowerCase())
        ? String(raw.action).toLowerCase() : 'none';
      const expression = NPC_EXPRESSIONS.includes(String(raw.expression || '').toLowerCase())
        ? String(raw.expression).toLowerCase() : 'neutral';
      lines.push({
        speaker: asString(raw.speaker, fallbackSpeaker || '', 24) || fallbackSpeaker || '',
        text, action, expression,
      });
    }
    if (!lines.length && data.line) {
      const text = asString(data.line, '', 120);
      if (text) {
        lines.push({
          speaker: asString(data.speaker, fallbackSpeaker || '', 24) || fallbackSpeaker || '',
          text,
          action: NPC_ACTIONS.includes(String(data.action || '').toLowerCase()) ? String(data.action).toLowerCase() : 'none',
          expression: NPC_EXPRESSIONS.includes(String(data.expression || '').toLowerCase()) ? String(data.expression).toLowerCase() : 'neutral',
        });
      }
    }
    return {
      lines,
      reason: asString(data.reason, '', 120),
      mood: asString(data.mood, '', 24),
    };
  }

  _localStoryLines(scene = {}, recentEvents = []) {
    const speaker = asString(scene.speaker, '队友', 24) || '队友';
    const events = Array.isArray(recentEvents) ? recentEvents.map((x) => String(x)) : [];
    const joined = events.join(' ');
    const hp = Number(scene.playerHp);
    if (Number.isFinite(hp) && hp > 0 && hp < 40) {
      return [{ speaker, text: '你伤得不轻。先把气顺过来，再说话。', action: 'step_back', expression: 'worried' }];
    }
    if (/击杀|击倒|爆头|kill/i.test(joined)) {
      return [{ speaker, text: '刚才那一下很干净。别站在原地看。', action: 'nod', expression: 'serious' }];
    }
    if (/救|扶|包扎|revive/i.test(joined)) {
      return [{ speaker, text: '人还在。手别抖。', action: 'kneel', expression: 'relieved' }];
    }
    return [{ speaker, text: '……还有话没说完，但先记着。', action: 'look_around', expression: 'serious' }];
  }

  async generateReply(input = {}) {
    const opts = isObject(input) ? input : {};
    const npc = isObject(opts.npc) ? opts.npc : {};
    const scene = isObject(opts.scene) ? opts.scene : {};
    const history = Array.isArray(opts.history) ? opts.history.slice(-8) : [];
    const playerText = asString(opts.playerText, '', 400);
    const fallback = this._localStoryLines(scene, opts.recentEvents || [])[0];
    if (!this._apiAllowed() || !this._canCall('reply')) {
      return { ...fallback, meta: { provider: 'local' } };
    }
    try {
      const messages = [
        { role: 'system', content: this.buildInitialPrompt(npc, scene) },
        ...history.map((h) => ({
          role: h.role === 'player' ? 'user' : 'assistant',
          content: asString(h.text, '', 400),
        })).filter((m) => m.content),
        {
          role: 'user',
          content: '玩家刚才说：' + (playerText || '（沉默）') + '\n请用 JSON 回复：{"lines":[{"speaker":"' + (npc.callsign || npc.name || '队友') + '","text":"1~2 句中文台词","action":"nod","expression":"serious"}]}',
        },
      ];
      const reply = await this._callApi(messages, { json: true });
      const parsed = this._parseReplyData(parseLooseJson(reply), npc.callsign || npc.name || '队友');
      if (parsed && parsed.lines.length) return { ...parsed.lines[0], lines: parsed.lines, meta: { provider: 'api' } };
    } catch (e) {
      // 静默回退
    }
    return { ...fallback, meta: { provider: 'local' } };
  }

  // 剧情延展：读取章节/节点/最近行为，申请 1~3 句额外对话；没有 API 时给一句本地保守台词。
  async extendStory(input = {}) {
    const opts = isObject(input) ? input : {};
    const scene = isObject(opts.scene) ? opts.scene : {};
    const recentEvents = Array.isArray(opts.recentEvents) ? opts.recentEvents.slice(-12) : [];
    const speaker = asString(scene.speaker, '队友', 24) || '队友';
    if (scene.allowAi === false || scene.forbidden) return { lines: [], reason: 'disabled', meta: { provider: 'none' } };
    if (!this._apiAllowed() || !this._canCall('extend')) {
      const local = this._localStoryLines(scene, recentEvents);
      if (!local.length || /还有话没说完/.test(local[0].text)) {
        return { lines: [], reason: 'no-signal', meta: { provider: 'local' } };
      }
      return { lines: local, reason: 'local-template', meta: { provider: 'local' } };
    }
    try {
      const messages = [
        { role: 'system', content: this.buildInitialPrompt(opts.npc || { name: speaker }, scene) },
        {
          role: 'user',
          content: [
            '你刚刚经历了这一段剧情，现在申请把对话延长 1~3 句，只补充当下角色会说的话，不改变剧情走向。',
            '最近发生的行为/数据：' + JSON.stringify(recentEvents),
            '严格输出 JSON：{"lines":[{"speaker":"' + speaker + '","text":"中文台词","action":"nod","expression":"serious"}],"reason":"为什么这句值得留下"}',
            '如果没有任何值得补充的内容，输出 {"lines":[],"reason":"无需延长"}。',
          ].join('\n'),
        },
      ];
      const reply = await this._callApi(messages, { json: true });
      const parsed = this._parseReplyData(parseLooseJson(reply), speaker);
      if (parsed && parsed.lines.length) {
        return { lines: parsed.lines, reason: parsed.reason || 'api', meta: { provider: 'api' } };
      }
      return { lines: [], reason: parsed ? parsed.reason : 'api-empty', meta: { provider: 'api' } };
    } catch (e) {
      return { lines: this._localStoryLines(scene, recentEvents), reason: 'api-failed-fallback', meta: { provider: 'local' } };
    }
  }

  _canCall(key) {
    const gap = Number.isFinite(Number(this.settings.minCallIntervalMs))
      ? Math.max(0, Number(this.settings.minCallIntervalMs))
      : 1000;
    const now = Date.now();
    const last = this._lastCall.get(key) || 0;
    if (now - last < gap) return false;
    this._lastCall.set(key, now);
    return true;
  }

  _playerPosition() {
    const world = this.world;
    if (!world) return null;
    let pos = null;
    try {
      pos = (world.player && (world.player.position || world.player.pos)) || world.playerPosition || null;
    } catch (e) {
      pos = null;
    }
    if (Array.isArray(pos) && pos.length >= 2) {
      return { x: Number(pos[0]) || 0, y: Number(pos[1]) || 0, z: Number(pos[2]) || 0 };
    }
    if (pos && Number.isFinite(Number(pos.x))) {
      return { x: Number(pos.x), y: Number(pos.y) || 0, z: Number(pos.z) || 0 };
    }
    try {
      const got = typeof world.getPlayerPosition === 'function' ? world.getPlayerPosition() : null;
      if (got && Number.isFinite(Number(got.x))) {
        return { x: Number(got.x), y: Number(got.y) || 0, z: Number(got.z) || 0 };
      }
    } catch (e) {
      // ignore
    }
    return null;
  }

  _worldEntities() {
    const world = this.world;
    if (!world) return [];
    const out = [];
    for (const key of ['entities', 'enemies', 'actors', 'units']) {
      let value = null;
      try {
        value = world[key];
      } catch (e) {
        value = null;
      }
      if (Array.isArray(value)) out.push(...value.filter(isObject));
      else if (typeof Map !== 'undefined' && value instanceof Map) {
        out.push(...Array.from(value.values()).filter(isObject));
      } else if (isObject(value)) out.push(...Object.values(value).filter(isObject));
    }
    return out;
  }

  _resolveTarget(token, team) {
    const raw = cleanToken(token);
    if (!raw) return undefined;
    const lower = raw.toLowerCase();
    if (['我', '我们', 'me', 'us', 'player', '队长'].includes(lower)) return 'player';
    if (GENERIC_TARGETS.has(lower)) return undefined;
    const candidates = normalizeTeam(team).concat(this._worldEntities());
    for (const member of candidates) {
      if (!member) continue;
      const fields = [member.id, member.name, member.callsign, member.role]
        .filter((v) => v != null && v !== '')
        .map((v) => String(v).toLowerCase());
      if (fields.some((field) => field === lower || field.includes(lower) || lower.includes(field))) {
        return member.id || member.name || raw;
      }
    }
    return raw;
  }

  _pickCasualty(team) {
    const members = normalizeTeam(team);
    const down = members.find((m) => m.down === true || m.state === 'down'
      || (!m.dead && Number.isFinite(Number(m.hp)) && Number(m.hp) <= 0));
    return down ? (down.id || down.name) : undefined;
  }

  _spreadCommands(team) {
    const members = normalizeTeam(team);
    if (!members.length) return [command('move', { formation: 'spread' })];
    const base = this._playerPosition();
    return members.map((member, index) => {
      const angle = (Math.PI * 2 * index) / members.length;
      const position = base
        ? {
          x: round2(base.x + Math.cos(angle) * 3),
          y: round2(base.y),
          z: round2(base.z + Math.sin(angle) * 3),
        }
        : undefined;
      return command('move', {
        npcId: member.id || member.name,
        position,
        formation: 'spread',
      });
    });
  }

  _parseClause(clause, team) {
    const text = String(clause == null ? '' : clause).trim();
    if (!text) return null;

    // 停火必须先于“自由开火”判定
    if (/停火|停止射击|停止开火|别开枪|不要开枪|别开火|不要开火|cease\s*fire|hold\s+your\s+fire|hold\s+fire|check\s+fire/i.test(text)) {
      return command('hold', { urgency: 'high', note: 'ceasefire' });
    }

    const reviveMatch = text.match(/(?:去)?(?:救|救援|拉起|扶起|revive|heal|pick\s*up)\s*(.*)$/i);
    if (reviveMatch) {
      const token = cleanToken(reviveMatch[1]);
      let target;
      if (!token || GENERIC_CASUALTY.has(token.toLowerCase())) target = this._pickCasualty(team);
      else target = this._resolveTarget(token, team);
      return command('revive', { targetId: target, urgency: 'high' });
    }

    if (/跟我来|跟着我|跟随我|跟随|跟我|跟上|follow\s+me|follow|on\s+me|regroup|stick\s+with\s+me/i.test(text)) {
      return command('follow', { targetId: 'player' });
    }

    if (/掩护我|掩护|cover\s+me|cover|covering\s+fire/i.test(text)) {
      const rest = cleanToken(text.replace(/^.*?(?:掩护|cover(?:\s+me)?)/i, ''));
      const target = rest && rest !== '我' ? this._resolveTarget(rest, team) : 'player';
      return command('cover', { targetId: target || 'player' });
    }

    if (/撤退|撤离|后撤|^撤|retreat|fall\s*back|pull\s*back|withdraw/i.test(text)) {
      return command('retreat', { urgency: 'high' });
    }

    if (/原地待命|待命|保持位置|别动|不要动|停下|stay\s+put|stand\s*by|hold\s+position|hold\s+here|wait\s+here/i.test(text)) {
      return command('hold');
    }

    if (/守住这里|守住|防守|防御|守住阵地|保护这里|defend|hold\s+the\s+(?:position|line|ground)|hold\s+position|secure\s+the\s+area/i.test(text)) {
      return command('defend', { position: this._playerPosition() || undefined });
    }

    if (/散开|分散|展开队形|拉开距离|spread\s*out|spread|fan\s*out/i.test(text)) {
      return this._spreadCommands(team);
    }

    if (/搜刮|搜索物资|捡装备|拾取|loot|scavenge|grab\s+(?:the\s+)?(?:supplies|ammo)/i.test(text)) {
      return command('loot', { urgency: 'low' });
    }

    if (/自由开火|自由射击|随意开火|开火|射击|weapons\s+free|free\s+fire|open\s+fire|engage\s+at\s+will/i.test(text)) {
      return command('attack', { style: 'free' });
    }

    if (/压制|火力压制|suppress|suppressing\s+fire|pinning\s+fire/i.test(text)) {
      const rest = cleanToken(text.replace(/^.*?(?:压制|suppress(?:ing)?(?:\s+fire)?|pinning\s+fire)/i, ''));
      return command('attack', { targetId: this._resolveTarget(rest, team), style: 'suppress' });
    }

    const focusMatch = text.match(/^(?:集火|集中火力|优先(?:打|攻击)?|先打|打掉|干掉|攻击|击杀|击毙|打|focus(?:\s+fire)?(?:\s+on)?|attack|engage|take\s+out|kill)\s*(.*)$/i);
    if (focusMatch) {
      const token = cleanToken(focusMatch[1]);
      return command('attack', { targetId: this._resolveTarget(token, team), urgency: 'high' });
    }

    if (/移动到|前进|推进|过去|去(?:到)?|move|advance|go\s+to|push/i.test(text)) {
      const coords = text.match(/(-?\d+(?:\.\d+)?)\s*[,，]\s*(-?\d+(?:\.\d+)?)/);
      const position = coords
        ? { x: Number(coords[1]), y: 0, z: Number(coords[2]) }
        : undefined;
      return command('move', { position });
    }

    return null;
  }

  order(team, text) {
    try {
      const raw = String(text == null ? '' : text).trim();
      if (!raw) return [];
      const clauses = raw
        .replace(/[。；;！!？?]/g, '，')
        .split(/[，,、\n]|然后|接着|之后|同时/)
        .map((part) => part.trim())
        .filter(Boolean);
      const commands = [];
      for (const clause of clauses) {
        const parsed = this._parseClause(clause, team);
        if (Array.isArray(parsed)) commands.push(...parsed);
        else if (parsed) commands.push(parsed);
      }
      return commands;
    } catch (e) {
      return [];
    }
  }

  _localBark(npc, event, context) {
    const general = GENERAL_BARKS[event] || GENERAL_BARKS.orderAck;
    const roleLines = npc && npc.role && BARK_ROLE_LINES[npc.role]
      ? BARK_ROLE_LINES[npc.role][event]
      : null;
    const pool = Array.isArray(roleLines) && roleLines.length
      ? roleLines.concat(general)
      : general;
    let line = this._pick(pool) || '明白。';
    const target = context && context.targetName ? cleanText(context.targetName, 12) : '';
    if (target && (event === 'contact' || event === 'hit')) line = `目标${target}，${line}`;
    return line;
  }

  _cleanLine(value) {
    let text = cleanText(value, 80);
    text = text.replace(/^["'“”‘’\-*·\d.、)（(\s]+/, '').trim();
    if (!text || AI_DISCLAIMER.test(text)) return '';
    return text;
  }

  _cleanReply(value) {
    const text = cleanText(value, 200);
    if (!text || AI_DISCLAIMER.test(text)) return '';
    const parts = text.match(/[^。！？!?]+[。！？!?]?/g) || [text];
    return parts
      .map((part) => part.trim())
      .filter(Boolean)
      .slice(0, 2)
      .join('')
      .slice(0, 140)
      .trim();
  }

  _barkMessages(npc, context) {
    const personality = (npc && npc.personality) || {};
    const target = context && context.targetName ? `当前目标：${cleanText(context.targetName, 12)}。` : '';
    return [
      {
        role: 'system',
        content: '你是硬核战术游戏的队友台词生成器。只输出 JSON，不要解释。台词中文口语，每条一句话，不得提及 AI。',
      },
      {
        role: 'user',
        content: [
          `角色：${npc && npc.name ? npc.name : '队友'}，定位 ${npc && npc.role ? npc.role : 'rifleman'}，性格 ${personality.tone || '沉稳'}。`,
          target,
          `为这些事件各写一句台词：${BARK_EVENTS.join('、')}。`,
          '输出结构：{"lines":{"spawn":"","contact":"","hit":"","lowHp":"","reload":"","orderAck":"","revive":"","clear":""}}',
        ].filter(Boolean).join('\n'),
      },
    ];
  }

  async _fetchBarks(npc, context) {
    const reply = await this._callApi(this._barkMessages(npc, context), { json: true });
    const data = parseLooseJson(reply);
    const bag = isObject(data) && isObject(data.lines)
      ? data.lines
      : (isObject(data) && isObject(data.barks) ? data.barks : data);
    if (!isObject(bag)) throw new Error('台词 JSON 结构无效');
    const lines = {};
    for (const event of BARK_EVENTS) {
      const line = this._cleanLine(bag[event]);
      if (line) lines[event] = line;
    }
    if (Object.keys(lines).length === 0) throw new Error('台词 JSON 为空');
    return lines;
  }

  // 异步返回一句台词；不想等网络时用 barkSync（只读缓存与本地库）。
  async bark(npc, event, context) {
    const key = BARK_EVENTS.includes(String(event)) ? String(event) : 'orderAck';
    const id = npcIdentity(npc);
    const cacheKey = `${id}|${key}`;
    const cached = this._barkCache.get(cacheKey);
    if (cached) return cached;
    const local = this._localBark(npc, key, context);
    if (!this._apiAllowed() || !this._canCall(`bark:${id}`)) return local;
    try {
      const lines = await this._fetchBarks(npc, context);
      for (const eventName of BARK_EVENTS) {
        if (lines[eventName]) this._barkCache.set(`${id}|${eventName}`, lines[eventName]);
      }
      return this._barkCache.get(cacheKey) || local;
    } catch (e) {
      return local;
    }
  }

  // 不等待网络时用；只读缓存与本地台词库。
  barkSync(npc, event, context) {
    const key = BARK_EVENTS.includes(String(event)) ? String(event) : 'orderAck';
    const id = npcIdentity(npc);
    return this._barkCache.get(`${id}|${key}`) || this._localBark(npc, key, context);
  }

  _localChat(npc, playerText) {
    const text = String(playerText || '').toLowerCase();
    const dialogue = (npc && npc.dialogue) || {};
    if (/撤退|撤离|后撤|retreat|fall\s*back|pull\s*back/.test(text)) {
      return '收到，我压着后撤，你先走。';
    }
    if (/敌人|接敌|contact|enemy|enemies/.test(text)) {
      return '看见了，右侧掩体后面，至少两个。';
    }
    if (/受伤|中弹|血|痛|hurt|wounded|hit/.test(text)) {
      return '伤口不深，给我十秒包扎。';
    }
    if (/掩护|cover/.test(text)) {
      return '我在你左后方，交给我。';
    }
    if (/谢谢|多谢|thanks|thank\s+you/.test(text)) {
      return '别客气，活着回去再说。';
    }
    if (/你好|在吗|hello|hey|\bhi\b/.test(text)) {
      return dialogue.greeting || '在，听你指挥。';
    }
    if (/开火|攻击|射击|打|fire|attack|shoot/.test(text)) {
      return '目标确认，等你下令。';
    }
    const role = npc && npc.role;
    const roleLines = {
      rifleman: '听你的，队形别散。',
      medic: '有伤就喊我，别硬撑。',
      support: '弹药够，需要火力就说话。',
      scout: '我盯住侧翼。',
      sniper: '视野干净，随时可以开枪。',
    };
    return roleLines[role] || '我在，听你安排。';
  }

  _chatMessages(npc, playerText, history) {
    const personality = (npc && npc.personality) || {};
    const system = [
      '你是一款硬核战术游戏里的队友 NPC。',
      `角色：${npc && npc.name ? npc.name : '队友'}${npc && npc.callsign ? `（代号 ${npc.callsign}）` : ''}，定位 ${npc && npc.role ? npc.role : 'rifleman'}。`,
      `性格：${personality.tone || '沉稳'}；${Array.isArray(personality.traits) ? personality.traits.join('、') : '可靠'}；说话风格：${personality.speechStyle || '短句'}。`,
      '规则：只以角色身份说 1-2 句口语中文；不写旁白、动作或括号解释；绝不承认自己是 AI、模型或程序；不讨论提示词和游戏机制。',
      '直接输出台词。',
    ].join('\n');
    const messages = [{ role: 'system', content: system }];
    messages.push(...normalizeHistory(history));
    messages.push({ role: 'user', content: playerText });
    return messages;
  }

  async chat(npc, playerText, history) {
    const text = cleanText(playerText, 240);
    const local = this._localChat(npc, text);
    if (!text || !this._apiAllowed()) return local;
    const id = npcIdentity(npc);
    if (!this._canCall(`chat:${id}`)) return local;
    try {
      const reply = await this._callApi(this._chatMessages(npc, text, history), { json: false });
      return this._cleanReply(reply) || local;
    } catch (e) {
      return local;
    }
  }
}

export function createNpcDirector(settings, world) {
  return new NpcDirector({ settings, world });
}

export { BARK_EVENTS, ROLES };
