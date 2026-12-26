import { PostDetail } from "@/components/post-detail";

export default async function PostPage({ params }: PageProps<"/posts/[id]">) {
  const { id } = await params;
  return <PostDetail id={id} />;
}
