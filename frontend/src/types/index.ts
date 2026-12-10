export type UserRole = "Customer" | "Staff" | "Manager" | "WarehouseStaff" | "DeliveryStaff" | "Admin";

export interface User {
  id: number;
  fullName: string;
  email: string;
  phoneNumber?: string;
  address?: string;
  avatarUrl?: string;
  role: UserRole;
  isActive?: boolean;
  createdAt: string;
}

export interface AuthResponse {
  token: string;
  userId: number;
  fullName: string;
  email: string;
  role: UserRole;
  phoneNumber?: string;
  address?: string;
  avatarUrl?: string;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  imageUrl: string;
  categoryType?: "DRINK" | "FOOD" | "COMBO";
  productCount: number;

  Id?: number;
  Name?: string;
  Slug?: string;
  Description?: string;
  ImageUrl?: string;
  CategoryType?: "DRINK" | "FOOD" | "COMBO";
  ProductCount?: number;
}

export interface Topping {
  id: number;
  name: string;
  price: number;
  isAvailable: boolean;

  Id?: number;
  Name?: string;
  Price?: number;
  IsAvailable?: boolean;
}

export interface Product {
  id: number;
  categoryId: number;
  categoryName?: string;
  name: string;
  slug: string;
  description: string;
  basePrice: number;
  imageUrl: string;
  isBestSeller: boolean;
  isNew: boolean;
  isActive: boolean;
  stockStatus: number;
  productType?: "DRINK" | "FOOD" | "COMBO";
  spicyLevel?: number;
  allowSpicyCustomization?: boolean;
  allowSauceCustomization?: boolean;
  defaultSauce?: string;
  portionDescription?: string;

  Id?: number;
  CategoryId?: number;
  CategoryName?: string;
  Name?: string;
  Slug?: string;
  Description?: string;
  BasePrice?: number;
  ImageUrl?: string;
  IsBestSeller?: boolean;
  IsNew?: boolean;
  IsActive?: boolean;
  StockStatus?: number;
  ProductType?: "DRINK" | "FOOD" | "COMBO";
  SpicyLevel?: number;
  AllowSpicyCustomization?: boolean;
  AllowSauceCustomization?: boolean;
  DefaultSauce?: string;
  PortionDescription?: string;
}

export interface ProductReview {
  id: number;
  productId: number;
  userId: number;
  userName: string;
  userAvatar?: string;
  rating: number;
  verdict: string;
  comment: string;
  isVerifiedPurchase: boolean;
  createdAt: string;
}

export interface ComboItem {
  id: number;
  comboProductId?: number;
  includedProductId: number;
  productName: string;
  slug?: string;
  imageUrl?: string;
  basePrice?: number;
  productType?: "DRINK" | "FOOD" | "COMBO";
  quantity: number;
  customNotes?: string;
}

export interface ProductDetail extends Product {
  availableToppings: Topping[];
  comboItems?: ComboItem[];
  sizes: string[];
  sugarLevels: string[];
  iceLevels: string[];
  spicyOptions?: string[];
  sauceOptions?: string[];
  portionOptions?: string[];
  relatedProducts: Product[];
  ingredients?: string[];
  tastingGuide?: string;
  averageRating?: number;
  totalReviews?: number;
  reviews?: ProductReview[];
}

export interface DIYOptionItem {
  id: string;
  name: string;
  description: string;
  additionalPrice: number;
  colorHex?: string;
  isAvailable?: boolean;
}

export interface DIYCatalog {
  teaBases: DIYOptionItem[];
  milks: DIYOptionItem[];
  sizes: DIYOptionItem[];
  sweetnessLevels: DIYOptionItem[];
  iceLevels: DIYOptionItem[];
  toppings: Topping[];
}

export interface DIYQuoteRequest {
  teaBaseId: string;
  milkId: string;
  size: string;
  sugarLevel: string;
  iceLevel: string;
  toppingIds: number[];
  quantity: number;
}

