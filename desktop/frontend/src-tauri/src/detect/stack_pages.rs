//! lpm.cx/stacks shows, for a typical project of each stack, the files lpm
//! reads and the config it writes. This builds each of those projects, runs
//! detection on it, and checks the result against the website's copy, so the
//! pages can't drift from what the app does. After changing detection, rewrite
//! the website's copy with:
//!
//!   UPDATE_STACKS=1 cargo test detect::stack_pages

use super::{detect_services, write};
use serde_json::json;
use std::collections::BTreeMap;

const OUT: &str = concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../../website/lib/stacks-detected.json"
);

type Files = &'static [(&'static str, &'static str)];

const COMPOSE: &str = "services:\n  db:\n    image: postgres:17\n  redis:\n    image: redis:8\n";

const STACKS: &[(&str, &str, Files)] = &[
    ("nextjs", "shop", &[
        ("package.json", r#"{"packageManager":"pnpm@10.0.0","scripts":{"dev":"next dev --turbopack","build":"next build","start":"next start"},"dependencies":{"next":"16","react":"19","react-dom":"19"}}"#),
        ("pnpm-lock.yaml", ""),
        ("next.config.ts", ""),
        ("app/page.tsx", ""),
    ]),
    ("vite", "dashboard", &[
        ("package.json", r#"{"scripts":{"dev":"vite","build":"vite build"},"dependencies":{"react":"19","react-dom":"19"},"devDependencies":{"vite":"7","@vitejs/plugin-react":"5"}}"#),
        ("package-lock.json", "{}"),
        ("vite.config.ts", ""),
        ("index.html", ""),
        ("src/main.tsx", ""),
    ]),
    ("nuxt", "store", &[
        ("package.json", r#"{"scripts":{"dev":"nuxt dev","build":"nuxt build"},"dependencies":{"nuxt":"4","vue":"3"}}"#),
        ("bun.lock", ""),
        ("nuxt.config.ts", ""),
        ("app/app.vue", ""),
    ]),
    ("sveltekit", "blog", &[
        ("package.json", r#"{"scripts":{"dev":"vite dev","build":"vite build"},"devDependencies":{"@sveltejs/kit":"2","svelte":"5","vite":"7"}}"#),
        ("pnpm-lock.yaml", ""),
        ("svelte.config.js", ""),
        ("src/routes/+page.svelte", ""),
    ]),
    ("astro", "site", &[
        ("package.json", r#"{"scripts":{"dev":"astro dev","build":"astro build"},"dependencies":{"astro":"5"}}"#),
        ("package-lock.json", "{}"),
        ("astro.config.mjs", ""),
        ("src/pages/index.astro", ""),
    ]),
    ("angular", "admin", &[
        ("package.json", r#"{"scripts":{"ng":"ng","start":"ng serve","build":"ng build"},"dependencies":{"@angular/core":"21"},"devDependencies":{"@angular/cli":"21"}}"#),
        ("package-lock.json", "{}"),
        ("angular.json", "{}"),
        ("src/main.ts", ""),
    ]),
    ("react-router", "notes", &[
        ("package.json", r#"{"scripts":{"dev":"react-router dev","build":"react-router build"},"dependencies":{"react-router":"7"},"devDependencies":{"@react-router/dev":"7","vite":"7"}}"#),
        ("package-lock.json", "{}"),
        ("react-router.config.ts", ""),
        ("app/root.tsx", ""),
    ]),
    ("express", "api", &[
        ("package.json", r#"{"scripts":{"dev":"node --watch src/index.js","start":"node src/index.js"},"dependencies":{"express":"5"}}"#),
        ("package-lock.json", "{}"),
        ("src/index.js", ""),
    ]),
    ("nestjs", "orders", &[
        ("package.json", r#"{"scripts":{"build":"nest build","start":"nest start","start:dev":"nest start --watch"},"dependencies":{"@nestjs/core":"11","@nestjs/common":"11"}}"#),
        ("package-lock.json", "{}"),
        ("nest-cli.json", "{}"),
        ("src/main.ts", ""),
    ]),
    ("turborepo", "acme", &[
        ("package.json", r#"{"private":true,"packageManager":"pnpm@10.0.0","scripts":{"dev":"turbo dev","build":"turbo build"},"devDependencies":{"turbo":"2"}}"#),
        ("pnpm-workspace.yaml", "packages:\n  - apps/*\n  - packages/*\n"),
        ("pnpm-lock.yaml", ""),
        ("turbo.json", "{}"),
        ("apps/web/package.json", r#"{"name":"web","scripts":{"dev":"next dev --port 3000"},"dependencies":{"next":"16"}}"#),
        ("apps/docs/package.json", r#"{"name":"docs","scripts":{"dev":"next dev --port 3001"},"dependencies":{"next":"16"}}"#),
        ("apps/api/package.json", r#"{"name":"api","scripts":{"dev":"tsx watch src/index.ts"},"dependencies":{"hono":"4"}}"#),
        ("packages/ui/package.json", r#"{"name":"@acme/ui","scripts":{"lint":"eslint ."}}"#),
    ]),
    ("tauri", "notes-app", &[
        ("package.json", r#"{"scripts":{"dev":"vite","build":"vite build","tauri":"tauri"},"dependencies":{"@tauri-apps/api":"2"},"devDependencies":{"@tauri-apps/cli":"2","vite":"7"}}"#),
        ("package-lock.json", "{}"),
        ("src-tauri/Cargo.toml", "[package]\nname = \"notes-app\"\n"),
        ("src-tauri/tauri.conf.json", "{}"),
        ("src/main.ts", ""),
    ]),
    ("expo", "mobile", &[
        ("package.json", r#"{"scripts":{"start":"expo start","android":"expo start --android","ios":"expo start --ios"},"dependencies":{"expo":"54","react":"19","react-native":"0.81"}}"#),
        ("package-lock.json", "{}"),
        ("app.json", "{}"),
        ("app/index.tsx", ""),
    ]),
    ("django", "shop", &[
        ("manage.py", "os.environ.setdefault(\"DJANGO_SETTINGS_MODULE\", \"shop.settings\")\n"),
        ("pyproject.toml", "[project]\ndependencies = [\"django>=5.2\", \"celery[redis]\", \"psycopg\"]\n"),
        ("uv.lock", ""),
        ("shop/settings.py", ""),
        ("shop/celery.py", ""),
        ("compose.yml", COMPOSE),
    ]),
    ("fastapi", "inventory", &[
        ("pyproject.toml", "[project]\ndependencies = [\"fastapi\", \"uvicorn[standard]\", \"sqlmodel\"]\n"),
        ("uv.lock", ""),
        ("app/main.py", ""),
    ]),
    ("flask", "wiki", &[
        ("pyproject.toml", "[tool.poetry.dependencies]\nflask = \"^3.1\"\n"),
        ("poetry.lock", ""),
        ("app.py", ""),
    ]),
    ("streamlit", "metrics", &[
        ("requirements.txt", "streamlit\npandas\n"),
        ("streamlit_app.py", ""),
    ]),
    ("rails", "shop", &[
        ("Gemfile", "gem \"rails\", \"~> 8.1\"\ngem \"sidekiq\"\ngem \"tailwindcss-rails\"\n"),
        ("Gemfile.lock", ""),
        ("bin/rails", ""),
        ("bin/dev", ""),
        ("Procfile.dev", "web: bin/rails server\ncss: bin/rails tailwindcss:watch\nworker: bundle exec sidekiq\n"),
        ("compose.yml", COMPOSE),
    ]),
    ("laravel", "crm", &[
        ("artisan", ""),
        ("composer.json", "{}"),
        ("package.json", r#"{"scripts":{"dev":"vite","build":"vite build"},"devDependencies":{"vite":"7","laravel-vite-plugin":"2"}}"#),
        ("package-lock.json", "{}"),
        ("routes/web.php", ""),
    ]),
    ("symfony", "billing", &[
        ("composer.json", r#"{"require":{"symfony/framework-bundle":"7.3.*"}}"#),
        ("bin/console", ""),
        ("public/index.php", ""),
        ("compose.yaml", COMPOSE),
    ]),
    ("phoenix", "chat", &[
        ("mix.exs", "defp deps do\n  [{:phoenix, \"~> 1.8\"}, {:phoenix_live_view, \"~> 1.1\"}]\nend\n"),
        ("mix.lock", ""),
        ("lib/chat_web/endpoint.ex", ""),
    ]),
    ("spring-boot", "payments", &[
        ("pom.xml", "<parent><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-parent</artifactId></parent>"),
        ("mvnw", ""),
        ("src/main/java/com/acme/PaymentsApplication.java", ""),
    ]),
    ("dotnet", "Shop", &[
        ("Shop.csproj", "<Project Sdk=\"Microsoft.NET.Sdk.Web\" />"),
        ("Program.cs", ""),
        ("Properties/launchSettings.json", r#"{"profiles":{"http":{"commandName":"Project","applicationUrl":"http://localhost:5154"}}}"#),
    ]),
    ("go", "tracker", &[
        ("go.mod", "module github.com/acme/tracker\n"),
        ("cmd/api/main.go", ""),
        ("cmd/worker/main.go", ""),
        ("internal/store/store.go", ""),
    ]),
    ("rust", "relay", &[
        ("Cargo.toml", "[workspace]\nmembers = [\"crates/*\"]\n"),
        ("crates/server/Cargo.toml", "[package]\nname = \"server\"\n"),
        ("crates/server/src/main.rs", ""),
        ("crates/core/Cargo.toml", "[package]\nname = \"core\"\n"),
        ("crates/core/src/lib.rs", ""),
    ]),
    ("hugo", "docs", &[
        ("hugo.toml", "baseURL = 'https://example.org/'\n"),
        ("content/_index.md", ""),
        ("layouts/index.html", ""),
    ]),
    ("flutter", "field_app", &[
        ("pubspec.yaml", "name: field_app\ndependencies:\n  flutter:\n    sdk: flutter\n"),
        ("lib/main.dart", ""),
    ]),
    ("docker-compose", "platform", &[
        ("compose.yml", COMPOSE),
    ]),
];

fn generate() -> String {
    let mut pages = BTreeMap::new();
    for (slug, project, files) in STACKS {
        let tmp = tempfile::tempdir().unwrap();
        for (rel, contents) in *files {
            write(tmp.path(), rel, contents);
        }
        let found = detect_services(tmp.path());
        assert!(!found.is_empty(), "{slug}: nothing detected");
        let mut config = serde_norway::Mapping::new();
        let services = crate::projects_crud::detected_services_yaml(&found);
        let root = format!("~/Projects/{project}");
        crate::projects_crud::adopted_project(&mut config, project, &root, Some(services));
        let paths: Vec<&str> = files.iter().map(|(rel, _)| *rel).collect();
        let services: Vec<_> = found
            .iter()
            .map(|s| json!({ "name": s.name, "cmd": s.cmd, "port": s.port }))
            .collect();
        pages.insert(
            *slug,
            json!({
                "project": project,
                "files": paths,
                "services": services,
                "yaml": serde_norway::to_string(&serde_norway::Value::Mapping(config)).unwrap(),
            }),
        );
    }
    serde_json::to_string_pretty(&pages).unwrap() + "\n"
}

#[test]
fn the_website_shows_what_detection_writes() {
    let fresh = generate();
    if std::env::var_os("UPDATE_STACKS").is_some() {
        std::fs::write(OUT, &fresh).unwrap();
        return;
    }
    let published = std::fs::read_to_string(OUT).unwrap_or_default();
    assert!(
        published == fresh,
        "website/lib/stacks-detected.json is out of date: run UPDATE_STACKS=1 cargo test detect::stack_pages"
    );
}
