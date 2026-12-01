"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Lock, ArrowLeft } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { AdminSidebar, type AdminModule } from "@/components/admin/AdminSidebar";
import { AnalyticsView } from "@/components/admin/AnalyticsView";
import { OrdersView } from "@/components/admin/OrdersView";
import { CmsScoresView } from "@/components/admin/CmsScoresView";
import {
  CustomersView,
  PromotionsView,
} from "@/components/admin/CustomersPromotionsViews";
import { CollectionsView } from "@/components/admin/CollectionsView";
import { SettingsView } from "@/components/admin/SettingsView";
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
  const { user, login } = useStore();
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
              <Button
                size="lg"
                className="w-full"
                onClick={() => login("owner@solstave.com", "admin", "Store Owner")}
              >
                Sign in as Store Owner (Demo)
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
