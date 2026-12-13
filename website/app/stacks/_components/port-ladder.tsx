const COPIES = ["Original", "Copy 1", "Copy 2"];

export function PortLadder({ service, port }: { service: string; port: number }) {
  return (
    <ol
      aria-label={`Ports for ${service} in each copy`}
      className="mt-5 grid grid-cols-3 gap-2"
    >
      {COPIES.map((label, i) => (
        <li
          key={label}
          className="rounded-xl border border-gray-200 px-3 py-2.5 text-center dark:border-gray-800"
        >
          <span className="block text-[11px] font-medium uppercase tracking-wider text-gray-500 dark:text-gray-400">
            {label}
          </span>
          <span className="mt-0.5 block font-mono text-sm text-gray-900 dark:text-gray-100">
            {service} :{port + i * 100}
          </span>
        </li>
      ))}
    </ol>
  );
}
