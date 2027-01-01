import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "WoodOS",
  description: "Private personal operating system.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function WoodOSLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div data-woodos-app="true" className="min-h-dvh bg-black text-white">
      {children}
    </div>
  );
}
