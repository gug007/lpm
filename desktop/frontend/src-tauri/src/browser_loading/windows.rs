//! WebView2's navigation events. A page that failed or was stopped completes
//! too, and so does one that another took the place of, after that one started.
use crate::rt::Webview;
use tauri::Manager;
use webview2_com::{NavigationCompletedEventHandler, NavigationStartingEventHandler};

use super::update;

pub(super) fn watch(page: &Webview) {
    let app = page.app_handle().clone();
    let id = page.label().to_string();
    let _ = page.with_webview(move |pv| unsafe {
        let Ok(core) = pv.controller().CoreWebView2() else {
            return;
        };
        let (app_started, id_started) = (app.clone(), id.clone());
        let started = NavigationStartingEventHandler::create(Box::new(move |_, args| {
            let mut page = 0;
            if let Some(args) = args {
                args.NavigationId(&mut page)?;
            }
            update(&app_started, &id_started, |tab| tab.page_started(page));
            Ok(())
        }));
        let (app_ended, id_ended) = (app.clone(), id.clone());
        let ended = NavigationCompletedEventHandler::create(Box::new(move |_, args| {
            let mut page = 0;
            if let Some(args) = args {
                args.NavigationId(&mut page)?;
            }
            update(&app_ended, &id_ended, |tab| tab.page_ended(Some(page)));
            Ok(())
        }));
        let _ = core.add_NavigationStarting(&started, &mut 0);
        if core.add_NavigationCompleted(&ended, &mut 0).is_ok() {
            // The first page may have started before anyone listened.
            update(&app, &id, |tab| {
                if !tab.heard {
                    tab.loading = true;
                    tab.heard = true;
                }
            });
        }
    });
}
