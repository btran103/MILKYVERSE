import { Component, effect, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink, RouterOutlet } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-admin-layout',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterOutlet, LucideAngularModule],
  templateUrl: './admin-layout.component.html',
})
export class AdminLayoutComponent {
  private router = inject(Router);
  auth = inject(AuthService);

  readonly navItems = [
    { label: 'Tổng Quan (Dashboard)', href: '/admin', icon: 'layout-dashboard' },
    { label: 'Nhân Sự & Phân Quyền', href: '/admin/staff', icon: 'users' },
    { label: 'Quản Lý Sản Phẩm & Món', href: '/admin/products', icon: 'cup-soda' },
    { label: 'Quản Lý Đơn Hàng', href: '/admin/orders', icon: 'shopping-bag' },
    { label: 'Bếp & Quầy POS', href: '/staff', icon: 'chef-hat' },
    { label: 'Kho Hàng & FEFO', href: '/warehouse', icon: 'boxes' },
    { label: 'Đội Giao Hàng (Shipper)', href: '/delivery', icon: 'truck' },
  ];

  constructor() {
    effect(() => {
      const isLoading = this.auth.isLoading();
      const user = this.auth.user();
      const isManager = this.auth.isManager();

      if (!isLoading && (!user || !isManager)) {
        this.router.navigate(['/auth/login'], { queryParams: { redirect: '/admin' } });
      }
    });
  }

  isActive(href: string): boolean {
    const currentPath = (this.router.url || '').split('?')[0].split('#')[0];
    return currentPath === href;
  }
}
