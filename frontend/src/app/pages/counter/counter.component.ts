import { Component, OnDestroy, effect, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { OrderDetailResponse, OrderResponse, Product, Topping, User } from '../../models';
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
  auth = inject(AuthService);

  readonly ITEMS_PER_PAGE = 5;

  activeMainTab: 'ORDERS' | 'POS' = 'ORDERS';
  orders: OrderResponse[] = [];
  shippers: User[] = [];
  products: Product[] = [];
  toppings: Topping[] = [];
  loading = true;
  searchQuery = '';

  // Assign Shipper modal state
  assigningOrder: OrderResponse | null = null;
  selectedShipperId: number | null = null;
  actionLoading = false;

  // Chat with Customer modal state
  chatOrder: OrderResponse | null = null;
  chatMessages: ChatMessage[] = [];
  chatInput = '';

  // POS Order Form State
  posCustomerName = 'Khách T';
  posCustomerPhone = '0908888777';
  posPaymentMethod: 'COD' | 'VIETQR' = 'VIETQR';
  posPromoCode = '#MK2095F54';
  posDiscount = 25000;
  posCart: PosCartItem[] = [];
  posCreating = false;
  posSuccessMsg: string | null = null;

  // Orders Pagination
  currentPage = 1;

  private pollInterval: ReturnType<typeof setInterval> | null = null;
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
    }
  }

  async handleConfirmOrderOnly(orderId: number, paymentMethod: string) {
    this.actionLoading = true;
    try {
      const isCod = (paymentMethod || '').toUpperCase() === 'COD';
      await this.api.updateOrderStatus(
        orderId,
        'Confirmed',
        isCod ? undefined : 'Paid',
        isCod
          ? 'Quầy đã xác nhận đơn COD (Giữ trạng thái Unpaid, thu tiền mặt khi giao hàng)'
          : 'Quầy đã xác nhận thanh toán thành công'
      );
      await this.loadData();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Lỗi xác nhận đơn hàng');
      console.error('Lỗi xác nhận đơn:', err);
    } finally {
      this.actionLoading = false;
    }
  }

  async handleAssignShipper() {
    if (!this.assigningOrder || !this.selectedShipperId) return;
    this.actionLoading = true;
    try {
      await this.api.assignShipper({
        orderId: this.assigningOrder.id,
        shipperId: this.selectedShipperId,
        notes: 'Đơn quầy giao cho shipper',
      });
      this.assigningOrder = null;
      await this.loadData();
    } catch (err) {
      console.error('Lỗi bàn giao shipper:', err);
    } finally {
      this.actionLoading = false;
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
    }, 1000);
  }

  handlePosAddToCart(product: Product) {
    const pid = product.Id ?? product.id;
    const existingIndex = this.posCart.findIndex((i) => (i.product.Id ?? i.product.id) === pid);
    if (existingIndex >= 0) {
      this.posCart[existingIndex].quantity += 1;
    } else {
      this.posCart = [...this.posCart, { product, size: 'M', sugar: '50%', ice: '70%', quantity: 1 }];
    }
  }

  handlePosRemove(idx: number) {
    this.posCart = this.posCart.filter((_, i) => i !== idx);
  }

  handleApplyPromo() {
    const code = this.posPromoCode.trim().toUpperCase();
    if (code === '#MK2095F54' || code === 'MK2095F54' || code.startsWith('#MK') || code.startsWith('MK')) {
      this.posDiscount = 25000;
      alert(`Áp dụng mã ưu đãi ${code}: Giảm ngay 25.000đ!`);
    } else {
      this.posDiscount = 15000;
      alert(`Áp dụng mã ${code}: Giảm 15.000đ`);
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

      await this.api.createOrder({
        customerName: this.posCustomerName.trim() || 'Khách Hàng T',
        customerPhone: this.posCustomerPhone.trim() || '0908888777',
        shippingAddress: 'Dùng tại quầy / Mang đi (Chi nhánh Quận 1)',
        paymentMethod: this.posPaymentMethod,
        promotionCode: this.posPromoCode.trim() || '#MK2095F54',
        note: `Đơn đặt tại quầy POS bởi ${this.auth.user()?.fullName || 'Thu ngân'}`,
        items: itemsPayload,
      });

      this.posSuccessMsg = `Đã tạo đơn tại quầy thành công cho ${this.posCustomerName}! Đơn đã được chuyển tức thời đến Bếp nấu.`;
      this.posCart = [];
      await this.loadData();
      setTimeout(() => {
        this.posSuccessMsg = null;
      }, 4000);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Tạo đơn quầy thất bại');
    } finally {
      this.posCreating = false;
    }
  }

  get posSubtotal(): number {
    return this.posCart.reduce((sum, item) => {
      const price = item.product.BasePrice ?? item.product.basePrice ?? 0;
      return sum + price * item.quantity;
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
