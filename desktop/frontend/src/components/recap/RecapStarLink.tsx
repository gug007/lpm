import { openGithubStarPage } from "../../githubStarred";
import { useSettingsStore } from "../../store/settings";
import { StarIcon } from "../icons";

/** Asks for a star under a week of real work, until the star is given. */
export function RecapStarLink() {
  const starred = useSettingsStore((s) => s.githubStarred === true);
  if (starred) return null;
  return (
    <button
      type="button"
      onClick={openGithubStarPage}
      className="group inline-flex shrink-0 items-center gap-1 font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
    >
      <span className="group-hover:text-[var(--accent-amber)]">
        <StarIcon size={12} />
      </span>
      Star on GitHub
    </button>
  );
}
