
-- ============= ENUMS =============
CREATE TYPE public.scan_type AS ENUM ('barcode', 'label', 'menu', 'recipe', 'photo');
CREATE TYPE public.verdict AS ENUM ('safe', 'caution', 'unsafe');
CREATE TYPE public.halal_status AS ENUM ('halal', 'haram', 'needs_verification');

-- ============= updated_at helper =============
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

-- ============= profiles =============
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text,
  avatar_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "profiles_select_own" ON public.profiles FOR SELECT TO authenticated USING (id = auth.uid());
CREATE POLICY "profiles_update_own" ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());
CREATE POLICY "profiles_insert_own" ON public.profiles FOR INSERT TO authenticated WITH CHECK (id = auth.uid());
CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Auto-create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name, avatar_url)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
    NEW.raw_user_meta_data->>'avatar_url'
  );
  RETURN NEW;
END;
$$;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============= health_profiles =============
CREATE TABLE public.health_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  allergies text[] NOT NULL DEFAULT '{}',
  medical_conditions text[] NOT NULL DEFAULT '{}',
  dietary_preferences text[] NOT NULL DEFAULT '{}',
  religious_preferences text[] NOT NULL DEFAULT '{}',
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.health_profiles TO authenticated;
GRANT ALL ON public.health_profiles TO service_role;
ALTER TABLE public.health_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "health_profiles_all_own" ON public.health_profiles FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE INDEX health_profiles_user_id_idx ON public.health_profiles(user_id);
CREATE TRIGGER trg_health_profiles_updated_at BEFORE UPDATE ON public.health_profiles FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============= scans =============
CREATE TABLE public.scans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  profile_id uuid REFERENCES public.health_profiles(id) ON DELETE SET NULL,
  scan_type public.scan_type NOT NULL,
  input_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  result jsonb NOT NULL DEFAULT '{}'::jsonb,
  verdict public.verdict,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.scans TO authenticated;
GRANT ALL ON public.scans TO service_role;
ALTER TABLE public.scans ENABLE ROW LEVEL SECURITY;
CREATE POLICY "scans_all_own" ON public.scans FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE INDEX scans_user_id_idx ON public.scans(user_id);
CREATE INDEX scans_created_at_idx ON public.scans(created_at DESC);

-- ============= products =============
CREATE TABLE public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barcode text UNIQUE,
  name text,
  brand text,
  ingredients text[] NOT NULL DEFAULT '{}',
  nutrition jsonb NOT NULL DEFAULT '{}'::jsonb,
  image_url text,
  source text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.products TO authenticated;
GRANT ALL ON public.products TO service_role;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
CREATE POLICY "products_read_all_auth" ON public.products FOR SELECT TO authenticated USING (true);
CREATE INDEX products_barcode_idx ON public.products(barcode);

-- ============= ingredient_reference =============
CREATE TABLE public.ingredient_reference (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  canonical_name text NOT NULL,
  aliases text[] NOT NULL DEFAULT '{}',
  allergen_group text,
  halal_status public.halal_status,
  category text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.ingredient_reference TO authenticated;
GRANT ALL ON public.ingredient_reference TO service_role;
ALTER TABLE public.ingredient_reference ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ingredient_reference_read_all_auth" ON public.ingredient_reference FOR SELECT TO authenticated USING (true);
CREATE INDEX ingredient_reference_canonical_name_idx ON public.ingredient_reference(canonical_name);
CREATE INDEX ingredient_reference_aliases_idx ON public.ingredient_reference USING GIN(aliases);

-- ============= STORAGE POLICIES =============
-- scan-images: private, per-user folder = auth.uid()
CREATE POLICY "scan_images_select_own" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'scan-images' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "scan_images_insert_own" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'scan-images' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "scan_images_update_own" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'scan-images' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "scan_images_delete_own" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'scan-images' AND (storage.foldername(name))[1] = auth.uid()::text);

-- avatars: public read, owner write (per-user folder = auth.uid())
CREATE POLICY "avatars_public_read" ON storage.objects FOR SELECT TO anon, authenticated
  USING (bucket_id = 'avatars');
CREATE POLICY "avatars_insert_own" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "avatars_update_own" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "avatars_delete_own" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

