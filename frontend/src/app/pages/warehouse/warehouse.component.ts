import { Component, effect, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { Ingredient, PurchaseReceipt, StockAudit, StockBatch } from '../../models';

interface ReceiptItemForm {
  ingredientId: number;
  quantity: number;
  unitPrice: number;
  batchNumber: string;
  expiryDate: string;
}

@Component({
  selector: 'app-warehouse',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  templateUrl: './warehouse.component.html',
})
export class WarehouseComponent {
  private router = inject(Router);
  private api = inject(ApiService);
  auth = inject(AuthService);

  readonly ITEMS_PER_PAGE = 8;

  activeTab: 'STOCK' | 'FEFO' | 'RECEIPTS' | 'AUDITS' = 'STOCK';
  ingredients: Ingredient[] = [];
  batches: StockBatch[] = [];
  receipts: PurchaseReceipt[] = [];
  audits: StockAudit[] = [];
  loading = true;
  searchQuery = '';
  pageStock = 1;
  pageFefo = 1;
  pageReceipts = 1;
  pageAudits = 1;

  // Modal Create Receipt
  showReceiptModal = false;
  supplierName = '';
  receiptNotes = '';
  receiptItems: ReceiptItemForm[] = [];

  // Modal Create Audit
  showAuditModal = false;
  auditNotes = '';
  auditCounts: Record<number, { actualQty: number; reason: string }> = {};

  msg: { text: string; error?: boolean } | null = null;
  submitting = false;

  readonly tabs: { key: 'STOCK' | 'FEFO' | 'RECEIPTS' | 'AUDITS'; label: string; icon: string }[] = [
    { key: 'STOCK', label: 'Tồn Kho Hiện Tại (All Items)', icon: 'boxes' },
    { key: 'FEFO', label: 'Quản Lý Lô Hàng FEFO (Hạn Sử Dụng)', icon: 'calendar' },
    { key: 'RECEIPTS', label: 'Lịch Sử Phiếu Nhập Kho', icon: 'file-text' },
    { key: 'AUDITS', label: 'Lịch Sử Kiểm Kê & Cân Kho', icon: 'clipboard-check' },
  ];

  private hasLoaded = false;

  constructor() {
    effect(() => {
      const isLoading = this.auth.isLoading();
      const user = this.auth.user();
      const isWarehouse = this.auth.isWarehouse();

      if (!isLoading && (!user || !isWarehouse)) {
        this.router.navigate(['/auth/login'], { queryParams: { redirect: '/warehouse' } });
      } else if (!isLoading && user && isWarehouse && !this.hasLoaded) {
        this.hasLoaded = true;
        this.loadData();
      }
    });
  }

  async loadData() {
    this.loading = true;
    try {
      const [ings, bat, rec, aud] = await Promise.all([
        this.api.getIngredients(),
        this.api.getStockBatches(),
        this.api.getPurchaseReceipts(),
        this.api.getStockAudits(),
      ]);
      this.ingredients = ings || [];
      this.batches = bat || [];
      this.receipts = rec || [];
      this.audits = aud || [];

      if (ings) {
        const counts: Record<number, { actualQty: number; reason: string }> = {};
        ings.forEach((i) => {
          counts[i.id] = { actualQty: i.currentStock, reason: 'Khớp thực tế' };
        });
        this.auditCounts = counts;
      }
    } catch (err) {
      console.error('Lỗi khi tải dữ liệu kho:', err);
    } finally {
      this.loading = false;
    }
  }

  private defaultExpiryDate(): string {
    return new Date(Date.now() + 90 * 86400000).toISOString().split('T')[0];
  }

  handleOpenReceiptModal() {
    if (this.ingredients.length > 0) {
      this.receiptItems = [
        {
          ingredientId: this.ingredients[0].id,
          quantity: 100,
          unitPrice: this.ingredients[0].unitCost || 5000,
          batchNumber: `LOT-${Date.now().toString().slice(-6)}`,
          expiryDate: this.defaultExpiryDate(),
        },
      ];
    }
    this.showReceiptModal = true;
  }

  handleAddReceiptItem() {
    if (this.ingredients.length > 0) {
      this.receiptItems = [
        ...this.receiptItems,
        {
          ingredientId: this.ingredients[0].id,
          quantity: 100,
          unitPrice: this.ingredients[0].unitCost || 5000,
          batchNumber: `LOT-${Date.now().toString().slice(-6)}`,
          expiryDate: this.defaultExpiryDate(),
        },
      ];
    }
  }

  handleRemoveReceiptItem(index: number) {
    this.receiptItems = this.receiptItems.filter((_, i) => i !== index);
  }

  async handleSubmitReceipt() {
    if (this.receiptItems.length === 0) return;
    this.submitting = true;
    this.msg = null;
    try {
      await this.api.createPurchaseReceipt({
        supplierName: this.supplierName,
        notes: this.receiptNotes,
        items: this.receiptItems.map((it) => ({
          ...it,
          ingredientId: Number(it.ingredientId),
          quantity: Number(it.quantity) || 0,
          unitPrice: Number(it.unitPrice) || 0,
        })),
      });
      this.msg = { text: 'Nhập kho thành công và cập nhật lô FEFO mới!' };
      this.showReceiptModal = false;
      this.supplierName = '';
      this.receiptNotes = '';
      this.loadData();
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'Nhập kho thất bại.';
      this.msg = { text: errorMsg, error: true };
    } finally {
      this.submitting = false;
    }
  }

  async handleSubmitAudit() {
    this.submitting = true;
    this.msg = null;
    try {
      const itemsPayload = Object.entries(this.auditCounts).map(([ingId, data]) => ({
        ingredientId: parseInt(ingId, 10),
        actualQuantity: Number(data.actualQty) || 0,
        reason: data.reason || 'Kiểm kê định kỳ',
      }));

      await this.api.createStockAudit({
        notes: this.auditNotes,
        items: itemsPayload,
      });
      this.msg = { text: 'Hoàn tất kiểm kê kho và cân bằng tồn kho thành công!' };
      this.showAuditModal = false;
      this.auditNotes = '';
      this.loadData();
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'Kiểm kê kho thất bại.';
      this.msg = { text: errorMsg, error: true };
    } finally {
      this.submitting = false;
    }
  }

  get lowStockCount(): number {
    return this.ingredients.filter((i) => i.currentStock <= i.minAlertThreshold).length;
  }

  get expiredBatchesCount(): number {
    return this.batches.filter((b) => b.isExpired).length;
  }

  get nearExpiryBatchesCount(): number {
    return this.batches.filter((b) => b.isNearExpiry).length;
  }

  // Stock pagination
  get filteredIngredients(): Ingredient[] {
    if (!this.searchQuery) return this.ingredients;
    const q = this.searchQuery.toLowerCase();
    return this.ingredients.filter((i) => i.name.toLowerCase().includes(q));
  }

  get stockTotalPages(): number {
    return Math.ceil(this.filteredIngredients.length / this.ITEMS_PER_PAGE) || 1;
  }

  get stockPageNumbers(): number[] {
    return Array.from({ length: this.stockTotalPages }, (_, i) => i + 1);
  }

  get pagedIngredients(): Ingredient[] {
    return this.filteredIngredients.slice(
      (this.pageStock - 1) * this.ITEMS_PER_PAGE,
      this.pageStock * this.ITEMS_PER_PAGE
    );
  }

  // FEFO pagination
  get fefoTotalPages(): number {
    return Math.ceil(this.batches.length / this.ITEMS_PER_PAGE) || 1;
  }

  get fefoPageNumbers(): number[] {
    return Array.from({ length: this.fefoTotalPages }, (_, i) => i + 1);
  }

  get pagedBatches(): StockBatch[] {
    return this.batches.slice(
      (this.pageFefo - 1) * this.ITEMS_PER_PAGE,
      this.pageFefo * this.ITEMS_PER_PAGE
    );
  }

  // Receipts pagination
  get receiptsTotalPages(): number {
    return Math.ceil(this.receipts.length / this.ITEMS_PER_PAGE) || 1;
  }

  get receiptsPageNumbers(): number[] {
    return Array.from({ length: this.receiptsTotalPages }, (_, i) => i + 1);
  }

  get pagedReceipts(): PurchaseReceipt[] {
    return this.receipts.slice(
      (this.pageReceipts - 1) * this.ITEMS_PER_PAGE,
      this.pageReceipts * this.ITEMS_PER_PAGE
    );
  }

  // Audits pagination
  get auditsTotalPages(): number {
    return Math.ceil(this.audits.length / this.ITEMS_PER_PAGE) || 1;
  }

  get auditsPageNumbers(): number[] {
    return Array.from({ length: this.auditsTotalPages }, (_, i) => i + 1);
  }

  get pagedAudits(): StockAudit[] {
    return this.audits.slice(
      (this.pageAudits - 1) * this.ITEMS_PER_PAGE,
      this.pageAudits * this.ITEMS_PER_PAGE
    );
  }

  getAuditQty(ing: Ingredient): number {
    return this.auditCounts[ing.id]?.actualQty ?? ing.currentStock;
  }

  setAuditQty(ing: Ingredient, val: number) {
    const existing = this.auditCounts[ing.id] || { actualQty: ing.currentStock, reason: '' };
    this.auditCounts[ing.id] = { ...existing, actualQty: Number(val) || 0 };
  }

  getAuditVariance(ing: Ingredient): number {
    return this.getAuditQty(ing) - ing.currentStock;
  }

  formatNum(v: number): string {
    return (v || 0).toLocaleString('vi-VN');
  }

  formatDate(iso: string): string {
    return new Date(iso).toLocaleDateString('vi-VN');
  }

  formatDateTime(iso: string): string {
    return new Date(iso).toLocaleString('vi-VN');
  }

  prevStockPage() {
    this.pageStock = Math.max(1, this.pageStock - 1);
  }

  nextStockPage() {
    this.pageStock = Math.min(this.stockTotalPages, this.pageStock + 1);
  }

  prevFefoPage() {
    this.pageFefo = Math.max(1, this.pageFefo - 1);
  }

  nextFefoPage() {
    this.pageFefo = Math.min(this.fefoTotalPages, this.pageFefo + 1);
  }

  prevReceiptsPage() {
    this.pageReceipts = Math.max(1, this.pageReceipts - 1);
  }

  nextReceiptsPage() {
    this.pageReceipts = Math.min(this.receiptsTotalPages, this.pageReceipts + 1);
  }

  prevAuditsPage() {
    this.pageAudits = Math.max(1, this.pageAudits - 1);
  }

  nextAuditsPage() {
    this.pageAudits = Math.min(this.auditsTotalPages, this.pageAudits + 1);
  }
}
