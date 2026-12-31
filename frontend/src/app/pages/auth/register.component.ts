import { ChangeDetectorRef, Component, OnDestroy, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { AuthService } from '../../services/auth.service';
import { ApiService } from '../../services/api.service';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, LucideAngularModule],
  templateUrl: './register.component.html',
})
export class RegisterComponent implements OnDestroy {
  private router = inject(Router);
  private auth = inject(AuthService);
  private api = inject(ApiService);
  private cdr = inject(ChangeDetectorRef);

  step: 1 | 2 = 1;

  fullName = '';
  email = '';
  phoneNumber = '';
  address = '';
  password = '';
  confirmPassword = '';

  showPassword = false;
  showConfirmPassword = false;

  verificationCode = '';
  isSendingOtp = false;
  otpSentMessage: string | null = null;
  otpCountdown = 0;

  loading = false;
  error: string | null = null;

  private countdownInterval: ReturnType<typeof setInterval> | null = null;

  get hasMinLength(): boolean {
    return this.password.length >= 8;
  }

  get hasUpperCase(): boolean {
    return /[A-Z]/.test(this.password);
  }

  get hasLowerCase(): boolean {
    return /[a-z]/.test(this.password);
  }

  get hasNumber(): boolean {
    return /[0-9]/.test(this.password);
  }

  get hasSpecialChar(): boolean {
    return /[^A-Za-z0-9]/.test(this.password);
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
    this.clearCountdown();
  }

  private clearCountdown(): void {
    if (this.countdownInterval) {
      clearInterval(this.countdownInterval);
      this.countdownInterval = null;
    }
  }

  private startCountdown(): void {
    this.clearCountdown();
    this.otpCountdown = 60;
    this.countdownInterval = setInterval(() => {
      if (this.otpCountdown <= 1) {
        this.otpCountdown = 0;
        this.clearCountdown();
      } else {
        this.otpCountdown -= 1;
      }
      this.cdr.detectChanges();
    }, 1000);
  }

  onVerificationCodeInput(val: string): void {
    this.verificationCode = val.replace(/\D/g, '').slice(0, 6);
  }

  async handleInitialSubmit(): Promise<void> {
    this.error = null;

    if (!this.fullName.trim()) {
      this.error = 'Vui lòng nhập họ và tên của bạn.';
      return;
    }

    if (!this.email.trim() || !this.email.includes('@')) {
      this.error = 'Vui lòng nhập địa chỉ email hợp lệ (ví dụ: ten@gmail.com).';
      return;
    }

    const missingList: string[] = [];
    if (!this.hasMinLength) missingList.push('tối thiểu 8 ký tự');
    if (!this.hasUpperCase) missingList.push('chữ in HOA (A-Z)');
    if (!this.hasLowerCase) missingList.push('chữ thường (a-z)');
    if (!this.hasNumber) missingList.push('chữ số (0-9)');
    if (!this.hasSpecialChar) missingList.push('ký tự đặc biệt (@, #, $, %...)');

    if (missingList.length > 0) {
      this.error = `Mật khẩu chưa đạt tiêu chuẩn: Còn thiếu ${missingList.join(', ')}.`;
      return;
    }

    if (this.password !== this.confirmPassword) {
      this.error = 'Mật khẩu xác nhận không trùng khớp với mật khẩu đã nhập.';
      return;
    }

    this.loading = true;
    this.cdr.detectChanges();
    try {
      await this.api.sendOtp(this.email.trim(), 'register');
      this.otpSentMessage = `Đã gửi mã OTP 6 chữ số tới hộp thư ${this.email.trim()}. Vui lòng mở email để lấy mã xác thực.`;
      this.startCountdown();
      this.step = 2;
    } catch (err: unknown) {
      this.error = err instanceof Error ? err.message : 'Không thể gửi mã xác nhận đến email.';
    } finally {
      this.loading = false;
      this.cdr.detectChanges();
    }
  }

  async handleResendOtp(): Promise<void> {
    if (this.otpCountdown > 0 || this.isSendingOtp) return;
    this.error = null;
    this.isSendingOtp = true;
    this.cdr.detectChanges();
    try {
      await this.api.sendOtp(this.email.trim(), 'register');
      this.otpSentMessage = `Đã gửi lại mã OTP mới tới hộp thư ${this.email.trim()}. Vui lòng kiểm tra email của bạn.`;
      this.startCountdown();
    } catch (err: unknown) {
      this.error = err instanceof Error ? err.message : 'Lỗi khi gửi lại mã OTP.';
    } finally {
      this.isSendingOtp = false;
      this.cdr.detectChanges();
    }
  }

  async handleVerifyAndRegister(): Promise<void> {
    this.error = null;

    const cleanCode = this.verificationCode.trim();
    if (!cleanCode || cleanCode.length !== 6) {
      this.error = 'Vui lòng nhập đầy đủ mã OTP 6 chữ số.';
      return;
    }

    this.loading = true;
    this.cdr.detectChanges();
    try {
      const res = await this.auth.register({
        fullName: this.fullName.trim(),
        email: this.email.trim(),
        password: this.password,
        verificationCode: cleanCode,
        phoneNumber: this.phoneNumber.trim(),
        address: this.address.trim(),
      });

      if (res.success) {
        this.router.navigate(['/']);
      } else {
        this.error = res.message || 'Mã xác thực không chính xác hoặc đã hết hạn.';
      }
    } catch (err: unknown) {
      this.error = err instanceof Error ? err.message : 'Đăng ký không thành công.';
    } finally {
      this.loading = false;
      this.cdr.detectChanges();
    }
  }
}
