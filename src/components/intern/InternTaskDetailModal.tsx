import React, { useState, useEffect, useRef } from "react";
import {
  X,
  Clock,
  Calendar,
  AlertCircle,
  CheckCircle2,
  Paperclip,
  ExternalLink,
  Send,
  Upload,
  FileText,
  Star,
  Check,
  Sparkles,
  Link2,
  Download,
  Image as ImageIcon,
  Loader2,
  Lock,
} from "lucide-react";
import { sanitizeExternalUrl } from "@/lib/url-safety";
import {
  fetchCloudTaskImage,
  uploadSubmissionDocumentToStorage,
} from "@/lib/intern-cloud";
import { normalizeTaskDeliverables, type InternTask, type SubmittedDeliverableFile } from "@/lib/intern-data";
import { toast } from "sonner";

function TaskImageBriefSection({ task }: { task: InternTask }) {
  const [imageSrc, setImageSrc] = useState<string>(task.taskImageUrl || "");
  const [fileName, setFileName] = useState<string>(
    task.taskImageName || `${task.taskCode || task.id || "task-brief"}.png`
  );
  const [loading, setLoading] = useState<boolean>(!task.taskImageUrl && Boolean(task.taskImageId));
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    let active = true;
    if (task.taskImageUrl) {
      setImageSrc(task.taskImageUrl);
      setLoading(false);
      setLoadFailed(false);
      return;
    }
    if (!task.taskImageId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadFailed(false);
    fetchCloudTaskImage(task.taskImageId)
      .then((res) => {
        if (!active) return;
        if (res?.dataUrl) {
          setImageSrc(res.dataUrl);
          if (res.fileName) setFileName(res.fileName);
        } else {
          setLoadFailed(true);
        }
      })
      .catch(() => {
        if (active) setLoadFailed(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [task.taskImageId, task.taskImageUrl]);

  const handleDownload = async () => {
    if (!imageSrc) return;
    try {
      if (imageSrc.startsWith("http://") || imageSrc.startsWith("https://")) {
        const resp = await fetch(imageSrc);
        const blob = await resp.blob();
        const blobUrl = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = blobUrl;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(blobUrl);
        return;
      }
    } catch {
      // Fall back to direct anchor click
    }
    const link = document.createElement("a");
    link.href = imageSrc;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="rounded-xl border border-neutral-200 bg-neutral-50/70 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="grid h-7 w-7 place-items-center rounded-lg bg-violet-100 text-violet-700 shrink-0">
            <ImageIcon className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-900 font-mono">
              Task Brief Image {task.taskCode ? `(${task.taskCode})` : ""}
            </h4>
            <p className="text-[10.5px] text-neutral-500 truncate">{fileName}</p>
          </div>
        </div>
        {imageSrc && (
          <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto shrink-0">
            <a
              href={imageSrc}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-neutral-200 bg-white px-2.5 py-2 sm:py-1.5 text-[11px] font-semibold text-neutral-700 hover:bg-neutral-100 transition-colors"
            >
              <ExternalLink className="h-3 w-3" />
              Open Full Size
            </a>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-neutral-900 px-3 py-2 sm:py-1.5 text-[11px] font-semibold text-white hover:bg-neutral-800 transition-colors cursor-pointer"
            >
              <Download className="h-3 w-3" />
              Download Image
            </button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-neutral-200 bg-white py-12 text-xs text-neutral-500">
          <Loader2 className="h-4 w-4 animate-spin text-neutral-700" />
          Loading task brief image...
        </div>
      ) : imageSrc ? (
        <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white p-2">
          <img
            src={imageSrc}
            alt={task.title || "Task Brief"}
            className="w-full max-h-[340px] object-contain mx-auto rounded-lg"
          />
        </div>
      ) : (
        <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3">
          {loadFailed
            ? "Could not load task image from cloud. Please refresh or contact your mentor."
            : "Task image unavailable."}
        </p>
      )}
    </div>
  );
}

interface InternTaskDetailModalProps {
  task: InternTask | null;
  onClose: () => void;
  onUpdateStatus: (taskId: string, status: InternTask["status"]) => void;
  submissionLocked?: boolean;
  onSubmitWork: (
    taskId: string,
    data: {
      notes: string;
      link: string;
      prototypeLink?: string;
      fileCount?: number;
      files?: SubmittedDeliverableFile[];
    }
  ) => void;
}

export function InternTaskDetailModal({
  task,
  onClose,
  onUpdateStatus,
  submissionLocked = true,
  onSubmitWork,
}: InternTaskDetailModalProps) {
  if (!task) return null;

  const [notes, setNotes] = useState(task.submission?.notes || "");
  const [link, setLink] = useState(task.submission?.link || "");
  const [prototypeLink, setPrototypeLink] = useState(task.submission?.prototypeLink || "");
  const [uploadedFiles, setUploadedFiles] = useState<SubmittedDeliverableFile[]>(
    task.submission?.files || []
  );
  const submissionFileInputRef = useRef<HTMLInputElement>(null);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);

  const priorityStyles = {
    High: "bg-rose-50 text-rose-700 border-rose-200",
    Medium: "bg-amber-50 text-amber-700 border-amber-200",
    Low: "bg-neutral-100 text-neutral-600 border-neutral-200",
  }[task.priority];

  const statusStyles = {
    "Not Started": "bg-neutral-100 text-neutral-700 border border-neutral-200",
    "In Progress": "bg-neutral-100 text-neutral-800 font-semibold border border-neutral-200",
    "Under Review": "bg-amber-50 text-amber-800 font-semibold border border-amber-200",
    Completed: "bg-emerald-50 text-emerald-700 font-semibold border border-emerald-200",
  }[task.status];

  const handleSubmissionFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    setUploadingFiles(true);
    try {
      const files = Array.from(fileList);
      const uploaded: SubmittedDeliverableFile[] = [];
      for (const file of files) {
        const saved = await uploadSubmissionDocumentToStorage(file, task.id);
        uploaded.push(saved);
      }
      setUploadedFiles((prev) => [...prev, ...uploaded]);
      toast.success(`Uploaded ${uploaded.length} file(s) successfully.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to upload file.");
    } finally {
      setUploadingFiles(false);
      e.target.value = "";
    }
  };

  const isValidHttpUrl = (val: string) => /^https?:\/\/\S+\.\S+/i.test(val.trim());
  const isGithubReady = isValidHttpUrl(link);
  const isPrototypeReady = isValidHttpUrl(prototypeLink);
  const isNotesReady = notes.trim().length > 0;
  const isFileReady = uploadedFiles.length > 0;
  const completedDeliverableCount =
    Number(isGithubReady) +
    Number(isPrototypeReady) +
    Number(isNotesReady) +
    Number(isFileReady);
  const allFourDeliverablesReady =
    isGithubReady && isPrototypeReady && isNotesReady && isFileReady;

  const handleConfirmSubmit = () => {
    setIsSubmitting(true);
    setTimeout(() => {
      onSubmitWork(task.id, {
        notes: notes.trim(),
        link: link.trim(),
        prototypeLink: prototypeLink.trim(),
        fileCount: uploadedFiles.length,
        files: uploadedFiles,
      });
      setIsSubmitting(false);
      setShowConfirmModal(false);
      setSubmitSuccess(true);
      toast.success("Submitted Successfully! Your task is now Under Review.");
    }, 300);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-2 sm:p-5 bg-neutral-900/55 backdrop-blur-xs overflow-y-auto">
      <div className="relative w-full max-w-5xl rounded-2xl border border-neutral-200 bg-white shadow-2xl my-1 sm:my-4 overflow-hidden animate-in fade-in zoom-in-95 duration-150 flex flex-col max-h-[94dvh] sm:max-h-[92vh]">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5 sm:gap-3 border-b border-neutral-200 bg-neutral-50/80 px-4 py-3.5 sm:px-5 sm:py-4 shrink-0">
          <div className="flex items-center justify-between gap-2 sm:order-2 sm:justify-end sm:shrink-0">
            <div
              className="flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-2.5 py-1"
              title="Task status is managed by Admin"
            >
              <span className="text-[10px] font-mono uppercase text-neutral-400">Status</span>
              <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${statusStyles}`}>
                {task.status}
              </span>
            </div>
            <button
              onClick={onClose}
              className="grid h-8 w-8 place-items-center rounded-lg border border-neutral-200 bg-white text-neutral-500 hover:bg-neutral-100 hover:text-neutral-800 transition-colors cursor-pointer shrink-0"
              aria-label="Close modal"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="min-w-0 flex-1 sm:order-1">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              {task.taskCode && (
                <span className="rounded-md bg-neutral-900 px-2.5 py-0.5 font-mono text-[11px] font-bold text-white tracking-wide">
                  {task.taskCode}
                </span>
              )}
              <span className="font-mono text-[11px] font-medium text-neutral-400">
                {task.id}
              </span>
              <span
                className={`rounded-md border px-2 py-0.5 text-[10.5px] font-semibold ${priorityStyles}`}
              >
                {task.priority} Priority
              </span>
              <span className="rounded-md bg-neutral-100 px-2 py-0.5 text-[10.5px] font-medium text-neutral-600">
                {task.project}
              </span>
            </div>
            <h3 className="mt-2 text-base sm:text-xl font-bold text-neutral-900 tracking-tight leading-snug">
              {task.title}
            </h3>
          </div>
        </div>

        {/* Metadata Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-0 sm:divide-x divide-neutral-200 border-b border-neutral-200 bg-white px-4 py-3 sm:px-5 sm:py-2.5 text-xs shrink-0">
          <div className="sm:pr-4 flex items-center gap-2 min-w-0">
            <Calendar className="h-3.5 w-3.5 text-neutral-400 shrink-0" />
            <div className="min-w-0">
              <span className="text-[10px] font-mono uppercase text-neutral-400 block leading-none">
                Assigned
              </span>
              <span className="font-semibold text-neutral-800 block truncate">{task.assignedDate}</span>
            </div>
          </div>
          <div className="sm:px-4 flex items-center gap-2 min-w-0">
            <Clock className="h-3.5 w-3.5 text-neutral-400 shrink-0" />
            <div className="min-w-0">
              <span className="text-[10px] font-mono uppercase text-neutral-400 block leading-none">
                Deadline
              </span>
              <span className="font-semibold text-neutral-900 font-mono block truncate">{task.dueDate}</span>
            </div>
          </div>
          <div className="sm:px-4 flex items-center gap-2 min-w-0">
            <CheckCircle2 className="h-3.5 w-3.5 text-neutral-400 shrink-0" />
            <div className="min-w-0">
              <span className="text-[10px] font-mono uppercase text-neutral-400 block leading-none">
                Current Status
              </span>
              <span
                className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10px] font-medium mt-0.5 ${statusStyles}`}
              >
                {task.status}
              </span>
            </div>
          </div>
          <div className="sm:pl-4 flex items-center gap-2 min-w-0">
            <FileText className="h-3.5 w-3.5 text-neutral-400 shrink-0" />
            <div className="min-w-0">
              <span className="text-[10px] font-mono uppercase text-neutral-400 block leading-none">
                Submission Format
              </span>
              <span className="font-semibold text-neutral-800 block truncate">PPTX / PDF + Link</span>
            </div>
          </div>
        </div>

        {/* Two-Column Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 pb-16 sm:p-6 bg-neutral-50/40">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start text-xs text-neutral-700">
            {/* LEFT COLUMN (7 cols): Brief Image, Description & Deliverables */}
            <div className="lg:col-span-7 space-y-5">
              {/* Task Brief Image (preview + download) */}
              {(task.taskImageId || task.taskImageUrl) && (
                <TaskImageBriefSection task={task} />
              )}

              {/* Description */}
              <div className="rounded-xl border border-neutral-200 bg-white p-4 space-y-2">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 font-mono">
                  Task Objectives &amp; Instructions
                </h4>
                <p className="text-xs sm:text-[13px] text-neutral-700 leading-relaxed whitespace-pre-line">
                  {task.description}
                </p>
              </div>

              {/* Deliverables Checklist */}
              {(() => {
                const deliverablesList = normalizeTaskDeliverables(task.deliverables);
                const displayDeliverables =
                  deliverablesList.length > 0
                    ? deliverablesList
                    : [
                        "GitHub Repository Link",
                        "Live Working Prototype Link",
                        "Detailed Implementation Notes",
                        "PowerPoint Presentation (PPT/PPTX/PDF)",
                      ];
                return (
                  <div className="rounded-xl border border-neutral-200 bg-white p-4 space-y-2.5">
                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 font-mono">
                      Required Deliverables ({displayDeliverables.length})
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {displayDeliverables.map((item, idx) => (
                        <div
                          key={idx}
                          className="flex items-start gap-2 rounded-lg border border-neutral-200/70 bg-neutral-50/70 p-2.5"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                          <span className="text-xs font-medium text-neutral-800">{item}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* Reference Documents (excluding duplicate task image entry) */}
              {task.attachments &&
                task.attachments.filter((f) => f.type !== "image").length > 0 && (
                  <div className="rounded-xl border border-neutral-200 bg-white p-4 space-y-2.5">
                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 font-mono">
                      Reference Documents &amp; Specs
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {task.attachments
                        .filter((f) => f.type !== "image")
                        .map((file, i) => (
                          <div
                            key={i}
                            className="flex items-center justify-between rounded-lg border border-neutral-200 bg-neutral-50/60 p-2.5"
                          >
                            <div className="flex items-center gap-2 truncate">
                              <Paperclip className="h-3.5 w-3.5 text-neutral-400 shrink-0" />
                              <div className="truncate">
                                <p className="text-xs font-semibold text-neutral-800 truncate">
                                  {file.name}
                                </p>
                                <span className="text-[10px] text-neutral-400 font-mono">
                                  {file.size} &bull; {file.type}
                                </span>
                              </div>
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                )}
            </div>

            {/* RIGHT COLUMN (5 cols): Mentor Feedback, Last Submission & Submit Form */}
            <div className="lg:col-span-5 space-y-4">
              {/* Mentor Feedback (if present) */}
              {task.feedback && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-1.5">
                  <div className="flex items-center justify-between text-emerald-800">
                    <div className="flex items-center gap-1.5">
                      <Star className="h-4 w-4 fill-amber-400 text-amber-500" />
                      <span className="font-bold text-xs">
                        Mentor Feedback &bull; {task.feedback.rating}/5.0
                      </span>
                    </div>
                    <span className="text-[10px] text-emerald-700 font-mono">
                      {task.feedback.date}
                    </span>
                  </div>
                  <p className="text-xs text-neutral-700 leading-relaxed italic">
                    &ldquo;{task.feedback.comment}&rdquo;
                  </p>
                  <div className="text-[11px] text-emerald-900 font-semibold">
                    &mdash; {task.feedback.mentorName}
                  </div>
                </div>
              )}

              {/* Previous Submission Log (if present) */}
              {(task.submission || submitSuccess) && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-xs text-emerald-900 flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      {task.status === "Completed"
                        ? "Submitted Successfully • Approved & Completed"
                        : "Submitted Successfully • Under Review"}
                    </span>
                    {task.submission?.submittedAt && (
                      <span className="text-[10px] text-emerald-700 font-mono">
                        {task.submission.submittedAt}
                      </span>
                    )}
                  </div>
                  {task.submission && sanitizeExternalUrl(task.submission.link) && (
                    <a
                      href={sanitizeExternalUrl(task.submission.link)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1.5 text-xs text-indigo-700 font-mono hover:underline truncate"
                    >
                      <ExternalLink className="h-3 w-3 shrink-0" />
                      <span className="truncate">GitHub: {task.submission.link}</span>
                    </a>
                  )}
                  {task.submission?.prototypeLink && sanitizeExternalUrl(task.submission.prototypeLink) && (
                    <a
                      href={sanitizeExternalUrl(task.submission.prototypeLink)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1.5 text-xs text-emerald-700 font-mono hover:underline truncate"
                    >
                      <ExternalLink className="h-3 w-3 shrink-0" />
                      <span className="truncate">Prototype: {task.submission.prototypeLink}</span>
                    </a>
                  )}
                  {task.submission?.notes && (
                    <p className="text-xs text-neutral-700 leading-relaxed">
                      {task.submission.notes}
                    </p>
                  )}
                  {task.submission?.files && task.submission.files.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {task.submission.files.map((f, idx) => (
                        <a
                          key={idx}
                          href={sanitizeExternalUrl(f.url) || f.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-neutral-800 hover:bg-indigo-50"
                        >
                          <FileText className="h-3 w-3 text-indigo-600" />
                          <span className="truncate max-w-[160px]">{f.name}</span>
                          <span className="text-[10px] font-mono text-neutral-400">({f.size})</span>
                          <ExternalLink className="h-2.5 w-2.5 text-neutral-400" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Submission Card */}
              {task.status === "Completed" ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 sm:p-5 shadow-2xs">
                  <div className="flex items-start gap-3">
                    <div className="grid h-9 w-9 place-items-center rounded-lg bg-emerald-100 text-emerald-700 shrink-0">
                      <CheckCircle2 className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-xs sm:text-sm font-bold text-emerald-950">
                        Task Approved &amp; Completed
                      </h4>
                      <p className="text-[11px] sm:text-xs text-emerald-900/80 mt-1 leading-relaxed">
                        Your submission has been approved by the Admin. Resubmission is now closed for this task.
                      </p>
                    </div>
                  </div>
                </div>
              ) : (task.status === "Under Review" || submitSuccess) ? (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-4 sm:p-5 shadow-2xs">
                  <div className="flex items-start gap-3">
                    <div className="grid h-9 w-9 place-items-center rounded-lg bg-indigo-100 text-indigo-700 shrink-0">
                      <Lock className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-xs sm:text-sm font-bold text-indigo-950">
                        Submission Under Review
                      </h4>
                      <p className="text-[11px] sm:text-xs text-indigo-900/80 mt-1 leading-relaxed">
                        Your 4 deliverables have been submitted. Resubmission is hidden until the Admin reviews your work or requests changes.
                      </p>
                    </div>
                  </div>
                </div>
              ) : (submissionLocked && !(task.status === "In Progress" && task.resubmissionUnlocked && !task.submission)) ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 sm:p-5 space-y-3 shadow-2xs">
                  <div className="flex items-start gap-3">
                    <div className="grid h-9 w-9 place-items-center rounded-lg bg-amber-100 text-amber-800 shrink-0">
                      <Lock className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-xs sm:text-sm font-bold text-amber-950">
                        Submissions Locked
                      </h4>
                      <p className="text-[11px] sm:text-xs text-amber-900/80 mt-1 leading-relaxed">
                        The deliverable submission section is currently locked by the Admin. You can review your task objectives, download the task brief image, and check required deliverables.
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
              <div className="rounded-xl border border-neutral-200 bg-white p-4 sm:p-5 space-y-3.5 shadow-2xs">
                <div className="flex items-center justify-between gap-2 border-b border-neutral-100 pb-3">
                  <div>
                    <h4 className="text-xs sm:text-sm font-bold text-neutral-900 flex items-center gap-1.5">
                      <Sparkles className="h-4 w-4 text-neutral-900" />
                      Submit Your 4 Deliverables
                    </h4>
                    <p className="text-[11px] text-neutral-500 mt-0.5">
                      Complete all 4 deliverables (GitHub, Live Prototype, Notes, and .PPT/.PPTX/.PDF).
                    </p>
                  </div>
                  {(submitSuccess || task.submission) ? (
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10.5px] font-bold text-emerald-800 flex items-center gap-1 shrink-0">
                      <Check className="h-3 w-3" />
                      Submitted!
                    </span>
                  ) : (
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-bold shrink-0 ${
                        allFourDeliverablesReady
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {completedDeliverableCount}/4 Compulsory
                    </span>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
                    1. GitHub Repository Link <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Link2 className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400" />
                    <input
                      type="url"
                      value={link}
                      onChange={(e) => setLink(e.target.value)}
                      placeholder="https://github.com/username/project"
                      className="w-full rounded-lg border border-neutral-200 bg-neutral-50/50 py-2 pl-8 pr-3 text-xs text-neutral-900 focus:border-neutral-900 focus:bg-white focus:outline-hidden"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
                    2. Live Working Prototype Link <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <ExternalLink className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400" />
                    <input
                      type="url"
                      value={prototypeLink}
                      onChange={(e) => setPrototypeLink(e.target.value)}
                      placeholder="https://your-live-demo.vercel.app"
                      className="w-full rounded-lg border border-neutral-200 bg-neutral-50/50 py-2 pl-8 pr-3 text-xs text-neutral-900 focus:border-neutral-900 focus:bg-white focus:outline-hidden"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
                    3. Detailed Implementation Notes <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Summarize what you built and tested..."
                    className="w-full rounded-lg border border-neutral-200 bg-neutral-50/50 p-2.5 text-xs text-neutral-900 focus:border-neutral-900 focus:bg-white focus:outline-hidden"
                  />
                </div>

                {/* Upload Deliverable File (PPT / PPTX / PDF) */}
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
                    4. Presentation / Report (.PPT, .PPTX, or .PDF) <span className="text-rose-500">*</span>
                  </label>
                  <div>
                    <input
                      ref={submissionFileInputRef}
                      type="file"
                      multiple
                      accept=".ppt,.pptx,.pdf,application/pdf,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation"
                      disabled={uploadingFiles}
                      className="hidden"
                      tabIndex={-1}
                      aria-hidden="true"
                      onChange={handleSubmissionFileUpload}
                    />
                    <button
                      type="button"
                      aria-label="Choose presentation or report file"
                      onClick={() => submissionFileInputRef.current?.click()}
                      disabled={uploadingFiles}
                      className="relative flex w-full flex-col items-center justify-center rounded-xl border border-dashed border-neutral-300 bg-neutral-50/70 p-4 text-center transition-colors hover:bg-neutral-100/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 active:bg-neutral-200 disabled:cursor-not-allowed disabled:opacity-70 cursor-pointer"
                    >
                      {uploadingFiles ? (
                        <Loader2 className="h-5 w-5 text-neutral-700 mb-1 animate-spin" aria-hidden="true" />
                      ) : (
                        <Upload className="h-5 w-5 text-neutral-400 mb-1" aria-hidden="true" />
                      )}
                      <span className="text-[11px] text-neutral-600 font-medium">
                        {uploadingFiles
                          ? "Compressing & uploading to cloud storage..."
                          : "Click anywhere to choose a PPT / PPTX / PDF file"}
                      </span>
                      <span className="text-[10px] text-neutral-400 mt-0.5">
                        .PPT, .PPTX &amp; .PDF supported &middot; Max 4 MB
                      </span>
                    </button>
                  </div>

                  {uploadedFiles.length > 0 && (
                    <div className="mt-2 space-y-1.5">
                      {uploadedFiles.map((file, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between gap-2 rounded-lg border border-neutral-200 bg-neutral-50 px-2.5 py-1.5 text-[11px] font-mono text-neutral-800"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <FileText className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
                            <span className="truncate">{file.name}</span>
                            <span className="text-neutral-400 shrink-0">({file.size})</span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setUploadedFiles((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="text-neutral-400 hover:text-red-600 cursor-pointer shrink-0"
                            title="Remove file"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-2 flex items-center justify-end gap-2 border-t border-neutral-100">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-lg border border-neutral-200 bg-white px-3.5 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!allFourDeliverablesReady) {
                        toast.error(
                          "All 4 deliverables are compulsory: enter valid GitHub & Prototype URLs (https://...), implementation notes, and upload a .PPT/.PPTX/.PDF file."
                        );
                        return;
                      }
                      setShowConfirmModal(true);
                    }}
                    disabled={uploadingFiles || !allFourDeliverablesReady}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 disabled:opacity-50 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors cursor-pointer"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>{task.submission ? "Resubmit Deliverables" : "Submit Work"}</span>
                  </button>
                </div>
              </div>
              )}
            </div>
          </div>
        </div>

        {/* Confirmation Modal */}
        {showConfirmModal && (
          <div className="absolute inset-0 z-50 flex items-center justify-center p-4 bg-neutral-900/60 backdrop-blur-2xs">
            <div className="w-full max-w-sm rounded-xl border border-neutral-200 bg-white p-5 shadow-2xl text-center space-y-3">
              <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-neutral-100 text-neutral-900">
                <AlertCircle className="h-6 w-6" />
              </div>
              <h4 className="text-sm font-bold text-neutral-900">
                Confirm Work Submission?
              </h4>
              <p className="text-xs text-neutral-500 leading-relaxed">
                This will submit all 4 deliverables for{" "}
                <strong className="text-neutral-800">{task.id}</strong> to your assigned mentor (
                {task.feedback?.mentorName || "Gowthaman PR"}) and move the task to{" "}
                <strong className="text-amber-800">&ldquo;Under Review&rdquo;</strong>.
              </p>
              <div className="pt-2 flex items-center justify-center gap-2">
                <button
                  onClick={() => setShowConfirmModal(false)}
                  className="rounded-lg border border-neutral-200 px-3 py-1.5 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                >
                  Back to Editing
                </button>
                <button
                  onClick={handleConfirmSubmit}
                  disabled={isSubmitting}
                  className="rounded-lg bg-neutral-900 hover:bg-neutral-800 px-4 py-1.5 text-xs font-semibold text-white shadow-xs transition-all cursor-pointer"
                >
                  {isSubmitting ? "Submitting..." : "Yes, Submit Work"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

