import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import {
  AIChatMessage,
  AIClientAction,
  AIDrinkCustomizationCard,
  AIRecipeCard,
  CartItem,
  Ingredient,
  SuggestedDrink,
} from '../../models';
import { CartService } from '../../services/cart.service';
import { getDistinctOrderItemImage } from '../../utils/order-image';

export interface MarkdownToken {
  type: 'text' | 'bold' | 'code' | 'link' | 'ext-link';
  text: string;
  href?: string;
}

export interface MarkdownLine {
  empty: boolean;
  tokens: MarkdownToken[];
}

@Component({
  selector: 'app-agent-cards',
  standalone: true,
  imports: [CommonModule, RouterLink, LucideAngularModule],
  templateUrl: './agent-cards.component.html',
})
export class AgentCardsComponent {
  private cart = inject(CartService);

  @Input() message!: AIChatMessage;
  @Input() compact = false;
  @Input() quickAddedId: number | null = null;

  @Output() promptClick = new EventEmitter<string>();
  @Output() addSuccess = new EventEmitter<string>();
  @Output() addDrinkToCart = new EventEmitter<SuggestedDrink>();
  @Output() addRecipeToCart = new EventEmitter<AIRecipeCard>();
  @Output() addCustomToCart = new EventEmitter<AIDrinkCustomizationCard>();
  @Output() saveFavoriteRecipe = new EventEmitter<AIRecipeCard>();
  @Output() linkClick = new EventEmitter<void>();

  localQuickAddedId: number | null = null;

  get hasSaveFavoriteHandler(): boolean {
    return this.saveFavoriteRecipe.observed;
  }

  get effectiveQuickAddedId(): number | null {
    return this.quickAddedId ?? this.localQuickAddedId;
  }

  formatVnd(value: unknown): string {
    const num = Number(value) || 0;
    return num.toLocaleString('vi-VN') + 'đ';
  }

  formatNum(value: unknown): string {
    const num = Number(value) || 0;
    return num.toLocaleString('vi-VN');
  }

  getToolsText(): string {
    if (!this.message?.executedTools?.length) return '';
    return this.message.executedTools.map((t) => t.toolName).join(' ➔ ');
  }

  getDrinkImage(drink: SuggestedDrink, idx: number): string {
    return getDistinctOrderItemImage(
      {
        id: drink.productId || idx + 1,
        productId: drink.productId,
        productName: drink.name,
        imageUrl: drink.imageUrl,
      },
      idx
    );
  }

  onDrinkImgError(event: Event) {
    const target = event.target as HTMLImageElement | null;
    if (target && !target.src.includes('tra-sua-tran-chau-den')) {
      target.src = '/images/products/tra-sua-tran-chau-den.jpeg';
    }
  }

  getDrinkLink(drink: SuggestedDrink): string {
    return drink.slug === 'diy' ? '/diy' : `/menu/${drink.slug || ''}`;
  }

  isDrinkAdded(drink: SuggestedDrink): boolean {
    return this.effectiveQuickAddedId === (drink.productId || 1);
  }

  getCartToppingsText(item: CartItem): string {
    if (!item.toppings || item.toppings.length === 0) return '';
    return item.toppings.map((t) => t.name).join(', ');
  }

  getHighlightedIngredients(list?: Ingredient[]): Ingredient[] {
    return (list || []).slice(0, 6);
  }

  getActionPrice(action: AIClientAction): string {
    const p = action.payload || {};
    return this.formatVnd(p['totalPrice'] || p['unitPrice'] || 0);
  }

  getActionUnitPrice(action: AIClientAction): string {
    const p = action.payload || {};
    return this.formatVnd(p['unitPrice'] || 0);
  }

  getActionDiscount(action: AIClientAction): string {
    const p = action.payload || {};
    return this.formatVnd(p['discountAmount'] || 0);
  }

