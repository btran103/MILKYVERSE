import { Component, OnDestroy, effect, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { OrderDetailResponse, OrderResponse, ShipperDashboard } from '../../models';
import { getDistinctOrderItemImage } from '../../utils/order-image';
import { getOrderStatusMeta, getPaymentStatusMeta, isCodPayment } from '../../utils/order-status';

@Component({
  selector: 'app-delivery',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  templateUrl: './delivery.component.html',
})
export class DeliveryComponent implements OnDestroy {
  private router = inject(Router);
  private api = inject(ApiService);
  auth = inject(AuthService);

  dashboard: ShipperDashboard | null = null;
  loading = true;
  actionLoading = false;
  activeTab: 'AVAILABLE' | 'ACTIVE' | 'FAILED' | 'COMPLETED' = 'AVAILABLE';
  hasInitializedTab = false;

  // COD + Delivery success confirmation modal
  deliveringOrder: OrderResponse | null = null;
  codConfirmedChecked = false;
  deliveryNote = '';

  // Failure / Rejection modal
  failingOrder: OrderResponse | null = null;
  failureType: 'DeliveryFailed' | 'Rejected' = 'DeliveryFailed';
  failureReason = 'Khách không nghe máy (Gọi 3 lần)';
  failureNote = '';

  private pollInterval: ReturnType<typeof setInterval> | null = null;
  private hasLoaded = false;

  constructor() {
    effect(() => {
      const isLoading = this.auth.isLoading();
      const user = this.auth.user();
      const isDelivery = this.auth.isDelivery();

      if (!isLoading && (!user || !isDelivery)) {
        this.router.navigate(['/auth/login'], { queryParams: { redirect: '/delivery' } });
      } else if (!isLoading && user && isDelivery && !this.hasLoaded) {
        this.hasLoaded = true;
        this.loadData(false);
        this.pollInterval = setInterval(() => this.loadData(true), 5000);
      }
    });
  }

  ngOnDestroy() {
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
    }
  }

  async loadData(silent = false) {
    if (!silent) this.loading = true;
    try {
      const data = await this.api.getShipperDashboard();
      this.dashboard = data;

      if (!this.hasInitializedTab) {
        const assignedActive = (data.orders || []).filter(
          (o) =>
            o.status === 'ReadyForPickup' ||
            o.status === 'Delivering' ||
            (o.deliveryStatus === 'Assigned' &&
              !['Cancelled', 'Delivered', 'Completed', 'DeliveryFailed', 'Rejected'].includes(o.status))
        );
        if (assignedActive.length > 0) {
          this.activeTab = 'ACTIVE';
        } else if ((data.availableOrders || []).length > 0) {
          this.activeTab = 'AVAILABLE';
        } else {
          this.activeTab = 'ACTIVE';
        }
        this.hasInitializedTab = true;
      }
    } catch (err) {
      if (!silent) console.error('Lỗi khi tải bảng giao hàng:', err);
    } finally {
      if (!silent) this.loading = false;
    }
  }

  async handleClaimOrder(orderId: number) {
    this.actionLoading = true;
    try {
      await this.api.claimOrderForDelivery(orderId, 'Shipper nhận đơn sẵn sàng giao và bắt đầu đi giao');
      this.activeTab = 'ACTIVE';
      await this.loadData();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Nhận đơn thất bại.');
    } finally {
      this.actionLoading = false;
    }
  }

  async handleUpdateStatus(
    orderId: number,
    status: string,
    isCodCollected = false,
    reason?: string,
    notes?: string
  ) {
    this.actionLoading = true;
    try {
      await this.api.updateDeliveryStatus(orderId, {
        status,
        isCodCollected,
        failureReason: reason,
        notes: notes || reason || `Shipper cập nhật trạng thái: ${status}`,
      });
      await this.loadData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Cập nhật đơn thất bại.';
      alert(msg);
    } finally {
      this.actionLoading = false;
    }
  }

  openDeliverModal(order: OrderResponse) {
    this.deliveringOrder = order;
    this.codConfirmedChecked = false;
    this.deliveryNote = '';
  }

  async handleConfirmDeliveryModal() {
    if (!this.deliveringOrder) return;
    const isCod = isCodPayment(this.deliveringOrder.paymentMethod);
    if (isCod && !this.codConfirmedChecked) {
      alert('Vui lòng tích xác nhận đã thu đủ tiền mặt COD từ khách hàng.');
      return;
    }

    await this.handleUpdateStatus(
      this.deliveringOrder.id,
      'Delivered',
      isCod ? this.codConfirmedChecked : false,
      undefined,
      this.deliveryNote.trim() ||
        (isCod
          ? `Đã giao thành công & thu đủ ${this.deliveringOrder.totalAmount.toLocaleString('vi-VN')}đ COD`
          : 'Đã giao hàng thành công')
    );
    this.deliveringOrder = null;
    this.codConfirmedChecked = false;
    this.deliveryNote = '';
  }

  openFailModal(order: OrderResponse) {
    this.failingOrder = order;
    this.failureType = 'DeliveryFailed';
    this.failureReason = 'Khách không nghe máy (Gọi 3 lần)';
    this.failureNote = '';
  }

  selectRejectedFailure() {
    this.failureType = 'Rejected';
    this.failureReason = 'Khách từ chối nhận món';
  }

  async handleConfirmFailureModal() {
    if (!this.failingOrder) return;
    const fullReason = this.failureNote.trim()
      ? `${this.failureReason} — ${this.failureNote.trim()}`
      : this.failureReason;
    if (!fullReason.trim()) {
      alert('Vui lòng nhập lý do giao hàng thất bại.');
      return;
    }
    await this.handleUpdateStatus(this.failingOrder.id, this.failureType, false, fullReason, fullReason);
    this.failingOrder = null;
    this.failureNote = '';
  }

  async handleReconcileCod() {
    if (!this.dashboard || this.dashboard.orders.length === 0) return;
    const unreconciledOrderIds = this.dashboard.orders
      .filter((o) => o.isCodCollected && !o.codReconciled)
      .map((o) => o.id);

    if (unreconciledOrderIds.length === 0) {
      alert('Không có khoản tiền COD nào cần đối soát nộp lại.');
      return;
    }

    if (
      confirm(
        `Bạn có chắc chắn muốn nộp đối soát tổng số tiền ${this.dashboard.totalCodPendingReconcile.toLocaleString('vi-VN')}đ cho thu ngân / quản lý?`
      )
    ) {
      this.actionLoading = true;
      try {
        await this.api.reconcileCod(unreconciledOrderIds);
        alert('Đối soát nộp tiền COD thành công!');
        await this.loadData();
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Đối soát thất bại.';
        alert(msg);
      } finally {
        this.actionLoading = false;
      }
    }
  }

  get allOrders(): OrderResponse[] {
    return this.dashboard?.orders || [];
  }

  get availableOrders(): OrderResponse[] {
    return this.dashboard?.availableOrders || [];
  }

  get activeOrders(): OrderResponse[] {
    return this.allOrders.filter(
      (o) =>
        o.status === 'ReadyForPickup' ||
        o.status === 'Delivering' ||
        (o.deliveryStatus === 'Assigned' &&
          o.status !== 'Cancelled' &&
          o.status !== 'Delivered' &&
          o.status !== 'Completed' &&
          o.status !== 'DeliveryFailed' &&
          o.status !== 'Rejected')
    );
  }

  get failedOrders(): OrderResponse[] {
    return this.allOrders.filter(
      (o) =>
        o.status === 'DeliveryFailed' ||
        o.status === 'Rejected' ||
        o.deliveryStatus === 'Failed' ||
        o.deliveryStatus === 'Rejected'
    );
  }

  get completedOrders(): OrderResponse[] {
    return this.allOrders.filter(
      (o) => o.status === 'Delivered' || o.status === 'Completed' || o.deliveryStatus === 'Delivered'
    );
  }

  get displayedOrders(): OrderResponse[] {
    if (this.activeTab === 'AVAILABLE') return this.availableOrders;
    if (this.activeTab === 'ACTIVE') return this.activeOrders;
    if (this.activeTab === 'FAILED') return this.failedOrders;
    return this.completedOrders;
  }

  isCod(method?: string): boolean {
    return isCodPayment(method);
  }

  getStatusMeta(status?: string) {
    return getOrderStatusMeta(status);
  }

  getPaymentMeta(paymentStatus?: string, paymentMethod?: string) {
    return getPaymentStatusMeta(paymentStatus, paymentMethod);
  }

  isDelivered(order: OrderResponse): boolean {
    return order.status === 'Delivered' || order.status === 'Completed';
  }

  isFailedOrRejected(order: OrderResponse): boolean {
    return order.status === 'DeliveryFailed' || order.status === 'Rejected';
  }

  getCardBorderClass(order: OrderResponse): string {
    if (this.activeTab === 'AVAILABLE') return 'border-purple-300 ring-1 ring-purple-100';
    if (this.isDelivered(order)) return 'border-emerald-200';
    if (this.isFailedOrRejected(order)) return 'border-rose-200';
    return 'border-[#EFE6DC] hover:border-[#6F4E37]';
  }

  getMapsUrl(address: string): string {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address || '')}`;
  }

  getItemImage(it: OrderDetailResponse, idx: number): string {
    return getDistinctOrderItemImage(it, idx);
  }

  formatVnd(amount: number): string {
    return (amount || 0).toLocaleString('vi-VN') + 'đ';
  }
}
