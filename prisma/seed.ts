// prisma/seed.ts
// Seed demo data for local development

import { PrismaClient, DatasetType, DashboardType, StockStatus, AlertSeverity, AlertType, MessageRole } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  // Create demo user
  const hashedPassword = await bcrypt.hash('demo123', 12);
  const user = await prisma.user.upsert({
    where: { email: 'demo@dashai.com' },
    update: {},
    create: {
      email: 'demo@dashai.com',
      name: 'Demo User',
      password: hashedPassword,
    },
  });

  // Create sample inventory dataset
  const inventoryDataset = await prisma.dataset.create({
    data: {
      userId: user.id,
      name: 'Product Inventory Q1 2024',
      type: DatasetType.INVENTORY,
      fileName: 'inventory_q1_2024.csv',
      fileSize: 4800,
      rowCount: 12,
      columns: [
        { name: 'product_name', type: 'string' },
        { name: 'current_stock', type: 'number' },
        { name: 'monthly_sales', type: 'number' },
        { name: 'lead_time_days', type: 'number' },
      ],
    },
  });

  // Create sample demand plan
  const demandPlan = await prisma.demandPlan.create({
    data: {
      userId: user.id,
      datasetId: inventoryDataset.id,
      name: 'Q1 2024 Demand Plan',
    },
  });

  // Seed inventory items
  const products = [
    { name: 'Laptop Stand Pro',       stock: 45,  monthly: 120, lead: 7  },
    { name: 'USB-C Hub 7-Port',       stock: 12,  monthly: 200, lead: 5  },
    { name: 'Wireless Keyboard X',    stock: 68,  monthly: 90,  lead: 14 },
    { name: 'Ergonomic Mouse',        stock: 5,   monthly: 150, lead: 10 },
    { name: 'Monitor 27" 4K',         stock: 22,  monthly: 60,  lead: 21 },
    { name: 'Webcam 1080p Pro',       stock: 89,  monthly: 75,  lead: 7  },
    { name: 'Desk Lamp LED',          stock: 31,  monthly: 110, lead: 5  },
    { name: 'Cable Management Kit',   stock: 3,   monthly: 180, lead: 3  },
    { name: 'Laptop Cooling Pad',     stock: 54,  monthly: 85,  lead: 10 },
    { name: 'USB-C Cable 2m',         stock: 200, monthly: 300, lead: 3  },
    { name: 'Docking Station',        stock: 15,  monthly: 45,  lead: 14 },
    { name: 'Screen Cleaner Kit',     stock: 110, monthly: 95,  lead: 4  },
  ];

  for (const p of products) {
    const daily = p.monthly / 30;
    const demand = daily * p.lead;
    const safety = demand * 0.15;
    const reorder = demand + safety;
    let status: StockStatus = StockStatus.SAFE;
    if (p.stock <= reorder) status = StockStatus.CRITICAL;
    else if (p.stock <= reorder * 1.3) status = StockStatus.WARNING;

    await prisma.inventoryItem.create({
      data: {
        demandPlanId: demandPlan.id,
        productName: p.name,
        currentStock: p.stock,
        monthlySales: p.monthly,
        leadTimeDays: p.lead,
        safetyStockPct: 15,
        dailySales: daily,
        demandLeadTime: demand,
        safetyStock: safety,
        reorderPoint: reorder,
        status,
      },
    });
  }

  // Create critical alerts
  await prisma.alert.createMany({
    data: [
      {
        userId: user.id,
        demandPlanId: demandPlan.id,
        type: AlertType.STOCKOUT,
        title: 'Critical: Ergonomic Mouse',
        message: 'Only 5 units left. Reorder point is 50. Immediate action required.',
        severity: AlertSeverity.CRITICAL,
      },
      {
        userId: user.id,
        demandPlanId: demandPlan.id,
        type: AlertType.LOW_STOCK,
        title: 'Critical: Cable Management Kit',
        message: 'Stock at 3 units. Will run out in 0.5 days at current velocity.',
        severity: AlertSeverity.CRITICAL,
      },
      {
        userId: user.id,
        demandPlanId: demandPlan.id,
        type: AlertType.REORDER_NEEDED,
        title: 'Warning: USB-C Hub 7-Port',
        message: 'Stock at 12 units. Reorder point reached.',
        severity: AlertSeverity.WARNING,
      },
    ],
  });

  // Create sample chat session
  const session = await prisma.chatSession.create({
    data: {
      userId: user.id,
      title: 'Dashboard Setup Help',
    },
  });

  await prisma.chatMessage.createMany({
    data: [
      {
        sessionId: session.id,
        role: MessageRole.ASSISTANT,
        content: "Welcome to DashAI! I'm your intelligent analytics assistant. What business challenge would you like to solve today?",
      },
      {
        sessionId: session.id,
        role: MessageRole.USER,
        content: 'I want to track my inventory and prevent stockouts.',
      },
      {
        sessionId: session.id,
        role: MessageRole.ASSISTANT,
        content: "Great goal! I've detected 3 products at critical stockout risk in your inventory data. I recommend starting with an Inventory & Demand Planning dashboard. Would you like me to set that up?",
        metadata: {
          suggestedDashboards: ['inventory', 'demand_planning'],
          urgentAlerts: 3,
        },
      },
    ],
  });

  console.log('✅ Seed complete. Demo login: demo@dashai.com / demo123');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
