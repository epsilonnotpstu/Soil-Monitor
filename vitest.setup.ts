import '@testing-library/jest-dom/vitest';

/**
 * Statistics and pairing tests must not depend on the machine's timezone. The
 * field site is fixed at UTC+06:00 and the normaliser anchors naive timestamps
 * there, so the test process runs in UTC and asserts on explicit offsets.
 */
process.env.TZ = 'UTC';