-- ============= SEED: ingredient_reference =============
INSERT INTO public.ingredient_reference (canonical_name, aliases, allergen_group, halal_status, category, notes) VALUES
-- Allergens
('peanut', ARRAY['groundnut','groundnut oil','arachis','arachis oil','peanut oil','peanut butter'], 'peanut', 'halal', 'legume', 'Major allergen.'),
('milk', ARRAY['casein','caseinate','whey','lactose','milk powder','milk solids','butter','cream'], 'milk', 'halal', 'dairy', 'Major allergen.'),
('egg', ARRAY['albumin','albumen','ovalbumin','egg white','egg yolk','egg powder'], 'egg', 'halal', 'animal', 'Major allergen.'),
('soy', ARRAY['soya','soy lecithin','soybean','soy protein','edamame','tofu'], 'soy', 'halal', 'legume', 'Major allergen.'),
('sesame', ARRAY['tahini','sesame oil','sesame seed','til','gingelly'], 'sesame', 'halal', 'seed', 'Major allergen.'),
('almond', ARRAY['almond flour','almond milk','marzipan'], 'tree_nuts', 'halal', 'tree_nut', 'Tree nut allergen.'),
('cashew', ARRAY['cashew nut','cashew butter'], 'tree_nuts', 'halal', 'tree_nut', 'Tree nut allergen.'),
('hazelnut', ARRAY['filbert','hazel'], 'tree_nuts', 'halal', 'tree_nut', 'Tree nut allergen.'),
('walnut', ARRAY['walnut oil'], 'tree_nuts', 'halal', 'tree_nut', 'Tree nut allergen.'),
('fish', ARRAY['anchovy','cod','salmon','tuna','tilapia','fish sauce'], 'fish', 'halal', 'seafood', 'Major allergen.'),
('shellfish', ARRAY['shrimp','prawn','crab','lobster','crawfish','crayfish'], 'shellfish', 'halal', 'seafood', 'Major allergen.'),
('wheat', ARRAY['gluten','flour','semolina','spelt','durum','farina'], 'wheat', 'halal', 'grain', 'Contains gluten.'),

-- Haram
('pork', ARRAY['bacon','ham','lard','prosciutto','pancetta','pork gelatin','pork fat'], NULL, 'haram', 'meat', 'Forbidden in Islam.'),
('alcohol', ARRAY['ethanol','ethyl alcohol','wine','beer','rum','liquor','spirits'], NULL, 'haram', 'beverage', 'Forbidden in Islam.'),

-- Needs verification
('gelatin', ARRAY['gelatine','gel'], NULL, 'needs_verification', 'additive', 'Source unknown — could be pork, beef, or fish.'),
('mono and diglycerides', ARRAY['monoglycerides','diglycerides','e471'], NULL, 'needs_verification', 'emulsifier', 'May be animal or plant-derived.'),
('rennet', ARRAY['animal rennet'], NULL, 'needs_verification', 'enzyme', 'Used in cheese; source must be verified.'),
('animal enzymes', ARRAY['enzymes','lipase','pepsin'], NULL, 'needs_verification', 'enzyme', 'Source must be verified.'),
('e471', ARRAY['emulsifier 471'], NULL, 'needs_verification', 'emulsifier', 'E471 — may be animal-derived.'),
('natural flavors', ARRAY['natural flavoring','natural flavour'], NULL, 'needs_verification', 'additive', 'Source unknown.'),

-- Halal staples
('beef', ARRAY['ground beef','steak','veal'], NULL, 'halal', 'meat', 'Halal if zabihah.'),
('chicken', ARRAY['poultry','hen'], NULL, 'halal', 'meat', 'Halal if zabihah.'),
('lamb', ARRAY['mutton'], NULL, 'halal', 'meat', 'Halal if zabihah.'),
('vegetable oil', ARRAY['canola oil','sunflower oil','corn oil','olive oil'], NULL, 'halal', 'oil', 'Plant-derived.'),
('sugar', ARRAY['sucrose','cane sugar'], NULL, 'halal', 'sweetener', 'Plant-derived.'),
('salt', ARRAY['sodium chloride','sea salt'], NULL, 'halal', 'mineral', 'Mineral.'),
('rice', ARRAY['basmati','jasmine','brown rice'], NULL, 'halal', 'grain', 'Grain.'),
('fruits', ARRAY['apple','banana','orange','berries'], NULL, 'halal', 'produce', 'Plant-derived.'),
('vegetables', ARRAY['carrot','potato','tomato','onion','spinach'], NULL, 'halal', 'produce', 'Plant-derived.');
