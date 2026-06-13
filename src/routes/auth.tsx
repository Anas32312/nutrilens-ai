import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { MobileFrame } from "@/components/MobileFrame";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Leaf } from "lucide-react";

export const Route = createFileRoute("/auth")({
  ssr: false,
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: `${window.location.origin}/home` },
        });
        if (error) throw error;
        // If email confirmation is ON, signUp returns no session — going to
        // /home would just bounce back to auth. Only navigate when we have a
        // live session; otherwise guide the user to confirm + sign in.
        if (data.session) {
          navigate({ to: "/home" });
        } else {
          toast.success("Account created — check your email to confirm, then sign in.");
          setMode("signin");
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        navigate({ to: "/home" });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Authentication failed";
      if (/email not confirmed/i.test(msg)) {
        toast.error("Your email isn't confirmed yet. Check your inbox, or tap “Resend confirmation”.");
      } else {
        toast.error(msg);
      }
    } finally {
      setLoading(false);
    }
  }

  async function onResendConfirmation() {
    if (!email) {
      toast.error("Enter your email first.");
      return;
    }
    const { error } = await supabase.auth.resend({
      type: "signup",
      email,
      options: { emailRedirectTo: `${window.location.origin}/home` },
    });
    if (error) toast.error(error.message);
    else toast.success("Confirmation email resent — check your inbox and spam.");
  }

  async function onGoogle() {
    setLoading(true);
    try {
      const res = await lovable.auth.signInWithOAuth("google", {
        redirect_uri: `${window.location.origin}/home`,
      });
      if (res.error) throw res.error;
      if (!res.redirected) navigate({ to: "/home" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Google sign-in failed");
      setLoading(false);
    }
  }

  return (
    <MobileFrame withTabBar={false}>
      <div className="flex-1 flex flex-col px-6 pt-16 pb-8">
        <div className="flex flex-col items-center text-center mb-10">
          <div className="w-16 h-16 rounded-2xl bg-primary text-primary-foreground flex items-center justify-center mb-4 shadow-lg">
            <Leaf className="w-8 h-8" strokeWidth={2.5} />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">NutriLens AI</h1>
          <p className="text-sm text-muted-foreground mt-1">Scan. Understand. Eat with confidence.</p>
        </div>

        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password">Password</Label>
            <Input id="password" type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "signup" ? "new-password" : "current-password"} />
          </div>
          <Button type="submit" className="w-full h-12 text-base" disabled={loading}>
            {mode === "signup" ? "Create account" : "Sign in"}
          </Button>
        </form>

        <div className="relative my-6">
          <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-border" /></div>
          <div className="relative flex justify-center text-xs uppercase"><span className="bg-background px-2 text-muted-foreground">or</span></div>
        </div>

        <Button type="button" variant="outline" className="w-full h-12" onClick={onGoogle} disabled={loading}>
          Continue with Google
        </Button>

        <button
          type="button"
          className="mt-6 text-sm text-muted-foreground hover:text-foreground self-center"
          onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
        >
          {mode === "signin" ? "No account? Create one" : "Already have an account? Sign in"}
        </button>

        {mode === "signin" ? (
          <button
            type="button"
            className="mt-2 text-xs text-muted-foreground hover:text-foreground self-center"
            onClick={onResendConfirmation}
          >
            Didn't get the confirmation email? Resend it
          </button>
        ) : null}
      </div>
    </MobileFrame>
  );
}
