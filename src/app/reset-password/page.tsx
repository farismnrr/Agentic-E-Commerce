"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { apiFetch, readApiError } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token")?.trim() ?? "";

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!token) {
      setErrorMsg("Reset token is missing from the URL.");
      return;
    }
    if (newPassword.length < 8) {
      setErrorMsg("Password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword }),
      });
      if (!res.ok) {
        throw new Error(await readApiError(res, "Failed to reset password."));
      }
      setDone(true);
      toast.success("Password reset successfully. Please sign in.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to reset password.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-6 py-10">
      <div className="w-full max-w-md">
        <Button variant="ghost" size="sm" asChild className="mb-3 -ml-2 text-muted-foreground">
          <Link href="/login">
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Sign In</span>
          </Link>
        </Button>

        <Card>
          <CardHeader className="pb-4">
            <CardTitle className="text-xl font-semibold tracking-tight">
              Set a new password
            </CardTitle>
            <CardDescription className="text-xs">
              Choose a strong password of at least 8 characters for your Solstave account.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            {errorMsg && (
              <div className="rounded-xl bg-destructive/10 p-3 text-xs text-destructive">
                {errorMsg}
              </div>
            )}

            {done ? (
              <div className="space-y-4">
                <div className="flex items-start gap-3 rounded-xl bg-secondary p-4 text-xs text-foreground">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <p className="leading-relaxed">
                    Your password has been reset and all previous sessions have been signed out.
                  </p>
                </div>
                <Button asChild className="w-full">
                  <Link href="/login">Sign In with New Password</Link>
                </Button>
              </div>
            ) : !token ? (
              <div className="space-y-4">
                <p className="rounded-xl bg-destructive/10 p-3 text-xs text-destructive">
                  This password reset link is incomplete or missing a token.
                </p>
                <Button asChild variant="outline" className="w-full">
                  <Link href="/forgot-password">Request a New Reset Link</Link>
                </Button>
              </div>
            ) : (
              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
                <div className="space-y-1">
                  <Label htmlFor="rp-new" className="text-xs">
                    New Password (min 8 characters) <span className="text-destructive" aria-hidden="true">*</span>
                  </Label>
                  <PasswordInput
                    id="rp-new"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    placeholder="Enter new password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="rp-confirm" className="text-xs">
                    Confirm New Password <span className="text-destructive" aria-hidden="true">*</span>
                  </Label>
                  <PasswordInput
                    id="rp-confirm"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    placeholder="Repeat new password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                  />
                </div>
                <Button type="submit" className="w-full" disabled={submitting}>
                  {submitting ? "Resetting..." : "Reset Password"}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <ResetPasswordForm />
    </Suspense>
  );
}
