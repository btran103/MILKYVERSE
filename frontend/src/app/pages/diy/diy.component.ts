import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { LucideAngularModule } from 'lucide-angular';
import { DIYCatalog, DIYQuoteResponse, Topping } from '../../models';
import { ApiService } from '../../services/api.service';
import { CartService } from '../../services/cart.service';

const FALLBACK_CATALOG: DIYCatalog = {
  teaBases: [
    {
      id: 'black_tea',
      name: 'Hồng Trà Ceylon Thượng Hạng',
      description: 'Đậm đà nồng nàn, thơm hương hoa quả khô và hậu vị ngọt sâu',
      additionalPrice: 28000,
      colorHex: '#8B4513',
    },
    {
      id: 'green_tea',
      name: 'Lục Trà Lài Thanh Khiết',
      description: 'Thơm ngát hương hoa nhài mùa hạ, thanh thoát và dịu nhẹ',
      additionalPrice: 28000,
      colorHex: '#6B8E23',
    },
    {
      id: 'oolong_tea',
      name: 'Trà Ô Long Rang Khói Thảo Mộc',
      description: 'Hương thơm rang mộc đặc trưng từ than hồng, vị dày béo tròn vị',
      additionalPrice: 32000,
      colorHex: '#A0522D',
    },
    {
      id: 'matcha_base',
      name: 'Matcha Uji Kyoto Nguyên Chất',
      description: '100% bột matcha Nhật Bản thượng hạng, béo mộc tự nhiên',
      additionalPrice: 36000,
      colorHex: '#2E8B57',
    },
  ],
  milks: [
    {
      id: 'fresh_milk',
      name: 'Sữa Tươi Thanh Trùng Dalat',
      description: 'Tươi mát nguyên chất, béo nhẹ thanh tao',
      additionalPrice: 12000,
      colorHex: '#FFFDF0',
    },
    {
      id: 'condensed_milk',
      name: 'Sữa Đặc Kem Béo Truyền Thống',
      description: 'Vị ngọt béo đậm đà chuẩn gu trà sữa cổ điển',
      additionalPrice: 10000,
      colorHex: '#FBF4D9',
    },
    {
      id: 'oat_milk',
      name: 'Sữa Yến Mạch Oatly (Thuần Chay)',
      description: 'Không lactose, tốt cho sức khỏe, thơm bùi ngậy nhẹ',
      additionalPrice: 18000,
      colorHex: '#EADCC2',
    },
    {
      id: 'almond_milk',
      name: 'Sữa Hạnh Nhân Hữu Cơ',
      description: 'Thơm bùi tự nhiên, ít calo, giàu vitamin E',
      additionalPrice: 20000,
      colorHex: '#EDE0D4',
    },
  ],
  sizes: [
    {
      id: 'M',
      name: 'Size Vừa (M - 500ml)',
      description: 'Kích thước tiêu chuẩn phù hợp thưởng thức đơn',
      additionalPrice: 0,
    },
    {
      id: 'L',
      name: 'Size Lớn (L - 700ml)',
      description: 'Uống đã hơn, tăng 40% thể tích cốt trà & sữa',
      additionalPrice: 8000,
    },
  ],
  sweetnessLevels: [
    {
      id: '0%',
      name: '0% Đường (Không ngọt)',
      description: 'Giữ trọn vị nguyên bản đậm đà của trà và sữa',
      additionalPrice: 0,
    },
    {
      id: '30%',
      name: '30% Đường (Ít ngọt)',
      description: 'Ngọt thanh nhè nhẹ, phù hợp lối sống lành mạnh',
      additionalPrice: 0,
    },
    {
      id: '50%',
      name: '50% Đường (Vừa phải)',
      description: 'Cân bằng lý tưởng giữa vị trà, độ béo và vị ngọt',
      additionalPrice: 0,
    },
    {
      id: '70%',
      name: '70% Đường (Ngọt dịu)',
      description: 'Vị ngọt dịu dàng lan tỏa',
      additionalPrice: 0,
    },
    {
      id: '100%',
      name: '100% Đường (Chuẩn vị)',
      description: 'Độ ngọt tiêu chuẩn truyền thống đậm đà',
      additionalPrice: 0,
    },
  ],
  iceLevels: [
    {
      id: '0%',
      name: '0% Đá (Không đá)',
      description: 'Giữ trọn ly trà không bị loãng',
      additionalPrice: 0,
    },
    {
      id: '30%',
      name: '30% Đá (Ít đá)',
      description: 'Mát nhẹ, vị trà sữa cô đọng',
      additionalPrice: 0,
    },
    {
      id: '50%',
      name: '50% Đá (Vừa)',
      description: 'Mát lạnh sảng khoái',
      additionalPrice: 0,
    },
    {
      id: '70%',
      name: '70% Đá',
      description: 'Lạnh sâu kích thích vị giác',
      additionalPrice: 0,
    },
    {
      id: '100%',
      name: '100% Đá (Đá chuẩn)',
      description: 'Mát lạnh cực đã xua tan nắng nóng',
      additionalPrice: 0,
    },
  ],
  toppings: [
    { id: 1, name: 'Trân Châu Hoàng Kim Nấu Mật', price: 8000, isAvailable: true },
    { id: 2, name: 'Trân Châu Đen Đường Đen Nướng', price: 10000, isAvailable: true },
    { id: 3, name: 'Thạch Dừa Giòn Băng Tuyết', price: 8000, isAvailable: true },
    { id: 4, name: 'Pudding Trứng Vàng Béo Ngậy', price: 10000, isAvailable: true },
    { id: 5, name: 'Kem Phô Mai Macchiato Mặn Ngọt', price: 12000, isAvailable: true },
  ],
};

