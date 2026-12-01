export type UserRole = "customer" | "admin";

export type Difficulty = "Beginner" | "Intermediate" | "Advanced" | "Concert";

export type LicenseTier = "personal" | "performance" | "ensemble";

export type OrderStatus = "Pending" | "Settled" | "Refunded" | "Expired";

export const LICENSE_MULTIPLIERS: Record<
  LicenseTier,
  { label: string; subtitle: string; multiplier: number }
> = {
  personal: {
    label: "Personal Study",
    subtitle: "1 printable copy for individual practice",
    multiplier: 1,
  },
  performance: {
    label: "Recital & Concert",
    subtitle: "Up to 3 copies + public recital rights",
    multiplier: 2.2,
  },
  ensemble: {
    label: "Ensemble & Studio",
    subtitle: "Up to 12 copies + studio/school distribution",
    multiplier: 3.5,
  },
};

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

export interface ScoreDTO {
  id: string;
  catalogNo: string;
  title: string;
  composer: string;
  arranger: string;
  era: string;
  instrument: string;
  difficulty: Difficulty;
  keySignature: string;
  tempoBpm: number;
  pages: number;
  priceIdr: number;
  isFree: boolean;
  description: string;
  editionNotes: string;
  previewImageUrl: string;
  collectionIds: string[];
  isOwned?: boolean;
  isSaved?: boolean;
  similarity?: number;
}

export interface CollectionDTO {
  id: string;
  title: string;
  slug: string;
  subtitle: string;
  imageUrl: string;
  featuredOnHome: boolean;
  span: "md:col-span-2" | "md:col-span-1";
  sortOrder: number;
  scoreIds: string[];
  scoreCount: number;
}

export interface OrderItemDTO {
  scoreId: string;
  title: string;
  catalogNo: string;
  license: LicenseTier;
  priceIdr: number;
}

export interface OrderDTO {
  id: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  date: string;
  totalIdr: number;
  discountIdr: number;
  couponCode: string | null;
  status: OrderStatus;
  paymentMethod: string;
  midtransTxId: string | null;
  snapToken: string | null;
  redirectUrl: string | null;
  items: OrderItemDTO[];
}
