import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { Product } from '../../models';

@Component({
  selector: 'app-signature-section',
  standalone: true,
  imports: [CommonModule, RouterLink, LucideAngularModule],
  templateUrl: './signature-section.component.html',
})
export class SignatureSectionComponent {
  @Input() products: Product[] = [];
  @Input() loading = false;
  @Input() addedId: number | null = null;

  @Output() selectProduct = new EventEmitter<Product>();
  @Output() quickAdd = new EventEmitter<Product>();
  @Output() quickBuyNow = new EventEmitter<Product>();

  readonly skeletons = [1, 2, 3, 4, 5];

  getProductId(p: Product): number {
    return p.Id ?? p.id;
  }

  getProductName(p: Product): string {
    return p.Name ?? p.name ?? 'Trà sữa Signature';
  }

  getProductPrice(p: Product): string {
    const price = p.BasePrice ?? p.basePrice ?? 0;
    return price.toLocaleString('vi-VN') + 'đ';
  }

  getProductImage(p: Product): string {
    return p.ImageUrl ?? p.imageUrl ?? '/logo.png';
  }

  getProductDesc(p: Product): string {
    return p.Description ?? p.description ?? '';
  }

  onCardClick(product: Product) {
    this.selectProduct.emit(product);
  }

  onAddClick(product: Product, event: Event) {
    event.stopPropagation();
    this.quickAdd.emit(product);
  }

  onBuyNowClick(product: Product, event: Event) {
    event.stopPropagation();
    this.quickBuyNow.emit(product);
  }
}
