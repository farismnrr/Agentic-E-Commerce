"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { toast } from "sonner";
import { apiFetch, readApiError } from "@/lib/api-client";
import {
  type Difficulty,
  type LicenseTier,
  type ScoreEdition,
} from "@/data/scores";

export interface CartItem {
  score: ScoreEdition;
  license: LicenseTier;
  quantity: number;
}

export interface AuthUserDTO {
  id: string;
  name: string;
  email: string;
  role: "customer" | "admin";
}

export type OrderStatus = "Settled" | "Pending" | "Refunded" | "Expired";

export interface OrderRecord {
  id: string;
  userId: string;
  date: string;
  customerName: string;
  customerEmail: string;
  items: {
    scoreId: string;
    title: string;
    catalogNo: string;
    license: LicenseTier;
    priceIdr: number;
  }[];
  totalIdr: number;
  discountIdr: number;
  couponCode: string | null;
  paymentMethod: string;
  midtransTxId: string | null;
  snapToken?: string | null;
  redirectUrl?: string | null;
  status: OrderStatus;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  traces?: { tool: string; summary: string }[];
  scores?: ScoreEdition[];
}

export interface CouponRecord {
  id: string;
  code: string;
  discountPercent: number;
  active: boolean;
  usageCount: number;
  description: string;
}

export interface StoreSettings {
  storeName: string;
  supportEmail: string;
  signedUrlMinutes: number;
  requireAccountCheckout: boolean;
  midtransProduction: boolean;
  midtransMerchantId: string;
  channels: { qris: boolean; bca: boolean; gopay: boolean; card: boolean };
  activeAiProvider: string | null;
  activeAiModel: string | null;
}

export interface CollectionItem {
  id: string;
  title: string;
  slug: string;
  subtitle: string;
  imageUrl: string;
  featuredOnHome: boolean;
  span: "md:col-span-2" | "md:col-span-1";
  scoreIds: string[];
  scoreCount: number;
}

export interface CreateScoreFormPayload {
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
  description: string;
  editionNotes: string;
  pdfFile: File;
}

interface ApiScoreDTO {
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
}

function toScoreEdition(dto: ApiScoreDTO): ScoreEdition {
  return {
    id: dto.id,
    catalogNo: dto.catalogNo,
    title: dto.title,
    composer: dto.composer,
    arranger: dto.arranger,
    era: dto.era,
    instrument: dto.instrument,
    collection: dto.collectionIds[0] ?? "anime-piano",
    collectionIds: dto.collectionIds,
    difficulty: dto.difficulty,
    grade: "",
    keySignature: dto.keySignature,
    tempoBpm: dto.tempoBpm,
    pages: dto.pages,
    priceIdr: dto.priceIdr,
    isFree: dto.isFree,
    previewImageUrl: dto.previewImageUrl,
    isUrtext: false,
    description: dto.description,
    editionNotes: dto.editionNotes,
    relatedIds: [],
  };
}

async function readErrorMessage(res: Response, fallback: string): Promise<string> {
  return readApiError(res, fallback);
}

const DEFAULT_SETTINGS: StoreSettings = {
  storeName: "Solstave Digital Sheet Music",
  supportEmail: "editions@solstave.com",
  signedUrlMinutes: 15,
  requireAccountCheckout: true,
  midtransProduction: false,
  midtransMerchantId: "",
  channels: { qris: true, bca: true, gopay: true, card: true },
  activeAiProvider: null,
  activeAiModel: null,
};

