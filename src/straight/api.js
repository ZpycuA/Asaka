/* ============================================================
   Straight 联机 · 脚本 API
   ------------------------------------------------------------
   暴露 window.AsakaStraight，供大厅脚本面板与调试使用。
   runScript 使用 new Function，把危险全局置为 undefined 参数；
   这不是完整安全沙箱（JS 语言层面仍可绕过），只用于本地脚本。
   ============================================================ */

export const API_VERSION = '1.0.0';

const MAX_SCRIPT_LENGTH = 20000;

// 这些名字在脚本函数体内被参数遮蔽为 undefined
const SHADOWED_GLOBALS = Object.freeze([
  'window',
  'document',
  'globalThis',
  'fetch',
  'eval',
  'self',
  'top',
  'parent',
  'frames',
  'localStorage',
  'sessionStorage',
  'XMLHttpRequest',
  'WebSocket',
  'Function',
  'process',
  'require',
  'module',
  'exports',
  'setTimeout',
  'setInterval',
  'queueMicrotask',
  'importScripts',
  'console',
]);

/**
 * 执行用户脚本。
 * @param {object} api 白名单 API
 * @param {string} source 脚本体，可 return 一个值
 * @returns {*} 脚本返回值
 */
export function runScript(api, source) {
  if (typeof source !== 'string') throw new TypeError('脚本源码必须是字符串');
  if (source.length > MAX_SCRIPT_LENGTH) throw new Error(`脚本超过 ${MAX_SCRIPT_LENGTH} 字符上限`);
  // 注意：参数名 eval 与严格模式冲突，因此函数体不声明 "use strict"；
  // 通过冻结的空 this 阻断 this === globalThis 的逃逸。
  const runner = new Function('api', ...SHADOWED_GLOBALS, source);
  const sandboxThis = Object.freeze(Object.create(null));
  const args = SHADOWED_GLOBALS.map(() => undefined);
  return runner.call(sandboxThis, api, ...args);
}

/**
 * 构造脚本 API。所有方法通过闭包访问网络层，不依赖全局变量。
 */
export function createScriptAPI({ net, registry, version = API_VERSION } = {}) {
  if (!net) throw new Error('createScriptAPI 需要 net');
  if (!registry) throw new Error('createScriptAPI 需要 registry');

  const api = {
    version,
    protocolVersion: 1,

    registerMode(def) {
      return registry.register(def);
    },

    listModes() {
      return registry.list().map((mode) => ({
        id: mode.id,
        name: mode.name,
        desc: mode.desc,
        type: mode.type,
        teams: mode.teams.slice(),
        maxPlayers: mode.maxPlayers,
        durationSec: mode.durationSec,
      }));
    },

    on(event, cb) {
      net.on(event, cb);
      return api;
    },

    off(event, cb) {
      net.off(event, cb);
      return api;
    },

    send(cmd, payload) {
      return net.command(cmd, payload);
    },

    getSnapshot() {
      return net.getSnapshot();
    },

    getSelf() {
      return net.getSelf();
    },

    chat(text) {
      return net.chat(text);
    },

    runScript(source) {
      return runScript(api, source);
    },
  };

  return Object.freeze(api);
}

/** 把 API 挂到 window.AsakaStraight，返回卸载函数 */
export function installStraightGlobal(api, win = (typeof globalThis !== 'undefined' ? globalThis : null)) {
  if (!win || typeof win !== 'object') return () => {};
  const previous = win.AsakaStraight;
  win.AsakaStraight = api;
  return () => {
    if (win.AsakaStraight === api) win.AsakaStraight = previous;
  };
}
