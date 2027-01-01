"use client";

import { useState, type FormEvent } from "react";
import { DownloadLink } from "@/components/download-link";
import { LINK } from "@/components/prose";
import { DISCUSSIONS_URL, REPO_URL } from "@/lib/links";
import { StillHere } from "./still-here";

// Answers go to the ping Worker (ping/), which counts each reason per day and
// keeps what was typed apart, with no address. Its version and OS come from
// the uninstaller's link; the page works without them.
const GOODBYE_URL = "https://lpm-ping.lpm-share-relay.workers.dev/bye";

const REASONS = [
  { id: "broken", label: "It didn't work on my computer" },
  { id: "confusing", label: "I couldn't work out how to use it" },
  { id: "missing", label: "It's missing something I need" },
  { id: "elsewhere", label: "I'm using another tool" },
  { id: "trying", label: "I was only trying it out" },
  { id: "other", label: "Something else" },
] as const;

const NOTE_MAX = 2000;

const HEADING =
  "bg-gradient-to-br from-gray-900 via-gray-800 to-gray-600 bg-clip-text text-4xl font-extrabold leading-[1.1] tracking-tight text-transparent sm:text-5xl dark:from-white dark:via-gray-100 dark:to-gray-400";
const LEAD = "mx-auto mt-5 max-w-lg text-base leading-relaxed text-gray-600 dark:text-gray-400";
const BUTTON =
  "inline-flex items-center justify-center rounded-full bg-gray-900 px-7 py-3.5 text-[17px] font-medium tracking-tight text-white shadow-sm transition-colors duration-200 hover:bg-gray-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-900 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white dark:text-gray-900 dark:hover:bg-gray-100 dark:focus-visible:ring-white dark:focus-visible:ring-offset-gray-950";

type Status = "idle" | "sending" | "sent" | "failed";

export function WhyLeaving() {
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [status, setStatus] = useState<Status>("idle");

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!reason || status === "sending") return;
    setStatus("sending");
    const from = new URLSearchParams(window.location.search);
    const body = new URLSearchParams({
      reason,
      note: note.trim(),
      v: from.get("v") ?? "",
      os: from.get("os") ?? "",
    });
    try {
      const response = await fetch(GOODBYE_URL, { method: "POST", body });
      setStatus(response.ok ? "sent" : "failed");
    } catch {
      setStatus("failed");
    }
  }

  if (status === "sent") {
    return (
      <section className="pt-[clamp(6rem,14vh,9rem)] pb-20 text-center sm:pb-24">
        <div className="mx-auto max-w-2xl px-6">
          <h1 className={HEADING}>Thank you.</h1>
          <p className={LEAD}>
            Every answer is read, and it decides what gets fixed next.
          </p>
          <StillHere className="mx-auto mt-10 max-w-lg" />
          <p className="mt-10 text-sm text-gray-500 dark:text-gray-400">
            Changed your mind? <DownloadLink className={LINK}>Download lpm</DownloadLink>
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="pt-[clamp(6rem,14vh,9rem)] pb-20 sm:pb-24">
      <div className="mx-auto max-w-xl px-6">
        <div className="text-center">
          <p className="mb-5 text-xs font-medium uppercase tracking-[0.25em] text-gray-500 dark:text-gray-400">
            lpm is uninstalled
          </p>
          <h1 className={HEADING}>What made you leave?</h1>
          <p className={LEAD}>
            One click tells us what to fix. Your answer is sent without your
            name or address.
          </p>
        </div>

        <form onSubmit={submit} className="mt-10">
          <fieldset className="space-y-2">
            <legend className="sr-only">Why you uninstalled lpm</legend>
            {REASONS.map(({ id, label }) => (
              <label
                key={id}
                className="flex cursor-pointer items-center gap-3 rounded-xl border border-gray-200 px-4 py-3 text-[15px] text-gray-800 transition-colors hover:border-gray-400 has-[:checked]:border-gray-900 has-[:checked]:bg-gray-50 dark:border-gray-800 dark:text-gray-200 dark:hover:border-gray-600 dark:has-[:checked]:border-gray-100 dark:has-[:checked]:bg-gray-900"
              >
                <input
                  type="radio"
                  name="reason"
                  value={id}
                  checked={reason === id}
                  onChange={() => setReason(id)}
                  className="h-4 w-4 accent-gray-900 dark:accent-gray-100"
                />
                {label}
              </label>
            ))}
          </fieldset>

          <label className="mt-6 block text-sm font-medium text-gray-700 dark:text-gray-300">
            What happened? <span className="font-normal text-gray-500">(optional)</span>
            <textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={NOTE_MAX}
              rows={4}
              placeholder="What were you trying to do, and where did it go wrong?"
              className="mt-2 block w-full rounded-xl border border-gray-200 bg-transparent px-4 py-3 text-[15px] font-normal text-gray-900 placeholder:text-gray-400 focus:border-gray-900 focus:outline-none dark:border-gray-800 dark:text-gray-100 dark:placeholder:text-gray-600 dark:focus:border-gray-100"
            />
          </label>
          <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
            Please leave out anything private. If you&rsquo;d like a reply,{" "}
            <a href={`${REPO_URL}/issues`} className={LINK}>
              open an issue
            </a>{" "}
            or{" "}
            <a href={DISCUSSIONS_URL} className={LINK}>
              start a discussion
            </a>{" "}
            instead.
          </p>

          <div className="mt-8 flex flex-col items-center gap-3">
            <button type="submit" disabled={!reason || status === "sending"} className={BUTTON}>
              {status === "sending" ? "Sending…" : "Send"}
            </button>
            {status === "failed" && (
              <p role="alert" className="text-sm text-red-600 dark:text-red-400">
                That didn&rsquo;t go through. Please try again in a minute.
              </p>
            )}
          </div>
        </form>
        <StillHere className="mt-8" />
      </div>
    </section>
  );
}
