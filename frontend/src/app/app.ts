import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { NavbarComponent } from './components/layout/navbar.component';
import { AnnouncementMarqueeComponent } from './components/layout/announcement-marquee.component';
import { FooterComponent } from './components/layout/footer.component';
import { AiBaristaWidgetComponent } from './components/layout/ai-barista-widget.component';
import { AuthRequiredModalComponent } from './components/auth/auth-required-modal.component';
import { CartService } from './services/cart.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    RouterOutlet,
    NavbarComponent,
    AnnouncementMarqueeComponent,
    FooterComponent,
    AiBaristaWidgetComponent,
    AuthRequiredModalComponent,
  ],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  readonly cart = inject(CartService);
}
