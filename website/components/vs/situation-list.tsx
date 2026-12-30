export type Situation = { question: string; answer: string };

export function SituationList({ situations }: { situations: Situation[] }) {
  return (
    <dl className="divide-y divide-gray-200 dark:divide-gray-800">
      {situations.map(({ question, answer }) => (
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
  );
}
