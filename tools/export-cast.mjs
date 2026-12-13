// Optional offline export. Run with Node 22 and Three.js 0.160 available to Node.
// Neither the script nor these files are required to start the browser game.
import {mkdir, writeFile} from 'node:fs/promises';
import {AnimationClip, QuaternionKeyframeTrack} from 'three';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {MeshFactory} from '../src/engine.js';
import {looks} from '../src/castModel.js';

globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};

const output = new URL('../assets/actors/',import.meta.url);
await mkdir(output,{recursive:true});
const factory = new MeshFactory();
for (const charId of Object.keys(looks)) {
  const root = factory.build('player',{charId,prazer:charId!=='buwen',studio:true,civilian:true});
  root.name = charId;
  const joints = [];
  root.traverse(node => {
    if (node.userData.part) {
      node.name ||= node.userData.part;
      joints.push(node);
    }
    if (node.userData.isGlow) node.visible = false;
  });
  if (joints.length < 11) throw Error('Missing joints for '+charId);
  // Sample the existing walk in place. The final sample closes one stride.
  const times = [], keys = joints.map(()=>[]);
  const step = Math.PI*2/(3.7*24);
  for(let i=-24;i<=24;i++) {
    root.walkPose({x:0,z:i*step},1/48,false);
    if(i<0) continue;
    times.push(i/48);
    joints.forEach((j,k)=>keys[k].push(...j.quaternion.toArray()));
  }
  const tracks = joints.map((j,k)=>new QuaternionKeyframeTrack(j.name+'.quaternion',times,keys[k]));
  root.walkPose({x:0,z:0},1,true);
  const data = await new GLTFExporter().parseAsync(root,{
    binary:true, animations:[new AnimationClip('Walk',.5,tracks)]
  });
  const view = new DataView(data);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(data,20,view.getUint32(12,true))));
  if (view.getUint32(0,true)!==0x46546c67 || view.getUint32(8,true)!==data.byteLength ||
      json.animations[0].channels.length!==joints.length) throw Error('Invalid GLB '+charId);
  await writeFile(new URL(charId+'.glb',output),new Uint8Array(data));
  console.log(charId, data.byteLength,json.meshes.length,json.animations[0].channels.length);
}
