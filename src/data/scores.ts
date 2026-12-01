export type Difficulty = "Beginner" | "Intermediate" | "Advanced" | "Concert";
export type LicenseTier = "personal" | "performance" | "ensemble";

export interface ScoreEdition {
  id: string;
  catalogNo: string;
  title: string;
  composer: string;
  arranger: string;
  era: string;
  instrument: string;
  collection: string;
  collectionIds?: string[];
  difficulty: Difficulty;
  grade: string;
  keySignature: string;
  tempoBpm: number;
  pages: number;
  priceIdr: number;
  isFree: boolean;
  previewImageUrl: string;
  coverImage?: string;
  isUrtext: boolean;
  description: string;
  editionNotes: string;
  relatedIds: string[];
  pdfFileName?: string;
}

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

const idrFormatter = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

export function formatIdr(amount: number): string {
  if (amount <= 0) return "Free";
  return idrFormatter.format(amount);
}
