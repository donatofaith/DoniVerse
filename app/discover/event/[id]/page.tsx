import type { Metadata } from "next";
import { createClient } from "@supabase/supabase-js";
import { DONIVERSE_NAME } from "@/lib/brand";
import EventDetailClient from "./EventDetailClient";

export async function generateMetadata({ params }: PageProps<"/discover/event/[id]">): Promise<Metadata> {
  const { id } = await params;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return { title: `Event | ${DONIVERSE_NAME}` };
  const client = createClient(url, key, { auth: { persistSession: false } });
  const { data } = await client.from("events").select("title,description,image_url").eq("id", id).eq("status", "approved").maybeSingle();
  if (!data) return { title: `Event | ${DONIVERSE_NAME}` };
  const description = data.description?.slice(0, 200) || `Event on the FUTA campus, shared with ${DONIVERSE_NAME}.`;
  const image = data.image_url || "/campus-backdrop.webp";
  return {
    title: `${data.title} | ${DONIVERSE_NAME}`,
    description,
    openGraph: { title: data.title, description, images: [{ url: image }], type: "article" },
    twitter: { card: "summary_large_image", title: data.title, description, images: [image] },
  };
}

export default async function EventDetailPage({ params }: PageProps<"/discover/event/[id]">) {
  const { id } = await params;
  return <EventDetailClient id={id} />;
}
