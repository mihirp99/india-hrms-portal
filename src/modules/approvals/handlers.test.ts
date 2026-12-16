import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { HandlerRefusal, approvalTypeLabel, clearApprovalHandlersForTests, getApprovalHandler, isHandlerRefusal, listApprovalTypes, registerApprovalHandler, type ApprovalHandler } from "./handlers";
import { clearApproverResolversForTests, defaultResolver, registerApproverResolver, resolveApprovers } from "./resolver";

const noop = () => undefined;
const handler = (label?: string): ApprovalHandler => ({ ...(label ? { label } : {}), onApproved: noop, onRejected: noop, onCancelled: noop, describe: () => ({}) });

afterEach(() => {
  clearApprovalHandlersForTests();
  clearApproverResolversForTests();
});

describe("approval handler registry", () => {
  it("registers and finds a handler by type key", () => {
    registerApprovalHandler("leave", handler("Leave"));
    assert.ok(getApprovalHandler("leave"));
    assert.equal(getApprovalHandler("wfh"), undefined);
    assert.equal(approvalTypeLabel("leave"), "Leave");
    assert.equal(approvalTypeLabel("unknown-type"), "unknown-type");
  });

  it("lists registered types by label", () => {
    registerApprovalHandler("wfh", handler("Work from home"));
    registerApprovalHandler("leave", handler("Leave"));
    assert.deepEqual(
      listApprovalTypes().map((t) => t.typeKey),
      ["leave", "wfh"],
    );
  });

  it("rejects malformed type keys and incomplete handlers", () => {
    assert.throws(() => registerApprovalHandler("Bad Key", handler()), /Invalid approval type key/);
    assert.throws(() => registerApprovalHandler("ok", { ...handler(), describe: undefined } as unknown as ApprovalHandler), /describe/);
  });

  it("calls the registered callbacks with the context it is given", async () => {
    const calls: string[] = [];
    registerApprovalHandler("demo", {
      onApproved: ({ request }) => void calls.push(`approved:${request.subjectId}`),
      onRejected: noop,
      onCancelled: noop,
      describe: (request) => ({ details: [{ label: "Subject", value: request.subjectId }] }),
    });
    const h = getApprovalHandler("demo")!;
    const request = { id: "r", typeKey: "demo", subjectType: "demo", subjectId: "s1", requesterId: "u", title: "t", summary: "s", payload: null };
    await h.onApproved({ request, tx: {} as never, actorId: "a" });
    assert.deepEqual(calls, ["approved:s1"]);
    assert.deepEqual(await h.describe(request), { details: [{ label: "Subject", value: "s1" }] });
  });
});

describe("handler refusals", () => {
  it("recognises HandlerRefusal, so its message (not a generic error) reaches the approver", () => {
    assert.equal(isHandlerRefusal(new HandlerRefusal("Not enough leave left.")), true);
    assert.equal(isHandlerRefusal(new Error("boom")), false);
    assert.equal(isHandlerRefusal("text"), false);
    assert.equal(new HandlerRefusal("x").message, "x");
  });
});

describe("approver resolver", () => {
  it("defaults to one HR role step", async () => {
    assert.deepEqual(await resolveApprovers("leave", "u1"), [{ approverRole: "HR" }]);
    assert.deepEqual(await defaultResolver({ typeKey: "x", requesterId: "u" }), [{ approverRole: "HR" }]);
  });

  it("uses a registered resolver for its type only", async () => {
    registerApproverResolver("wfh", () => [{ approverUserId: "m1" }, { approverRole: "HR" }]);
    assert.deepEqual(await resolveApprovers("wfh", "u1"), [{ approverUserId: "m1" }, { approverRole: "HR" }]);
    assert.deepEqual(await resolveApprovers("leave", "u1"), [{ approverRole: "HR" }]);
  });
});
