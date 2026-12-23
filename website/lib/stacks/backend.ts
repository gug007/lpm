import { STACK_PROBLEMS } from "./problems";
import type { StackCopy } from "./types";

export const BACKEND_STACKS: StackCopy[] = [
  {
    slug: "rails",
    name: "Rails",
    group: "Ruby and PHP",
    title: "Run Rails, Sidekiq and Postgres locally, in one click",
    metaTitle: "Run Rails and Sidekiq Locally in One Click",
    description:
      "Add a Rails folder and lpm turns Procfile.dev into services, Tailwind watcher and Sidekiq included, with the database from compose.yml beside them.",
    intro:
      "`bin/dev` runs your `Procfile.dev` in one terminal. lpm reads the same file and gives every line its own service, so the Tailwind watcher and Sidekiq each get a tab you can read and restart, and the server knows it's on 3000.",
    reads: [
      "`Procfile.dev`, one service per line. It wins over everything else in the folder, because it's what the app says it runs.",
      "`bin/rails server` on a Procfile line, which gets Rails' port, 3000.",
      "`compose.yml`, which becomes a `compose` service.",
      "Without a Procfile, `rails` in the `Gemfile` and `bin/rails` give a `web` service (`bin/dev` when the app has one), and `sidekiq` adds a `worker`.",
    ],
    copies:
      "Rails reads `PORT` by itself, so turn on Give each copy its own ports. Copies share the Postgres and Redis containers.",
    actions: `actions:
  migrate: bin/rails db:migrate
  test: bin/rails test
  console:
    cmd: bin/rails console
    type: terminal`,
    keywords: ["run rails locally", "rails sidekiq local development", "bin/dev alternative", "procfile.dev rails"],
  },
  {
    slug: "laravel",
    name: "Laravel",
    group: "Ruby and PHP",
    title: "Run Laravel and Vite locally, side by side",
    metaTitle: "Run Laravel and Vite Locally in One Click",
    description:
      "lpm writes php artisan serve and the Vite dev server as two services, each with its own port and log, from your artisan and package.json.",
    intro:
      "A Laravel app needs two servers in development: PHP for the app and Vite for its assets. lpm writes both, calls them `web` and `vite`, and starts them together.",
    reads: [
      "`artisan`, which makes `web` on `php artisan serve`'s port, 8000.",
      "The `dev` script and `vite` dependency in `package.json`, which make the asset server. It's named `vite` because `web` is taken.",
    ],
    copies:
      "Change the command to `php artisan serve --port=$PORT`, and Vite's to `npm run dev -- --port $PORT --strictPort`. Then turn on Give each copy its own ports.",
    actions: `actions:
  migrate: php artisan migrate
  test: php artisan test
  tinker:
    cmd: php artisan tinker
    type: terminal`,
    keywords: ["run laravel locally", "php artisan serve vite", "laravel local development", "laravel herd alternative"],
  },
  {
    slug: "symfony",
    name: "Symfony",
    group: "Ruby and PHP",
    title: "Run a Symfony app locally with one click",
    metaTitle: "Run Symfony Locally in One Click",
    description:
      "lpm serves your Symfony public/ folder with PHP's built-in server on port 8000, and starts the database from compose.yaml next to it.",
    intro:
      "lpm sees `bin/console` and `public/index.php` and serves the app with PHP's own server, so nothing else needs installing. The Postgres in `compose.yaml` starts beside it.",
    reads: [
      "`composer.json` and `public/index.php`, served with `php -S localhost:8000 -t public`. Any Composer app with a `public/index.php` gets the same.",
      "`bin/console`, which marks it as Symfony.",
      "`compose.yaml`, which becomes a `compose` service.",
    ],
    copies:
      "Change the command to `php -S localhost:$PORT -t public` and turn on Give each copy its own ports.",
    actions: `actions:
  migrate: php bin/console doctrine:migrations:migrate --no-interaction
  cache: php bin/console cache:clear`,
    keywords: ["run symfony locally", "symfony local server", "php built-in server", "symfony docker compose"],
  },
  {
    slug: "spring-boot",
    name: "Spring Boot",
    group: "Java, .NET and Elixir",
    title: "Run a Spring Boot app locally with one click",
    metaTitle: "Run Spring Boot Locally: spring-boot:run in One Click",
    description:
      "lpm reads your pom.xml or build.gradle and writes spring-boot:run or bootRun on port 8080, through the Maven or Gradle wrapper.",
    intro:
      "lpm finds Spring Boot in your build and writes the run goal through the wrapper the repo carries, so it uses your Maven or Gradle version. Quarkus (`quarkus:dev`) and Micronaut (`mn:run`) are found the same way.",
    reads: [
      "`spring-boot` in `pom.xml`, or `org.springframework.boot` in `build.gradle`.",
      "`mvnw`, so the command is `./mvnw spring-boot:run`. With Gradle it's `./gradlew bootRun`.",
      "Spring's port, 8080.",
    ],
    copies:
      "Set `server.port=${PORT:8080}` in `application.properties` and turn on Give each copy its own ports.",
    actions: `actions:
  test: ./mvnw test
  package: ./mvnw package`,
    keywords: ["run spring boot locally", "spring-boot:run", "gradle bootRun", "quarkus dev"],
  },
  {
    slug: "dotnet",
    name: ".NET",
    group: "Java, .NET and Elixir",
    title: "Run an ASP.NET Core app locally with dotnet watch",
    metaTitle: "Run ASP.NET Core Locally: dotnet watch in One Click",
    description:
      "lpm writes dotnet watch run for your project and reads its port from launchSettings.json, so hot reload starts with a click.",
    intro:
      "lpm finds the project file, writes `dotnet watch run` for hot reload, and takes the port from the launch profile, the same place `dotnet` itself looks.",
    reads: [
      "A single `.csproj` in the folder. `Microsoft.NET.Sdk.Web` names the service `web`, otherwise `app`.",
      "The `http://` URL of a launch profile in `Properties/launchSettings.json`, here port 5154.",
    ],
    copies:
      "The launch profile pins the URL, so make `Program.cs` listen on `PORT` when it's set, then turn on Give each copy its own ports.",
    actions: `actions:
  test: dotnet test
  migrate: dotnet ef database update`,
    keywords: ["run asp.net core locally", "dotnet watch run", "launchsettings port", "dotnet hot reload"],
    problems: STACK_PROBLEMS.dotnet,
  },
  {
    slug: "phoenix",
    name: "Phoenix",
    group: "Java, .NET and Elixir",
    title: "Run a Phoenix app locally with one click",
    metaTitle: "Run Phoenix Locally: mix phx.server in One Click",
    description:
      "lpm finds Phoenix in your mix.exs and writes mix phx.server on port 4000, with live reload and a log tab you can search.",
    intro:
      "lpm reads `:phoenix` in `mix.exs` and writes `mix phx.server` on port 4000. LiveView reloads as you edit, and the server's output stays in its own tab.",
    reads: [
      "`:phoenix` in `mix.exs`.",
      "Phoenix's port, 4000.",
    ],
    copies:
      "Make `config/dev.exs` read the port with `port: String.to_integer(System.get_env(\"PORT\") || \"4000\")`, then turn on Give each copy its own ports.",
    actions: `actions:
  migrate: mix ecto.migrate
  test: mix test
  iex:
    cmd: iex -S mix
    type: terminal`,
    keywords: ["run phoenix locally", "mix phx.server", "phoenix liveview local", "elixir local development"],
  },
  {
    slug: "go",
    name: "Go",
    group: "Go and Rust",
    title: "Run a Go project locally, one service per command",
    metaTitle: "Run a Go App Locally: One Service per cmd/",
    description:
      "lpm reads go.mod and writes go run for each command under cmd/, or air when the repo has an .air.toml, so every binary gets its own tab.",
    intro:
      "A Go repo with `cmd/api` and `cmd/worker` has two programs. lpm writes a service for each, so they start together and log apart.",
    reads: [
      "`go.mod`.",
      "Each folder under `cmd/` with a `main.go`, one service each. A `main.go` at the root gives one `go run .` instead.",
      "An `.air.toml`, which switches the command to `air` for live reload.",
    ],
    copies:
      "Read the port from `os.Getenv(\"PORT\")`, add `port:` to the service, and turn on Give each copy its own ports: each copy gets its own `PORT`.",
    actions: `actions:
  test: go test ./...
  vet: go vet ./...`,
    keywords: ["run go app locally", "go run cmd", "air live reload", "go local development"],
  },
  {
    slug: "rust",
    name: "Rust",
    group: "Go and Rust",
    title: "Run a Rust project locally, binaries only",
    metaTitle: "Run a Rust Workspace Locally: cargo run per Binary",
    description:
      "lpm reads Cargo.toml and writes cargo run for each binary in the workspace, skipping library crates, so Axum or Actix servers start with a click.",
    intro:
      "In a Cargo workspace, only some crates are programs. lpm writes `cargo run -p` for each crate with a `src/main.rs` and leaves the libraries alone.",
    reads: [
      "`[workspace] members` in `Cargo.toml`.",
      "Each member with `src/main.rs`: here `server`. `core` is a library, so it's skipped.",
      "A single package with `src/main.rs` or a `[[bin]]` gets `cargo run`.",
    ],
    copies:
      "Read the port from `std::env::var(\"PORT\")`, add `port:` to the service, and turn on Give each copy its own ports.",
    actions: `actions:
  test: cargo test
  clippy: cargo clippy --all-targets`,
    keywords: ["run rust server locally", "cargo run workspace", "axum local development", "cargo run -p"],
  },
];
