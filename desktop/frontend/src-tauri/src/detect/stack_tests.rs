use super::*;

fn found(files: &[(&str, &str)]) -> Vec<(String, String, Option<u16>)> {
    let tmp = tempfile::tempdir().unwrap();
    for (rel, contents) in files {
        write(tmp.path(), rel, contents);
    }
    detect_services(tmp.path())
        .into_iter()
        .map(|s| (s.name, s.cmd, s.port))
        .collect()
}

fn one(name: &str, cmd: &str, port: Option<u16>) -> Vec<(String, String, Option<u16>)> {
    vec![(name.into(), cmd.into(), port)]
}

#[test]
fn rails_brings_its_sidekiq_worker() {
    assert_eq!(
        found(&[
            ("Gemfile", "gem \"rails\", \"~> 8.0\"\ngem \"sidekiq\"\n"),
            ("bin/rails", ""),
        ]),
        vec![
            ("web".into(), "bin/rails server".into(), Some(3000)),
            ("worker".into(), "bundle exec sidekiq".into(), None),
        ]
    );
}

#[test]
fn other_ruby_apps_run_their_own_server() {
    assert_eq!(
        found(&[("Gemfile", "gem 'hanami', '~> 2.2'\n")]),
        one("web", "bundle exec hanami dev", Some(2300))
    );
    assert_eq!(
        found(&[("Gemfile", "gem \"jekyll\"\n"), ("_config.yml", "")]),
        one("web", "bundle exec jekyll serve --livereload", Some(4000))
    );
    assert_eq!(
        found(&[("Gemfile", "gem \"sinatra\"\n"), ("config.ru", "run App")]),
        one("web", "bundle exec rackup", Some(9292))
    );
    assert!(found(&[("Gemfile", "gem \"rspec\"\n")]).is_empty());
}

#[test]
fn a_procfile_line_knows_its_framework_port() {
    assert_eq!(
        found(&[(
            "Procfile.dev",
            "web: bin/rails server\napi: python manage.py runserver\nworker: bundle exec sidekiq\n"
        )]),
        vec![
            ("web".into(), "bin/rails server".into(), Some(3000)),
            (
                "api".into(),
                "python manage.py runserver".into(),
                Some(8000)
            ),
            ("worker".into(), "bundle exec sidekiq".into(), None),
        ]
    );
}

#[test]
fn symfony_and_plain_php_use_the_built_in_server() {
    assert_eq!(
        found(&[
            ("composer.json", "{}"),
            ("bin/console", ""),
            ("public/index.php", ""),
        ]),
        one("web", "php -S localhost:8000 -t public", Some(8000))
    );
    assert!(found(&[("composer.json", "{}")]).is_empty());
}

#[test]
fn laravel_with_vite_names_each_server_for_what_it_is() {
    assert_eq!(
        found(&[
            ("artisan", ""),
            (
                "package.json",
                r#"{"scripts":{"dev":"vite"},"devDependencies":{"vite":"7","laravel-vite-plugin":"2"}}"#
            ),
        ]),
        vec![
            ("vite".into(), "npm run dev".into(), Some(5173)),
            ("web".into(), "php artisan serve".into(), Some(8000)),
        ]
    );
}

#[test]
fn django_with_celery_gets_a_worker() {
    let manage = "os.environ.setdefault(\"DJANGO_SETTINGS_MODULE\", \"shop.settings\")\n";
    assert_eq!(
        found(&[
            ("manage.py", manage),
            ("shop/celery.py", ""),
            ("requirements.txt", "Django\ncelery[redis]\n"),
        ]),
        vec![
            (
                "web".into(),
                "python3 manage.py runserver".into(),
                Some(8000)
            ),
            (
                "worker".into(),
                "celery -A shop worker -l info".into(),
                None
            ),
        ]
    );
    let manage = "os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings.local')\n";
    let workers = found(&[
        ("manage.py", manage),
        ("config/celery_app.py", ""),
        ("requirements.txt", "celery\n"),
        ("uv.lock", ""),
    ]);
    assert_eq!(
        workers[1].1,
        "uv run celery -A config.celery_app worker -l info"
    );
    assert_eq!(
        found(&[("manage.py", manage), ("requirements.txt", "celery\n")]).len(),
        1
    );
}

