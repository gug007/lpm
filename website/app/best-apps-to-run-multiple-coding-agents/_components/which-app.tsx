import { QuickAnswer } from "@/components/vs/quick-answer";
import { SITUATIONS } from "./situations";

export default function WhichApp() {
  return (
    <QuickAnswer question="Which app should you pick?">
      <dl className="divide-y divide-gray-200 dark:divide-gray-800">
        {SITUATIONS.map(({ question, answer }) => (
          <div
            key={question}
            className="grid gap-x-6 gap-y-1 py-3.5 first:pt-0 last:pb-0 sm:grid-cols-[13rem_1fr]"
          >
            <dt className="font-medium text-gray-900 dark:text-gray-100">
              {question}
            </dt>
            <dd>{answer}</dd>
          </div>
        ))}
      </dl>
    </QuickAnswer>
  );
}
