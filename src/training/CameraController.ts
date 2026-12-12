import { PerspectiveCamera, Plane, Raycaster, Vector2, Vector3 } from 'three';
export class CameraController {
  camera = new PerspectiveCamera(46, 1, 0.1, 140);
  focus = new Vector3(0, 0, 3);
  ray = new Raycaster();
  plane = new Plane(new Vector3(0, 1, 0), 0);
  point = new Vector3(0, 0, -7);
  shake = 0;
  update(x: number, z: number, dt: number) {
    this.focus.lerp(new Vector3(x, 0, z - 2), 1 - Math.exp(-7 * dt));
    this.shake = Math.max(0, this.shake - dt * 1.5);
    this.camera.position
      .copy(this.focus)
      .add(new Vector3(this.shake * Math.sin(this.shake * 90), 21, 15));
    this.camera.lookAt(this.focus);
    this.camera.updateMatrixWorld();
  }
  aim(pointer: { x: number; y: number } | null, w: number, h: number) {
    if (pointer) {
      this.ray.setFromCamera(
        new Vector2((pointer.x / w) * 2 - 1, 1 - (pointer.y / h) * 2),
        this.camera
      );
      this.ray.ray.intersectPlane(this.plane, this.point);
    }
    return this.point;
  }
}
