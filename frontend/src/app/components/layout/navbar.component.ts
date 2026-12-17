import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { Subscription } from 'rxjs';
import { filter } from 'rxjs/operators';
import { AuthService } from '../../services/auth.service';
import { CartService } from '../../services/cart.service';

interface NavLinkItem {
  label: string;
  href: string;
  badge?: string;
  iconName?: string;
  highlight?: boolean;
}

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [CommonModule, RouterLink, LucideAngularModule],
  templateUrl: './navbar.component.html',
})
export class NavbarComponent implements OnInit, OnDestroy {
  private router = inject(Router);
  readonly auth = inject(AuthService);
  readonly cart = inject(CartService);

  private navSub?: Subscription;

  pathname = '/';
  mobileMenuOpen = false;
  userDropdownOpen = false;

  ngOnInit() {
    this.pathname = this.cleanPath(this.router.url);
    this.navSub = this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((e) => {
        this.pathname = this.cleanPath(e.urlAfterRedirects || e.url);
        this.userDropdownOpen = false;
        this.mobileMenuOpen = false;
      });
  }

  ngOnDestroy() {
    this.navSub?.unsubscribe();
  }

  private cleanPath(url: string): string {
    return (url || '/').split('?')[0].split('#')[0] || '/';
  }

  get isOperationalPage(): boolean {
    return (
      this.pathname.startsWith('/admin') ||
      this.pathname.startsWith('/warehouse') ||
      this.pathname.startsWith('/delivery')
    );
  }

  get canOrder(): boolean {
    return this.auth.canOrder();
  }

  get navLinks(): NavLinkItem[] {
    const user = this.auth.user();
    if (user?.role === 'DeliveryStaff') {
      return [{ label: 'Bảng Giao Hàng', href: '/delivery', iconName: 'truck' }];
    }
    if (user?.role === 'WarehouseStaff') {
      return [{ label: 'Kho Hàng FEFO', href: '/warehouse', iconName: 'boxes' }];
    }
    if (user?.role === 'Admin' || user?.role === 'Manager') {
      return [
        { label: 'Admin Portal', href: '/admin', iconName: 'shield-alert' },
        { label: 'Quản Lý Đơn', href: '/admin/orders', iconName: 'shopping-bag' },
        { label: 'Kho FEFO', href: '/warehouse', iconName: 'boxes' },
        { label: 'Đội Giao Vận', href: '/delivery', iconName: 'truck' },
      ];
    }
    return [
      { label: 'Trang Chủ', href: '/', iconName: 'home' },
      { label: 'Thực Đơn', href: '/menu', iconName: 'utensils-crossed' },
      { label: 'DIY Studio', href: '/diy', badge: 'Tự Phối', iconName: 'cup-soda' },
      {
        label: 'AI Barista',
        href: '/ai-barista',
        badge: 'AI 2026',
        iconName: 'bot',
        highlight: true,
      },
      { label: 'Tra Cứu Đơn', href: '/orders', iconName: 'clipboard-list' },
    ];
  }

  isActiveLink(href: string): boolean {
    return this.pathname === href;
  }

  startsWithPath(prefix: string): boolean {
    return this.pathname.startsWith(prefix);
  }

  getUserInitial(fullName?: string): string {
    return (fullName || 'U').charAt(0).toUpperCase();
  }

  toggleUserDropdown() {
    this.userDropdownOpen = !this.userDropdownOpen;
  }

  closeUserDropdown() {
    this.userDropdownOpen = false;
  }

  toggleMobileMenu() {
    this.mobileMenuOpen = !this.mobileMenuOpen;
  }

  closeMobileMenu() {
    this.mobileMenuOpen = false;
  }

  handleLogout() {
    this.auth.logout();
    this.userDropdownOpen = false;
    this.mobileMenuOpen = false;
    this.router.navigate(['/auth/login']);
  }
}