export interface DIYQuoteResponse {
  isValid: boolean;
  recipeName: string;
  unitPrice: number;
  quantity: number;
  totalPrice: number;
  breakdown: string[];
  errorMessage?: string;
}

export interface CartItemTopping {
  toppingId: number;
  name: string;
  price: number;
  quantity: number;
}

export interface CartItem {
  id: string;
  productId?: number;
  name: string;
  imageUrl?: string;
  itemType?: "DRINK" | "FOOD" | "COMBO";
  size: string;
  sugarLevel?: string;
  iceLevel?: string;
  spicyLevel?: string;
  dippingSauce?: string;
  portionSize?: string;
  unitPrice: number;
  quantity: number;
  totalPrice: number;
  isCustomDIY: boolean;
  customNotes?: string;
  toppings: CartItemTopping[];
}

export interface CreateOrderRequest {
  customerName: string;
  customerPhone: string;
  shippingAddress: string;
  note: string;
  paymentMethod: string;
  promotionCode?: string;
  items: {
    productId?: number;
    productName: string;
    itemType?: string;
    size?: string;
    sugarLevel?: string;
    iceLevel?: string;
    spicyLevel?: string;
    dippingSauce?: string;
    portionSize?: string;
    quantity: number;
    isCustomDIY: boolean;
    customNotes?: string;
    toppings: { toppingId: number; quantity: number }[];
  }[];
}

export interface OrderItemOptionResponse {
  toppingId: number;
  toppingName: string;
  price: number;
  quantity: number;
}

export interface OrderDetailResponse {
  id: number;
  productId?: number;
  productName: string;
  itemType?: string;
  size: string;
  sugarLevel?: string;
  iceLevel?: string;
  spicyLevel?: string;
  dippingSauce?: string;
  portionSize?: string;
  unitPrice: number;
  quantity: number;
  totalPrice: number;
  isCustomDIY: boolean;
  customNotes?: string;
  imageUrl?: string;
  toppings: OrderItemOptionResponse[];
}

export interface OrderStatusHistory {
  id: number;
  status: string;
  note: string;
  changedByUserId?: number;
  changedByName?: string;
  changedByRole?: string;
  createdAt: string;
}

export interface PaymentTransaction {
  id: number;
  orderId: number;
  orderCode: string;
  momoOrderId: string;
  requestId: string;
  transactionId: string;
  paymentMethod: string;
  amount: number;
  paymentStatus: "Pending" | "Success" | "Failed" | "Cancelled" | "Expired" | "Refunded" | string;
  payUrl: string;
  qrCodeUrl: string;
  deeplink: string;
  createdAt: string;
  paymentExpiresAt: string;
  paidAt?: string;
  remainingSeconds: number;
  serverTimeUtc: string;
  isExpired: boolean;
  message?: string;
}

export interface OrderResponse {
  id: number;
  orderCode: string;
  userId?: number;
  subtotal: number;
  discountAmount: number;
  shippingFee: number;
  totalAmount: number;
  status: string;
  paymentStatus: string;
  paymentMethod: string;
  customerName: string;
  customerPhone: string;
  shippingAddress: string;
  note: string;
  cancelReason?: string;
  canCancel?: boolean;
  createdAt: string;
  updatedAt?: string;
  paymentExpiresAt?: string;
  paidAt?: string;
  paymentConfirmedByUserId?: number;
  paymentConfirmedByName?: string;
  remainingPaymentSeconds?: number;
  serverTimeUtc?: string;
  items: OrderDetailResponse[];
  statusHistories?: OrderStatusHistory[];
  paymentTransactions?: PaymentTransaction[];

  // Delivery & Shipper info
  shipperId?: number;
  shipperName?: string;
  shipperPhone?: string;
  deliveryStatus?: string;
  deliveryFailureReason?: string;
  assignedAt?: string;
  pickedUpAt?: string;
  deliveredAt?: string;
  codAmount?: number;
  isCodCollected?: boolean;
  codCollectedAt?: string;
  codReconciled?: boolean;
}

