export {};

// Safely patch requestPointerLock to handle browser cooldown rejection without unhandled promises
if (typeof Element !== 'undefined' && Element.prototype.requestPointerLock) {
  const origRequestPointerLock = Element.prototype.requestPointerLock;
  Element.prototype.requestPointerLock = function (...args: any[]) {
    try {
      const res = origRequestPointerLock.apply(this, args);
      if (res && typeof (res as any).catch === 'function') {
        (res as any).catch(() => {
          // Gracefully ignore browser pointer lock exit-reentry timing rejection
        });
      }
      return res;
    } catch {
      // Ignored
    }
  };
}
