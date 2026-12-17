import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { OrderDetailResponse, OrderResponse } from '../../models';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { CartService } from '../../services/cart.service';
import { getDistinctOrderItemImage } from '../../utils/order-image';
import {
  getOrderStatusMeta,
  getPaymentStatusMeta,
  isCodPayment,
} from '../../utils/order-status';

type OrderTab = 'ALL' | 'PROCESSING' | 'COMPLETED' | 'CANCELLED';

const PROCESSING_STATUSES = [
  'Pending',
  'PendingConfirmation',
  'Confirmed',
  'Preparing',
  'ReadyForPickup',
  'Delivering',
  'DeliveryFailed',
];

@Component({
  selector: 'app-orders',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, LucideAngularModule],
  templateUrl: './orders.component.html',
})
export class OrdersComponent implements OnInit, OnDestroy {
  private router = inject(Router);
  private api = inject(ApiService);
  private cart = inject(CartService);
  readonly auth = inject(AuthService);

  readonly ITEMS_PER_PAGE = 5;
  readonly skeletonItems = [1, 2, 3];
  readonly cancelReasons = [
    'Đặt nhầm món / muốn đổi món khác',
    'Thay đổi địa chỉ nhận hàng hoặc SĐT',
    'Đổi ý không muốn mua nữa',
    'Thời gian giao hàng lâu hơn dự kiến',
    'Khác',
  ];

  orders = signal<OrderResponse[]>([]);
  loading = signal(true);
  loadError = signal<string | null>(null);
  activeTab = signal<OrderTab>('ALL');
  currentPage = signal(1);
  currentTime = signal(Date.now());

  // Cancel Order Modal State
  cancellingOrder = signal<OrderResponse | null>(null);
  cancelReason = 'Đặt nhầm món / muốn đổi món khác';
  customReason = '';
  cancelLoading = signal(false);
  cancelError = signal<string | null>(null);

  // Chat with Manager Modal State
  chatOrder = signal<OrderResponse | null>(null);
  chatMessages = signal<{ sender: 'customer' | 'manager'; text: string; time: string }[]>([]);
  inputMsg = '';

  private clockTimer: ReturnType<typeof setInterval> | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private loadedForUserId: number | null = null;

  readonly processingCount = computed(
    () => this.orders().filter((o) => PROCESSING_STATUSES.includes(o.status)).length
  );

  readonly completedCount = computed(
    () =>
      this.orders().filter((o) => o.status === 'Completed' || o.status === 'Delivered').length
  );

  readonly cancelledCount = computed(
    () =>
      this.orders().filter((o) => o.status === 'Cancelled' || o.status === 'Rejected').length
  );

  readonly filteredOrders = computed(() => {
    const tab = this.activeTab();
    return this.orders().filter((o) => {
      if (tab === 'ALL') return true;
      if (tab === 'PROCESSING') return PROCESSING_STATUSES.includes(o.status);
      if (tab === 'COMPLETED') return o.status === 'Completed' || o.status === 'Delivered';
      if (tab === 'CANCELLED') return o.status === 'Cancelled' || o.status === 'Rejected';
      return true;
    });
  });

  readonly totalPages = computed(
    () => Math.ceil(this.filteredOrders().length / this.ITEMS_PER_PAGE) || 1
  );

  readonly pageNumbers = computed(() =>
    Array.from({ length: this.totalPages() }, (_, i) => i + 1)
  );

  readonly paginatedOrders = computed(() => {
    const page = this.currentPage();
    return this.filteredOrders().slice(
      (page - 1) * this.ITEMS_PER_PAGE,
      page * this.ITEMS_PER_PAGE
    );
  });

  constructor() {
    effect(() => {
      const isLoading = this.auth.isLoading();
      const user = this.auth.user();

      if (isLoading) return;

      if (user) {
        if (this.loadedForUserId !== user.id) {
          this.loadedForUserId = user.id;
          this.loadOrders();
          this.startPolling();
        }
      } else {
        this.loadedForUserId = null;
        this.stopPolling();
        this.orders.set([]);
        this.loading.set(false);
      }
    });
  }

  ngOnInit() {
    this.clockTimer = setInterval(() => {
      this.currentTime.set(Date.now());
    }, 1000);
  }

  ngOnDestroy() {
    if (this.clockTimer) {
      clearInterval(this.clockTimer);
      this.clockTimer = null;
    }
    this.stopPolling();
  }

  private startPolling() {
    this.stopPolling();
    this.pollTimer = setInterval(() => this.loadOrders(true), 5000);
  }

