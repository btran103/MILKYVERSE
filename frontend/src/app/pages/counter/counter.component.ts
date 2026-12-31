import { ChangeDetectorRef, Component, OnDestroy, effect, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { OrderDetailResponse, OrderResponse, Product, SePayQrResponse, Topping, User } from '../../models';
import { getDistinctOrderItemImage } from '../../utils/order-image';

interface PosCartItem {
  product: Product;
  size: string;
  sugar: string;
  ice: string;
  quantity: number;
}

interface ChatMessage {
  sender: 'counter' | 'customer';
  text: string;
  time: string;
}

@Component({
  selector: 'app-counter',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  templateUrl: './counter.component.html',
})
export class CounterComponent implements OnDestroy {
  private router = inject(Router);
  private api = inject(ApiService);
  private cdr = inject(ChangeDetectorRef);
  auth = inject(AuthService);

  readonly ITEMS_PER_PAGE = 5;

  activeMainTab: 'POS' | 'ORDERS' = 'POS';
  orders: OrderResponse[] = [];
  shippers: User[] = [];
  products: Product[] = [];
  toppings: Topping[] = [];
  loading = true;
  searchQuery = '';
  posSearchQuery = '';

  // Assign Shipper modal state
  assigningOrder: OrderResponse | null = null;
  selectedShipperId: number | null = null;
  actionLoading = false;

  // Chat with Customer modal state
  chatOrder: OrderResponse | null = null;
  chatMessages: ChatMessage[] = [];
  chatInput = '';

  // POS Order Form State
  posCustomerName = '';
  posCustomerPhone = '';
  posPaymentMethod: 'CASH' | 'SEPAY' = 'CASH';
  posPromoCode = '';
  posDiscount = 0;
  posCart: PosCartItem[] = [];
  posCreating = false;
  posSuccessMsg: string | null = null;

  // POS SePay QR Auto-Detect Modal State
  qrModalOrder: OrderResponse | null = null;
  qrSession: SePayQrResponse | null = null;
  qrCountdown = 900;
  qrPaidSuccess = false;
  qrChecking = false;
  qrCheckMsg: string | null = null;
  copiedQrContent = false;

  // POS Cash Confirmation Modal State
  cashModalOrder: OrderResponse | null = null;
  confirmingCash = false;

  // Orders Pagination
  currentPage = 1;

  private pollInterval: ReturnType<typeof setInterval> | null = null;
  private qrCountdownTimer: ReturnType<typeof setInterval> | null = null;
  private qrPollTimer: ReturnType<typeof setInterval> | null = null;
  private qrAutoCloseTimer: ReturnType<typeof setTimeout> | null = null;
  private hasLoaded = false;

  constructor() {
    effect(() => {
      const isLoading = this.auth.isLoading();
      const user = this.auth.user();
      const isStaff = this.auth.isStaff();
      const isManager = this.auth.isManager();

      if (!isLoading && (!user || (!isStaff && !isManager))) {
        this.router.navigate(['/auth/login'], { queryParams: { redirect: '/counter' } });
      } else if (!isLoading && user && (isStaff || isManager) && !this.hasLoaded) {
        this.hasLoaded = true;
        this.loadData();
        this.pollInterval = setInterval(() => this.loadData(), 10000);
      }
    });
  }

  ngOnDestroy() {
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
    }
    this.stopQrTimers();
    if (this.qrAutoCloseTimer) {
      clearTimeout(this.qrAutoCloseTimer);
    }
  }

  async loadData() {
    this.loading = true;
    try {
      const [orderList, shipperList, productList, toppingList] = await Promise.all([
        this.api.getOrders(),
        this.api.getShippers().catch(() => []),
        this.api.getProducts().catch(() => []),
        this.api.getToppings().catch(() => []),
      ]);
      this.orders = orderList || [];
      this.shippers = shipperList || [];
      this.products = productList || [];
      this.toppings = toppingList || [];
      if (shipperList && shipperList.length > 0 && this.selectedShipperId === null) {
        this.selectedShipperId = shipperList[0].id;
      }
    } catch (err) {
      console.error('Lỗi khi tải dữ liệu quầy:', err);
    } finally {
      this.loading = false;
      this.cdr.markForCheck();
    }
  }

  async handleConfirmOrderOnly(orderId: number, paymentMethod: string) {
    this.actionLoading = true;
    try {
      const normalized = (paymentMethod || '').toUpperCase();
      const isCod = normalized === 'COD';
      const isCash = normalized === 'CASH';
      await this.api.updateOrderStatus(
        orderId,
        'Confirmed',
        isCod ? undefined : 'Paid',
        isCash
          ? 'Nhân viên thu ngân đã xác nhận thu đủ tiền mặt tại quầy'
          : isCod
            ? 'Quầy đã xác nhận đơn COD (Giữ trạng thái Unpaid, thu tiền mặt khi giao hàng)'
            : 'Quầy đã xác nhận thanh toán thành công'
      );
      await this.loadData();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Lỗi xác nhận đơn hàng');
      console.error('Lỗi xác nhận đơn:', err);
    } finally {
      this.actionLoading = false;
      this.cdr.markForCheck();
    }
  }

  async handleConfirmCashAtCounter(order: OrderResponse) {
    if (this.confirmingCash) return;
    this.confirmingCash = true;
    this.cdr.markForCheck();
    try {
      await this.api.updateOrderStatus(
        order.id,
        'Confirmed',
        'Paid',
        `Nhân viên thu ngân ${this.auth.user()?.fullName || 'Quầy POS'} đã xác nhận thu đủ tiền mặt ${this.formatVnd(order.totalAmount)} tại quầy`
      );
      this.cashModalOrder = null;
      this.confirmingCash = false;
      this.cdr.markForCheck();
      this.showSuccessBanner(
        `Đã xác nhận thu tiền mặt tại quầy (${this.formatVnd(order.totalAmount)}) cho đơn #${order.orderCode}! Đơn đã chuyển sang Bếp.`
      );
      void this.loadData();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Lỗi xác nhận thu tiền mặt tại quầy');
    } finally {
      this.confirmingCash = false;
      this.cdr.markForCheck();
    }
  }

  private showSuccessBanner(msg: string) {
    this.posSuccessMsg = msg;
    this.cdr.markForCheck();
    setTimeout(() => {
      if (this.posSuccessMsg === msg) {
        this.posSuccessMsg = null;
        this.cdr.markForCheck();
      }
    }, 5000);
  }

  private stopQrTimers() {
    if (this.qrCountdownTimer) {
      clearInterval(this.qrCountdownTimer);
      this.qrCountdownTimer = null;
    }
    if (this.qrPollTimer) {
      clearInterval(this.qrPollTimer);
      this.qrPollTimer = null;
    }
  }

  async openPosQrModal(order: OrderResponse) {
    this.stopQrTimers();
    if (this.qrAutoCloseTimer) {
      clearTimeout(this.qrAutoCloseTimer);
      this.qrAutoCloseTimer = null;
    }

    const accountNumber = '00000107071';
    const bank = 'TPBank';
    const accountName = 'HA BAO TRAN';
    const description = `MILKY ${order.orderCode}`;
    const qrUrl = `https://qr.sepay.vn/img?acc=${encodeURIComponent(accountNumber)}&bank=${encodeURIComponent(bank)}&amount=${Math.round(order.totalAmount)}&des=${encodeURIComponent(description)}&template=compact`;

    let session: SePayQrResponse = {
      orderId: order.id,
      orderCode: order.orderCode,
      amount: order.totalAmount,
      description,
      bank,
      accountNumber,
      accountName,
      qrUrl,
      paymentStatus: order.paymentStatus || 'Pending',
      expiredSeconds: 900,
    };

    try {
      const apiSession = await this.api.getSePayQr(order.id);
      if (apiSession) session = apiSession;
    } catch (err) {
      console.warn('Lấy QR SePay từ backend thất bại, dùng fallback:', err);
    }

    this.qrModalOrder = order;
    this.qrSession = session;
    this.qrCountdown = session.expiredSeconds || 900;
    this.qrPaidSuccess = false;
    this.qrCheckMsg = null;
    this.copiedQrContent = false;
    this.cdr.markForCheck();

    const payStatus = (session.paymentStatus || '').toLowerCase();
    if (payStatus === 'paid' || payStatus === 'success') {
      this.handleQrAutoConfirmed(order);
      return;
    }

    this.startPosQrPolling(order);
  }

  private startPosQrPolling(order: OrderResponse) {
    this.stopQrTimers();

    this.qrCountdownTimer = setInterval(() => {
      this.qrCountdown = this.qrCountdown > 0 ? this.qrCountdown - 1 : 0;
      this.cdr.markForCheck();
    }, 1000);

    let stopped = false;
    this.qrPollTimer = setInterval(async () => {
      if (stopped || this.qrPaidSuccess || !this.qrModalOrder) return;
      try {
        const sepay = await this.api.getSePayStatus(order.id);
        const payStatus = (sepay.paymentStatus || '').toLowerCase();
        if (payStatus === 'paid' || payStatus === 'success') {
          stopped = true;
          this.handleQrAutoConfirmed(order);
          return;
        }
      } catch {
        try {
          const ord = await this.api.getOrderById(order.id);
          const payStatus = (ord.paymentStatus || '').toLowerCase();
          if (payStatus === 'paid' || payStatus === 'success') {
            stopped = true;
            this.handleQrAutoConfirmed(order);
          }
        } catch {
          // ignore transient retry
        }
      }
    }, 2000);
  }

  private handleQrAutoConfirmed(order: OrderResponse) {
    this.stopQrTimers();
    this.qrPaidSuccess = true;
    this.qrCheckMsg = null;
    this.cdr.markForCheck();
    this.loadData();

    this.qrAutoCloseTimer = setTimeout(() => {
      this.closePosQrModal();
      this.showSuccessBanner(
        `Hệ thống đã tự động nhận chuyển khoản thành công (${this.formatVnd(order.totalAmount)}) cho đơn #${order.orderCode}! Đơn đã chuyển sang Bếp.`
      );
    }, 1800);
  }

  async handleCheckSePayNow() {
    const ord = this.qrModalOrder;
    if (!ord || this.qrChecking || this.qrPaidSuccess) return;
    this.qrChecking = true;
    this.qrCheckMsg = null;
    this.cdr.markForCheck();
    try {
      const res = await this.api.confirmSePayPayment(ord.id);
      const status = (res.paymentStatus || '').toLowerCase();
      if (status === 'paid' || status === 'success') {
        this.handleQrAutoConfirmed(ord);
      } else {
        this.qrCheckMsg = 'Chưa thấy giao dịch chuyển khoản mới. Hệ thống vẫn đang tự động lắng nghe...';
      }
    } catch (err: unknown) {
      this.qrCheckMsg =
        err instanceof Error
          ? err.message
          : 'Chưa nhận được tín hiệu chuyển khoản. Vui lòng đợi vài giây.';
    } finally {
      this.qrChecking = false;
      this.cdr.markForCheck();
    }
  }

  copyQrDescription(text: string) {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text);
    }
    this.copiedQrContent = true;
    this.cdr.markForCheck();
    setTimeout(() => {
      this.copiedQrContent = false;
      this.cdr.markForCheck();
    }, 2000);
  }

  closePosQrModal() {
    this.stopQrTimers();
    this.qrModalOrder = null;
    this.qrSession = null;
    this.qrPaidSuccess = false;
    this.qrCheckMsg = null;
    this.cdr.markForCheck();
  }

  get qrCountdownFormatted(): string {
    const mins = Math.floor(this.qrCountdown / 60);
    const rem = this.qrCountdown % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }

  async handleAssignShipper() {
    if (!this.assigningOrder || !this.selectedShipperId) return;
    const orderCode = this.assigningOrder.orderCode;
    this.actionLoading = true;
    this.cdr.markForCheck();
    try {
      await this.api.assignShipper({
        orderId: this.assigningOrder.id,
        shipperId: this.selectedShipperId,
        notes: 'Đơn quầy giao cho shipper',
      });
      this.assigningOrder = null;
      this.actionLoading = false;
      this.cdr.markForCheck();
      this.showSuccessBanner(`Đã bàn giao đơn #${orderCode} cho shipper thành công!`);
      await this.loadData();
    } catch (err) {
      console.error('Lỗi bàn giao shipper:', err);
      alert(err instanceof Error ? err.message : 'Bàn giao shipper thất bại. Vui lòng thử lại.');
    } finally {
      this.actionLoading = false;
      this.cdr.markForCheck();
    }
  }

  handleOpenChat(order: OrderResponse) {
    this.chatOrder = order;
    this.chatMessages = [
      {
        sender: 'counter',
        text: `Kính chào ${order.customerName || 'quý khách'}, quầy thu ngân MilkyVerse liên hệ xác nhận đơn hàng #${order.orderCode}. Phương thức thanh toán: ${order.paymentMethod} (${order.paymentStatus === 'Paid' ? 'Đã thanh toán' : 'Chưa thanh toán'}). Chúng tôi có thể hỗ trợ gì cho bạn không ạ?`,
        time: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
      },
    ];
  }

  handleSendChat() {
    if (!this.chatInput.trim()) return;
    const text = this.chatInput.trim();
    const time = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

    this.chatMessages = [...this.chatMessages, { sender: 'counter', text, time }];
    this.chatInput = '';

    const custName = this.chatOrder?.customerName || 'T';
    setTimeout(() => {
      this.chatMessages = [
        ...this.chatMessages,
        {
          sender: 'customer',
          text: `Khách hàng ${custName}: Dạ em đã nhận được tin nhắn từ quầy, em cảm ơn quầy nhiều ạ!`,
          time: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
        },
      ];
      this.cdr.markForCheck();
    }, 1000);
  }

  handlePosAddToCart(product: Product) {
    const pid = product.Id ?? product.id;
    const existingIndex = this.posCart.findIndex(
      (i) => (i.product.Id ?? i.product.id) === pid && i.size === 'M' && i.sugar === '50%' && i.ice === '70%'
    );
    if (existingIndex >= 0) {
      this.posCart[existingIndex].quantity += 1;
    } else {
      this.posCart = [...this.posCart, { product, size: 'M', sugar: '50%', ice: '70%', quantity: 1 }];
    }
    this.cdr.markForCheck();
  }

  handlePosQtyChange(idx: number, delta: number) {
    const item = this.posCart[idx];
    if (!item) return;
    const next = item.quantity + delta;
    if (next <= 0) {
      this.handlePosRemove(idx);
      return;
    }
    item.quantity = next;
    this.cdr.markForCheck();
  }

  handlePosRemove(idx: number) {
    this.posCart = this.posCart.filter((_, i) => i !== idx);
    this.cdr.markForCheck();
  }

  async handleApplyPromo() {
    const code = this.posPromoCode.trim().toUpperCase();
    if (!code) {
      this.posDiscount = 0;
      return;
    }
    try {
      const res = await this.api.validatePromo(code, this.posSubtotal);
      if (res.isValid) {
        this.posDiscount = res.discountAmount || 0;
        alert(`Áp dụng mã ${code}: Giảm ${this.formatVnd(this.posDiscount)}!`);
      } else {
        this.posDiscount = 0;
        alert(res.message || 'Mã giảm giá không hợp lệ.');
      }
    } catch (err) {
      this.posDiscount = 0;
      alert(err instanceof Error ? err.message : 'Không thể kiểm tra mã giảm giá.');
    } finally {
      this.cdr.markForCheck();
    }
  }

  async handlePosSubmit() {
    if (this.posCart.length === 0) {
      alert('Giỏ hàng tại quầy đang trống. Vui lòng chọn món.');
      return;
    }

    this.posCreating = true;
    try {
      const itemsPayload = this.posCart.map((i) => ({
        productId: i.product.Id ?? i.product.id,
        productName: i.product.Name ?? i.product.name ?? 'Sản phẩm',
        itemType: i.product.ProductType ?? i.product.productType ?? 'DRINK',
        size: i.size,
        sugarLevel: i.sugar,
        iceLevel: i.ice,
        quantity: i.quantity,
        isCustomDIY: false,
        toppings: [],
      }));

      const staffName = this.auth.user()?.fullName || 'Nhân viên quầy';
      const createdOrder = await this.api.createOrder({
        customerName: this.posCustomerName.trim() || 'Khách lẻ tại quầy',
        customerPhone: this.posCustomerPhone.trim() || 'Tại quầy',
        shippingAddress: 'Dùng tại quầy / Mang đi (POS)',
        paymentMethod: this.posPaymentMethod,
        promotionCode: this.posPromoCode.trim() || undefined,
        note: `Đơn đặt tại quầy POS bởi nhân viên ${staffName}`,
        items: itemsPayload,
      });

      this.posCart = [];
      this.posPromoCode = '';
      this.posDiscount = 0;
      this.posCustomerName = '';
      this.posCustomerPhone = '';

      if (this.posPaymentMethod === 'SEPAY') {
        // Khách chuyển khoản: mở mã QR ngay và tải lại danh sách nền
        await this.openPosQrModal(createdOrder);
      } else {
        // Khách trả tiền mặt: mở modal xác nhận tại quầy ngay lập tức
        this.cashModalOrder = createdOrder;
        this.cdr.markForCheck();
      }

      void this.loadData();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Tạo đơn quầy thất bại');
    } finally {
      this.posCreating = false;
      this.cdr.markForCheck();
    }
  }

  get filteredPosProducts(): Product[] {
    if (!this.posSearchQuery.trim()) return this.products;
    const q = this.posSearchQuery.toLowerCase();
    return this.products.filter((p) => {
      const name = (p.Name ?? p.name ?? '').toLowerCase();
      return name.includes(q);
    });
  }

  get posSubtotal(): number {
    return this.posCart.reduce((sum, item) => {
      const base = item.product.BasePrice ?? item.product.basePrice ?? 0;
      const sizeExtra = item.size === 'L' ? 8000 : 0;
      return sum + (base + sizeExtra) * item.quantity;
    }, 0);
  }

  get posTotal(): number {
    return Math.max(0, this.posSubtotal - this.posDiscount);
  }

  get filteredOrders(): OrderResponse[] {
    if (!this.searchQuery.trim()) return this.orders;
    const q = this.searchQuery.toLowerCase();
    return this.orders.filter((o) => {
      const matchCode = o.orderCode?.toLowerCase().includes(q);
      const matchName = o.customerName?.toLowerCase().includes(q);
      const matchPhone = o.customerPhone?.includes(q);
      return matchCode || matchName || matchPhone;
    });
  }

  get totalPages(): number {
    return Math.ceil(this.filteredOrders.length / this.ITEMS_PER_PAGE) || 1;
  }

  get pageNumbers(): number[] {
    return Array.from({ length: this.totalPages }, (_, i) => i + 1);
  }

  get paginatedOrders(): OrderResponse[] {
    return this.filteredOrders.slice(
      (this.currentPage - 1) * this.ITEMS_PER_PAGE,
      this.currentPage * this.ITEMS_PER_PAGE
    );
  }

  onSearchChange() {
    this.currentPage = 1;
  }

  prevPage() {
    this.currentPage = Math.max(1, this.currentPage - 1);
  }

  nextPage() {
    this.currentPage = Math.min(this.totalPages, this.currentPage + 1);
  }

  isPaid(o: OrderResponse): boolean {
    return o.paymentStatus === 'Paid' || o.paymentStatus === 'Success';
  }

  isCod(o: OrderResponse): boolean {
    return (o.paymentMethod || '').toUpperCase() === 'COD';
  }

  isCash(o: OrderResponse): boolean {
    return (o.paymentMethod || '').toUpperCase() === 'CASH';
  }

  isBankTransfer(o: OrderResponse): boolean {
    const m = (o.paymentMethod || '').toUpperCase();
    return m === 'SEPAY' || m === 'VIETQR';
  }

  getPaymentMethodLabel(method: string): string {
    const m = (method || '').toUpperCase();
    if (m === 'CASH') return 'Tiền mặt tại quầy';
    if (m === 'COD') return 'Tiền mặt COD (Shipper thu)';
    return 'Chuyển khoản SePay (VietQR)';
  }

  isAwaitingConfirm(o: OrderResponse): boolean {
    return o.status === 'Pending' || o.status === 'PendingConfirmation';
  }

  getOrderStatusClass(status: string): string {
    if (status === 'Completed' || status === 'Delivered') {
      return 'bg-emerald-100 text-emerald-800';
    }
    if (status === 'Cancelled' || status === 'Rejected' || status === 'DeliveryFailed') {
      return 'bg-red-100 text-red-800';
    }
    return 'bg-blue-100 text-blue-800';
  }

  getItemImage(it: OrderDetailResponse, idx: number): string {
    return getDistinctOrderItemImage(it, idx);
  }

  getProductId(p: Product): number {
    return p.Id ?? p.id;
  }

  getProductName(p: Product): string {
    return p.Name ?? p.name;
  }

  getProductPrice(p: Product): number {
    return p.BasePrice ?? p.basePrice ?? 0;
  }

  getProductImg(p: Product): string {
    return (p.ImageUrl ?? p.imageUrl) || '/logo.png';
  }

  formatVnd(amount: number): string {
    return (amount || 0).toLocaleString('vi-VN') + 'đ';
  }
}
