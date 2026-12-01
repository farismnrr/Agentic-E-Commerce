"use client";

import React, { createContext, useContext, useState, useRef, useEffect, useCallback, useMemo } from "react";
import {
  MOCK_SCORES,
  type ScoreEdition,
  type LicenseTier,
  LICENSE_MULTIPLIERS,
} from "@/data/mock-scores";

export interface CartItem {
  score: ScoreEdition;
  license: LicenseTier;
  quantity: number;
}

export interface MockUser {
  name: string;
  email: string;
  role: "customer" | "admin";
}

export type OrderStatus = "Settled" | "Pending" | "Refunded" | "Expired";

export interface MockOrder {
  id: string;
  date: string;
  customerName: string;
  customerEmail: string;
  items: { title: string; catalogNo: string; license: LicenseTier; priceIdr: number }[];
  totalIdr: number;
  method: string;
  midtransTxId: string;
  status: OrderStatus;
}

export interface MockCoupon {
  id: string;
  code: string;
  discountPercent: number;
  usageCount: number;
  active: boolean;
  description: string;
}

export interface StoreSettings {
  storeName: string;
  supportEmail: string;
  midtransProduction: boolean;
  midtransMerchantId: string;
  signedUrlMinutes: number;
  personalMultiplier: number;
  performanceMultiplier: number;
  ensembleMultiplier: number;
}

export interface CollectionItem {
  id: string;
  title: string;
  slug: string;
  subtitle: string;
  image: string;
  featuredOnHome: boolean;
  span: "md:col-span-2" | "md:col-span-1";
}

const INITIAL_COLLECTIONS: CollectionItem[] = [
  {
    id: "conservatory-piano",
    title: "Conservatory Piano",
    slug: "conservatory-piano",
    subtitle: "Debussy, Chopin, and Bach Urtext scores with editorial fingering",
    image: "/images/cover-piano-nocturne.webp",
    featuredOnHome: true,
    span: "md:col-span-2",
  },
  {
    id: "chamber-strings",
    title: "Chamber & Strings",
    slug: "chamber-strings",
    subtitle: "Full scores and parts for quartet, violin, and guitar",
    image: "/images/cover-string-quartet.webp",
    featuredOnHome: true,
    span: "md:col-span-1",
  },
  {
    id: "contemporary-jazz",
    title: "Contemporary Jazz",
    slug: "contemporary-jazz",
    subtitle: "Rootless voicings and bar-synced transcriptions",
    image: "/images/cover-jazz-ensemble.webp",
    featuredOnHome: true,
    span: "md:col-span-1",
  },
  {
    id: "indonesian-heritage",
    title: "Indonesian Heritage",
    slug: "indonesian-heritage",
    subtitle: "Concert piano arrangements of classic Indonesian melodies",
    image: "/images/cover-classical-guitar.webp",
    featuredOnHome: true,
    span: "md:col-span-2",
  },
];

