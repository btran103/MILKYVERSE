import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import confetti from 'canvas-confetti';
import { LucideAngularModule } from 'lucide-angular';
import { OrderResponse, SePayQrResponse } from '../../models';
import { ApiService } from '../../services/api.service';

@Component({
  selector: 'app-payment-success',
  standalone: true,
  imports: [CommonModule, RouterLink, LucideAngularModule],
  templateUrl: './payment-success.component.html',
})
export class PaymentSuccessComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private api = inject(ApiService);

  order = signal<OrderResponse | null>(null);
  sePayInfo = signal<SePayQrResponse | null>(null);
  loading = signal(true);

  ngOnInit() {
    confetti({
      particleCount: 160,
      spread: 90,
      origin: { y: 0.5 },
      colors: ['#2563EB', '#059669', '#6F4E37', '#F7D6D0'],
    });

    const orderId = this.route.snapshot.queryParamMap.get('orderId');
    this.loadData(orderId);
  }

  private async loadData(orderId: string | null) {
    try {
      if (orderId) {
        const ordIdNum = parseInt(orderId, 10);
        if (!isNaN(ordIdNum)) {
          const [ord, sp] = await Promise.all([
            this.api.getOrderById(ordIdNum),
            this.api.getSePayStatus(ordIdNum).catch(() => null),
          ]);
          this.order.set(ord);
          if (sp) this.sePayInfo.set(sp);
        }
      }
    } catch (e) {
      console.error('Error loading payment success info', e);
    } finally {
      this.loading.set(false);
    }
  }

  formatVnd(amount: number): string {
    return (amount || 0).toLocaleString('vi-VN') + 'đ';
  }
}
