import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MobileFrame, PageHeader } from "@/components/MobileFrame";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { LoadingSkeleton } from "@/components/nutrilens-ui";
import { ProfileEditDialog, type ProfileDraft } from "@/components/nutrilens/ProfileEditDialog";
import {
  Star,
  Plus,
  Trash2,
  LogOut,
  Pencil,
  Check,
  Sun,
  Moon,
  Monitor,
  AlertCircle,
} from "lucide-react";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { listHealthProfiles, type HealthProfileRow } from "@/lib/nutrilens/queries";
import { toast } from "sonner";
import { useActiveProfile } from "@/lib/active-profile";
import { useTheme, type Theme } from "@/lib/theme";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/profile")({
  component: ProfilePage,
});

function ProfilePage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { activeProfileId, setActiveProfileId } = useActiveProfile();
  const q = useQuery({ queryKey: ["health_profiles"], queryFn: listHealthProfiles });

  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<HealthProfileRow | null>(null);
  const [deleting, setDeleting] = useState<HealthProfileRow | null>(null);

  const profiles = q.data ?? [];

  function invalidate() {
    qc.invalidateQueries({ queryKey: ["health_profiles"] });
  }

  async function currentUserId(): Promise<string | null> {
    const { data } = await supabase.auth.getUser();
    return data.user?.id ?? null;
  }

  async function createProfile(draft: ProfileDraft) {
    const uid = await currentUserId();
    if (!uid) throw new Error("Not signed in.");
    const isFirst = profiles.length === 0;
    const { data, error } = await supabase
      .from("health_profiles")
      .insert({
        user_id: uid,
        name: draft.name,
        allergies: draft.allergies,
        medical_conditions: draft.medical_conditions,
        dietary_preferences: draft.dietary_preferences,
        religious_preferences: draft.religious_preferences,
        is_default: isFirst, // first profile becomes default
      })
      .select("id")
      .single();
    if (error) throw error;
    if (isFirst && data) setActiveProfileId(data.id);
    invalidate();
    toast.success("Profile created");
  }

  async function saveEdit(draft: ProfileDraft) {
    if (!editing) return;
    const { error } = await supabase
      .from("health_profiles")
      .update({
        name: draft.name,
        allergies: draft.allergies,
        medical_conditions: draft.medical_conditions,
        dietary_preferences: draft.dietary_preferences,
        religious_preferences: draft.religious_preferences,
      })
      .eq("id", editing.id);
    if (error) throw error;
    invalidate();
    toast.success("Profile updated");
  }

  async function setDefault(id: string) {
    const uid = await currentUserId();
    if (!uid) return;
    // Clear default on all OTHER profiles, then set it on this one, so exactly
    // one default exists. RLS scopes both updates to this user.
    const { error: clearErr } = await supabase
      .from("health_profiles")
      .update({ is_default: false })
      .eq("user_id", uid)
      .neq("id", id);
    if (clearErr) return toast.error(clearErr.message);
    const { error } = await supabase
      .from("health_profiles")
      .update({ is_default: true })
      .eq("id", id);
    if (error) return toast.error(error.message);
    setActiveProfileId(id);
    invalidate();
  }

  async function confirmDelete() {
    if (!deleting) return;
    if (profiles.length <= 1) {
      toast.error("You need at least one profile.");
      setDeleting(null);
      return;
    }
    const wasDefault = deleting.is_default;
    const deletedId = deleting.id;
    const { error } = await supabase.from("health_profiles").delete().eq("id", deletedId);
    if (error) {
      toast.error(error.message);
      setDeleting(null);
      return;
    }

    // Keep exactly one default and a valid active profile.
    const remaining = profiles.filter((p) => p.id !== deletedId);
    if (wasDefault && remaining.length > 0 && !remaining.some((p) => p.is_default)) {
      await setDefault(remaining[0].id);
    } else if (activeProfileId === deletedId) {
      const next = remaining.find((p) => p.is_default) ?? remaining[0];
      if (next) setActiveProfileId(next.id);
    }
    invalidate();
    setDeleting(null);
    toast.success("Profile deleted");
  }

  async function signOut() {
    await supabase.auth.signOut();
    navigate({ to: "/auth" });
  }

  return (
    <MobileFrame>
      <PageHeader title="Profile" subtitle="Manage your health profiles" />
      <main className="flex-1 px-5 py-5 space-y-6 overflow-y-auto overscroll-contain [-webkit-overflow-scrolling:touch]">
        {/* Health profiles */}
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
              Health profiles
            </h2>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setCreateOpen(true)}
              aria-label="Add a profile"
            >
              <Plus className="w-4 h-4 mr-1" /> Add
            </Button>
          </div>

          {q.isLoading ? (
            <div className="space-y-2">
              <LoadingSkeleton className="h-28" />
              <LoadingSkeleton className="h-28" />
            </div>
          ) : q.isError ? (
            <Card className="p-5 text-center space-y-3">
              <AlertCircle className="w-7 h-7 mx-auto text-muted-foreground" />
              <p className="text-sm text-muted-foreground">We couldn't load your profiles.</p>
              <Button variant="outline" size="sm" onClick={() => q.refetch()}>
                Try again
              </Button>
            </Card>
          ) : (
            profiles.map((p) => (
              <Card key={p.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <div className="font-semibold truncate">{p.name}</div>
                      {p.is_default ? (
                        <Badge variant="outline" className="text-[10px]">
                          Default
                        </Badge>
                      ) : null}
                      {p.id === activeProfileId ? (
                        <Badge className="text-[10px]">Active</Badge>
                      ) : null}
                    </div>
                    <Tags label="Allergies" items={p.allergies} />
                    <Tags label="Medical" items={p.medical_conditions} />
                    <Tags label="Diet" items={p.dietary_preferences} />
                    <Tags label="Religious" items={p.religious_preferences} />
                  </div>
                  <div className="flex flex-col gap-1">
                    {!p.is_default ? (
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => setDefault(p.id)}
                        aria-label={`Set ${p.name} as default`}
                      >
                        <Star className="w-4 h-4" />
                      </Button>
                    ) : (
                      <div className="w-9 h-9 flex items-center justify-center" aria-hidden="true">
                        <Star className="w-4 h-4 fill-primary text-primary" />
                      </div>
                    )}
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => setEditing(p)}
                      aria-label={`Edit ${p.name}`}
                    >
                      <Pencil className="w-4 h-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => setDeleting(p)}
                      disabled={profiles.length <= 1}
                      aria-label={`Delete ${p.name}`}
                    >
                      <Trash2
                        className={cn("w-4 h-4", profiles.length > 1 && "text-destructive")}
                      />
                    </Button>
                  </div>
                </div>
                {p.id !== activeProfileId ? (
                  <Button
                    size="sm"
                    variant="outline"
                    className="mt-3 w-full"
                    onClick={() => setActiveProfileId(p.id)}
                  >
                    Use this profile
                  </Button>
                ) : (
                  <div className="mt-3 w-full flex items-center justify-center gap-1.5 text-xs text-primary font-medium">
                    <Check className="w-3.5 h-3.5" /> Currently active
                  </div>
                )}
              </Card>
            ))
          )}
        </section>

        {/* Display name + appearance + account */}
        <section className="space-y-4">
          <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
            Settings
          </h2>
          <DisplayNameCard />
          <AppearanceCard />
          <Button variant="outline" className="w-full" onClick={signOut}>
            <LogOut className="w-4 h-4 mr-2" /> Sign out
          </Button>
        </section>
      </main>

      {/* Create */}
      <ProfileEditDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="New profile"
        onSave={createProfile}
      />

      {/* Edit */}
      <ProfileEditDialog
        open={!!editing}
        onOpenChange={(o) => !o && setEditing(null)}
        title="Edit profile"
        initial={
          editing
            ? {
                name: editing.name,
                allergies: editing.allergies ?? [],
                medical_conditions: editing.medical_conditions ?? [],
                dietary_preferences: editing.dietary_preferences ?? [],
                religious_preferences: editing.religious_preferences ?? [],
              }
            : undefined
        }
        onSave={saveEdit}
      />

      {/* Delete confirm */}
      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent className="max-w-[360px] w-[calc(100%-2rem)] rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{deleting?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes this health profile. Past scans are kept.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </MobileFrame>
  );
}

