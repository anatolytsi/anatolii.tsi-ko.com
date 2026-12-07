import { lstatSync, readFileSync } from 'fs';

/** Load a production secret from a read-only mounted secret file; env values remain for local development. */
export const readRuntimeSecret = (name: string): string => {
  const filePath = process.env[`${name}_FILE`];
  if (process.env.NODE_ENV === 'production' && !filePath) {
    throw new Error(`Missing required production secret file setting: ${name}_FILE`);
  }
  if (filePath) {
    const fileStat = lstatSync(filePath);
    if (!fileStat.isFile() || fileStat.isSymbolicLink() || fileStat.size === 0 || fileStat.size > 16_384 || (fileStat.mode & 0o077) !== 0) {
      throw new Error(`Invalid secret file for ${name}`);
    }
    const value = readFileSync(filePath, 'utf8').replace(/[\r\n]+$/, '');
    if (!value) throw new Error(`Empty secret file for ${name}`);
    return value;
  }
  const value = process.env[name];
  if (!value) throw new Error(`Missing required secret: ${name}`);
  return value;
};
