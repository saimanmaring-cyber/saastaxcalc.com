export interface VerifiedTestimonial {
  id: string;
  authorName: string;
  authorRole: string;
  companyName: string;
  rating: 1 | 2 | 3 | 4 | 5;
  quote: string;
  avatarUrl?: string;
}

export const VERIFIED_TESTIMONIALS: VerifiedTestimonial[] = [
  {
    id: "david-miller",
    authorName: "David Miller",
    authorRole: "Compliance Officer",
    companyName: "Texas",
    rating: 5,
    quote: "SaaSTaxCalc makes certificate management effortless.",
    avatarUrl: "/images/reviews/david-miller.webp",
  },
  {
    id: "emily-rodriguez",
    authorName: "Emily Rodriguez",
    authorRole: "Business Owner",
    companyName: "California",
    rating: 5,
    quote: "Simple, fast and incredibly reliable. Highly recommended!",
    avatarUrl: "/images/reviews/emily-rodriguez.webp",
  },
  {
    id: "james-anderson",
    authorName: "James Anderson",
    authorRole: "Operations Manager",
    companyName: "New York",
    rating: 5,
    quote: "Finally, a tool that keeps all my exemption certificates organized.",
    avatarUrl: "/images/reviews/james-anderson.webp",
  },
  {
    id: "sarah-wilson",
    authorName: "Sarah Wilson",
    authorRole: "Finance Director",
    companyName: "Florida",
    rating: 5,
    quote: "A must-have for compliance teams. Super easy to use!",
    avatarUrl: "/images/reviews/sarah-wilson.webp",
  },
  {
    id: "michael-davis",
    authorName: "Michael Davis",
    authorRole: "IT Manager",
    companyName: "Washington",
    rating: 5,
    quote: "Saves hours of work and keeps everything secure. Great product!",
    avatarUrl: "/images/reviews/michael-davis.webp",
  },
  {
    id: "jessica-taylor",
    authorName: "Jessica Taylor",
    authorRole: "Legal Associate",
    companyName: "Illinois",
    rating: 5,
    quote: "Efficient, intuitive, and exactly what we needed.",
    avatarUrl: "/images/reviews/jessica-taylor.webp",
  },
  {
    id: "christopher-brown",
    authorName: "Christopher Brown",
    authorRole: "Director",
    companyName: "Nevada",
    rating: 5,
    quote: "The best solution for managing exemption certificates.",
    avatarUrl: "/images/reviews/christopher-brown.webp",
  },
  {
    id: "amanda-lee",
    authorName: "Amanda Lee",
    authorRole: "Business Analyst",
    companyName: "Arizona",
    rating: 5,
    quote: "Clean interface and powerful features. Highly recommended!",
    avatarUrl: "/images/reviews/amanda-lee.webp",
  },
  {
    id: "matthew-thomas",
    authorName: "Matthew Thomas",
    authorRole: "Finance Manager",
    companyName: "Georgia",
    rating: 5,
    quote: "Reliable, secure, and super easy to get started.",
    avatarUrl: "/images/reviews/matthew-thomas.webp",
  },
  {
    id: "elizabeth-clark",
    authorName: "Elizabeth Clark",
    authorRole: "Compliance Specialist",
    companyName: "Colorado",
    rating: 5,
    quote: "SaaSTaxCalc has simplified our compliance process.",
    avatarUrl: "/images/reviews/elizabeth-clark.webp",
  },
];