interface StoreContextValue {
  scores: ScoreEdition[];
  loadingCatalog: boolean;
  refreshCatalog: (semanticQuery?: string) => Promise<void>;
  createScore: (payload: CreateScoreFormPayload) => Promise<void>;
  updateScore: (id: string, patch: Partial<ScoreEdition>) => Promise<void>;
  deleteScore: (id: string) => Promise<void>;
  user: AuthUserDTO | null;
  authLoading: boolean;
  login: (email: string, password: string) => Promise<AuthUserDTO>;
  register: (name: string, email: string, password: string) => Promise<AuthUserDTO>;
  logout: () => Promise<void>;
  savedScoreIds: string[];
  toggleSaveScore: (scoreId: string) => Promise<void>;
  ownedScoreIds: string[];
  orders: OrderRecord[];
  refreshLibrary: () => Promise<void>;
  refreshAdminData: () => Promise<void>;
  checkout: (couponCode?: string) => Promise<{
    orderId: string;
    status: OrderStatus;
    totalIdr: number;
    snapToken: string | null;
    redirectUrl: string | null;
  }>;
  updateOrderStatus: (
    orderId: string,
    action: "settle" | "refund" | "expire" | "resend_email"
  ) => Promise<void>;
  coupons: CouponRecord[];
  createCoupon: (coupon: {
    code: string;
    discountPercent: number;
    description: string;
  }) => Promise<void>;
  toggleCoupon: (id: string, nextActive: boolean) => Promise<void>;
  deleteCoupon: (id: string) => Promise<void>;
  storeSettings: StoreSettings;
  updateStoreSettings: (patch: Partial<StoreSettings>) => Promise<void>;
  collections: CollectionItem[];
  createCollection: (col: {
    title: string;
    slug?: string;
    subtitle: string;
    imageUrl: string;
    featuredOnHome: boolean;
    span: "md:col-span-2" | "md:col-span-1";
    scoreIds: string[];
  }) => Promise<void>;
  updateCollection: (
    id: string,
    patch: {
      title?: string;
      subtitle?: string;
      imageUrl?: string;
      featuredOnHome?: boolean;
      span?: "md:col-span-2" | "md:col-span-1";
      scoreIds?: string[];
    }
  ) => Promise<void>;
  deleteCollection: (id: string) => Promise<void>;
  cart: CartItem[];
  cartCount: number;
  cartSubtotal: number;
  addToCart: (score: ScoreEdition) => void;
  removeFromCart: (scoreId: string) => void;
  clearCart: () => void;
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
  isAiOpen: boolean;
  setIsAiOpen: (open: boolean) => void;
  pendingAiPrompt: string | null;
  setPendingAiPrompt: (prompt: string | null) => void;
  openAiWithPrompt: (prompt: string) => void;
  aiMessages: ChatMessage[];
  setAiMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  activeInstrument: string;
  setActiveInstrument: (instrument: string) => void;
  activeDifficulty: string;
  setActiveDifficulty: (difficulty: string) => void;
  activeCollection: string;
  setActiveCollection: (collection: string) => void;
  activePriceType: "all" | "free" | "paid";
  setActivePriceType: (type: "all" | "free" | "paid") => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [scores, setScores] = useState<ScoreEdition[]>([]);
  const [collections, setCollections] = useState<CollectionItem[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  const [user, setUser] = useState<AuthUserDTO | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [savedScoreIds, setSavedScoreIds] = useState<string[]>([]);
  const [ownedScoreIds, setOwnedScoreIds] = useState<string[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [coupons, setCoupons] = useState<CouponRecord[]>([]);
  const [storeSettings, setStoreSettings] = useState<StoreSettings>(DEFAULT_SETTINGS);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isAiOpen, setIsAiOpen] = useState(false);
  const [pendingAiPrompt, setPendingAiPrompt] = useState<string | null>(null);
  const [aiMessages, setAiMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Hi! I'm the **Solstave Music Assistant**. Tell me your instrument, skill level, mood, or budget—or ask me to add a score directly to your cart.",
    },
  ]);

  const [activeInstrument, setActiveInstrument] = useState("All");
  const [activeDifficulty, setActiveDifficulty] = useState("All");
  const [activeCollection, setActiveCollection] = useState("All");
  const [activePriceType, setActivePriceType] = useState<"all" | "free" | "paid">("all");
  const [searchQuery, setSearchQuery] = useState("");

  const refreshCatalog = useCallback(async (semanticQuery?: string) => {
    const url = semanticQuery
      ? `/api/scores?q=${encodeURIComponent(semanticQuery)}&semantic=true`
      : "/api/scores";
    const [scoresRes, colsRes] = await Promise.all([
      apiFetch(url, { cache: "no-store" }),
      apiFetch("/api/collections", { cache: "no-store" }),
    ]);
    if (scoresRes.ok) {
      const data = (await scoresRes.json()) as { scores: ApiScoreDTO[] };
      setScores(data.scores.map(toScoreEdition));
    }
    if (colsRes.ok) {
      const data = (await colsRes.json()) as { collections: CollectionItem[] };
      setCollections(data.collections);
    }
    setLoadingCatalog(false);
  }, []);

  const refreshLibrary = useCallback(async () => {
    const res = await apiFetch("/api/library", { cache: "no-store" });
    if (!res.ok) return;
    const data = (await res.json()) as {
      ownedScoreIds: string[];
      savedScoreIds: string[];
      orders: OrderRecord[];
    };
    setOwnedScoreIds(data.ownedScoreIds);
    setSavedScoreIds(data.savedScoreIds);
    setOrders(data.orders);
  }, []);

  const refreshAdminData = useCallback(async () => {
    const [ordersRes, couponsRes, settingsRes] = await Promise.all([
      apiFetch("/api/admin/orders", { cache: "no-store" }),
      apiFetch("/api/admin/coupons", { cache: "no-store" }),
      apiFetch("/api/admin/settings", { cache: "no-store" }),
    ]);
    if (ordersRes.ok) {
      const data = (await ordersRes.json()) as { orders: OrderRecord[] };
      setOrders(data.orders);
    }
    if (couponsRes.ok) {
      const data = (await couponsRes.json()) as { coupons: CouponRecord[] };
      setCoupons(data.coupons);
    }
    if (settingsRes.ok) {
      const data = (await settingsRes.json()) as { settings: StoreSettings | null };
      if (data.settings) setStoreSettings(data.settings);
    }
  }, []);

  useEffect(() => {
    void refreshCatalog();
    apiFetch("/api/auth/me", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return null;
        const data = (await res.json()) as { user: AuthUserDTO };
        return data.user;
      })
      .then(async (me) => {
        setUser(me);
        if (me) {
          await refreshLibrary();
          if (me.role === "admin") {
            await refreshAdminData();
          }
        }
      })
      .finally(() => setAuthLoading(false));
  }, [refreshCatalog, refreshLibrary, refreshAdminData]);

  const login = useCallback(
    async (email: string, password: string): Promise<AuthUserDTO> => {
      const res = await apiFetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok) {
        throw new Error(await readErrorMessage(res, "Sign in failed"));
      }
      const data = (await res.json()) as { user: AuthUserDTO };
      setUser(data.user);
      await refreshLibrary();
      if (data.user.role === "admin") {
        await refreshAdminData();
      }
      return data.user;
    },
    [refreshLibrary, refreshAdminData]
  );

  const register = useCallback(
    async (name: string, email: string, password: string): Promise<AuthUserDTO> => {
      const res = await apiFetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });
      if (!res.ok) {
        throw new Error(await readErrorMessage(res, "Registration failed"));
      }
      const data = (await res.json()) as { user: AuthUserDTO };
      setUser(data.user);
      await refreshLibrary();
      return data.user;
    },
    [refreshLibrary]
  );

  const logout = useCallback(async () => {
    await apiFetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setOwnedScoreIds([]);
    setSavedScoreIds([]);
    setOrders([]);
  }, []);

  const toggleSaveScore = useCallback(
    async (scoreId: string) => {
      const alreadySaved = savedScoreIds.includes(scoreId);
      if (!user) {
        setSavedScoreIds((prev) =>
          alreadySaved ? prev.filter((id) => id !== scoreId) : [...prev, scoreId]
        );
        toast.success(alreadySaved ? "Removed from bookmarks" : "Saved to bookmarks", {
          id: `bookmark-${scoreId}`,
        });
        return;
      }
      const res = await apiFetch(`/api/library/saved/${encodeURIComponent(scoreId)}`, {
        method: alreadySaved ? "DELETE" : "POST",
      });
      if (!res.ok) {
        const msg = await readErrorMessage(res, "Failed to update bookmark");
        toast.error(msg, { id: `bookmark-err-${scoreId}` });
        throw new Error(msg);
      }
      setSavedScoreIds((prev) =>
        alreadySaved ? prev.filter((id) => id !== scoreId) : [...prev, scoreId]
      );
      toast.success(alreadySaved ? "Removed from bookmarks" : "Saved to bookmarks", {
        id: `bookmark-${scoreId}`,
      });
    },
    [user, savedScoreIds]
  );

  const createScore = useCallback(
    async (payload: CreateScoreFormPayload) => {
      const form = new FormData();
      form.append("title", payload.title);
      form.append("composer", payload.composer);
      form.append("arranger", payload.arranger);
      form.append("era", payload.era);
      form.append("instrument", payload.instrument);
      form.append("difficulty", payload.difficulty);
      form.append("keySignature", payload.keySignature);
      form.append("tempoBpm", String(payload.tempoBpm));
      form.append("pages", String(payload.pages));
      form.append("priceIdr", String(payload.priceIdr));
      form.append("description", payload.description);
      form.append("editionNotes", payload.editionNotes);
      form.append("pdf", payload.pdfFile);

      const res = await apiFetch("/api/admin/scores", { method: "POST", body: form });
      if (!res.ok) throw new Error(await readErrorMessage(res, "Failed to create score"));
      await refreshCatalog();
    },
    [refreshCatalog]
  );

  const updateScore = useCallback(
    async (id: string, patch: Partial<ScoreEdition>) => {
      const res = await apiFetch(`/api/admin/scores/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: patch.title,
          composer: patch.composer,
          arranger: patch.arranger,
          era: patch.era,
          instrument: patch.instrument,
          difficulty: patch.difficulty,
          keySignature: patch.keySignature,
          tempoBpm: patch.tempoBpm,
          pages: patch.pages,
          priceIdr: patch.priceIdr,
          description: patch.description,
          editionNotes: patch.editionNotes,
        }),
      });
      if (!res.ok) throw new Error(await readErrorMessage(res, "Failed to update score"));
      await refreshCatalog();
    },
    [refreshCatalog]
  );

  const deleteScore = useCallback(
    async (id: string) => {
      const res = await apiFetch(`/api/admin/scores/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error(await readErrorMessage(res, "Failed to delete score"));
      await refreshCatalog();
    },
    [refreshCatalog]
  );

  const createCollection = useCallback(
    async (col: {
      title: string;
      slug?: string;
      subtitle: string;
      imageUrl: string;
      featuredOnHome: boolean;
      span: "md:col-span-2" | "md:col-span-1";
      scoreIds: string[];
    }) => {
      const res = await apiFetch("/api/admin/collections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(col),
      });
      if (!res.ok) throw new Error(await readErrorMessage(res, "Failed to create collection"));
      await refreshCatalog();
    },
    [refreshCatalog]
  );

  const updateCollection = useCallback(
    async (
      id: string,
      patch: {
        title?: string;
        subtitle?: string;
        imageUrl?: string;
        featuredOnHome?: boolean;
        span?: "md:col-span-2" | "md:col-span-1";
        scoreIds?: string[];
      }
    ) => {
      const res = await apiFetch(`/api/admin/collections/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error(await readErrorMessage(res, "Failed to update collection"));
      await refreshCatalog();
    },
    [refreshCatalog]
  );

  const deleteCollection = useCallback(
    async (id: string) => {
      const res = await apiFetch(`/api/admin/collections/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error(await readErrorMessage(res, "Failed to delete collection"));
      await refreshCatalog();
    },
    [refreshCatalog]
  );

  const updateOrderStatus = useCallback(
    async (orderId: string, action: "settle" | "refund" | "expire" | "resend_email") => {
      const res = await apiFetch(`/api/admin/orders/${encodeURIComponent(orderId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (!res.ok) throw new Error(await readErrorMessage(res, "Failed to update order"));
      await refreshAdminData();
    },
    [refreshAdminData]
  );

  const createCoupon = useCallback(
    async (coupon: { code: string; discountPercent: number; description: string }) => {
      const res = await apiFetch("/api/admin/coupons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(coupon),
      });
      if (!res.ok) throw new Error(await readErrorMessage(res, "Failed to create coupon"));
      await refreshAdminData();
    },
    [refreshAdminData]
  );

  const toggleCoupon = useCallback(
    async (id: string, nextActive: boolean) => {
      const res = await apiFetch(`/api/admin/coupons/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: nextActive }),
      });
      if (!res.ok) throw new Error(await readErrorMessage(res, "Failed to toggle coupon"));
      await refreshAdminData();
    },
    [refreshAdminData]
  );

  const deleteCoupon = useCallback(
    async (id: string) => {
      const res = await apiFetch(`/api/admin/coupons/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error(await readErrorMessage(res, "Failed to delete coupon"));
      await refreshAdminData();
    },
    [refreshAdminData]
  );

  const updateStoreSettings = useCallback(async (patch: Partial<StoreSettings>) => {
    const res = await apiFetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (!res.ok) throw new Error(await readErrorMessage(res, "Failed to save settings"));
    const data = (await res.json()) as { settings: StoreSettings };
    if (data.settings) setStoreSettings(data.settings);
  }, []);

  const addToCart = useCallback(
    (score: ScoreEdition) => {
      const exists = cart.some((item) => item.score.id === score.id);
      if (exists) {
        toast.info(`"${score.title}" is already in your cart`, { id: `cart-${score.id}` });
        return;
      }
      setCart((prev) =>
        prev.some((item) => item.score.id === score.id)
          ? prev
          : [...prev, { score, license: "personal", quantity: 1 }]
      );
      toast.success(`Added "${score.title}" to cart`, { id: `cart-${score.id}` });
    },
    [cart]
  );

  const removeFromCart = useCallback((scoreId: string) => {
    setCart((prev) => prev.filter((item) => item.score.id !== scoreId));
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  const openAiWithPrompt = useCallback((prompt: string) => {
    const trimmed = prompt.trim();
    if (!trimmed) return;
    setPendingAiPrompt(trimmed);
    setIsAiOpen(true);
  }, []);

  const cartCount = cart.reduce((acc, item) => acc + item.quantity, 0);
  const cartSubtotal = cart.reduce(
    (acc, item) => acc + (item.score.isFree ? 0 : item.score.priceIdr) * item.quantity,
    0
  );

  const checkout = useCallback(
    async (couponCode?: string) => {
      const res = await apiFetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: cart.map((c) => ({ scoreId: c.score.id, license: c.license })),
          couponCode: couponCode?.trim() || undefined,
        }),
      });
      if (!res.ok) {
        throw new Error(await readErrorMessage(res, "Checkout failed"));
      }
      const data = (await res.json()) as {
        orderId: string;
        status: OrderStatus;
        totalIdr: number;
        snapToken: string | null;
        redirectUrl: string | null;
      };
      setCart([]);
      await refreshLibrary();
      return data;
    },
    [cart, refreshLibrary]
  );

  const contextValue = useMemo<StoreContextValue>(
    () => ({
      scores,
      loadingCatalog,
      refreshCatalog,
      createScore,
      updateScore,
      deleteScore,
      user,
      authLoading,
      login,
      register,
      logout,
      savedScoreIds,
      toggleSaveScore,
      ownedScoreIds,
      orders,
      refreshLibrary,
      refreshAdminData,
      checkout,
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
      pendingAiPrompt,
      setPendingAiPrompt,
      openAiWithPrompt,
      aiMessages,
      setAiMessages,
      activeInstrument,
      setActiveInstrument,
      activeDifficulty,
      setActiveDifficulty,
      activeCollection,
      setActiveCollection,
      activePriceType,
      setActivePriceType,
      searchQuery,
      setSearchQuery,
    }),
    [
      scores,
      loadingCatalog,
      refreshCatalog,
      createScore,
      updateScore,
      deleteScore,
      user,
      authLoading,
      login,
      register,
      logout,
      savedScoreIds,
      toggleSaveScore,
      ownedScoreIds,
      orders,
      refreshLibrary,
      refreshAdminData,
      checkout,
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
      cart,
      cartCount,
      cartSubtotal,
      addToCart,
      removeFromCart,
      clearCart,
      isCartOpen,
      isAiOpen,
      pendingAiPrompt,
      openAiWithPrompt,
      aiMessages,
      activeInstrument,
      activeDifficulty,
      activeCollection,
      activePriceType,
      searchQuery,
    ]
  );

  return <StoreContext.Provider value={contextValue}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used inside StoreProvider");
  return ctx;
}
