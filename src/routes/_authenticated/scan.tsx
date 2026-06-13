import { createFileRoute, Link } from "@tanstack/react-router";
import { MobileFrame, PageHeader } from "@/components/MobileFrame";
import { ScanTypeCard } from "@/components/nutrilens-ui";
import { Barcode, Camera, Utensils, BookOpen, Image as ImageIcon } from "lucide-react";

export const Route = createFileRoute("/_authenticated/scan")({
  component: ScanIndex,
});

function ScanIndex() {
  return (
    <MobileFrame>
      <PageHeader title="Scan" subtitle="Pick how you want to scan" />
      <main className="flex-1 px-5 py-5 space-y-3 overflow-y-auto">
        <ScanTypeCard icon={Barcode} title="Barcode" description="Type or scan a packaged product code" to="/scan/barcode" primary />
        <ScanTypeCard icon={Camera} title="Ingredient label" description="Snap the ingredients panel" to="/scan/camera?type=label" />
        <ScanTypeCard icon={Utensils} title="Menu" description="Snap a restaurant menu" to="/scan/camera?type=menu" />
        <ScanTypeCard icon={ImageIcon} title="Food photo" description="A photo of the finished dish" to="/scan/camera?type=photo" />
        <ScanTypeCard icon={BookOpen} title="Recipe text" description="Paste a recipe or ingredients list" to="/scan/recipe" />
        <div className="pt-4 text-center">
          <Link to="/home" className="text-sm text-muted-foreground">Back to home</Link>
        </div>
      </main>
    </MobileFrame>
  );
}
