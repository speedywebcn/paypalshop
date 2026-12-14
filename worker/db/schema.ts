import { sqliteTable, text, integer, real, primaryKey } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: text("role", { enum: ["customer", "admin"] })
    .notNull()
    .default("customer"),
  status: text("status", { enum: ["active", "disabled"] })
    .notNull()
    .default("active"),
  companyName: text("company_name"),
  contactName: text("contact_name"),
  phone: text("phone"),
  country: text("country"),
  shippingAddress: text("shipping_address"),
  taxId: text("tax_id"),
  mustChangePassword: integer("must_change_password").notNull().default(0),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const sessions = sqliteTable("sessions", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: text("expires_at").notNull(),
  createdAt: text("created_at").notNull(),
});

export const designPackages = sqliteTable("design_packages", {
  id: text("id").primaryKey(),
  customerId: text("customer_id")
    .notNull()
    .references(() => users.id),
  styleName: text("style_name").notNull(),
  clientStyleNo: text("client_style_no"),
  category: text("category"),
  gender: text("gender"),
  colors: text("colors"),
  sizeRange: text("size_range"),
  fabric: text("fabric"),
  needSample: integer("need_sample").notNull().default(0),
  estProductionQty: integer("est_production_qty"),
  targetDelivery: text("target_delivery"),
  techSpecs: text("tech_specs"),
  packaging: text("packaging"),
  notes: text("notes"),
  status: text("status").notNull().default("submitted"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const designAttachments = sqliteTable("design_attachments", {
  id: text("id").primaryKey(),
  designId: text("design_id")
    .notNull()
    .references(() => designPackages.id, { onDelete: "cascade" }),
  r2Key: text("r2_key").notNull(),
  filename: text("filename").notNull(),
  mime: text("mime"),
  size: integer("size"),
  createdAt: text("created_at").notNull(),
});

export const sampleOrders = sqliteTable("sample_orders", {
  id: text("id").primaryKey(),
  customerId: text("customer_id")
    .notNull()
    .references(() => users.id),
  designId: text("design_id").references(() => designPackages.id),
  unitPriceUsd: real("unit_price_usd").notNull().default(45),
  qty: integer("qty").notNull().default(0),
  amountUsd: real("amount_usd").notNull().default(0),
  payCurrency: text("pay_currency").notNull().default("USD"),
  fxRate: real("fx_rate").notNull().default(1),
  amountPayCurrency: real("amount_pay_currency").notNull().default(0),
  paymentStatus: text("payment_status").notNull().default("awaiting_payment"),
  status: text("status").notNull().default("awaiting_payment"),
  paypalOrderId: text("paypal_order_id"),
  internalNote: text("internal_note"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const sampleOrderLines = sqliteTable("sample_order_lines", {
  id: text("id").primaryKey(),
  sampleOrderId: text("sample_order_id")
    .notNull()
    .references(() => sampleOrders.id, { onDelete: "cascade" }),
  size: text("size"),
  color: text("color"),
  qty: integer("qty").notNull().default(1),
});

export const quotes = sqliteTable("quotes", {
  id: text("id").primaryKey(),
  quoteNo: text("quote_no").notNull().unique(),
  customerId: text("customer_id")
    .notNull()
    .references(() => users.id),
  designId: text("design_id").references(() => designPackages.id),
  sampleOrderId: text("sample_order_id").references(() => sampleOrders.id),
  currency: text("currency").notNull().default("USD"),
  validUntil: text("valid_until"),
  paymentTerms: text("payment_terms"),
  leadTime: text("lead_time"),
  incoterms: text("incoterms"),
  notes: text("notes"),
  internalNotes: text("internal_notes"),
  status: text("status").notNull().default("draft"),
  acceptedAt: text("accepted_at"),
  acceptedBy: text("accepted_by"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const quoteLines = sqliteTable("quote_lines", {
  id: text("id").primaryKey(),
  quoteId: text("quote_id")
    .notNull()
    .references(() => quotes.id, { onDelete: "cascade" }),
  lineType: text("line_type").notNull().default("other"),
  description: text("description").notNull(),
  qty: real("qty").notNull().default(1),
  unit: text("unit").notNull().default("pcs"),
  unitPrice: real("unit_price").notNull().default(0),
  includeInTier: integer("include_in_tier").notNull().default(0),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const quoteTiers = sqliteTable("quote_tiers", {
  id: text("id").primaryKey(),
  quoteId: text("quote_id")
    .notNull()
    .references(() => quotes.id, { onDelete: "cascade" }),
  minQty: integer("min_qty").notNull(),
  maxQty: integer("max_qty"),
  unitPrice: real("unit_price").notNull(),
});

export const paymentLinks = sqliteTable("payment_links", {
  id: text("id").primaryKey(),
  token: text("token").notNull().unique(),
  customerId: text("customer_id")
    .notNull()
    .references(() => users.id),
  quoteId: text("quote_id").references(() => quotes.id),
  description: text("description"),
  amountUsd: real("amount_usd"),
  amount: real("amount").notNull(),
  currency: text("currency").notNull().default("USD"),
  fxRate: real("fx_rate"),
  status: text("status").notNull().default("pending"),
  paypalId: text("paypal_id"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
  paidAt: text("paid_at"),
});

export const shipments = sqliteTable("shipments", {
  id: text("id").primaryKey(),
  shipmentNo: text("shipment_no").notNull().unique(),
  customerId: text("customer_id")
    .notNull()
    .references(() => users.id),
  carrier: text("carrier"),
  trackingNo: text("tracking_no"),
  shippedAt: text("shipped_at"),
  contentSummary: text("content_summary"),
  shipTo: text("ship_to"),
  status: text("status").notNull().default("preparing"),
  internalNote: text("internal_note"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const shipmentSampleLinks = sqliteTable(
  "shipment_sample_links",
  {
    shipmentId: text("shipment_id")
      .notNull()
      .references(() => shipments.id, { onDelete: "cascade" }),
    sampleOrderId: text("sample_order_id")
      .notNull()
      .references(() => sampleOrders.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.shipmentId, t.sampleOrderId] })],
);

export const shipmentAttachments = sqliteTable("shipment_attachments", {
  id: text("id").primaryKey(),
  shipmentId: text("shipment_id")
    .notNull()
    .references(() => shipments.id, { onDelete: "cascade" }),
  r2Key: text("r2_key").notNull(),
  filename: text("filename").notNull(),
  mime: text("mime"),
  size: integer("size"),
  createdAt: text("created_at").notNull(),
});

export const bankAccounts = sqliteTable("bank_accounts", {
  id: text("id").primaryKey(),
  accountName: text("account_name").notNull(),
  bankName: text("bank_name").notNull(),
  accountNumber: text("account_number").notNull(),
  swiftBic: text("swift_bic"),
  bankAddress: text("bank_address"),
  currency: text("currency").notNull().default("USD"),
  notes: text("notes"),
  isActive: integer("is_active").notNull().default(1),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: text("created_at").notNull(),
});

export const fxRates = sqliteTable("fx_rates", {
  id: text("id").primaryKey(),
  baseCurrency: text("base_currency").notNull().default("USD"),
  quoteCurrency: text("quote_currency").notNull(),
  rate: real("rate").notNull(),
  updatedAt: text("updated_at").notNull(),
  updatedBy: text("updated_by"),
});

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const productionOrders = sqliteTable("production_orders", {
  id: text("id").primaryKey(),
  orderNo: text("order_no").notNull().unique(),
  customerId: text("customer_id")
    .notNull()
    .references(() => users.id),
  sampleOrderId: text("sample_order_id").references(() => sampleOrders.id),
  quoteId: text("quote_id").references(() => quotes.id),
  status: text("status").notNull().default("draft"),
  paymentStatus: text("payment_status").notNull().default("unpaid"),
  totalAmountUsd: real("total_amount_usd"),
  currency: text("currency").notNull().default("USD"),
  shipTo: text("ship_to"),
  targetDelivery: text("target_delivery"),
  notes: text("notes"),
  internalNote: text("internal_note"),
  createdBy: text("created_by"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const productionOrderStyles = sqliteTable("production_order_styles", {
  id: text("id").primaryKey(),
  orderId: text("order_id")
    .notNull()
    .references(() => productionOrders.id, { onDelete: "cascade" }),
  styleName: text("style_name").notNull(),
  clientStyleNo: text("client_style_no"),
  colorsJson: text("colors_json").notNull().default("[]"),
  sizesJson: text("sizes_json").notNull().default("[]"),
  unitPriceUsd: real("unit_price_usd"),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: text("created_at").notNull(),
});

export const productionOrderStyleImages = sqliteTable("production_order_style_images", {
  id: text("id").primaryKey(),
  styleId: text("style_id")
    .notNull()
    .references(() => productionOrderStyles.id, { onDelete: "cascade" }),
  r2Key: text("r2_key").notNull(),
  filename: text("filename").notNull(),
  mime: text("mime"),
  size: integer("size"),
  createdAt: text("created_at").notNull(),
});

export const productionOrderQtyLines = sqliteTable("production_order_qty_lines", {
  id: text("id").primaryKey(),
  styleId: text("style_id")
    .notNull()
    .references(() => productionOrderStyles.id, { onDelete: "cascade" }),
  color: text("color").notNull(),
  size: text("size").notNull(),
  qty: integer("qty").notNull().default(0),
});

export const productionOrderInstallments = sqliteTable("production_order_installments", {
  id: text("id").primaryKey(),
  orderId: text("order_id")
    .notNull()
    .references(() => productionOrders.id, { onDelete: "cascade" }),
  seq: integer("seq").notNull(),
  label: text("label").notNull(),
  percent: real("percent"),
  amountUsd: real("amount_usd").notNull().default(0),
  payCurrency: text("pay_currency").notNull().default("USD"),
  fxRate: real("fx_rate").notNull().default(1),
  amountPay: real("amount_pay").notNull().default(0),
  paymentStatus: text("payment_status").notNull().default("awaiting_payment"),
  dueDate: text("due_date"),
  paidAt: text("paid_at"),
  paypalId: text("paypal_id"),
  internalNote: text("internal_note"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const shipmentProductionLinks = sqliteTable(
  "shipment_production_links",
  {
    shipmentId: text("shipment_id")
      .notNull()
      .references(() => shipments.id, { onDelete: "cascade" }),
    productionOrderId: text("production_order_id")
      .notNull()
      .references(() => productionOrders.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.shipmentId, t.productionOrderId] })],
);

/** Admin-registered offline/manual payment ledger entries */
export const paymentRecords = sqliteTable("payment_records", {
  id: text("id").primaryKey(),
  customerId: text("customer_id")
    .notNull()
    .references(() => users.id),
  method: text("method").notNull(),
  payee: text("payee").notNull(),
  description: text("description").notNull(),
  amount: real("amount").notNull(),
  currency: text("currency").notNull().default("USD"),
  paidAt: text("paid_at").notNull(),
  sampleOrderId: text("sample_order_id").references(() => sampleOrders.id),
  quoteId: text("quote_id").references(() => quotes.id),
  productionOrderId: text("production_order_id").references(() => productionOrders.id),
  installmentId: text("installment_id").references(() => productionOrderInstallments.id),
  status: text("status").notNull().default("recorded"),
  voidReason: text("void_reason"),
  internalNote: text("internal_note"),
  createdBy: text("created_by"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});
