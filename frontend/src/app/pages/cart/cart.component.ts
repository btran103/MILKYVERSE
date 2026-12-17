import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { CartItem } from '../../models';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { CartService } from '../../services/cart.service';

@Component({
  selector: 'app-cart',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, LucideAngularModule],
  templateUrl: './cart.component.html',
})
export class CartComponent {
  private router = inject(Router);
  private api = inject(ApiService);
  readonly cart = inject(CartService);
  readonly auth = inject(AuthService);

  promoCode = '';
  discountAmount = signal(0);
  promoMessage = signal<{ text: string; success: boolean } | null>(null);
  applyingPromo = signal(false);

  readonly shippingFee = computed(() => {
    const sub = this.cart.subtotal();
    const disc = this.discountAmount();
    return sub >= 200000 || disc >= sub ? 0 : 15000;
  });

  readonly finalTotal = computed(() => {
    return Math.max(0, this.cart.subtotal() - this.discountAmount() + this.shippingFee());
  });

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

  readonly freeShipRemaining = computed(() => Math.max(0, 200000 - this.cart.subtotal()));

  formatVnd(amount: number): string {
    return (amount || 0).toLocaleString('vi-VN') + 'đ';
  }

  getToppingNames(item: CartItem): string {
    return (item.toppings || []).map((t) => t.name).join(', ');
  }

  onPromoInput(val: string) {
    this.promoCode = (val || '').toUpperCase();
  }

  async handleApplyPromo(e: Event) {
    e.preventDefault();
    if (!this.promoCode.trim()) return;

    this.applyingPromo.set(true);
    this.promoMessage.set(null);

    try {
      const res = await this.api.validatePromo(
        this.promoCode.trim().toUpperCase(),
        this.cart.subtotal()
      );
      if (res.isValid) {
        this.discountAmount.set(res.discountAmount);
        this.promoMessage.set({ text: res.message, success: true });
      } else {
        this.discountAmount.set(0);
        this.promoMessage.set({ text: res.message, success: false });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Mã ưu đãi không hợp lệ.';
      this.discountAmount.set(0);
      this.promoMessage.set({ text: msg, success: false });
    } finally {
      this.applyingPromo.set(false);
    }
  }

  handleProceedToCheckout() {
    const user = this.auth.user();
    if (!user) {
      this.cart.openAuthModal(
        'Vui lòng đăng nhập hoặc đăng ký tài khoản để tiến hành đặt hàng!'
      );
      return;
    }

    if (user.role !== 'Customer' && user.role !== 'Staff') {
      alert(
        `Tài khoản vai trò ${user.role} không có quyền đặt món. Chỉ tài khoản Khách Hàng và Nhân Viên mới được phép đặt món.`
      );
      return;
    }

    if (this.discountAmount() > 0 && this.promoCode) {
      sessionStorage.setItem('milky_promo_code', this.promoCode.toUpperCase());
    } else {
      sessionStorage.removeItem('milky_promo_code');
    }
    this.router.navigate(['/checkout']);
  }
}
