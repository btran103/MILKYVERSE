import { Component, OnDestroy, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { ApiService } from '../../services/api.service';

@Component({
  selector: 'app-forgot-password',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, LucideAngularModule],
  templateUrl: './forgot-password.component.html',
})
export class ForgotPasswordComponent implements OnDestroy {
  private router = inject(Router);
  private api = inject(ApiService);

  step: 1 | 2 | 3 = 1;
  email = '';
  otpCode = '';
  newPassword = '';
  confirmPassword = '';
  showPassword = false;

  loading = false;
  error: string | null = null;
  successMsg: string | null = null;
  resendCooldown = 0;
  otpExpirySecs = 300;

  private resendTimer: ReturnType<typeof setInterval> | null = null;
  private expiryTimer: ReturnType<typeof setInterval> | null = null;

  get hasMinLength(): boolean {
    return this.newPassword.length >= 8;
  }

  get hasUpperCase(): boolean {
    return /[A-Z]/.test(this.newPassword);
  }

  get hasLowerCase(): boolean {
    return /[a-z]/.test(this.newPassword);
  }

  get hasNumber(): boolean {
    return /[0-9]/.test(this.newPassword);
  }

  get hasSpecialChar(): boolean {
    return /[^A-Za-z0-9]/.test(this.newPassword);
  }

  get isPasswordValid(): boolean {
    return (
      this.hasMinLength &&
      this.hasUpperCase &&
      this.hasLowerCase &&
      this.hasNumber &&
      this.hasSpecialChar
    );
  }

  ngOnDestroy(): void {
    this.clearResendTimer();
    this.clearExpiryTimer();
  }

  private clearResendTimer(): void {
    if (this.resendTimer) {
      clearInterval(this.resendTimer);
      this.resendTimer = null;
    }
  }

  private clearExpiryTimer(): void {
    if (this.expiryTimer) {
      clearInterval(this.expiryTimer);
      this.expiryTimer = null;
    }
  }

  private startResendTimer(seconds: number): void {
    this.clearResendTimer();
    this.resendCooldown = seconds;
    this.resendTimer = setInterval(() => {
      if (this.resendCooldown <= 1) {
        this.resendCooldown = 0;
        this.clearResendTimer();
      } else {
        this.resendCooldown -= 1;
      }
    }, 1000);
  }

  private startExpiryTimer(seconds: number): void {
    this.clearExpiryTimer();
    this.otpExpirySecs = seconds;
    this.expiryTimer = setInterval(() => {
      if (this.step !== 2 || this.otpExpirySecs <= 1) {
        if (this.otpExpirySecs <= 1) this.otpExpirySecs = 0;
        this.clearExpiryTimer();
      } else {
        this.otpExpirySecs -= 1;
      }
    }, 1000);
  }

  formatTimer(secs: number): string {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }

  onOtpCodeInput(val: string): void {
    this.otpCode = val.replace(/\D/g, '').slice(0, 6);
  }

  async handleSendOtp(): Promise<void> {
    this.error = null;
    this.successMsg = null;

    if (!this.email.trim() || !this.email.includes('@')) {
      this.error = 'Vui lòng nhập địa chỉ email đã đăng ký hợp lệ.';
      return;
    }

    this.loading = true;
    try {
      const res = await this.api.sendOtp(this.email.trim(), 'forgot-password');
      this.successMsg = `Đã gửi mã xác thực OTP 6 chữ số đến hộp thư ${this.email.trim()}. Vui lòng mở Gmail để lấy mã.`;
      this.step = 2;
      this.startExpiryTimer(res.expiresInSeconds || 300);
      this.startResendTimer(res.resendCooldownSeconds || 60);
    } catch (err: unknown) {
      this.error =
        err instanceof Error ? err.message : 'Không thể gửi mã xác thực. Vui lòng thử lại.';
    } finally {
      this.loading = false;
    }
  }

  async handleVerifyOtpStep(): Promise<void> {
    this.error = null;
    this.successMsg = null;

    const cleanCode = this.otpCode.trim();
    if (cleanCode.length !== 6) {
      this.error = 'Vui lòng nhập đúng mã OTP gồm 6 chữ số.';
      return;
    }

    if (this.otpExpirySecs <= 0) {
      this.error = "Mã OTP đã hết hạn (quá 5 phút). Vui lòng bấm 'Gửi lại mã OTP'.";
      return;
    }

    this.loading = true;
    try {
      await this.api.verifyOtp(this.email.trim(), cleanCode, 'forgot-password');
      this.successMsg =
        'Xác thực mã OTP thành công! Vui lòng thiết lập mật khẩu mới cho tài khoản của bạn.';
      this.step = 3;
      this.clearExpiryTimer();
    } catch (err: unknown) {
      this.error =
        err instanceof Error ? err.message : 'Mã OTP không chính xác hoặc đã hết hạn.';
    } finally {
      this.loading = false;
    }
  }

  async handleResetPassword(): Promise<void> {
    this.error = null;
    this.successMsg = null;

    if (!this.isPasswordValid) {
      this.error = 'Mật khẩu mới chưa đáp ứng đủ 5 tiêu chuẩn bảo mật.';
      return;
    }

    if (this.newPassword !== this.confirmPassword) {
      this.error = 'Mật khẩu xác nhận không trùng khớp với mật khẩu mới.';
      return;
    }

    this.loading = true;
    try {
      await this.api.resetPassword({
        email: this.email.trim(),
        code: this.otpCode.trim(),
        newPassword: this.newPassword,
        confirmPassword: this.confirmPassword,
      });

      this.successMsg =
        'Đặt lại mật khẩu thành công! Mã OTP cũ đã được vô hiệu hóa. Đang chuyển về trang Đăng nhập...';
      setTimeout(() => {
        this.router.navigate(['/auth/login']);
      }, 2200);
    } catch (err: unknown) {
      this.error = err instanceof Error ? err.message : 'Đặt lại mật khẩu thất bại.';
    } finally {
      this.loading = false;
    }
  }
}
