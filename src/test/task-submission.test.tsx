import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import JSZip from "jszip";
import * as internCloudLib from "@/lib/intern-cloud";
import { supabasePublic } from "@/lib/supabase-public";
import { InternTaskDetailModal } from "@/components/intern/InternTaskDetailModal";
import { AdminInternsView } from "@/components/admin/AdminInternsView";
import { AdminApprovedInternsView } from "@/components/admin/AdminApprovedInternsView";
import type { InternTask } from "@/lib/intern-data";
import type { OfferLetterRecord } from "@/lib/offer-letters";

const BASE_TASK: InternTask = {
  id: "TSK-101",
  taskCode: "WEB-001",
  title: "Build Client Analytics Dashboard",
  project: "Creare Mind",
  assignedDate: "10 Dec 2026",
  dueDate: "13 Dec 2026",
  priority: "Medium",
  status: "In Progress",
  description: "Build and deploy the analytics dashboard prototype.",
  deliverables: [
    "GitHub Repository Link",
    "Live Working Prototype Link",
    "Detailed Implementation Notes",
    "PowerPoint Presentation (PPT/PPTX)",
  ],
  attachments: [],
};

describe("Task Submission, Compression & Admin Undo", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("supports .ppt, .pptx, and .pdf uploads and compresses .pptx to fewer bytes", async () => {
    const uploadedSizes: number[] = [];
    const uploadMock = vi.fn(async (_path: string, blob: Blob) => {
      uploadedSizes.push(blob.size);
      return { data: { path: _path }, error: null };
    });
    const getPublicUrlMock = vi.fn((path: string) => ({
      data: { publicUrl: `https://storage.googleapis.com/crearemind-media-prod/${path}` },
    }));

    vi.spyOn(supabasePublic.storage, "from").mockReturnValue({
      upload: uploadMock,
      getPublicUrl: getPublicUrlMock,
    } as any);

    // Create an uncompressed (.STORE) PPTX > 3.5 MB so level-6 DEFLATE shrinks it under 4 MB
    const zip = new JSZip();
    zip.file("ppt/slides/slide1.xml", "<p:sld>" + "A".repeat(3_750_000) + "</p:sld>");
    const rawBuffer = await zip.generateAsync({
      type: "uint8array",
      compression: "STORE",
    });
    const pptxFile = new File([rawBuffer], "deck.pptx", {
      type: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    });

    const pptxRes = await internCloudLib.uploadSubmissionDocumentToStorage(pptxFile, "TSK-101");
    expect(pptxRes.type).toBe("pptx");
    expect(uploadedSizes[0]).toBeLessThan(pptxFile.size);

    const pptFile = new File([new Uint8Array([1, 2, 3, 4])], "legacy.ppt", {
      type: "application/vnd.ms-powerpoint",
    });
    const pptRes = await internCloudLib.uploadSubmissionDocumentToStorage(pptFile, "TSK-101");
    expect(pptRes.type).toBe("ppt");

    const pdfFile = new File([new Uint8Array([37, 80, 68, 70])], "report.pdf", {
      type: "application/pdf",
    });
    const pdfRes = await internCloudLib.uploadSubmissionDocumentToStorage(pdfFile, "TSK-101");
    expect(pdfRes.type).toBe("pdf");
  });

  it("requires all 4 deliverables in InternTaskDetailModal and shows Submitted Successfully", async () => {
    vi.spyOn(internCloudLib, "uploadSubmissionDocumentToStorage").mockResolvedValue({
      name: "final-deck.ppt",
      url: "https://storage.googleapis.com/crearemind-media-prod/submissions/TSK-101/final-deck.ppt",
      size: "120 KB",
      type: "ppt",
    });

    const onSubmitWork = vi.fn();
    const { container } = render(
      <InternTaskDetailModal
        task={BASE_TASK}
        onClose={vi.fn()}
        onUpdateStatus={vi.fn()}
        submissionLocked={false}
        onSubmitWork={onSubmitWork}
      />
    );

    const submitBtn = screen.getByRole("button", { name: /Submit Work/i }) as HTMLButtonElement;
    expect(submitBtn.disabled).toBe(true);

    fireEvent.change(screen.getByPlaceholderText("https://github.com/username/project"), {
      target: { value: "https://github.com/crearemind/analytics" },
    });
    fireEvent.change(screen.getByPlaceholderText("https://your-live-demo.vercel.app"), {
      target: { value: "https://analytics-demo.vercel.app" },
    });
    fireEvent.change(screen.getByPlaceholderText("Summarize what you built and tested..."), {
      target: { value: "Implemented all charts and API hooks." },
    });

    // Still disabled until the 4th deliverable (PPT/PPTX/PDF) is uploaded
    expect(submitBtn.disabled).toBe(true);

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const filePickerClick = vi.spyOn(fileInput, "click");
    fireEvent.click(screen.getByRole("button", { name: "Choose presentation or report file" }));
    expect(filePickerClick).toHaveBeenCalledOnce();

    const pptFile = new File([new Uint8Array([1, 2, 3])], "final-deck.ppt", {
      type: "application/vnd.ms-powerpoint",
    });
    fireEvent.change(fileInput, { target: { files: [pptFile] } });

    await waitFor(() => {
      expect(screen.getByText("final-deck.ppt")).toBeTruthy();
    });
    expect(submitBtn.disabled).toBe(false);

    fireEvent.click(submitBtn);
    fireEvent.click(screen.getByRole("button", { name: /Yes, Submit Work/i }));

    await waitFor(() => {
      expect(onSubmitWork).toHaveBeenCalledWith("TSK-101", {
        link: "https://github.com/crearemind/analytics",
        prototypeLink: "https://analytics-demo.vercel.app",
        notes: "Implemented all charts and API hooks.",
        fileCount: 1,
        files: [
          {
            name: "final-deck.ppt",
            url: "https://storage.googleapis.com/crearemind-media-prod/submissions/TSK-101/final-deck.ppt",
            size: "120 KB",
            type: "ppt",
          },
        ],
      });
    });

    expect(screen.getByText(/Submitted Successfully • Under Review/i)).toBeTruthy();
  });

  it.each(["reject", "reopen", "save-fails"] as const)(
    "handles %s for a previously graded submission without affecting other tasks",
    async (mode) => {
      const submittedTask: internCloudLib.CloudInternTask = {
        ...BASE_TASK,
        assignedTo: "intern@example.com",
        status: "Completed",
        feedback: { mentorName: "Mentor", rating: 5, comment: "Previous feedback", date: "11 Dec 2026" },
        submission: {
          link: "https://github.com/crearemind/analytics",
          prototypeLink: "https://analytics-demo.vercel.app",
          notes: "Completed all milestones",
          submittedAt: "11 Dec 2026, 13:30",
          fileCount: 1,
          files: [
            {
              name: "presentation.pptx",
              url: "https://storage.googleapis.com/crearemind-media-prod/submissions/TSK-101/presentation.pptx",
              size: "420 KB",
              type: "pptx",
            },
          ],
        },
      };

      vi.spyOn(internCloudLib, "fetchInternWorkspaceSnapshot").mockResolvedValue({
        tasks: [submittedTask, { ...BASE_TASK, id: "TSK-OTHER", assignedTo: "other@example.com", title: "Other assignment" }],
        projects: [],
        schedule: [],
        announcements: [],
        announcementViews: {},
        attendance: [],
        resources: [],
        leaveRequests: [],
        activities: [],
        profiles: {},
        panelConfig: { ...internCloudLib.DEFAULT_INTERN_PANEL_CONFIG },
      });
      const saveSpy = vi
        .spyOn(internCloudLib, "saveCloudInternTask")
        .mockResolvedValue(true);
      if (mode === "save-fails") saveSpy.mockResolvedValue(false);
      const emailSpy = vi
        .spyOn(internCloudLib, "sendTaskRejectionEmailToIntern")
        .mockResolvedValue({ sent: true });

      render(
        <AdminInternsView
          usersList={[]}
          onUpdateUser={vi.fn()}
          adminName="Gowthaman PR"
          adminEmail="gowtham@crearemind.in"
        />
      );

      await waitFor(() => {
        expect(screen.getByText("Build Client Analytics Dashboard")).toBeTruthy();
      });
      expect(screen.getByText("presentation.pptx")).toBeTruthy();
      expect(screen.getByText("Prototype")).toBeTruthy();
      expect(screen.getByText("Approved")).toBeTruthy();
      expect(screen.getAllByRole("button", { name: /Review \/ Grade/i })).toHaveLength(1);

      fireEvent.click(screen.getByRole("button", { name: /^Undo$/i }));

      expect(screen.getByText(/Undo Submission & Reject/i)).toBeTruthy();
      if (mode !== "reopen") {
        fireEvent.change(
          screen.getByPlaceholderText("Enter rejection remarks for the intern email..."),
          { target: { value: "Live prototype link returned 404" } }
        );
        fireEvent.click(screen.getByRole("button", { name: /Confirm Undo & Send Email/i }));
      } else {
        fireEvent.click(screen.getByRole("button", { name: "Reopen (No Email)" }));
      }

      await waitFor(() => {
        expect(saveSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            id: "TSK-101",
            status: "In Progress",
            submission: undefined,
            feedback: undefined,
            resubmissionUnlocked: mode === "reopen" ? true : undefined,
          })
        );
      });
      expect(saveSpy).toHaveBeenCalledTimes(1);
      if (mode === "reopen") {
        await waitFor(() => expect(screen.queryByText("Approved")).toBeNull());
        expect(screen.queryByText("presentation.pptx")).toBeNull();
        expect(emailSpy).not.toHaveBeenCalled();
      } else if (mode === "save-fails") {
        await waitFor(() => expect(screen.getByRole("button", { name: /Confirm Undo & Send Email/i })).toBeTruthy());
        expect(screen.getByText("presentation.pptx")).toBeTruthy();
        expect(emailSpy).not.toHaveBeenCalled();
      } else {
        await waitFor(() => expect(emailSpy).toHaveBeenCalledWith(expect.objectContaining({
          internEmail: "intern@example.com",
          taskId: "TSK-101",
          taskTitle: "Build Client Analytics Dashboard",
          reason: "Live prototype link returned 404",
        })));
      }
      expect(screen.getByText("Other assignment")).toBeTruthy();
    }
  );

  it("opens the four-deliverable form for the reopened assignment only while submissions are globally locked", () => {
    const props = { onClose: vi.fn(), onUpdateStatus: vi.fn(), onSubmitWork: vi.fn(), submissionLocked: true };
    const { rerender } = render(<InternTaskDetailModal {...props} task={BASE_TASK} />);
    expect(screen.getByText("Submissions Locked")).toBeTruthy();
    rerender(<InternTaskDetailModal {...props} task={{ ...BASE_TASK, resubmissionUnlocked: true }} />);
    expect(screen.getByText("Submit Your 4 Deliverables")).toBeTruthy();
    expect(screen.getAllByRole("textbox").map((element) => (element as HTMLInputElement).value)).toEqual(["", "", ""]);
    rerender(<InternTaskDetailModal {...props} task={{ ...BASE_TASK, id: "TSK-OTHER" }} />);
    expect(screen.getByText("Submissions Locked")).toBeTruthy();
  });

  it("filters, sorts, selects, and bulk grades/completes selected intern tasks", async () => {
    const t1: internCloudLib.CloudInternTask = {
      ...BASE_TASK,
      id: "TSK-201",
      title: "Prompt Evaluator",
      assignedTo: "zara@example.com",
      domain: "Generative AI",
      priority: "High",
      status: "In Progress",
    };
    const t2: internCloudLib.CloudInternTask = {
      ...BASE_TASK,
      id: "TSK-202",
      title: "RAG Pipeline",
      assignedTo: "aarav@example.com",
      domain: "Generative AI",
      priority: "Medium",
      status: "Under Review",
      submission: {
        link: "https://github.com/crearemind/rag",
        prototypeLink: "https://rag-demo.vercel.app",
        notes: "Done",
        submittedAt: "11 Dec 2026",
        fileCount: 1,
      },
    };
    const t3: internCloudLib.CloudInternTask = {
      ...BASE_TASK,
      id: "TSK-203",
      title: "Landing Page",
      assignedTo: "rohan@example.com",
      domain: "Web Development",
      priority: "Low",
      status: "In Progress",
    };

    vi.spyOn(internCloudLib, "fetchInternWorkspaceSnapshot").mockResolvedValue({
      tasks: [t1, t2, t3],
      projects: [],
      schedule: [],
      announcements: [],
      announcementViews: {},
      attendance: [],
      resources: [],
      leaveRequests: [],
      activities: [],
      profiles: {},
      panelConfig: { ...internCloudLib.DEFAULT_INTERN_PANEL_CONFIG },
    });
    const saveSpy = vi
      .spyOn(internCloudLib, "saveCloudInternTask")
      .mockResolvedValue(true);

    render(
      <AdminInternsView
        usersList={[]}
        onUpdateUser={vi.fn()}
        adminName="Gowthaman PR"
        adminEmail="gowtham@crearemind.in"
      />
    );

    await waitFor(() => {
      expect(screen.getByText("Prompt Evaluator")).toBeTruthy();
      expect(screen.getByText("RAG Pipeline")).toBeTruthy();
      expect(screen.getByText("Landing Page")).toBeTruthy();
    });

    // Filter by Domain = Generative AI
    fireEvent.change(screen.getByLabelText("Filter by Domain"), {
      target: { value: "Generative AI" },
    });
    expect(screen.getByText("Prompt Evaluator")).toBeTruthy();
    expect(screen.getByText("RAG Pipeline")).toBeTruthy();
    expect(screen.queryByText("Landing Page")).toBeNull();

    // Sort by Title A-Z
    fireEvent.change(screen.getByLabelText("Sort Tasks"), {
      target: { value: "title_az" },
    });

    // Select Filtered (2) -> Bulk Grade & Complete
    fireEvent.click(screen.getByRole("button", { name: /Select Filtered \(2\)/i }));
    fireEvent.click(screen.getByRole("button", { name: /Bulk Grade & Complete \(2\)/i }));

    fireEvent.click(screen.getByRole("button", { name: "4★" }));
    fireEvent.change(screen.getByPlaceholderText("Great work! Approved."), {
      target: { value: "Well tested GenAI deliverables!" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Apply to 2 Intern\(s\)/i }));

    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalledTimes(2);
      expect(saveSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          id: "TSK-201",
          status: "Completed",
          feedback: expect.objectContaining({
            rating: 4,
            comment: "Well tested GenAI deliverables!",
          }),
        })
      );
      expect(saveSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          id: "TSK-202",
          status: "Completed",
          feedback: expect.objectContaining({
            rating: 4,
            comment: "Well tested GenAI deliverables!",
          }),
        })
      );
    });
  });

  it("updates top KPI boxes dynamically when switching AdminInternsView sub-tabs", async () => {
    vi.spyOn(internCloudLib, "fetchInternWorkspaceSnapshot").mockResolvedValue({
      tasks: [{ ...BASE_TASK, id: "TSK-301", assignedTo: "a@example.com", status: "In Progress" }],
      projects: [],
      schedule: [],
      announcements: [],
      announcementViews: {},
      attendance: [],
      resources: [],
      leaveRequests: [],
      activities: [],
      profiles: {},
      panelConfig: { ...internCloudLib.DEFAULT_INTERN_PANEL_CONFIG },
    });

    render(
      <AdminInternsView
        usersList={[]}
        onUpdateUser={vi.fn()}
        adminName="Gowthaman PR"
        adminEmail="gowtham@crearemind.in"
      />
    );

    await waitFor(() => {
      expect(screen.getByText("Total Tasks")).toBeTruthy();
    });
    expect(screen.getAllByText("Under Review").length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: /Intern Roster/i }));
    expect(screen.getByText("Appointed Interns")).toBeTruthy();
    expect(screen.getByText("Offer Accepted")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Projects/i }));
    expect(screen.getByText("Total Projects")).toBeTruthy();
    expect(screen.getByText("Active Projects")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Attendance/i }));
    expect(screen.getByText("Total Logs")).toBeTruthy();
    expect(screen.getByText("Present Logs")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Resources & Panel/i }));
    expect(screen.getByText("Self Check-In")).toBeTruthy();
    expect(screen.getByText("Task Submissions")).toBeTruthy();
  });

  it("shows green tick and Task Completed filter in AdminApprovedInternsView", async () => {
    const offerDone: OfferLetterRecord = {
      id: "CM-OFR-101",
      internId: "11111111",
      candidateName: "Chibuye Banda",
      candidateEmail: "chibuye@example.com",
      candidatePhone: "9876543210",
      collegeName: "Copperbelt University",
      domain: "Web Development",
      roleTitle: "Web Development Intern",
      duration: "1 Month",
      startDate: "10-Dec-2026",
      endDate: "10-Jan-2027",
      workMode: "Virtual",
      stipend: "Performance based",
      mentorName: "Gowthaman PR",
      status: "issued",
      acceptedByIntern: true,
      acceptedAt: 1796900000000,
      timestamp: 1796900000000,
    };
    const offerPending: OfferLetterRecord = {
      ...offerDone,
      id: "CM-OFR-102",
      internId: "22222222",
      candidateName: "Lojana Sarma",
      candidateEmail: "lojana@example.com",
    };

    vi.spyOn(internCloudLib, "fetchInternWorkspaceSnapshot").mockResolvedValue({
      tasks: [
        {
          ...BASE_TASK,
          id: "TSK-901",
          assignedTo: "chibuye@example.com",
          domain: "Web Development",
          status: "Completed",
        },
        {
          ...BASE_TASK,
          id: "TSK-902",
          assignedTo: "lojana@example.com",
          domain: "Web Development",
          status: "In Progress",
        },
      ],
      projects: [],
      schedule: [],
      announcements: [],
      announcementViews: {},
      attendance: [],
      resources: [],
      leaveRequests: [],
      activities: [],
      profiles: {},
      panelConfig: { ...internCloudLib.DEFAULT_INTERN_PANEL_CONFIG },
    });

    render(
      <AdminApprovedInternsView
        offerLetters={[offerDone, offerPending]}
        onOfferLettersChange={vi.fn()}
        teams={[]}
      />
    );

    await waitFor(() => {
      expect(screen.getByLabelText("Task Completed badge for Chibuye Banda")).toBeTruthy();
    });
    expect(screen.queryByLabelText("Task Completed badge for Lojana Sarma")).toBeNull();

    fireEvent.change(screen.getByLabelText("Filter approved interns by task completion"), {
      target: { value: "COMPLETED" },
    });
    expect(screen.getByText("Chibuye Banda")).toBeTruthy();
    expect(screen.queryByText("Lojana Sarma")).toBeNull();
  });

  it("hides resubmission form once task status is Completed by Admin", () => {
    render(
      <InternTaskDetailModal
        task={{
          ...BASE_TASK,
          status: "Completed",
          submission: {
            link: "https://github.com/crearemind/analytics",
            prototypeLink: "https://analytics-demo.vercel.app",
            notes: "Done",
            submittedAt: "11 Dec 2026",
            fileCount: 1,
          },
        }}
        onClose={vi.fn()}
        onUpdateStatus={vi.fn()}
        submissionLocked={false}
        onSubmitWork={vi.fn()}
      />
    );

    expect(screen.getByText(/Task Approved & Completed/i)).toBeTruthy();
    expect(screen.queryByText(/Submit Your 4 Deliverables/i)).toBeNull();
    expect(screen.queryByRole("button", { name: /Resubmit Deliverables/i })).toBeNull();
  });

  it("hides resubmission form while task is Under Review until Admin allows resubmit (In Progress)", () => {
    const submittedPayload = {
      link: "https://github.com/crearemind/analytics",
      prototypeLink: "https://analytics-demo.vercel.app",
      notes: "Done",
      submittedAt: "11 Dec 2026",
      fileCount: 1,
    };
    const { rerender } = render(
      <InternTaskDetailModal
        task={{
          ...BASE_TASK,
          status: "Under Review",
          submission: submittedPayload,
        }}
        onClose={vi.fn()}
        onUpdateStatus={vi.fn()}
        submissionLocked={false}
        onSubmitWork={vi.fn()}
      />
    );

    expect(screen.getByText(/Submission Under Review/i)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Resubmit Deliverables/i })).toBeNull();

    // Admin requests changes / allows resubmit -> status becomes In Progress
    rerender(
      <InternTaskDetailModal
        task={{
          ...BASE_TASK,
          status: "In Progress",
          submission: submittedPayload,
        }}
        onClose={vi.fn()}
        onUpdateStatus={vi.fn()}
        submissionLocked={false}
        onSubmitWork={vi.fn()}
      />
    );

    expect(screen.getByRole("button", { name: /Resubmit Deliverables/i })).toBeTruthy();
  });
});
