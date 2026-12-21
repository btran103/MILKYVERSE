import { Component, ElementRef, ViewChild, effect, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { AuthService } from '../../services/auth.service';

function getTargetRoute(role?: string, _email?: string, redirectUrl?: string | null): string {
  if (redirectUrl && redirectUrl !== '/' && redirectUrl !== '/auth/login') {
    if (role === 'Customer' && !redirectUrl.startsWith('/admin') && !redirectUrl.startsWith('/staff') && !redirectUrl.startsWith('/counter') && !redirectUrl.startsWith('/warehouse') && !redirectUrl.startsWith('/delivery')) {
      return redirectUrl;
    }
    if (role === 'Admin') {
      return redirectUrl;
    }
    if (
      role === 'Staff' &&
      (redirectUrl.startsWith('/staff') ||
        redirectUrl.startsWith('/counter') ||
        redirectUrl.startsWith('/warehouse') ||
        redirectUrl.startsWith('/delivery'))
    ) {
      return redirectUrl;
    }
  }

  switch (role) {
    case 'Admin':
      return '/admin';
    case 'Staff':
      return '/staff-dashboard';
    case 'Customer':
    default:
      return '/';
  }
}

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, LucideAngularModule],
  templateUrl: './login.component.html',
})
export class LoginComponent {
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  readonly auth = inject(AuthService);

  @ViewChild('emailInput') emailInputRef?: ElementRef<HTMLInputElement>;

  email = '';
  password = '';
  loading = false;
  error: string | null = null;
  showPassword = false;

  constructor() {
    effect(() => {
      const isLoading = this.auth.isLoading();
      const user = this.auth.user();

      if (!isLoading && user) {
        const redirectUrl = this.route.snapshot.queryParamMap.get('redirect');
        const target = getTargetRoute(user.role, user.email, redirectUrl);
        this.router.navigateByUrl(target, { replaceUrl: true });
      } else if (!isLoading && !user) {
        if (typeof window !== 'undefined') {
          requestAnimationFrame(() => {
            this.emailInputRef?.nativeElement?.focus({ preventScroll: true });
          });
        }
      }
    });
  }

  toggleShowPassword(): void {
    this.showPassword = !this.showPassword;
  }

  fillAccount(email: string, password: string): void {
    this.email = email;
    this.password = password;
  }

  async handleSubmit(): Promise<void> {
    this.error = null;
    this.loading = true;

    const res = await this.auth.login(this.email.trim(), this.password);
    this.loading = false;

    if (res.success) {
      const redirectUrl = this.route.snapshot.queryParamMap.get('redirect');
      const target = getTargetRoute(res.role, this.email.trim(), redirectUrl);
      this.router.navigateByUrl(target, { replaceUrl: true });
    } else {
      const msg =
        res.message?.includes('Failed to fetch') ||
        res.message?.includes('kết nối') ||
        res.message?.includes('connect')
          ? "Không thể kết nối máy chủ Backend (:5000). Bạn hãy chạy lệnh 'dotnet run' ở thư mục backend nhé!"
          : res.message || 'Email hoặc mật khẩu không chính xác.';
      this.error = msg;
    }
  }
}