const INITIAL_ORDERS: MockOrder[] = [
  {
    id: "SL-2026-8824",
    date: "2026-12-01",
    customerName: "Clara Pianist",
    customerEmail: "pianist@solstave.com",
    items: [
      {
        title: MOCK_SCORES[1].title,
        catalogNo: MOCK_SCORES[1].catalogNo,
        license: "personal",
        priceIdr: MOCK_SCORES[1].priceIdr,
      },
    ],
    totalIdr: MOCK_SCORES[1].priceIdr,
    method: "QRIS",
    midtransTxId: "MT-9482-AA10",
    status: "Settled",
  },
  {
    id: "SL-2026-8819",
    date: "2026-11-30",
    customerName: "Jakarta Chamber Collective",
    customerEmail: "ensemble@conservatory.id",
    items: [
      {
        title: MOCK_SCORES[2].title,
        catalogNo: MOCK_SCORES[2].catalogNo,
        license: "ensemble",
        priceIdr: Math.round(MOCK_SCORES[2].priceIdr * 3.5),
      },
    ],
    totalIdr: Math.round(MOCK_SCORES[2].priceIdr * 3.5),
    method: "BCA Virtual Account",
    midtransTxId: "MT-9471-BC88",
    status: "Settled",
  },
  {
    id: "SL-2026-8815",
    date: "2026-11-29",
    customerName: "Budi Santoso",
    customerEmail: "budi.piano@gmail.com",
    items: [
      {
        title: MOCK_SCORES[4].title,
        catalogNo: MOCK_SCORES[4].catalogNo,
        license: "performance",
        priceIdr: Math.round(MOCK_SCORES[4].priceIdr * 2.2),
      },
    ],
    totalIdr: Math.round(MOCK_SCORES[4].priceIdr * 2.2),
    method: "GoPay",
    midtransTxId: "MT-9460-GP19",
    status: "Pending",
  },
  {
    id: "SL-2026-8808",
    date: "2026-11-27",
    customerName: "Nadia Strings",
    customerEmail: "nadia.violin@outlook.com",
    items: [
      {
        title: MOCK_SCORES[6].title,
        catalogNo: MOCK_SCORES[6].catalogNo,
        license: "personal",
        priceIdr: MOCK_SCORES[6].priceIdr,
      },
      {
        title: MOCK_SCORES[3].title,
        catalogNo: MOCK_SCORES[3].catalogNo,
        license: "personal",
        priceIdr: MOCK_SCORES[3].priceIdr,
      },
    ],
    totalIdr: MOCK_SCORES[6].priceIdr + MOCK_SCORES[3].priceIdr,
    method: "Credit Card",
    midtransTxId: "MT-9442-CC04",
    status: "Settled",
  },
  {
    id: "SL-2026-8799",
    date: "2026-11-25",
    customerName: "Rama Pratama",
    customerEmail: "rama.g@yahoo.com",
    items: [
      {
        title: MOCK_SCORES[5].title,
        catalogNo: MOCK_SCORES[5].catalogNo,
        license: "personal",
        priceIdr: MOCK_SCORES[5].priceIdr,
      },
    ],
    totalIdr: MOCK_SCORES[5].priceIdr,
    method: "BCA Virtual Account",
    midtransTxId: "MT-9410-BC11",
    status: "Refunded",
  },
];

const INITIAL_COUPONS: MockCoupon[] = [
  {
    id: "c1",
    code: "RECITAL15",
    discountPercent: 15,
    usageCount: 34,
    active: true,
    description: "15% off Recital & Concert license upgrades",
  },
  {
    id: "c2",
    code: "CONSERVATORY20",
    discountPercent: 20,
    usageCount: 19,
    active: true,
    description: "20% student & conservatory discount",
  },
];

const INITIAL_SETTINGS: StoreSettings = {
  storeName: "Solstave Digital Sheet Music",
  supportEmail: "editions@solstave.com",
  midtransProduction: false,
  midtransMerchantId: "G849201944",
  signedUrlMinutes: 15,
  personalMultiplier: 1,
  performanceMultiplier: 2.2,
  ensembleMultiplier: 3.5,
};

