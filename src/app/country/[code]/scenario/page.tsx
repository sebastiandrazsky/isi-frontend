import { redirect } from "next/navigation";

interface PageProps {
  params: Promise<{ code: string }>;
}

/**
 * Legacy route. The simulation now lives on the country page, so redirect
 * to its Simulation Laboratory tab.
 */
export default async function ScenarioRedirect({ params }: PageProps) {
  const { code } = await params;
  redirect(`/country/${code.toLowerCase()}#simulation`);
}
