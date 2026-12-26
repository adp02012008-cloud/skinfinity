import '../../config/load-env';
import mongoose from 'mongoose';
import { COLLECTIONS } from '../database.constants';
import { LedgerEntrySchema } from '../../modules/finance/schemas/ledger-entry.schema';
import { LedgerTransactionSchema } from '../../modules/finance/schemas/ledger-transaction.schema';

async function run(): Promise<void> {
  const uri = process.env.MONGODB_URI;
  const dbName = process.env.MONGODB_DATABASE || 'skinfinity_dev';
  if (!uri) {
    console.error('MONGODB_URI is not set in apps/api/.env.');
    process.exitCode = 1;
    return;
  }

  await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 5000 });
  try {
    const Tx = mongoose.model('LedgerTransaction', LedgerTransactionSchema, COLLECTIONS.LEDGER_TRANSACTIONS);
    const Entry = mongoose.model('LedgerEntry', LedgerEntrySchema, COLLECTIONS.LEDGER_ENTRIES);

    const txs = await Tx.find().lean();
    let unbalanced = 0;

    for (const tx of txs) {
      const entries = await Entry.find({ ledgerTransactionId: tx._id }).lean();
      const debits = entries.filter((e) => e.direction === 'DEBIT').reduce((s, e) => s + e.amountPaise, 0);
      const credits = entries.filter((e) => e.direction === 'CREDIT').reduce((s, e) => s + e.amountPaise, 0);
      if (debits !== credits) {
        unbalanced += 1;
        console.error(`UNBALANCED ${tx.transactionRef}: debits=${debits}, credits=${credits}`);
      }
    }

    console.log(`Finance ledger check complete (${dbName}): transactions=${txs.length}, unbalanced=${unbalanced}`);
    if (unbalanced > 0) process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

void run();