  private stopPolling() {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  async loadOrders(silent = false) {
    if (!this.auth.user()) return;
    if (!silent) this.loading.set(true);
    this.loadError.set(null);
    try {
      const data = await this.api.getOrders();
      this.orders.set(data || []);
    } catch (err: unknown) {
      if (!silent) {
        const msg = err instanceof Error ? err.message : 'Đã xảy ra lỗi khi tải đơn hàng.';
        this.loadError.set(msg);
      }
    } finally {
      if (!silent) this.loading.set(false);
    }
  }

  setTab(tab: OrderTab) {
    this.activeTab.set(tab);
    this.currentPage.set(1);
  }

  prevPage() {
    this.currentPage.update((p) => Math.max(1, p - 1));
  }

  nextPage() {
    this.currentPage.update((p) => Math.min(this.totalPages(), p + 1));
  }

  goToPage(pg: number) {
    this.currentPage.set(pg);
  }

  isCod(o: OrderResponse): boolean {
    return isCodPayment(o.paymentMethod);
  }

  getStatusMeta(status?: string) {
    return getOrderStatusMeta(status);
  }

  getPaymentMeta(o: OrderResponse) {
    return getPaymentStatusMeta(o.paymentStatus, o.paymentMethod);
  }

  canCancelNow(o: OrderResponse): boolean {
    return o.canCancel ?? ['Pending', 'PendingConfirmation', 'Confirmed'].includes(o.status);
  }

  getOnlineRemaining(o: OrderResponse): number {
    if (this.isCod(o) || o.paymentStatus !== 'Pending' || !o.paymentExpiresAt) return 0;
    return Math.max(
      0,
      Math.floor((new Date(o.paymentExpiresAt).getTime() - this.currentTime()) / 1000)
    );
  }

  formatCountdown(secs: number): string {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }

  formatDateTime(iso?: string): string {
    if (!iso) return '';
    return new Date(iso).toLocaleString('vi-VN');
  }

  formatVnd(amount: number): string {
    return (amount || 0).toLocaleString('vi-VN') + 'đ';
  }

  getItemImage(it: OrderDetailResponse, idx: number): string {
    return getDistinctOrderItemImage(it, idx);
  }

  isFailureOrCancelStatus(status: string): boolean {
    return status === 'Cancelled' || status === 'DeliveryFailed' || status === 'Rejected';
  }

  handleReorder(order: OrderResponse) {
    if (!order.items || order.items.length === 0) return;
    let addedCount = 0;
    for (const item of order.items) {
      const ok = this.cart.addItem({
        productId: item.productId,
        name: item.productName,
        imageUrl: item.imageUrl,
        itemType: (item.itemType as 'DRINK' | 'FOOD' | 'COMBO') || 'DRINK',
        size: item.size || 'M',
        sugarLevel: item.sugarLevel,
        iceLevel: item.iceLevel,
        spicyLevel: item.spicyLevel,
        dippingSauce: item.dippingSauce,
        portionSize: item.portionSize,
        unitPrice: item.unitPrice,
        quantity: item.quantity,
        totalPrice: item.totalPrice,
        isCustomDIY: item.isCustomDIY,
        customNotes: item.customNotes,
        toppings: (item.toppings || []).map((t) => ({
          toppingId: t.toppingId || 0,
          name: t.toppingName,
          price: t.price,
          quantity: t.quantity,
        })),
      });
      if (ok) addedCount++;
    }
    if (addedCount > 0) {
      this.router.navigate(['/cart']);
    }
  }

  openCancelModal(order: OrderResponse) {
    this.cancellingOrder.set(order);
    this.cancelError.set(null);
  }

  async handleConfirmCancel() {
    const target = this.cancellingOrder();
    if (!target) return;
    this.cancelLoading.set(true);
    this.cancelError.set(null);

    const finalReason =
      this.cancelReason === 'Khác'
        ? this.customReason.trim() || 'Khách hàng đổi ý'
        : this.cancelReason;

    try {
      await this.api.cancelOrder(target.id, finalReason);
      this.cancellingOrder.set(null);
      await this.loadOrders();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Không thể hủy đơn hàng.';
      this.cancelError.set(msg);
    } finally {
      this.cancelLoading.set(false);
    }
  }

  handleOpenChat(order: OrderResponse) {
    this.chatOrder.set(order);
    this.chatMessages.set([
      {
        sender: 'manager',
        text: `Chào ${order.customerName || 'bạn'}, bộ phận Quản lý MilkyVerse tiếp nhận phản hồi cho đơn hàng #${order.orderCode}. ${
          order.status === 'Cancelled'
            ? `Đơn hàng này hiện ở trạng thái ĐÃ HỦY. Lý do: "${order.cancelReason || 'Theo yêu cầu hoặc hết nguyên liệu'}". Bạn có cần cửa hàng hỗ trợ thêm điều gì không ạ?`
            : 'Bạn cần hỗ trợ điều chỉnh hay giải đáp thông tin gì về đơn hàng này ạ?'
        }`,
        time: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
  }

  handleSendChat(e: Event) {
    e.preventDefault();
    if (!this.inputMsg.trim()) return;

    const userText = this.inputMsg.trim();
    const nowTime = new Date().toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
    });

    this.chatMessages.update((prev) => [
      ...prev,
      { sender: 'customer', text: userText, time: nowTime },
    ]);
    this.inputMsg = '';

    setTimeout(() => {
      this.chatMessages.update((prev) => [
        ...prev,
        {
          sender: 'manager',
          text: `Quản lý MilkyVerse đã ghi nhận: "${userText}". Chúng tôi xin lỗi vì sự bất tiện này. Cửa hàng gửi tặng bạn mã giảm giá #MK2095F54 (giảm 25.000đ) cho lần đặt tiếp theo!`,
          time: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    }, 1000);
  }
}
