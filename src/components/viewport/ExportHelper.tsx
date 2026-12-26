import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { exportSceneWithPipeline } from '../../utils/GLTFExportPipeline';

export function ExportHelper() {
  const { scene } = useThree();
  useEffect(() => {
    const handleExport = (e: any) => {
      const exportScene = scene.getObjectByName('export_scene') || scene;
      const isBinary = e?.detail?.binary ?? false;
      const filename = e?.detail?.filename ?? (isBinary ? 'scene.glb' : 'scene.gltf');

      exportSceneWithPipeline(exportScene, {
        binary: isBinary,
        filename,
      }).catch((err) => {
        console.error('[ExportHelper] Export pipeline failed:', err);
      });
    };
    window.addEventListener('export_gltf', handleExport);
    return () => window.removeEventListener('export_gltf', handleExport);
  }, [scene]);

  return null;
}
