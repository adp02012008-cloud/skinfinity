import { config as loadEnv } from 'dotenv';
import { ConfigService } from '@nestjs/config';
import mongoose, { Types } from 'mongoose';
import sharp from 'sharp';
import { GRIDFS_BUCKET_NAME } from '../src/database/database.constants';
import { ALL_SCHEMA_DEFINITIONS } from '../src/database/schema-registry';
import { AuthAuditService } from '../src/modules/auth/services/auth-audit.service';
import { AuthService } from '../src/modules/auth/services/auth.service';
import { CryptoService } from '../src/modules/auth/services/crypto.service';
import { PasswordService } from '../src/modules/auth/services/password.service';
import { TokenService } from '../src/modules/auth/services/token.service';
import { TotpService } from '../src/modules/auth/services/totp.service';
import { BuyerService } from '../src/modules/buyer/buyer.service';
import { AdminService } from '../src/modules/admin/admin.service';
import { SellerPortalService } from '../src/modules/sellers/seller-portal.service';
import { GridFsProvider } from '../src/modules/storage/providers/gridfs.provider';
import { FileValidationService } from '../src/modules/storage/services/file-validation.service';
import { ImageProcessingService } from '../src/modules/storage/services/image-processing.service';
import { StorageService } from '../src/modules/storage/services/storage.service';

loadEnv({ path: '.env' });

const testUri = process.env.MONGODB_TEST_URI;
const describeLive = testUri && !testUri.includes('<db_password>') ? describe : describe.skip;

