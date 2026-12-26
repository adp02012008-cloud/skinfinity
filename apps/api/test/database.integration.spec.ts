import { config as loadEnv } from 'dotenv';
import mongoose, { Types } from 'mongoose';
import { InventorySchema } from '../src/modules/inventory/schemas/inventory.schema';
import { UserSchema } from '../src/modules/users/schemas/user.schema';

loadEnv({ path: '.env' });
const testUri = process.env.MONGODB_TEST_URI;
const describeIfMongo = testUri && !testUri.includes('<db_password>') ? describe : describe.skip;

/**
 * Live MongoDB integration tests (requires MONGODB_TEST_URI pointing to a
 * transaction-capable replica set such as MongoDB Atlas M0 skinfinity_test).
 * Never runs against skinfinity_prod.
 */
describeIfMongo('MongoDB integration tests (live test database)', () => {
  beforeAll(async () => {
    await mongoose.connect(testUri!, { dbName: 'skinfinity_test' });
  });

  afterAll(async () => {
    await mongoose.disconnect();
  });

  it('rejects duplicate normalized user emails via unique index', async () => {
    const User = mongoose.model('IntUser', UserSchema, 'users_int_test');
    await User.syncIndexes();
    const email = `dup-${Date.now()}@example.com`;
    await User.create({ fullName: 'Buyer One', email, normalizedEmail: email, passwordHash: 'x'.repeat(32) });
    await expect(
      User.create({ fullName: 'Buyer Two', email, normalizedEmail: email, passwordHash: 'x'.repeat(32) }),
    ).rejects.toThrow();
    await User.deleteMany({ normalizedEmail: email });
  });

  it('allows only one buyer to atomically reserve the last unit of stock', async () => {
    const Inventory = mongoose.model('IntInventory', InventorySchema, 'inventory_int_test');
    await Inventory.syncIndexes();
    const listingId = new Types.ObjectId();
    const sellerId = new Types.ObjectId();

    await Inventory.create({ sellerId, listingId, availableQuantity: 1, reservedQuantity: 0 });

    const tryReserve = () =>
      Inventory.findOneAndUpdate(
        { listingId, availableQuantity: { $gte: 1 } },
        { $inc: { availableQuantity: -1, reservedQuantity: 1, version: 1 } },
        { new: true },
      );

    const [r1, r2] = await Promise.all([tryReserve(), tryReserve()]);
    const successes = [r1, r2].filter(Boolean);
    expect(successes).toHaveLength(1);

    const finalDoc = await Inventory.findOne({ listingId });
    expect(finalDoc?.availableQuantity).toBe(0);
    expect(finalDoc?.reservedQuantity).toBe(1);

    await Inventory.deleteMany({ listingId });
  });
});
