import { describe, expect, it } from "vitest";
import type { MailAccount } from "./components/settings/mailCommands";
import { defaultJobDraft } from "./jobsFormat";
import { mailAccountNamed, mailMissing } from "./jobsMail";

const work: MailAccount = { id: "w", name: "Work", address: "dana@acme.dev", state: "listening" };
const mail = { ...defaultJobDraft(), scheduleKind: "event" as const, eventOn: "mailReceived" as const };

describe("the account an automation names", () => {
  it("is found by name or address, whatever the case", () => {
    expect(mailAccountNamed([work], " work ")).toBe(work);
    expect(mailAccountNamed([work], "Dana@acme.dev")).toBe(work);
    expect(mailAccountNamed([work], "Wrok")).toBeUndefined();
    expect(mailAccountNamed([work], "")).toBeUndefined();
  });

  it("is what's missing when nothing connected answers to it", () => {
    expect(mailMissing(mail, [])).toBe("Gmail");
    expect(mailMissing({ ...mail, eventAccount: "Work" }, [])).toBe("Gmail");
    expect(mailMissing(mail, [work])).toBeNull();
    expect(mailMissing({ ...mail, eventAccount: "Wrok" }, [work])).toBe("Wrok");
  });

  it("isn't guessed at while the accounts aren't known, nor for another event", () => {
    expect(mailMissing(mail, undefined)).toBeNull();
    expect(mailMissing({ ...mail, eventAccount: "Work" }, null)).toBeNull();
    expect(mailMissing({ ...mail, eventOn: "ciFailed" }, [])).toBeNull();
    expect(mailMissing({ ...mail, scheduleKind: "form" }, [])).toBeNull();
  });
});
