"use client";

import React, { useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { Lock, ArrowLeft } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { AdminSidebar, type AdminModule } from "@/components/admin/AdminSidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";

function DashboardModuleSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
      </div>
      <Skeleton className="h-[320px] w-full rounded-xl" />
    </div>
  );
}

const AnalyticsView = dynamic(
  () => import("@/components/admin/AnalyticsView").then((m) => m.AnalyticsView),
  { ssr: false, loading: () => <DashboardModuleSkeleton /> }
);
const OrdersView = dynamic(
  () => import("@/components/admin/OrdersView").then((m) => m.OrdersView),
  { ssr: false, loading: () => <DashboardModuleSkeleton /> }
);
const CmsScoresView = dynamic(
  () => import("@/components/admin/CmsScoresView").then((m) => m.CmsScoresView),
  { ssr: false, loading: () => <DashboardModuleSkeleton /> }
);
const CustomersView = dynamic(
  () => import("@/components/admin/CustomersPromotionsViews").then((m) => m.CustomersView),
  { ssr: false, loading: () => <DashboardModuleSkeleton /> }
);
const PromotionsView = dynamic(
  () => import("@/components/admin/CustomersPromotionsViews").then((m) => m.PromotionsView),
  { ssr: false, loading: () => <DashboardModuleSkeleton /> }
);
const CollectionsView = dynamic(
  () => import("@/components/admin/CollectionsView").then((m) => m.CollectionsView),
  { ssr: false, loading: () => <DashboardModuleSkeleton /> }
);
const SettingsView = dynamic(
  () => import("@/components/admin/SettingsView").then((m) => m.SettingsView),
  { ssr: false, loading: () => <DashboardModuleSkeleton /> }
);

const MODULE_TITLES: Record<AdminModule, string> = {
  analytics: "Analytics",
  orders: "Orders",
  customers: "Customers",
  promotions: "Promotions",
  cms: "Scores",
  collections: "Collections",
  settings: "Settings",
};

export default function DashboardPage() {
  const { user } = useStore();
  const [activeModule, setActiveModule] = useState<AdminModule>("analytics");

  if (user?.role !== "admin") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6 text-foreground">
        <Card className="w-full max-w-md">
          <CardContent className="space-y-4 p-8 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Lock className="h-6 w-6" />
            </div>
            <h1 className="text-xl font-semibold tracking-tight">Solstave Dashboard</h1>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Sign in to manage your music catalog, customer orders, promotions, and store
              settings.
            </p>
            <div className="space-y-2 pt-2">
              <Button size="lg" asChild className="w-full">
                <Link href="/login">Sign in as Store Owner</Link>
              </Button>
              <Button variant="ghost" size="sm" asChild className="w-full text-muted-foreground">
                <Link href="/">
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Back to Storefront</span>
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <SidebarProvider>
      <AdminSidebar activeModule={activeModule} onSelectModule={setActiveModule} />
      <SidebarInset>
        <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-4 border-b border-border bg-background/90 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-2.5">
            <SidebarTrigger className="-ml-1" />
            <Separator orientation="vertical" className="h-4" />
            <Breadcrumb>
              <BreadcrumbList>
                <BreadcrumbItem className="hidden sm:inline-flex">
                  <span className="text-xs text-muted-foreground">Dashboard</span>
                </BreadcrumbItem>
                <BreadcrumbSeparator className="hidden sm:inline-flex" />
                <BreadcrumbItem>
                  <BreadcrumbPage className="text-xs font-semibold">
                    {MODULE_TITLES[activeModule]}
                  </BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>
          </div>
        </header>

        <div className="flex-1 p-4 sm:p-6 lg:p-8">
          {activeModule === "analytics" && <AnalyticsView />}
          {activeModule === "orders" && <OrdersView />}
          {activeModule === "customers" && <CustomersView />}
          {activeModule === "promotions" && <PromotionsView />}
          {activeModule === "cms" && <CmsScoresView />}
          {activeModule === "collections" && <CollectionsView />}
          {activeModule === "settings" && <SettingsView />}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
