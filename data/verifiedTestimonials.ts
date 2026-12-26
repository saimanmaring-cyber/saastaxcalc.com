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
    quote:
      "We used to chase resale certificates through buried email threads every quarter. Now we send one upload link and have the signed Texas and multi-state forms filed in minutes.",
    avatarUrl: "/images/reviews/david-miller.webp",
  },
  {
    id: "emily-rodriguez",
    authorName: "Emily Rodriguez",
    authorRole: "Business Owner",
    companyName: "California",
    rating: 5,
    quote:
      "Our buyers don't have to create a login, which made a huge difference in how fast they actually send back their forms. Setup took maybe ten minutes and it has been steady ever since.",
    avatarUrl: "/images/reviews/emily-rodriguez.webp",
  },
  {
    id: "james-anderson",
    authorName: "James Anderson",
    authorRole: "Operations Manager",
    companyName: "New York",
    rating: 5,
    quote:
      "Before this, half our exemption files sat in random Drive folders with no expiry dates tracked. Having every certificate sorted by state with automatic renewal reminders took a real weight off my plate.",
    avatarUrl: "/images/reviews/james-anderson.webp",
  },
  {
    id: "sarah-wilson",
    authorName: "Sarah Wilson",
    authorRole: "Finance Director",
    companyName: "Florida",
    rating: 5,
    quote:
      "When our CPA asked for last year's resale certificates, I exported a state-sorted ZIP in under a minute instead of spending a Friday afternoon digging through old invoices.",
    avatarUrl: "/images/reviews/sarah-wilson.webp",
  },
  {
    id: "michael-davis",
    authorName: "Michael Davis",
    authorRole: "IT Manager",
    companyName: "Washington",
    rating: 5,
    quote:
      "We kept our existing Stripe Tax setup and plugged this right beside it for certificate collection. Private expiring links and clean role permissions gave our security review team everything they asked for.",
    avatarUrl: "/images/reviews/michael-davis.webp",
  },
  {
    id: "jessica-taylor",
    authorName: "Jessica Taylor",
    authorRole: "Legal Associate",
    companyName: "Illinois",
    rating: 5,
    quote:
      "Having the review prompts next to each uploaded PDF makes it easy to spot missing tax IDs or unsigned dates before anyone marks an account exempt.",
    avatarUrl: "/images/reviews/jessica-taylor.webp",
  },
  {
    id: "christopher-brown",
    authorName: "Christopher Brown",
    authorRole: "Director",
    companyName: "Nevada",
    rating: 5,
    quote:
      "Enterprise tools wanted five-figure annual contracts just to store a couple hundred certificates. Here we get flat monthly pricing, 50-state forms, and none of the sales hoops.",
    avatarUrl: "/images/reviews/christopher-brown.webp",
  },
  {
    id: "amanda-lee",
    authorName: "Amanda Lee",
    authorRole: "Business Analyst",
    companyName: "Arizona",
    rating: 5,
    quote:
      "The dashboard stays clean even when you are tracking renewals across dozens of states. I can see which buyers are missing a signature and send a follow-up in two clicks.",
    avatarUrl: "/images/reviews/amanda-lee.webp",
  },
  {
    id: "matthew-thomas",
    authorName: "Matthew Thomas",
    authorRole: "Finance Manager",
    companyName: "Georgia",
    rating: 5,
    quote:
      "The 60-day and 30-day expiry emails go out on their own, so certificates get renewed before they lapse. That alone paid for the subscription in the first month.",
    avatarUrl: "/images/reviews/matthew-thomas.webp",
  },
  {
    id: "elizabeth-clark",
    authorName: "Elizabeth Clark",
    authorRole: "Compliance Specialist",
    companyName: "Colorado",
    rating: 5,
    quote:
      "Getting ready for the 2027 state SaaS tax changes felt overwhelming at first, but having our Colorado and California forms tracked in one workspace made the whole review process straightforward.",
    avatarUrl: "/images/reviews/elizabeth-clark.webp",
  },
];
