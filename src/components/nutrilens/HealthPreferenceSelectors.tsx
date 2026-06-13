import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { Search, Sparkles, X } from "lucide-react";

export const ALLERGIES = [
  "peanut",
  "tree nuts",
  "milk",
  "egg",
  "soy",
  "wheat (gluten)",
  "fish",
  "shellfish",
  "sesame",
  "mustard",
  "celery",
  "lupin",
  "sulphites",
  "corn",
  "kiwi",
  "banana",
  "avocado",
  "latex-fruit",
  "strawberry",
  "tomato",
  "chocolate",
  "MSG",
  "food dyes",
];

export type Disease = {
  name: string;
  category: string;
  allergies?: string[]; // related allergens/triggers to auto-suggest
  aliases?: string[];
  recommended?: boolean;
};

export const DISEASES: Disease[] = [
  // Metabolic
  { name: "Diabetes (Type 1)", category: "Metabolic", recommended: true },
  { name: "Diabetes (Type 2)", category: "Metabolic", recommended: true },
  { name: "Prediabetes", category: "Metabolic" },
  { name: "Insulin resistance", category: "Metabolic" },
  { name: "Obesity", category: "Metabolic" },
  { name: "Metabolic syndrome", category: "Metabolic" },
  { name: "Gout", category: "Metabolic" },
  { name: "PCOS", category: "Metabolic", aliases: ["polycystic ovary"] },

  // Cardiovascular
  {
    name: "Hypertension",
    category: "Cardiovascular",
    aliases: ["high blood pressure"],
    recommended: true,
  },
  { name: "High cholesterol", category: "Cardiovascular", recommended: true },
  { name: "Coronary artery disease", category: "Cardiovascular" },
  { name: "Heart failure", category: "Cardiovascular" },
  { name: "Atrial fibrillation", category: "Cardiovascular" },
  { name: "Stroke history", category: "Cardiovascular" },

  // Digestive
  {
    name: "Celiac disease",
    category: "Digestive",
    allergies: ["wheat (gluten)"],
    recommended: true,
  },
  { name: "IBS", category: "Digestive", aliases: ["irritable bowel"] },
  { name: "Crohn's disease", category: "Digestive" },
  { name: "Ulcerative colitis", category: "Digestive" },
  { name: "GERD / Acid reflux", category: "Digestive" },
  { name: "Lactose intolerance", category: "Digestive", allergies: ["milk"] },
  { name: "Fructose intolerance", category: "Digestive" },
  { name: "Histamine intolerance", category: "Digestive" },
  { name: "SIBO", category: "Digestive" },
  { name: "Gallstones", category: "Digestive" },

  // Kidney / Liver
  { name: "Chronic kidney disease", category: "Kidney & Liver" },
  { name: "Kidney stones", category: "Kidney & Liver" },
  { name: "Fatty liver (NAFLD)", category: "Kidney & Liver" },
  { name: "Hepatitis", category: "Kidney & Liver" },
  { name: "Cirrhosis", category: "Kidney & Liver" },

  // Autoimmune
  { name: "Rheumatoid arthritis", category: "Autoimmune" },
  { name: "Lupus", category: "Autoimmune" },
  { name: "Hashimoto's thyroiditis", category: "Autoimmune" },
  { name: "Psoriasis", category: "Autoimmune" },
  { name: "Multiple sclerosis", category: "Autoimmune" },

  // Endocrine
  { name: "Hypothyroidism", category: "Endocrine" },
  { name: "Hyperthyroidism", category: "Endocrine" },
  { name: "Adrenal insufficiency", category: "Endocrine" },

  // Respiratory / Allergic
  { name: "Asthma", category: "Respiratory", allergies: ["sulphites"] },
  { name: "Eczema", category: "Skin", allergies: ["milk", "egg"] },
  { name: "Migraine", category: "Neurological", allergies: ["MSG", "chocolate"] },
  { name: "Epilepsy", category: "Neurological" },
  { name: "ADHD", category: "Neurological", allergies: ["food dyes"] },
  { name: "Anxiety", category: "Mental health" },
  { name: "Depression", category: "Mental health" },

  // Cancer / Other
  { name: "Cancer (in treatment)", category: "Other" },
  { name: "Anemia (iron-deficiency)", category: "Other" },
  { name: "Osteoporosis", category: "Other" },
  { name: "Pregnancy", category: "Life stage", recommended: true },
  { name: "Breastfeeding", category: "Life stage" },
];

