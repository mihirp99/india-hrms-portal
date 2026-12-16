import { registerApprovalHandler } from "./handlers";

/**
 * The built-in "sample" approval type. It does nothing when a request is decided, so an Admin can try the whole
 * flow (approve, reject, cancel, notifications, email) on the live site before leave or work-from-home exist.
 * It is also the smallest possible example of a handler: copy it for a real module.
 */
registerApprovalHandler("sample", {
  label: "Sample (demo)",
  onApproved: () => undefined,
  onRejected: () => undefined,
  onCancelled: () => undefined,
  describe: (request) => ({
    details: [
      { label: "Kind", value: "Demo request created by an Admin to test the approval flow. It has no business effect." },
      { label: "Reference", value: request.subjectId.slice(0, 8) },
    ],
  }),
});
