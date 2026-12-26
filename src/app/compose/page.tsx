import { Composer } from "@/components/composer";
import { PageHeader } from "@/components/page-header";

export default function ComposePage() {
  return (
    <>
      <PageHeader title="Create post" description="Compose once, publish to Instagram, X and LinkedIn" />
      <Composer />
    </>
  );
}
