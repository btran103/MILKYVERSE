import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';
import { ApiService } from '../../services/api.service';
import { User, UserRole } from '../../models';

@Component({
  selector: 'app-admin-staff',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  templateUrl: './admin-staff.component.html',
})
export class AdminStaffComponent implements OnInit {
  private api = inject(ApiService);

  users: User[] = [];
  loading = true;
  filterRole = 'ALL';
  searchQuery = '';

  // Modal create
  showCreateModal = false;
  createForm = {
    fullName: '',
    email: '',
    password: '',
    phoneNumber: '',
    address: '',
    role: 'Staff' as UserRole,
  };

  // Modal edit customer / staff details & upload avatar from PC
  editingUser: User | null = null;
  editForm = {
    fullName: '',
    email: '',
    phoneNumber: '',
    address: '',
    avatarUrl: '',
    role: 'Customer' as UserRole,
    newPassword: '',
  };

  submitting = false;
  msg: { text: string; error?: boolean } | null = null;

  readonly roleTabs = [
    { key: 'ALL', label: 'Tất cả' },
    { key: 'Customer', label: 'Khách hàng' },
    { key: 'Manager', label: 'Quản lý (Manager)' },
    { key: 'Staff', label: 'Quầy & Bếp' },
    { key: 'WarehouseStaff', label: 'Thủ kho' },
    { key: 'DeliveryStaff', label: 'Giao hàng (Shipper)' },
  ];

  ngOnInit() {
    this.loadUsers();
  }

  async loadUsers() {
    this.loading = true;
    try {
      const data = await this.api.getUsers(this.filterRole !== 'ALL' ? this.filterRole : undefined);
      this.users = data || [];
    } catch (err) {
      console.error('Lỗi khi tải danh sách người dùng:', err);
    } finally {
      this.loading = false;
    }
  }

  setFilterRole(roleKey: string) {
    this.filterRole = roleKey;
    this.loadUsers();
  }

  handleOpenEditModal(u: User) {
    this.editingUser = u;
    this.editForm = {
      fullName: u.fullName || '',
      email: u.email || '',
      phoneNumber: u.phoneNumber || '',
      address: u.address || '',
      avatarUrl: u.avatarUrl || '',
      role: (u.role as UserRole) || 'Customer',
      newPassword: '',
    };
  }

  handleUploadEditAvatar(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      this.msg = {
        text: 'Vui lòng chọn tệp hình ảnh hợp lệ (.jpg, .png, .webp...).',
        error: true,
      };
      return;
    }

    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const size = 256;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const minSide = Math.min(img.width, img.height);
          const sx = (img.width - minSide) / 2;
          const sy = (img.height - minSide) / 2;
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
          const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.85);
          this.editForm.avatarUrl = compressedDataUrl;
        }
      };
      img.src = ev.target?.result as string;
    };
    reader.readAsDataURL(file);
    input.value = '';
  }

  async handleSaveUserEdit() {
    if (!this.editingUser) return;
    if (!this.editForm.fullName.trim()) {
      this.msg = { text: 'Họ và tên không được để trống.', error: true };
      return;
    }

    this.submitting = true;
    this.msg = null;
    try {
      const updated = await this.api.updateUserDetails(this.editingUser.id, {
        fullName: this.editForm.fullName.trim(),
        email: this.editForm.email.trim(),
        phoneNumber: this.editForm.phoneNumber.trim(),
        address: this.editForm.address.trim(),
        avatarUrl: this.editForm.avatarUrl,
        role: this.editForm.role,
        newPassword: this.editForm.newPassword.trim() || undefined,
      });

      this.users = this.users.map((u) => (u.id === this.editingUser!.id ? { ...u, ...updated } : u));
      this.msg = {
        text: `Đã cập nhật thông tin & ảnh đại diện cho "${this.editForm.fullName}" thành công!`,
      };
      this.editingUser = null;
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'Cập nhật thông tin thất bại.';
      this.msg = { text: errorMsg, error: true };
    } finally {
      this.submitting = false;
    }
  }

  async handleCreateEmployee() {
    if (!this.createForm.email || !this.createForm.password || !this.createForm.fullName) {
      this.msg = { text: 'Vui lòng nhập đầy đủ tên, email và mật khẩu', error: true };
      return;
    }

    this.submitting = true;
    this.msg = null;
    try {
      await this.api.createEmployee(this.createForm);
      this.msg = { text: `Đã tạo tài khoản ${this.createForm.fullName} thành công!` };
      this.showCreateModal = false;
      this.createForm = {
        fullName: '',
        email: '',
        password: '',
        phoneNumber: '',
        address: '',
        role: 'Staff',
      };
      this.loadUsers();
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'Tạo tài khoản thất bại.';
      this.msg = { text: errorMsg, error: true };
    } finally {
      this.submitting = false;
    }
  }

  async handleRoleChange(userId: number, newRole: string, isActive: boolean) {
    try {
      await this.api.updateUserRole(userId, { role: newRole, isActive });
      this.users = this.users.map((u) =>
        u.id === userId ? { ...u, role: newRole as UserRole, isActive } : u
      );
      this.msg = { text: 'Cập nhật quyền hạn thành công!' };
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'Cập nhật quyền thất bại.';
      this.msg = { text: errorMsg, error: true };
    }
  }

  onRoleSelectChange(u: User, event: Event) {
    const newRole = (event.target as HTMLSelectElement).value;
    this.handleRoleChange(u.id, newRole, u.isActive !== false);
  }

  get filteredUsers(): User[] {
    if (!this.searchQuery.trim()) return this.users;
    const q = this.searchQuery.toLowerCase();
    return this.users.filter(
      (u) =>
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.phoneNumber && u.phoneNumber.includes(q))
    );
  }

  getInitial(name?: string): string {
    return name ? name.charAt(0).toUpperCase() : 'U';
  }
}
