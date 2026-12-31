import { Routes } from '@angular/router';
import { adminGuard, authGuard, staffGuard } from './guards/role.guard';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/home/home.component').then((m) => m.HomeComponent),
  },
  {
    path: 'menu',
    loadComponent: () =>
      import('./pages/menu/menu.component').then((m) => m.MenuComponent),
  },
  {
    path: 'menu/:slug',
    loadComponent: () =>
      import('./pages/menu/product-detail.component').then(
        (m) => m.ProductDetailComponent
      ),
  },
  {
    path: 'auth/login',
    loadComponent: () =>
      import('./pages/auth/login.component').then((m) => m.LoginComponent),
  },
  {
    path: 'auth/register',
    loadComponent: () =>
      import('./pages/auth/register.component').then((m) => m.RegisterComponent),
  },
  {
    path: 'auth/forgot-password',
    loadComponent: () =>
      import('./pages/auth/forgot-password.component').then(
        (m) => m.ForgotPasswordComponent
      ),
  },
  {
    path: 'profile',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/profile/profile.component').then((m) => m.ProfileComponent),
  },
  {
    path: 'cart',
    loadComponent: () =>
      import('./pages/cart/cart.component').then((m) => m.CartComponent),
  },
  {
    path: 'checkout',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/checkout/checkout.component').then((m) => m.CheckoutComponent),
  },
  {
    path: 'orders',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/orders/orders.component').then((m) => m.OrdersComponent),
  },
  {
    path: 'orders/payment-success',
    loadComponent: () =>
      import('./pages/orders/payment-success.component').then(
        (m) => m.PaymentSuccessComponent
      ),
  },
  {
    path: 'orders/payment-cancel',
    loadComponent: () =>
      import('./pages/orders/payment-cancel.component').then(
        (m) => m.PaymentCancelComponent
      ),
  },
  {
    path: 'orders/:id',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/orders/order-detail.component').then(
        (m) => m.OrderDetailComponent
      ),
  },
  {
    path: 'diy',
    loadComponent: () =>
      import('./pages/diy/diy.component').then((m) => m.DiyComponent),
  },
  {
    path: 'ai-barista',
    loadComponent: () =>
      import('./pages/ai-barista/ai-barista.component').then(
        (m) => m.AiBaristaComponent
      ),
  },
  // Strictly Admin-Only Portal
  {
    path: 'admin',
    canActivate: [adminGuard],
    loadComponent: () =>
      import('./pages/admin/admin-layout.component').then(
        (m) => m.AdminLayoutComponent
      ),
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./pages/admin/admin-dashboard.component').then(
            (m) => m.AdminDashboardComponent
          ),
      },
      {
        path: 'products',
        loadComponent: () =>
          import('./pages/admin/admin-products.component').then(
            (m) => m.AdminProductsComponent
          ),
      },
      {
        path: 'orders',
        loadComponent: () =>
          import('./pages/admin/admin-orders.component').then(
            (m) => m.AdminOrdersComponent
          ),
      },
      {
        path: 'inventory',
        loadComponent: () =>
          import('./pages/admin/admin-inventory.component').then(
            (m) => m.AdminInventoryComponent
          ),
      },
      {
        path: 'staff',
        loadComponent: () =>
          import('./pages/admin/admin-staff.component').then(
            (m) => m.AdminStaffComponent
          ),
      },
      {
        path: 'audit-logs',
        loadComponent: () =>
          import('./pages/admin/admin-audit-logs.component').then(
            (m) => m.AdminAuditLogsComponent
          ),
      },
    ],
  },
  // Staff & Admin Operational Workspace (with shared left sidebar)
  {
    path: '',
    canActivate: [staffGuard],
    loadComponent: () =>
      import('./pages/staff-dashboard/staff-layout.component').then(
        (m) => m.StaffLayoutComponent
      ),
    children: [
      {
        path: 'staff-dashboard',
        loadComponent: () =>
          import('./pages/staff-dashboard/staff-dashboard.component').then(
            (m) => m.StaffDashboardComponent
          ),
      },
      {
        path: 'staff',
        loadComponent: () =>
          import('./pages/staff/staff.component').then((m) => m.StaffComponent),
      },
      {
        path: 'counter',
        loadComponent: () =>
          import('./pages/counter/counter.component').then((m) => m.CounterComponent),
      },
      {
        path: 'warehouse',
        loadComponent: () =>
          import('./pages/warehouse/warehouse.component').then(
            (m) => m.WarehouseComponent
          ),
      },
      {
        path: 'delivery',
        loadComponent: () =>
          import('./pages/delivery/delivery.component').then(
            (m) => m.DeliveryComponent
          ),
      },
    ],
  },
  {
    path: '**',
    redirectTo: '',
  },
];