export interface SuggestedDrink {
  productId?: number;
  name: string;
  description: string;
  estimatedPrice: number;
  sugarRecommend: string;
  iceRecommend: string;
  recommendedToppings: string[];
  reason: string;
  slug?: string;
  imageUrl?: string;
  productType?: "DRINK" | "FOOD" | "COMBO" | string;
  categoryName?: string;
  isInStock?: boolean;
}

export interface AIToolExecutionLog {
  toolName: string;
  argumentsJson: string;
  resultSummary: string;
  success: boolean;
}

export interface AIRecipeCard {
  savedRecipeId?: number;
  recipeName: string;
  description: string;
  teaBaseId: string;
  teaBaseName: string;
  milkId: string;
  milkName: string;
  size: string;
  sugarLevel: string;
  iceLevel: string;
  toppings: Topping[];
  unitPrice: number;
  priceBreakdown: string[];
  brewingSteps: string[];
  isReferenceFormula: boolean;
  isPurchasable: boolean;
  diyLink: string;
}

export interface AIDrinkCustomizationCard {
  productId?: number;
  productName: string;
  slug?: string;
  imageUrl?: string;
  isCustomDIY: boolean;
  teaBaseId?: string;
  milkId?: string;
  size: string;
  sugarLevel: string;
  iceLevel: string;
  selectedToppings: Topping[];
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  breakdown: string[];
  isValid: boolean;
}

export interface AICartActionCard {
  actionType: "ADD" | "UPDATE" | "REMOVE" | "CLEAR" | "VIEW" | string;
  summary: string;
  affectedItems: CartItem[];
  currentCart: CartItem[];
  totalItemsCount: number;
  cartSubtotal: number;
}

export interface AIOrderStatusCard {
  orderId: number;
  orderCode: string;
  status: string;
  paymentStatus: string;
  paymentMethod: string;
  totalAmount: number;
  customerName: string;
  customerPhone: string;
  shippingAddress: string;
  createdAt: string;
  itemSummaries: string[];
  orderUrl: string;
  paymentQrUrl?: string;
  paymentPageUrl?: string;
}

export interface AIPaymentCard {
  orderId: number;
  orderCode: string;
  paymentMethod: string;
  paymentStatus: string;
  amount: number;
  qrCodeUrl?: string;
  payUrl?: string;
  bankName?: string;
  accountNumber?: string;
  accountName?: string;
  transferContent?: string;
  instructions: string;
}

export interface AIInventoryReportCard {
  totalIngredients: number;
  lowStockCount: number;
  outOfStockCount: number;
  highlightedIngredients: Ingredient[];
  summaryNote: string;
}

export interface AIAdminAnalyticsCard {
  totalRevenue: number;
  totalOrders: number;
  completedOrders: number;
  pendingOrders: number;
  cancelledOrders: number;
  totalCustomers: number;
  lowStockCount: number;
  bestSellingProducts: Product[];
  periodLabel: string;
}

export interface AIClientAction {
  type: "ADD_TO_CART" | "OPEN_DIY" | "APPLY_COUPON" | string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  payload: Record<string, any>;
}

export interface AIChatResponsePayload {
  sessionId: number;
  reply: string;
  suggestedDrinks: SuggestedDrink[];
  actions?: AIClientAction[];
  recipes?: AIRecipeCard[];
  customizations?: AIDrinkCustomizationCard[];
  cartAction?: AICartActionCard;
  orders?: AIOrderStatusCard[];
  payment?: AIPaymentCard;
  inventoryReport?: AIInventoryReportCard;
  adminAnalytics?: AIAdminAnalyticsCard;
  executedTools?: AIToolExecutionLog[];
  suggestedPrompts?: string[];
  isAiModelLive: boolean;
  modelName?: string;
  apiError?: string;
}

