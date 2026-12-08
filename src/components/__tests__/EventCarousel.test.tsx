// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import EventCarousel from "../EventCarousel";

const IMAGES = [
  { src: "/events/test/1.jpg", alt: "First photo" },
  { src: "/events/test/2.jpg", alt: "Second photo" },
  { src: "/events/test/3.jpg", alt: "Third photo" },
];

const activeDot = () => screen.getByRole("button", { current: true });

describe("<EventCarousel>", () => {
  it("renders nothing when there are no images", () => {
    const { container } = render(<EventCarousel images={[]} title="Gala" />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders every image with its alt text", () => {
    render(<EventCarousel images={IMAGES} title="Gala" />);
    for (const { alt } of IMAGES) {
      expect(screen.getByRole("img", { name: alt })).toBeInTheDocument();
    }
  });

  it("labels the gallery with the event title", () => {
    render(<EventCarousel images={IMAGES} title="Gala" />);
    expect(screen.getByRole("region", { name: "Gala photos" })).toBeInTheDocument();
  });

  it("starts on the first slide with previous disabled", () => {
    render(<EventCarousel images={IMAGES} title="Gala" />);
    expect(activeDot()).toHaveAccessibleName("Go to photo 1 of 3");
    expect(screen.getByRole("button", { name: "Previous photo" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next photo" })).toBeEnabled();
  });

  it("moves with the next and previous buttons", async () => {
    const user = userEvent.setup();
    render(<EventCarousel images={IMAGES} title="Gala" />);

    await user.click(screen.getByRole("button", { name: "Next photo" }));
    expect(activeDot()).toHaveAccessibleName("Go to photo 2 of 3");

    await user.click(screen.getByRole("button", { name: "Previous photo" }));
    expect(activeDot()).toHaveAccessibleName("Go to photo 1 of 3");
  });

  it("disables next on the last slide", async () => {
    const user = userEvent.setup();
    render(<EventCarousel images={IMAGES} title="Gala" />);
    const next = screen.getByRole("button", { name: "Next photo" });

    await user.click(next);
    await user.click(next);

    expect(activeDot()).toHaveAccessibleName("Go to photo 3 of 3");
    expect(next).toBeDisabled();
  });

  it("jumps to a slide when its dot is clicked", async () => {
    const user = userEvent.setup();
    render(<EventCarousel images={IMAGES} title="Gala" />);

    await user.click(screen.getByRole("button", { name: "Go to photo 3 of 3" }));
    expect(activeDot()).toHaveAccessibleName("Go to photo 3 of 3");
  });

  it("moves with the arrow keys", async () => {
    const user = userEvent.setup();
    render(<EventCarousel images={IMAGES} title="Gala" />);

    screen.getByRole("region", { name: "Gala photos" }).focus();
    await user.keyboard("{ArrowRight}");
    expect(activeDot()).toHaveAccessibleName("Go to photo 2 of 3");
    await user.keyboard("{ArrowLeft}");
    expect(activeDot()).toHaveAccessibleName("Go to photo 1 of 3");
  });

  it("shows no controls for a single image", () => {
    render(<EventCarousel images={[IMAGES[0]]} title="Gala" />);
    expect(screen.getByRole("img", { name: "First photo" })).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
