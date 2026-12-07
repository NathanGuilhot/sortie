import { app, net } from 'electron';
import fs from 'fs';
import path from 'path';
import type { UpdateCheckResult } from 'shared';

const LATEST_RELEASE_URL = 'https://api.github.com/repos/NathanGuilhot/sortie/releases/latest';

interface ReleaseAsset {
  name: string;
  browser_download_url: string;
}

interface Release {
  tag_name: string;
  html_url: string;
  assets: ReleaseAsset[];
}

export interface Platform {
  os: NodeJS.Platform;
  arch: string;
  isAppImage: boolean;
}

/** Compares x.y.z versions; anything after a '-' (e.g. -beta.1) is ignored. */
export function compareVersions(a: string, b: string): number {
  const parts = (v: string) =>
    v
      .split('-')[0]
      .split('.')
      .map((n) => parseInt(n, 10) || 0);
  const pa = parts(a);
  const pb = parts(b);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return Math.sign(diff);
  }
  return 0;
}

function assetSuffix({ os, arch, isAppImage }: Platform): string | null {
  if (os === 'darwin') return arch === 'arm64' ? '-arm64.dmg' : '-x64.dmg';
  if (os === 'win32') return '.exe';
  if (os === 'linux') return isAppImage ? '.AppImage' : '.deb';
  return null;
}

export function evaluateRelease(
  release: Release,
  currentVersion: string,
  platform: Platform,
): UpdateCheckResult {
  const version = release.tag_name.replace(/^v/, '');
  if (compareVersions(version, currentVersion) <= 0) return { status: 'up-to-date' };
  const suffix = assetSuffix(platform);
  const asset = suffix ? release.assets.find((a) => a.name.endsWith(suffix)) : undefined;
  return {
    status: 'available',
    update: { version, downloadUrl: asset?.browser_download_url ?? release.html_url },
  };
}

/** The itch app keeps a receipt next to what it installed, and updates those installs itself. */
export function isItchInstall(): boolean {
  const exe = app.getPath('exe');
  const installDir =
    process.platform === 'darwin' ? path.resolve(exe, '../../../..') : path.dirname(exe);
  return fs.existsSync(path.join(installDir, '.itch'));
}

export async function checkForUpdate(): Promise<UpdateCheckResult> {
  if (isItchInstall()) return { status: 'itch' };
  try {
    const res = await net.fetch(LATEST_RELEASE_URL, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': `Sortie/${app.getVersion()}`,
      },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`GitHub responded ${res.status}`);
    const release = (await res.json()) as Release;
    return evaluateRelease(release, app.getVersion(), {
      os: process.platform,
      arch: app.runningUnderARM64Translation ? 'arm64' : process.arch,
      isAppImage: Boolean(process.env.APPIMAGE),
    });
  } catch (error) {
    console.warn('[updates] check failed:', error);
    return { status: 'error' };
  }
}
