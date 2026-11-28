import crypto from 'node:crypto';

let lastTimestamp = -1;
let sequence = 0;

/**
 * Generates an RFC 9562 compliant sequential UUIDv7 using Node.js native crypto.
 * Uses 48-bit millisecond timestamp, 12-bit sequence counter, and 62 random bits.
 * Sequential ordering prevents PostgreSQL B-Tree index fragmentation during bulk writes.
 */
export function generateUuidV7(): string {
  let timestamp = Date.now();

  if (timestamp === lastTimestamp) {
    sequence = (sequence + 1) & 0x0fff;
    if (sequence === 0) {
      // Millisecond roll-over buffer spin to preserve strict monotonic increase
      while (timestamp <= lastTimestamp) {
        timestamp = Date.now();
      }
    }
  } else {
    sequence = crypto.randomInt(0, 0x1000);
    lastTimestamp = timestamp;
  }

  // 48-bit timestamp in hex (12 hex characters)
  const timeHex = timestamp.toString(16).padStart(12, '0');
  
  // 4-bit version (7) + 12-bit sequence (4 hex characters)
  const verSeqHex = '7' + sequence.toString(16).padStart(3, '0');
  
  // 8 random bytes
  const randomBytes = crypto.randomBytes(8);
  // Set RFC variant (10xx in highest 2 bits of octet 8)
  randomBytes[0] = (randomBytes[0] & 0x3f) | 0x80;
  const randHex = randomBytes.toString('hex'); // 16 hex characters

  // 8-4-4-4-12 representation
  return `${timeHex.slice(0, 8)}-${timeHex.slice(8, 12)}-${verSeqHex}-${randHex.slice(0, 4)}-${randHex.slice(4, 16)}`;
}

/**
 * Generates a standard RFC 4122 v4 UUID using Node 24 native crypto.randomUUID().
 */
export function generateUuidV4(): string {
  return crypto.randomUUID();
}
