import { Component, OnDestroy, effect, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { OrderDetailResponse, OrderResponse } from '../../models';

export interface RecipeInfo {
  title: string;
  category: string;
  yieldInfo: string;
  ingredients: string[];
  steps: { stepNumber: number; title: string; detail: string }[];
}

const SAMPLE_RECIPES: Record<string, RecipeInfo> = {
  pearl: {
    title: 'Trân Châu Đen Đường Đen Nấu Mới',
    category: 'Topping Signature',
    yieldInfo: 'Cho 100g - 200g trân châu khô',
    ingredients: [
      'Trân châu đen khô: 200g',
      'Đường đen (hoặc đường nâu Hàn Quốc/đường thốt nốt): 100g – 150g',
      'Nước lọc: 1 lít (để luộc trân châu) + 150ml - 200ml (để nấu sốt đường đen)',
    ],
    steps: [
      {
        stepNumber: 1,
        title: 'Luộc trân châu',
        detail:
          '1. Đun sôi 1 lít nước trong nồi lớn (lưu ý: cần dùng đủ lượng nước để trân châu không bị dính đáy).\n2. Khi nước sôi già, từ từ thả 200g trân châu khô vào nồi.\n3. Dùng muôi khuấy nhẹ theo một chiều để trân châu không bị dính vào đáy nồi.\n4. Khi trân châu nổi lên mặt nước, hãy giảm lửa vừa và nấu trong khoảng 20 - 30 phút (thỉnh thoảng mở nắp khuấy đều).',
      },
      {
        stepNumber: 2,
        title: 'Ủ trân châu',
        detail:
          '1. Sau khi nấu đủ thời gian, tắt bếp, đậy kín nắp nồi và ủ trân châu thêm 15 - 30 phút. Đây là bước quan trọng giúp tâm hạt trân châu chín mềm hoàn toàn và không bị sượng.\n2. Vớt trân châu ra rổ, xả sơ qua với nước sạch hoặc nước ấm để giảm bớt lớp nhớt bên ngoài (hạn chế xả bằng nước đá lạnh để tránh làm trân châu bị cứng).',
      },
      {
        stepNumber: 3,
        title: 'Nấu sốt đường đen và rim trân châu',
        detail:
          '1. Cho 100g đường đen và 150ml - 200ml nước vào một chiếc chảo hoặc nồi nhỏ.\n2. Đun với lửa nhỏ, khuấy đều cho đến khi đường tan hoàn toàn và nước đường bắt đầu sánh lại.\n3. Trút phần trân châu đã ráo nước vào chảo nước đường. Đun nhỏ lửa, đảo đều liên tục khoảng 5 - 10 phút để hạt trân châu thấm vị ngọt đậm đà và hỗn hợp sánh sệt lại thì tắt bếp.',
      },
    ],
  },
  spicynoodle: {
    title: 'Mì Cay Hàn Quốc 7 Cấp Độ',
    category: 'Món Ăn Nóng',
    yieldInfo: 'Khẩu phần 1 tô tiêu chuẩn',
    ingredients: [
      'Mì sợi Hàn Quốc Nongshim: 1 gói (120g)',
      'Bò mỹ ba chỉ cuộn: 60g',
      'Tôm tươi & Mực tươi: mỗi loại 2 con',
      'Xúc xích & Cá viên: 1 cây xúc xích, 3 viên cá',
      'Nước dùng kim chi hầm xương: 550ml',
      'Bột ớt cấp độ ớt hiểm Hàn Quốc: theo yêu cầu order của khách (Cấp 1 đến Cấp 7)',
      'Nấm kim châm, bắp cải tím, súp lơ xanh',
    ],
    steps: [
      {
        stepNumber: 1,
        title: 'Nấu sôi nước lèo kim chi',
        detail: 'Cho 550ml nước dùng kim chi vào thố đất, đun sôi bùng trên bếp ga công nghiệp.',
      },
      {
        stepNumber: 2,
        title: 'Thêm ớt cấp độ theo order',
        detail:
          'Cân chuẩn thìa ớt theo đúng cấp độ khách đặt (Cấp 1: 3g, Cấp 2: 6g, Cấp 3: 10g... Cấp 7: 25g). Khuấy tan.',
      },
      {
        stepNumber: 3,
        title: 'Trụng mì & topping',
        detail:
          'Cho mì Nongshim, bò cuộn, tôm, cá viên, nấm kim châm vào thố nấu trong 3 phút 30 giây. Rắc hành boa-rô, bắc thố đất ra khay gỗ phục vụ nóng sôi sùng sục.',
      },
    ],
  },
  milktea: {
    title: 'Cốt Trà Sữa Oolong Rang Khói Chuẩn Gu',
    category: 'Trà Sữa Thủ Công',
    yieldInfo: 'Pha 1 ly Size M/L',
    ingredients: [
      'Cốt trà Ô Long rang khói ủ lạnh: 120ml (Size M) / 160ml (Size L)',
      'Sữa tươi thanh trùng Dalat Milk: 60ml',
      'Bột sữa thực vật cao cấp: 25g',
      'Nước đường mía tự nhiên: 15ml (50% đường) / 25ml (100% đường)',
      'Đá viên tinh khiết: 150g',
    ],
    steps: [
      {
        stepNumber: 1,
        title: 'Khuấy tan bột sữa',
        detail:
          'Cho cốt trà nóng ấm vào bình lắc shaker, thêm 25g bột sữa, khuấy tan đều bằng phới lồng.',
      },
      {
        stepNumber: 2,
        title: 'Định lượng đường & đá',
        detail:
          'Thêm sữa tươi và nước đường đúng tỉ lệ order (30%, 50%, 70%, 100%). Thêm đá viên tới vạch 500ml.',
      },
      {
        stepNumber: 3,
        title: 'Shake lạnh & rót ly',
        detail:
          'Lắc đều shaker 12-15 lần cho tạo bọt mịn và hòa quyện độ béo. Cho topping đáy ly rồi rót trà sữa lên trên, dập màng nắp.',
      },
    ],
  },
};

@Component({
  selector: 'app-staff',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, LucideAngularModule],
  templateUrl: './staff.component.html',
})
export class StaffComponent implements OnDestroy {
  private router = inject(Router);
  private api = inject(ApiService);
  auth = inject(AuthService);

