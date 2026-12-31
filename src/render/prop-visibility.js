// Static scenery batches live in world space. Preserve the complete source
// matrices for camera turns. Only upload a new prefix if membership changes.
export function propFilter(THREE) {
  const frustum = new THREE.Frustum(), clip = new THREE.Matrix4();
  const batches = [];
  function register(mesh) {
    if (mesh.count < 2) return;
    const source = mesh.instanceMatrix.array.slice();
    const geometry = mesh.geometry;
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    const bounds = Array.from({length: mesh.count}, (_, i) => {
      mesh.getMatrixAt(i, clip);
      return geometry.boundingSphere.clone().applyMatrix4(clip);
    });
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    batches.push({mesh, source, bounds, active: new Uint8Array(mesh.count).fill(1)});
  }
  function update(camera) {
    if (!batches.length) return;
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const {mesh,source,bounds,active} of batches) {
      if (!mesh.visible) continue;
      let changed = false, count = 0;
      for (let i = 0; i < bounds.length; i++) {
        const visible = +frustum.intersectsSphere(bounds[i]);
        if (visible !== active[i]) changed = true;
        active[i] = visible;
        if (!visible) continue;
        if (changed) {
          const dst = mesh.instanceMatrix.array;
          for (let k = 0; k < 16; k++) dst[count*16+k] = source[i*16+k];
        }
        count++;
      }
      mesh.count = count;
      if (changed && count) mesh.instanceMatrix.needsUpdate = true;
    }
  }
  return {register, update};
}
