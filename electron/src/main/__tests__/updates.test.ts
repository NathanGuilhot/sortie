import { describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ app: {}, net: {} }));

import { compareVersions, evaluateRelease, type Platform } from '../updates';

const BASE = 'https://github.com/NathanGuilhot/sortie/releases/download/v0.2.12';
// Trimmed from GET /repos/NathanGuilhot/sortie/releases/latest on 2026-12-07.
const release = {
  tag_name: 'v0.2.12',
  html_url: 'https://github.com/NathanGuilhot/sortie/releases/tag/v0.2.12',
  assets: [
    'Sortie-0.2.12-arm64.dmg',
    'Sortie-0.2.12-x64.dmg',
    'Sortie-0.2.12.AppImage',
    'sortie-desktop_0.2.12_amd64.deb',
    'Sortie-Setup-0.2.12.exe',
  ].map((name) => ({ name, browser_download_url: `${BASE}/${name}` })),
};

const mac: Platform = { os: 'darwin', arch: 'arm64', isAppImage: false };

function downloadFor(platform: Platform): string | undefined {
  const result = evaluateRelease(release, '0.2.11', platform);
  return result.status === 'available' ? result.update.downloadUrl : undefined;
}

describe('compareVersions', () => {
  it('compares numerically, not as strings', () => {
    expect(compareVersions('0.2.10', '0.2.9')).toBe(1);
    expect(compareVersions('0.2.9', '0.2.10')).toBe(-1);
    expect(compareVersions('1.0.0', '0.9.99')).toBe(1);
    expect(compareVersions('0.2.12', '0.2.12')).toBe(0);
  });

  it('ignores a suffix instead of treating the tag as newer', () => {
    expect(compareVersions('0.3.0-beta.1', '0.3.0')).toBe(0);
    expect(compareVersions('0.2.13-beta.1', '0.3.0')).toBe(-1);
  });
});

describe('evaluateRelease', () => {
  it('reports up to date when the release is not newer', () => {
    expect(evaluateRelease(release, '0.2.12', mac)).toEqual({ status: 'up-to-date' });
    expect(evaluateRelease(release, '0.3.0', mac)).toEqual({ status: 'up-to-date' });
  });

  it('reports the version without the tag prefix', () => {
    const result = evaluateRelease(release, '0.2.11', mac);
    expect(result).toMatchObject({ status: 'available', update: { version: '0.2.12' } });
  });

  it('picks the installer for each platform', () => {
    expect(downloadFor(mac)).toBe(`${BASE}/Sortie-0.2.12-arm64.dmg`);
    expect(downloadFor({ ...mac, arch: 'x64' })).toBe(`${BASE}/Sortie-0.2.12-x64.dmg`);
    expect(downloadFor({ os: 'win32', arch: 'x64', isAppImage: false })).toBe(
      `${BASE}/Sortie-Setup-0.2.12.exe`,
    );
    expect(downloadFor({ os: 'linux', arch: 'x64', isAppImage: true })).toBe(
      `${BASE}/Sortie-0.2.12.AppImage`,
    );
    expect(downloadFor({ os: 'linux', arch: 'x64', isAppImage: false })).toBe(
      `${BASE}/sortie-desktop_0.2.12_amd64.deb`,
    );
  });

  it('falls back to the release page when no installer matches', () => {
    expect(downloadFor({ os: 'freebsd', arch: 'x64', isAppImage: false })).toBe(release.html_url);
    const noAssets = { ...release, assets: [] };
    const result = evaluateRelease(noAssets, '0.2.11', mac);
    expect(result).toMatchObject({ update: { downloadUrl: release.html_url } });
  });
});
