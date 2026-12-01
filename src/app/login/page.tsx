"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { useStore } from "@/context/StoreContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login, setIsCartOpen } = useStore();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const isCheckoutRedirect = searchParams.get("checkout") === "1";

  const redirectAfterAuth = (role: "customer" | "admin") => {
    if (role === "admin") {
      router.push("/dashboard");
      return;
    }
    if (isCheckoutRedirect) {
      setIsCartOpen(true);
      router.push("/");
    } else {
      router.push("/library");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const user = await login(email.trim(), password);
      toast.success(`Signed in as ${user.name}`);
      redirectAfterAuth(user.role);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Sign in failed.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid min-h-screen grid-cols-1 bg-background lg:h-screen lg:grid-cols-12 lg:overflow-hidden">
      <div className="relative hidden h-full overflow-hidden lg:col-span-6 lg:block">
        <img
          src="/images/auth-studio-hero.webp"
          alt="Classical music score on a walnut stand in studio light"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
        <div className="absolute bottom-8 left-8 right-8 text-white">
          <p className="text-xl font-semibold tracking-tight">
            Your digital sheet music, ready on every stand.
          </p>
          <p className="mt-1.5 text-sm text-white/80">
            Access purchased scores, saved bookmarks, and instant PDF downloads from one library.
          </p>
        </div>
      </div>

      <div className="flex flex-col justify-center px-6 py-6 sm:px-10 lg:col-span-6 lg:h-full lg:overflow-y-auto">
        <div className="mx-auto w-full max-w-md">
          <Button variant="ghost" size="sm" asChild className="mb-3 -ml-2 text-muted-foreground">
            <Link href="/">
              <ArrowLeft className="h-4 w-4" />
              <span>Back to Solstave</span>
            </Link>
          </Button>

          <Card>
            <CardHeader className="pb-4">
              <CardTitle className="text-xl font-semibold tracking-tight">
                Sign in to Solstave
              </CardTitle>
              <CardDescription className="text-xs">
                {isCheckoutRedirect
                  ? "Sign in to complete your checkout and unlock instant PDF downloads."
                  : "Sign in to open your score library, bookmarks, or store dashboard."}
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              {errorMsg && (
                <div className="rounded-xl bg-destructive/10 p-3 text-xs text-destructive">
                  {errorMsg}
                </div>
              )}

              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
                <div className="space-y-1">
                  <Label htmlFor="login-email" className="text-xs">
                    Email <span className="text-destructive" aria-hidden="true">*</span>
                  </Label>
                  <Input
                    id="login-email"
                    type="email"
                    required
                    placeholder="customer@solstave.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="login-password" className="text-xs">
                      Password <span className="text-destructive" aria-hidden="true">*</span>
                    </Label>
                    <Link
                      href="/forgot-password"
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      Forgot password?
                    </Link>
                  </div>
                  <PasswordInput
                    id="login-password"
                    required
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>
                <Button type="submit" className="w-full" disabled={submitting}>
                  {submitting ? "Signing in..." : "Sign In"}
                </Button>
              </form>

              <Separator />

              <div className="flex items-center justify-between pt-1 text-xs text-muted-foreground">
                <span>New to Solstave?</span>
                <Link
                  href={isCheckoutRedirect ? "/register?checkout=1" : "/register"}
                  className="font-semibold text-primary hover:underline"
                >
                  Create an account
                </Link>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <LoginForm />
    </Suspense>
  );
}
