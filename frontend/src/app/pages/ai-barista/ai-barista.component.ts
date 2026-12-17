import { CommonModule } from '@angular/common';
import {
  Component,
  ElementRef,
  OnInit,
  ViewChild,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { AgentCardsComponent } from '../../components/ai/agent-cards.component';
import {
  AIChatMessage,
  AIConversationSummary,
  AIStatusResponse,
  FavoriteRecipe,
} from '../../models';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { CartService } from '../../services/cart.service';

const DEFAULT_PROMPTS = [
  '💸 Tôi có 40.000đ, muốn uống trà sữa ít ngọt, có trân châu',
  '🍵 Thêm cho tôi 2 ly trà sữa matcha, 1 ly ít đường và 1 ly bình thường',
  '🧪 Tự pha 1 ly Ô long sữa yến mạch Size L 30% đường thêm trân châu hoàng kim',
  '🍯 Đang bị ho / đau họng thì nên uống món gì ấm?',
  '🌙 Món uống buổi tối không lo mất ngủ (0% caffeine)',
  '🛒 Xem giỏ hàng hiện tại của tôi',
  '📦 Kiểm tra trạng thái đơn hàng gần nhất của tôi',
];

@Component({
  selector: 'app-ai-barista',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, LucideAngularModule, AgentCardsComponent],
  templateUrl: './ai-barista.component.html',
})
export class AiBaristaComponent implements OnInit {
  private api = inject(ApiService);
  private cart = inject(CartService);
  readonly auth = inject(AuthService);

  @ViewChild('messagesEnd') messagesEndRef?: ElementRef<HTMLDivElement>;

  messages = signal<AIChatMessage[]>([this.createWelcomeMessage()]);
  inputMessage = '';
  loading = signal(false);
  sessionId = signal<number | undefined>(undefined);
  suggestedPrompts = signal<string[]>(DEFAULT_PROMPTS);

  conversations = signal<AIConversationSummary[]>([]);
  favoriteRecipes = signal<FavoriteRecipe[]>([]);
  toastMsg = signal<string | null>(null);
  aiStatus = signal<AIStatusResponse | null>(null);
  verifyingApi = signal(false);
  showApiConfigModal = signal(false);
  apiKeyInput = '';
  savingApiKey = signal(false);
  apiConfigFeedback = signal<{ ok: boolean; text: string } | null>(null);

