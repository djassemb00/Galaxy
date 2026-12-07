import { describe, expect, it } from 'vitest';
import { assetUrl } from './asset-url';

type AssetHost = typeof globalThis & { __MADAR_EMBEDDED_ASSETS__?: Record<string, string> };

describe('portable game assets', () => {
  it('keeps regular web and Android asset paths intact', () => {
    expect(assetUrl('/models/explorer-m.glb')).toBe('/models/explorer-m.glb');
    expect(assetUrl('/audio/ui.ogg')).toBe('/audio/ui.ogg');
  });

  it('looks up only assets explicitly embedded by the HTML build', () => {
    const host = globalThis as AssetHost;
    const original = host.__MADAR_EMBEDDED_ASSETS__;
    const assets = Object.create({ '/audio/ui.ogg': 'data:inherited' }) as Record<string, string>;
    assets['/models/explorer-m.glb'] = 'data:model/gltf-binary;base64,AAAA';
    try {
      host.__MADAR_EMBEDDED_ASSETS__ = assets;
      expect(assetUrl('/models/explorer-m.glb')).toBe('data:model/gltf-binary;base64,AAAA');
      expect(assetUrl('/audio/ui.ogg')).toBe('/audio/ui.ogg');
    } finally {
      if (original === undefined) delete host.__MADAR_EMBEDDED_ASSETS__;
      else host.__MADAR_EMBEDDED_ASSETS__ = original;
    }
  });
});
