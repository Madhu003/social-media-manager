import { Composer } from "@/components/composer";
import { PageHeader } from "@/components/page-header";

export default async function EditPostPage({ params }: PageProps<"/posts/[id]/edit">) {
  const { id } = await params;
  return (
    <>
      <PageHeader title="Edit post" description="Update caption, media, platforms or schedule" />
      <Composer postId={id} />
    </>
  );
}
