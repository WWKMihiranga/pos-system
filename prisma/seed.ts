import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log(' Seeding Paradent POS Database...');

  // Create Admin User
  const passwordHash = await bcrypt.hash('admin123', 10);
  const admin = await prisma.user.upsert({
    where: { email: 'admin@paradentpos.com' },
    update: {},
    create: {
      name: 'Admin',
      email: 'admin@paradentpos.com',
      passwordHash,
      role: 'SUPER_ADMIN',
      phone: '+94 77 123 4567',
    },
  });
  console.log('  ✅ Admin user created');

  // Create Categories
  const categories = await Promise.all([
    prisma.category.upsert({
      where: { slug: 'helmets' },
      update: { icon: null },
      create: { name: 'Helmets', slug: 'helmets' },
    }),
    prisma.category.upsert({
      where: { slug: 'jackets' },
      update: { icon: null },
      create: { name: 'Jackets', slug: 'jackets' },
    }),
    prisma.category.upsert({
      where: { slug: 'gloves' },
      update: { icon: null },
      create: { name: 'Gloves', slug: 'gloves' },
    }),
    prisma.category.upsert({
      where: { slug: 'sunglasses' },
      update: { icon: null },
      create: { name: 'Sunglasses', slug: 'sunglasses' },
    }),
    prisma.category.upsert({
      where: { slug: 'visors' },
      update: { icon: null },
      create: { name: 'Visors', slug: 'visors' },
    }),
    prisma.category.upsert({
      where: { slug: 'riding-gear' },
      update: { icon: null },
      create: { name: 'Riding Gear', slug: 'riding-gear' },
    }),
    prisma.category.upsert({
      where: { slug: 'accessories' },
      update: { icon: null },
      create: { name: 'Accessories', slug: 'accessories' },
    }),
  ]);
  console.log('  ✅ Categories created');

  // Create Brands
  const brands = await Promise.all([
    prisma.brand.upsert({ where: { name: 'AGV' }, update: {}, create: { name: 'AGV' } }),
    prisma.brand.upsert({ where: { name: 'Shoei' }, update: {}, create: { name: 'Shoei' } }),
    prisma.brand.upsert({ where: { name: 'Dainese' }, update: {}, create: { name: 'Dainese' } }),
    prisma.brand.upsert({ where: { name: 'Alpinestars' }, update: {}, create: { name: 'Alpinestars' } }),
    prisma.brand.upsert({ where: { name: 'HJC' }, update: {}, create: { name: 'HJC' } }),
    prisma.brand.upsert({ where: { name: 'LS2' }, update: {}, create: { name: 'LS2' } }),
  ]);
  console.log('  ✅ Brands created');

  const [helmets, jackets, gloves, sunglasses, visors, ridingGear, accessories] = categories;
  const [agv, shoei, dainese, alpinestars, hjc, ls2] = brands;

  // Create Products with Variants
  const products = [
    {
      name: 'AGV K6 S Full Face Helmet',
      slug: 'agv-k6-s',
      categoryId: helmets.id,
      brandId: agv.id,
      basePrice: 120000,
      wholesaleBasePrice: 95000,
      imageUrl: 'https://images.unsplash.com/photo-1707406823823-2cfd35ac241e?ixlib=rb-4.1.0&q=80&fm=jpg&crop=entropy&cs=srgb&w=600&h=600&fit=crop',
      variants: [
        { sku: 'AGV-K6S-BLK-M', barcode: '8001244301001', color: 'Matte Black', size: 'M', retailPrice: 120000, wholesalePrice: 95000, costPrice: 72000, stockQuantity: 12 },
        { sku: 'AGV-K6S-BLK-L', barcode: '8001244301002', color: 'Matte Black', size: 'L', retailPrice: 120000, wholesalePrice: 95000, costPrice: 72000, stockQuantity: 8 },
        { sku: 'AGV-K6S-WHT-M', barcode: '8001244301003', color: 'White', size: 'M', retailPrice: 120000, wholesalePrice: 95000, costPrice: 72000, stockQuantity: 6 },
        { sku: 'AGV-K6S-RED-L', barcode: '8001244301004', color: 'Red', size: 'L', retailPrice: 125000, wholesalePrice: 98000, costPrice: 75000, stockQuantity: 4 },
      ],
      tiers: [
        { minQuantity: 1, maxQuantity: 4, tierPrice: 95000 },
        { minQuantity: 5, maxQuantity: 9, tierPrice: 90000 },
        { minQuantity: 10, maxQuantity: null, tierPrice: 85000 },
      ],
    },
    {
      name: 'Shoei RF-1400 Helmet',
      slug: 'shoei-rf-1400',
      categoryId: helmets.id,
      brandId: shoei.id,
      basePrice: 180000,
      wholesaleBasePrice: 145000,
      imageUrl: 'https://images.unsplash.com/photo-1707406823934-ca4bc9bb0e16?ixlib=rb-4.1.0&q=80&fm=jpg&crop=entropy&cs=srgb&w=600&h=600&fit=crop',
      variants: [
        { sku: 'SHO-RF14-BLK-M', barcode: '4512048491001', color: 'Black', size: 'M', retailPrice: 180000, wholesalePrice: 145000, costPrice: 110000, stockQuantity: 5 },
        { sku: 'SHO-RF14-BLK-L', barcode: '4512048491002', color: 'Black', size: 'L', retailPrice: 180000, wholesalePrice: 145000, costPrice: 110000, stockQuantity: 7 },
        { sku: 'SHO-RF14-BLU-M', barcode: '4512048491003', color: 'Blue', size: 'M', retailPrice: 185000, wholesalePrice: 148000, costPrice: 112000, stockQuantity: 3 },
      ],
      tiers: [
        { minQuantity: 1, maxQuantity: 3, tierPrice: 145000 },
        { minQuantity: 4, maxQuantity: 7, tierPrice: 138000 },
        { minQuantity: 8, maxQuantity: null, tierPrice: 130000 },
      ],
    },
    {
      name: 'HJC i71 Helmet',
      slug: 'hjc-i71',
      categoryId: helmets.id,
      brandId: hjc.id,
      basePrice: 45000,
      wholesaleBasePrice: 35000,
      imageUrl: 'https://images.unsplash.com/photo-1707406823720-5ef941d39d3f?ixlib=rb-4.1.0&q=80&fm=jpg&crop=entropy&cs=srgb&w=600&h=600&fit=crop',
      variants: [
        { sku: 'HJC-I71-BLK-S', barcode: '8804269601001', color: 'Black', size: 'S', retailPrice: 45000, wholesalePrice: 35000, costPrice: 25000, stockQuantity: 20 },
        { sku: 'HJC-I71-BLK-M', barcode: '8804269601002', color: 'Black', size: 'M', retailPrice: 45000, wholesalePrice: 35000, costPrice: 25000, stockQuantity: 15 },
        { sku: 'HJC-I71-WHT-L', barcode: '8804269601003', color: 'White', size: 'L', retailPrice: 45000, wholesalePrice: 35000, costPrice: 25000, stockQuantity: 2 },
      ],
      tiers: [
        { minQuantity: 1, maxQuantity: 9, tierPrice: 35000 },
        { minQuantity: 10, maxQuantity: 19, tierPrice: 32000 },
        { minQuantity: 20, maxQuantity: null, tierPrice: 29000 },
      ],
    },
    {
      name: 'Dainese Racing 4 Leather Jacket',
      slug: 'dainese-racing-4',
      categoryId: jackets.id,
      brandId: dainese.id,
      basePrice: 160000,
      wholesaleBasePrice: 125000,
      imageUrl: 'https://images.unsplash.com/photo-1727515546577-f7d82a47b51d?ixlib=rb-4.1.0&q=80&fm=jpg&crop=entropy&cs=srgb&w=600&h=600&fit=crop',
      variants: [
        { sku: 'DAI-R4-BLK-M', barcode: '8052644501001', color: 'Black', size: 'M', retailPrice: 160000, wholesalePrice: 125000, costPrice: 95000, stockQuantity: 4 },
        { sku: 'DAI-R4-BLK-L', barcode: '8052644501002', color: 'Black', size: 'L', retailPrice: 160000, wholesalePrice: 125000, costPrice: 95000, stockQuantity: 6 },
      ],
      tiers: [],
    },
    {
      name: 'Alpinestars SP-8 V3 Gloves',
      slug: 'alpinestars-sp-8-v3',
      categoryId: gloves.id,
      brandId: alpinestars.id,
      basePrice: 27000,
      wholesaleBasePrice: 20000,
      imageUrl: 'https://images.unsplash.com/photo-1677672939019-622f41a465eb?ixlib=rb-4.1.0&q=80&fm=jpg&crop=entropy&cs=srgb&w=600&h=600&fit=crop',
      variants: [
        { sku: 'ALP-SP8-BLK-M', barcode: '8059347301001', color: 'Black', size: 'M', retailPrice: 27000, wholesalePrice: 20000, costPrice: 14000, stockQuantity: 25 },
        { sku: 'ALP-SP8-BLK-L', barcode: '8059347301002', color: 'Black', size: 'L', retailPrice: 27000, wholesalePrice: 20000, costPrice: 14000, stockQuantity: 18 },
        { sku: 'ALP-SP8-RED-M', barcode: '8059347301003', color: 'Red/Black', size: 'M', retailPrice: 28000, wholesalePrice: 21000, costPrice: 15000, stockQuantity: 10 },
      ],
      tiers: [
        { minQuantity: 1, maxQuantity: 9, tierPrice: 20000 },
        { minQuantity: 10, maxQuantity: null, tierPrice: 17500 },
      ],
    },
    {
      name: 'LS2 Stream II Full Face Helmet',
      slug: 'ls2-stream-ii',
      categoryId: helmets.id,
      brandId: ls2.id,
      basePrice: 28000,
      wholesaleBasePrice: 20000,
      imageUrl: 'https://images.unsplash.com/photo-1701522814811-532e0ce6ef74?ixlib=rb-4.1.0&q=80&fm=jpg&crop=entropy&cs=srgb&w=600&h=600&fit=crop',
      variants: [
        { sku: 'LS2-STR2-BLK-M', barcode: '6923221601001', color: 'Gloss Black', size: 'M', retailPrice: 28000, wholesalePrice: 20000, costPrice: 13000, stockQuantity: 30 },
        { sku: 'LS2-STR2-BLK-L', barcode: '6923221601002', color: 'Gloss Black', size: 'L', retailPrice: 28000, wholesalePrice: 20000, costPrice: 13000, stockQuantity: 22 },
        { sku: 'LS2-STR2-GRY-M', barcode: '6923221601003', color: 'Titanium Grey', size: 'M', retailPrice: 29000, wholesalePrice: 21000, costPrice: 14000, stockQuantity: 15 },
      ],
      tiers: [
        { minQuantity: 1, maxQuantity: 14, tierPrice: 20000 },
        { minQuantity: 15, maxQuantity: 29, tierPrice: 18000 },
        { minQuantity: 30, maxQuantity: null, tierPrice: 16000 },
      ],
    },
  ];

  for (const p of products) {
    const product = await prisma.product.upsert({
      where: { slug: p.slug },
      update: { imageUrl: p.imageUrl },
      create: {
        name: p.name,
        slug: p.slug,
        categoryId: p.categoryId,
        brandId: p.brandId,
        basePrice: p.basePrice,
        wholesaleBasePrice: p.wholesaleBasePrice,
        imageUrl: p.imageUrl,
      },
    });

    for (const v of p.variants) {
      const centralStock = Math.floor(v.stockQuantity * 0.4);
      const retailStock = Math.floor(v.stockQuantity * 0.35);
      const wholesaleStock = v.stockQuantity - centralStock - retailStock;

      const variant = await prisma.productVariant.upsert({
        where: { sku: v.sku },
        update: {
          centralStock,
          retailStock,
          wholesaleStock,
          stockQuantity: v.stockQuantity,
        },
        create: {
          productId: product.id,
          sku: v.sku,
          barcode: v.barcode,
          color: v.color,
          size: v.size,
          retailPrice: v.retailPrice,
          wholesalePrice: v.wholesalePrice,
          costPrice: v.costPrice,
          stockQuantity: v.stockQuantity,
          centralStock,
          retailStock,
          wholesaleStock,
        },
      });

      for (const t of p.tiers) {
        await prisma.pricingTier.create({
          data: {
            variantId: variant.id,
            minQuantity: t.minQuantity,
            maxQuantity: t.maxQuantity,
            tierPrice: t.tierPrice,
          },
        });
      }
    }
  }
  // Create Initial Material Types / Categories
  // Create Raw Materials (add Material Types in the app before classifying new stock)
  const matShell = await prisma.material.upsert({
    where: { code: 'MAT-CF-001' },
    update: {},
    create: {
      code: 'MAT-CF-001',
      name: 'Carbon Fiber Composite Shell Raw Fiber',
      category: 'SHELL',
      unit: 'KG',
      stockQuantity: 250,
      reorderPoint: 50,
      unitCost: 4500,
      supplierName: 'Toray Carbon Industries',
      notes: 'Ultra-high tensile strength carbon weave for premium helmets',
    },
  });

  const matEps = await prisma.material.upsert({
    where: { code: 'MAT-EPS-002' },
    update: {},
    create: {
      code: 'MAT-EPS-002',
      name: 'Multi-Density EPS Foam Impact Liner',
      category: 'LINER',
      unit: 'PCS',
      stockQuantity: 400,
      reorderPoint: 80,
      unitCost: 1200,
      supplierName: 'Polymer Safety Tech Ltd',
      notes: 'Dual-density impact absorption core',
    },
  });

  const matVisor = await prisma.material.upsert({
    where: { code: 'MAT-VIS-003' },
    update: {},
    create: {
      code: 'MAT-VIS-003',
      name: 'Class 1 Optical Polycarbonate Shield',
      category: 'VISOR',
      unit: 'PCS',
      stockQuantity: 300,
      reorderPoint: 60,
      unitCost: 2200,
      supplierName: 'OptiShield Optics',
      notes: 'Pinlock-ready anti-fog clear visor blanks',
    },
  });

  const matBuckle = await prisma.material.upsert({
    where: { code: 'MAT-BCK-004' },
    update: {},
    create: {
      code: 'MAT-BCK-004',
      name: 'Titanium Double-D Ring Retaining Buckle Set',
      category: 'HARDWARE',
      unit: 'SET',
      stockQuantity: 650,
      reorderPoint: 100,
      unitCost: 450,
      supplierName: 'Precision Metal Hardware',
      notes: 'Race-certified chin strap fastener',
    },
  });

  const matPadding = await prisma.material.upsert({
    where: { code: 'MAT-PAD-005' },
    update: {},
    create: {
      code: 'MAT-PAD-005',
      name: 'Shalimar Breathable Interior Comfort Liner Set',
      category: 'PADDING',
      unit: 'SET',
      stockQuantity: 350,
      reorderPoint: 50,
      unitCost: 1800,
      supplierName: 'Textile Comfort Innovations',
      notes: 'Antimicrobial washable 3D cheek pads',
    },
  });

  const matPaint = await prisma.material.upsert({
    where: { code: 'MAT-PNT-006' },
    update: {},
    create: {
      code: 'MAT-PNT-006',
      name: 'Matte Finish UV Protective Clear Lacquer',
      category: 'FINISH',
      unit: 'LITERS',
      stockQuantity: 95,
      reorderPoint: 20,
      unitCost: 3500,
      supplierName: 'AkzoNobel Coatings',
      notes: 'Premium automotive grade matte clear coat',
    },
  });

  console.log('  ✅ Raw Materials seeded');

  // Create Sample Production Lines
  const agvK6sMatteBlackM = await prisma.productVariant.findFirst({
    where: { sku: 'AGV-K6S-BLK-M' },
  });

  const agvK6sMatteBlackL = await prisma.productVariant.findFirst({
    where: { sku: 'AGV-K6S-BLK-L' },
  });

  if (agvK6sMatteBlackM) {
    const prodLine1 = await prisma.productionLine.upsert({
      where: { lineCode: 'PL-2026-001' },
      update: {},
      create: {
        lineCode: 'PL-2026-001',
        name: 'AGV K6 S Multi-Size Assembly Run #1',
        targetProductId: agvK6sMatteBlackM.productId,
        targetVariantId: agvK6sMatteBlackM.id,
        plannedQuantity: 25,
        completedQuantity: 25,
        status: 'COMPLETED',
        laborOverheadCost: 37500,
        totalMaterialCost: 253750,
        totalProductionCost: 291250,
        unitMaterialCost: 10150,
        unitProductionCost: 11650,
        suggestedRetailPrice: 120000,
        suggestedWholesalePrice: 95000,
        notes: 'Initial multi-variant production batch passed quality control checks with 100% ECE 22.06 compliance.',
        startedAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
        completedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
      },
    });

    await prisma.productionLineItem.createMany({
      data: [
        { productionLineId: prodLine1.id, materialId: matShell.id, quantityRequired: 1.2, unitCost: 4500, totalCost: 5400 },
        { productionLineId: prodLine1.id, materialId: matEps.id, quantityRequired: 1, unitCost: 1200, totalCost: 1200 },
        { productionLineId: prodLine1.id, materialId: matVisor.id, quantityRequired: 1, unitCost: 2200, totalCost: 2200 },
        { productionLineId: prodLine1.id, materialId: matBuckle.id, quantityRequired: 1, unitCost: 450, totalCost: 450 },
        { productionLineId: prodLine1.id, materialId: matPadding.id, quantityRequired: 1, unitCost: 1800, totalCost: 1800 },
      ],
    });

    await prisma.productionLineOutput.createMany({
      data: [
        { productionLineId: prodLine1.id, variantId: agvK6sMatteBlackM.id, plannedQuantity: 15, completedQuantity: 15, suggestedRetailPrice: 120000, suggestedWholesalePrice: 95000 },
        ...(agvK6sMatteBlackL ? [{ productionLineId: prodLine1.id, variantId: agvK6sMatteBlackL.id, plannedQuantity: 10, completedQuantity: 10, suggestedRetailPrice: 120000, suggestedWholesalePrice: 95000 }] : []),
      ],
    });
  }

  const shoeiRf1400L = await prisma.productVariant.findFirst({
    where: { sku: 'SHO-RF14-BLK-L' },
  });

  if (shoeiRf1400L) {
    const prodLine2 = await prisma.productionLine.upsert({
      where: { lineCode: 'PL-2026-002' },
      update: {},
      create: {
        lineCode: 'PL-2026-002',
        name: 'Shoei RF-1400 Gloss Black Large Batch #2',
        targetProductId: shoeiRf1400L.productId,
        targetVariantId: shoeiRf1400L.id,
        plannedQuantity: 15,
        completedQuantity: 0,
        status: 'IN_PRODUCTION',
        laborOverheadCost: 22500,
        totalMaterialCost: 168000,
        totalProductionCost: 190500,
        unitMaterialCost: 11200,
        unitProductionCost: 12700,
        suggestedRetailPrice: 180000,
        suggestedWholesalePrice: 145000,
        notes: 'Currently undergoing shell molding and laser trim inspection.',
        startedAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000),
      },
    });

    await prisma.productionLineItem.createMany({
      data: [
        { productionLineId: prodLine2.id, materialId: matShell.id, quantityRequired: 1.4, unitCost: 4500, totalCost: 6300 },
        { productionLineId: prodLine2.id, materialId: matEps.id, quantityRequired: 1, unitCost: 1200, totalCost: 1200 },
        { productionLineId: prodLine2.id, materialId: matVisor.id, quantityRequired: 1, unitCost: 2200, totalCost: 2200 },
      ],
    });
  }

  console.log('  ✅ Production Lines seeded');

  // Seed Stock Transfers
  if (agvK6sMatteBlackM) {
    await prisma.stockTransfer.upsert({
      where: { transferNumber: 'TRF-2026-0001' },
      update: {},
      create: {
        transferNumber: 'TRF-2026-0001',
        variantId: agvK6sMatteBlackM.id,
        sourceLocation: 'CENTRAL',
        destinationLocation: 'RETAIL',
        quantity: 5,
        transferredBy: 'Admin',
        notes: 'Replenishing retail POS front display stock for weekend rush.',
      },
    });

    await prisma.stockTransfer.upsert({
      where: { transferNumber: 'TRF-2026-0002' },
      update: {},
      create: {
        transferNumber: 'TRF-2026-0002',
        variantId: agvK6sMatteBlackM.id,
        sourceLocation: 'CENTRAL',
        destinationLocation: 'WHOLESALE',
        quantity: 8,
        transferredBy: 'Admin',
        notes: 'Fulfilling wholesale dealer reservation for MotoGear.',
      },
    });
  }

  console.log('  ✅ Stock Transfers seeded');


  // Create Customers
  await prisma.storeSettings.upsert({
    where: { id: 'default' },
    update: {},
    create: {
      id: 'default',
      defaultWholesaleDiscountPercent: 20,
    },
  });
  console.log('  ✅ Store settings seeded');

  await prisma.promoCode.upsert({
    where: { code: 'WELCOME10' },
    update: {},
    create: {
      code: 'WELCOME10',
      description: 'Welcome offer for new retail customers',
      discountType: 'PERCENT',
      discountValue: 10,
      isActive: true,
    },
  });

  await prisma.promoCode.upsert({
    where: { code: 'PARADENT2000' },
    update: {},
    create: {
      code: 'PARADENT2000',
      description: 'Flat discount on large retail orders',
      discountType: 'FLAT',
      discountValue: 2000,
      isActive: true,
      minOrderAmount: 10000,
    },
  });
  console.log('  ✅ Promo codes seeded');

  await prisma.customer.upsert({
    where: { id: 'cust-retail-walkin' },
    update: {},
    create: {
      id: 'cust-retail-walkin',
      customerType: 'RETAIL',
      name: 'Walk-in Customer',
    },
  });

  await prisma.customer.upsert({
    where: { id: 'cust-ws-motogear' },
    update: {},
    create: {
      id: 'cust-ws-motogear',
      customerType: 'WHOLESALE',
      name: 'Nuwan Perera',
      businessName: 'MotoGear Dealers Ltd',
      contactPerson: 'Nuwan Perera',
      phone: '+94 77 234 5678',
      address: '45 Galle Road, Colombo 03',
      creditLimit: 2000000,
      currentBalance: 570000,
      wholesaleDiscountPercent: 20,
    },
  });

  await prisma.customer.upsert({
    where: { id: 'cust-ws-ridezone' },
    update: { wholesaleDiscountPercent: 15 },
    create: {
      id: 'cust-ws-ridezone',
      customerType: 'WHOLESALE',
      name: 'Kamal Silva',
      businessName: 'RideZone Colombo',
      contactPerson: 'Kamal Silva',
      phone: '+94 71 345 6789',
      address: '12 Kandy Road, Kadawatha',
      creditLimit: 1500000,
      currentBalance: 230000,
      wholesaleDiscountPercent: 15,
    },
  });

  await prisma.customer.upsert({
    where: { id: 'cust-ws-bikeworld' },
    update: { wholesaleDiscountPercent: 10 },
    create: {
      id: 'cust-ws-bikeworld',
      customerType: 'WHOLESALE',
      name: 'Chaminda Fernando',
      businessName: 'BikeWorld Kandy',
      contactPerson: 'Chaminda Fernando',
      phone: '+94 76 456 7890',
      address: '88 Peradeniya Road, Kandy',
      creditLimit: 1000000,
      currentBalance: 0,
      wholesaleDiscountPercent: 10,
    },
  });

  await prisma.customer.updateMany({
    where: { id: 'cust-ws-motogear' },
    data: { wholesaleDiscountPercent: 20 },
  });
  console.log('  ✅ Customers seeded');

  // Create Supplier
  await prisma.supplier.upsert({
    where: { id: 'sup-global-imports' },
    update: {},
    create: {
      id: 'sup-global-imports',
      name: 'Global Helmet Imports',
      contactPerson: 'Marco Rossi',
      email: 'orders@ghi-imports.com',
      phone: '+39 02 1234 5678',
      address: 'Via Roma 45, Milan, Italy',
    },
  });
  console.log('  ✅ Suppliers seeded');

  const sampleCustMotoForCheque = await prisma.customer.findFirst({ where: { id: 'cust-ws-motogear' } });
  if (sampleCustMotoForCheque) {
    const existingCheque = await prisma.cheque.findFirst({
      where: { chequeNumber: 'CHQ-SEED-0001' },
    });
    if (!existingCheque) {
      await prisma.cheque.create({
        data: {
          chequeNumber: 'CHQ-SEED-0001',
          bankName: 'Commercial Bank',
          branchName: 'Colombo 03',
          amount: 250000,
          chequeDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
          direction: 'INCOMING',
          status: 'IN_HAND',
          customerId: sampleCustMotoForCheque.id,
          notes: 'Sample customer cheque awaiting deposit',
        },
      });
      console.log('  ✅ Cheques seeded');
    }
  }

  const sampleVariant1 = await prisma.productVariant.findFirst({ where: { sku: 'AGV-K6S-BLK-M' } });
  const sampleVariant2ForPo = await prisma.productVariant.findFirst({ where: { sku: 'SHO-RF14-BLK-L' } });

  const matShellForPo = await prisma.material.findFirst({ where: { code: 'MAT-CF-001' } });

  if (sampleVariant1 && sampleVariant2ForPo) {
    const productTotal = sampleVariant1.costPrice * 10 + sampleVariant2ForPo.costPrice * 5;
    const materialTotal = matShellForPo ? matShellForPo.unitCost * 50 : 0;

    await prisma.purchaseOrder.upsert({
      where: { poNumber: 'PO-2026-0001' },
      update: {},
      create: {
        poNumber: 'PO-2026-0001',
        supplierId: 'sup-global-imports',
        status: 'ORDERED',
        totalAmount: productTotal + materialTotal,
        expectedDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        notes: 'Mixed shipment — finished helmets and raw shell material',
        items: {
          create: [
            {
              itemType: 'PRODUCT',
              variantId: sampleVariant1.id,
              orderedQty: 10,
              receivedQty: 0,
              unitCost: sampleVariant1.costPrice,
              totalCost: sampleVariant1.costPrice * 10,
            },
            {
              itemType: 'PRODUCT',
              variantId: sampleVariant2ForPo.id,
              orderedQty: 5,
              receivedQty: 0,
              unitCost: sampleVariant2ForPo.costPrice,
              totalCost: sampleVariant2ForPo.costPrice * 5,
            },
            ...(matShellForPo
              ? [
                  {
                    itemType: 'MATERIAL',
                    materialId: matShellForPo.id,
                    orderedQty: 50,
                    receivedQty: 0,
                    unitCost: matShellForPo.unitCost,
                    totalCost: matShellForPo.unitCost * 50,
                  },
                ]
              : []),
          ],
        },
      },
    });
    console.log('  ✅ Purchase orders seeded');
  }

  // Create Sample Sales & Returns for History Audit
  const sampleVariant2 = await prisma.productVariant.findFirst({ where: { sku: 'SHO-RF14-BLK-L' } });
  const sampleVariant3 = await prisma.productVariant.findFirst({ where: { sku: 'ALP-SP8-BLK-M' } });
  const sampleCustWalkin = await prisma.customer.findFirst({ where: { id: 'cust-retail-walkin' } });
  const sampleCustMoto = await prisma.customer.findFirst({ where: { id: 'cust-ws-motogear' } });

  if (sampleVariant1 && sampleCustWalkin) {
    const sale1 = await prisma.sale.upsert({
      where: { invoiceNumber: 'INV-RET-2026-0101' },
      update: {},
      create: {
        invoiceNumber: 'INV-RET-2026-0101',
        saleType: 'RETAIL',
        customerId: sampleCustWalkin.id,
        status: 'COMPLETED',
        subtotal: 120000,
        discountAmount: 0,
        taxAmount: 0,
        grandTotal: 120000,
        paidAmount: 120000,
        balanceDue: 0,
        paymentMethod: 'CASH',
        notes: 'Walk-in helmet checkout',
        createdAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
      },
    });

    const saleItem1 = await prisma.saleItem.create({
      data: {
        saleId: sale1.id,
        variantId: sampleVariant1.id,
        quantity: 1,
        unitPrice: 120000,
        costPrice: 72000,
        totalPrice: 120000,
      },
    });

    const return1 = await prisma.saleReturn.upsert({
      where: { returnNumber: 'RET-2026-0001' },
      update: {},
      create: {
        returnNumber: 'RET-2026-0001',
        saleId: sale1.id,
        refundAmount: 120000,
        refundMethod: 'CASH',
        reason: 'Customer helmet size exchange (M to L)',
        createdAt: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000),
      },
    });

    await prisma.saleReturnItem.create({
      data: {
        saleReturnId: return1.id,
        saleItemId: saleItem1.id,
        quantity: 1,
        refundPrice: 120000,
      },
    });
  }

  if (sampleVariant2 && sampleCustMoto) {
    const sale2 = await prisma.sale.upsert({
      where: { invoiceNumber: 'INV-WHL-2026-0052' },
      update: {},
      create: {
        invoiceNumber: 'INV-WHL-2026-0052',
        saleType: 'WHOLESALE',
        customerId: sampleCustMoto.id,
        status: 'COMPLETED',
        subtotal: 290000,
        discountAmount: 0,
        taxAmount: 0,
        grandTotal: 290000,
        paidAmount: 290000,
        balanceDue: 0,
        paymentMethod: 'BANK_TRANSFER',
        notes: 'Bulk dealer order for Shoei RF-1400',
        createdAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
      },
    });

    const saleItem2 = await prisma.saleItem.create({
      data: {
        saleId: sale2.id,
        variantId: sampleVariant2.id,
        quantity: 2,
        unitPrice: 145000,
        costPrice: 110000,
        totalPrice: 290000,
      },
    });

    const return2 = await prisma.saleReturn.upsert({
      where: { returnNumber: 'RET-2026-0002' },
      update: {},
      create: {
        returnNumber: 'RET-2026-0002',
        saleId: sale2.id,
        refundAmount: 145000,
        refundMethod: 'BANK_TRANSFER',
        reason: 'Damaged visor shield during wholesale transit',
        createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
      },
    });

    await prisma.saleReturnItem.create({
      data: {
        saleReturnId: return2.id,
        saleItemId: saleItem2.id,
        quantity: 1,
        refundPrice: 145000,
      },
    });
  }

  if (sampleVariant3 && sampleCustWalkin) {
    const sale3 = await prisma.sale.upsert({
      where: { invoiceNumber: 'INV-RET-2026-0145' },
      update: {},
      create: {
        invoiceNumber: 'INV-RET-2026-0145',
        saleType: 'RETAIL',
        customerId: sampleCustWalkin.id,
        status: 'COMPLETED',
        subtotal: 27000,
        discountAmount: 0,
        taxAmount: 0,
        grandTotal: 27000,
        paidAmount: 27000,
        balanceDue: 0,
        paymentMethod: 'CASH',
        notes: 'Alpinestars gloves retail sale',
        createdAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000),
      },
    });

    const saleItem3 = await prisma.saleItem.create({
      data: {
        saleId: sale3.id,
        variantId: sampleVariant3.id,
        quantity: 1,
        unitPrice: 27000,
        costPrice: 14000,
        totalPrice: 27000,
      },
    });

    const return3 = await prisma.saleReturn.upsert({
      where: { returnNumber: 'RET-2026-0003' },
      update: {},
      create: {
        returnNumber: 'RET-2026-0003',
        saleId: sale3.id,
        refundAmount: 27000,
        refundMethod: 'STORE_CREDIT',
        reason: 'Defective seam stitching - issued store credit voucher',
        createdAt: new Date(Date.now() - 12 * 60 * 60 * 1000),
      },
    });

    await prisma.saleReturnItem.create({
      data: {
        saleReturnId: return3.id,
        saleItemId: saleItem3.id,
        quantity: 1,
        refundPrice: 27000,
      },
    });
  }

  console.log('  ✅ Sales & Returns seeded');

  console.log('\n✨ Database seeding complete!');
}

main()
  .catch((e) => {
    console.error('Seeding error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
