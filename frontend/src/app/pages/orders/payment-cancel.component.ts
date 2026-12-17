import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';

@Component({
  selector: 'app-payment-cancel',
  standalone: true,
  imports: [CommonModule, RouterLink, LucideAngularModule],
  templateUrl: './payment-cancel.component.html',
})
export class PaymentCancelComponent implements OnInit {
  private route = inject(ActivatedRoute);
  orderId = signal<string | null>(null);

  ngOnInit() {
    this.orderId.set(this.route.snapshot.queryParamMap.get('orderId'));
  }
}
