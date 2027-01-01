import { Types, model, models } from 'mongoose';
import { ALL_SCHEMA_DEFINITIONS } from './schema-registry';
import { COLLECTIONS } from './database.constants';

function getTestModel(name: string) {
  const def = ALL_SCHEMA_DEFINITIONS.find((item) => item.name === name);
  if (!def) {
    throw new Error(`Schema definition not found: ${name}`);
  }
  return models[name] ?? model(name, def.schema, def.collection);
}

describe('Database schema registry & validation', () => {
  it('registers all 52 domain collections', () => {
    expect(ALL_SCHEMA_DEFINITIONS).toHaveLength(Object.keys(COLLECTIONS).length);
    expect(ALL_SCHEMA_DEFINITIONS).toHaveLength(52);
  });

  it('excludes passwordHash from normal User queries', () => {
    const User = getTestModel('User');
    expect(User.schema.path('passwordHash').options.select).toBe(false);
  });

  it('validates User required fields and role enum', () => {
    const User = getTestModel('User');
    const invalid = new User({ fullName: 'A', email: 'test@example.com', normalizedEmail: 'test@example.com', passwordHash: 'short', roles: ['INVALID_ROLE'] });
    const error = invalid.validateSync();
    expect(error).toBeDefined();
    expect(error?.errors.fullName).toBeDefined();
    expect(error?.errors.passwordHash).toBeDefined();
    expect(error?.errors['roles.0']).toBeDefined();
  });

  it('rejects negative inventory quantities', () => {
    const Inventory = getTestModel('Inventory');
    const doc = new Inventory({
      sellerId: new Types.ObjectId(),
      listingId: new Types.ObjectId(),
      availableQuantity: -1,
      reservedQuantity: 0,
    });
    const error = doc.validateSync();
    expect(error?.errors.availableQuantity).toBeDefined();
  });

  it('rejects selling price higher than MRP on SellerListing', async () => {
    const SellerListing = getTestModel('SellerListing');
    const doc = new SellerListing({
      sellerId: new Types.ObjectId(),
      productId: new Types.ObjectId(),
      sellerSku: 'SKU-1',
      sellingPricePaise: 120000,
      mrpPaise: 100000,
    });
    await expect(doc.validate()).rejects.toThrow('sellingPricePaise cannot exceed mrpPaise');
  });

  it('rejects invalid review ratings outside 1..5', () => {
    const Review = getTestModel('Review');
    const doc = new Review({
      buyerId: new Types.ObjectId(),
      productId: new Types.ObjectId(),
      rating: 6,
    });
    const error = doc.validateSync();
    expect(error?.errors.rating).toBeDefined();
  });

  it('rejects negative or non-integer financial ledger amounts', () => {
    const LedgerEntry = getTestModel('LedgerEntry');
    const negative = new LedgerEntry({
      ledgerTransactionId: new Types.ObjectId(),
      financialAccountId: new Types.ObjectId(),
      direction: 'DEBIT',
      amountPaise: -100,
      currency: 'INR',
    });
    expect(negative.validateSync()?.errors.amountPaise).toBeDefined();

    const fractional = new LedgerEntry({
      ledgerTransactionId: new Types.ObjectId(),
      financialAccountId: new Types.ObjectId(),
      direction: 'CREDIT',
      amountPaise: 100.5,
      currency: 'INR',
    });
    expect(fractional.validateSync()?.errors.amountPaise).toBeDefined();
  });

  it('does NOT put a TTL index on inventory_reservations.expiresAt', () => {
    const Reservation = getTestModel('InventoryReservation');
    const indexes = Reservation.schema.indexes();
    const hasTtl = indexes.some(([, options]) => typeof options?.expireAfterSeconds === 'number');
    expect(hasTtl).toBe(false);
  });

  it('does put a TTL index on sessions.expiresAt', () => {
    const Session = getTestModel('Session');
    const indexes = Session.schema.indexes();
    const hasTtl = indexes.some(([, options]) => typeof options?.expireAfterSeconds === 'number');
    expect(hasTtl).toBe(true);
  });
});
