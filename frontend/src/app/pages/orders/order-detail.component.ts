import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import confetti from 'canvas-confetti';
import { LucideAngularModule } from 'lucide-angular';
import { Subscription } from 'rxjs';
import { OrderDetailResponse, OrderResponse, SePayQrResponse } from '../../models';
import { ApiService } from '../../services/api.service';
import { CartService } from '../../services/cart.service';
import { getDistinctOrderItemImage } from '../../utils/order-image';
import {
  getOrderStatusMeta,
  getPaymentStatusMeta,
  isCodPayment,
} from '../../utils/order-status';

interface TimelineStep {
  key: string;
  label: string;
  icon: string;
}

@Component({
  selector: 'app-order-detail',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, LucideAngularModule],
  templateUrl: './order-detail.component.html',
})
export class OrderDetailComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private api = inject(ApiService);
  private cart = inject(CartService);

  readonly cancelReasons = [
    'Đặt nhầm món / muốn đổi món khác',
    'Thay đổi địa chỉ nhận hàng hoặc SĐT',
    'Đổi ý không muốn mua nữa',
    'Thời gian giao hàng lâu hơn dự kiến',
    'Khác',
  ];

  order = signal<OrderResponse | null>(null);
  sePaySession = signal<SePayQrResponse | null>(null);
  remainingPaymentSecs = signal<number>(0);
  loading = signal(true);
  error = signal<string | null>(null);
  copiedField = signal<string | null>(null);
  confirmingSePay = signal(false);
  sePayCheckMsg = signal<string | null>(null);

  // Cancel order modal state
  showCancelModal = signal(false);
  cancelReason = 'Đặt nhầm món / muốn đổi món khác';
  customReason = '';
  cancelLoading = signal(false);

  // Chat with Manager modal state
  showChatModal = signal(false);
  chatMessages = signal<{ sender: 'customer' | 'manager'; text: string; time: string }[]>([]);
  chatInput = '';

  private routeSub: Subscription | null = null;
  private countdownTimer: ReturnType<typeof setInterval> | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;

  readonly isCod = computed(() => isCodPayment(this.order()?.paymentMethod));
  readonly statusMeta = computed(() => getOrderStatusMeta(this.order()?.status));
  readonly paymentMeta = computed(() =>
    getPaymentStatusMeta(this.order()?.paymentStatus, this.order()?.paymentMethod)
  );
  readonly isCancelled = computed(() => this.order()?.status === 'Cancelled');
  readonly isDeliveryFailed = computed(() => this.order()?.status === 'DeliveryFailed');
  readonly isRejected = computed(() => this.order()?.status === 'Rejected');
  readonly isException = computed(
    () => this.isCancelled() || this.isDeliveryFailed() || this.isRejected()
  );
  readonly isDelivering = computed(() => this.order()?.status === 'Delivering');
  readonly isDelivered = computed(() => {
    const s = this.order()?.status;
    return s === 'Delivered' || s === 'Completed';
  });

  readonly canCancelNow = computed(() => {
    const o = this.order();
    if (!o) return false;
    return o.canCancel ?? ['Pending', 'PendingConfirmation', 'Confirmed'].includes(o.status);
  });

  readonly timelineSteps = computed<TimelineStep[]>(() => [
    { key: 'Created', label: '1. Đặt hàng thành công', icon: 'clock' },
    { key: 'Confirmed', label: '2. Cửa hàng xác nhận đơn', icon: 'check-circle-2' },
    { key: 'Preparing', label: '3. Đang chuẩn bị đồ uống', icon: 'coffee' },
    { key: 'ReadyForPickup', label: '4. Đơn đã sẵn sàng giao', icon: 'package' },
    { key: 'Delivering', label: '5. Shipper đang giao hàng', icon: 'truck' },
    { key: 'Delivered', label: '6. Giao hàng thành công', icon: 'check' },
    {
      key: 'PaymentDone',
      label: this.isCod()
        ? '7. Thanh toán COD thành công'
        : '7. Thanh toán online thành công',
      icon: 'banknote',
    },
  ]);

  readonly currentStepIndex = computed(() => {
    const o = this.order();
    if (!o) return 0;
    if (this.isDelivered() && this.paymentMeta().isPaid) return 6;
    if (this.isDelivered()) return 5;
    if (o.status === 'Delivering') return 4;
    if (o.status === 'ReadyForPickup') return 3;
    if (o.status === 'Preparing') return 2;
    if (o.status === 'Confirmed') return 1;
    return 0;
  });

  readonly lastUpdatedAt = computed(() => {
    const o = this.order();
    if (!o) return '';
    if (o.updatedAt) return o.updatedAt;
    if (o.statusHistories && o.statusHistories.length > 0) {
      return o.statusHistories[o.statusHistories.length - 1].createdAt;
    }
    return o.createdAt;
  });

  ngOnInit() {
    this.routeSub = this.route.paramMap.subscribe((params) => {
      const idStr = params.get('id');
      if (idStr) {
        this.fetchOrderAndPayment(parseInt(idStr, 10));
      }
    });
  }

  ngOnDestroy() {
    this.routeSub?.unsubscribe();
    this.stopTimers();
  }

  private stopTimers() {
    if (this.countdownTimer) {
      clearInterval(this.countdownTimer);
      this.countdownTimer = null;
    }
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private setupTimers() {
    this.stopTimers();
    const ord = this.order();
    if (!ord) return;

    // Countdown strictly for ONLINE payment methods (SEPAY), NEVER for COD
    if (
      !isCodPayment(ord.paymentMethod) &&
      ord.paymentStatus !== 'Paid' &&
      ord.paymentStatus !== 'Success' &&
      ord.status !== 'Cancelled'
    ) {
      this.countdownTimer = setInterval(() => {
        this.remainingPaymentSecs.update((prev) => (prev <= 1 ? 0 : prev - 1));
      }, 1000);
    }

    // Live order tracking polling while active
    const isTerminal = ['Completed', 'Delivered', 'Cancelled', 'Rejected'].includes(ord.status);
    if (isTerminal) return;

    const intervalMs =
      ord.paymentMethod === 'SEPAY' && ord.paymentStatus !== 'Paid' ? 2000 : 5000;

    this.pollTimer = setInterval(async () => {
      const current = this.order();
      if (!current) return;
      try {
        if (
          current.paymentMethod === 'SEPAY' &&
          current.paymentStatus !== 'Paid' &&
          current.paymentStatus !== 'Success'
        ) {
          try {
            await this.api.getSePayStatus(current.id);
          } catch {
            // fallback to order fetch
          }
        }
        const latestOrder = await this.api.getOrderById(current.id);
        const wasPaid =
          current.paymentStatus === 'Paid' || current.paymentStatus === 'Success';
        this.order.set(latestOrder);

        if (
          latestOrder.paymentMethod === 'SEPAY' &&
          (latestOrder.paymentStatus === 'Paid' ||
            latestOrder.paymentStatus === 'Success' ||
            latestOrder.status === 'Confirmed') &&
          !wasPaid
        ) {
          this.sePaySession.set(null);
          confetti({
            particleCount: 150,
            spread: 80,
            origin: { y: 0.6 },
            colors: ['#2563EB', '#4E7D55', '#6F4E37', '#C5A059'],
          });
          this.setupTimers();
        } else if (
          ['Completed', 'Delivered', 'Cancelled', 'Rejected'].includes(latestOrder.status)
        ) {
          this.stopTimers();
        }
      } catch {
        // network retry
      }
    }, intervalMs);
  }

  private async fetchOrderAndPayment(orderIdNum: number) {
    this.loading.set(true);
    this.error.set(null);
    this.stopTimers();
    try {
      const data = await this.api.getOrderById(orderIdNum);
      this.order.set(data);
      if (data.paymentMethod !== 'COD') {
        this.remainingPaymentSecs.set(data.remainingPaymentSeconds ?? 0);
      }

      if (
        data.paymentMethod === 'SEPAY' &&
        data.paymentStatus !== 'Paid' &&
        data.status !== 'Cancelled'
      ) {
        const accountNumber = '00000107071';
        const bank = 'TPBank';
        const accountName = 'HA BAO TRAN';
        const description = `MILKY ${data.orderCode}`;
        const qrUrl = `https://qr.sepay.vn/img?acc=${encodeURIComponent(accountNumber)}&bank=${encodeURIComponent(bank)}&amount=${Math.round(data.totalAmount)}&des=${encodeURIComponent(description)}&template=compact`;

        let qr: SePayQrResponse = {
          orderId: data.id,
          orderCode: data.orderCode,
          amount: data.totalAmount,
          description,
          bank,
          accountNumber,
          accountName,
          qrUrl,
          paymentStatus: data.paymentStatus,
          expiredSeconds: data.remainingPaymentSeconds ?? 900,
        };

        try {
          const apiQr = await this.api.getSePayQr(orderIdNum);
          if (apiQr) qr = apiQr;
        } catch {
          // fallback
        }
        this.sePaySession.set(qr);
        this.remainingPaymentSecs.set(qr.expiredSeconds ?? 900);
      } else {
        this.sePaySession.set(null);
      }

      this.setupTimers();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Không tìm thấy đơn hàng.';
      this.error.set(msg);
    } finally {
      this.loading.set(false);
    }
  }

  isStepPassed(idx: number): boolean {
    const cur = this.currentStepIndex();
    return idx < cur || (idx === cur && (idx === 6 || this.isDelivered()));
  }

  isStepCurrent(idx: number): boolean {
    return idx === this.currentStepIndex() && !this.isStepPassed(idx);
  }

  isStepCompleted(idx: number): boolean {
    return this.isStepPassed(idx) || (idx === 6 && this.paymentMeta().isPaid);
  }

  getHistoryStatusMeta(status?: string) {
    return getOrderStatusMeta(status);
  }

  getItemImage(item: OrderDetailResponse, idx: number): string {
    return getDistinctOrderItemImage(item, idx);
  }

  getItemToppingsText(item: OrderDetailResponse): string {
    return (item.toppings || []).map((t) => `${t.toppingName} (x${t.quantity})`).join(', ');
  }

  onImageError(event: Event) {
    const img = event.target as HTMLImageElement | null;
    if (img) {
      img.src = '/images/menu/ca-vien-chien-thap-cam-met-lon.jpg';
    }
  }

  formatTime(secs: number): string {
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

  handleCopy(text: string, field: string) {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text);
    }
    this.copiedField.set(field);
    setTimeout(() => this.copiedField.set(null), 2000);
  }

  async handleConfirmSePay() {
    const ord = this.order();
    if (!ord || this.confirmingSePay()) return;
    this.confirmingSePay.set(true);
    this.sePayCheckMsg.set(null);
    try {
      await this.api.confirmSePayPayment(ord.id);
      const latestOrder = await this.api.getOrderById(ord.id);
      this.order.set(latestOrder);
      if (latestOrder.paymentStatus === 'Paid' || latestOrder.paymentStatus === 'Success') {
        this.sePaySession.set(null);
        confetti({
          particleCount: 150,
          spread: 80,
          origin: { y: 0.6 },
          colors: ['#2563EB', '#4E7D55', '#6F4E37', '#C5A059'],
        });
        this.setupTimers();
      }
    } catch (err: unknown) {
      this.sePayCheckMsg.set(
        err instanceof Error
          ? err.message
          : 'Chưa xác nhận được giao dịch. Vui lòng thử lại sau vài giây.'
      );
    } finally {
      this.confirmingSePay.set(false);
    }
  }

  handleReorder() {
    const ord = this.order();
    if (!ord || !ord.items || ord.items.length === 0) return;
    let addedCount = 0;
    for (const item of ord.items) {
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

  async handleConfirmCancel() {
    const ord = this.order();
    if (!ord) return;
    this.cancelLoading.set(true);
    const finalReason =
      this.cancelReason === 'Khác'
        ? this.customReason.trim() || 'Khách hàng đổi ý'
        : this.cancelReason;
    try {
      const updated = await this.api.cancelOrder(ord.id, finalReason);
      this.order.set(updated);
      this.showCancelModal.set(false);
      this.stopTimers();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Hủy đơn thất bại');
    } finally {
      this.cancelLoading.set(false);
    }
  }

  openChatModal() {
    const ord = this.order();
    if (!ord) return;
    this.showChatModal.set(true);
    if (this.chatMessages().length === 0) {
      this.chatMessages.set([
        {
          sender: 'manager',
          text: `Chào ${ord.customerName || 'bạn'}, bộ phận Quản lý MilkyVerse đang hỗ trợ đơn #${ord.orderCode}. ${
            this.isCancelled()
              ? `Đơn hàng này hiện ở trạng thái ĐÃ HỦY. Lý do: "${ord.cancelReason || 'Theo yêu cầu'}".`
              : 'Bạn có câu hỏi hoặc cần điều chỉnh gì cho đơn này không ạ?'
          }`,
          time: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    }
  }

  handleSendChat(e: Event) {
    e.preventDefault();
    const ord = this.order();
    if (!this.chatInput.trim() || !ord) return;
    const text = this.chatInput.trim();
    const time = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    this.chatMessages.update((prev) => [...prev, { sender: 'customer', text, time }]);
    this.chatInput = '';

    setTimeout(() => {
      this.chatMessages.update((prev) => [
        ...prev,
        {
          sender: 'manager',
          text: `Quản lý MilkyVerse: Cảm ơn bạn đã phản hồi về đơn #${ord.orderCode}. Bộ phận chăm sóc khách hàng đã tiếp nhận xử lý và sẽ phản hồi qua số điện thoại ${ord.customerPhone} trong ít phút!`,
          time: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    }, 1000);
  }
}
