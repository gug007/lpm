import { CHIP_LARGE, CHIP_OFF } from "@/components/chip-styles";

// The sections PhonePath folds, by the id each one carries.
const SECTIONS = [
  { id: "before-after", label: "Before and after" },
  { id: "chat-view", label: "Chat view" },
  { id: "passwords", label: "Passwords" },
  { id: "phone-and-watch", label: "Phone and Watch" },
  { id: "features", label: "Features" },
  { id: "faq", label: "FAQ" },
  { id: "open-source", label: "Open source" },
  { id: "download", label: "Downloads" },
];

export function PhonePathLinks() {
  return (
    <nav aria-labelledby="phone-path-links-label" className="text-center">
      <p
        id="phone-path-links-label"
        className="text-[13px] text-gray-500 dark:text-gray-400"
      >
        Or go straight to
      </p>
      <ul className="mt-2.5 flex flex-wrap justify-center gap-2">
        {SECTIONS.map(({ id, label }) => (
          <li key={id}>
            <a
              href={`#${id}`}
              className={`${CHIP_LARGE} ${CHIP_OFF}`}
            >
              {label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
