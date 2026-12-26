import { describe, it, expect, beforeEach } from 'vitest';
import {
  saveAssetBuffer,
  saveAssetFile,
  getAssetFile,
  deleteAssetFile,
  getAllAssetFiles,
  restoreAllAssetFiles,
  clearAssetFilesForTesting,
  getMimeTypeForFilename,
} from './AssetFileManager';
import { isLiveBlobUrl } from './blobRegistry';

describe('AssetFileManager', () => {
  beforeEach(async () => {
    await clearAssetFilesForTesting();
  });

  it('correctly infers MIME types for 3D model, texture, and audio extensions', () => {
    expect(getMimeTypeForFilename('avatar.glb')).toBe('model/gltf-binary');
    expect(getMimeTypeForFilename('scene.gltf')).toBe('model/gltf+json');
    expect(getMimeTypeForFilename('mesh.obj')).toBe('text/plain');
    expect(getMimeTypeForFilename('character.fbx')).toBe('application/octet-stream');
    expect(getMimeTypeForFilename('diffuse.png')).toBe('image/png');
    expect(getMimeTypeForFilename('sound.mp3')).toBe('audio/mpeg');
  });

  it('saves and retrieves asset buffers directly in the asset file store', async () => {
    const rawData = new TextEncoder().encode('GLTF Binary Mock Buffer');
    const buffer = rawData.buffer;

    const { fileKey, liveUrl } = await saveAssetBuffer('test_model_1', buffer, 'model.glb', 'model/gltf-binary');

    expect(fileKey).toBe('test_model_1');
    expect(liveUrl.startsWith('blob:')).toBe(true);
    expect(isLiveBlobUrl(liveUrl)).toBe(true);

    const retrieved = await getAssetFile('test_model_1');
    expect(retrieved).not.toBeNull();
    expect(retrieved?.id).toBe('test_model_1');
    expect(retrieved?.name).toBe('model.glb');
    expect(retrieved?.size).toBe(buffer.byteLength);
  });

  it('saves File objects with saveAssetFile and provides an active live Blob URL', async () => {
    const file = new File(['mock binary content for glb'], 'Knight.glb', {
      type: 'model/gltf-binary',
    });

    const { fileKey, liveUrl, size } = await saveAssetFile('file_knight', file);

    expect(fileKey).toBe('file_knight');
    expect(size).toBe(file.size);
    expect(isLiveBlobUrl(liveUrl)).toBe(true);

    const all = await getAllAssetFiles();
    expect(all.length).toBe(1);
    expect(all[0].name).toBe('Knight.glb');
  });

  it('recreates fresh live Blob URLs across reload via restoreAllAssetFiles', async () => {
    const file = new File(['gltf content here'], 'House.glb', { type: 'model/gltf-binary' });
    await saveAssetFile('file_house', file);

    const restoredMap = await restoreAllAssetFiles();
    expect(restoredMap.has('file_house')).toBe(true);
    const restoredUrl = restoredMap.get('file_house');
    expect(restoredUrl?.startsWith('blob:')).toBe(true);
    expect(isLiveBlobUrl(restoredUrl)).toBe(true);
  });

  it('deletes stored asset files', async () => {
    const file = new File(['temp data'], 'Temp.glb', { type: 'model/gltf-binary' });
    await saveAssetFile('file_temp', file);

    await deleteAssetFile('file_temp');
    const retrieved = await getAssetFile('file_temp');
    expect(retrieved).toBeNull();
  });
});
