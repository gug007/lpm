/** Why what a toast is about went wrong. */
export function ToastReason({ text }: { text: string }) {
  return (
    <div className="toast-reason" title={text}>
      {text}
    </div>
  );
}
