
import { render, screen, within, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { InternOverviewView } from "@/components/intern/InternOverviewView";
import { InternTasksView } from "@/components/intern/InternTasksView";
import { INITIAL_INTERN_PROFILE, type InternTask } from "@/lib/intern-data";

const completed: InternTask = {
  id: "TASK-COMPLETE",
  title: "Approved example task",
  project: "Demo",
  description: "A completed example.",
  assignedDate: "2026-12-10",
  dueDate: "2026-12-15",
  priority: "Medium",
  status: "Completed",
  deliverables: [],
  attachments: [],
};
const open = { ...completed, id: "TASK-OPEN", title: "Task that needs action", status: "In Progress" as const };
const review = { ...completed, id: "TASK-REVIEW", title: "Task awaiting review", status: "Under Review" as const };

function overview(tasks: InternTask[]) {
  return <InternOverviewView profile={INITIAL_INTERN_PROFILE} tasks={tasks} projects={[]} schedule={[]} onSelectTab={vi.fn()} onOpenTaskModal={vi.fn()} onOpenProjectModal={vi.fn()} />;
}

describe("Intern task actions and dashboard priorities", () => {
  it("opens completed feedback with a clearly labeled action in list and grid", () => {
    const openModal = vi.fn();
    render(<InternTasksView tasks={[completed, open]} onOpenTaskModal={openModal} onSubmitWork={vi.fn()} onUpdateStatus={vi.fn()} />);
    fireEvent.click(screen.getAllByRole("button", { name: "View Feedback" })[0]!);
    expect(openModal).toHaveBeenLastCalledWith(completed);
    expect(screen.getAllByRole("button", { name: "View & Submit" }).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByTitle("Card / Grid view"));
    fireEvent.click(screen.getByRole("button", { name: "View Feedback" }));
    expect(openModal).toHaveBeenLastCalledWith(completed);
  });

  it("shows only actionable tasks in Priority Tasks", () => {
    render(overview([completed, review, open]));
    const priority = screen.getByRole("heading", { name: "Priority Tasks" }).closest("section")!;
    expect(within(priority).getByRole("button", { name: /Task that needs action/ })).toBeTruthy();
    expect(within(priority).queryByText(completed.title)).toBeNull();
    expect(within(priority).queryByText(review.title)).toBeNull();
  });

  it("shows All caught up while retaining a separate review note when appropriate", () => {
    const view = render(overview([completed]));
    expect(screen.getByText("All caught up")).toBeTruthy();
    expect(screen.queryByText("Submitted tasks are waiting for mentor review.")).toBeNull();
    view.rerender(overview([completed, review]));
    expect(screen.getByText("All caught up")).toBeTruthy();
    expect(screen.getByText("Submitted tasks are waiting for mentor review.")).toBeTruthy();
    view.rerender(overview([]));
    expect(screen.getByText("No tasks assigned yet.")).toBeTruthy();
  });
});
