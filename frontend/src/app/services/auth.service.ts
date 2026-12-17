import { Injectable, computed, inject, signal } from '@angular/core';
import { User, UserRole } from '../models';
import { ApiService } from './api.service';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private api = inject(ApiService);
  private authVersion = 0;

  readonly user = signal<User | null>(null);
  readonly token = signal<string | null>(null);
  readonly isLoading = signal<boolean>(true);

  readonly isAdmin = computed(() => this.user()?.role === 'Admin');
  readonly isManager = computed(() => {
    const r = this.user()?.role;
    return r === 'Manager' || r === 'Admin';
  });
  readonly isStaff = computed(() => {
    const r = this.user()?.role;
    return r === 'Staff' || r === 'Manager' || r === 'Admin';
  });
  readonly isWarehouse = computed(() => {
    const r = this.user()?.role;
    return r === 'WarehouseStaff' || r === 'Manager' || r === 'Admin';
  });
  readonly isDelivery = computed(() => {
    const r = this.user()?.role;
    return r === 'DeliveryStaff' || r === 'Manager' || r === 'Admin';
  });
  readonly canOrder = computed(() => {
    const u = this.user();
    return !u || u.role === 'Customer' || u.role === 'Staff';
  });

  constructor() {
    this.initFromStorage();
  }

  private initFromStorage() {
    if (typeof window === 'undefined') {
      this.isLoading.set(false);
      return;
    }

    const versionAtMount = this.authVersion;
    const savedToken = localStorage.getItem('milky_token');
    const savedUser = localStorage.getItem('milky_user');

    if (savedToken && savedUser) {
      try {
        this.token.set(savedToken);
        this.user.set(JSON.parse(savedUser));
        this.api
          .getProfile()
          .then((profile) => {
            if (this.authVersion !== versionAtMount) return;
            this.user.set(profile);
            localStorage.setItem('milky_user', JSON.stringify(profile));
          })
          .catch(() => {
            if (this.authVersion !== versionAtMount) return;
            this.logout();
          })
          .finally(() => {
            if (this.authVersion === versionAtMount) {
              this.isLoading.set(false);
            }
          });
      } catch {
        this.logout();
      }
    } else {
      this.isLoading.set(false);
    }
  }

  logout() {
    this.authVersion += 1;
    this.token.set(null);
    this.user.set(null);
    this.isLoading.set(false);
    if (typeof window !== 'undefined') {
      localStorage.removeItem('milky_token');
      localStorage.removeItem('milky_user');
      localStorage.removeItem('milky_cart');
      localStorage.removeItem('milky_cart_guest');
    }
  }

  async login(
    email: string,
    pass: string
  ): Promise<{ success: boolean; role?: UserRole; message?: string }> {
    try {
      const res = await this.api.login({ email, password: pass });
      this.authVersion += 1;
      this.token.set(res.token);
      const userObj: User = {
        id: res.userId,
        fullName: res.fullName,
        email: res.email,
        role: res.role as UserRole,
        phoneNumber: res.phoneNumber,
        address: res.address,
        avatarUrl: res.avatarUrl,
        createdAt: new Date().toISOString(),
      };
      this.user.set(userObj);
      this.isLoading.set(false);
      localStorage.setItem('milky_token', res.token);
      localStorage.setItem('milky_user', JSON.stringify(userObj));
      return { success: true, role: res.role as UserRole };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Đăng nhập thất bại.';
      return { success: false, message: msg };
    }
  }

  async register(payload: {
    fullName: string;
    email: string;
    password: string;
    verificationCode?: string;
    phoneNumber?: string;
    address?: string;
  }): Promise<{ success: boolean; message?: string }> {
    try {
      const res = await this.api.register(payload);
      this.authVersion += 1;
      this.token.set(res.token);
      const userObj: User = {
        id: res.userId,
        fullName: res.fullName,
        email: res.email,
        role: res.role as UserRole,
        phoneNumber: res.phoneNumber,
        address: res.address,
        avatarUrl: res.avatarUrl,
        createdAt: new Date().toISOString(),
      };
      this.user.set(userObj);
      this.isLoading.set(false);
      localStorage.setItem('milky_token', res.token);
      localStorage.setItem('milky_user', JSON.stringify(userObj));
      return { success: true };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Đăng ký thất bại.';
      return { success: false, message: msg };
    }
  }

  async updateProfile(payload: {
    fullName: string;
    phoneNumber: string;
    address: string;
    avatarUrl?: string;
    password?: string;
  }): Promise<{ success: boolean; message?: string }> {
    try {
      const updatedUser = await this.api.updateProfile(payload);
      this.user.set(updatedUser);
      localStorage.setItem('milky_user', JSON.stringify(updatedUser));
      return { success: true };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Cập nhật hồ sơ thất bại.';
      return { success: false, message: msg };
    }
  }
}
