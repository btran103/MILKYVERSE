import { CommonModule } from '@angular/common';
import { Component, OnDestroy, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import confetti from 'canvas-confetti';
import { LucideAngularModule } from 'lucide-angular';
import { CartItem, OrderResponse, SePayQrResponse } from '../../models';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { CartService } from '../../services/cart.service';
import { SavedAddress, getSavedAddresses } from '../../utils/addresses';
import { getLoyaltyOverview, saveLoyaltyPoints } from '../../utils/loyalty';

@Component({
  selector: 'app-checkout',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, LucideAngularModule],
  templateUrl: './checkout.component.html',
})
export class CheckoutComponent implements OnDestroy {
  private router = inject(Router);
  private api = inject(ApiService);
  readonly cart = inject(CartService);
  readonly auth = inject(AuthService);

  name = '';
  phone = '';
  address = '';
  note = '';
  paymentMethod = signal<'SEPAY' | 'COD'>('SEPAY');
  promoCode = '';
  discountAmount = signal(0);
  promoMsg = signal<{ text: string; error?: boolean } | null>(null);

  // Saved Addresses & Loyalty
  savedAddresses = signal<SavedAddress[]>([]);
  selectedAddrId = signal<string | null>(null);
  loyaltyPoints = signal<number>(0);
  usePoints = signal<boolean>(false);

  loading = signal(false);
  errorMessage = signal<string | null>(null);

  // SePay Payment Modal State
  showQrModal = signal(false);
  createdOrder = signal<OrderResponse | null>(null);
  sePaySession = signal<SePayQrResponse | null>(null);
  qrCountdown = signal(900);
  modalSuccess = signal(false);
  copiedContent = signal(false);
  confirmingSePay = signal(false);
  sePayCheckMsg = signal<string | null>(null);

  private initializedUserId: number | null = null;
  private countdownTimer: ReturnType<typeof setInterval> | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private redirectTimeout: ReturnType<typeof setTimeout> | null = null;

  readonly isRestrictedRole = computed(() => {
    const u = this.auth.user();
    return !!u && u.role !== 'Customer' && u.role !== 'Staff';
  });

  readonly workRoute = computed(() => {
    const role = this.auth.user()?.role;
    if (role === 'DeliveryStaff') return '/delivery';
    if (role === 'WarehouseStaff') return '/warehouse';
    return '/admin';
  });

  readonly maxPointsCanUse = computed(() => {
    const pts = this.loyaltyPoints();
    const afterPromo = Math.max(0, this.cart.subtotal() - this.discountAmount());
    return Math.min(pts, Math.floor(afterPromo / 1000));
  });

  readonly pointsDiscount = computed(() =>
    this.usePoints() ? this.maxPointsCanUse() * 1000 : 0
  );

  readonly shippingFee = computed(() => {
    const sub = this.cart.subtotal();
    return sub >= 200000 || this.discountAmount() + this.pointsDiscount() >= sub ? 0 : 15000;
  });

  readonly finalTotal = computed(() =>
    Math.max(
      0,
      this.cart.subtotal() - this.discountAmount() - this.pointsDiscount() + this.shippingFee()
    )
  );

