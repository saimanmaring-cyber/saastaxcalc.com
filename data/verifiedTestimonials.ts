export interface VerifiedTestimonial {
  id: string;
  authorName: string;
  authorRole: string;
  companyName: string;
  rating: 1 | 2 | 3 | 4 | 5;
  quote: string;
  /** Optional relative path in /public/images/reviews/ or verified image URL */
  avatarUrl?: string;
}

/**
 * Add real, permissioned customer reviews here (aim for 10+ entries).
 * Once at least one real review is added, the homepage automatically
 * displays the compact 3D slidable review carousel with profile photos
 * and star ratings.
 */
export const VERIFIED_TESTIMONIALS: VerifiedTestimonial[] = [];
