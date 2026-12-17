import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { Product } from '../../models';

interface HeroSlideItem {
  id: number | string;
  name: string;
  slug: string;
  description: string;
  price: number;
  imageUrl: string;
  badge: string;
  route: string;
  queryParams?: Record<string, string>;
}

const FALLBACK_SLIDES: HeroSlideItem[] = [
  {
    id: 'sig-1',
    name: 'Trà Sữa Trân Châu Đường Đen',
    slug: 'tra-sua-tran-chau-duong-den',
    description:
      'Sữa tươi Đà Lạt thanh trùng kết hợp trân châu đường đen nấu chậm 2 giờ thơm lừng',
    price: 50000,
    imageUrl: '/images/products/tra-sua-tran-chau-duong-den.jpeg',
    badge: 'SIGNATURE MÓN BÁN CHẠY #1',
    route: '/menu',
    queryParams: { type: 'DRINK' },
  },
  {
    id: 'sig-2',
    name: 'Matcha Latte Kem Cheese',
    slug: 'matcha-latte-kem-cheese',
    description:
      'Bột Matcha Uji Nhật Bản thượng hạng hòa quyện lớp kem phô mai mặn béo tan chảy',
    price: 55000,
    imageUrl: '/images/products/matcha-latte-kem-cheese.jpeg',
    badge: 'BEST SELLER MATCHA',
    route: '/menu',
    queryParams: { type: 'DRINK' },
  },
  {
    id: 'sig-3',
    name: 'Trà Trái Cây Nhiệt Đới',
    slug: 'tra-trai-cay-nhiet-doi',
    description:
      'Cốt trà lài ủ lạnh kết hợp cam vàng, dâu tây, chanh dây tươi mát giải nhiệt tức thì',
    price: 50000,
    imageUrl: '/images/products/tra-trai-cay-nhiet-doi.jpeg',
    badge: 'THANH MÁT MỖI NGÀY',
    route: '/menu',
    queryParams: { type: 'DRINK' },
  },
  {
    id: 'sig-4',
    name: 'Trà Đào Cam Sả',
    slug: 'tra-dao-cam-sa',
    description: 'Đào miếng giòn ngọt, cam vàng mọng nước và hương sả ấm nồng thanh mát',
    price: 45000,
    imageUrl: '/images/products/tra-dao-cam-sa.jpeg',
    badge: 'ĐƯỢC YÊU THÍCH',
    route: '/menu',
    queryParams: { type: 'DRINK' },
  },
  {
    id: 'sig-5',
    name: 'Cà Phê Muối',
    slug: 'ca-phe-muoi-hue',
    description:
      'Cà phê phin đậm đà phủ lớp kem muối biển mịn màng đánh thức mọi giác quan',
    price: 38000,
    imageUrl: '/images/products/ca-phe-muoi.jpeg',
    badge: 'TRENDING 2026',
    route: '/menu',
    queryParams: { type: 'DRINK' },
  },
];

const RELIABLE_FALLBACK_IMG = '/images/products/tra-sua-truyen-thong.jpeg';

@Component({
  selector: 'app-hero-section',
  standalone: true,
  imports: [CommonModule, RouterLink, LucideAngularModule],
  templateUrl: './hero-section.component.html',
})
export class HeroSectionComponent {
  @Input() featuredProducts: Product[] = [];

  currentIndex = 0;

  get slides(): HeroSlideItem[] {
    if (this.featuredProducts && this.featuredProducts.length > 0) {
      return this.featuredProducts.slice(0, 5).map((p, idx) => {
        const id = p.Id ?? p.id ?? idx;
        const name = p.Name ?? p.name ?? 'MilkyVerse Signature';
        const slug = p.Slug ?? p.slug ?? '';
        const desc =
          p.Description ??
          p.description ??
          'Hương vị độc bản được pha chế tỉ mỉ từ nguyên liệu tuyển chọn MilkyVerse';
        const price = p.BasePrice ?? p.basePrice ?? 45000;
        const rawImg = p.ImageUrl ?? p.imageUrl ?? '';
        const img = rawImg || FALLBACK_SLIDES[idx % FALLBACK_SLIDES.length].imageUrl;
        const catName = p.CategoryName ?? p.categoryName;

        return {
          id,
          name,
          slug,
          description: desc,
          price,
          imageUrl: img,
          badge: catName
            ? `SIGNATURE • ${catName.toUpperCase()}`
            : `MÓN NỔI BẬT #${idx + 1}`,
          route: slug ? `/menu/${slug}` : '/menu',
        };
      });
    }
    return FALLBACK_SLIDES;
  }

  get totalSlides(): number {
    return this.slides.length;
  }

  get safeIndex(): number {
    return this.currentIndex >= this.totalSlides ? 0 : this.currentIndex;
  }

  get activeSlide(): HeroSlideItem {
    return this.slides[this.safeIndex];
  }

  handlePrev(event: Event) {
    event.preventDefault();
    event.stopPropagation();
    this.currentIndex = (this.safeIndex - 1 + this.totalSlides) % this.totalSlides;
  }

  handleNext(event: Event) {
    event.preventDefault();
    event.stopPropagation();
    this.currentIndex = (this.safeIndex + 1) % this.totalSlides;
  }

  selectSlide(idx: number) {
    this.currentIndex = idx;
  }

  onImgError(event: Event) {
    const target = event.target as HTMLImageElement | null;
    if (target && !target.src.endsWith(RELIABLE_FALLBACK_IMG)) {
      target.src = RELIABLE_FALLBACK_IMG;
    }
  }

  formatPrice(price: number): string {
    return (price || 0).toLocaleString('vi-VN') + 'đ';
  }
}
