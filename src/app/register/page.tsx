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

function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { register, setIsCartOpen } = useStore();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const isCheckoutRedirect = searchParams.get("checkout") === "1";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !password) return;
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await register(name.trim(), email.trim(), password);
      toast.success("Account created successfully");
      if (isCheckoutRedirect) {
        setIsCartOpen(true);
        router.push("/");
      } else {
        router.push("/library");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Registration failed.";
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
            Build your permanent sheet music library.
          </p>
          <p className="mt-1.5 text-sm text-white/80">
            Register once to check out securely and download your PDFs anytime.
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
                Create Customer Account
              </CardTitle>
              <CardDescription className="text-xs">
                {isCheckoutRedirect
                  ? "Create an account to proceed to checkout and save your PDFs."
                  : "Join Solstave to bookmark scores and keep your downloads synced."}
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
                  <Label htmlFor="reg-name" className="text-xs">
                    Full Name <span className="text-destructive" aria-hidden="true">*</span>
                  </Label>
                  <Input
                    id="reg-name"
                    required
                    placeholder="Clara Pianist"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="reg-email" className="text-xs">
                    Email <span className="text-destructive" aria-hidden="true">*</span>
                  </Label>
                  <Input
                    id="reg-email"
                    type="email"
                    required
                    placeholder="clara@solstave.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="reg-password" className="text-xs">
                    Password (min 8 characters) <span className="text-destructive" aria-hidden="true">*</span>
                  </Label>
                  <PasswordInput
                    id="reg-password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    placeholder="Create a strong password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>
                <Button type="submit" className="w-full" disabled={submitting}>
                  {submitting ? "Creating account..." : "Create Account"}
                </Button>
              </form>

              <div className="flex items-center justify-between pt-1 text-xs text-muted-foreground">
                <span>Already have an account?</span>
                <Link
                  href={isCheckoutRedirect ? "/login?checkout=1" : "/login"}
                  className="font-semibold text-primary hover:underline"
                >
                  Sign In
                </Link>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <RegisterForm />
    </Suspense>
  );
}
