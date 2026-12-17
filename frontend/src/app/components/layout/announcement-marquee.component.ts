import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';

@Component({
  selector: 'app-announcement-marquee',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './announcement-marquee.component.html',
})
export class AnnouncementMarqueeComponent {
  readonly repeatBlocks = [0, 1, 2];
}
