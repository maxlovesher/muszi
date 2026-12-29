// No console window behind the app in release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::net::{TcpListener, TcpStream};
use std::time::Duration;

use tauri::webview::NewWindowResponse;
use tauri::window::Color;
use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};

// Spotify only accepts loopback-IP redirect addresses from desktop apps, so
// the interface is served from a fixed local port instead of Tauri's own
// scheme. The port must stay the same: it's registered with Spotify, and the
// window's storage (the crate, settings, login) belongs to this address.
const HOST: &str = "127.0.0.1";
const PORT: u16 = 17863;

fn main() {
    tauri::Builder::default()
        // Opening weXY twice brings the running window forward.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
        }))
        .setup(|app| {
            // If another program has the port, say so rather than showing
            // whatever that program happens to serve.
            if TcpListener::bind((HOST, PORT)).is_err() {
                rfd::MessageDialog::new()
                    .set_level(rfd::MessageLevel::Error)
                    .set_title("weXY")
                    .set_description(format!(
                        "weXY needs port {PORT} on this computer, but another program is using it.\n\nClose that program and open weXY again."
                    ))
                    .show();
                std::process::exit(1);
            }

            app.handle()
                .plugin(tauri_plugin_localhost::Builder::new(PORT).host(HOST).build())?;

            // The server starts on its own thread; wait until it answers.
            for _ in 0..100 {
                if TcpStream::connect((HOST, PORT)).is_ok() {
                    break;
                }
                std::thread::sleep(Duration::from_millis(20));
            }

            let url = format!("http://{HOST}:{PORT}/").parse()?;
            WebviewWindowBuilder::new(app, "main", WebviewUrl::External(url))
                .title("weXY")
                .inner_size(1280.0, 820.0)
                .min_inner_size(400.0, 600.0)
                .center()
                .background_color(Color(125, 122, 119, 255))
                // Let the page handle dropped songs and folders itself.
                .disable_drag_drop_handler()
                // Links that open a new tab go to the normal browser.
                .on_new_window(|url, _features| {
                    if url.scheme() == "https" {
                        let _ = tauri_plugin_opener::open_url(url.as_str(), None::<&str>);
                    }
                    NewWindowResponse::Deny
                })
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running weXY");
}
