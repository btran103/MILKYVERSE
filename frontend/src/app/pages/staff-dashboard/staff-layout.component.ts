import { CommonModule } from '@angular/common';
import { Component, effect, inject } from '@angular/core';
import { Router, RouterLink, RouterOutlet } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-staff-layout',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterOutlet, LucideAngularModule],
  templateUrl: './staff-layout.component.html',
})
export class StaffLayoutComponent {
  private router = inject(Router);
  auth = inject(AuthService);

  readonly navItems = [
    { label: 'Tổng Quan Nhân Viên', href: '/staff-dashboard', icon: 'layout-dashboard' },
    { label: 'Quầy POS & Thu Ngân', href: '/counter', icon: 'store' },
    { label: 'Bếp & Pha Chế (KDS)', href: '/staff', icon: 'chef-hat' },
    { label: 'Kho Hàng FEFO', href: '/warehouse', icon: 'boxes' },
    { label: 'Đội Giao Hàng (Shipper)', href: '/delivery', icon: 'truck' },
  ];

  constructor() {
    effect(() => {
      const isLoading = this.auth.isLoading();
      const user = this.auth.user();
      const allowed = this.auth.isStaff() || this.auth.isAdmin();

      if (!isLoading && (!user || !allowed)) {
        this.router.navigate(['/auth/login'], { queryParams: { redirect: this.router.url || '/staff-dashboard' } });
      }
    });
  }

  get canAccess(): boolean {
    return this.auth.isStaff() || this.auth.isAdmin();
  }

  isActive(href: string): boolean {
    const currentPath = (this.router.url || '').split('?')[0].split('#')[0];
    return currentPath === href;
  }
}
