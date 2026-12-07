const { randomBytes, scryptSync } = require('node:crypto');
const { StringDecoder } = require('node:string_decoder');

if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== 'function') {
  console.error('Run this command from an interactive terminal.');
  process.exit(1);
}

process.stderr.write('Enter the new admin password (input is hidden): ');
process.stdin.setRawMode(true);
process.stdin.resume();
let password = '';
const decoder = new StringDecoder('utf8');

process.stdin.on('data', (chunk) => {
  for (const character of decoder.write(chunk)) {
    if (character === '\u0003') {
      process.stderr.write('\nCancelled.\n');
      process.exit(130);
    }
    if (character === '\r' || character === '\n') {
      process.stdin.setRawMode(false);
      process.stdin.pause();
      process.stderr.write('\n');
      if (password.length < 16 || password.length > 1024) {
        password = '';
        console.error('Use a password between 16 and 1024 characters.');
        process.exit(1);
      }
      const salt = randomBytes(16);
      const n = 32768;
      const r = 8;
      const p = 1;
      const hash = scryptSync(password, salt, 64, { N: n, r, p, maxmem: 128 * 1024 * 1024 });
      password = '';
      process.stdout.write(`scrypt$${n}$${r}$${p}$${salt.toString('hex')}$${hash.toString('hex')}\n`);
      process.exit(0);
    }
    if (character === '\u007f' || character === '\b') {
      password = Array.from(password).slice(0, -1).join('');
    } else if (character >= ' ') {
      password += character;
    }
  }
});
