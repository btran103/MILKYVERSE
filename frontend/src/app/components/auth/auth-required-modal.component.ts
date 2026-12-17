import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { Router } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';

@Component({
  selector: 'app-auth-required-modal',
  standalone: true,
  imports: [CommonModule, LucideAngularModule],
  templateUrl: './auth-required-modal.component.html',
})
export class AuthRequiredModalComponent {
  private router = inject(Router);

  @Input() isOpen = false;
  @Input() message?: string;
  @Output() closeModal = new EventEmitter<void>();

  readonly defaultMessage =
    'Bạn cần đăng nhập hoặc tạo tài khoản để thêm món vào giỏ hàng và đặt trà sữa MilkyVerse.';

  get displayMessage(): string {
    return this.message || this.defaultMessage;
  }

  onClose() {
    this.closeModal.emit();
  }

  stopProp(event: Event) {
    event.stopPropagation();
  }

  goToLogin() {
    this.onClose();
    this.router.navigate(['/auth/login']);
  }

  goToRegister() {
    this.onClose();
    this.router.navigate(['/auth/register']);
  }
}
