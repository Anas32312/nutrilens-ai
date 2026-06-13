import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  ALLERGIES,
  ChipSection,
  DIET,
  DiseaseSelector,
  RELIGIOUS,
  toggle,
} from "@/components/nutrilens/HealthPreferenceSelectors";
import { toast } from "sonner";

export type ProfileDraft = {
  name: string;
  allergies: string[];
  medical_conditions: string[];
  dietary_preferences: string[];
  religious_preferences: string[];
};

const EMPTY: ProfileDraft = {
  name: "",
  allergies: [],
  medical_conditions: [],
  dietary_preferences: [],
  religious_preferences: [],
};

/**
 * Create/edit dialog for a health profile. Reuses the same chip/toggle
 * selectors as onboarding. The parent owns persistence: `onSave` receives the
 * finished draft and should perform the Supabase write + cache invalidation.
 */
export function ProfileEditDialog({
  open,
  onOpenChange,
  initial,
  title,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Existing values when editing; omit for create. */
  initial?: ProfileDraft;
  title: string;
  onSave: (draft: ProfileDraft) => Promise<void>;
}) {
  const [draft, setDraft] = useState<ProfileDraft>(initial ?? EMPTY);
  const [saving, setSaving] = useState(false);

  // Reset the form whenever the dialog (re)opens.
  useEffect(() => {
    if (open) setDraft(initial ?? EMPTY);
  }, [open, initial]);

  async function handleSave() {
    if (!draft.name.trim()) {
      toast.error("Give this profile a name.");
      return;
    }
    setSaving(true);
    try {
      await onSave({ ...draft, name: draft.name.trim() });
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save profile");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[430px] w-[calc(100%-1.5rem)] max-h-[90vh] p-0 gap-0 overflow-hidden rounded-2xl flex flex-col">
        <DialogHeader className="px-5 pt-5 pb-3 border-b border-border text-left">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            Set the name and what we should watch for in every scan.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 space-y-6">
          <div className="space-y-2">
            <Label htmlFor="profile-name">Profile name</Label>
            <Input
              id="profile-name"
              placeholder="e.g. Me, My son, Mum"
              value={draft.name}
              onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
              className="h-11"
            />
          </div>

          <ChipSection
            title="Allergies & intolerances"
            hint="We'll flag these in every scan."
            items={ALLERGIES}
            selected={draft.allergies}
            onToggle={(v) => setDraft((d) => ({ ...d, allergies: toggle(d.allergies, v) }))}
          />

          <DiseaseSelector
            selected={draft.medical_conditions}
            onChange={(next) => setDraft((d) => ({ ...d, medical_conditions: next }))}
            onSuggestAllergies={(extra) =>
              setDraft((d) => ({ ...d, allergies: [...new Set([...d.allergies, ...extra])] }))
            }
          />

          <ChipSection
            title="Dietary preferences"
            hint="Optional"
            items={DIET}
            selected={draft.dietary_preferences}
            onToggle={(v) =>
              setDraft((d) => ({ ...d, dietary_preferences: toggle(d.dietary_preferences, v) }))
            }
          />

          <ChipSection
            title="Religious dietary rules"
            hint="Optional — e.g. halal, kosher."
            items={RELIGIOUS}
            selected={draft.religious_preferences}
            onToggle={(v) =>
              setDraft((d) => ({ ...d, religious_preferences: toggle(d.religious_preferences, v) }))
            }
          />
        </div>

        <div
          className="border-t border-border p-4 flex gap-2"
          style={{ paddingBottom: "calc(1rem + env(safe-area-inset-bottom))" }}
        >
          <Button
            variant="outline"
            className="flex-1 h-11"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            Cancel
          </Button>
          <Button className="flex-1 h-11" onClick={handleSave} disabled={saving}>
            {saving ? "Saving…" : "Save"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