interface StoreContextValue {
  // Catalog CRUD
  scores: ScoreEdition[];
  createScore: (score: ScoreEdition) => void;
  updateScore: (score: ScoreEdition) => void;
  deleteScore: (id: string) => void;
  // Auth
  user: MockUser | null;
  login: (email: string, role?: "customer" | "admin", name?: string) => void;
  register: (name: string, email: string) => void;
  logout: () => void;
  // Library & Bookmarks
  savedScoreIds: string[];
  toggleSaveScore: (scoreId: string) => void;
  ownedScoreIds: string[];
  // ERP Orders, Coupons & Settings
  orders: MockOrder[];
  completeOrder: (method: string) => MockOrder;
  updateOrderStatus: (orderId: string, status: OrderStatus) => void;
  coupons: MockCoupon[];
  createCoupon: (coupon: Omit<MockCoupon, "id" | "usageCount">) => void;
  toggleCoupon: (id: string) => void;
  deleteCoupon: (id: string) => void;
  storeSettings: StoreSettings;
  updateStoreSettings: (next: Partial<StoreSettings>) => void;
  collections: CollectionItem[];
  createCollection: (col: Omit<CollectionItem, "id">) => string;
  updateCollection: (col: CollectionItem) => void;
  deleteCollection: (id: string) => void;
  toggleCollectionFeatured: (id: string) => void;
  setCollectionScores: (collectionId: string, scoreIds: string[]) => void;
  // Cart
  cart: CartItem[];
  cartCount: number;
  cartSubtotal: number;
  addToCart: (score: ScoreEdition, license?: LicenseTier) => void;
  removeFromCart: (scoreId: string, license: LicenseTier) => void;
  clearCart: () => void;
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
  isAiOpen: boolean;
  setIsAiOpen: (open: boolean) => void;
  selectedScore: ScoreEdition | null;
  setSelectedScore: (score: ScoreEdition | null) => void;
  // Filters
  activeInstrument: string;
  setActiveInstrument: (instrument: string) => void;
  activeDifficulty: string;
  setActiveDifficulty: (difficulty: string) => void;
  activeCollection: string;
  setActiveCollection: (collection: string) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  // Audio companion
  playingScore: ScoreEdition | null;
  isPlaying: boolean;
  playProgress: number;
  togglePlayScore: (score: ScoreEdition) => void;
  stopAudio: () => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [scores, setScores] = useState<ScoreEdition[]>(MOCK_SCORES);
  const [user, setUser] = useState<MockUser | null>(null);
  const [savedScoreIds, setSavedScoreIds] = useState<string[]>(["clair-de-lune", "waltz-for-debby"]);
  const [ownedScoreIds, setOwnedScoreIds] = useState<string[]>([
    "chopin-nocturne-op9-2",
    "clair-de-lune",
    "autumn-nocturne-violin",
  ]);
  const [orders, setOrders] = useState<MockOrder[]>(INITIAL_ORDERS);
  const [coupons, setCoupons] = useState<MockCoupon[]>(INITIAL_COUPONS);
  const [storeSettings, setStoreSettings] = useState<StoreSettings>(INITIAL_SETTINGS);
  const [collections, setCollections] = useState<CollectionItem[]>(INITIAL_COLLECTIONS);

  const [cart, setCart] = useState<CartItem[]>([
    { score: MOCK_SCORES[0], license: "personal", quantity: 1 },
  ]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isAiOpen, setIsAiOpen] = useState(false);
  const [selectedScore, setSelectedScore] = useState<ScoreEdition | null>(null);

  const [activeInstrument, setActiveInstrument] = useState("All");
  const [activeDifficulty, setActiveDifficulty] = useState("All");
  const [activeCollection, setActiveCollection] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");