function DisplayNameCard() {
  const [name, setName] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return;
      const { data } = await supabase
        .from("profiles")
        .select("display_name")
        .eq("id", u.user.id)
        .maybeSingle();
      setName(data?.display_name ?? "");
      setLoaded(true);
    })();
  }, []);

  async function save() {
    setSaving(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) throw new Error("Not signed in.");
      const { error } = await supabase
        .from("profiles")
        .update({ display_name: name.trim() || null })
        .eq("id", u.user.id);
      if (error) throw error;
      toast.success("Saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="p-4">
      <Label htmlFor="display-name" className="text-sm">
        Display name
      </Label>
      <div className="flex gap-2 mt-2">
        <Input
          id="display-name"
          placeholder="Your name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={!loaded}
        />
        <Button onClick={save} disabled={!loaded || saving}>
          {saving ? "Saving…" : "Save"}
        </Button>
      </div>
    </Card>
  );
}

const THEME_OPTIONS: Array<{ value: Theme; label: string; icon: typeof Sun }> = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
];

function AppearanceCard() {
  const { theme, setTheme } = useTheme();
  return (
    <Card className="p-4">
      <div className="text-sm font-medium mb-3">Appearance</div>
      <div
        role="radiogroup"
        aria-label="Theme"
        className="grid grid-cols-3 gap-2 rounded-xl bg-muted p-1"
      >
        {THEME_OPTIONS.map(({ value, label, icon: Icon }) => {
          const active = theme === value;
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setTheme(value)}
              className={cn(
                "flex flex-col items-center justify-center gap-1 rounded-lg py-2.5 text-xs font-medium transition active:scale-[0.98]",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                active
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          );
        })}
      </div>
    </Card>
  );
}

function Tags({ label, items }: { label: string; items: string[] }) {
  if (!items || items.length === 0) return null;
  return (
    <div className="mt-1.5 text-xs">
      <span className="text-muted-foreground">{label}: </span>
      <span>{items.join(", ")}</span>
    </div>
  );
}