export const DIET = [
  "vegetarian",
  "vegan",
  "pescatarian",
  "low-sugar",
  "low-sodium",
  "low-FODMAP",
  "keto",
  "paleo",
  "gluten-free",
  "dairy-free",
  "Mediterranean",
  "DASH",
  "whole-food",
  "high-protein",
];

export const RELIGIOUS = ["halal", "kosher", "Hindu (no beef)", "Jain (no root veg)", "Buddhist"];

export function toggle(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((x) => x !== value) : [...list, value];
}

export function Chip({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={cn(
        "px-3.5 py-2 rounded-full border text-sm min-h-[40px] transition inline-flex items-center active:scale-[0.98]",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        on
          ? "bg-primary text-primary-foreground border-primary shadow-sm"
          : "bg-card text-foreground border-border hover:border-primary/40",
      )}
    >
      {children}
    </button>
  );
}

/** A titled chip group for a flat list of string options. */
export function ChipSection({
  title,
  hint,
  items,
  selected,
  onToggle,
}: {
  title: string;
  hint?: string;
  items: string[];
  selected: string[];
  onToggle: (v: string) => void;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between mb-1">
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        <Badge variant="outline" className="text-[10px]">
          {selected.length}
        </Badge>
      </div>
      {hint && <p className="text-xs text-muted-foreground mb-3">{hint}</p>}
      <div className="flex flex-wrap gap-2">
        {items.map((it) => (
          <Chip key={it} on={selected.includes(it)} onClick={() => onToggle(it)}>
            {it}
          </Chip>
        ))}
      </div>
    </div>
  );
}

/**
 * Searchable, category-grouped disease selector with a "Recommended" shortcut
 * and auto-suggestion of related allergens when a disease is selected.
 */
export function DiseaseSelector({
  selected,
  onChange,
  onSuggestAllergies,
}: {
  selected: string[];
  onChange: (next: string[]) => void;
  /** Called with related allergens when a disease that has them is turned on. */
  onSuggestAllergies?: (allergies: string[]) => void;
}) {
  const [search, setSearch] = useState("");

  const grouped = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? DISEASES.filter(
          (d) =>
            d.name.toLowerCase().includes(q) ||
            d.category.toLowerCase().includes(q) ||
            d.aliases?.some((a) => a.toLowerCase().includes(q)),
        )
      : DISEASES;
    const groups: Record<string, Disease[]> = {};
    for (const d of list) (groups[d.category] ||= []).push(d);
    return groups;
  }, [search]);

  function toggleDisease(d: Disease) {
    const isOn = selected.includes(d.name);
    onChange(isOn ? selected.filter((x) => x !== d.name) : [...selected, d.name]);
    if (!isOn && d.allergies?.length) onSuggestAllergies?.(d.allergies);
  }

  const recommended = DISEASES.filter((d) => d.recommended);

  return (
    <div>
      <div className="flex items-baseline justify-between mb-1">
        <h2 className="text-sm font-semibold text-foreground">Medical conditions</h2>
        <span className="text-[11px] text-muted-foreground">{selected.length} selected</span>
      </div>
      <p className="text-xs text-muted-foreground mb-3">
        Pick any that apply. Selecting one may auto-add related allergens.
      </p>

      <div className="relative mb-3">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search diseases (e.g. diabetes, IBS, celiac)…"
          className="pl-9 h-11"
          aria-label="Search medical conditions"
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch("")}
            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground"
            aria-label="Clear search"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {!search && (
        <div className="mb-4 rounded-xl border border-primary/30 bg-primary/5 p-3">
          <div className="flex items-center gap-1.5 mb-2">
            <Sparkles className="h-3.5 w-3.5 text-primary" />
            <span className="text-xs font-semibold text-primary">Recommended</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {recommended.map((d) => (
              <Chip key={d.name} on={selected.includes(d.name)} onClick={() => toggleDisease(d)}>
                {d.name}
              </Chip>
            ))}
          </div>
        </div>
      )}

      {Object.keys(grouped).length === 0 ? (
        <p className="text-sm text-muted-foreground py-4 text-center">No matches.</p>
      ) : (
        Object.entries(grouped).map(([cat, list]) => (
          <div key={cat} className="mb-4">
            <h3 className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide mb-2">
              {cat}
            </h3>
            <div className="flex flex-wrap gap-2">
              {list.map((d) => (
                <Chip key={d.name} on={selected.includes(d.name)} onClick={() => toggleDisease(d)}>
                  {d.name}
                  {d.allergies && d.allergies.length > 0 && (
                    <span className="ml-1.5 text-[10px] opacity-70">+{d.allergies.length}</span>
                  )}
                </Chip>
              ))}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
