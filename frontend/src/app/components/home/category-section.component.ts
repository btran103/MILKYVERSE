import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Category } from '../../models';

@Component({
  selector: 'app-category-section',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './category-section.component.html',
})
export class CategorySectionComponent {
  @Input() categories: Category[] = [];

  get visibleCategories(): Category[] {
    return (this.categories || []).filter(Boolean).slice(0, 8);
  }

  getCatId(cat: Category): number {
    return cat.Id ?? cat.id;
  }

  getCatName(cat: Category): string {
    return cat.Name ?? cat.name ?? 'Danh mục';
  }

  getCatDesc(cat: Category): string {
    return cat.Description ?? cat.description ?? '';
  }

  getCatImage(cat: Category): string {
    return cat.ImageUrl ?? cat.imageUrl ?? '/logo.png';
  }
}
