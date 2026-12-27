import { CommonModule } from '@angular/common';
import {
  ChangeDetectorRef,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  ViewChild,
  inject,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { Subscription } from 'rxjs';
import { filter } from 'rxjs/operators';
import {
  AIChatMessage,
  AIDrinkCustomizationCard,
  AIRecipeCard,
  AIStatusResponse,
  SuggestedDrink,
} from '../../models';
import { ApiService } from '../../services/api.service';
import { CartService } from '../../services/cart.service';
import { AgentCardsComponent } from '../ai/agent-cards.component';

const WIDGET_PROMPTS = [
  '💸 Có 40k uống trà sữa ít ngọt có trân châu',
  '🍵 Thêm 2 ly trà sữa matcha (1 ít đường, 1 bình thường)',
  '🧪 Tự pha Ô long sữa yến mạch Size L 30% đường',
  '🍯 Đang bị ho / đau họng uống gì ấm?',
  '🛒 Xem giỏ hàng của tôi',
  '📦 Kiểm tra đơn hàng của tôi',
];

@Component({
  selector: 'app-ai-barista-widget',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, LucideAngularModule, AgentCardsComponent],
  templateUrl: './ai-barista-widget.component.html',
})
export class AiBaristaWidgetComponent implements OnInit, OnDestroy {
  private router = inject(Router);
  private api = inject(ApiService);
  private cart = inject(CartService);
  private cdr = inject(ChangeDetectorRef);

  @ViewChild('messagesEnd') messagesEnd?: ElementRef<HTMLDivElement>;

  private navSub?: Subscription;

