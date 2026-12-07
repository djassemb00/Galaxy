/** The standalone HTML supplies these URLs before the app starts; web/Android keep normal paths. */
type AssetHost = typeof globalThis & { __MADAR_EMBEDDED_ASSETS__?: Readonly<Record<string, string>> };

export function assetUrl(path: string): string {
  const assets = (globalThis as AssetHost).__MADAR_EMBEDDED_ASSETS__;
  return assets && Object.prototype.hasOwnProperty.call(assets, path) ? assets[path] : path;
}
