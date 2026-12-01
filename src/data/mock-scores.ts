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
  collection: "conservatory-piano" | "chamber-strings" | "contemporary-jazz" | "indonesian-heritage";
  difficulty: Difficulty;
  grade: string;
  keySignature: string;
  tempoBpm: number;
  pages: number;
  duration: string;
  moods: string[];
  occasions: string[];
  priceIdr: number;
  coverImage: string;
  isUrtext: boolean;
  hasAudioSync: boolean;
  description: string;
  editionNotes: string;
  /** Frequencies in Hz for gentle Web Audio API harmonic preview */
  previewChord: number[];
  relatedIds: string[];
  pdfFileName?: string;
  midiFileName?: string;
}

export const LICENSE_MULTIPLIERS: Record<
  LicenseTier,
  { label: string; subtitle: string; multiplier: number }
> = {
  personal: {
    label: "Personal Study",
    subtitle: "1 printed copy + tablet sync for private practice",
    multiplier: 1,
  },
  performance: {
    label: "Recital & Concert",
    subtitle: "Public performance rights + up to 2 accompanist copies",
    multiplier: 2.2,
  },
  ensemble: {
    label: "Ensemble & Studio",
    subtitle: "Full score + individual parts for up to 12 musicians",
    multiplier: 3.5,
  },
};

