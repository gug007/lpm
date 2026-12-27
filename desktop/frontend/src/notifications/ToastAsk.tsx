/** What the agent a toast is about asks, cut after three lines. */
export function ToastAsk({ text }: { text: string }) {
  return (
    <blockquote className="toast-ask" title={text}>
      <span>{text}</span>
    </blockquote>
  );
}
