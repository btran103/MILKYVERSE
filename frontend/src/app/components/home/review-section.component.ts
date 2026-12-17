import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { User } from '../../models';
import { CommentItem } from './types';

@Component({
  selector: 'app-review-section',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, LucideAngularModule],
  templateUrl: './review-section.component.html',
})
export class ReviewSectionComponent {
  @Input() comments: CommentItem[] = [];
  @Input() user: User | null = null;
  @Input() newCommentText = '';
  @Output() newCommentTextChange = new EventEmitter<string>();
  @Input() newCommentRating = 5;
  @Output() newCommentRatingChange = new EventEmitter<number>();
  @Output() addReview = new EventEmitter<void>();

  readonly stars = [1, 2, 3, 4, 5];

  get avgRating(): string {
    if (!this.comments || this.comments.length === 0) return '5.0';
    const sum = this.comments.reduce((acc, c) => acc + (c.rating || 5), 0);
    return (sum / this.comments.length).toFixed(1);
  }

  get totalCount(): number {
    return this.comments?.length ?? 0;
  }

  get visibleComments(): CommentItem[] {
    return (this.comments || []).slice(0, 4);
  }

  getStarsArray(rating: number): number[] {
    const count = Math.max(0, Math.min(5, Math.round(rating || 5)));
    return Array.from({ length: count }, (_, i) => i);
  }

  getInitial(name?: string): string {
    return (name || 'U').charAt(0).toUpperCase();
  }

  setRating(s: number) {
    this.newCommentRating = s;
    this.newCommentRatingChange.emit(s);
  }

  onTextChange(val: string) {
    this.newCommentText = val;
    this.newCommentTextChange.emit(val);
  }

  onSubmit() {
    this.addReview.emit();
  }
}
