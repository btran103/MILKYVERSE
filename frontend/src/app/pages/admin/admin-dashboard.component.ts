import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { ApiService } from '../../services/api.service';
import { DashboardSummary, Ingredient, OrderResponse, Product } from '../../models';

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink, LucideAngularModule],
  templateUrl: './admin-dashboard.component.html',
})
export class AdminDashboardComponent implements OnInit {
  private api = inject(ApiService);

  summary: DashboardSummary | null = null;
  loading = true;
  readonly skeletons = [1, 2, 3, 4];

  async ngOnInit() {
    try {
      this.summary = await this.api.getDashboard();
    } catch (err) {
      console.error('Lỗi khi tải dashboard:', err);
    } finally {
      this.loading = false;
    }
  }

  get revenue(): number {
    return this.summary?.totalRevenue || 0;
  }

  get ordersCount(): number {
    return this.summary?.totalOrders || 0;
  }

  get processingCount(): number {
    return this.summary?.processingOrders || 0;
  }

  get customersCount(): number {
    return this.summary?.totalCustomers || 0;
  }

  get lowStock(): Ingredient[] {
    return this.summary?.lowStockIngredients || [];
  }

  get lowStockText(): string {
    return this.lowStock.map((i) => `${i.name} (còn ${i.currentStock}${i.unit})`).join(', ');
  }

  get recentOrders(): OrderResponse[] {
    return this.summary?.recentOrders || [];
  }

  get topProducts(): Product[] {
    return this.summary?.topProducts || [];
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

  formatVnd(amount: number): string {
    return (amount || 0).toLocaleString('vi-VN') + 'đ';
  }
}