  readonly formattedCountdown = computed(() => {
    const secs = this.qrCountdown();
    const m = Math.floor(secs / 60)
      .toString()
      .padStart(2, '0');
    const s = (secs % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  });

  constructor() {
    effect(() => {
      const isLoading = this.auth.isLoading();
      const user = this.auth.user();

      if (isLoading) return;

      if (!user) {
        this.router.navigate(['/auth/login'], { queryParams: { redirect: '/checkout' } });
        return;
      }

      if (this.initializedUserId === user.id) return;
      this.initializedUserId = user.id;

      const addrs = getSavedAddresses(user.id, user.address, user.fullName, user.phoneNumber);
      this.savedAddresses.set(addrs);
      const def = addrs.find((a) => a.isDefault) || addrs[0];
      if (def) {
        this.selectedAddrId.set(def.id);
        this.name = def.recipientName;
        this.phone = def.phoneNumber;
        this.address = def.addressDetail;
      } else {
        if (!this.name) this.name = user.fullName || '';
        if (!this.phone) this.phone = user.phoneNumber || '';
        if (!this.address) this.address = user.address || '';
      }

      const loy = getLoyaltyOverview(user.id);
      this.loyaltyPoints.set(loy.points);

      if (typeof window !== 'undefined') {
        const savedPromo = sessionStorage.getItem('milky_promo_code');
        if (savedPromo) {
          this.promoCode = savedPromo;
          this.handleApplyPromoCode(savedPromo);
        }
      }
    });
  }

  ngOnDestroy() {
    this.stopQrTimers();
    if (this.redirectTimeout) {
      clearTimeout(this.redirectTimeout);
      this.redirectTimeout = null;
    }
  }

  private stopQrTimers() {
    if (this.countdownTimer) {
      clearInterval(this.countdownTimer);
      this.countdownTimer = null;
    }
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private startQrTimers(orderId: number) {
    this.stopQrTimers();

    this.countdownTimer = setInterval(() => {
      this.qrCountdown.update((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    let stopped = false;
    this.pollTimer = setInterval(async () => {
      if (stopped || this.modalSuccess() || !this.showQrModal()) return;
      try {
        const sepay = await this.api.getSePayStatus(orderId);
        const payStatus = (sepay.paymentStatus || '').toLowerCase();
        if (payStatus === 'paid' || payStatus === 'success') {
          stopped = true;
          this.handlePaymentConfirmed(orderId);
          return;
        }
      } catch {
        try {
          const ord = await this.api.getOrderById(orderId);
          const payStatus = (ord.paymentStatus || '').toLowerCase();
          if (payStatus === 'paid' || payStatus === 'success' || ord.status === 'Confirmed') {
            stopped = true;
            this.handlePaymentConfirmed(orderId);
          }
        } catch {
          // ignore network retry
        }
      }
    }, 2000);
  }

  formatVnd(amount: number): string {
    return (amount || 0).toLocaleString('vi-VN') + 'đ';
  }

  getToppingNames(item: CartItem): string {
    return (item.toppings || []).map((t) => t.name).join(', ');
  }

  selectSavedAddress(a: SavedAddress) {
    this.selectedAddrId.set(a.id);
    this.name = a.recipientName;
    this.phone = a.phoneNumber;
    this.address = a.addressDetail;
  }

  onPromoInput(val: string) {
    this.promoCode = (val || '').toUpperCase();
  }

  toggleUsePoints(checked: boolean) {
    this.usePoints.set(checked);
  }

  async handleApplyPromoCode(codeToApply: string) {
    if (!codeToApply.trim()) return;
    try {
      const res = await this.api.validatePromo(
        codeToApply.trim().toUpperCase(),
        this.cart.subtotal()
      );
      if (res.isValid) {
        this.discountAmount.set(res.discountAmount);
        this.promoCode = codeToApply.trim().toUpperCase();
        this.promoMsg.set({ text: res.message });
      } else {
        this.discountAmount.set(0);
        this.promoMsg.set({ text: res.message || 'Mã không hợp lệ', error: true });
      }
    } catch {
      this.discountAmount.set(0);
      this.promoMsg.set({ text: 'Lỗi kiểm tra mã giảm giá', error: true });
    }
  }

  private handlePaymentConfirmed(orderId: number) {
    this.stopQrTimers();
    this.modalSuccess.set(true);
    this.sePayCheckMsg.set(null);
    this.cart.clearCart();
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem('milky_promo_code');
    }
    confetti({
      particleCount: 160,
      spread: 90,
      origin: { y: 0.6 },
      colors: ['#2563EB', '#059669', '#6F4E37', '#F7D6D0'],
    });
    this.redirectTimeout = setTimeout(() => {
      this.showQrModal.set(false);
      this.router.navigate(['/orders/payment-success'], { queryParams: { orderId } });
    }, 1500);
  }

  async handleConfirmSePayClick() {
    const ord = this.createdOrder();
    if (!ord || this.confirmingSePay() || this.modalSuccess()) return;
    this.confirmingSePay.set(true);
    this.sePayCheckMsg.set(null);
    try {
      const res = await this.api.confirmSePayPayment(ord.id);
      const status = (res.paymentStatus || '').toLowerCase();
      if (status === 'paid' || status === 'success') {
        this.handlePaymentConfirmed(ord.id);
      } else {
        this.sePayCheckMsg.set(
          'Chưa nhận được tín hiệu chuyển khoản. Vui lòng đợi vài giây rồi thử lại.'
        );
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

  copyTransferContent(text: string) {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text);
    }
    this.copiedContent.set(true);
    setTimeout(() => this.copiedContent.set(false), 2000);
  }

  closeQrModal() {
    this.stopQrTimers();
    this.showQrModal.set(false);
  }

  async handleSubmitOrder(e: Event) {
    e.preventDefault();
    this.errorMessage.set(null);

    const user = this.auth.user();
    if (user && user.role !== 'Customer' && user.role !== 'Staff') {
      this.errorMessage.set(
        `Tài khoản vai trò ${user.role} không có quyền đặt món. Chỉ Khách Hàng và Nhân Viên mới được phép đặt món.`
      );
      return;
    }

    if (!this.name.trim() || !this.phone.trim() || !this.address.trim()) {
      this.errorMessage.set(
        'Vui lòng điền đầy đủ họ tên, số điện thoại và địa chỉ nhận hàng.'
      );
      return;
    }

    this.loading.set(true);

    try {
      const orderPayload = {
        customerName: this.name.trim(),
        customerPhone: this.phone.trim(),
        shippingAddress: this.address.trim(),
        note: this.note.trim(),
        paymentMethod: this.paymentMethod(),
        promotionCode: this.promoCode || undefined,
        items: this.cart.items().map((item) => ({
          productId: item.productId,
          productName: item.name,
          itemType: item.itemType || 'DRINK',
          size: item.size || 'Standard',
          sugarLevel: item.sugarLevel || '100%',
          iceLevel: item.iceLevel || '100%',
          spicyLevel: item.spicyLevel || 'Không cay',
          dippingSauce: item.dippingSauce || 'Tương ớt',
          portionSize: item.portionSize || 'Tiêu chuẩn',
          quantity: item.quantity,
          isCustomDIY: item.isCustomDIY,
          customNotes: item.customNotes,
          toppings: (item.toppings || []).map((t) => ({
            toppingId: t.toppingId,
            quantity: t.quantity,
          })),
        })),
      };

      const orderRes = await this.api.createOrder(orderPayload);

      if (user) {
        const ptsUsed = this.usePoints() ? this.maxPointsCanUse() : 0;
        const ptsEarned = Math.floor(this.cart.subtotal() / 10000);
        saveLoyaltyPoints(user.id, Math.max(0, this.loyaltyPoints() - ptsUsed + ptsEarned));
      }

      if (this.paymentMethod() === 'SEPAY') {
        const accountNumber = '00000107071';
        const bank = 'TPBank';
        const accountName = 'HA BAO TRAN';
        const description = `MILKY ${orderRes.orderCode}`;
        const qrUrl = `https://qr.sepay.vn/img?acc=${encodeURIComponent(accountNumber)}&bank=${encodeURIComponent(bank)}&amount=${Math.round(orderRes.totalAmount)}&des=${encodeURIComponent(description)}&template=compact`;

        let session: SePayQrResponse = {
          orderId: orderRes.id,
          orderCode: orderRes.orderCode,
          amount: orderRes.totalAmount,
          description,
          bank,
          accountNumber,
          accountName,
          qrUrl,
          paymentStatus: 'Pending',
          expiredSeconds: 900,
        };

        try {
          const apiSession = await this.api.getSePayQr(orderRes.id);
          if (apiSession) session = apiSession;
        } catch (err) {
          console.warn('Lấy QR từ backend thất bại, dùng fallback trực tiếp:', err);
        }

        this.createdOrder.set(orderRes);
        this.sePaySession.set(session);
        this.qrCountdown.set(session.expiredSeconds || 900);
        this.modalSuccess.set(false);
        this.showQrModal.set(true);
        this.startQrTimers(orderRes.id);
        return;
      }

      // COD payment
      confetti({
        particleCount: 120,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#6F4E37', '#F7D6D0', '#C5A059', '#4E7D55'],
      });
      this.cart.clearCart();
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem('milky_promo_code');
      }
      this.router.navigate(['/orders', orderRes.id]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Đã xảy ra lỗi khi tạo đơn hàng.';
      this.errorMessage.set(msg);
    } finally {
      this.loading.set(false);
    }
  }
}
