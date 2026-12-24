// The official logo files, unchanged, for the projects whose published rules
// allow showing one to say what a product works with. NestJS, FastAPI and
// Phoenix publish no logo rules; their files come from their MIT repositories.
//
// The rest get a letter, so check a project's rules before adding its file:
// Vite, Express, Laravel, Symfony, Spring Boot, Go and Docker want permission
// first, Django's must link to its own site, Flutter's and Tauri's come with
// notices this page can't carry, Hugo publishes no terms, and the current Rust
// policy hasn't been read.
const STACK_LOGOS: Record<string, string> = {
  nextjs: "nextjs.svg",
  "react-router": "react-router.svg",
  nuxt: "nuxt.svg",
  sveltekit: "sveltekit.svg",
  astro: "astro.svg",
  angular: "angular.svg",
  nestjs: "nestjs.svg",
  turborepo: "turborepo.svg",
  fastapi: "fastapi.png",
  flask: "flask.svg",
  streamlit: "streamlit.svg",
  rails: "rails.svg",
  dotnet: "dotnet.svg",
  phoenix: "phoenix.svg",
  expo: "expo.svg",
};

export function stackLogo(slug: string): string | null {
  const file = STACK_LOGOS[slug];
  return file ? `/stack-logos/${file}` : null;
}
