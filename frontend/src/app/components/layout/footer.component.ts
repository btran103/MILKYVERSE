import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { Subscription } from 'rxjs';
import { filter } from 'rxjs/operators';

interface PolicyContent {
  title: string;
  iconName: string;
  tagline: string;
  sections: { heading: string; body: string }[];
}

const POLICIES: Record<string, PolicyContent> = {
  privacy: {
    title: 'Chính Sách Bảo Mật Thông Tin',
    iconName: 'shield-check',
    tagline: 'Bảo vệ thông tin cá nhân và dữ liệu mua sắm của bạn là ưu tiên hàng đầu tại MilkyVerse.',
    sections: [
      {
        heading: '1. Mục đích thu thập',
        body: 'MilkyVerse chỉ thu thập thông tin cơ bản (Họ tên, Số điện thoại, Địa chỉ giao hàng, Email) phục vụ cho việc xử lý đơn hàng, điều phối giao vận và tích điểm thành viên.',
      },
      {
        heading: '2. Cam kết bảo mật dữ liệu',
        body: 'Toàn bộ mật khẩu và thông tin đăng nhập đều được mã hóa một chiều bằng BCrypt. Thông tin giao dịch thanh toán trực tuyến qua VietQR được bảo vệ bằng giao thức bảo mật ngân hàng MBBank/Napas.',
      },
      {
        heading: '3. Không chia sẻ cho bên thứ ba',
        body: 'Chúng tôi cam kết 100% không bán, trao đổi hoặc chia sẻ dữ liệu khách hàng cho bất kỳ tổ chức quảng cáo bên ngoài nào mà không có sự đồng ý của bạn.',
      },
    ],
  },
  refund: {
    title: 'Quy Chế Đổi Trả & Hoàn Tiền',
    iconName: 'refresh-ccw',
    tagline: 'Hài lòng 100% trong từng ngụm trà sữa & món ăn vặt nóng giòn.',
    sections: [
      {
        heading: '1. Đổi mới 1-1 miễn phí',
        body: 'Nếu đồ uống bị đổ vỡ, tràn nắp, sai tỷ lệ đá/đường so với ghi chú hoặc món ăn vặt bị nguội/sai yêu cầu, cửa hàng sẽ pha chế và giao lại phần mới hoàn toàn miễn phí trong vòng 30 phút.',
      },
      {
        heading: '2. Hủy đơn & Thanh toán COD / Online',
        body: 'Khách hàng có thể hủy đơn trước khi quầy bắt đầu pha chế. Đơn thanh toán tiền mặt (COD) không bị tự hủy và chỉ thanh toán khi nhận hàng; thanh toán trực tuyến qua SePay (VietQR TPBank) áp dụng phiên giao dịch 15 phút.',
      },
      {
        heading: '3. Hotline hỗ trợ 24/7',
        body: "Khi cần khiếu nại hoặc hỗ trợ hoàn tiền gấp, vui lòng gọi ngay Hotline 1900 888 999 hoặc bấm 'Chat với Quản lý' trong chi tiết đơn hàng.",
      },
    ],
  },
  hygiene: {
    title: 'Cam Kết An Toàn Vệ Sinh Thực Phẩm',
    iconName: 'award',
    tagline: 'Tiêu chuẩn quốc tế - 100% nguyên liệu tự nhiên có nguồn gốc xuất xứ rõ ràng.',
    sections: [
      {
        heading: '1. Nguồn sữa tươi & trà organic',
        body: 'MilkyVerse chỉ sử dụng sữa tươi thanh trùng chuẩn VietGAP và lá trà hữu cơ Oolong/Trà xanh tuyển chọn từ nông trường Bảo Lộc và Đài Loan, ủ mới mỗi 4 tiếng.',
      },
      {
        heading: '2. Quản lý hạn dùng FEFO',
        body: 'Toàn bộ nguyên vật liệu trong kho được quản lý tự động theo thuật toán First-Expired, First-Out (FEFO), đảm bảo không bao giờ sử dụng nguyên liệu cận date.',
      },
      {
        heading: '3. Chứng nhận vệ sinh an toàn thực phẩm',
        body: '100% cửa hàng và xưởng pha chế MilkyVerse đạt chứng nhận Cơ sở đủ điều kiện An toàn Thực phẩm theo quy định của Ban Quản lý ATTP TP.HCM.',
      },
    ],
  },
  rewards: {
    title: 'Hướng Dẫn Tích Điểm Thành Viên',
    iconName: 'coins',
    tagline: 'Tích điểm tự động trên mọi đơn hàng - Mở khóa ưu đãi vũ trụ độc quyền.',
    sections: [
      {
        heading: '1. Tỷ lệ tích lũy MilkyPoints',
        body: 'Mỗi 10.000đ chi tiêu trên MilkyVerse, bạn nhận ngay 1 MilkyPoint (tương đương hoàn tiền 5%). Điểm thưởng được tự động cộng vào tài khoản ngay sau khi đơn hàng hoàn thành.',
      },
      {
        heading: '2. Hạng thẻ thành viên',
        body: '• Khách Mới (Bronze): Tặng voucher giảm 25.000đ khi đăng ký\n• Khách Thân Thiết (Silver - từ 500k): Giảm thêm 5% mọi đơn hàng\n• Vũ Trụ VIP (Gold - từ 2 triệu): Miễn phí giao hàng trọn đời + quà sinh nhật đặc biệt.',
      },
      {
        heading: '3. Đổi voucher & quà tặng',
        body: 'Bạn có thể dùng điểm tích lũy để quy đổi trực tiếp thành mã giảm giá ở bước Thanh Toán (Checkout) hoặc nhận quà lưu niệm độc quyền của MilkyVerse.',
      },
    ],
  },
};

@Component({
  selector: 'app-footer',
  standalone: true,
  imports: [CommonModule, RouterLink, LucideAngularModule],
  templateUrl: './footer.component.html',
})
export class FooterComponent implements OnInit, OnDestroy {
  private router = inject(Router);
  private navSub?: Subscription;

  activePolicyKey: string | null = null;

  get activePolicy(): PolicyContent | null {
    return this.activePolicyKey ? POLICIES[this.activePolicyKey] ?? null : null;
  }

  ngOnInit() {
    this.navSub = this.router.events
      .pipe(filter((e) => e instanceof NavigationEnd))
      .subscribe(() => {
        this.activePolicyKey = null;
      });
  }

  ngOnDestroy() {
    this.navSub?.unsubscribe();
  }

  openPolicy(key: string) {
    this.activePolicyKey = key;
  }

  closePolicy() {
    this.activePolicyKey = null;
  }

  stopProp(event: Event) {
    event.stopPropagation();
  }
}
