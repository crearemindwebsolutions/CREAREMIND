import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AcceptTeamButton } from "../components/intern/AcceptTeamButton";

const api = vi.hoisted(() => ({ requestMyTeamAcceptance: vi.fn() }));
vi.mock("../lib/team-acceptance-client", () => api);
afterEach(() => {
  cleanup();
  api.requestMyTeamAcceptance.mockReset();
});

describe("Accept Team control", () => {
  it("saves once, displays acceptance and disables the accepted button", async () => {
    api.requestMyTeamAcceptance
      .mockResolvedValueOnce({ rosterKey: "current", accepted: false })
      .mockResolvedValueOnce({ rosterKey: "current", accepted: true });
    render(<AcceptTeamButton teamId="TEAM-1" rosterKey="current" />);
    const button = screen.getByRole("button", { name: "Accept Team" }) as HTMLButtonElement;
    await vi.waitFor(() => expect(button.disabled).toBe(false));
    fireEvent.click(button);
    const saved = await screen.findByRole("button", { name: "Team Accepted" }) as HTMLButtonElement;
    expect(saved.disabled).toBe(true);
    expect(api.requestMyTeamAcceptance).toHaveBeenCalledWith("TEAM-1", "current", undefined);
  });

  it("does not claim acceptance when saving fails", async () => {
    api.requestMyTeamAcceptance
      .mockResolvedValueOnce({ rosterKey: "current", accepted: false })
      .mockRejectedValueOnce(new Error("Try again"));
    render(<AcceptTeamButton teamId="TEAM-1" rosterKey="current" />);
    const button = screen.getByRole("button", { name: "Accept Team" }) as HTMLButtonElement;
    await vi.waitFor(() => expect(button.disabled).toBe(false));
    fireEvent.click(button);
    expect((await screen.findByRole("alert")).textContent).toBe("Try again");
    expect(button.disabled).toBe(false);
    expect(screen.queryByText("Team Accepted")).toBeNull();
  });
});
