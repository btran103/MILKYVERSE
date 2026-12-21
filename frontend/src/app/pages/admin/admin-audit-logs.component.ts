import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';
import { ApiService } from '../../services/api.service';

interface AuditLogItem {
  id: number;
  actorUserId?: number;
  actorName: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  description: string;
  ipAddress: string;
  createdAt: string;
}

@Component({
  selector: 'app-admin-audit-logs',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  templateUrl: './admin-audit-logs.component.html',
})
export class AdminAuditLogsComponent implements OnInit {
  private api = inject(ApiService);
  private cdr = inject(ChangeDetectorRef);

  logs: AuditLogItem[] = [];
  loading = true;
  error: string | null = null;

  filterRole = '';
  filterAction = '';
  searchQuery = '';

  readonly actionOptions = [
    { value: '', label: 'Tất cả hành động' },
    { value: 'CREATE_ACCOUNT', label: 'Tạo tài khoản' },
    { value: 'UPDATE_USER_ROLE', label: 'Phân quyền tài khoản' },
    { value: 'UPDATE_USER_DETAILS', label: 'Cập nhật tài khoản' },
    { value: 'CREATE_PRODUCT', label: 'Thêm sản phẩm' },
    { value: 'UPDATE_PRODUCT', label: 'Sửa sản phẩm' },
    { value: 'DELETE_PRODUCT', label: 'Xóa sản phẩm' },
    { value: 'UPDATE_ORDER_STATUS', label: 'Cập nhật đơn hàng' },
    { value: 'CANCEL_ORDER', label: 'Hủy đơn hàng' },
    { value: 'ASSIGN_SHIPPER', label: 'Phân công shipper' },
    { value: 'UPDATE_DELIVERY_STATUS', label: 'Cập nhật giao hàng' },
    { value: 'RECONCILE_COD', label: 'Đối soát COD' },
    { value: 'CREATE_INGREDIENT', label: 'Thêm nguyên liệu' },
    { value: 'UPDATE_INGREDIENT', label: 'Sửa nguyên liệu' },
    { value: 'ADJUST_STOCK', label: 'Điều chỉnh tồn kho' },
    { value: 'CREATE_PURCHASE_RECEIPT', label: 'Phiếu nhập kho' },
    { value: 'CREATE_STOCK_AUDIT', label: 'Phiếu kiểm kê kho' },
    { value: 'CREATE_PROMOTION', label: 'Tạo khuyến mãi' },
    { value: 'UPDATE_AI_CONFIG', label: 'Cấu hình AI' },
  ];

  ngOnInit() {
    this.loadLogs();
  }

  async loadLogs() {
    this.loading = true;
    this.error = null;
    try {
      this.logs =
        (await this.api.getAuditLogs({
          role: this.filterRole || undefined,
          action: this.filterAction || undefined,
          search: this.searchQuery.trim() || undefined,
          limit: 200,
        })) || [];
    } catch (err: unknown) {
      this.error = err instanceof Error ? err.message : 'Không thể tải nhật ký thao tác hệ thống.';
    } finally {
      this.loading = false;
      this.cdr.markForCheck();
    }
  }

  getRoleBadgeClass(role: string): string {
    if (role === 'Admin') return 'bg-purple-100 text-purple-800';
    if (role === 'Staff') return 'bg-amber-100 text-amber-800';
    return 'bg-gray-100 text-gray-700';
  }

  formatDate(iso: string): string {
    try {
      return new Date(iso).toLocaleString('vi-VN');
    } catch {
      return iso;
    }
  }
}
