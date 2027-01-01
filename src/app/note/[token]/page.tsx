import type { Metadata } from "next";
import SharedNoteClient from "@/components/woodos/SharedNoteClient";

export const metadata: Metadata = {
  title: "Shared Note · WoodOS",
  description: "Collaborative note shared via WoodOS.",
  robots: { index: false, follow: false },
};

export default async function SharedNotePage(props: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await props.params;
  return <SharedNoteClient token={token} />;
}
