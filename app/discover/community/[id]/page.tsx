import type { Metadata } from "next";
import { createClient } from "@supabase/supabase-js";
import { DONIVERSE_NAME } from "@/lib/brand";
import CommunityDetailClient from "./CommunityDetailClient";

export async function generateMetadata({ params }: PageProps<"/discover/community/[id]">): Promise<Metadata> {
  const { id } = await params;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return { title: `Community | ${DONIVERSE_NAME}` };
  const client = createClient(url, key, { auth: { persistSession: false } });
  const { data } = await client.from("communities").select("name,description,image_url").eq("id", id).eq("status", "approved").maybeSingle();
  if (!data) return { title: `Community | ${DONIVERSE_NAME}` };
  const description = data.description?.slice(0, 200) || `Campus community on ${DONIVERSE_NAME}.`;
  const image = data.image_url || "/campus-backdrop.webp";
  return {
    title: `${data.name} | ${DONIVERSE_NAME}`,
    description,
    openGraph: { title: data.name, description, images: [{ url: image }], type: "website" },
    twitter: { card: "summary_large_image", title: data.name, description, images: [image] },
  };
}

export default async function CommunityDetailPage({ params }: PageProps<"/discover/community/[id]">) {
  const { id } = await params;
  return <CommunityDetailClient id={id} />;
}
