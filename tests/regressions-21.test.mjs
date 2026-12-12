import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
const game = read('../src/game.js');
const ai = read('../src/ai.js');
const thermal = read('../src/thermal.js');

test('步枪 range 不再被 ×10（300m 枪不能算成 3000m）', () => {
  assert.ok(!/const range = \(def\.range \|\| 50\) \* 10/.test(game),
    'range 仍乘了 10，空枪会飞 3000m/10 秒');
  assert.ok(/const range = \(def\.range \|\| 50\) \* \(wmods \? \(wmods\.rangeMul \|\| 1\) : 1\)/.test(game),
    'range 应改回米制并保留 rangeMul');
});

test('反光不再在 AI update 最前面 return', () => {
  assert.ok(!/if \(enemy\._glintDodgeUntil && world\.time < enemy\._glintDodgeUntil\) \{\s*this\._glintDodge/.test(ai),
    '旧的整帧抢占仍然存在');
  assert.ok(!/_glintDodge\(world, enemy, dt\)/.test(ai), '旧 _glintDodge 调用应已删除');
  assert.ok(/_glintReactUntil/.test(ai), '新的低优先级反光字段缺失');
});

test('热像通道隐藏第一人称枪模，并使用长距离', () => {
  assert.ok(/camera\.children/.test(thermal) && /hidden\.push/.test(thermal),
    '热像通道必须隐藏 camera.children');
  assert.ok(/range: mode === 'scope' \? 600 : 180/.test(game),
    '热像瞄具仍不是 600m');
  assert.ok(/_tubeMesh/.test(thermal), '镜圈应按真实镜筒投影');
});