function calculateLocalQuote(
  cat: DIYCatalog,
  teaId: string,
  milkId: string,
  sizeId: string,
  toppingIds: number[],
  qty: number
): DIYQuoteResponse {
  const tea = cat.teaBases.find((t) => t.id === teaId) || cat.teaBases[0];
  const milk = cat.milks.find((m) => m.id === milkId) || cat.milks[0];
  const size = cat.sizes.find((s) => s.id === sizeId) || cat.sizes[0];
  const chosenToppings = (cat.toppings || []).filter((t) => toppingIds.includes(t.Id ?? t.id));

  const toppingTotal = chosenToppings.reduce((sum, t) => sum + (t.Price ?? t.price ?? 0), 0);
  const unitPrice =
    (tea?.additionalPrice || 0) +
    (milk?.additionalPrice || 0) +
    (size?.additionalPrice || 0) +
    toppingTotal;
  const totalPrice = unitPrice * qty;

  const breakdown = [
    `${tea?.name}: ${(tea?.additionalPrice || 0).toLocaleString('vi-VN')}đ`,
    `${milk?.name}: ${(milk?.additionalPrice || 0).toLocaleString('vi-VN')}đ`,
    size?.additionalPrice
      ? `${size.name}: +${size.additionalPrice.toLocaleString('vi-VN')}đ`
      : `${size.name}`,
    ...chosenToppings.map(
      (t) => `${t.Name ?? t.name}: +${(t.Price ?? t.price).toLocaleString('vi-VN')}đ`
    ),
  ];

  return {
    recipeName: `${tea?.name || 'Trà'} x ${milk?.name || 'Sữa'}`,
    unitPrice,
    quantity: qty,
    totalPrice,
    breakdown,
    isValid: true,
  };
}

@Component({
  selector: 'app-diy',
  standalone: true,
  imports: [CommonModule, LucideAngularModule],
  templateUrl: './diy.component.html',
})
export class DiyComponent implements OnInit, OnDestroy {
  private api = inject(ApiService);
  private cart = inject(CartService);

  readonly sugarOptions = ['0%', '30%', '50%', '70%', '100%'];
  readonly iceOptions = ['0%', '30%', '50%', '70%', '100%'];
  readonly bobaDots = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

  catalog = signal<DIYCatalog | null>(null);
  loadingCatalog = signal(true);
  isBackendOffline = signal(false);

  selectedTea = signal<string>('black_tea');
  selectedMilk = signal<string>('fresh_milk');
  selectedSize = signal<string>('M');
  selectedSugar = signal<string>('50%');
  selectedIce = signal<string>('70%');
  selectedToppingIds = signal<number[]>([]);
  quantity = signal<number>(1);

  quote = signal<DIYQuoteResponse | null>(null);
  quoting = signal(false);
  added = signal(false);
  dbDrinkImages = signal<Record<string, string>>({});

  private quoteTimer: ReturnType<typeof setTimeout> | null = null;
  private quoteSeq = 0;

  readonly teaColor = computed(() => {
    const teaObj = this.catalog()?.teaBases.find((t) => t.id === this.selectedTea());
    return teaObj?.colorHex || '#8B4513';
  });

  readonly liquidGradient = computed(
    () => `linear-gradient(180deg, #FFFFFF 0%, #FAF0E6 20%, ${this.teaColor()} 80%)`
  );

  ngOnInit() {
    this.loadCatalog();
  }

  ngOnDestroy() {
    if (this.quoteTimer) {
      clearTimeout(this.quoteTimer);
      this.quoteTimer = null;
    }
  }

  private async loadCatalog() {
    try {
      const [data, drinks] = await Promise.all([
        this.api.getDIYCatalog(),
        this.api.getProducts({ productType: 'DRINK' }).catch(() => []),
      ]);

      if (Array.isArray(drinks) && drinks.length > 0) {
        const map: Record<string, string> = {};
        const findImg = (slugPart: string) => {
          const found = drinks.find((d) => (d.Slug ?? d.slug ?? '').includes(slugPart));
          return found?.ImageUrl ?? found?.imageUrl;
        };
        map['black_tea'] =
          findImg('tra-sua-truyen-thong') || drinks[0].ImageUrl || drinks[0].imageUrl;
        map['green_tea'] = findImg('tra-lai') || findImg('tra-xanh') || map['black_tea'];
        map['oolong_tea'] = findImg('o-long') || map['black_tea'];
        map['matcha_base'] = findImg('matcha') || map['black_tea'];
        this.dbDrinkImages.set(map);
      }

      if (data && data.teaBases && data.teaBases.length > 0) {
        this.catalog.set(data);
        this.isBackendOffline.set(false);
        if (data.toppings?.length) {
          this.selectedToppingIds.set([data.toppings[0].Id ?? data.toppings[0].id]);
        }
      } else {
        this.catalog.set(FALLBACK_CATALOG);
        this.selectedToppingIds.set([FALLBACK_CATALOG.toppings[0].id]);
      }
    } catch (err) {
      console.warn('Chưa kết nối được máy chủ Backend, sử dụng danh mục DIY dự phòng:', err);
      this.isBackendOffline.set(true);
      this.catalog.set(FALLBACK_CATALOG);
      this.selectedToppingIds.set([FALLBACK_CATALOG.toppings[0].id]);
    } finally {
      this.loadingCatalog.set(false);
      this.scheduleQuote();
    }
  }

