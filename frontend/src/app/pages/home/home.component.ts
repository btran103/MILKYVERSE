import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { CartService } from '../../services/cart.service';
import { Category, Product } from '../../models';
import { HeroSectionComponent } from '../../components/home/hero-section.component';
import { SignatureSectionComponent } from '../../components/home/signature-section.component';
import { ReviewSectionComponent } from '../../components/home/review-section.component';
import { CategorySectionComponent } from '../../components/home/category-section.component';
import { PromoBannerComponent } from '../../components/home/promo-banner.component';
import {
  ProductDetailModalComponent,
  ProductQuickOrderEvent,
} from '../../components/home/product-detail-modal.component';
import { CommentItem, INITIAL_COMMENTS } from '../../components/home/types';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [
    CommonModule,
    HeroSectionComponent,
    SignatureSectionComponent,
    ReviewSectionComponent,
    CategorySectionComponent,
    PromoBannerComponent,
    ProductDetailModalComponent,
  ],
  templateUrl: './home.component.html',
})
export class HomeComponent implements OnInit {
  private router = inject(Router);
  private api = inject(ApiService);
  readonly auth = inject(AuthService);
  private cart = inject(CartService);
  private cdr = inject(ChangeDetectorRef);

  categories: Category[] = [];
  signatureProducts: Product[] = [];
  loading = true;
  addedId: number | null = null;

  // Modal Detail & Review State
  selectedProduct: Product | null = null;
  comments: CommentItem[] = [...INITIAL_COMMENTS];
  newCommentText = '';
  newCommentRating = 5;

  // Dish-specific review state
  dishReviewText = '';
  dishReviewRating = 5;
  dishReviewVerdict = 'Rất ngon / Chuẩn vị';
  dishReviewSuccess = false;

  ngOnInit(): void {
    this.fetchData();
  }

  private async fetchData(): Promise<void> {
    try {
      const [catData, prodData, reviewData] = await Promise.all([
        this.api.getCategories().catch(() => []),
        this.api.getProducts().catch(() => []),
        this.api.getRecentReviews().catch(() => []),
      ]);
      const catList = Array.isArray(catData) ? catData : [];
      const prodList = Array.isArray(prodData) ? prodData : [];
      this.categories = catList;

      if (Array.isArray(reviewData) && reviewData.length > 0) {
        this.comments = reviewData.map((r) => ({
          id: r.id,
          userName: r.userName || 'Khách Hàng',
          avatarUrl: r.userAvatar,
          rating: r.rating || 5,
          date: new Date(r.createdAt).toLocaleDateString('vi-VN'),
          content: `${r.verdict ? `[${r.verdict}] ` : ''}${r.comment}`,
          productId: r.productId,
        }));
      }

      // 5 Món Signature mỗi ngày bất kì (Ưu tiên BestSeller hoặc lấy đúng 5 món đầu tiên/đặc sắc)
      const best = prodList.filter((p) => p && Boolean(p.isBestSeller));
      this.signatureProducts = best.length >= 5 ? best.slice(0, 5) : prodList.slice(0, 5);
    } catch (err) {
      console.error('Lỗi khi tải dữ liệu trang chủ:', err);
      this.categories = [];
      this.signatureProducts = [];
    } finally {
      this.loading = false;
      this.cdr.markForCheck();
    }
  }

  handleSelectProduct(product: Product): void {
    this.selectedProduct = product;
  }

  handleCloseModal(): void {
    this.selectedProduct = null;
  }

