import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { Product, User } from '../../models';
import { CommentItem } from './types';

export interface ProductQuickOrderEvent {
  product: Product;
  sugarLevel: string;
  iceLevel: string;
}

@Component({
  selector: 'app-product-detail-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, LucideAngularModule],
  templateUrl: './product-detail-modal.component.html',
})
export class ProductDetailModalComponent {
  @Input() selectedProduct: Product | null = null;
  @Output() closeModal = new EventEmitter<void>();
  @Input() user: User | null = null;
  @Input() comments: CommentItem[] = [];
  @Output() quickAdd = new EventEmitter<ProductQuickOrderEvent>();
  @Output() quickBuyNow = new EventEmitter<ProductQuickOrderEvent>();
  @Input() dishReviewText = '';
  @Output() dishReviewTextChange = new EventEmitter<string>();
  @Input() dishReviewRating = 5;
  @Output() dishReviewRatingChange = new EventEmitter<number>();
  @Input() dishReviewSuccess = false;
  @Output() dishReviewSubmit = new EventEmitter<void>();

  readonly stars = [1, 2, 3, 4, 5];
  readonly sugarOptions = [
    { value: '0%', label: '0% - Vị mộc mạc' },
    { value: '30%', label: '30% - Thanh nhẹ' },
    { value: '50%', label: '50% - Chuẩn vị (Ngon nhất)' },
    { value: '70%', label: '70% - Ngọt dịu' },
    { value: '100%', label: '100% - Ngọt đậm' },
  ];
  readonly iceOptions = ['0%', '30%', '50%', '70%', '100%'];

  selectedSugar = '50%';
  selectedIce = '70%';

  selectSugar(level: string) {
    this.selectedSugar = level;
  }

  selectIce(level: string) {
    this.selectedIce = level;
  }

  get prodName(): string {
    return this.selectedProduct?.Name ?? this.selectedProduct?.name ?? 'Trà sữa Signature';
  }

  get prodPrice(): string {
    const price = this.selectedProduct?.BasePrice ?? this.selectedProduct?.basePrice ?? 0;
    return price.toLocaleString('vi-VN') + 'đ';
  }

  get prodImg(): string {
    return this.selectedProduct?.ImageUrl || this.selectedProduct?.imageUrl || '/logo.png';
  }

  get prodDesc(): string {
    return this.selectedProduct?.Description || this.selectedProduct?.description || '';
  }

  getStarsArray(rating: number): number[] {
    const count = Math.max(0, Math.min(5, Math.round(rating || 5)));
    return Array.from({ length: count }, (_, i) => i);
  }

  onClose() {
    this.closeModal.emit();
  }

  handleQuickAdd() {
    if (!this.selectedProduct) return;
    this.quickAdd.emit({
      product: this.selectedProduct,
      sugarLevel: this.selectedSugar,
      iceLevel: this.selectedIce,
    });
    this.closeModal.emit();
  }

  handleQuickBuyNow() {
    if (!this.selectedProduct) return;
    this.quickBuyNow.emit({
      product: this.selectedProduct,
      sugarLevel: this.selectedSugar,
      iceLevel: this.selectedIce,
    });
    this.closeModal.emit();
  }

  setRating(st: number) {
    this.dishReviewRating = st;
    this.dishReviewRatingChange.emit(st);
  }

  onReviewTextChange(val: string) {
    this.dishReviewText = val;
    this.dishReviewTextChange.emit(val);
  }

  onSubmitReview() {
    this.dishReviewSubmit.emit();
  }
}