describeLive('Skinfinity LIVE MongoDB Atlas integration (skinfinity_test)', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const models = new Map<string, mongoose.Model<any>>();
  let authService: AuthService;
  let sellerService: SellerPortalService;
  let adminService: AdminService;
  let buyerService: BuyerService;
  let storageService: StorageService;
  let totpService: TotpService;
  let passwordService: PasswordService;

  const runTag = `live_${Date.now()}`;
  const createdIds: {
    userIds: Types.ObjectId[];
    sellerIds: Types.ObjectId[];
    productIds: Types.ObjectId[];
    listingIds: Types.ObjectId[];
    assetIds: Types.ObjectId[];
  } = { userIds: [], sellerIds: [], productIds: [], listingIds: [], assetIds: [] };

  beforeAll(async () => {
    await mongoose.connect(testUri!, { dbName: 'skinfinity_test', serverSelectionTimeoutMS: 8000 });
    expect(mongoose.connection.db?.databaseName).toBe('skinfinity_test');

    for (const def of ALL_SCHEMA_DEFINITIONS) {
      const m = mongoose.models[def.name] ?? mongoose.model(def.name, def.schema, def.collection);
      models.set(def.name, m);
    }

    await Promise.all([
      models.get('User')!.syncIndexes(),
      models.get('Seller')!.syncIndexes(),
      models.get('Product')!.syncIndexes(),
      models.get('SellerListing')!.syncIndexes(),
      models.get('Inventory')!.syncIndexes(),
      models.get('Wishlist')!.syncIndexes(),
    ]);

    const config = new ConfigService({
      NODE_ENV: 'test',
      JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET || 'fallback-test-secret-must-be-32-chars-long',
      MFA_ENCRYPTION_KEY: process.env.MFA_ENCRYPTION_KEY || 'fallback-mfa-key-16chars',
      STORAGE_WARNING_INFO_PCT: 60,
      STORAGE_WARNING_HIGH_PCT: 80,
      STORAGE_WARNING_CRITICAL_PCT: 90,
    }) as unknown as ConfigService<never, true>;

    passwordService = new PasswordService();
    const cryptoService = new CryptoService();
    const tokenService = new TokenService(config);
    totpService = new TotpService();
    const auditService = new AuthAuditService(models.get('AuditLog'));

    authService = new AuthService(
      config,
      passwordService,
      cryptoService,
      tokenService,
      totpService,
      auditService,
      models.get('User'),
      models.get('Session'),
      models.get('PasswordResetToken'),
      models.get('Address'),
      models.get('Seller'),
      models.get('SellerMembership'),
    );

    const gridFsProvider = new GridFsProvider(mongoose.connection);
    storageService = new StorageService(
      config,
      gridFsProvider,
      new FileValidationService(),
      new ImageProcessingService(),
      models.get('FileAsset'),
      models.get('Product'),
      models.get('Seller'),
    );

    sellerService = new SellerPortalService(
      models.get('Seller'),
      models.get('SellerVerificationDoc'),
      models.get('SellerServiceability'),
      models.get('SellerMembership'),
      models.get('Category'),
      models.get('Brand'),
      models.get('Product'),
      models.get('ProductVariant'),
      models.get('SellerListing'),
      models.get('Inventory'),
      models.get('InventoryMovement'),
      models.get('FileAsset'),
      models.get('Notification'),
    );

    adminService = new AdminService(
      models.get('User'),
      models.get('Session'),
      models.get('Role'),
      models.get('Permission'),
      models.get('Seller'),
      models.get('SellerVerificationDoc'),
      models.get('Product'),
      models.get('SellerListing'),
      models.get('Category'),
      models.get('Brand'),
      models.get('Inventory'),
      models.get('InventoryMovement'),
      models.get('CommissionRule'),
      models.get('Setting'),
      models.get('FileAsset'),
      models.get('AuditLog'),
      models.get('Notification'),
    );

    buyerService = new BuyerService(
      models.get('Category'),
      models.get('Brand'),
      models.get('Product'),
      models.get('ProductVariant'),
      models.get('SellerListing'),
      models.get('Seller'),
      models.get('SellerServiceability'),
      models.get('Inventory'),
      models.get('Promotion'),
      models.get('Review'),
      models.get('Wishlist'),
    );
  });

  afterAll(async () => {
    try {
      const db = mongoose.connection.db;
      if (db && db.databaseName === 'skinfinity_test') {
        await models.get('Wishlist')?.deleteMany({ buyerId: { $in: createdIds.userIds } });
        await models.get('InventoryMovement')?.deleteMany({ sellerId: { $in: createdIds.sellerIds } });
        await models.get('Inventory')?.deleteMany({ sellerId: { $in: createdIds.sellerIds } });
        await models.get('SellerListing')?.deleteMany({ _id: { $in: createdIds.listingIds } });
        await models.get('Product')?.deleteMany({ _id: { $in: createdIds.productIds } });
        await models.get('SellerVerificationDoc')?.deleteMany({ sellerId: { $in: createdIds.sellerIds } });
        await models.get('SellerServiceability')?.deleteMany({ sellerId: { $in: createdIds.sellerIds } });
        await models.get('SellerMembership')?.deleteMany({ sellerId: { $in: createdIds.sellerIds } });
        await models.get('Seller')?.deleteMany({ _id: { $in: createdIds.sellerIds } });
        await models.get('Session')?.deleteMany({ userId: { $in: createdIds.userIds } });
        await models.get('Notification')?.deleteMany({ recipientUserId: { $in: createdIds.userIds } });
        await models.get('AuditLog')?.deleteMany({ actorUserId: { $in: createdIds.userIds } });
        await models.get('User')?.deleteMany({ _id: { $in: createdIds.userIds } });
        await models.get('Category')?.deleteMany({ slug: `cat-${runTag}` });
        await models.get('FileAsset')?.deleteMany({ _id: { $in: createdIds.assetIds } });
        await db.collection(`${GRIDFS_BUCKET_NAME}.files`).deleteMany({ 'metadata.assetId': { $in: createdIds.assetIds.map(String) } });
      }
    } finally {
      await mongoose.disconnect();
    }
  });

  it('supports real MongoDB transaction commit and rollback', async () => {
    const Setting = models.get('Setting')!;
    const key = `tx.test.${runTag}`;

    // Rollback check
    const s1 = await mongoose.startSession();
    s1.startTransaction();
    await Setting.create([{ key, value: 'rollback', category: 'test' }], { session: s1 });
    await s1.abortTransaction();
    await s1.endSession();
    expect(await Setting.findOne({ key })).toBeNull();

    // Commit check
    const s2 = await mongoose.startSession();
    s2.startTransaction();
    await Setting.create([{ key, value: 'commit', category: 'test' }], { session: s2 });
    await s2.commitTransaction();
    await s2.endSession();
    expect((await Setting.findOne({ key }))?.value).toBe('commit');

    await Setting.deleteOne({ key });
  });

  it('enforces atomic concurrent reservation on the last stock unit', async () => {
    const Inventory = models.get('Inventory')!;
    const listingId = new Types.ObjectId();
    const sellerId = new Types.ObjectId();
    await Inventory.create({ sellerId, listingId, availableQuantity: 1, reservedQuantity: 0 });

    const attempt = () =>
      Inventory.findOneAndUpdate(
        { listingId, availableQuantity: { $gte: 1 } },
        { $inc: { availableQuantity: -1, reservedQuantity: 1, version: 1 } },
        { new: true },
      );

    const results = await Promise.all([attempt(), attempt()]);
    expect(results.filter(Boolean)).toHaveLength(1);
    const after = await Inventory.findOne({ listingId });
    expect(after?.availableQuantity).toBe(0);
    expect(after?.reservedQuantity).toBe(1);
    await Inventory.deleteOne({ listingId });
  });

  it('executes complete live Buyer + 2 Sellers + Admin MFA + GridFS + Wishlist + Suspension flow', async () => {
    const pass = 'StrongPassphraseForSkinfinity123!';

    // 1. Register Buyer & test refresh rotation + reuse detection
    const buyerReg = await authService.registerBuyer({
      fullName: 'Test Buyer',
      email: `buyer-${runTag}@example.com`,
      password: pass,
      acceptTerms: true,
    });
    const buyerId = new Types.ObjectId(buyerReg.response.user.id);
    createdIds.userIds.push(buyerId);
    expect(buyerReg.response.user.roles).toEqual(['BUYER']);
    expect(buyerReg.response.user.emailVerified).toBe(false);

    const rotated = await authService.rotateRefreshToken(buyerReg.rawRefreshToken);
    expect(rotated.response.accessToken).toBeDefined();
    // Replaying old refresh token must fail and revoke family
    await expect(authService.rotateRefreshToken(buyerReg.rawRefreshToken)).rejects.toThrow();

    // 2. Register Seller 1 and Seller 2 (both start PENDING, never auto-approved)
    const s1 = await authService.registerSeller({
      fullName: 'Seller One',
      email: `seller1-${runTag}@example.com`,
      password: pass,
      businessName: 'One Traders',
      storeName: `Store One ${runTag}`,
      businessType: 'INDIVIDUAL',
      acceptTerms: true,
    });
    const s2 = await authService.registerSeller({
      fullName: 'Seller Two',
      email: `seller2-${runTag}@example.com`,
      password: pass,
      businessName: 'Two Traders',
      storeName: `Store Two ${runTag}`,
      businessType: 'INDIVIDUAL',
      acceptTerms: true,
    });
    createdIds.userIds.push(new Types.ObjectId(s1.response.user.id), new Types.ObjectId(s2.response.user.id));
    createdIds.sellerIds.push(new Types.ObjectId(s1.seller.id), new Types.ObjectId(s2.seller.id));
    expect(s1.seller.verificationStatus).toBe('PENDING');

    // 3. Admin bootstrap + MFA enroll + verify
    const adminHash = await passwordService.hashPassword(pass);
    const adminUser = await models.get('User')!.create({
      fullName: 'Test Super Admin',
      email: `admin-${runTag}@example.com`,
      normalizedEmail: `admin-${runTag}@example.com`,
      passwordHash: adminHash,
      roles: ['SUPER_ADMIN'],
      accountStatus: 'ACTIVE',
      mfaEnabled: false,
    });
    createdIds.userIds.push(adminUser._id);

    const adminChallenge = await authService.login(
      { email: adminUser.email, password: pass },
      'ADMIN',
    );
    expect(adminChallenge.response.mfaEnrollmentRequired).toBe(true);
    const setup = await authService.setupAdminMfa(adminChallenge.response.mfaChallengeToken!);
    const currentStep = Math.floor(Date.now() / 1000 / 30);
    const code = totpService.generateCodeForStep(setup.manualEntryKey, currentStep);
    const enrolled = await authService.confirmAdminMfaEnrollment({
      challengeToken: adminChallenge.response.mfaChallengeToken!,
      code,
    });
    expect(enrolled.recoveryCodes).toHaveLength(8);
    expect(enrolled.response.portalContext).toBe('ADMIN');

    const adminCtx = {
      userId: adminUser._id.toString(),
      sessionId: 'test',
      portal: 'ADMIN' as const,
      roles: ['SUPER_ADMIN'],
      permissions: enrolled.response.user.permissions,
    };

    // 4. Seller 1 uploads fictional KYC PDF to GridFS + links doc
    const s1Ctx = {
      userId: s1.response.user.id,
      sessionId: 's1',
      portal: 'SELLER' as const,
      roles: ['BUYER', 'SELLER_OWNER'],
      permissions: [],
      sellerId: s1.seller.id,
      sellerRole: 'SELLER_OWNER',
      sellerVerificationStatus: 'PENDING',
      sellerAccountStatus: 'ACTIVE',
    };
    const kycUpload = await storageService.uploadFile({
      buffer: Buffer.from('%PDF-1.7\n% fictional kyc test document\n'),
      originalFilename: 'fictional-kyc.pdf',
      category: 'SELLER_KYC_DOCUMENT',
      actor: s1Ctx,
    });
    createdIds.assetIds.push(new Types.ObjectId(kycUpload.id));
    expect(kycUpload.accessLevel).toBe('RESTRICTED');
    await sellerService.linkDocument(s1Ctx, {
      documentType: 'IDENTITY_PROOF',
      fileAssetId: kycUpload.id,
      originalFilename: 'fictional-kyc.pdf',
    });

    // 5. Admin approves both sellers
    await adminService.approveSeller(adminCtx, new Types.ObjectId(s1.seller.id));
    await adminService.approveSeller(adminCtx, new Types.ObjectId(s2.seller.id));
    s1Ctx.sellerVerificationStatus = 'APPROVED';

    const s2Ctx = {
      userId: s2.response.user.id,
      sessionId: 's2',
      portal: 'SELLER' as const,
      roles: ['BUYER', 'SELLER_OWNER'],
      permissions: [],
      sellerId: s2.seller.id,
      sellerRole: 'SELLER_OWNER',
      sellerVerificationStatus: 'APPROVED',
      sellerAccountStatus: 'ACTIVE',
    };

    // 6. Admin creates category; Seller 1 uploads product image to GridFS (starts PRIVATE), creates & submits product
    const category = await adminService.createCategory(adminCtx, {
      name: `Cat ${runTag}`,
      slug: `cat-${runTag}`,
    });
    const pngBuffer = await sharp({
      create: { width: 800, height: 600, channels: 4, background: { r: 79, g: 70, b: 229, alpha: 1 } },
    })
      .png()
      .toBuffer();
    const imgUpload = await storageService.uploadFile({
      buffer: pngBuffer,
      originalFilename: 'product.png',
      category: 'PRODUCT_IMAGE',
      actor: s1Ctx,
    });
    createdIds.assetIds.push(new Types.ObjectId(imgUpload.id));
    expect(imgUpload.mimeType).toBe('image/webp');
    expect(imgUpload.publicUrl).toBeNull(); // Must NOT be public before approval

    const product = await sellerService.createProduct(s1Ctx, {
      name: `Live Test Serum ${runTag}`,
      description: 'Fictional live integration test product for Skinfinity verification.',
      categoryId: category._id.toString(),
      imageAssetIds: [imgUpload.id],
    });
    createdIds.productIds.push(product._id);

    // Pending product image MUST be blocked publicly
    await expect(storageService.getPublicStream(new Types.ObjectId(imgUpload.id))).rejects.toThrow();

    await sellerService.submitProductForApproval(s1Ctx, product._id);
    await adminService.approveProduct(adminCtx, product._id);

    // After approval, public image stream MUST succeed
    const pubStream = await storageService.getPublicStream(new Types.ObjectId(imgUpload.id));
    pubStream.stream.destroy();

    // 7. Multi-seller offers: Seller 1 @ ₹399 (12), Seller 2 @ ₹379 (8)
    const l1 = await sellerService.createListing(s1Ctx, {
      productId: product._id.toString(),
      sellerSku: `SKU1-${runTag}`,
      sellingPricePaise: 39900,
      mrpPaise: 49900,
      initialStock: 12,
    });
    const l2 = await sellerService.createListing(s2Ctx, {
      productId: product._id.toString(),
      sellerSku: `SKU2-${runTag}`,
      sellingPricePaise: 37900,
      mrpPaise: 49900,
      initialStock: 8,
    });
    createdIds.listingIds.push(l1._id, l2._id);
    await sellerService.setListingStatus(s1Ctx, l1._id, 'ACTIVE');
    await sellerService.setListingStatus(s2Ctx, l2._id, 'ACTIVE');

    // Ownership check: Seller 1 CANNOT modify Seller 2's listing
    await expect(
      sellerService.updateListing(s1Ctx, l2._id, { sellingPricePaise: 100 }),
    ).rejects.toThrow();

    // 8. Serviceability PIN check + Buyer discovery + Wishlist
    await sellerService.createServiceability(s2Ctx, {
      pinCodes: ['590001'],
      shippingChargePaise: 4900,
      estimatedMinDays: 3,
      estimatedMaxDays: 5,
    });
    const svc = await buyerService.checkListingServiceability(l2._id, '590001');
    expect(svc.serviceable).toBe(true);
    expect(svc.shippingChargePaise).toBe(4900);

    const detail = await buyerService.getProductBySlug(product.slug);
    expect(detail.defaultListingId).toBe(l2._id.toString()); // Cheaper in-stock Seller 2 wins!

    const wlItem = await buyerService.addToWishlist(buyerId.toString(), product._id, l2._id.toString());
    const wl = await buyerService.getWishlist(buyerId.toString());
    expect(wl.some((i) => i.id === wlItem._id.toString())).toBe(true);

    // 9. Suspending Seller 1 blocks direct public product image URL immediately!
    await adminService.setSellerAccountStatus(adminCtx, new Types.ObjectId(s1.seller.id), 'SUSPENDED', 'Test suspension');
    await expect(storageService.getPublicStream(new Types.ObjectId(imgUpload.id))).rejects.toThrow();
  }, 60_000);
});
