//! Ruby apps read off the Gemfile: Rails (with a Sidekiq worker beside it),
//! Hanami, Jekyll sites, and any other Rack app with a `config.ru`.

use super::{has, read, Candidate};
use std::path::Path;

pub(crate) fn scan(dir: &Path) -> Vec<Candidate> {
    let Some(gemfile) = read(dir, "Gemfile") else {
        return vec![];
    };
    let gem = |name: &str| gem_listed(&gemfile, name);
    if gem("rails") && has(dir, "bin/rails") {
        let cmd = if has(dir, "bin/dev") {
            "bin/dev"
        } else {
            "bin/rails server"
        };
        let mut out = vec![Candidate::new("web", cmd, "rails").or_port(Some(3000))];
        if gem("sidekiq") {
            out.push(Candidate::new("worker", "bundle exec sidekiq", "rails"));
        }
        return out;
    }
    let found = if gem("hanami") {
        Candidate::new("web", "bundle exec hanami dev", "hanami")
    } else if gem("jekyll") {
        Candidate::new("web", "bundle exec jekyll serve --livereload", "jekyll")
    } else if has(dir, "config.ru") {
        Candidate::new("web", "bundle exec rackup", "rack")
    } else {
        return vec![];
    };
    vec![found]
}

fn gem_listed(gemfile: &str, gem: &str) -> bool {
    let (single, double) = (format!("'{gem}'"), format!("\"{gem}\""));
    gemfile.lines().any(|line| {
        let line = line.trim();
        line.starts_with("gem ") && (line.contains(&single) || line.contains(&double))
    })
}
