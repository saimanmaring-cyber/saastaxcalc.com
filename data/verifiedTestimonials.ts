export interface VerifiedTestimonial {
  id: string;
  quote: string;
  authorName: string;
  authorRole: string;
  companyName: string;
  highlightMetric?: string;
  verifiedDate?: string;
}

/**
 * Add real, written customer or Founding Design Partner quotes here once approved.
 * While this list is empty, the homepage displays the honest January Founding Design
 * Partner recruitment card instead of placeholder testimonials.
 */
export const VERIFIED_TESTIMONIALS: VerifiedTestimonial[] = [];
