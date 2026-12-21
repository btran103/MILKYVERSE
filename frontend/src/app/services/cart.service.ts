import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs/operators';
import { CartItem } from '../models';
import { AuthService } from './auth.service';

@Injectable({ providedIn: 'root' })
export class CartService {
  private auth = inject(AuthService);
  private router = inject(Router);

  readonly items = signal<CartItem[]>([]);
  readonly showAuthModal = signal<boolean>(false);
  readonly authModalMsg = signal<string | undefined>(undefined);

  private isLoaded = false;

  readonly cartStorageKey = computed(() => {
    const u = this.auth.user();
    return u ? `milky_cart_user_${u.id}` : 'milky_cart_guest';
  });

  readonly cartCount = computed(() =>
    this.items().reduce((acc, i) => acc + i.quantity, 0)
  );

  readonly subtotal = computed(() =>
    this.items().reduce((acc, i) => acc + i.totalPrice, 0)
  );

  constructor() {
    this.router.events
      .pipe(filter((e) => e instanceof NavigationEnd))
      .subscribe(() => {
        this.showAuthModal.set(false);
      });

    // Reload cart whenever user / storage key changes
    effect(() => {
      const key = this.cartStorageKey();
      const user = this.auth.user();
      if (typeof window === 'undefined') return;

      localStorage.removeItem('milky_cart');
      localStorage.removeItem('milky_cart_guest');

      // Chưa đăng nhập -> giỏ hàng luôn trống (không hiển thị đơn hàng của khách chưa đăng nhập)
      if (!user) {
        this.items.set([]);
        this.isLoaded = true;
        return;
      }

      if (user.role !== 'Customer' && user.role !== 'Staff') {
        this.items.set([]);
        localStorage.removeItem(key);
        this.isLoaded = true;
        return;
      }

      try {
        const saved = localStorage.getItem(key);
        this.items.set(saved ? JSON.parse(saved) : []);
      } catch {
        this.items.set([]);
      }
      this.isLoaded = true;
    });

    // Persist cart whenever items change
    effect(() => {
      const currentItems = this.items();
      const key = this.cartStorageKey();
      const user = this.auth.user();
      if (!this.isLoaded || typeof window === 'undefined') return;

      if (!user) {
        localStorage.removeItem('milky_cart_guest');
        return;
      }

      if (currentItems.length > 0) {
        localStorage.setItem(key, JSON.stringify(currentItems));
      } else {
        localStorage.removeItem(key);
      }
    });
  }

  openAuthModal(msg?: string) {
    this.authModalMsg.set(msg);
    this.showAuthModal.set(true);
  }

  closeAuthModal() {
    this.showAuthModal.set(false);
  }

  private getSignature(i: Omit<CartItem, 'id'> | CartItem): string {
    return `${i.productId || 'diy'}-${i.itemType || 'DRINK'}-${i.size || ''}-${i.sugarLevel || ''}-${i.iceLevel || ''}-${i.spicyLevel || ''}-${i.dippingSauce || ''}-${i.portionSize || ''}-${(i.toppings || [])
      .map((t) => `${t.toppingId}:${t.quantity}`)
      .sort()
      .join(',')}-${i.customNotes || ''}`;
  }

  addItem(item: Omit<CartItem, 'id'>, _allowGuestForAgent = false): boolean {
    const user = this.auth.user();
    if (!user) {
      this.openAuthModal(
        'Bạn cần đăng nhập hoặc đăng ký tài khoản để thêm đồ uống vào giỏ hàng!'
      );
      return false;
    }

    if (
      user &&
      user.role !== 'Customer' &&
      user.role !== 'Staff' &&
      user.role !== 'Admin' &&
      user.role !== 'Manager'
    ) {
      alert(
        `Tài khoản vai trò ${user.role} không có quyền đặt món. Chỉ tài khoản Khách Hàng và Nhân Viên mới có thể đặt món.`
      );
      return false;
    }

    const signature = this.getSignature(item);

    this.items.update((prev) => {
      const existingIndex = prev.findIndex((i) => this.getSignature(i) === signature);
      if (existingIndex > -1) {
        const next = [...prev];
        const existing = next[existingIndex];
        const newQty = existing.quantity + item.quantity;
        next[existingIndex] = {
          ...existing,
          quantity: newQty,
          totalPrice: existing.unitPrice * newQty,
        };
        return next;
      } else {
        const newItem: CartItem = {
          ...item,
          id: 'item_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
        };
        return [...prev, newItem];
      }
    });

    return true;
  }

  removeItem(id: string) {
    this.items.update((prev) => prev.filter((i) => i.id !== id));
  }

  updateQuantity(id: string, delta: number) {
    this.items.update((prev) =>
      prev
        .map((i) => {
          if (i.id === id) {
            const nextQty = i.quantity + delta;
            if (nextQty <= 0) return null;
            return {
              ...i,
              quantity: nextQty,
              totalPrice: i.unitPrice * nextQty,
            };
          }
          return i;
        })
        .filter(Boolean) as CartItem[]
    );
  }

  clearCart() {
    this.items.set([]);
    if (typeof window !== 'undefined') {
      localStorage.removeItem(this.cartStorageKey());
      localStorage.removeItem('milky_cart');
      localStorage.removeItem('milky_cart_guest');
    }
  }

  syncCartFromAgent(agentCart: CartItem[]) {
    if (!this.auth.user()) {
      this.items.set([]);
      return;
    }
    const normalized: CartItem[] = (agentCart || []).map((c, idx) => ({
      ...c,
      id: c.id || `item_agent_${Date.now()}_${idx}`,
      itemType: (c.itemType as 'DRINK' | 'FOOD' | 'COMBO') || 'DRINK',
      size: c.size || 'M',
      unitPrice: Number(c.unitPrice) || 0,
      quantity: Number(c.quantity) || 1,
      totalPrice:
        Number(c.totalPrice) || (Number(c.unitPrice) || 0) * (Number(c.quantity) || 1),
      isCustomDIY: Boolean(c.isCustomDIY),
      toppings: (c.toppings || []).map((t) => ({
        toppingId: Number(t.toppingId) || 1,
        name: t.name || 'Topping',
        price: Number(t.price) || 0,
        quantity: Number(t.quantity) || 1,
      })),
    }));
    this.items.set(normalized);
  }
}
