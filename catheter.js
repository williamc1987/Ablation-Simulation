let mouseX = 0;
let mouseY = 0;

window.addEventListener('mousemove', e => {
    // Normalize mouse coordinates to -1 to 1
    mouseX = (e.clientX / window.innerWidth) * 2 - 1;
    mouseY = -(e.clientY / window.innerHeight) * 2 + 1;
});

export function createCatheter(scene) {
    const group = new THREE.Group();

    // The Active Tip
    const tipGeom = new THREE.SphereGeometry(0.1, 32, 32);
    const tipMat = new THREE.MeshPhongMaterial({
        color: 0xcccccc,
        specular: 0xffffff,
        shininess: 100,
        emissive: 0x000000
    });
    const tip = new THREE.Mesh(tipGeom, tipMat);
    group.add(tip);

    // The Shaft segment
    const shaftGeom = new THREE.CylinderGeometry(0.06, 0.06, 1, 16);
    const shaftMat = new THREE.MeshPhongMaterial({ color: 0x222222 });
    const shaft = new THREE.Mesh(shaftGeom, shaftMat);
    shaft.position.z = 0.5;
    shaft.rotation.x = Math.PI / 2;
    group.add(shaft);

    scene.add(group);

    // Return the tip mesh for color updates, but use the group for position
    group.tip = tip;
    return group;
}

export function updateCatheter(catheter) {
    // Smoothly move the catheter towards the mouse position
    // We map mouse X/Y to a 3D plane
    const targetX = mouseX * 3;
    const targetY = mouseY * 2.5;
    const targetZ = Math.sin(Date.now() * 0.001) * 0.5; // Slight breathing motion

    catheter.position.x += (targetX - catheter.position.x) * 0.08;
    catheter.position.y += (targetY - catheter.position.y) * 0.08;
    catheter.position.z += (targetZ - catheter.position.z) * 0.05;

    // Add a slight tilt based on velocity
    catheter.rotation.y = (targetX - catheter.position.x) * 0.2;
    catheter.rotation.x = -(targetY - catheter.position.y) * 0.2;
}

// Helper to access the tip material easily
Object.defineProperty(THREE.Group.prototype, 'material', {
    get: function () { return this.tip ? this.tip.material : null; }
});
