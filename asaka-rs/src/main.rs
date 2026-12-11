// Di Windows: tanpa jendela konsol untuk build rilis
#![cfg_attr(all(windows, not(debug_assertions)), windows_subsystem = "windows")]

mod app;
mod flow;
mod model;
mod store;
mod theme;
mod views;

use eframe::egui;

const HELP: &str = "Asaka - todo list dan project tracker lokal (offline)

Pemakaian:
  asaka              buka aplikasi (terminal langsung bisa dipakai lagi)
  asaka -f           buka aplikasi dan tetap terikat ke terminal
  asaka --data-dir   tampilkan lokasi folder data
  asaka --version    tampilkan versi
  asaka --help       tampilkan bantuan ini

Mode portabel: buat folder 'asaka-data' di samping file program,
maka data disimpan di sana (cocok untuk flashdisk).";

fn main() -> eframe::Result {
    let mut foreground = false;
    for a in std::env::args().skip(1) {
        match a.as_str() {
            "-h" | "--help" => {
                println!("{HELP}");
                return Ok(());
            }
            "-V" | "--version" => {
                println!("asaka {}", env!("CARGO_PKG_VERSION"));
                return Ok(());
            }
            "--data-dir" => {
                println!("{}", store::data_dir().display());
                return Ok(());
            }
            "-f" | "--foreground" => foreground = true,
            other => {
                eprintln!("asaka: opsi tidak dikenal '{other}'. Coba 'asaka --help'.");
                std::process::exit(2);
            }
        }
    }

    #[cfg(unix)]
    if !foreground && std::env::var_os("ASAKA_DETACHED").is_none() && detach() {
        return Ok(());
    }
    let _ = foreground;

    // Satu instance saja, supaya dua jendela tidak saling menimpa data
    let dir = store::data_dir();
    let _ = std::fs::create_dir_all(&dir);
    let lock = std::fs::OpenOptions::new().create(true).truncate(false).write(true).open(dir.join(".lock"));
    if let Ok(f) = &lock
        && f.try_lock().is_err()
    {
        let _ = rfd::MessageDialog::new()
            .set_level(rfd::MessageLevel::Info)
            .set_title("Asaka")
            .set_description("Asaka sudah terbuka di jendela lain.")
            .set_buttons(rfd::MessageButtons::Ok)
            .show();
        return Ok(());
    }

    let options = eframe::NativeOptions {
        viewport: egui::ViewportBuilder::default()
            .with_title("Asaka")
            .with_app_id("asaka")
            .with_inner_size([1240.0, 780.0])
            .with_min_inner_size([760.0, 480.0])
            .with_icon(theme::app_icon()),
        ..Default::default()
    };
    let result = eframe::run_native("Asaka", options, Box::new(|cc| Ok(Box::new(app::AsakaApp::new(cc)))));
    drop(lock);
    result
}

/// Jika dijalankan dari terminal, jalankan ulang diri sendiri di latar
/// belakang lalu keluar, sehingga prompt langsung kembali.
#[cfg(unix)]
fn detach() -> bool {
    use std::io::IsTerminal;
    use std::os::unix::process::CommandExt;
    if !std::io::stdin().is_terminal() && !std::io::stdout().is_terminal() {
        return false;
    }
    let Ok(exe) = std::env::current_exe() else { return false };
    std::process::Command::new(exe)
        .args(std::env::args_os().skip(1))
        .env("ASAKA_DETACHED", "1")
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .process_group(0)
        .spawn()
        .is_ok()
}
