import { ChangeDetectorRef, Component, OnDestroy, OnInit, effect, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { LucideAngularModule } from 'lucide-angular';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { CartService } from '../../services/cart.service';
import { Category, Product } from '../../models';
import { getFavoriteIds, subscribeFavorites, toggleFavorite } from '../../utils/favorites';

type MainTabType = 'ALL' | 'DRINK' | 'FAVORITES';
type PriceRangeType = 'ALL' | 'UNDER_35' | '35_TO_50' | 'OVER_50';

@Component({
  selector: 'app-menu',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, LucideAngularModule],
  templateUrl: './menu.component.html',
})
export class MenuComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private cart = inject(CartService);
  private cdr = inject(ChangeDetectorRef);

  categories: Category[] = [];
  products: Product[] = [];
  loading = true;

  activeTab: MainTabType = 'ALL';
  selectedCatId: number | null = null;
  searchQuery = '';
  sortBy = 'default';
  priceRange: PriceRangeType = 'ALL';
  favIds: number[] = [];
  addedId: number | null = null;

  readonly ITEMS_PER_PAGE = 12;
  currentPage = 1;
  readonly skeletonItems = [1, 2, 3, 4, 5, 6, 7, 8];

  private queryParamsSub?: Subscription;
  private unsubFavs?: () => void;

  constructor() {
    effect(() => {
      const user = this.auth.user();
      this.favIds = getFavoriteIds(user?.id);
      if (!user && this.activeTab === 'FAVORITES') {
        this.activeTab = 'ALL';
      }
      this.cdr.markForCheck();
    });
  }

  ngOnInit(): void {
    this.favIds = getFavoriteIds(this.auth.user()?.id);
    this.unsubFavs = subscribeFavorites(
      (ids) => {
        this.favIds = ids;
        this.cdr.markForCheck();
      },
      () => this.auth.user()?.id
    );

    this.queryParamsSub = this.route.queryParams.subscribe((params) => {
      const catParam = params['category'];
      const typeParam = params['type'] as MainTabType | undefined;
      const searchParam = params['search'];

      this.selectedCatId = catParam ? parseInt(catParam, 10) : null;
      if (typeParam === 'FAVORITES' && !this.auth.user() && !this.auth.isLoading()) {
        this.activeTab = 'ALL';
        this.cart.openAuthModal(
          'Bạn cần đăng nhập hoặc đăng ký tài khoản để xem danh sách món yêu thích!'
        );
      } else {
        this.activeTab = typeParam || 'ALL';
      }
      if (searchParam !== undefined) {
        this.searchQuery = searchParam;
      }
      this.loadData();
    });
  }

  ngOnDestroy(): void {
    this.queryParamsSub?.unsubscribe();
    this.unsubFavs?.();
  }

  async loadData(): Promise<void> {
    this.loading = true;
    try {
      const [cats, prods] = await Promise.all([
        this.api.getCategories(),
        this.api.getProducts({
          categoryId: this.selectedCatId || undefined,
          productType:
            this.activeTab !== 'ALL' && this.activeTab !== 'FAVORITES'
              ? this.activeTab
              : undefined,
          search: this.searchQuery.trim() || undefined,
          sortBy: this.sortBy !== 'default' ? this.sortBy : undefined,
        }),
      ]);
      this.categories = cats || [];
      this.products = prods || [];
      this.currentPage = 1;
    } catch (err) {
      console.error('Lỗi khi tải thực đơn:', err);
    } finally {
      this.loading = false;
      this.cdr.markForCheck();
    }
  }

  async handleSearchSubmit(): Promise<void> {
    this.loading = true;
    this.cdr.markForCheck();
    try {
      this.activeTab = 'ALL';
      this.selectedCatId = null;
      const prods = await this.api.getProducts({
        search: this.searchQuery.trim() || undefined,
        sortBy: this.sortBy !== 'default' ? this.sortBy : undefined,
      });
      this.products = prods || [];
      this.currentPage = 1;
    } finally {
      this.loading = false;
      this.cdr.markForCheck();
    }
  }

  onSearchInputChange(): void {
    this.loadData();
  }

  handleTabChange(tab: MainTabType): void {
    if (tab === 'FAVORITES' && !this.auth.user()) {
      this.cart.openAuthModal(
        'Bạn cần đăng nhập hoặc đăng ký tài khoản để xem danh sách món yêu thích!'
      );
      return;
    }
    this.activeTab = tab;
    this.selectedCatId = null;
    this.currentPage = 1;
    this.loadData();
  }

  selectCategory(catId: number | null): void {
    this.selectedCatId = catId;
    this.currentPage = 1;
    this.loadData();
  }

  onPriceRangeChange(): void {
    this.currentPage = 1;
  }

  onSortByChange(): void {
    this.currentPage = 1;
    this.loadData();
  }

  resetFilters(): void {
    this.activeTab = 'ALL';
    this.selectedCatId = null;
    this.searchQuery = '';
    this.priceRange = 'ALL';
    this.sortBy = 'default';
    this.loadData();
  }

  handleToggleFav(event: Event, id: number): void {
    event.preventDefault();
    event.stopPropagation();
    const user = this.auth.user();
    if (!user) {
      this.cart.openAuthModal(
        'Bạn cần đăng nhập hoặc đăng ký tài khoản để lưu món yêu thích!'
      );
      return;
    }
    toggleFavorite(id, user.id);
  }

  isFav(id: number): boolean {
    return this.favIds.includes(id);
  }

  get totalCategoryProducts(): number {
    return this.categories.reduce((acc, c) => acc + (c.ProductCount ?? c.productCount ?? 0), 0);
  }

  get visibleCategories(): Category[] {
    return this.categories.filter((c) => {
      const cType = c.CategoryType ?? c.categoryType ?? 'DRINK';
      if (this.activeTab === 'ALL') return true;
      return cType === this.activeTab;
    });
  }

  get filteredProducts(): Product[] {
    return this.products.filter((p) => {
      const id = p.Id ?? p.id;
      if (this.activeTab === 'FAVORITES' && !this.favIds.includes(id)) {
        return false;
      }
      const price = p.BasePrice ?? p.basePrice ?? 0;
      if (this.priceRange === 'UNDER_35' && price >= 35000) return false;
      if (this.priceRange === '35_TO_50' && (price < 35000 || price > 50000)) return false;
      if (this.priceRange === 'OVER_50' && price <= 50000) return false;
      return true;
    });
  }

  get totalItems(): number {
    return this.filteredProducts.length;
  }

  get totalPages(): number {
    return Math.ceil(this.totalItems / this.ITEMS_PER_PAGE) || 1;
  }

  get validPage(): number {
    return Math.min(Math.max(1, this.currentPage), this.totalPages);
  }

  get startIndex(): number {
    return (this.validPage - 1) * this.ITEMS_PER_PAGE;
  }

  get endIndex(): number {
    return Math.min(this.startIndex + this.ITEMS_PER_PAGE, this.totalItems);
  }

  get paginatedProducts(): Product[] {
    return this.filteredProducts.slice(this.startIndex, this.endIndex);
  }

  get pageTokens(): Array<{ type: 'page'; value: number } | { type: 'ellipsis'; key: number }> {
    const tokens: Array<{ type: 'page'; value: number } | { type: 'ellipsis'; key: number }> = [];
    const total = this.totalPages;
    const valid = this.validPage;

    for (let pNum = 1; pNum <= total; pNum++) {
      const isNearby = Math.abs(pNum - valid) <= 2;
      const isFirstOrLast = pNum === 1 || pNum === total;
      if (!isNearby && !isFirstOrLast) {
        if (pNum === 2 || pNum === total - 1) {
          tokens.push({ type: 'ellipsis', key: pNum });
        }
        continue;
      }
      tokens.push({ type: 'page', value: pNum });
    }
    return tokens;
  }

  handlePageChange(newPage: number): void {
    if (newPage < 1 || newPage > this.totalPages) return;
    this.currentPage = newPage;
    if (typeof document !== 'undefined') {
      const gridElem = document.getElementById('menu-grid-header');
      if (gridElem) {
        gridElem.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }

  handleQuickAdd(product: Product): void {
    const id = this.getProdId(product);
    const name = this.getProdName(product);
    const price = this.getProdPrice(product);
    const img = this.getProdImg(product);
    const type = this.getProdType(product);

    const success = this.cart.addItem({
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

    if (success) {
      this.addedId = id;
      setTimeout(() => {
        if (this.addedId === id) {
          this.addedId = null;
        }
      }, 1500);
    }
  }

  handleQuickBuyNow(product: Product): void {
    const id = this.getProdId(product);
    const name = this.getProdName(product);
    const price = this.getProdPrice(product);
    const img = this.getProdImg(product);
    const type = this.getProdType(product);

    const success = this.cart.addItem({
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

    if (success) {
      this.router.navigate(['/checkout']);
    }
  }

  getCatId(c: Category): number {
    return c.Id ?? c.id;
  }

  getCatName(c: Category): string {
    return c.Name ?? c.name;
  }

  getProdId(p: Product): number {
    return p.Id ?? p.id;
  }

  getProdName(p: Product): string {
    return p.Name ?? p.name;
  }

  getProdSlug(p: Product): string {
    return p.Slug ?? p.slug;
  }

  getProdPrice(p: Product): number {
    return p.BasePrice ?? p.basePrice ?? 0;
  }

  getProdDesc(p: Product): string {
    return p.Description ?? p.description ?? '';
  }

  getProdImg(p: Product): string {
    return p.ImageUrl ?? p.imageUrl ?? '';
  }

  getProdIsBest(p: Product): boolean {
    return Boolean(p.IsBestSeller ?? p.isBestSeller);
  }

  getProdIsNew(p: Product): boolean {
    return Boolean(p.IsNew ?? p.isNew);
  }

  getProdCatName(p: Product): string {
    return p.CategoryName ?? p.categoryName ?? '';
  }

  getProdType(p: Product): 'DRINK' | 'FOOD' | 'COMBO' {
    return p.ProductType ?? p.productType ?? 'DRINK';
  }

  getProdSpicyLevel(p: Product): number {
    return p.SpicyLevel ?? p.spicyLevel ?? 0;
  }

  getProdPortion(p: Product): string | undefined {
    return p.PortionDescription ?? p.portionDescription;
  }

  formatPrice(price: number): string {
    return (price || 0).toLocaleString('vi-VN') + 'đ';
  }

  onImgError(event: Event): void {
    const img = event.target as HTMLImageElement | null;
    if (img) {
      img.src = '/logo.png';
    }
  }
}