  parseMarkdownLines(content: string): MarkdownLine[] {
    const lines = (content || '').split('\n');
    const tokenRegex = /(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*|`[^`]+`)/g;

    return lines.map((line) => {
      if (!line.trim()) {
        return { empty: true, tokens: [] };
      }

      const parts = line.split(tokenRegex);
      const tokens: MarkdownToken[] = [];

      for (const part of parts) {
        if (!part) continue;

        const linkMatch = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
        if (linkMatch) {
          const label = linkMatch[1];
          const href = linkMatch[2];
          if (href.startsWith('/')) {
            tokens.push({ type: 'link', text: label, href });
          } else if (href.startsWith('http://') || href.startsWith('https://')) {
            tokens.push({ type: 'ext-link', text: label, href });
          } else {
            tokens.push({ type: 'text', text: label });
          }
          continue;
        }

        if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
          tokens.push({ type: 'bold', text: part.slice(2, -2) });
          continue;
        }

        if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
          tokens.push({ type: 'code', text: part.slice(1, -1) });
          continue;
        }

        tokens.push({ type: 'text', text: part });
      }

      return { empty: false, tokens };
    });
  }

  handleAddDrink(drink: SuggestedDrink) {
    if (this.addDrinkToCart.observed) {
      this.addDrinkToCart.emit(drink);
      return;
    }

    const id = drink.productId || 1;
    const isFood = drink.productType === 'FOOD';
    const ok = this.cart.addItem(
      {
        productId: id,
        name: drink.name,
        imageUrl: drink.imageUrl,
        itemType: (drink.productType as 'DRINK' | 'FOOD' | 'COMBO') || 'DRINK',
        size: isFood ? 'Standard' : 'M',
        sugarLevel: isFood ? '' : drink.sugarRecommend || '50%',
        iceLevel: isFood ? '' : drink.iceRecommend || '70%',
        unitPrice: drink.estimatedPrice,
        quantity: 1,
        totalPrice: drink.estimatedPrice,
        isCustomDIY: false,
        customNotes: `Được Milky AI gợi ý (${drink.sugarRecommend || '50%'}, ${drink.iceRecommend || '70%'})`,
        toppings: [],
      },
      true
    );

    if (ok) {
      this.localQuickAddedId = id;
      setTimeout(() => {
        if (this.localQuickAddedId === id) {
          this.localQuickAddedId = null;
        }
      }, 2000);
      this.addSuccess.emit(`✅ Đã thêm ${drink.name} vào giỏ!`);
    }
  }

  handleAddRecipe(recipe: AIRecipeCard) {
    if (this.addRecipeToCart.observed) {
      this.addRecipeToCart.emit(recipe);
      return;
    }

    const ok = this.cart.addItem(
      {
        name: recipe.recipeName,
        imageUrl: '/images/products/tra-o-long-kem-cheese.jpeg',
        itemType: 'DRINK',
        size: recipe.size || 'M',
        sugarLevel: recipe.sugarLevel || '50%',
        iceLevel: recipe.iceLevel || '70%',
        unitPrice: recipe.unitPrice,
        quantity: 1,
        totalPrice: recipe.unitPrice,
        isCustomDIY: true,
        customNotes: `DIY AI: ${recipe.teaBaseName} x ${recipe.milkName}`,
        toppings: (recipe.toppings || []).map((t) => ({
          toppingId: t.id || 1,
          name: t.name,
          price: t.price,
          quantity: 1,
        })),
      },
      true
    );

    if (ok) {
      this.addSuccess.emit(`✅ Đã thêm công thức ${recipe.recipeName} vào giỏ!`);
    }
  }

  handleAddCustom(custom: AIDrinkCustomizationCard) {
    if (this.addCustomToCart.observed) {
      this.addCustomToCart.emit(custom);
      return;
    }

    const ok = this.cart.addItem(
      {
        productId: custom.productId,
        name: custom.productName,
        imageUrl: custom.imageUrl || '/images/products/tra-sua-tran-chau-den.jpeg',
        itemType: 'DRINK',
        size: custom.size || 'M',
        sugarLevel: custom.sugarLevel || '50%',
        iceLevel: custom.iceLevel || '70%',
        unitPrice: custom.unitPrice,
        quantity: custom.quantity || 1,
        totalPrice: custom.totalPrice,
        isCustomDIY: custom.isCustomDIY,
        customNotes: custom.breakdown?.join(' | '),
        toppings: (custom.selectedToppings || []).map((t) => ({
          toppingId: t.id || 1,
          name: t.name,
          price: t.price,
          quantity: 1,
        })),
      },
      true
    );

    if (ok) {
      this.addSuccess.emit(`✅ Đã thêm ${custom.productName} vào giỏ!`);
    }
  }

  handleSaveFavorite(recipe: AIRecipeCard) {
    this.saveFavoriteRecipe.emit(recipe);
  }

  onLinkClick() {
    this.linkClick.emit();
  }

  onPromptClick(prompt: string) {
    this.promptClick.emit(prompt);
  }
}
