import type { MailPreview } from "../../components/settings/mailCommands";

const DAY = 86_400_000;

// The last 30 days of the inbox a demo account opens, newest first.
const INBOX: { from: string; address: string; subject: string; daysAgo: number }[] = [
  { from: "GitHub", address: "notifications@github.com", subject: "[saas-app] Review requested on #214", daysAgo: 0 },
  { from: "Stripe", address: "billing@stripe.com", subject: "Invoice INV-2043 is past due", daysAgo: 1 },
  { from: "Maya Chen", address: "maya@northwind.example", subject: "Login loop after resetting my password", daysAgo: 2 },
  { from: "Stripe", address: "billing@stripe.com", subject: "Your weekly payout is on its way", daysAgo: 4 },
  { from: "Stripe", address: "billing@stripe.com", subject: "Invoice INV-2031 is past due", daysAgo: 10 },
  { from: "Vercel", address: "no-reply@vercel.com", subject: "Your invoice for December", daysAgo: 12 },
  { from: "Stripe", address: "billing@stripe.com", subject: "Payment past due for Northwind", daysAgo: 23 },
];

// Gmail's from:, subject: and "quoted words", enough to try a search.
function finds(words: string, mail: (typeof INBOX)[number]): boolean {
  const terms = words.toLowerCase().match(/(?:\w+:)?(?:"[^"]*"|\S+)/g) ?? [];
  const from = `${mail.from} ${mail.address}`.toLowerCase();
  const subject = mail.subject.toLowerCase();
  return terms.every((term) => {
    const [, field, word] = /^(?:(from|subject):)?"?([^"]*)"?$/.exec(term) ?? [];
    if (field === "from") return from.includes(word);
    if (field === "subject") return subject.includes(word);
    return word !== undefined && `${from} ${subject}`.includes(word);
  });
}

export function searchInbox(words: string, now: number): MailPreview {
  const found = INBOX.filter((mail) => finds(words, mail));
  return {
    count: found.length,
    emails: found.slice(0, 3).map(({ from, subject, daysAgo }) => ({ from, subject, at: now - daysAgo * DAY })),
    unchecked: [],
  };
}