  const [playingScore, setPlayingScore] = useState<ScoreEdition | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playProgress, setPlayProgress] = useState(0);
  const playProgressRef = useRef(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const login = useCallback((email: string, role: "customer" | "admin" = "customer", name?: string) => {
    const derivedName = name || email.split("@")[0].replace(/[._-]/g, " ");
    setUser({
      name: derivedName.charAt(0).toUpperCase() + derivedName.slice(1),
      email,
      role,
    });
  }, []);

  const register = useCallback((name: string, email: string) => {
    setUser({ name, email, role: "customer" });
  }, []);

  const logout = useCallback(() => {
    setUser(null);
  }, []);

  const toggleSaveScore = useCallback((scoreId: string) => {
    setSavedScoreIds((prev) =>
      prev.includes(scoreId) ? prev.filter((id) => id !== scoreId) : [...prev, scoreId]
    );
  }, []);

  const createScore = useCallback((score: ScoreEdition) => {
    setScores((prev) => [score, ...prev]);
  }, []);

  const updateScore = useCallback((updated: ScoreEdition) => {
    setScores((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
  }, []);

  const deleteScore = useCallback((id: string) => {
    setScores((prev) => prev.filter((s) => s.id !== id));
  }, []);

  const updateOrderStatus = useCallback((orderId: string, status: OrderStatus) => {
    setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, status } : o)));
  }, []);

  const createCoupon = useCallback((coupon: Omit<MockCoupon, "id" | "usageCount">) => {
    setCoupons((prev) => [
      { ...coupon, id: `c-${Date.now()}`, usageCount: 0 },
      ...prev,
    ]);
  }, []);

  const toggleCoupon = useCallback((id: string) => {
    setCoupons((prev) => prev.map((c) => (c.id === id ? { ...c, active: !c.active } : c)));
  }, []);

  const deleteCoupon = useCallback((id: string) => {
    setCoupons((prev) => prev.filter((c) => c.id !== id));
  }, []);

  const updateStoreSettings = useCallback((next: Partial<StoreSettings>) => {
    setStoreSettings((prev) => ({ ...prev, ...next }));
  }, []);

  const createCollection = useCallback((col: Omit<CollectionItem, "id">) => {
    const id = col.slug || `col-${Date.now()}`;
    setCollections((prev) => [...prev, { ...col, id }]);
    return id;
  }, []);

  const updateCollection = useCallback((updated: CollectionItem) => {
    setCollections((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
  }, []);

  const deleteCollection = useCallback((id: string) => {
    setCollections((prev) => prev.filter((c) => c.id !== id));
  }, []);

  const toggleCollectionFeatured = useCallback((id: string) => {
    setCollections((prev) =>
      prev.map((c) => (c.id === id ? { ...c, featuredOnHome: !c.featuredOnHome } : c))
    );
  }, []);

  const setCollectionScores = useCallback((collectionId: string, scoreIds: string[]) => {
    const scoreIdSet = new Set(scoreIds);
    setScores((prev) =>
      prev.map((s) =>
        scoreIdSet.has(s.id)
          ? { ...s, collection: collectionId as ScoreEdition["collection"] }
          : s
      )
    );
  }, []);

  const playHarmonicPreview = useCallback((chord: number[]) => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtxRef.current) audioCtxRef.current = new AudioCtx();
      const ctx = audioCtxRef.current;
      if (ctx.state === "suspended") void ctx.resume();
      const now = ctx.currentTime;
      chord.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, now + idx * 0.16);
        gain.gain.setValueAtTime(0.0001, now + idx * 0.16);
        gain.gain.exponentialRampToValueAtTime(0.06, now + idx * 0.16 + 0.08);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.16 + 2.2);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.16);
        osc.stop(now + idx * 0.16 + 2.3);
      });
    } catch {
      // Ignore audio errors
    }
  }, []);

  const stopAudio = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    playProgressRef.current = 0;
    setIsPlaying(false);
    setPlayProgress(0);
    setPlayingScore(null);
  }, []);

  const togglePlayScore = useCallback(
    (score: ScoreEdition) => {
      if (playingScore?.id === score.id && isPlaying) {
        setIsPlaying(false);
        if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }
        return;
      }
      setPlayingScore(score);
      setIsPlaying(true);
      playProgressRef.current = 0;
      setPlayProgress(0);
      playHarmonicPreview(score.previewChord);

      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = setInterval(() => {
        const next = playProgressRef.current + 2;
        if (next >= 100) {
          playProgressRef.current = 0;
          setPlayProgress(0);
          setIsPlaying(false);
          if (timerRef.current) {
            clearInterval(timerRef.current);
            timerRef.current = null;
          }
        } else {
          playProgressRef.current = next;
          setPlayProgress(next);
        }
      }, 200);
    },
    [playingScore, isPlaying, playHarmonicPreview]
  );

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const addToCart = useCallback((score: ScoreEdition, license: LicenseTier = "personal") => {
    setCart((prev) => {
      const existing = prev.find((item) => item.score.id === score.id && item.license === license);
      if (existing) {
        return prev.map((item) =>
          item.score.id === score.id && item.license === license
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }
      return [...prev, { score, license, quantity: 1 }];
    });
  }, []);

  const removeFromCart = useCallback((scoreId: string, license: LicenseTier) => {
    setCart((prev) =>
      prev.filter((item) => !(item.score.id === scoreId && item.license === license))
    );
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  const cartCount = cart.reduce((acc, item) => acc + item.quantity, 0);
  const cartSubtotal = cart.reduce(
    (acc, item) =>
      acc +
      Math.round(item.score.priceIdr * LICENSE_MULTIPLIERS[item.license].multiplier) *
        item.quantity,
    0
  );

  const completeOrder = useCallback(
    (method: string): MockOrder => {
      const newOrder: MockOrder = {
        id: `SL-2026-${Math.floor(8900 + Math.random() * 900)}`,
        date: new Date().toISOString().slice(0, 10),
        customerName: user?.name ?? "Guest Customer",
        customerEmail: user?.email ?? "guest@solstave.com",
        items: cart.map((c) => ({
          title: c.score.title,
          catalogNo: c.score.catalogNo,
          license: c.license,
          priceIdr: Math.round(c.score.priceIdr * LICENSE_MULTIPLIERS[c.license].multiplier),
        })),
        totalIdr: cartSubtotal,
        method,
        midtransTxId: `MT-${Math.floor(1000 + Math.random() * 8999)}-SN`,
        status: "Settled",
      };
      setOrders((prev) => [newOrder, ...prev]);
      setOwnedScoreIds((prev) => {
        const next = new Set(prev);
        cart.forEach((c) => next.add(c.score.id));
        return Array.from(next);
      });
      setCart([]);
      return newOrder;
    },
    [cart, cartSubtotal, user]
  );

  const contextValue = useMemo<StoreContextValue>(
    () => ({
      scores,
      createScore,
      updateScore,
      deleteScore,
      user,
      login,
      register,
      logout,
      savedScoreIds,
      toggleSaveScore,
      ownedScoreIds,
      orders,
      completeOrder,
      updateOrderStatus,
      coupons,
      createCoupon,
      toggleCoupon,
      deleteCoupon,
      storeSettings,
      updateStoreSettings,
      collections,
      createCollection,
      updateCollection,
      deleteCollection,
      toggleCollectionFeatured,
      setCollectionScores,
      cart,
      cartCount,
      cartSubtotal,
      addToCart,
      removeFromCart,
      clearCart,
      isCartOpen,
      setIsCartOpen,
      isAiOpen,
      setIsAiOpen,
      selectedScore,
      setSelectedScore,
      activeInstrument,
      setActiveInstrument,
      activeDifficulty,
      setActiveDifficulty,
      activeCollection,
      setActiveCollection,
      searchQuery,
      setSearchQuery,
      playingScore,
      isPlaying,
      playProgress,
      togglePlayScore,
      stopAudio,
    }),
    [
      scores,
      createScore,
      updateScore,
      deleteScore,
      user,
      login,
      register,
      logout,
      savedScoreIds,
      toggleSaveScore,
      ownedScoreIds,
      orders,
      completeOrder,
      updateOrderStatus,
      coupons,
      createCoupon,
      toggleCoupon,
      deleteCoupon,
      storeSettings,
      updateStoreSettings,
      collections,
      createCollection,
      updateCollection,
      deleteCollection,
      toggleCollectionFeatured,
      setCollectionScores,
      cart,
      cartCount,
      cartSubtotal,
      addToCart,
      removeFromCart,
      clearCart,
      isCartOpen,
      isAiOpen,
      selectedScore,
      activeInstrument,
      activeDifficulty,
      activeCollection,
      searchQuery,
      playingScore,
      isPlaying,
      playProgress,
      togglePlayScore,
      stopAudio,
    ]
  );

  return <StoreContext.Provider value={contextValue}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used inside StoreProvider");
  return ctx;
}
