import type { Connection } from 'mongoose';

export interface DatabaseMigration {
  id: string;
  description: string;
  up(connection: Connection): Promise<void>;
  down(connection: Connection): Promise<void>;
}
