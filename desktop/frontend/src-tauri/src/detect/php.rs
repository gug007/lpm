//! PHP apps: Laravel through artisan, and Symfony or any other Composer app
//! with a `public/index.php` through PHP's built-in server.

use super::{has, Candidate};
use std::path::Path;

pub(crate) fn scan(dir: &Path) -> Option<Candidate> {
    if has(dir, "artisan") {
        return Some(Candidate::new("web", "php artisan serve", "laravel"));
    }
    if !has(dir, "composer.json") || !has(dir, "public/index.php") {
        return None;
    }
    let stack = if has(dir, "bin/console") {
        "symfony"
    } else {
        "php"
    };
    Some(Candidate::new(
        "web",
        "php -S localhost:8000 -t public",
        stack,
    ))
}
