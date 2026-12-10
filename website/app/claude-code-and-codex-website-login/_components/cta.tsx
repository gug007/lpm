import { Cta as CtaSection } from "@/components/vs/cta";

export default function Cta() {
  return (
    <CtaSection
      title={
        <>
          Your agents get in.
          <br className="hidden sm:block" /> Your password stays with you.
        </>
      }
      description="Download lpm, save a login under Browser & Sign-ins, and the next time Claude Code or Codex finds a site signed out, one tap lets it back in."
      downloadSource="website-login-cta"
      githubSource="website-login-cta"
    />
  );
}
