import { isWoodOSServerAuthenticated } from "@/lib/woodos-auth";
import WoodOSClientRoot from "@/components/woodos/WoodOSClientRoot";

export const dynamic = "force-dynamic";

export default async function WoodOSPage() {
  const initialAuthenticated = await isWoodOSServerAuthenticated();
  return <WoodOSClientRoot initialAuthenticated={initialAuthenticated} />;
}
