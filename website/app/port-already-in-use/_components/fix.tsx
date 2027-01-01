import { SectionHeader } from "@/components/section-header";
import { FIX_ID } from "./fix-data";
import FixWays from "./fix-ways";

export default function Fix() {
  return (
    <section id={FIX_ID} className="py-14 sm:py-16">
      <div className="mx-auto max-w-3xl px-6">
        <SectionHeader
          eyebrow="The fix"
          title="Find what holds the port, then stop it"
          description="Read what the first command prints before you stop anything: it might be a database or another app you want to keep."
          className="mb-7"
        />
        <FixWays />
      </div>
    </section>
  );
}
