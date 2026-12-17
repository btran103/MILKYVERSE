import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';
import { ApiService } from '../../services/api.service';
import { OrderDetailResponse, OrderResponse, User } from '../../models';
import { getOrderStatusMeta, getPaymentStatusMeta, isCodPayment } from '../../utils/order-status';

@Component({
  selector: 'app-admin-orders',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  templateUrl: './admin-orders.component.html',
})
export class AdminOrdersComponent implements OnInit, OnDestroy {
  private api = inject(ApiService);

  readonly ITEMS_PER_PAGE = 8;

  orders: OrderResponse[] = [];
  loading = true;
  statusFilter = 'ALL';
  updatingId: number | null = null;
  currentPage = 1;

  // Selected Order for Detail & Dispatch Modal
  selectedOrder: OrderResponse | null = null;
  shippers: User[] = [];
  selectedShipperId: number | null = null;
  dispatchNote = '';
  actionSuccessMsg: string | null = null;

  readonly filterTabs = [
    { key: 'ALL', label: 'Tất Cả Đơn' },
    { key: 'Pending', label: 'Chờ Xác Nhận' },
    { key: 'Confirmed', label: 'Đã Xác Nhận' },
    { key: 'Preparing', label: 'Đang Chuẩn Bị' },
    { key: 'ReadyForPickup', label: 'Sẵn Sàng Giao' },
    { key: 'Delivering', label: 'Đang Giao Hàng' },
    { key: 'Completed', label: 'Giao Thành Công' },
    { key: 'DeliveryFailed', label: 'Giao Thất Bại' },
    { key: 'Cancelled', label: 'Đã Hủy' },
  ];

  private pollInterval: ReturnType<typeof setInterval> | null = null;

  ngOnInit() {
    this.loadOrders(false);
    this.pollInterval = setInterval(() => this.loadOrders(true), 5000);
  }

  ngOnDestroy() {
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
    }
  }

  async loadOrders(silent = false) {
    if (!silent) this.loading = true;
    try {
      const [data, shipperList] = await Promise.all([
        this.api.getOrders(),
        this.api.getShippers().catch(() => []),
      ]);
      this.orders = data || [];
      this.shippers = shipperList || [];
      if (shipperList && shipperList.length > 0 && this.selectedShipperId === null) {
        this.selectedShipperId = shipperList[0].id;
      }
      if (this.selectedOrder) {
        const updated = this.orders.find((o) => o.id === this.selectedOrder!.id);
        if (updated) this.selectedOrder = updated;
      }
    } catch (err) {
      console.error('Lỗi khi tải đơn hàng:', err);
    } finally {
      if (!silent) this.loading = false;
    }
  }

  async handleAssignSelectedShipper(orderId: number) {
    if (!this.selectedShipperId) {
      alert('Vui lòng chọn shipper phụ trách giao đơn.');
      return;
    }
    this.updatingId = orderId;
    this.actionSuccessMsg = null;
    try {
      await this.api.assignShipper({
        orderId,
        shipperId: Number(this.selectedShipperId),
        notes: this.dispatchNote.trim() || 'Admin phân công shipper giao hàng',
      });
      this.actionSuccessMsg = 'Đã phân công shipper & chuyển đơn sang Sẵn sàng giao hàng!';
      await this.loadOrders();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Lỗi phân công shipper.');
    } finally {
      this.updatingId = null;
      setTimeout(() => {
        this.actionSuccessMsg = null;
      }, 3000);
    }
  }

  async handleUpdateStatus(
    orderId: number,
    newStatus: string,
    paymentStatus?: string,
    customNote?: string
  ) {
    this.updatingId = orderId;
    this.actionSuccessMsg = null;
    try {
      const noteToSend = customNote || `Quản trị viên cập nhật trạng thái thành: ${newStatus}`;
      await this.api.updateOrderStatus(orderId, newStatus, paymentStatus, noteToSend);
      this.actionSuccessMsg = `Đã cập nhật đơn hàng sang trạng thái: ${newStatus}`;
      await this.loadOrders();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Lỗi khi cập nhật trạng thái đơn.');
    } finally {
      this.updatingId = null;
      setTimeout(() => {
        this.actionSuccessMsg = null;
      }, 3000);
    }
  }

  promptCancelOrder(orderId: number) {
    const reason = prompt('Nhập lý do hủy đơn hàng:');
    if (reason) {
      this.handleUpdateStatus(orderId, 'Cancelled', undefined, `Lý do hủy: ${reason}`);
    }
  }

  getTabCount(key: string): number {
    if (key === 'ALL') return this.orders.length;
    if (key === 'Pending') {
      return this.orders.filter((o) => o.status === 'Pending' || o.status === 'PendingConfirmation').length;
    }
    if (key === 'Completed') {
      return this.orders.filter((o) => o.status === 'Completed' || o.status === 'Delivered').length;
    }
    return this.orders.filter((o) => o.status === key).length;
  }

  setFilter(key: string) {
    this.statusFilter = key;
    this.currentPage = 1;
  }

  get filtered(): OrderResponse[] {
    return this.orders.filter((o) => {
      if (this.statusFilter === 'ALL') return true;
      if (this.statusFilter === 'Pending') {
        return o.status === 'Pending' || o.status === 'PendingConfirmation';
      }
      if (this.statusFilter === 'Completed') {
        return o.status === 'Completed' || o.status === 'Delivered';
      }
      return o.status === this.statusFilter;
    });
  }

  get totalPages(): number {
    return Math.ceil(this.filtered.length / this.ITEMS_PER_PAGE) || 1;
  }

  get pageNumbers(): number[] {
    return Array.from({ length: this.totalPages }, (_, i) => i + 1);
  }

  get pagedOrders(): OrderResponse[] {
    return this.filtered.slice(
      (this.currentPage - 1) * this.ITEMS_PER_PAGE,
      this.currentPage * this.ITEMS_PER_PAGE
    );
  }

  prevPage() {
    this.currentPage = Math.max(1, this.currentPage - 1);
  }

  nextPage() {
    this.currentPage = Math.min(this.totalPages, this.currentPage + 1);
  }

  getStatusMeta(status?: string) {
    return getOrderStatusMeta(status);
  }

  getPaymentMeta(paymentStatus?: string, paymentMethod?: string) {
    return getPaymentStatusMeta(paymentStatus, paymentMethod);
  }

  isCod(method?: string): boolean {
    return isCodPayment(method);
  }

  canAssignShipper(order: OrderResponse): boolean {
    return ['Confirmed', 'Preparing', 'ReadyForPickup', 'DeliveryFailed'].includes(order.status);
  }

  isTerminalStatus(status: string): boolean {
    return ['Cancelled', 'Completed', 'Delivered', 'Rejected'].includes(status);
  }

  formatToppings(item: OrderDetailResponse): string {
    if (!item.toppings || item.toppings.length === 0) return '';
    return item.toppings.map((t) => `${t.toppingName} (x${t.quantity})`).join(', ');
  }

  formatDateTime(iso: string): string {
    return new Date(iso).toLocaleString('vi-VN');
  }

  formatVnd(amount: number): string {
    return (amount || 0).toLocaleString('vi-VN') + 'đ';
  }

  printModal() {
    if (typeof window !== 'undefined') {
      window.print();
    }
  }
}
