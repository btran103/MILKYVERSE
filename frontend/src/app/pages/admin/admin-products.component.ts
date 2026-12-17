import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';
import { ApiService } from '../../services/api.service';
import { Category, Product } from '../../models';

@Component({
  selector: 'app-admin-products',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  templateUrl: './admin-products.component.html',
})
export class AdminProductsComponent implements OnInit {
  private api = inject(ApiService);

  readonly ITEMS_PER_PAGE = 4;

  products: Product[] = [];
  categories: Category[] = [];
  loading = true;
  search = '';
  currentPage = 1;

  // Modal State
  modalOpen = false;
  editingProduct: Product | null = null;

  // Form State
  formData = {
    name: '',
    categoryId: 1,
    basePrice: 45000,
    imageUrl: '',
    description: '',
    isBestSeller: false,
    isNew: false,
    stockStatus: 1,
  };

  ngOnInit() {
    this.loadData();
  }

  async loadData() {
    this.loading = true;
    try {
      const [prods, cats] = await Promise.all([
        this.api.getProducts(),
        this.api.getCategories(),
      ]);
      this.products = prods || [];
      this.categories = cats || [];
      if (cats?.length > 0 && this.formData.categoryId === 1) {
        this.formData.categoryId = cats[0].Id ?? cats[0].id;
      }
    } catch (err) {
      console.error('Lỗi khi tải sản phẩm:', err);
    } finally {
      this.loading = false;
    }
  }

  handleOpenAdd() {
    this.editingProduct = null;
    this.formData = {
      name: '',
      categoryId: this.categories[0]?.Id ?? this.categories[0]?.id ?? 1,
      basePrice: 45000,
      imageUrl: '/images/products/tra-sua-truyen-thong.jpeg',
      description: '',
      isBestSeller: false,
      isNew: true,
      stockStatus: 1,
    };
    this.modalOpen = true;
  }

  handleOpenEdit(p: Product) {
    this.editingProduct = p;
    this.formData = {
      name: p.Name ?? p.name,
      categoryId: p.CategoryId ?? p.categoryId,
      basePrice: p.BasePrice ?? p.basePrice,
      imageUrl: p.ImageUrl ?? p.imageUrl,
      description: p.Description ?? p.description,
      isBestSeller: p.IsBestSeller ?? p.isBestSeller,
      isNew: p.IsNew ?? p.isNew,
      stockStatus: p.StockStatus ?? p.stockStatus,
    };
    this.modalOpen = true;
  }

  async handleSubmit() {
    try {
      const payload = {
        ...this.formData,
        categoryId: Number(this.formData.categoryId),
        basePrice: Number(this.formData.basePrice) || 0,
      };
      if (this.editingProduct) {
        const id = this.editingProduct.Id ?? this.editingProduct.id;
        await this.api.updateProduct(id, payload);
      } else {
        await this.api.createProduct(payload);
      }
      this.modalOpen = false;
      this.loadData();
    } catch {
      alert('Lỗi khi lưu sản phẩm.');
    }
  }

  async handleDelete(id: number) {
    if (confirm('Bạn có chắc chắn muốn ngừng kinh doanh sản phẩm này?')) {
      try {
        await this.api.deleteProduct(id);
        this.loadData();
      } catch {
        alert('Lỗi khi ngừng kinh doanh sản phẩm.');
      }
    }
  }

  get filtered(): Product[] {
    const q = this.search.toLowerCase();
    return this.products.filter((p) => {
      const name = p.Name ?? p.name ?? '';
      const cat = p.CategoryName ?? p.categoryName ?? '';
      return name.toLowerCase().includes(q) || cat.toLowerCase().includes(q);
    });
  }

  get totalItems(): number {
    return this.filtered.length;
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

  get paginated(): Product[] {
    return this.filtered.slice(this.startIndex, this.endIndex);
  }

  handlePageChange(newPage: number) {
    if (newPage < 1 || newPage > this.totalPages) return;
    this.currentPage = newPage;
  }

  getProductId(p: Product): number {
    return p.Id ?? p.id;
  }

  getProductName(p: Product): string {
    return p.Name ?? p.name;
  }

  getProductPrice(p: Product): number {
    return p.BasePrice ?? p.basePrice ?? 0;
  }

  getProductImg(p: Product): string {
    return p.ImageUrl ?? p.imageUrl;
  }

  getProductCategoryName(p: Product): string {
    return p.CategoryName ?? p.categoryName ?? '';
  }

  isInStock(p: Product): boolean {
    return (p.StockStatus ?? p.stockStatus) === 1;
  }

  getCatId(c: Category): number {
    return c.Id ?? c.id;
  }

  getCatName(c: Category): string {
    return c.Name ?? c.name;
  }

  formatVnd(amount: number): string {
    return (amount || 0).toLocaleString('vi-VN') + 'đ';
  }
}
