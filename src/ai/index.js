/* ============================================================
   LaiAsaka Engine · AI 模块汇总入口
   ------------------------------------------------------------
   接线方可以按需单独 import 子模块，也可以从这里统一取。
   本目录不修改现有游戏文件，也不在顶层访问浏览器全局。
   ============================================================ */

export {
  AI_SETTINGS_STORAGE_KEY,
  DEFAULT_AI_BASE_URL,
  DEFAULT_AI_MODEL,
  DEFAULT_AI_TIMEOUT_MS,
  OpenAICompatibleProvider,
  providerFromSettings,
  parseLooseJson,
  readAiSettings,
} from './providers.js';

export {
  NpcDirector,
  createNpcDirector,
  BARK_EVENTS,
  ROLES,
  NPC_ACTIONS,
  NPC_EXPRESSIONS,
  AI_GENERATED_WARNING,
} from './npcDirector.js';

export {
  VoiceService,
  OPENAI_VOICES,
  VOICE_PROVIDERS,
} from './voice.js';
