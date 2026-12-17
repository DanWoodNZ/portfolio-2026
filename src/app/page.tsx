import React from "react";
import HomeContent from "@/components/HomeContent";
import { CAREER_HISTORY, EDUCATION_HISTORY } from "@/data/projects";
import { getProjects, getVisualFeedItems } from "@/lib/cms";

export const revalidate = 0; // force dynamic so CMS updates show immediately

export default async function HomePage() {
  const [projects, visualFeed] = await Promise.all([
    getProjects(),
    getVisualFeedItems(),
  ]);

  return (
    <div className="flex-1 flex flex-col bg-black text-white">
      <HomeContent
        projects={projects}
        career={CAREER_HISTORY}
        education={EDUCATION_HISTORY}
        visualFeed={visualFeed}
      />
    </div>
  );
}