  private scheduleQuote() {
    if (this.quoteTimer) clearTimeout(this.quoteTimer);
    const seq = ++this.quoteSeq;

    this.quoteTimer = setTimeout(async () => {
      const currentCatalog = this.catalog() || FALLBACK_CATALOG;
      this.quoting.set(true);
      try {
        const quoteRes = await this.api.quoteDIYDrink({
          teaBaseId: this.selectedTea(),
          milkId: this.selectedMilk(),
          size: this.selectedSize(),
          sugarLevel: this.selectedSugar(),
          iceLevel: this.selectedIce(),
          toppingIds: this.selectedToppingIds(),
          quantity: this.quantity(),
        });

        if (seq === this.quoteSeq) {
          this.quote.set(quoteRes);
          this.isBackendOffline.set(false);
        }
      } catch {
        if (seq === this.quoteSeq) {
          this.isBackendOffline.set(true);
          const localQuote = calculateLocalQuote(
            currentCatalog,
            this.selectedTea(),
            this.selectedMilk(),
            this.selectedSize(),
            this.selectedToppingIds(),
            this.quantity()
          );
          this.quote.set(localQuote);
        }
      } finally {
        if (seq === this.quoteSeq) {
          this.quoting.set(false);
        }
      }
    }, 200);
  }

  selectTea(id: string) {
    this.selectedTea.set(id);
    this.scheduleQuote();
  }

  selectMilk(id: string) {
    this.selectedMilk.set(id);
    this.scheduleQuote();
  }

  selectSize(id: string) {
    this.selectedSize.set(id);
    this.scheduleQuote();
  }

  selectSugar(sugar: string) {
    this.selectedSugar.set(sugar);
    this.scheduleQuote();
  }

  selectIce(ice: string) {
    this.selectedIce.set(ice);
    this.scheduleQuote();
  }

  decrementQuantity() {
    this.quantity.update((q) => Math.max(1, q - 1));
    this.scheduleQuote();
  }

  incrementQuantity() {
    this.quantity.update((q) => q + 1);
    this.scheduleQuote();
  }

  getToppingId(t: Topping): number {
    return t.Id ?? t.id;
  }

  getToppingName(t: Topping): string {
    return t.Name ?? t.name;
  }

  getToppingPrice(t: Topping): number {
    return t.Price ?? t.price;
  }

  isToppingSelected(t: Topping): boolean {
    return this.selectedToppingIds().includes(this.getToppingId(t));
  }

  toggleTopping(t: Topping) {
    const id = this.getToppingId(t);
    this.selectedToppingIds.update((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
    this.scheduleQuote();
  }

  formatVnd(amount: number): string {
    return (amount || 0).toLocaleString('vi-VN') + 'đ';
  }

  handleAddToCart() {
    const q = this.quote();
    if (!q || !q.isValid) return;

    const cat = this.catalog();
    const currentTea = cat?.teaBases.find((t) => t.id === this.selectedTea());
    const currentMilk = cat?.milks.find((m) => m.id === this.selectedMilk());
    const chosenToppingObjects = (cat?.toppings || []).filter((t) =>
      this.selectedToppingIds().includes(this.getToppingId(t))
    );

    const drinkName = `DIY: ${currentTea?.name || 'Trà'} x ${currentMilk?.name || 'Sữa'}`;
    const resolvedImage =
      this.dbDrinkImages()[this.selectedTea()] || '/images/products/tra-sua-truyen-thong.jpeg';

    const success = this.cart.addItem({
      name: drinkName,
      imageUrl: resolvedImage,
      size: this.selectedSize(),
      sugarLevel: this.selectedSugar(),
      iceLevel: this.selectedIce(),
      unitPrice: q.unitPrice,
      quantity: this.quantity(),
      totalPrice: q.totalPrice,
      isCustomDIY: true,
      customNotes: `Đường: ${this.selectedSugar()}, Đá: ${this.selectedIce()}. ${q.breakdown.join(' | ')}`,
      toppings: chosenToppingObjects.map((t) => ({
        toppingId: this.getToppingId(t),
        name: this.getToppingName(t),
        price: this.getToppingPrice(t),
        quantity: 1,
      })),
    });

    if (success) {
      this.added.set(true);
      setTimeout(() => this.added.set(false), 2000);
    }
  }
}
