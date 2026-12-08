import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from './password-constants.js';

const scrypt = promisify(scryptCallback);
const PASSWORD_BYTES = 64;
const SALT_BYTES = 16;
const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const HASH_PATTERN = /^scrypt\$16384\$8\$1\$[0-9a-f]{32}\$[0-9a-f]{128}$/i;
export { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from './password-constants.js';
export const DUMMY_PASSWORD_HASH = `scrypt$16384$8$1$${'0'.repeat(32)}$${'0'.repeat(128)}`;

export function isValidPassword(password) {
  return typeof password === 'string'
    && password.length >= MIN_PASSWORD_LENGTH
    && password.length <= MAX_PASSWORD_LENGTH;
}

export async function hashPassword(password) {
  const salt = randomBytes(SALT_BYTES);
  const derivedKey = await scrypt(password, salt, PASSWORD_BYTES, SCRYPT_OPTIONS);
  return `scrypt$16384$8$1$${salt.toString('hex')}$${derivedKey.toString('hex')}`;
}

export async function verifyPassword(password, storedHash) {
  if (typeof storedHash !== 'string' || !HASH_PATTERN.test(storedHash)) return false;
  const [, , , , saltHex, digestHex] = storedHash.split('$');
  const expected = Buffer.from(digestHex, 'hex');
  const actual = await scrypt(password, Buffer.from(saltHex, 'hex'), PASSWORD_BYTES, SCRYPT_OPTIONS);
  return timingSafeEqual(actual, expected);
}
