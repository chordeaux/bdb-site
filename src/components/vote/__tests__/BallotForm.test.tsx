// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import BallotForm from "../BallotForm";
import type { CandidateList } from "@/data/candidates";
import type { ActionState } from "@/lib/vote/types";

const LISTS: CandidateList[] = [
  { id: "list-a", name: "List A", slogan: "Alpha", members: [{ name: "Ann", role: "President" }] },
  { id: "list-b", name: "List B", members: [{ name: "Ben", role: "President" }] },
];

function setup(action = vi.fn(async (): Promise<ActionState> => ({ ok: true }))) {
  const user = userEvent.setup();
  render(<BallotForm lists={LISTS} action={action} />);
  return { user, action };
}

describe("<BallotForm>", () => {
  it("shows every list plus a blank option, with members", () => {
    setup();
    expect(screen.getByRole("radio", { name: /List A/ })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /List B/ })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /Blank vote/ })).toBeInTheDocument();
    expect(screen.getByText("Ann")).toBeInTheDocument();
  });

  it("disables review until a choice is selected", async () => {
    const { user } = setup();
    const review = screen.getByRole("button", { name: /review my vote/i });
    expect(review).toBeDisabled();
    await user.click(screen.getByRole("radio", { name: /List B/ }));
    expect(review).toBeEnabled();
  });

  it("requires an explicit confirmation before submitting", async () => {
    const { user, action } = setup();
    await user.click(screen.getByRole("radio", { name: /List A/ }));
    await user.click(screen.getByRole("button", { name: /review my vote/i }));

    expect(screen.getByText(/you are voting for/i)).toHaveTextContent("List A");
    expect(action).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: /confirm vote/i }));
    await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
    const formData = (action.mock.calls[0] as unknown[])[1] as FormData;
    expect(formData.get("choice")).toBe("list-a");
  });

  it("lets the voter go back and change their choice", async () => {
    const { user, action } = setup();
    await user.click(screen.getByRole("radio", { name: /List A/ }));
    await user.click(screen.getByRole("button", { name: /review my vote/i }));
    await user.click(screen.getByRole("button", { name: /go back/i }));
    await user.click(screen.getByRole("radio", { name: /Blank vote/ }));
    await user.click(screen.getByRole("button", { name: /review my vote/i }));
    expect(screen.getByText(/you are voting for/i)).toHaveTextContent("Blank vote");
    await user.click(screen.getByRole("button", { name: /confirm vote/i }));
    await waitFor(() => expect(action).toHaveBeenCalled());
    expect(((action.mock.calls[0] as unknown[])[1] as FormData).get("choice")).toBe("blank");
  });

  it("shows a server error", async () => {
    const { user } = setup(vi.fn(async (): Promise<ActionState> => ({ ok: false, message: "You have already voted." })));
    await user.click(screen.getByRole("radio", { name: /List A/ }));
    await user.click(screen.getByRole("button", { name: /review my vote/i }));
    await user.click(screen.getByRole("button", { name: /confirm vote/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent("You have already voted.");
  });
});
