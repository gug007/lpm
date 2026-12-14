import { HostRelay } from "@/components/host-relay/host-relay";
import { SectionHeader } from "@/components/section-header";

export default function LidRelay() {
  return (
    <section className="overflow-x-clip py-20 sm:py-24">
      <div className="mx-auto max-w-6xl px-6">
        <SectionHeader
          eyebrow="Close the lid"
          title="The agent keeps running, and its questions still find you"
          description="While your laptop is open, a server agent's questions come to it. Shut the lid and the run carries on on the server. Pair lpm Link with the server, and your phone and watch can answer it while the laptop sleeps."
        />
        <HostRelay host="linux" />
      </div>
    </section>
  );
}