  readonly isAdmin = computed(() => this.auth.user()?.role === 'Admin');

  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    effect(() => {
      // React to user changes to reload conversations and favorites
      this.auth.user();
      this.loadConversationsAndFavorites();
    });
  }

  ngOnInit() {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('milky_ai_api_key');
      localStorage.removeItem('milky_ai_provider');
    }

    this.api
      .getAIStatus()
      .then((st) => this.aiStatus.set(st))
      .catch(() => {});
  }

  private createWelcomeMessage(): AIChatMessage {
    return {
      id: 'welcome',
      role: 'assistant',
      content:
        'Xin chào bạn! Mình là **MILKY AI BARISTA** — AI Agent của ngân hà **MilkyVerse** 🌟.\n\nMình có khả năng sử dụng **Function Calling** để trực tiếp tìm kiếm thực đơn 213 món, lọc theo ngân sách & khẩu vị, thiết kế công thức DIY Drink Studio, kiểm tra mã giảm giá, thêm món vào giỏ hàng và tra cứu trạng thái đơn hàng của bạn!',
      isAiModelLive: true,
      modelName: 'MILKY AI BARISTA AGENT',
      timestamp: new Date().toISOString(),
    };
  }

  private scrollToBottom() {
    setTimeout(() => {
      this.messagesEndRef?.nativeElement?.scrollIntoView({ behavior: 'smooth' });
    }, 50);
  }

  showToast(msg: string) {
    this.toastMsg.set(msg);
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toastMsg.set(null), 3000);
  }

  formatVnd(amount: number): string {
    return (amount || 0).toLocaleString('vi-VN') + 'đ';
  }

  getMessageLines(content: string): string[] {
    return (content || '').split('\n');
  }

  formatLineBold(line: string): string {
    return line.replace(/\*\*([^*]+)\*\*/g, '$1');
  }

  async loadConversationsAndFavorites() {
    try {
      const [convs, favs] = await Promise.all([
        this.api.getAIConversations().catch(() => []),
        this.api.getFavoriteRecipes(this.sessionId()).catch(() => []),
      ]);
      if (Array.isArray(convs)) this.conversations.set(convs);
      if (Array.isArray(favs)) this.favoriteRecipes.set(favs);
    } catch {
      // Ignore if guest
    }
  }

  async handleVerifyApi() {
    this.verifyingApi.set(true);
    try {
      const verified = await this.api.verifyAIConnection();
      this.aiStatus.set(verified);
      this.showToast(
        verified.isLiveVerified
          ? `✅ ${verified.statusNote || 'Kết nối API trực tiếp thành công!'}`
          : `⚠️ ${verified.statusNote || 'Chưa xác thực được kết nối API.'}`
      );
    } catch (err: unknown) {
      this.showToast(err instanceof Error ? err.message : 'Lỗi kiểm tra kết nối API.');
    } finally {
      this.verifyingApi.set(false);
    }
  }

  openApiConfigModal() {
    this.apiConfigFeedback.set(null);
    this.showApiConfigModal.set(true);
  }

  async handleSaveApiKey(e: Event) {
    e.preventDefault();
    this.savingApiKey.set(true);
    this.apiConfigFeedback.set(null);
    try {
      const updated = await this.api.configureAIApiKey({ apiKey: this.apiKeyInput.trim() });
      this.aiStatus.set(updated);
      this.apiKeyInput = '';
      if (!updated.isConfigured) {
        this.apiConfigFeedback.set({
          ok: true,
          text: 'Đã xóa API Key, chuyển về Local Agent Engine.',
        });
      } else if (updated.isLiveVerified) {
        this.apiConfigFeedback.set({
          ok: true,
          text:
            updated.statusNote ||
            `Đã kết nối thành công tới ${updated.provider} (${updated.activeModel})!`,
        });
      } else {
        this.apiConfigFeedback.set({
          ok: false,
          text:
            updated.statusNote ||
            'Đã lưu key nhưng kiểm tra kết nối trực tiếp chưa thành công.',
        });
      }
    } catch (err: unknown) {
      this.apiConfigFeedback.set({
        ok: false,
        text: err instanceof Error ? err.message : 'Không thể lưu API Key.',
      });
    } finally {
      this.savingApiKey.set(false);
    }
  }

  onSubmitChat(e: Event) {
    e.preventDefault();
    this.handleSend();
  }

  async handleSend(messageText?: string) {
    const textToSend = messageText ?? this.inputMessage;
    if (!textToSend.trim() || this.loading()) return;

    const userMsg: AIChatMessage = {
      id: 'u_' + Date.now(),
      role: 'user',
      content: textToSend.trim(),
      timestamp: new Date().toISOString(),
    };

    this.messages.update((prev) => [...prev, userMsg]);
    this.inputMessage = '';
    this.loading.set(true);
    this.scrollToBottom();

    try {
      const res = await this.api.sendAIChat(
        textToSend.trim(),
        this.sessionId(),
        this.cart.items()
      );

      this.sessionId.set(res.sessionId);

      // Synchronize Frontend CartService if Shopping Agent mutated the cart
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
            this.showToast(
              `🎟️ Đã lưu mã giảm giá ${act.payload['code']} (-${Number(act.payload['discountAmount'] || 0).toLocaleString('vi-VN')}đ)!`
            );
          }
        }
        if (addedNames.length > 0) {
          this.showToast(`✅ Đã thêm ${addedNames.join(', ')} vào giỏ!`);
        }
      }

      if (res.suggestedPrompts && res.suggestedPrompts.length > 0) {
        this.suggestedPrompts.set(res.suggestedPrompts);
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
        suggestedPrompts: res.suggestedPrompts || [],
        isAiModelLive: res.isAiModelLive,
        modelName: res.modelName,
        apiError: res.apiError,
        timestamp: new Date().toISOString(),
      };

      this.messages.update((prev) => [...prev, assistantMsg]);
      this.loadConversationsAndFavorites();
    } catch (err: unknown) {
      const errMsg =
        err instanceof Error ? err.message : 'Đã có lỗi xảy ra khi kết nối trợ lý AI Agent.';
      this.messages.update((prev) => [
        ...prev,
        {
          id: 'err_' + Date.now(),
          role: 'assistant',
          content: `Xin lỗi bạn, AI Agent gặp trục trặc tạm thời: ${errMsg}. Bạn vui lòng thử lại nhé!`,
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      this.loading.set(false);
      this.scrollToBottom();
    }
  }

  async handleSelectSession(targetSessionId: number) {
    try {
      this.loading.set(true);
      const detail = await this.api.getAIConversationDetail(targetSessionId);
      this.sessionId.set(detail.id);
      const loadedMsgs: AIChatMessage[] = detail.messages.map((m) => ({
        id: `db_${m.id}`,
        role: m.senderRole.toLowerCase() === 'user' ? 'user' : 'assistant',
        content: m.content,
        suggestedDrinks: m.agentPayload?.suggestedDrinks || m.suggestedDrinks || [],
        recipes: m.agentPayload?.recipes || [],
        customizations: m.agentPayload?.customizations || [],
        cartAction: m.agentPayload?.cartAction,
        orders: m.agentPayload?.orders || [],
        payment: m.agentPayload?.payment,
        inventoryReport: m.agentPayload?.inventoryReport,
        adminAnalytics: m.agentPayload?.adminAnalytics,
        executedTools: m.agentPayload?.executedTools || [],
        isAiModelLive: m.agentPayload?.isAiModelLive ?? true,
        modelName: m.agentPayload?.modelName || 'MILKY AI BARISTA AGENT',
        timestamp: m.createdAt,
      }));
      this.messages.set(loadedMsgs.length > 0 ? loadedMsgs : [this.createWelcomeMessage()]);
      this.scrollToBottom();
    } catch (err: unknown) {
      this.showToast(err instanceof Error ? err.message : 'Không thể tải hội thoại.');
    } finally {
      this.loading.set(false);
    }
  }

  handleNewConversation() {
    this.sessionId.set(undefined);
    this.messages.set([this.createWelcomeMessage()]);
  }

  async handleDeleteSession(event: Event, targetSessionId: number) {
    event.stopPropagation();
    try {
      await this.api.deleteAIConversation(targetSessionId);
      this.conversations.update((prev) => prev.filter((c) => c.id !== targetSessionId));
      if (this.sessionId() === targetSessionId) {
        this.handleNewConversation();
      }
      this.showToast('Đã xóa cuộc hội thoại.');
    } catch (err: unknown) {
      this.showToast(err instanceof Error ? err.message : 'Không thể xóa hội thoại.');
    }
  }

  async handleDeleteFavoriteRecipe(recipeId: number) {
    try {
      await this.api.deleteFavoriteRecipe(recipeId);
      this.favoriteRecipes.update((prev) => prev.filter((x) => x.id !== recipeId));
    } catch (err: unknown) {
      this.showToast(err instanceof Error ? err.message : 'Không thể xóa công thức.');
    }
  }
}
