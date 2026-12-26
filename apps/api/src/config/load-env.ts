import path from 'node:path';
import dotenv from 'dotenv';

// Load apps/api/.env BEFORE Nest module decorators evaluate process.env.
// Existing environment variables (CI, tests, shell overrides) take precedence.
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env.local') });
