import { PerspectiveCamera, Plane, Raycaster, Vector2, Vector3 } from 'three';
export class CameraController {
  zoom = true;
  wide = false;
  camera = new PerspectiveCamera(50, 1, 0.1, 140);
  focus = new Vector3(0, 0, 3);
  ray = new Raycaster();
  plane = new Plane(new Vector3(0, 1, 0), 0);
  point = new Vector3(0, 0, -7);
  shake = 0;
  strikeX = 0;
  strikeZ = 0;
  emphasis = 0;
  update(
    x: number,
    z: number,
    dt: number,
    player?: import('./PlayerController.ts').PlayerController
  ) {
    const v = player?.body.velocity,
      lead = player?.fast ? 0.13 : 0.08;
    const fov = this.zoom
      ? player?.fast
        ? 62
        : player?.state === 'SPRINT'
          ? 55
          : 50
      : 50;
    this.camera.fov +=
      (fov +
        (this.zoom ? this.emphasis : 0) +
        (this.wide && this.zoom ? 3 : 0) -
        this.camera.fov) *
      (1 - Math.exp(-7 * dt));
    this.camera.updateProjectionMatrix();
    this.focus.lerp(
      new Vector3(
        x + (v?.x ?? 0) * lead,
        ((player?.body.position.y ?? 0.55) - 0.55) * 0.55,
        z - 2 + (v?.z ?? 0) * lead
      ),
      1 - Math.exp(-(player?.fast ? 11 : 8) * dt)
    );
    this.shake = Math.max(0, this.shake - dt * 1.5);
    this.camera.position
      .copy(this.focus)
      .add(
        new Vector3(
          this.shake * Math.sin(this.shake * 90) + this.strikeX * this.shake,
          21,
          15 + this.strikeZ * this.shake
        )
      );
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
