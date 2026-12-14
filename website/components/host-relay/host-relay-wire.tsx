type Props = {
  lit: boolean;
  // Which way the question travels along the layout: back to the device
  // before this wire, or on to the one after it.
  toward: "start" | "end";
  // Phone and watch sit side by side at every width, so their wire stays flat.
  flat?: boolean;
};

const AXES = {
  upright: {
    shape: "h-8 w-0.5 lg:h-0.5 lg:w-auto lg:min-w-8 lg:flex-1",
    off: "scale-y-0 lg:scale-y-100 lg:scale-x-0",
    start: "origin-bottom lg:origin-right",
    end: "origin-top lg:origin-left",
  },
  flat: {
    shape: "h-0.5 w-6 lg:w-auto lg:min-w-6 lg:flex-1",
    off: "scale-x-0",
    start: "origin-right",
    end: "origin-left",
  },
};

// A wire between two devices that fills from the sender's end when a question
// goes down it. It stands upright while the devices stack, and lies flat from
// lg up, where they sit in one row.
export function RelayWire({ lit, toward, flat = false }: Props) {
  const axis = AXES[flat ? "flat" : "upright"];
  return (
    <span className={`relative shrink-0 rounded-full bg-gray-200 dark:bg-gray-800 ${axis.shape}`}>
      <span
        className={`absolute inset-0 rounded-full bg-amber-400 shadow-[0_0_10px_rgba(251,191,36,0.6)] ${axis[toward]} ${
          lit ? "scale-100 transition-transform duration-700 ease-out" : axis.off
        }`}
      />
    </span>
  );
}
