// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/Navbar", () => ({ default: () => null }));
vi.mock("@/components/Footer", () => ({ default: () => null }));
vi.mock("@/data/events", () => ({
  Events: [
    {
      slug: "with-photos",
      title: "With Photos",
      date: "June 2026",
      location: "Campus",
      description: "desc",
      body: "Body text",
      images: [
        { src: "/events/with-photos/1.jpg", alt: "One" },
        { src: "/events/with-photos/2.jpg", alt: "Two" },
      ],
    },
    {
      slug: "no-photos",
      title: "No Photos",
      date: "June 2026",
      location: "Campus",
      description: "desc",
      body: "Body text",
    },
    {
      slug: "empty-photos",
      title: "Empty Photos",
      date: "June 2026",
      location: "Campus",
      description: "desc",
      body: "Body text",
      images: [],
    },
  ],
}));

import EventPage from "../page";

const renderPage = async (slug: string) =>
  render(await EventPage({ params: Promise.resolve({ slug }) }));

describe("event page gallery", () => {
  it("shows the gallery below the body when the event has images", async () => {
    await renderPage("with-photos");
    const gallery = screen.getByRole("region", { name: "With Photos photos" });
    const body = screen.getByText("Body text");
    expect(body.compareDocumentPosition(gallery) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("shows no gallery when the event has no images field", async () => {
    await renderPage("no-photos");
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("shows no gallery when the images list is empty", async () => {
    await renderPage("empty-photos");
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
  });
});