  pathname = '/';
  isOpen = false;
  aiStatus: AIStatusResponse | null = null;
  messages: AIChatMessage[] = [
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Xin chào! Mình là **MILKY AI BARISTA** ✨ — AI Agent của MilkyVerse. Mình có thể tìm đồ uống theo ngân sách, tự phối công thức DIY, thêm món vào giỏ hàng hoặc kiểm tra đơn giúp bạn ngay tại đây!',
      isAiModelLive: true,
      modelName: 'MILKY AI AGENT',
      timestamp: new Date().toISOString(),
    },
  ];

  inputMessage = '';
  loading = false;
  sessionId?: number;
  quickAddedId: number | null = null;
  showTooltip = true;
  toastText: string | null = null;
  prompts: string[] = [...WIDGET_PROMPTS];

  get isDedicatedPage(): boolean {
    return this.pathname === '/ai-barista';
  }

  ngOnInit() {
    this.pathname = this.cleanPath(this.router.url);
    this.navSub = this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((e) => {
        this.pathname = this.cleanPath(e.urlAfterRedirects || e.url);
        this.isOpen = false;
      });
  }

  ngOnDestroy() {
    this.navSub?.unsubscribe();
  }

  private cleanPath(url: string): string {
    return (url || '/').split('?')[0].split('#')[0] || '/';
  }

  private scrollToBottom() {
    setTimeout(() => {
      this.messagesEnd?.nativeElement?.scrollIntoView({ behavior: 'smooth' });
    }, 30);
  }

  toggleOpen() {
    this.isOpen = !this.isOpen;
    if (this.isOpen) {
      this.showTooltip = false;
      this.scrollToBottom();
      if (typeof window !== 'undefined') {
        localStorage.removeItem('milky_ai_api_key');
        localStorage.removeItem('milky_ai_provider');
      }
      this.api
        .getAIStatus()
        .then((st) => {
          this.aiStatus = st;
          this.cdr.detectChanges();
        })
        .catch(() => {});
    }
  }

  closeWidget() {
    this.isOpen = false;
  }

  dismissTooltip(event: Event) {
    event.stopPropagation();
    this.showTooltip = false;
  }

  showToast(text: string) {
    this.toastText = text;
    this.cdr.detectChanges();
    setTimeout(() => {
      if (this.toastText === text) {
        this.toastText = null;
        this.cdr.detectChanges();
      }
    }, 3000);
  }

  async handleSend(messageText?: string) {
    const textToSend = messageText ?? this.inputMessage;
    if (!textToSend.trim() || this.loading) return;

    const userMsg: AIChatMessage = {
      id: 'u_' + Date.now(),
      role: 'user',
      content: textToSend.trim(),
      timestamp: new Date().toISOString(),
    };

    this.messages = [...this.messages, userMsg];
    this.inputMessage = '';
    this.loading = true;
    this.cdr.detectChanges();
    this.scrollToBottom();

    try {
      const res = await this.api.sendAIChat(
        textToSend.trim(),
        this.sessionId,
        this.cart.items()
      );
      this.sessionId = res.sessionId;

      if (res.cartAction && Array.isArray(res.cartAction.currentCart)) {
        this.cart.syncCartFromAgent(res.cartAction.currentCart);
      }

      if (res.actions && res.actions.length > 0) {
        const addedNames: string[] = [];
        for (const act of res.actions) {
          if (act.type === 'ADD_TO_CART' && act.payload) {
            const p = act.payload;
            addedNames.push(`${p['quantity'] || 1}x ${p['name']}`);
            if (!res.cartAction) {
              this.cart.addItem(
                {
                  productId: p['productId'],
                  name: p['name'],
                  imageUrl: p['imageUrl'],
                  itemType: p['itemType'] || 'DRINK',
                  size: p['size'] || 'M',
                  sugarLevel: p['sugarLevel'] ?? '50%',
                  iceLevel: p['iceLevel'] ?? '70%',
                  unitPrice: Number(p['unitPrice']) || 0,
                  quantity: Number(p['quantity']) || 1,
                  totalPrice: Number(p['totalPrice']) || Number(p['unitPrice']) || 0,
                  isCustomDIY: Boolean(p['isCustomDIY']),
                  customNotes: p['customNotes'] || '',
                  toppings: Array.isArray(p['toppings']) ? p['toppings'] : [],
                },
                true
              );
            }
          } else if (act.type === 'APPLY_COUPON' && act.payload?.['code']) {
            if (typeof window !== 'undefined') {
              localStorage.setItem('milky_pending_promo', act.payload['code']);
            }
            this.showToast(`🎟️ Đã áp mã ${act.payload['code']}`);
          }
        }
        if (addedNames.length > 0) {
          this.showToast(`✅ Đã thêm ${addedNames.join(', ')} vào giỏ!`);
        }
      }

      if (res.suggestedPrompts && res.suggestedPrompts.length > 0) {
        this.prompts = res.suggestedPrompts;
      }

      const assistantMsg: AIChatMessage = {
        id: 'a_' + Date.now(),
        role: 'assistant',
        content: res.reply,
        suggestedDrinks: res.suggestedDrinks || [],
        actions: res.actions || [],
        recipes: res.recipes || [],
        customizations: res.customizations || [],
        cartAction: res.cartAction,
        orders: res.orders || [],
        payment: res.payment,
        inventoryReport: res.inventoryReport,
        adminAnalytics: res.adminAnalytics,
        executedTools: res.executedTools || [],
        isAiModelLive: res.isAiModelLive,
        modelName: res.modelName,
        apiError: res.apiError,
        timestamp: new Date().toISOString(),
      };

      this.messages = [...this.messages, assistantMsg];
    } catch (err: unknown) {
      const errMsg =
        err instanceof Error ? err.message : 'Đã có lỗi kết nối trợ lý AI.';
      this.messages = [
        ...this.messages,
        {
          id: 'err_' + Date.now(),
          role: 'assistant',
          content: `Milky tạm thời gặp trục trặc: ${errMsg}. Bạn thử lại sau chút nha!`,
          timestamp: new Date().toISOString(),
        },
      ];
    } finally {
      this.loading = false;
      this.cdr.detectChanges();
      this.scrollToBottom();
    }
  }

  handleQuickAddDrink(drink: SuggestedDrink) {
    const id = drink.productId || 1;
    const isFood = drink.productType === 'FOOD';
    const success = this.cart.addItem(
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

    if (success) {
      this.quickAddedId = id;
      this.cdr.detectChanges();
      setTimeout(() => {
        if (this.quickAddedId === id) {
          this.quickAddedId = null;
          this.cdr.detectChanges();
        }
      }, 2000);
    }
  }

  handleAddRecipe(recipe: AIRecipeCard) {
    this.cart.addItem(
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
  }

  handleAddCustom(custom: AIDrinkCustomizationCard) {
    this.cart.addItem(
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
  }
}
