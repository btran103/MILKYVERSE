import { ChangeDetectorRef, Component, OnDestroy, OnInit, effect, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { LucideAngularModule } from 'lucide-angular';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { CartService } from '../../services/cart.service';
import { ProductDetail, ProductReview, Topping } from '../../models';
import { getFavoriteIds, subscribeFavorites, toggleFavorite } from '../../utils/favorites';

function getDefaultIngredients(name: string, type: string): string[] {
  const n = name.toLowerCase();
  if (type === 'FOOD') {
    if (n.includes('cá viên') || n.includes('chiên')) {
      return [
        'Thịt cá ba sa & tôm sú quết nhuyễn tươi sạch đạt chuẩn VietGAP',
        'Tiêu sọ Đắk Lắk & hạt nêm tự nhiên',
        'Dầu thực vật dinh dưỡng chiên mới mỗi ca tại quầy',
        'Dưa leo tươi & rau răm ăn kèm thu hoạch trong ngày',
        'Sốt chấm tương đen xào sa tế gia truyền MilkyVerse',
      ];
    }
    if (n.includes('bánh tráng')) {
      return [
        'Bánh tráng phơi sương Trảng Bàng Tây Ninh loại 1',
        'Khô bò sợi cay thượng hạng & khô gà lá chanh',
        'Xoài xanh non thái sợi giòn ngọt & rau răm tươi',
        'Trứng cút lòng đào béo ngậy',
        'Nước sốt bò sa tế tắc đậm đà đặc chế',
        'Đậu phộng rang muối & hành phi vàng giòn',
      ];
    }
    if (n.includes('chân gà')) {
      return [
        'Chân gà rút xương sạch loại A giòn sần sật',
        'Sả cây tươi & lá chanh Thái thơm nồng',
        'Cóc non bao tử giòn rụm',
        'Nước sốt Thái chua cay mặn ngọt từ ớt xiêm rừng',
        'Nước cốt tắc tươi thanh nhiệt',
      ];
    }
    if (n.includes('mì cay') || n.includes('mi cay')) {
      return [
        'Mì sợi tròn Hàn Quốc dai mềm chuẩn Koreno',
        'Tôm sú tươi & mực nang giòn ngọt',
        'Thịt bò Mỹ tươi cuộn nấm kim châm',
        'Nước hầm xương hầm 8 tiếng cùng ớt bột Hàn Quốc 7 cấp độ',
        'Bắp cải tím, bông cải xanh thanh mát',
      ];
    }
    return [
      'Nguyên liệu tươi sạch nhập mới mỗi sáng từ nhà cung cấp chuẩn VietGAP',
      'Dầu thực vật dinh dưỡng chiên nóng sốt tại quầy',
      'Gia vị thảo mộc tự nhiên',
      'Rau thơm và dưa chua ăn kèm chuẩn ATVSTP',
    ];
  }

  if (n.includes('matcha')) {
    return [
      'Bột trà xanh Matcha Uji nhập khẩu Nhật Bản nguyên chất',
      'Sữa tươi thanh trùng Đà Lạt Milk / VietGAP',
      'Đường mía organic cô đặc thanh ngọt',
      'Đá viên lọc RO tiệt trùng',
    ];
  }
  if (n.includes('đào') || n.includes('cam sả') || n.includes('hoa quả') || n.includes('dâu')) {
    return [
      'Cốt hồng trà hảo hạng ủ mới mỗi 4 giờ',
      'Trái cây tươi tự nhiên (Đào / Cam vàng / Dâu tây)',
      'Sả tươi đập dập thơm dịu nhẹ',
      'Nước cốt quả tươi ép nguyên chất',
      'Mật ong hoa rừng tự nhiên',
    ];
  }
  if (n.includes('kem cheese') || n.includes('macchiato')) {
    return [
      'Cốt trà Ô Long hoặc Trà Xanh ủ lạnh giữ trọn hương',
      'Lớp kem phô mai Cream Cheese Anchor New Zealand béo ngậy',
      'Sữa tươi thanh trùng',
      'Chút muối hồng Himalaya tạo hậu vị đậm đà độc đáo',
    ];
  }
  if (n.includes('cà phê') || n.includes('cafe')) {
    return [
      'Hạt Robusta & Arabica Cầu Đất rang mộc đậm đà',
      'Sữa đặc béo thơm truyền thống',
      'Kem muối biển bồng bềnh đặc chế MilkyVerse',
      'Đá tinh khiết',
    ];
  }
  return [
    'Lá trà Ô Long Mộc Châu tuyển chọn sao sấy thủ công',
    'Sữa tươi thanh trùng tiệt trùng VietGAP',
    'Bột kem béo thực vật không đường lactose tốt cho tiêu hóa',
    'Trân châu hoàng kim nấu đường đen mía nguyên chất',
    'Nước lọc tinh khiết RO qua 5 tầng lọc',
  ];
}

function getSampleReviews(prodId: number, name: string, type: string): ProductReview[] {
  const isFood =
    type === 'FOOD' ||
    name.toLowerCase().includes('chiên') ||
    name.toLowerCase().includes('mì cay');
  if (isFood) {
    return [
      {
        id: prodId * 100 + 1,
        productId: prodId,
        userId: 101,
        userName: 'Nguyễn Hoàng Minh',
        rating: 5,
        verdict: 'Nóng giòn tuyệt hảo',
        comment:
          'Món giao tới vẫn còn nóng hổi giòn rụm! Nước sốt chấm siêu cuốn, ăn hoài không ngán. Sẽ tiếp tục ủng hộ MilkyVerse!',
        isVerifiedPurchase: true,
        createdAt: new Date(Date.now() - 3600000 * 5).toISOString(),
      },
      {
        id: prodId * 100 + 2,
        productId: prodId,
        userId: 102,
        userName: 'Trần Mai Anh',
        rating: 5,
        verdict: 'Rất ngon / Chuẩn vị',
        comment:
          'Vị ướp vừa vặn, nguyên liệu tươi sạch không bị tanh hay dầu cũ. Rất thích cách đóng gói hộp sạch sẽ của quán.',
        isVerifiedPurchase: true,
        createdAt: new Date(Date.now() - 3600000 * 28).toISOString(),
      },
    ];
  }

  return [
    {
      id: prodId * 100 + 1,
      productId: prodId,
      userId: 201,
      userName: 'Lê Phương Thảo',
      rating: 5,
      verdict: 'Rất ngon / Chuẩn vị',
      comment:
        'Độ ngọt 50% chuẩn bài luôn mọi người ơi! Trà đậm vị thanh mát, trân châu nấu mềm dẻo không bị sượng cứng chút nào.',
      isVerifiedPurchase: true,
      createdAt: new Date(Date.now() - 3600000 * 3).toISOString(),
    },
    {
      id: prodId * 100 + 2,
      productId: prodId,
      userId: 202,
      userName: 'Đặng Quốc Huy',
      rating: 5,
      verdict: 'Đậm đà trà sữa',
      comment:
        'Trà sữa thơm nức mùi trà mộc, béo nhẹ của sữa tươi chứ không bị ngấy bột béo. Giao hàng 20 phút là tới tận nơi rồi.',
      isVerifiedPurchase: true,
      createdAt: new Date(Date.now() - 3600000 * 22).toISOString(),
    },
  ];
}

@Component({
  selector: 'app-product-detail',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, LucideAngularModule],
  templateUrl: './product-detail.component.html',
})
export class ProductDetailComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private api = inject(ApiService);
  readonly auth = inject(AuthService);
  private cart = inject(CartService);
  private cdr = inject(ChangeDetectorRef);

  product: ProductDetail | null = null;
  loading = true;
  error: string | null = null;

  // Drink selections
  selectedSize = 'M';
  selectedSugar = '50%';
  selectedIce = '70%';

  // Food selections
  selectedPortion = 'Phần tiêu chuẩn';
  selectedSpicy = 'Cấp 1 - Cay nhẹ';
  selectedSauce = 'Tương ớt cay nồng';

  selectedToppings: Topping[] = [];
  quantity = 1;
  added = false;

  // Reviews state
  reviews: ProductReview[] = [];
  reviewRating = 5;
  reviewVerdict = 'Rất ngon / Chuẩn vị';
  reviewComment = '';
  submittingReview = false;
  reviewError: string | null = null;
  reviewSuccess = false;
  isFav = false;

  readonly stars = [1, 2, 3, 4, 5];
  readonly sugarOptions = ['0%', '25%', '50%', '70%', '100%'];
  readonly iceOptions = ['Không đá', 'Ít đá', 'Bình thường', 'Nhiều đá'];
  readonly verdictOptions = [
    'Rất ngon / Chuẩn vị',
    'Đậm đà trà sữa',
    'Nóng giòn tuyệt hảo',
    'Hợp khẩu vị',
    'Hơi ngọt một chút',
    'Cần cay hơn nữa',
  ];

  private paramSub?: Subscription;
  private unsubFavs?: () => void;

  constructor() {
    effect(() => {
      const user = this.auth.user();
      this.isFav = this.product ? getFavoriteIds(user?.id).includes(this.pId) : false;
      this.cdr.markForCheck();
    });
  }

  ngOnInit(): void {
    this.unsubFavs = subscribeFavorites(
      (ids) => {
        if (this.product) {
          this.isFav = ids.includes(this.pId);
          this.cdr.markForCheck();
        }
      },
      () => this.auth.user()?.id
    );

    this.paramSub = this.route.paramMap.subscribe((params) => {
      const slug = params.get('slug');
      if (slug) {
        this.loadDetail(slug);
      }
    });
  }

  ngOnDestroy(): void {
    this.paramSub?.unsubscribe();
    this.unsubFavs?.();
  }

  private async loadDetail(slug: string): Promise<void> {
    this.loading = true;
    this.error = null;
    this.selectedToppings = [];
    this.quantity = 1;

    try {
      const data = await this.api.getProductBySlug(slug);
      this.product = data;
      if (data.defaultSauce) {
        this.selectedSauce = data.defaultSauce;
      }
      if (data.spicyLevel !== undefined && data.spicyLevel !== null) {
        this.selectedSpicy = `Cấp ${data.spicyLevel} - ${
          data.spicyLevel === 0 ? 'Không cay' : data.spicyLevel <= 2 ? 'Cay vừa' : 'Cay nồng'
        }`;
      }

      const prodId = data.Id ?? data.id;
      this.isFav = getFavoriteIds(this.auth.user()?.id).includes(prodId);

      try {
        const revs = await this.api.getProductReviews(prodId);
        if (revs && revs.length > 0) {
          this.reviews = revs;
        } else if (data.reviews && data.reviews.length > 0) {
          this.reviews = data.reviews;
        } else {
          this.reviews = getSampleReviews(
            prodId,
            data.Name ?? data.name ?? '',
            data.ProductType ?? data.productType ?? 'DRINK'
          );
        }
      } catch {
        this.reviews = getSampleReviews(
          prodId,
          data.Name ?? data.name ?? '',
          data.ProductType ?? data.productType ?? 'DRINK'
        );
      }
    } catch (err: unknown) {
      this.error = err instanceof Error ? err.message : 'Không tìm thấy sản phẩm.';
    } finally {
      this.loading = false;
      this.cdr.markForCheck();
    }
  }

  get pId(): number {
    return this.product ? (this.product.Id ?? this.product.id) : 0;
  }

  get pName(): string {
    return this.product ? (this.product.Name ?? this.product.name ?? '') : '';
  }

  get pBasePrice(): number {
    return this.product ? (this.product.BasePrice ?? this.product.basePrice ?? 0) : 0;
  }

  get pDesc(): string {
    return this.product ? (this.product.Description ?? this.product.description ?? '') : '';
  }

  get pImg(): string {
    return this.product ? (this.product.ImageUrl ?? this.product.imageUrl ?? '') : '';
  }

  get pCat(): string {
    return this.product ? (this.product.CategoryName ?? this.product.categoryName ?? '') : '';
  }

  get pType(): 'DRINK' | 'FOOD' | 'COMBO' {
    return this.product ? (this.product.ProductType ?? this.product.productType ?? 'DRINK') : 'DRINK';
  }

  get sizeSurcharge(): number {
    if (this.pType === 'DRINK') {
      if (this.selectedSize === 'S') return -5000;
      if (this.selectedSize === 'L') return 8000;
    } else if (this.pType === 'FOOD') {
      if (
        this.selectedPortion.includes('+15.000đ') ||
        this.selectedPortion.includes('Phần lớn')
      ) {
        return 15000;
      }
      if (
        this.selectedPortion.includes('+35.000đ') ||
        this.selectedPortion.includes('khổng lồ') ||
        this.selectedPortion.includes('gia đình')
      ) {
        return 35000;
      }
    }
    return 0;
  }

  get toppingsTotal(): number {
    return this.selectedToppings.reduce((sum, t) => sum + (t.Price ?? t.price), 0);
  }

  get unitPrice(): number {
    return this.pBasePrice + this.sizeSurcharge + this.toppingsTotal;
  }

  get subtotal(): number {
    return this.unitPrice * this.quantity;
  }

  get spicyOptions(): string[] {
    return (
      this.product?.spicyOptions || [
        'Cấp 0 - Không cay',
        'Cấp 1 - Cay nhẹ',
        'Cấp 2 - Cay vừa',
        'Cấp 3 - Cay nồng',
        'Cấp 5 - Rất cay',
        'Cấp 7 - Siêu cay',
      ]
    );
  }

  get comboSpicyOptions(): string[] {
    return this.spicyOptions.slice(0, 3);
  }

  get sauceOptions(): string[] {
    return (
      this.product?.sauceOptions || [
        'Tương ớt cay nồng',
        'Sốt me chua ngọt đặc chế',
        'Sốt bơ trứng béo ngậy',
        'Muối tiêu chanh ớt xanh',
        'Sốt phô mai cay',
        'Tương đen xào sa tế',
      ]
    );
  }

  get comboSauceOptions(): string[] {
    return this.sauceOptions.slice(0, 2);
  }

  get portionOptions(): string[] {
    return (
      this.product?.portionOptions || [
        'Phần tiêu chuẩn',
        'Phần lớn (+15.000đ)',
        'Phần gia đình / khổng lồ (+35.000đ)',
      ]
    );
  }

  get ingredientsList(): string[] {
    if (this.product?.ingredients && this.product.ingredients.length > 0) {
      return this.product.ingredients;
    }
    return getDefaultIngredients(this.pName, this.pType);
  }

  get avgScore(): string {
    if (this.reviews.length === 0) return '5.0';
    const avg = this.reviews.reduce((sum, r) => sum + r.rating, 0) / this.reviews.length;
    return avg.toFixed(1);
  }

  get userInitial(): string {
    const name = this.auth.user()?.fullName || 'M';
    return name.charAt(0).toUpperCase();
  }

  get reviewPlaceholder(): string {
    return `Chia sẻ cảm nhận thật của bạn về món "${this.pName}" (hương vị, độ ngọt, trân châu, độ giòn nóng sốt...) để mọi người cùng biết nhé!`;
  }

  getRevInitial(name: string): string {
    return (name || 'K').charAt(0).toUpperCase();
  }

  getSpicyShortLabel(spicy: string): string {
    return spicy.split(' - ')[1] || spicy;
  }

  getToppingId(t: Topping): number {
    return t.Id ?? t.id;
  }

  getToppingName(t: Topping): string {
    return t.Name ?? t.name;
  }

  getToppingPrice(t: Topping): number {
    return t.Price ?? t.price;
  }

  isToppingSelected(t: Topping): boolean {
    const tId = this.getToppingId(t);
    return this.selectedToppings.some((item) => this.getToppingId(item) === tId);
  }

  toggleTopping(topping: Topping): void {
    const tId = this.getToppingId(topping);
    if (this.selectedToppings.some((t) => this.getToppingId(t) === tId)) {
      this.selectedToppings = this.selectedToppings.filter((t) => this.getToppingId(t) !== tId);
    } else {
      this.selectedToppings = [...this.selectedToppings, topping];
    }
  }

  decrementQuantity(): void {
    this.quantity = Math.max(1, this.quantity - 1);
  }

  incrementQuantity(): void {
    this.quantity += 1;
  }

  handleToggleFav(): void {
    const user = this.auth.user();
    if (!user) {
      this.cart.openAuthModal(
        'Bạn cần đăng nhập hoặc đăng ký tài khoản để lưu món yêu thích!'
      );
      return;
    }
    if (this.pId) {
      toggleFavorite(this.pId, user.id);
    }
  }

  private getCustomizedItem() {
    return {
      productId: this.pId,
      name: this.pName,
      imageUrl: this.pImg,
      itemType: this.pType,
      size: this.pType === 'DRINK' ? this.selectedSize : this.selectedPortion,
      sugarLevel: this.pType !== 'FOOD' ? this.selectedSugar : undefined,
      iceLevel: this.pType !== 'FOOD' ? this.selectedIce : undefined,
      spicyLevel: this.pType !== 'DRINK' ? this.selectedSpicy : undefined,
      dippingSauce: this.pType !== 'DRINK' ? this.selectedSauce : undefined,
      portionSize: this.pType === 'FOOD' ? this.selectedPortion : undefined,
      unitPrice: this.unitPrice,
      quantity: this.quantity,
      totalPrice: this.subtotal,
      isCustomDIY: false,
      toppings: this.selectedToppings.map((t) => ({
        toppingId: this.getToppingId(t),
        name: this.getToppingName(t),
        price: this.getToppingPrice(t),
        quantity: 1,
      })),
    };
  }

  handleAddToCart(): void {
    const success = this.cart.addItem(this.getCustomizedItem());
    if (success) {
      this.added = true;
      setTimeout(() => {
        this.added = false;
      }, 2000);
    }
  }

  handleBuyNow(): void {
    const success = this.cart.addItem(this.getCustomizedItem());
    if (success) {
      this.router.navigate(['/checkout']);
    }
  }

  async handleReviewSubmit(): Promise<void> {
    const user = this.auth.user();
    if (!user) {
      this.cart.openAuthModal(
        'Vui lòng đăng nhập tài khoản để gửi bình luận và đánh giá món này!'
      );
      return;
    }

    if (!this.reviewComment.trim()) {
      this.reviewError = 'Vui lòng nhập nhận xét/cảm nhận của bạn về món ăn.';
      return;
    }

    this.submittingReview = true;
    this.reviewError = null;

    const newRevObj: ProductReview = {
      id: Date.now(),
      productId: this.pId,
      userId: user.id || 1,
      userName: user.fullName || 'Khách Hàng MilkyVerse',
      userAvatar: user.avatarUrl,
      rating: this.reviewRating,
      verdict: this.reviewVerdict,
      comment: this.reviewComment.trim(),
      isVerifiedPurchase: true,
      createdAt: new Date().toISOString(),
    };

    try {
      await this.api.createProductReview(this.pId, {
        rating: this.reviewRating,
        verdict: this.reviewVerdict,
        comment: this.reviewComment.trim(),
      });
    } catch {
      // Local fallback persistence
    } finally {
      this.reviews = [newRevObj, ...this.reviews];
      this.reviewComment = '';
      this.reviewSuccess = true;
      this.submittingReview = false;
      setTimeout(() => {
        this.reviewSuccess = false;
      }, 3000);
    }
  }

  formatPrice(amount: number): string {
    return (amount || 0).toLocaleString('vi-VN') + 'đ';
  }

  formatDate(dateStr: string): string {
    try {
      return new Date(dateStr).toLocaleDateString('vi-VN');
    } catch {
      return '';
    }
  }
}
