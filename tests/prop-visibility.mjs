import assert from 'node:assert/strict';
import * as THREE from '../vendor/three/three.module.min.js';
import {propFilter} from '../src/render/prop-visibility.js';

const camera = new THREE.PerspectiveCamera(60,1,.1,50);
const batch = new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial(),4);
const positions = [[0,0,-8],[0,0,9],[1,0,-10],[0,0,12]];
positions.forEach((p,i)=>batch.setMatrixAt(i,new THREE.Matrix4().makeTranslation(...p)));
batch.computeBoundingSphere();
const filter=propFilter(THREE);
filter.register(batch);
function visible(expected) {
  filter.update(camera);
  assert.equal(batch.count,expected.length);
  for(const [i,idx] of expected.entries()) {
    const m=new THREE.Matrix4();
    batch.getMatrixAt(i,m);
    assert.deepEqual(m.elements.slice(12,15),positions[idx]);
  }
}
visible([0,2]);
const version=batch.instanceMatrix.version;
visible([0,2]);
assert.equal(batch.instanceMatrix.version,version);
camera.rotation.y=Math.PI;
visible([1,3]);
camera.rotation.y=Math.PI/2;
visible([]);
camera.rotation.y=0;
visible([0,2]);
camera.position.z=20;
visible([0,1,2,3]);
console.log('Scenery batches passed camera turns, empty view, unchanged frame and complete restoration');
