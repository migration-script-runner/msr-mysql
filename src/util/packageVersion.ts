import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

interface PackageMetadata { version: string }

/** Read the adapter version from the installed package manifest. */
export function getPackageVersion(): string {
  const manifestPath = resolve(__dirname, '../../package.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as PackageMetadata;
  return manifest.version;
}