export const MOCK_SCORES: ScoreEdition[] = [
  {
    id: "clair-de-lune",
    catalogNo: "SL-0101",
    title: "Clair de Lune (Suite bergamasque, L. 75)",
    composer: "Claude Debussy",
    arranger: "Urtext Critical Edition",
    era: "Impressionist",
    instrument: "Solo Piano",
    collection: "conservatory-piano",
    difficulty: "Intermediate",
    grade: "ABRSM Grade 8",
    keySignature: "D-flat Major",
    tempoBpm: 66,
    pages: 8,
    duration: "5:10",
    moods: ["Melancholy", "Lyrical", "Nocturnal"],
    occasions: ["Recital", "Evening Study", "Wedding"],
    priceIdr: 68000,
    coverImage: "/images/cover-piano-nocturne.webp",
    isUrtext: true,
    hasAudioSync: true,
    description:
      "Engraved from the 1905 Fromont first edition with editorial pedaling suggestions and clean cross-staff beaming for effortless sight-reading.",
    editionNotes:
      "Preserves Debussy's original French expressive markings alongside discreet fingering alternatives for smaller hands.",
    previewChord: [277.18, 349.23, 415.3, 523.25],
    relatedIds: ["chopin-nocturne-op9-2", "bengawan-solo-concert"],
  },
  {
    id: "chopin-nocturne-op9-2",
    catalogNo: "SL-0104",
    title: "Nocturne in E-flat Major, Op. 9 No. 2",
    composer: "Frédéric Chopin",
    arranger: "Henle-Style Urtext",
    era: "Romantic",
    instrument: "Solo Piano",
    collection: "conservatory-piano",
    difficulty: "Intermediate",
    grade: "ABRSM Grade 7–8",
    keySignature: "E-flat Major",
    tempoBpm: 60,
    pages: 6,
    duration: "4:35",
    moods: ["Romantic", "Melancholy", "Intimate"],
    occasions: ["Recital", "Wedding", "Audition"],
    priceIdr: 55000,
    coverImage: "/images/cover-piano-nocturne.webp",
    isUrtext: true,
    hasAudioSync: true,
    description:
      "Clean bel canto phrasing with Chopin's authentic fioritura variants printed as optional ossia staves above the main line.",
    editionNotes:
      "Includes critical commentary comparing the Paris 1833 print and Chopin's annotated student copies.",
    previewChord: [311.13, 392.0, 466.16, 587.33],
    relatedIds: ["clair-de-lune", "goldberg-variations"],
  },
  {
    id: "ravel-string-quartet",
    catalogNo: "SL-0203",
    title: "String Quartet in F Major (Full Score & Parts)",
    composer: "Maurice Ravel",
    arranger: "Urtext Chamber Edition",
    era: "Impressionist",
    instrument: "String Quartet",
    collection: "chamber-strings",
    difficulty: "Concert",
    grade: "Conservatory Diploma",
    keySignature: "F Major",
    tempoBpm: 112,
    pages: 48,
    duration: "28:30",
    moods: ["Luminous", "Passionate", "Atmospheric"],
    occasions: ["Concert Hall", "Chamber Competition"],
    priceIdr: 185000,
    coverImage: "/images/cover-string-quartet.webp",
    isUrtext: true,
    hasAudioSync: true,
    description:
      "Complete conductor's study score plus four individually formatted instrumental parts with generous page-turn rests.",
    editionNotes:
      "Bowings and pizzicato articulations cross-checked against the 1910 Durand engraving.",
    previewChord: [349.23, 440.0, 523.25, 659.25],
    relatedIds: ["autumn-nocturne-violin", "clair-de-lune"],
  },
  {
    id: "recuerdos-alhambra",
    catalogNo: "SL-0302",
    title: "Recuerdos de la Alhambra",
    composer: "Francisco Tárrega",
    arranger: "Concert Guitar Urtext",
    era: "Romantic",
    instrument: "Classical Guitar",
    collection: "chamber-strings",
    difficulty: "Advanced",
    grade: "Trinity Grade 8",
    keySignature: "A Minor",
    tempoBpm: 76,
    pages: 5,
    duration: "4:15",
    moods: ["Melancholy", "Meditative", "Spanish"],
    occasions: ["Recital", "Evening Study"],
    priceIdr: 62000,
    coverImage: "/images/cover-classical-guitar.webp",
    isUrtext: true,
    hasAudioSync: true,
    description:
      "Iconic tremolo study engraved with clear right-hand p-a-m-i indications and left-hand position Roman numerals.",
    editionNotes:
      "Includes a 2-page preparatory tremolo articulation drill before the complete concert score.",
    previewChord: [220.0, 261.63, 329.63, 440.0],
    relatedIds: ["autumn-nocturne-violin", "chopin-nocturne-op9-2"],
  },
  {
    id: "waltz-for-debby",
    catalogNo: "SL-0401",
    title: "Waltz for Debby (Note-for-Note Transcription)",
    composer: "Bill Evans",
    arranger: "Transcribed by M. Hidayat",
    era: "Modern Jazz",
    instrument: "Jazz Piano",
    collection: "contemporary-jazz",
    difficulty: "Advanced",
    grade: "Jazz Voicing Study",
    keySignature: "F Major",
    tempoBpm: 138,
    pages: 10,
    duration: "5:45",
    moods: ["Warm", "Bittersweet", "Swing"],
    occasions: ["Jazz Lounge", "Recital", "Transcription Study"],
    priceIdr: 89000,
    coverImage: "/images/cover-jazz-ensemble.webp",
    isUrtext: false,
    hasAudioSync: true,
    description:
      "Complete rootless left-hand voicing transcription with chord symbols, bass counter-lines, and solo chorus breakdown.",
    editionNotes:
      "Bar numbers synced to the 1961 Village Vanguard live recording for active listening.",
    previewChord: [349.23, 440.0, 523.25, 659.25],
    relatedIds: ["midnight-tenor-ballad", "clair-de-lune"],
  },
  {
    id: "goldberg-variations",
    catalogNo: "SL-0109",
    title: "Goldberg Variations, BWV 988",
    composer: "Johann Sebastian Bach",
    arranger: "Urtext Keyboard Edition",
    era: "Baroque",
    instrument: "Solo Piano",
    collection: "conservatory-piano",
    difficulty: "Concert",
    grade: "Concert / Diploma",
    keySignature: "G Major",
    tempoBpm: 72,
    pages: 64,
    duration: "46:00",
    moods: ["Contemplative", "Architectural", "Serene"],
    occasions: ["Concert Hall", "Deep Study"],
    priceIdr: 145000,
    coverImage: "/images/cover-piano-nocturne.webp",
    isUrtext: true,
    hasAudioSync: true,
    description:
      "Uncluttered Urtext engraving of the Aria and all 30 variations with clearly separated voices for two-manual or modern piano.",
    editionNotes:
      "Ornamentation realization table included in the front matter based on C.P.E. Bach's treatise.",
    previewChord: [392.0, 493.88, 587.33, 783.99],
    relatedIds: ["chopin-nocturne-op9-2", "clair-de-lune"],
  },
  {
    id: "autumn-nocturne-violin",
    catalogNo: "SL-0208",
    title: "Autumn Nocturne for Violin & Piano",
    composer: "R. Kusuma",
    arranger: "Composer's Original Score",
    era: "Contemporary",
    instrument: "Violin & Piano",
    collection: "chamber-strings",
    difficulty: "Beginner",
    grade: "ABRSM Grade 3–4",
    keySignature: "E Minor",
    tempoBpm: 68,
    pages: 9,
    duration: "3:40",
    moods: ["Melancholy", "Gentle", "Cinematic"],
    occasions: ["Student Recital", "Wedding", "Evening Study"],
    priceIdr: 48000,
    coverImage: "/images/cover-string-quartet.webp",
    isUrtext: false,
    hasAudioSync: true,
    description:
      "Expressive contemporary duo written in first and third positions for developing violinists, paired with a lyrical piano accompaniment.",
    editionNotes:
      "Includes both the combined piano-violin score and a separate pull-out violin part.",
    previewChord: [329.63, 392.0, 493.88, 659.25],
    relatedIds: ["recuerdos-alhambra", "ravel-string-quartet"],
  },
  {
    id: "bengawan-solo-concert",
    catalogNo: "SL-0501",
    title: "Bengawan Solo (Concert Piano Paraphrase)",
    composer: "Gesang Martohartono",
    arranger: "Arr. A. Prasetyo",
    era: "Indonesian Heritage",
    instrument: "Solo Piano",
    collection: "indonesian-heritage",
    difficulty: "Intermediate",
    grade: "ABRSM Grade 6–7",
    keySignature: "F Major",
    tempoBpm: 80,
    pages: 7,
    duration: "4:20",
    moods: ["Nostalgic", "Warm", "Lyrical"],
    occasions: ["Cultural Gala", "Recital", "Encore"],
    priceIdr: 65000,
    coverImage: "/images/cover-piano-nocturne.webp",
    isUrtext: false,
    hasAudioSync: true,
    description:
      "Lush romantic-impressionist concert paraphrase of the Indonesian classic, weaving gamelan-inspired fifths into flowing arpeggios.",
    editionNotes:
      "Engraved with pedal markings and an optional simplified coda for intermediate recitalists.",
    previewChord: [349.23, 440.0, 523.25, 587.33],
    relatedIds: ["clair-de-lune", "waltz-for-debby"],
  },
];

const idrFormatter = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

export function formatIdr(amount: number): string {
  return idrFormatter.format(amount);
}
