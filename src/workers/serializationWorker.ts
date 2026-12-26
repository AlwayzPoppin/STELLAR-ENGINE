import { sanitizeObjectsSync } from '../utils/sceneSerialization';

self.onmessage = (event: MessageEvent) => {
  const { type, requestId, objects } = event.data;

  if (type === 'SERIALIZE') {
    try {
      if (!Array.isArray(objects)) {
        self.postMessage({ type: 'SERIALIZE_SUCCESS', requestId, jsonString: '[]' });
        return;
      }

      const safeObjects = sanitizeObjectsSync(objects);
      const jsonString = JSON.stringify(safeObjects);
      self.postMessage({ type: 'SERIALIZE_SUCCESS', requestId, jsonString });
    } catch (err: any) {
      self.postMessage({ type: 'SERIALIZE_ERROR', requestId, error: err.message || 'Serialization failed' });
    }
  }
};
