import { ApplicationRef, Injectable, inject } from '@angular/core';
import {
  AIChatResponsePayload,
  AIConversationDetail,
  AIConversationSummary,
  AIStatusResponse,
  AuthResponse,
  CartItem,
  Category,
  CreateOrderRequest,
  DashboardSummary,
  DIYCatalog,
  DIYQuoteRequest,
  DIYQuoteResponse,
  FavoriteRecipe,
  Ingredient,
  OrderResponse,
  Product,
  ProductDetail,
  ProductReview,
  Promotion,
  PurchaseReceipt,
  SePayQrResponse,
  ShipperDashboard,
  StockAudit,
  StockBatch,
  Topping,
  User,
} from '../models';

export const API_BASE_URL = 'http://localhost:5000/api';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private appRef = inject(ApplicationRef);
  private tickTimer: ReturnType<typeof setTimeout> | null = null;

  private scheduleTick(): void {
    if (this.tickTimer) {
      clearTimeout(this.tickTimer);
    }
    this.tickTimer = setTimeout(() => {
      this.tickTimer = null;
      try {
        // In Angular 21 zoneless mode, appRef.tick() only checks dirty views.
        // Calling detectChanges() on each root ComponentRef refreshes all CheckAlways
        // child views (Admin, Staff, Menu, Home, etc.) immediately after async fetch calls.
        for (const compRef of this.appRef.components) {
          compRef.changeDetectorRef.detectChanges();
        }
        this.appRef.tick();
      } catch {
        // Ignore if app is already destroyed or ticking
      }
    }, 0);
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit = {},
    timeoutMs = 15000
  ): Promise<T> {
    const url = `${API_BASE_URL}${endpoint}`;
    const token = typeof window !== 'undefined' ? localStorage.getItem('milky_token') : null;

    const headers: HeadersInit = {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    };

    const controller = !options.signal ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

    try {
      const res = await fetch(url, {
        ...options,
        headers,
        signal: options.signal ?? controller?.signal,
      });
      let data: any;
      const text = await res.text();
      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        data = { message: text || `Yêu cầu thất bại với mã ${res.status}` };
      }

      if (!res.ok) {
        throw new Error(data.message || `Yêu cầu thất bại với mã ${res.status}`);
      }

      return data.data !== undefined ? data.data : data;
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new Error('Kết nối máy chủ quá thời gian chờ. Vui lòng thử lại.');
      }
      const message = err instanceof Error ? err.message : 'Đã xảy ra lỗi kết nối với máy chủ.';
      throw new Error(message);
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
      this.scheduleTick();
    }
  }

  // Auth
  sendOtp(email: string, purpose?: 'register' | 'forgot-password') {
    return this.request<{
      email: string;
      code: string;
      message: string;
      sentViaSmtp: boolean;
      expiresInSeconds?: number;
      resendCooldownSeconds?: number;
    }>('/auth/send-otp', {
      method: 'POST',
      body: JSON.stringify({ email, purpose }),
    });
  }

  verifyOtp(email: string, code: string, purpose?: 'register' | 'forgot-password') {
    return this.request<boolean>('/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ email, code, purpose }),
    });
  }

  resetPassword(payload: {
    email: string;
    code: string;
    newPassword: string;
    confirmPassword?: string;
  }) {
    return this.request<boolean>('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  register(payload: {
    fullName: string;
    email: string;
    password: string;
    verificationCode?: string;
    phoneNumber?: string;
    address?: string;
  }) {
    return this.request<AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  login(payload: { email: string; password: string }) {
    return this.request<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  getProfile() {
    return this.request<User>('/auth/me');
  }

  updateProfile(payload: {
    fullName: string;
    phoneNumber: string;
    address: string;
    avatarUrl?: string;
    password?: string;
  }) {
    return this.request<User>('/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  // Products & Categories
  getCategories() {
    return this.request<Category[]>('/products/categories');
  }

  getProducts(params?: {
    categoryId?: number;
    search?: string;
    minPrice?: number;
    maxPrice?: number;
    sortBy?: string;
    productType?: string;
  }) {
    const q = new URLSearchParams();
    if (params?.categoryId) q.set('categoryId', params.categoryId.toString());
    if (params?.search) q.set('search', params.search);
    if (params?.minPrice) q.set('minPrice', params.minPrice.toString());
    if (params?.maxPrice) q.set('maxPrice', params.maxPrice.toString());
    if (params?.sortBy) q.set('sortBy', params.sortBy);
    if (params?.productType) q.set('productType', params.productType);
    return this.request<Product[]>(`/products?${q.toString()}`);
  }

  getProductBySlug(slug: string) {
    return this.request<ProductDetail>(`/products/slug/${slug}`);
  }

  getProductById(id: number) {
    return this.request<ProductDetail>(`/products/${id}`);
  }

  getToppings() {
    return this.request<Topping[]>('/products/toppings');
  }

  getProductReviews(productId: number) {
    return this.request<ProductReview[]>(`/products/${productId}/reviews`);
  }

  getRecentReviews(limit = 10) {
    return this.request<ProductReview[]>(`/products/reviews/recent?limit=${limit}`);
  }

  createProductReview(
    productId: number,
    payload: { rating: number; verdict?: string; comment: string }
  ) {
    return this.request<ProductReview>(`/products/${productId}/reviews`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  createProduct(payload: Partial<Product>) {
    return this.request<Product>('/products', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  updateProduct(id: number, payload: Partial<Product>) {
    return this.request<Product>(`/products/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  deleteProduct(id: number) {
    return this.request<boolean>(`/products/${id}`, { method: 'DELETE' });
  }

  // DIY Studio
  getDIYCatalog() {
    return this.request<DIYCatalog>('/drinks/options');
  }

  quoteDIYDrink(payload: DIYQuoteRequest) {
    return this.request<DIYQuoteResponse>('/drinks/quote', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // Orders & Checkout
  createOrder(payload: CreateOrderRequest) {
    return this.request<OrderResponse>('/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  getOrders() {
    return this.request<OrderResponse[]>('/orders');
  }

  getOrderById(id: number) {
    return this.request<OrderResponse>(`/orders/${id}`);
  }

  updateOrderStatus(id: number, status: string, paymentStatus?: string, note?: string) {
    return this.request<OrderResponse>(`/orders/${id}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status, paymentStatus, note }),
    });
  }

  cancelOrder(id: number, reason: string) {
    return this.request<OrderResponse>(`/orders/${id}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  }

  validatePromo(code: string, subtotal: number) {
    return this.request<{
      isValid: boolean;
      code: string;
      discountAmount: number;
      message: string;
    }>('/orders/validate-promo', {
      method: 'POST',
      body: JSON.stringify({ code, orderSubtotal: subtotal }),
    });
  }

  // AI Barista & Full AI Agent (gọi trực tiếp Backend ASP.NET Core /api/ai/chat)
  getAIStatus() {
    return this.request<AIStatusResponse>('/ai/status');
  }

  verifyAIConnection() {
    return this.request<AIStatusResponse>('/ai/verify', { method: 'POST' });
  }

  configureAIApiKey(payload: { apiKey: string; provider?: string; model?: string }) {
    return this.request<AIStatusResponse>('/ai/config', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  sendAIChat(message: string, sessionId?: number, clientCart?: CartItem[]) {
    return this.request<AIChatResponsePayload>(
      '/ai/chat',
      {
        method: 'POST',
        body: JSON.stringify({
          message,
          sessionId: sessionId && sessionId > 0 ? sessionId : undefined,
          clientCart,
        }),
      },
      25000
    );
  }

  getAIConversations() {
    return this.request<AIConversationSummary[]>('/ai/conversations');
  }

  createAIConversation(title?: string) {
    return this.request<AIConversationSummary>('/ai/conversations', {
      method: 'POST',
      body: JSON.stringify({ title }),
    });
  }

  getAIConversationDetail(sessionId: number) {
    return this.request<AIConversationDetail>(`/ai/conversations/${sessionId}`);
  }

  deleteAIConversation(sessionId: number) {
    return this.request<boolean>(`/ai/conversations/${sessionId}`, { method: 'DELETE' });
  }

  getFavoriteRecipes(sessionId?: number) {
    return this.request<FavoriteRecipe[]>(
      `/ai/favorite-recipes${sessionId ? `?sessionId=${sessionId}` : ''}`
    );
  }

  saveFavoriteRecipe(payload: Partial<FavoriteRecipe>, sessionId?: number) {
    return this.request<FavoriteRecipe>(
      `/ai/favorite-recipes${sessionId ? `?sessionId=${sessionId}` : ''}`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  }

  deleteFavoriteRecipe(recipeId: number) {
    return this.request<boolean>(`/ai/favorite-recipes/${recipeId}`, { method: 'DELETE' });
  }

  // Admin & Manager
  getDashboard() {
    return this.request<DashboardSummary>('/admin/dashboard');
  }

  getUsers(role?: string) {
    return this.request<User[]>(`/admin/users${role ? `?role=${role}` : ''}`);
  }

  createEmployee(payload: {
    fullName: string;
    email: string;
    password: string;
    phoneNumber?: string;
    address?: string;
    role: string;
  }) {
    return this.request<User>('/admin/users/employee', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  updateUserRole(userId: number, payload: { role: string; isActive: boolean }) {
    return this.request<User>(`/admin/users/${userId}/role`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  updateUserDetails(
    userId: number,
    payload: {
      fullName: string;
      email?: string;
      phoneNumber?: string;
      address?: string;
      avatarUrl?: string;
      role?: string;
      isActive?: boolean;
      newPassword?: string;
    }
  ) {
    return this.request<User>(`/admin/users/${userId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  getCustomers() {
    return this.request<User[]>('/admin/customers');
  }

  getPromotions() {
    return this.request<Promotion[]>('/admin/promotions');
  }

  createPromotion(promo: Partial<Promotion>) {
    return this.request<Promotion>('/admin/promotions', {
      method: 'POST',
      body: JSON.stringify(promo),
    });
  }

  getShippers() {
    return this.request<User[]>('/admin/shippers');
  }

  // Warehouse (Thủ kho & FEFO)
  getIngredients() {
    return this.request<Ingredient[]>('/admin/ingredients');
  }

  createIngredient(payload: Partial<Ingredient>) {
    return this.request<Ingredient>('/admin/ingredients', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  updateIngredient(id: number, payload: Partial<Ingredient>) {
    return this.request<Ingredient>(`/admin/ingredients/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  adjustStock(
    ingredientId: number,
    transactionType: 'IMPORT' | 'EXPORT' | 'ADJUST',
    quantity: number,
    note?: string
  ) {
    return this.request<boolean>('/admin/inventory/adjust', {
      method: 'POST',
      body: JSON.stringify({ ingredientId, transactionType, quantity, note }),
    });
  }

  getStockBatches(ingredientId?: number) {
    return this.request<StockBatch[]>(
      `/admin/inventory/batches${ingredientId ? `?ingredientId=${ingredientId}` : ''}`
    );
  }

  getPurchaseReceipts() {
    return this.request<PurchaseReceipt[]>('/admin/inventory/receipts');
  }

  createPurchaseReceipt(payload: {
    supplierName: string;
    notes?: string;
    items: {
      ingredientId: number;
      quantity: number;
      unitPrice: number;
      batchNumber?: string;
      expiryDate: string;
    }[];
  }) {
    return this.request<PurchaseReceipt>('/admin/inventory/receipts', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  getStockAudits() {
    return this.request<StockAudit[]>('/admin/inventory/audits');
  }

  createStockAudit(payload: {
    notes?: string;
    items: { ingredientId: number; actualQuantity: number; reason: string }[];
  }) {
    return this.request<StockAudit>('/admin/inventory/audits', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // Delivery & Shipper
  getShipperDashboard() {
    return this.request<ShipperDashboard>('/delivery/dashboard');
  }

  getAssignedOrders() {
    return this.request<OrderResponse[]>('/delivery/assigned');
  }

  getAvailableDeliveryOrders() {
    return this.request<OrderResponse[]>('/delivery/available');
  }

  claimOrderForDelivery(orderId: number, notes?: string) {
    return this.request<boolean>(`/delivery/orders/${orderId}/claim`, {
      method: 'POST',
      body: JSON.stringify({ notes: notes || '' }),
    });
  }

  assignShipper(payload: { orderId: number; shipperId: number; notes?: string }) {
    return this.request<boolean>('/delivery/assign', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  updateDeliveryStatus(
    orderId: number,
    payload: {
      status: string;
      failureReason?: string;
      notes?: string;
      isCodCollected?: boolean;
      proofImageUrl?: string;
    }
  ) {
    return this.request<boolean>(`/delivery/orders/${orderId}/status`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  reconcileCod(orderIds: number[]) {
    return this.request<boolean>('/delivery/reconcile-cod', {
      method: 'POST',
      body: JSON.stringify({ orderIds }),
    });
  }

  // SePay (sepay.vn - TPBank)
  getSePayQr(orderId: number) {
    return this.request<SePayQrResponse>(`/payments/sepay/qr/${orderId}`);
  }

  getSePayStatus(orderId: number) {
    return this.request<SePayQrResponse>(`/payments/sepay/status/${orderId}`);
  }

  confirmSePayPayment(orderId: number) {
    return this.request<SePayQrResponse>(`/payments/sepay/confirm/${orderId}`, {
      method: 'POST',
    });
  }

  // Staff Operational Dashboard & Admin Audit Logs
  getStaffDashboard() {
    return this.request<{
      pendingCount: number;
      confirmedCount: number;
      preparingCount: number;
      readyCount: number;
      deliveringCount: number;
      completedTodayCount: number;
      unpaidCount: number;
      lowStockCount: number;
      totalIngredients: number;
      lowStockIngredients: Ingredient[];
      activeOrders: OrderResponse[];
    }>('/admin/staff-dashboard');
  }

  getAuditLogs(params?: { action?: string; role?: string; search?: string; limit?: number }) {
    const q = new URLSearchParams();
    if (params?.action) q.set('action', params.action);
    if (params?.role) q.set('role', params.role);
    if (params?.search) q.set('search', params.search);
    if (params?.limit) q.set('limit', params.limit.toString());
    const qs = q.toString();
    return this.request<
      Array<{
        id: number;
        actorUserId?: number;
        actorName: string;
        actorEmail: string;
        actorRole: string;
        action: string;
        entityType: string;
        entityId: string;
        description: string;
        ipAddress: string;
        createdAt: string;
      }>
    >(`/admin/audit-logs${qs ? `?${qs}` : ''}`);
  }
}
