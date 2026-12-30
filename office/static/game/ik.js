// Inverse kinematics: you say where the hand or foot must be, and this works out the elbow or knee.

import { Vector3 } from "../vendor/three.js";

const along = new Vector3(), side = new Vector3();

/**
 * Two bones, a and b metres long, from root to target. bend points to where the joint should go.
 * Writes the joint, and pulls the target closer when it is too far away. Returns the joint.
 */
export function twoBones(root, target, a, b, bend, joint) {
  along.subVectors(target, root);
  let far = along.length();
  const most = (a + b) * 0.998, least = Math.abs(a - b) + 0.01;
  along.divideScalar(far || 1);
  if (far > most || far < least) {
    far = Math.min(most, Math.max(least, far));
    target.copy(root).addScaledVector(along, far);
  }
  // Law of cosines
  const until = (a * a - b * b + far * far) / (2 * far), out = Math.sqrt(Math.max(0, a * a - until * until));
  side.copy(bend).addScaledVector(along, -bend.dot(along)).normalize();
  return joint.copy(root).addScaledVector(along, until).addScaledVector(side, out);
}
