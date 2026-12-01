"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { register, setIsCartOpen } = useStore();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const isCheckoutRedirect = searchParams.get("checkout") === "1";

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) return;
    register(name.trim(), email.trim());
    if (isCheckoutRedirect) {
      setIsCartOpen(true);
      router.push("/");
    } else {
      router.push("/library");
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
            Register once to check out securely and download your editions anytime.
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
                Create your Solstave account
              </CardTitle>
              <CardDescription className="text-xs">
                {isCheckoutRedirect
                  ? "Create a customer account to proceed with checkout."
                  : "Save scores, manage orders, and access your purchased PDFs."}
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              <form onSubmit={handleSubmit} className="space-y-3">
                <div className="space-y-1">
                  <Label htmlFor="reg-name" className="text-xs">
                    Full Name
                  </Label>
                  <Input
                    id="reg-name"
                    type="text"
                    required
                    placeholder="Clara Schumann"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="reg-email" className="text-xs">
                    Email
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
                    Password
                  </Label>
                  <Input
                    id="reg-password"
                    type="password"
                    required
                    minLength={8}
                    placeholder="Minimum 8 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>
                <Button type="submit" className="w-full">
                  Create Account
                </Button>
              </form>

              <div className="flex items-center justify-between pt-1 text-xs text-muted-foreground">
                <span>Already have an account?</span>
                <Link
                  href={isCheckoutRedirect ? "/login?checkout=1" : "/login"}
                  className="font-semibold text-primary hover:underline"
                >
                  Sign in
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