  readonly recipes = SAMPLE_RECIPES;
  readonly ITEMS_PER_PAGE = 6;

  orders: OrderResponse[] = [];
  loading = true;
  activeTab = 'ALL';
  searchQuery = '';
  selectedTicket: OrderResponse | null = null;
  activeRecipe: RecipeInfo | null = null;
  actionLoading = false;
  currentPage = 1;

  private pollInterval: ReturnType<typeof setInterval> | null = null;
  private hasLoaded = false;

  constructor() {
    effect(() => {
      const isLoading = this.auth.isLoading();
      const user = this.auth.user();
      const isStaff = this.auth.isStaff();

      if (!isLoading && (!user || !isStaff)) {
        this.router.navigate(['/auth/login'], { queryParams: { redirect: '/staff' } });
      } else if (!isLoading && user && isStaff && !this.hasLoaded) {
        this.hasLoaded = true;
        this.loadData();
        this.pollInterval = setInterval(() => this.loadData(), 10000);
      }
    });
  }

  ngOnDestroy() {
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
    }
  }

  async loadData() {
    this.loading = true;
    try {
      const orderList = await this.api.getOrders();
      this.orders = orderList || [];
    } catch (err) {
      console.error('Lỗi khi tải đơn bếp:', err);
    } finally {
      this.loading = false;
    }
  }

  async handleUpdateStatus(orderId: number, status: string, note: string) {
    this.actionLoading = true;
    try {
      await this.api.updateOrderStatus(orderId, status, undefined, note);
      await this.loadData();
      if (this.selectedTicket && this.selectedTicket.id === orderId) {
        this.selectedTicket = null;
      }
    } catch (err) {
      console.error('Lỗi cập nhật trạng thái đơn:', err);
    } finally {
      this.actionLoading = false;
    }
  }

  get kitchenOrders(): OrderResponse[] {
    return this.orders.filter(
      (o) =>
        o.status === 'Pending' ||
        o.status === 'PendingConfirmation' ||
        o.status === 'Confirmed' ||
        o.status === 'Preparing' ||
        o.status === 'ReadyForPickup'
    );
  }

  get filterTabs(): { key: string; label: string }[] {
    const ko = this.kitchenOrders;
    return [
      { key: 'ALL', label: `Tất cả (${ko.length})` },
      {
        key: 'PENDING',
        label: `Chờ nhận (${ko.filter((o) => o.status === 'Pending' || o.status === 'PendingConfirmation').length})`,
      },
      {
        key: 'CONFIRMED',
        label: `Đã nhận (${ko.filter((o) => o.status === 'Confirmed').length})`,
      },
      {
        key: 'PREPARING',
        label: `Đang nấu/pha (${ko.filter((o) => o.status === 'Preparing').length})`,
      },
      {
        key: 'READY',
        label: `Đã xong (${ko.filter((o) => o.status === 'ReadyForPickup').length})`,
      },
    ];
  }

  get filteredOrders(): OrderResponse[] {
    return this.kitchenOrders.filter((o) => {
      if (this.activeTab === 'PENDING' && o.status !== 'Pending' && o.status !== 'PendingConfirmation')
        return false;
      if (this.activeTab === 'CONFIRMED' && o.status !== 'Confirmed') return false;
      if (this.activeTab === 'PREPARING' && o.status !== 'Preparing') return false;
      if (this.activeTab === 'READY' && o.status !== 'ReadyForPickup') return false;

      if (this.searchQuery.trim()) {
        const q = this.searchQuery.toLowerCase();
        const matchCode = o.orderCode?.toLowerCase().includes(q);
        const matchName = o.customerName?.toLowerCase().includes(q);
        const matchPhone = o.customerPhone?.includes(q);
        const matchItems = o.items.some((i) => i.productName.toLowerCase().includes(q));
        return matchCode || matchName || matchPhone || matchItems;
      }
      return true;
    });
  }

  get totalPages(): number {
    return Math.ceil(this.filteredOrders.length / this.ITEMS_PER_PAGE) || 1;
  }

  get pageNumbers(): number[] {
    return Array.from({ length: this.totalPages }, (_, i) => i + 1);
  }

  get paginatedOrders(): OrderResponse[] {
    return this.filteredOrders.slice(
      (this.currentPage - 1) * this.ITEMS_PER_PAGE,
      this.currentPage * this.ITEMS_PER_PAGE
    );
  }

  setTab(key: string) {
    this.activeTab = key;
    this.currentPage = 1;
  }

  onSearchChange() {
    this.currentPage = 1;
  }

  prevPage() {
    this.currentPage = Math.max(1, this.currentPage - 1);
  }

  nextPage() {
    this.currentPage = Math.min(this.totalPages, this.currentPage + 1);
  }

  isSpicyNoodle(item: OrderDetailResponse): boolean {
    const name = item.productName.toLowerCase();
    return (name.includes('mì cay') || name.includes('mi cay')) && item.itemType !== 'DRINK';
  }

  openRecipeForItem(item: OrderDetailResponse) {
    if (this.isSpicyNoodle(item)) {
      this.activeRecipe = this.recipes['spicynoodle'];
    } else if (
      item.productName.toLowerCase().includes('trân châu') ||
      item.toppings?.some((t) => t.toppingName.toLowerCase().includes('trân châu'))
    ) {
      this.activeRecipe = this.recipes['pearl'];
    } else {
      this.activeRecipe = this.recipes['milktea'];
    }
  }

  formatToppings(item: OrderDetailResponse, withQty = true): string {
    if (!item.toppings || item.toppings.length === 0) return '';
    return withQty
      ? item.toppings.map((t) => `${t.toppingName} (x${t.quantity})`).join(', ')
      : item.toppings.map((t) => t.toppingName).join(', ');
  }

  formatTime(iso: string): string {
    return new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  }

  formatDateTime(iso: string): string {
    return new Date(iso).toLocaleString('vi-VN');
  }

  printTicket() {
    if (typeof window !== 'undefined') {
      window.print();
    }
  }
}