  handleQuickAdd(input: Product | ProductQuickOrderEvent): void {
    if (!input) return;
    const isPayload = 'product' in input;
    const product = isPayload ? input.product : input;
    const sugarLevel = isPayload ? input.sugarLevel : '50%';
    const iceLevel = isPayload ? input.iceLevel : '70%';
    if (!product) return;
    const prodId = product.Id ?? product.id;
    const prodName = product.Name ?? product.name ?? 'Trà sữa MilkyVerse';
    const prodPrice = product.BasePrice ?? product.basePrice ?? 0;
    const prodImage = product.ImageUrl ?? product.imageUrl ?? '/logo.png';
    const type = product.ProductType ?? product.productType ?? 'DRINK';

    const success = this.cart.addItem({
      productId: prodId,
      name: prodName,
      imageUrl: prodImage,
      itemType: type,
      size: type === 'DRINK' ? 'M' : 'Standard',
      sugarLevel: type === 'DRINK' ? sugarLevel : undefined,
      iceLevel: type === 'DRINK' ? iceLevel : undefined,
      spicyLevel: type === 'FOOD' && product.spicyLevel ? `Cấp ${product.spicyLevel}` : undefined,
      unitPrice: prodPrice,
      quantity: 1,
      totalPrice: prodPrice,
      isCustomDIY: false,
      toppings: [],
    });

    if (success) {
      this.addedId = prodId;
      setTimeout(() => {
        if (this.addedId === prodId) {
          this.addedId = null;
        }
      }, 1500);
    }
  }

  handleQuickBuyNow(input: Product | ProductQuickOrderEvent): void {
    if (!input) return;
    const isPayload = 'product' in input;
    const product = isPayload ? input.product : input;
    const sugarLevel = isPayload ? input.sugarLevel : '50%';
    const iceLevel = isPayload ? input.iceLevel : '70%';
    if (!product) return;
    const prodId = product.Id ?? product.id;
    const prodName = product.Name ?? product.name ?? 'Trà sữa MilkyVerse';
    const prodPrice = product.BasePrice ?? product.basePrice ?? 0;
    const prodImage = product.ImageUrl ?? product.imageUrl ?? '/logo.png';
    const type = product.ProductType ?? product.productType ?? 'DRINK';

    const success = this.cart.addItem({
      productId: prodId,
      name: prodName,
      imageUrl: prodImage,
      itemType: type,
      size: type === 'DRINK' ? 'M' : 'Standard',
      sugarLevel: type === 'DRINK' ? sugarLevel : undefined,
      iceLevel: type === 'DRINK' ? iceLevel : undefined,
      spicyLevel: type === 'FOOD' && product.spicyLevel ? `Cấp ${product.spicyLevel}` : undefined,
      unitPrice: prodPrice,
      quantity: 1,
      totalPrice: prodPrice,
      isCustomDIY: false,
      toppings: [],
    });

    if (success) {
      this.router.navigate(['/checkout']);
    }
  }

  handleAddReview(): void {
    const user = this.auth.user();
    if (!user) {
      this.cart.openAuthModal('Vui lòng đăng nhập tài khoản để gửi bình luận & đánh giá!');
      return;
    }
    if (!this.newCommentText.trim()) return;

    const newRev: CommentItem = {
      id: Date.now(),
      userName: user.fullName || 'Khách Hàng MilkyVerse',
      avatarUrl:
        user.avatarUrl ||
        'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150&auto=format&fit=crop&q=80',
      rating: this.newCommentRating,
      date: 'Vừa xong',
      content: this.newCommentText.trim(),
      productId: this.selectedProduct
        ? (this.selectedProduct.Id ?? this.selectedProduct.id)
        : undefined,
    };

    this.comments = [newRev, ...this.comments];
    this.newCommentText = '';
  }

  handleDishReviewSubmit(): void {
    const user = this.auth.user();
    if (!user) {
      this.cart.openAuthModal('Vui lòng đăng nhập để bình luận cho món này!');
      return;
    }
    if (!this.dishReviewText.trim()) return;

    const newDishRev: CommentItem = {
      id: Date.now(),
      userName: user.fullName || 'Khách Hàng MilkyVerse',
      avatarUrl:
        user.avatarUrl ||
        'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150&auto=format&fit=crop&q=80',
      rating: this.dishReviewRating,
      date: 'Vừa xong',
      content: `${this.dishReviewVerdict ? `[${this.dishReviewVerdict}] ` : ''}${this.dishReviewText.trim()}`,
      productId: this.selectedProduct
        ? (this.selectedProduct.Id ?? this.selectedProduct.id)
        : undefined,
    };

    this.comments = [newDishRev, ...this.comments];
    this.dishReviewText = '';
    this.dishReviewSuccess = true;
    setTimeout(() => {
      this.dishReviewSuccess = false;
    }, 3000);
  }
}
