import { Component, ElementRef, OnDestroy, OnInit, ViewChild, effect, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { AuthService } from '../../services/auth.service';
import { CartService } from '../../services/cart.service';
import { ApiService } from '../../services/api.service';
import { Product } from '../../models';
import { LoyaltyTierInfo, TIERS, getLoyaltyOverview } from '../../utils/loyalty';
import {
  SavedAddress,
  deleteAddress,
  getSavedAddresses,
  saveAddress,
  setDefaultAddress,
} from '../../utils/addresses';
import { getFavoriteIds, subscribeFavorites, toggleFavorite } from '../../utils/favorites';

const PRESET_AVATARS = [
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?w=150&auto=format&fit=crop&q=80',
];

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, LucideAngularModule],
  templateUrl: './profile.component.html',
})
export class ProfileComponent implements OnInit, OnDestroy {
  private router = inject(Router);
  readonly auth = inject(AuthService);
  private cart = inject(CartService);
  private api = inject(ApiService);

  @ViewChild('fileInput') fileInputRef?: ElementRef<HTMLInputElement>;

  readonly presetAvatars = PRESET_AVATARS;
  readonly addressLabels: Array<'Nhà riêng' | 'Văn phòng' | 'Trường học' | 'Khác'> = [
    'Nhà riêng',
    'Văn phòng',
    'Trường học',
    'Khác',
  ];

  // Basic Profile Form State
  fullName = '';
  phoneNumber = '';
  address = '';
  avatarUrl = '';
  password = '';
  confirmPassword = '';

  saving = false;
  msg: { text: string; error?: boolean } | null = null;

  // Loyalty Points & Tier
  loyalty: {
    points: number;
    currentTier: LoyaltyTierInfo;
    progress: number;
    pointsToNext: number;
  } | null = null;

  // Multiple Addresses
  addresses: SavedAddress[] = [];
  showAddAddressModal = false;
  newLabel: 'Nhà riêng' | 'Văn phòng' | 'Trường học' | 'Khác' = 'Nhà riêng';
  newRecipientName = '';
  newRecipientPhone = '';
  newAddressDetail = '';
  newIsDefault = false;

  // Favorites
  favProducts: Product[] = [];
  loadingFavs = false;

  private unsubFavs?: () => void;

  constructor() {
    effect(() => {
      const isLoading = this.auth.isLoading();
      const user = this.auth.user();

      if (!isLoading && !user) {
        this.router.navigate(['/auth/login'], { queryParams: { redirect: '/profile' } });
      } else if (user) {
        this.fullName = user.fullName || '';
        this.phoneNumber = user.phoneNumber || '';
        this.address = user.address || '';
        this.avatarUrl = user.avatarUrl || '';
        this.loyalty = getLoyaltyOverview(user.id);
        this.addresses = getSavedAddresses(
          user.id,
          user.address,
          user.fullName,
          user.phoneNumber
        );
        this.loadFavorites();
      }
    });
  }

  ngOnInit(): void {
    this.loadFavorites();
    this.unsubFavs = subscribeFavorites(
      () => {
        this.loadFavorites();
      },
      () => this.auth.user()?.id
    );
  }

  ngOnDestroy(): void {
    this.unsubFavs?.();
  }

  get currentTier(): LoyaltyTierInfo {
    return this.loyalty?.currentTier || TIERS.BRONZE;
  }

  get vipCardNumber(): string {
    const u = this.auth.user();
    const id = u?.id ?? 0;
    return `MV-VIP-${(id * 8831).toString().padStart(8, '0')}`;
  }

  get nextTierMessage(): string {
    const tier = this.currentTier;
    if (!tier.nextTierPoints) {
      return 'Bạn đã đạt danh hiệu Hội viên Kim Cương cao cấp nhất!';
    }
    const nextName =
      tier.tier === 'BRONZE' ? 'Bạc' : tier.tier === 'SILVER' ? 'Vàng' : 'Kim Cương';
    return `Còn ${this.loyalty?.pointsToNext || 0} điểm nữa để thăng hạng ${nextName}`;
  }

  get avatarInitial(): string {
    return this.fullName ? this.fullName.charAt(0).toUpperCase() : 'M';
  }

  get avatarUrlInputValue(): string {
    return this.avatarUrl.startsWith('data:') ? '' : this.avatarUrl;
  }

  onAvatarUrlInput(val: string): void {
    this.avatarUrl = val;
  }

  triggerFileInput(): void {
    this.fileInputRef?.nativeElement?.click();
  }

