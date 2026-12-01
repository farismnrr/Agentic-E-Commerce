"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ShoppingBag,
  Search,
  LayoutDashboard,
  Library,
  LogOut,
  Bookmark,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout, cartCount, setIsCartOpen } = useStore();
  const isDashboard = pathname?.startsWith("/dashboard") || pathname?.startsWith("/admin");
  const isLibrary = pathname?.startsWith("/library");

  const initials = user
    ? user.name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .slice(0, 2)
        .toUpperCase()
    : "";

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-8">
          <Link href="/" className="flex items-center gap-2.5 text-foreground">
            <img
              src="/images/solstave-logo.webp"
              alt="Solstave emblem"
              className="h-8 w-8 rounded-lg object-cover"
            />
            <span className="text-xl font-semibold tracking-tight">Solstave</span>
          </Link>

          <nav className="hidden md:flex items-center gap-1">
            <Button variant="ghost" size="sm" asChild>
              <Link
                href="/#catalogue"
                className={!isDashboard && !isLibrary ? "text-foreground" : "text-muted-foreground"}
              >
                Catalogue
              </Link>
            </Button>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/#collections" className="text-muted-foreground hover:text-foreground">
                Collections
              </Link>
            </Button>
            {user && (
              <Button variant="ghost" size="sm" asChild>
                <Link
                  href="/library"
                  className={isLibrary ? "text-primary font-semibold" : "text-muted-foreground"}
                >
                  <Library className="h-3.5 w-3.5" />
                  <span>My Library</span>
                </Link>
              </Button>
            )}
            {user?.role === "admin" && (
              <Button variant="ghost" size="sm" asChild>
                <Link
                  href="/dashboard"
                  className={isDashboard ? "text-primary font-semibold" : "text-muted-foreground"}
                >
                  <LayoutDashboard className="h-3.5 w-3.5" />
                  <span>Dashboard</span>
                </Link>
              </Button>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          {!isDashboard && !isLibrary && (
            <Button variant="outline" size="sm" asChild className="hidden lg:inline-flex rounded-full">
              <a href="#hero-search">
                <Search className="h-3.5 w-3.5" />
                <span>Search scores</span>
              </a>
            </Button>
          )}

          <Button size="sm" onClick={() => setIsCartOpen(true)} className="rounded-full">
            <ShoppingBag className="h-3.5 w-3.5" />
            <span>Cart</span>
            <Badge
              variant="secondary"
              className="ml-0.5 rounded-full px-1.5 py-0 text-[11px] tabular-nums"
            >
              {cartCount}
            </Badge>
          </Button>

          {!user ? (
            <div className="flex items-center gap-1.5">
              <Button variant="ghost" size="sm" asChild className="rounded-full">
                <Link href="/login">Sign In</Link>
              </Button>
              <Button variant="outline" size="sm" asChild className="hidden sm:inline-flex rounded-full">
                <Link href="/register">Register</Link>
              </Button>
            </div>
          ) : (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="rounded-full">
                  <Avatar className="h-8 w-8">
                    <AvatarFallback className="bg-primary text-xs font-semibold text-primary-foreground">
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>
                  <p className="text-xs font-semibold text-foreground">{user.name}</p>
                  <p className="text-[11px] font-normal text-muted-foreground">{user.email}</p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/library" className="cursor-pointer">
                    <Library className="mr-2 h-4 w-4" />
                    <span>My Library</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/library?tab=saved" className="cursor-pointer">
                    <Bookmark className="mr-2 h-4 w-4" />
                    <span>Saved Scores</span>
                  </Link>
                </DropdownMenuItem>
                {user.role === "admin" && (
                  <DropdownMenuItem asChild>
                    <Link href="/dashboard" className="cursor-pointer">
                      <LayoutDashboard className="mr-2 h-4 w-4" />
                      <span>Owner Dashboard</span>
                    </Link>
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => {
                    logout();
                    router.push("/");
                  }}
                  className="cursor-pointer text-destructive focus:text-destructive"
                >
                  <LogOut className="mr-2 h-4 w-4" />
                  <span>Sign Out</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>
    </header>
  );
}
