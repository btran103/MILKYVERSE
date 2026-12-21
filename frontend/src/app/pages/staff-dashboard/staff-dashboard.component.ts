import { ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { Ingredient, OrderDetailResponse, OrderResponse } from '../../models';

interface StaffDashboardData {
  pendingCount: number;
  confirmedCount: number;
  preparingCount: number;
  readyCount: number;
  deliveringCount: number;
  completedTodayCount: number;
  unpaidCount: number;
  lowStockCount: number;
  totalIngredients: number;
  lowStockIngredients: Ingredient[];
  activeOrders: OrderResponse[];
}

@Component({
  selector: 'app-staff-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink, LucideAngularModule],
  templateUrl: './staff-dashboard.component.html',
})
export class StaffDashboardComponent implements OnInit, OnDestroy {
  private api = inject(ApiService);
  private cdr = inject(ChangeDetectorRef);
  readonly auth = inject(AuthService);

  data: StaffDashboardData | null = null;
  loading = true;
  error: string | null = null;
  actionLoadingId: number | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;

  readonly modules = [
    {
      title: 'Quầy POS & Thu Ngân',
      desc: 'Tạo đơn tại quầy, kiểm tra thanh toán VietQR tự động, xác nhận thu tiền mặt và chat hỗ trợ khách hàng.',
      href: '/counter',
      icon: 'store',
      color: 'bg-amber-50 text-amber-800 border-amber-200',
    },
    {
      title: 'Bếp & Pha Chế (KDS)',
      desc: 'Theo dõi quá trình pha chế, xem chi tiết topping, mức đường, mức đá, ghi chú và báo hoàn tất món.',
      href: '/staff',
      icon: 'chef-hat',
      color: 'bg-[#FAF7F2] text-[#6F4E37] border-[#EFE6DC]',
    },
    {
      title: 'Kho Nguyên Liệu & Kiểm Kê',
      desc: 'Theo dõi tồn kho, hạn sử dụng lô FEFO, nhập kho và kiểm kê nguyên liệu trong phạm vi được cấp quyền.',
      href: '/warehouse',
      icon: 'boxes',
      color: 'bg-blue-50 text-blue-800 border-blue-200',
    },
    {
      title: 'Hỗ Trợ Giao Hàng & COD',
      desc: 'Nhận đơn sẵn sàng giao, cập nhật trạng thái vận chuyển, xác nhận giao thành công và thu hộ COD.',
      href: '/delivery',
      icon: 'truck',
      color: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    },
  ];

  ngOnInit() {
    this.loadDashboard();
    this.pollTimer = setInterval(() => this.loadDashboard(true), 10000);
  }

  ngOnDestroy() {
    if (this.pollTimer) clearInterval(this.pollTimer);
  }

  async loadDashboard(silent = false) {
    if (!silent) this.loading = true;
    this.error = null;
    try {
      this.data = await this.api.getStaffDashboard();
    } catch (err: unknown) {
      if (!silent) {
        this.error = err instanceof Error ? err.message : 'Không thể tải dữ liệu bảng điều khiển nhân viên.';
      }
    } finally {
      this.loading = false;
      this.cdr.markForCheck();
    }
  }

  async quickAdvanceStatus(order: OrderResponse, nextStatus: string, note: string) {
    this.actionLoadingId = order.id;
    try {
      await this.api.updateOrderStatus(order.id, nextStatus, undefined, note);
      await this.loadDashboard(true);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái đơn.');
    } finally {
      this.actionLoadingId = null;
      this.cdr.markForCheck();
    }
  }

  formatToppings(item: OrderDetailResponse): string {
    if (!item.toppings || item.toppings.length === 0) return 'Không topping';
    return item.toppings.map((t) => `${t.toppingName}${t.quantity > 1 ? ` x${t.quantity}` : ''}`).join(', ');
  }

  formatVnd(amount: number): string {
    return (amount || 0).toLocaleString('vi-VN') + 'đ';
  }

  isPaid(o: OrderResponse): boolean {
    return o.paymentStatus === 'Paid' || o.paymentStatus === 'Success';
  }
}
