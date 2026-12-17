import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';
import { ApiService } from '../../services/api.service';
import { Ingredient } from '../../models';

@Component({
  selector: 'app-admin-inventory',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  templateUrl: './admin-inventory.component.html',
})
export class AdminInventoryComponent implements OnInit {
  private api = inject(ApiService);

  ingredients: Ingredient[] = [];
  loading = true;

  // Modal State
  modalOpen = false;
  selectedIngredient: Ingredient | null = null;
  adjustType: 'IMPORT' | 'EXPORT' | 'ADJUST' = 'IMPORT';
  quantity = 1000;
  note = '';
  submitting = false;

  ngOnInit() {
    this.loadData();
  }

  async loadData() {
    this.loading = true;
    try {
      const data = await this.api.getIngredients();
      this.ingredients = data || [];
    } catch (err) {
      console.error('Lỗi khi tải kho:', err);
    } finally {
      this.loading = false;
    }
  }

  handleOpenAdjust(ing: Ingredient, type: 'IMPORT' | 'EXPORT') {
    this.selectedIngredient = ing;
    this.adjustType = type;
    this.quantity = type === 'IMPORT' ? 2000 : 500;
    this.note =
      type === 'IMPORT' ? 'Nhập kho định kỳ từ nhà cung ứng' : 'Xuất hao hụt / pha chế';
    this.modalOpen = true;
  }

  async handleSubmit() {
    if (!this.selectedIngredient) return;

    this.submitting = true;
    try {
      await this.api.adjustStock(
        this.selectedIngredient.id,
        this.adjustType,
        Number(this.quantity) || 0,
        this.note
      );
      this.modalOpen = false;
      this.loadData();
    } catch {
      alert('Lỗi khi cập nhật kho.');
    } finally {
      this.submitting = false;
    }
  }

  formatNum(v: number): string {
    return (v || 0).toLocaleString('vi-VN');
  }
}