  handleUploadFromComputer(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      this.msg = {
        text: 'Vui lòng chọn tệp hình ảnh hợp lệ (.jpg, .png, .webp...).',
        error: true,
      };
      return;
    }

    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new window.Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const size = 256;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const minSide = Math.min(img.width, img.height);
          const sx = (img.width - minSide) / 2;
          const sy = (img.height - minSide) / 2;
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
          const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.85);
          this.avatarUrl = compressedDataUrl;
          this.msg = {
            text: `Đã gắn ảnh "${file.name}" từ máy tính! Bấm "Lưu Thay Đổi Hồ Sơ" bên dưới để lưu lại.`,
            error: false,
          };
        }
      };
      img.src = ev.target?.result as string;
    };
    reader.readAsDataURL(file);
    input.value = '';
  }

  async loadFavorites(): Promise<void> {
    const ids = getFavoriteIds(this.auth.user()?.id);
    if (ids.length === 0) {
      this.favProducts = [];
      return;
    }
    this.loadingFavs = true;
    try {
      const allProds = await this.api.getProducts();
      this.favProducts = (allProds || []).filter((p) => ids.includes(p.Id ?? p.id));
    } catch (e) {
      console.error('Lỗi khi tải món yêu thích:', e);
    } finally {
      this.loadingFavs = false;
    }
  }

  async handleSubmit(): Promise<void> {
    this.msg = null;

    if (this.password && this.password !== this.confirmPassword) {
      this.msg = { text: 'Mật khẩu xác nhận không khớp.', error: true };
      return;
    }

    this.saving = true;
    const res = await this.auth.updateProfile({
      fullName: this.fullName.trim(),
      phoneNumber: this.phoneNumber.trim(),
      address: this.address.trim(),
      avatarUrl: this.avatarUrl.trim() || undefined,
      password: this.password ? this.password : undefined,
    });
    this.saving = false;

    if (res.success) {
      this.msg = {
        text: 'Cập nhật thông tin cá nhân & Avatar thành công!',
        error: false,
      };
      this.password = '';
      this.confirmPassword = '';
    } else {
      this.msg = { text: res.message || 'Cập nhật thất bại.', error: true };
    }
  }

  openAddAddressModal(): void {
    const user = this.auth.user();
    this.newRecipientName = user?.fullName || '';
    this.newRecipientPhone = user?.phoneNumber || '';
    this.showAddAddressModal = true;
  }

  handleAddNewAddress(): void {
    const user = this.auth.user();
    if (!user || !this.newAddressDetail.trim()) return;

    this.addresses = saveAddress(user.id, {
      label: this.newLabel,
      recipientName: this.newRecipientName.trim() || user.fullName || 'Khách Hàng',
      phoneNumber: this.newRecipientPhone.trim() || user.phoneNumber || '0908888777',
      addressDetail: this.newAddressDetail.trim(),
      isDefault: this.newIsDefault,
    });

    this.showAddAddressModal = false;
    this.newAddressDetail = '';
    this.newIsDefault = false;
  }

  handleDeleteAddress(id: string): void {
    const user = this.auth.user();
    if (!user) return;
    this.addresses = deleteAddress(user.id, id);
  }

  handleSetDefaultAddress(id: string): void {
    const user = this.auth.user();
    if (!user) return;
    const updated = setDefaultAddress(user.id, id);
    this.addresses = updated;
    const chosen = updated.find((a) => a.id === id);
    if (chosen) {
      this.address = chosen.addressDetail;
    }
  }

  handleQuickAddFav(product: Product): void {
    const id = this.getProdId(product);
    const name = this.getProdName(product);
    const price = this.getProdPrice(product);
    const img = this.getProdImg(product);
    const type = product.ProductType ?? product.productType ?? 'DRINK';

    const ok = this.cart.addItem({
      productId: id,
      name,
      imageUrl: img,
      itemType: type,
      size: type === 'DRINK' ? 'M' : 'Standard',
      sugarLevel: type === 'DRINK' ? '50%' : undefined,
      iceLevel: type === 'DRINK' ? '70%' : undefined,
      spicyLevel:
        type === 'FOOD'
          ? product.spicyLevel
            ? `Cấp ${product.spicyLevel}`
            : 'Không cay'
          : undefined,
      dippingSauce: product.defaultSauce || (type === 'FOOD' ? 'Tương ớt' : undefined),
      portionSize: product.portionDescription || 'Phần tiêu chuẩn',
      unitPrice: price,
      quantity: 1,
      totalPrice: price,
      isCustomDIY: false,
      toppings: [],
    });

    if (ok) {
      this.router.navigate(['/cart']);
    }
  }

  handleRemoveFav(id: number): void {
    const user = this.auth.user();
    if (!user) return;
    toggleFavorite(id, user.id);
  }

  getProdId(p: Product): number {
    return p.Id ?? p.id;
  }

  getProdName(p: Product): string {
    return p.Name ?? p.name;
  }

  getProdPrice(p: Product): number {
    return p.BasePrice ?? p.basePrice ?? 0;
  }

  getProdImg(p: Product): string {
    return p.ImageUrl ?? p.imageUrl ?? '';
  }

  getProdSlug(p: Product): string {
    return p.Slug ?? p.slug;
  }

  formatPrice(price: number): string {
    return (price || 0).toLocaleString('vi-VN') + 'đ';
  }
}