#[test]
fn python_apps_and_docs_get_their_dev_servers() {
    assert_eq!(
        found(&[
            ("requirements.txt", "streamlit\n"),
            ("streamlit_app.py", "")
        ]),
        one("web", "streamlit run streamlit_app.py", Some(8501))
    );
    assert_eq!(
        found(&[
            ("requirements.txt", "gradio\n"),
            ("app.py", ""),
            ("uv.lock", "")
        ]),
        one("web", "uv run python app.py", Some(7860))
    );
    assert_eq!(
        found(&[("mkdocs.yml", "site_name: Docs\n"), ("poetry.lock", "")]),
        one("docs", "poetry run mkdocs serve", Some(8000))
    );
}

#[test]
fn quarkus_and_micronaut_run_through_their_build() {
    assert_eq!(
        found(&[
            ("pom.xml", "<groupId>io.quarkus.platform</groupId>"),
            ("mvnw", ""),
        ]),
        one("web", "./mvnw quarkus:dev", Some(8080))
    );
    assert_eq!(
        found(&[
            (
                "build.gradle.kts",
                "plugins { id(\"io.micronaut.application\") }"
            ),
            ("gradlew", ""),
        ]),
        one("web", "./gradlew run", Some(8080))
    );
}

#[test]
fn an_aspnet_project_is_web_on_its_launch_port() {
    let settings = r#"{"profiles":{
        "IIS Express":{"commandName":"IISExpress"},
        "https":{"commandName":"Project","applicationUrl":"https://localhost:7154;http://localhost:5154"}
    }}"#;
    assert_eq!(
        found(&[
            ("Shop.csproj", "<Project Sdk=\"Microsoft.NET.Sdk.Web\" />"),
            ("Properties/launchSettings.json", settings),
        ]),
        one("web", "dotnet watch run", Some(5154))
    );
    assert!(found(&[("A.csproj", ""), ("B.csproj", "")]).is_empty());
}

#[test]
fn vapor_flutter_and_hugo_are_recognised() {
    assert_eq!(
        found(&[(
            "Package.swift",
            ".package(url: \"https://github.com/vapor/vapor.git\", from: \"4.0.0\")"
        )]),
        one("web", "swift run", Some(8080))
    );
    assert_eq!(
        found(&[(
            "pubspec.yaml",
            "dependencies:\n  flutter:\n    sdk: flutter\n"
        )]),
        one("app", "flutter run", None)
    );
    assert_eq!(
        found(&[("hugo.toml", "baseURL = '/'\n")]),
        one("web", "hugo server -D", Some(1313))
    );
    assert_eq!(
        found(&[("config.toml", ""), ("archetypes/default.md", "")]),
        one("web", "hugo server -D", Some(1313))
    );
    assert!(found(&[("config.toml", "")]).is_empty());
}

#[test]
fn node_frameworks_beyond_the_web_are_named_for_what_they_are() {
    assert_eq!(
        found(&[(
            "package.json",
            r#"{"scripts":{"start":"expo start"},"dependencies":{"expo":"54","react-native":"0.81","react-dom":"19"}}"#
        )]),
        one("app", "npm start", Some(8081))
    );
    assert_eq!(
        found(&[
            (
                "package.json",
                r#"{"scripts":{"dev":"vite","tauri":"tauri"},"devDependencies":{"@tauri-apps/cli":"2","vite":"7"}}"#
            ),
            ("pnpm-lock.yaml", ""),
        ]),
        one("app", "pnpm tauri dev", None)
    );
    assert_eq!(
        found(&[(
            "package.json",
            r#"{"scripts":{"start":"nest start","start:dev":"nest start --watch"},"dependencies":{"@nestjs/core":"11"}}"#
        )]),
        one("api", "npm run start:dev", Some(3000))
    );
    assert_eq!(
        found(&[(
            "package.json",
            r#"{"scripts":{"develop":"strapi develop","start":"strapi start"},"dependencies":{"@strapi/strapi":"5"}}"#
        )]),
        one("api", "npm run develop", Some(1337))
    );
    assert_eq!(
        found(&[(
            "package.json",
            r#"{"scripts":{"dev":"react-router dev"},"devDependencies":{"@react-router/dev":"7","vite":"7"}}"#
        )]),
        one("web", "npm run dev", Some(5173))
    );
}