export interface AIChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  suggestedDrinks?: SuggestedDrink[];
  actions?: AIClientAction[];
  recipes?: AIRecipeCard[];
  customizations?: AIDrinkCustomizationCard[];
  cartAction?: AICartActionCard;
  orders?: AIOrderStatusCard[];
  payment?: AIPaymentCard;
  inventoryReport?: AIInventoryReportCard;
  adminAnalytics?: AIAdminAnalyticsCard;
  executedTools?: AIToolExecutionLog[];
  suggestedPrompts?: string[];
  isAiModelLive?: boolean;
  modelName?: string;
  apiError?: string;
  timestamp: string;
}

export interface AIConversationSummary {
  id: number;
  userId?: number;
  sessionTitle: string;
  createdAt: string;
  updatedAt?: string;
  messageCount: number;
  lastMessagePreview: string;
}

export interface AIConversationDetail {
  id: number;
  userId?: number;
  sessionTitle: string;
  createdAt: string;
  messages: {
    id: number;
    senderRole: string;
    content: string;
    suggestedDrinks: SuggestedDrink[];
    agentPayload?: AIChatResponsePayload;
    createdAt: string;
  }[];
}

export interface FavoriteRecipe {
  id: number;
  userId?: number;
  recipeName: string;
  teaBaseId: string;
  teaBaseName: string;
  milkId: string;
  milkName: string;
  size: string;
  sugarLevel: string;
  iceLevel: string;
  toppingIds: number[];
  toppingNames: string[];
  unitPrice: number;
  notes: string;
  isReferenceFormula: boolean;
  createdAt: string;
}

export interface AIStatusResponse {
  isConfigured: boolean;
  provider: string;
  activeModel: string;
  maskedApiKey: string;
  endpointUrl: string;
  activeMenuCount: number;
  activeToppingCount: number;
  availableToolsCount?: number;
  isLiveVerified?: boolean;
  statusNote?: string;
}

export interface DashboardSummary {
  totalRevenue: number;
  totalOrders: number;
  processingOrders: number;
  pendingOrdersCount?: number;
  deliveringOrdersCount?: number;
  totalCustomers: number;
  lowStockCount: number;
  recentOrders: OrderResponse[];
  topProducts: Product[];
  lowStockIngredients: Ingredient[];
}

export interface Ingredient {
  id: number;
  name: string;
  unit: string;
  currentStock: number;
  minAlertThreshold: number;
  unitCost: number;
  categoryType?: string;
  isLowStock?: boolean;
}

export interface StockBatch {
  id: number;
  ingredientId: number;
  ingredientName: string;
  unit: string;
  batchNumber: string;
  manufactureDate: string;
  expiryDate: string;
  initialQuantity: number;
  currentQuantity: number;
  unitCost: number;
  daysRemaining: number;
  isExpired: boolean;
  isNearExpiry: boolean;
}

export interface PurchaseReceipt {
  id: number;
  receiptCode: string;
  supplierName: string;
  totalCost: number;
  status: string;
  notes: string;
  createdAt: string;
  itemCount: number;
}

export interface StockAuditItem {
  ingredientId: number;
  ingredientName: string;
  unit: string;
  systemQuantity: number;
  actualQuantity: number;
  variance: number;
  reason: string;
}

export interface StockAudit {
  id: number;
  auditCode: string;
  auditDate: string;
  status: string;
  notes: string;
  items: StockAuditItem[];
}

export interface ShipperDashboard {
  totalAssignedOrders: number;
  inTransitOrders: number;
  deliveredToday: number;
  availableOrdersCount?: number;
  totalCodCollected: number;
  totalCodPendingReconcile: number;
  orders: OrderResponse[];
  availableOrders?: OrderResponse[];
}

export interface Promotion {
  id: number;
  code: string;
  description: string;
  discountPercent: number;
  discountAmount: number;
  minOrderValue: number;
  isActive: boolean;
}

export interface SePayQrResponse {
  orderId: number;
  orderCode: string;
  amount: number;
  description: string;
  bank: string;
  accountNumber: string;
  accountName: string;
  qrUrl: string;
  paymentStatus: string;
  expiredSeconds: number;
}

