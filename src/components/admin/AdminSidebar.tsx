"use client";

import React from "react";
import Link from "next/link";
import {
  BarChart3,
  ShoppingCart,
  Users,
  TicketPercent,
  FileMusic,
  Layers,
  Settings,
  ExternalLink,
  LogOut,
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useStore } from "@/context/StoreContext";

export type AdminModule =
  | "analytics"
  | "orders"
  | "customers"
  | "promotions"
  | "cms"
  | "collections"
  | "settings";

interface AdminSidebarProps {
  activeModule: AdminModule;
  onSelectModule: (m: AdminModule) => void;
}

export function AdminSidebar({ activeModule, onSelectModule }: AdminSidebarProps) {
  const { user, logout, orders, scores, coupons } = useStore();
  const { setOpenMobile } = useSidebar();
  const pendingCount = orders.filter((o) => o.status === "Pending").length;

  const groups: {
    label: string;
    items: { id: AdminModule; title: string; icon: React.ReactNode; badge?: number }[];
  }[] = [
    {
      label: "Overview",
      items: [{ id: "analytics", title: "Analytics", icon: <BarChart3 className="h-4 w-4" /> }],
    },
    {
      label: "Commerce",
      items: [
        {
          id: "orders",
          title: "Orders",
          icon: <ShoppingCart className="h-4 w-4" />,
          badge: pendingCount > 0 ? pendingCount : undefined,
        },
        { id: "customers", title: "Customers", icon: <Users className="h-4 w-4" /> },
        {
          id: "promotions",
          title: "Promotions",
          icon: <TicketPercent className="h-4 w-4" />,
          badge: coupons.filter((c) => c.active).length,
        },
      ],
    },
    {
      label: "Catalog",
      items: [
        {
          id: "cms",
          title: "Scores",
          icon: <FileMusic className="h-4 w-4" />,
          badge: scores.length,
        },
        { id: "collections", title: "Collections", icon: <Layers className="h-4 w-4" /> },
      ],
    },
    {
      label: "System",
      items: [{ id: "settings", title: "Settings", icon: <Settings className="h-4 w-4" /> }],
    },
  ];

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="border-b border-sidebar-border px-4 py-3.5">
        <div className="flex items-center gap-2.5">
          <img
            src="/images/solstave-logo.webp"
            alt="Solstave"
            className="h-7 w-7 shrink-0 rounded-md object-cover"
          />
          <div className="min-w-0 group-data-[collapsible=icon]:hidden">
            <p className="truncate text-sm font-semibold tracking-tight text-foreground">
              Solstave Dashboard
            </p>
          </div>
        </div>
      </SidebarHeader>

      <SidebarContent>
        {groups.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => (
                  <SidebarMenuItem key={item.id}>
                    <SidebarMenuButton
                      isActive={activeModule === item.id}
                      onClick={() => {
                        onSelectModule(item.id);
                        setOpenMobile(false);
                      }}
                      tooltip={item.title}
                    >
                      {item.icon}
                      <span>{item.title}</span>
                    </SidebarMenuButton>
                    {item.badge !== undefined && (
                      <SidebarMenuBadge className="tabular-nums">{item.badge}</SidebarMenuBadge>
                    )}
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border p-3">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild tooltip="View Storefront">
              <Link href="/">
                <ExternalLink className="h-4 w-4" />
                <span>View Storefront</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton onClick={logout} tooltip="Sign Out">
              <LogOut className="h-4 w-4 text-destructive" />
              <span className="text-destructive">Sign Out</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        <div className="mt-2 flex items-center gap-2.5 px-2 py-1 group-data-[collapsible=icon]:hidden">
          <Avatar className="h-7 w-7">
            <AvatarFallback className="bg-primary text-[11px] font-semibold text-primary-foreground">
              SO
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-foreground">
              {user?.name ?? "Store Owner"}
            </p>
            <p className="truncate text-[11px] text-muted-foreground">
              {user?.email ?? "owner@solstave.com"}
            </p>
          </div>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
