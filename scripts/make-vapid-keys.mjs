#!/usr/bin/env node
// Prints a VAPID key pair for push notifications. Put both lines in .env.
// Keep the private key with the rest of .env: losing it only means each device must subscribe again.
import { generateKeyPairSync } from 'node:crypto';

const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const pub = publicKey.export({ format: 'jwk' });
const priv = privateKey.export({ format: 'jwk' });
const raw = Buffer.concat([
	Buffer.from([4]),
	Buffer.from(pub.x, 'base64url'),
	Buffer.from(pub.y, 'base64url')
]);
console.log(`VAPID_PUBLIC_KEY=${raw.toString('base64url')}`);
console.log(`VAPID_PRIVATE_KEY=${priv.d}`);
