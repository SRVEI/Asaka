use std::time::{Duration, Instant};

use eframe::egui::{self, Align, Key, Layout, Modifiers, RichText, Stroke};

use crate::model::{self, Priority, Project, State, Status, Task};
use crate::store::Store;
use crate::theme;
use crate::views;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum View {
    Today,
    Summary,
    Table,
    Board,
    Flow,
}

impl View {
    pub const ALL: [View; 5] = [View::Today, View::Summary, View::Table, View::Board, View::Flow];

    pub fn label(self) -> &'static str {
        match self {
            View::Today => "Hari Ini",
            View::Summary => "Ringkasan",
            View::Table => "Tabel",
            View::Board => "Papan",
            View::Flow => "Flowchart",
        }
    }
}

/// Semua perubahan dari UI dikumpulkan sebagai aksi lalu diterapkan setelah
/// frame digambar, supaya tidak ada konflik pinjaman antara data dan UI.
#[derive(Clone)]
pub enum Action {
    Open(String),
    Close,
    Update(Task),
    SetStatus(String, Status),
    AddDep { task: String, dep: String },
    RemoveDep { task: String, dep: String },
    NewTask(Option<Status>),
    QuickAdd(String),
    Delete(String),
    Duplicate(String),
    SetView(View),
    SetScope(Option<String>),
    Undo,
    Redo,
    ToggleTheme,
    Palette,
    ExportJson,
    ExportCsv,
    Import,
    OpenDataFolder,
    AskClearDone,
    AskDeleteProject(String),
    AskReset,
    NewProject,
}

struct Toast {
    text: String,
    until: Instant,
    undo: bool,
}

enum Confirm {
    DeleteProject(String),
    ClearDone,
    Reset,
}

/// Buffer teks panel edit yang tidak bisa diturunkan langsung dari data
/// (misalnya label yang sedang diketik dengan koma di akhir).
#[derive(Default)]
pub struct EditBuf {
    pub id: String,
    pub tags: String,
    pub due: String,
    pub new_sub: String,
}

#[derive(Default)]
struct Palette {
    open: bool,
    query: String,
    sel: usize,
    focus: bool,
}

pub struct AsakaApp {
    store: Store,
    view: View,
    scope: Option<String>,
    query: String,
    hide_done: bool,
    prio: Option<Priority>,
    open_task: Option<String>,
    edit: EditBuf,
    quick: String,
    focus_search: bool,
    focus_quick: bool,
    focus_title: bool,
    dark: bool,
    palette: Palette,
    toasts: Vec<Toast>,
    confirm: Option<Confirm>,
    renaming: Option<(String, String, String)>,
    store_update_project_later: Option<Project>,
    pub views: views::ViewState,
    save_error: Option<String>,
}

impl AsakaApp {
    pub fn new(cc: &eframe::CreationContext<'_>) -> Self {
        let store = Store::open();
        let dark = settings_dark(&store);
        theme::apply(&cc.egui_ctx, dark);
        let mut app = AsakaApp {
            view: View::Today,
            scope: None,
            query: String::new(),
            hide_done: false,
            prio: None,
            open_task: None,
            edit: EditBuf::default(),
            quick: String::new(),
            focus_search: false,
            focus_quick: false,
            focus_title: false,
            dark,
            palette: Palette::default(),
            toasts: Vec::new(),
            confirm: None,
            renaming: None,
            store_update_project_later: None,
            views: views::ViewState::default(),
            save_error: None,
            store,
        };
        if let Some(note) = app.store.load_note.take() {
            app.toast_long(note);
        }
        app
    }

    fn toast(&mut self, text: impl Into<String>) {
        self.toasts.push(Toast { text: text.into(), until: Instant::now() + Duration::from_secs(4), undo: false });
    }

    fn toast_undo(&mut self, text: impl Into<String>) {
        self.toasts.push(Toast { text: text.into(), until: Instant::now() + Duration::from_secs(6), undo: true });
    }

    fn toast_long(&mut self, text: impl Into<String>) {
        self.toasts.push(Toast { text: text.into(), until: Instant::now() + Duration::from_secs(12), undo: false });
    }

    fn default_project(&self) -> Option<String> {
        self.scope.clone().or_else(|| self.store.state.projects.first().map(|p| p.id.clone()))
    }

    fn visible<'a>(&self, state: &'a State) -> Vec<&'a Task> {
        let q = self.query.trim().to_lowercase();
        let words: Vec<&str> = q.split_whitespace().collect();
        state
            .tasks
            .iter()
            .filter(|t| self.scope.as_ref().is_none_or(|s| &t.project_id == s))
            .filter(|t| !(self.hide_done && t.is_done()))
            .filter(|t| self.prio.is_none_or(|p| t.priority == p))
            .filter(|t| {
                words.is_empty() || {
                    let hay = format!("{} {} {}", t.title, t.tags.join(" "), t.notes).to_lowercase();
                    words.iter().all(|w| hay.contains(w))
                }
            })
            .collect()
    }

    // ----- menerapkan aksi -------------------------------------------------

    fn apply(&mut self, ctx: &egui::Context, action: Action) {
        match action {
            Action::Open(id) => {
                self.open_task = Some(id);
            }
            Action::Close => self.open_task = None,
            Action::Update(t) => {
                if let Some(next) = self.store.update_task(t) {
                    self.toast(format!("Tugas berulang dibuat: {next}"));
                }
            }
            Action::SetStatus(id, s) => {
                if let Some(next) = self.store.set_status(&id, s) {
                    self.toast(format!("Tugas berulang dibuat: {next}"));
                }
            }
            Action::AddDep { task, dep } => match self.store.add_dep(&task, &dep) {
                Ok(()) => self.toast("Dependensi ditambahkan"),
                Err(e) => self.toast(e),
            },
            Action::RemoveDep { task, dep } => {
                self.store.remove_dep(&task, &dep);
                self.toast_undo("Dependensi dihapus");
            }
            Action::NewTask(status) => {
                let Some(pid) = self.default_project() else {
                    self.toast("Buat proyek dulu");
                    return;
                };
                let mut t = Task::new(&pid, "Tugas baru");
                if let Some(s) = status {
                    t.status = s;
                }
                if self.view == View::Today {
                    t.due = Some(model::fmt_date(model::today()));
                }
                let id = self.store.add_task(t);
                self.open_task = Some(id);
                self.focus_title = true;
            }
            Action::QuickAdd(text) => {
                let q = model::parse_quick_add(&text);
                if q.title.is_empty() {
                    self.toast("Judul tugas masih kosong");
                    return;
                }
                let Some(pid) = self.default_project() else {
                    self.toast("Buat proyek dulu");
                    return;
                };
                let mut t = Task::new(&pid, &q.title);
                t.tags = q.tags;
                if let Some(p) = q.priority {
                    t.priority = p;
                }
                t.due = q.due.map(model::fmt_date).or_else(|| (self.view == View::Today).then(|| model::fmt_date(model::today())));
                let title = t.title.clone();
                self.store.add_task(t);
                self.quick.clear();
                self.toast_undo(format!("Ditambahkan: {title}"));
            }
            Action::Delete(id) => {
                let title = self.store.state.task(&id).map(|t| t.title.clone()).unwrap_or_default();
                self.store.remove_task(&id);
                if self.open_task.as_deref() == Some(&id) {
                    self.open_task = None;
                }
                self.toast_undo(format!("\"{title}\" dihapus"));
            }
            Action::Duplicate(id) => {
                if let Some(new) = self.store.duplicate_task(&id) {
                    self.open_task = Some(new);
                    self.toast_undo("Tugas diduplikat");
                }
            }
            Action::SetView(v) => self.view = v,
            Action::SetScope(s) => self.scope = s,
            Action::Undo => {
                if self.store.undo() {
                    self.toast("Perubahan diurungkan");
                } else {
                    self.toast("Belum ada yang bisa diurungkan");
                }
            }
            Action::Redo => {
                if self.store.redo() {
                    self.toast("Perubahan diulang");
                } else {
                    self.toast("Belum ada yang bisa diulang");
                }
            }
            Action::ToggleTheme => {
                self.dark = !self.dark;
                theme::apply(ctx, self.dark);
                save_settings(&self.store, self.dark);
            }
            Action::Palette => {
                self.palette = Palette { open: true, focus: true, ..Default::default() };
            }
            Action::ExportJson => self.export_json(),
            Action::ExportCsv => self.export_csv(),
            Action::Import => self.import(),
            Action::OpenDataFolder => {
                if let Some(dir) = self.store.data_file.parent() {
                    let _ = std::fs::create_dir_all(dir);
                    open_path(dir);
                }
            }
            Action::AskClearDone => self.confirm = Some(Confirm::ClearDone),
            Action::AskDeleteProject(id) => self.confirm = Some(Confirm::DeleteProject(id)),
            Action::AskReset => self.confirm = Some(Confirm::Reset),
            Action::NewProject => {
                let id = self.store.add_project("Proyek baru", "📁");
                self.scope = Some(id.clone());
                self.renaming = Some((id, "Proyek baru".into(), "📁".into()));
            }
        }
    }

    fn export_json(&mut self) {
        let name = format!("asaka-{}.json", model::fmt_date(model::today()));
        let Some(path) = rfd::FileDialog::new().set_file_name(&name).add_filter("JSON", &["json"]).save_file() else { return };
        let res = serde_json::to_string_pretty(&self.store.state).map_err(|e| e.to_string()).and_then(|j| std::fs::write(&path, j).map_err(|e| e.to_string()));
        match res {
            Ok(()) => self.toast(format!("Diekspor ke {}", path.display())),
            Err(e) => self.toast_long(format!("Gagal mengekspor: {e}")),
        }
    }

    fn export_csv(&mut self) {
        let name = format!("asaka-{}.csv", model::fmt_date(model::today()));
        let Some(path) = rfd::FileDialog::new().set_file_name(&name).add_filter("CSV", &["csv"]).save_file() else { return };
        let s = &self.store.state;
        let esc = |v: &str| format!("\"{}\"", v.replace('"', "\"\""));
        let mut out = String::from("\u{feff}Proyek,Tugas,Status,Prioritas,Tenggat,Label,Sub-tugas,Bergantung pada,Catatan\n");
        for t in &s.tasks {
            let project = s.project(&t.project_id).map(|p| p.name.as_str()).unwrap_or("");
            let deps: Vec<&str> = t.deps.iter().filter_map(|d| s.task(d)).map(|d| d.title.as_str()).collect();
            let subs = t.subtask_progress().map(|(a, b)| format!("{a}/{b}")).unwrap_or_default();
            let row = [
                esc(project),
                esc(&t.title),
                esc(t.status.label()),
                esc(t.priority.label()),
                esc(t.due.as_deref().unwrap_or("")),
                esc(&t.tags.join(", ")),
                esc(&subs),
                esc(&deps.join("; ")),
                esc(&t.notes),
            ];
            out.push_str(&row.join(","));
            out.push('\n');
        }
        match std::fs::write(&path, out) {
            Ok(()) => self.toast(format!("Diekspor ke {}", path.display())),
            Err(e) => self.toast_long(format!("Gagal mengekspor: {e}")),
        }
    }

    fn import(&mut self) {
        let Some(path) = rfd::FileDialog::new().add_filter("JSON", &["json"]).pick_file() else { return };
        let parsed = std::fs::read_to_string(&path).map_err(|e| e.to_string()).and_then(|raw| serde_json::from_str::<State>(&raw).map_err(|e| e.to_string()));
        match parsed {
            Ok(state) => {
                let (p, t) = (state.projects.len(), state.tasks.len());
                self.store.replace_all(state);
                self.scope = None;
                self.open_task = None;
                self.toast_undo(format!("Diimpor: {p} proyek, {t} tugas"));
            }
            Err(e) => self.toast_long(format!("File tidak bisa diimpor: {e}")),
        }
    }

    // ----- keyboard --------------------------------------------------------

    fn shortcuts(&mut self, ctx: &egui::Context, actions: &mut Vec<Action>) {
        if self.palette.open || self.confirm.is_some() {
            return;
        }
        let typing = ctx.egui_wants_keyboard_input();
        ctx.input_mut(|i| {
            if i.consume_key(Modifiers::COMMAND, Key::K) {
                actions.push(Action::Palette);
            }
            if typing {
                return;
            }
            if i.consume_key(Modifiers::COMMAND | Modifiers::SHIFT, Key::Z) || i.consume_key(Modifiers::COMMAND, Key::Y) {
                actions.push(Action::Redo);
            } else if i.consume_key(Modifiers::COMMAND, Key::Z) {
                actions.push(Action::Undo);
            }
            if i.modifiers.any() {
                return;
            }
            if i.consume_key(Modifiers::NONE, Key::N) {
                actions.push(Action::NewTask(None));
            }
            if i.consume_key(Modifiers::NONE, Key::Slash) {
                self.focus_search = true;
            }
            if i.consume_key(Modifiers::NONE, Key::Q) {
                self.focus_quick = true;
            }
            if i.consume_key(Modifiers::NONE, Key::Escape) {
                actions.push(Action::Close);
            }
            let keys = [Key::Num1, Key::Num2, Key::Num3, Key::Num4, Key::Num5];
            for (k, v) in keys.into_iter().zip(View::ALL) {
                if i.consume_key(Modifiers::NONE, k) {
                    actions.push(Action::SetView(v));
                }
            }
        });
    }

    // ----- bagian UI -------------------------------------------------------

    fn sidebar(&mut self, ui: &mut egui::Ui, actions: &mut Vec<Action>) {
        ui.add_space(10.0);
        ui.horizontal(|ui| {
            ui.label(RichText::new("Asaka").heading().strong());
            ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                let icon = if self.dark { "☀" } else { "🌙" };
                if ui.small_button(icon).on_hover_text("Ganti tema").clicked() {
                    actions.push(Action::ToggleTheme);
                }
            });
        });
        ui.add_space(8.0);
        theme::section_title(ui, "Proyek");

        let state = &self.store.state;
        let open_count = |pid: Option<&str>| state.tasks.iter().filter(|t| !t.is_done() && pid.is_none_or(|p| t.project_id == p)).count();

        let all = ui.add_sized([ui.available_width(), 26.0], egui::Button::selectable(self.scope.is_none(), format!("🗂  Semua tugas   {}", open_count(None))));
        if all.clicked() {
            actions.push(Action::SetScope(None));
        }

        for p in &state.projects {
            if let Some((rid, name, emoji)) = &mut self.renaming
                && *rid == p.id
            {
                let mut done = false;
                ui.horizontal(|ui| {
                    ui.add(egui::TextEdit::singleline(emoji).desired_width(28.0).char_limit(4));
                    let r = ui.add(egui::TextEdit::singleline(name).desired_width(ui.available_width() - 34.0));
                    if !r.has_focus() && !r.lost_focus() && name == "Proyek baru" {
                        r.request_focus();
                    }
                    let enter = r.lost_focus() && ui.input(|i| i.key_pressed(Key::Enter));
                    if ui.small_button("✔").clicked() || enter {
                        done = true;
                    }
                });
                if done {
                    let mut np = p.clone();
                    np.name = if name.trim().is_empty() { p.name.clone() } else { name.trim().to_owned() };
                    np.emoji = if emoji.trim().is_empty() { "📁".into() } else { emoji.trim().to_owned() };
                    self.store_update_project_later = Some(np);
                }
                continue;
            }
            let selected = self.scope.as_deref() == Some(p.id.as_str());
            let r = ui.add_sized([ui.available_width(), 26.0], egui::Button::selectable(selected, format!("{}  {}   {}", p.emoji, p.name, open_count(Some(&p.id)))));
            if r.clicked() {
                actions.push(Action::SetScope(Some(p.id.clone())));
            }
            if r.double_clicked() {
                self.renaming = Some((p.id.clone(), p.name.clone(), p.emoji.clone()));
            }
            r.context_menu(|ui| {
                if ui.button("Ganti nama").clicked() {
                    self.renaming = Some((p.id.clone(), p.name.clone(), p.emoji.clone()));
                    ui.close();
                }
                if ui.button("Hapus proyek").clicked() {
                    actions.push(Action::AskDeleteProject(p.id.clone()));
                    ui.close();
                }
            });
        }
        if ui.button("+  Proyek baru").clicked() {
            actions.push(Action::NewProject);
        }

        ui.add_space(14.0);
        theme::section_title(ui, "Data");
        ui.horizontal_wrapped(|ui| {
            if ui.button("Impor").on_hover_text("Impor file JSON (juga dari versi web)").clicked() {
                actions.push(Action::Import);
            }
            ui.menu_button("Ekspor", |ui| {
                if ui.button("JSON (cadangan lengkap)").clicked() {
                    actions.push(Action::ExportJson);
                    ui.close();
                }
                if ui.button("CSV (untuk spreadsheet)").clicked() {
                    actions.push(Action::ExportCsv);
                    ui.close();
                }
            });
            ui.menu_button("Lainnya", |ui| {
                if ui.button("Hapus semua tugas selesai").clicked() {
                    actions.push(Action::AskClearDone);
                    ui.close();
                }
                if ui.button("Buka folder data").clicked() {
                    actions.push(Action::OpenDataFolder);
                    ui.close();
                }
                if ui.button("Kembalikan data contoh").clicked() {
                    actions.push(Action::AskReset);
                    ui.close();
                }
            });
        });

        ui.with_layout(Layout::bottom_up(Align::Min), |ui| {
            ui.add_space(8.0);
            let status = match &self.save_error {
                Some(e) => RichText::new(format!("⚠ {e}")).small().color(theme::RED),
                None => RichText::new("Tersimpan otomatis, offline").small().color(theme::weak(ui)),
            };
            ui.label(status).on_hover_text(self.store.data_file.display().to_string());
            ui.label(RichText::new("Ctrl+K  perintah · N  baru · Q  tambah cepat").small().color(theme::weak(ui)));
        });
    }

    fn top_bar(&mut self, ui: &mut egui::Ui, actions: &mut Vec<Action>) {
        ui.add_space(6.0);
        ui.horizontal(|ui| {
            for (i, v) in View::ALL.into_iter().enumerate() {
                let r = ui.add(egui::Button::selectable(self.view == v, v.label())).on_hover_text(format!("Tombol {}", i + 1));
                if r.clicked() {
                    actions.push(Action::SetView(v));
                }
            }
            ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                if ui.button(RichText::new("+ Baru").strong()).on_hover_text("Tugas baru (N)").clicked() {
                    actions.push(Action::NewTask(None));
                }
                if ui.button("⌘").on_hover_text("Command palette (Ctrl+K)").clicked() {
                    actions.push(Action::Palette);
                }
                ui.add_enabled_ui(self.store.can_redo(), |ui| {
                    if ui.button("↷").on_hover_text("Ulangi (Ctrl+Shift+Z)").clicked() {
                        actions.push(Action::Redo);
                    }
                });
                ui.add_enabled_ui(self.store.can_undo(), |ui| {
                    if ui.button("↶").on_hover_text("Urungkan (Ctrl+Z)").clicked() {
                        actions.push(Action::Undo);
                    }
                });
                ui.checkbox(&mut self.hide_done, "Sembunyikan selesai");
                egui::ComboBox::from_id_salt("prio-filter")
                    .width(130.0)
                    .selected_text(self.prio.map_or("Semua prioritas", |p| p.label()))
                    .show_ui(ui, |ui| {
                        ui.selectable_value(&mut self.prio, None, "Semua prioritas");
                        for p in Priority::ALL {
                            ui.selectable_value(&mut self.prio, Some(p), p.label());
                        }
                    });
                let search = ui.add(egui::TextEdit::singleline(&mut self.query).hint_text("🔍 Cari  ( / )").desired_width(200.0));
                if std::mem::take(&mut self.focus_search) {
                    search.request_focus();
                }
                if search.has_focus() && ui.input(|i| i.key_pressed(Key::Escape)) {
                    self.query.clear();
                    search.surrender_focus();
                }
            });
        });
        ui.add_space(4.0);
        if self.view != View::Flow && self.view != View::Summary {
            ui.horizontal(|ui| {
                let target = self.default_project().and_then(|id| self.store.state.project(&id).map(|p| format!("{} {}", p.emoji, p.name))).unwrap_or_default();
                let r = ui.add(
                    egui::TextEdit::singleline(&mut self.quick)
                        .hint_text("Tambah cepat (Q):  Judul tugas  #label  !tinggi  @besok   lalu Enter")
                        .desired_width((ui.available_width() - 180.0).max(200.0)),
                );
                if std::mem::take(&mut self.focus_quick) {
                    r.request_focus();
                }
                if r.lost_focus() && ui.input(|i| i.key_pressed(Key::Enter)) && !self.quick.trim().is_empty() {
                    actions.push(Action::QuickAdd(self.quick.clone()));
                    r.request_focus();
                }
                ui.label(RichText::new(format!("ke {target}")).small().color(theme::weak(ui)));
            });
            ui.add_space(6.0);
        }
    }

    fn toasts(&mut self, ctx: &egui::Context, actions: &mut Vec<Action>) {
        let now = Instant::now();
        self.toasts.retain(|t| t.until > now);
        if self.toasts.len() > 4 {
            let extra = self.toasts.len() - 4;
            self.toasts.drain(..extra);
        }
        if self.toasts.is_empty() {
            return;
        }
        let next = self.toasts.iter().map(|t| t.until).min().unwrap_or(now);
        ctx.request_repaint_after(next.saturating_duration_since(now));
        let mut dismiss = None;
        egui::Area::new(egui::Id::unique("toasts"))
            .anchor(egui::Align2::RIGHT_BOTTOM, egui::vec2(-16.0, -16.0))
            .order(egui::Order::Foreground)
            .show(ctx, |ui| {
                for (i, t) in self.toasts.iter().enumerate() {
                    egui::Frame::popup(ui.style()).show(ui, |ui| {
                        ui.set_max_width(380.0);
                        ui.horizontal(|ui| {
                            ui.label(&t.text);
                            if t.undo && ui.button("Urungkan").clicked() {
                                actions.push(Action::Undo);
                                dismiss = Some(i);
                            }
                            if ui.small_button("✕").clicked() {
                                dismiss = Some(i);
                            }
                        });
                    });
                    ui.add_space(4.0);
                }
            });
        if let Some(i) = dismiss {
            self.toasts.remove(i);
        }
    }

    fn confirm_dialog(&mut self, ctx: &egui::Context) {
        let Some(c) = &self.confirm else { return };
        let (title, body) = match c {
            Confirm::DeleteProject(id) => {
                let name = self.store.state.project(id).map(|p| p.name.clone()).unwrap_or_default();
                let n = self.store.state.tasks.iter().filter(|t| &t.project_id == id).count();
                (format!("Hapus proyek {name}?"), format!("{n} tugas di dalamnya ikut terhapus. Bisa diurungkan dengan Ctrl+Z."))
            }
            Confirm::ClearDone => {
                let where_ = self.scope.as_ref().and_then(|s| self.store.state.project(s)).map_or("semua proyek".into(), |p| format!("proyek {}", p.name));
                ("Hapus tugas selesai?".into(), format!("Semua tugas berstatus Selesai di {where_} akan dihapus. Bisa diurungkan."))
            }
            Confirm::Reset => ("Kembalikan data contoh?".into(), "Semua data diganti dengan data contoh. Bisa diurungkan, dan backup harian tetap ada.".into()),
        };
        let mut decided = None;
        let resp = egui::Modal::new(egui::Id::unique("confirm")).show(ctx, |ui| {
            ui.set_width(380.0);
            ui.label(RichText::new(title).strong().size(16.0));
            ui.add_space(6.0);
            ui.label(body);
            ui.add_space(12.0);
            ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                if ui.button(RichText::new("Hapus").color(theme::RED)).clicked() || ui.input(|i| i.key_pressed(Key::Enter)) {
                    decided = Some(true);
                }
                if ui.button("Batal").clicked() {
                    decided = Some(false);
                }
            });
        });
        if resp.should_close() && decided.is_none() {
            decided = Some(false);
        }
        if let Some(yes) = decided {
            let c = self.confirm.take().unwrap();
            if yes {
                match c {
                    Confirm::DeleteProject(id) => {
                        let name = self.store.state.project(&id).map(|p| p.name.clone()).unwrap_or_default();
                        self.store.remove_project(&id);
                        if self.scope.as_deref() == Some(&id) {
                            self.scope = None;
                        }
                        self.open_task = None;
                        self.toast_undo(format!("Proyek {name} dihapus"));
                    }
                    Confirm::ClearDone => {
                        let n = self.store.clear_done(self.scope.as_deref());
                        if n == 0 {
                            self.toast("Tidak ada tugas selesai");
                        } else {
                            self.toast_undo(format!("{n} tugas selesai dihapus"));
                        }
                    }
                    Confirm::Reset => {
                        self.store.reset();
                        self.scope = None;
                        self.open_task = None;
                        self.toast_undo("Data contoh dikembalikan");
                    }
                }
            }
        }
    }

    fn palette(&mut self, ctx: &egui::Context, actions: &mut Vec<Action>) {
        if !self.palette.open {
            return;
        }
        // Daftar item: (judul, keterangan kanan, teks pencarian, aksi)
        let state = &self.store.state;
        let mut items: Vec<(String, String, Action)> = vec![
            ("＋ Tugas baru".into(), "N".into(), Action::NewTask(None)),
            ("↶ Urungkan".into(), "Ctrl Z".into(), Action::Undo),
            ("↷ Ulangi".into(), "Ctrl Shift Z".into(), Action::Redo),
            (if self.dark { "☀ Mode terang" } else { "🌙 Mode gelap" }.into(), String::new(), Action::ToggleTheme),
            ("⬆ Ekspor JSON".into(), String::new(), Action::ExportJson),
            ("⬆ Ekspor CSV".into(), String::new(), Action::ExportCsv),
            ("⬇ Impor JSON".into(), String::new(), Action::Import),
            ("📂 Buka folder data".into(), String::new(), Action::OpenDataFolder),
            ("＋ Proyek baru".into(), String::new(), Action::NewProject),
        ];
        for (i, v) in View::ALL.into_iter().enumerate() {
            items.push((format!("Tampilan: {}", v.label()), format!("{}", i + 1), Action::SetView(v)));
        }
        items.push(("Proyek: Semua tugas".into(), String::new(), Action::SetScope(None)));
        for p in &state.projects {
            items.push((format!("Proyek: {} {}", p.emoji, p.name), String::new(), Action::SetScope(Some(p.id.clone()))));
        }
        for t in &state.tasks {
            let emoji = state.project(&t.project_id).map(|p| p.emoji.as_str()).unwrap_or("");
            let tags = t.tags.iter().map(|x| format!(" #{x}")).collect::<String>();
            items.push((format!("{emoji} {}{tags}", t.title), t.status.label().into(), Action::Open(t.id.clone())));
        }
        let q = self.palette.query.to_lowercase();
        let words: Vec<&str> = q.split_whitespace().collect();
        let matches: Vec<usize> = items
            .iter()
            .enumerate()
            .filter(|(_, (label, hint, _))| {
                let hay = format!("{label} {hint}").to_lowercase();
                words.iter().all(|w| hay.contains(w))
            })
            .map(|(i, _)| i)
            .take(60)
            .collect();

        let (down, up, enter) = ctx.input_mut(|i| (i.consume_key(Modifiers::NONE, Key::ArrowDown), i.consume_key(Modifiers::NONE, Key::ArrowUp), i.consume_key(Modifiers::NONE, Key::Enter)));
        if down {
            self.palette.sel = (self.palette.sel + 1).min(matches.len().saturating_sub(1));
        }
        if up {
            self.palette.sel = self.palette.sel.saturating_sub(1);
        }
        self.palette.sel = self.palette.sel.min(matches.len().saturating_sub(1));

        let mut chosen = enter.then(|| matches.get(self.palette.sel).copied()).flatten();
        let resp = egui::Modal::new(egui::Id::unique("palette")).show(ctx, |ui| {
            ui.set_width(560.0);
            let r = ui.add(egui::TextEdit::singleline(&mut self.palette.query).hint_text("Cari tugas, proyek, atau perintah…").desired_width(f32::INFINITY));
            if std::mem::take(&mut self.palette.focus) {
                r.request_focus();
            }
            if r.changed() {
                self.palette.sel = 0;
            }
            ui.add_space(6.0);
            egui::ScrollArea::vertical().max_height(380.0).auto_shrink([false, true]).show(ui, |ui| {
                if matches.is_empty() {
                    ui.label(RichText::new("Nggak ketemu apa-apa.").color(theme::weak(ui)));
                }
                for (row, &i) in matches.iter().enumerate() {
                    let (label, hint, _) = &items[i];
                    let selected = row == self.palette.sel;
                    let r = ui
                        .horizontal(|ui| {
                            let b = ui.add_sized([ui.available_width() - 90.0, 24.0], egui::Button::selectable(selected, label.as_str()).truncate());
                            ui.label(RichText::new(hint).small().color(theme::weak(ui)));
                            b
                        })
                        .inner;
                    if selected && (down || up) {
                        r.scroll_to_me(None);
                    }
                    if r.clicked() {
                        chosen = Some(i);
                    }
                }
            });
        });
        if let Some(i) = chosen {
            self.palette.open = false;
            actions.push(items[i].2.clone());
        } else if resp.should_close() {
            self.palette.open = false;
        }
    }
}

// ---------------------------------------------------------------------------

impl eframe::App for AsakaApp {
    fn ui(&mut self, ui: &mut egui::Ui, _frame: &mut eframe::Frame) {
        let ctx = ui.ctx().clone();
        let mut actions = Vec::new();
        self.shortcuts(&ctx, &mut actions);

        // Jika tugas yang dibuka sudah tidak ada (dihapus/diurungkan), tutup panel
        if let Some(id) = &self.open_task
            && self.store.state.task(id).is_none()
        {
            self.open_task = None;
        }

        let line = theme::line(ui);
        egui::Panel::left("sidebar")
            .resizable(true)
            .default_size(220.0)
            .size_range(170.0..=360.0)
            .frame(egui::Frame::side_top_panel(ui.style()).inner_margin(egui::Margin::symmetric(12, 6)).stroke(Stroke::new(1.0, line)))
            .show(ui, |ui| self.sidebar(ui, &mut actions));

        egui::Panel::top("topbar")
            .frame(egui::Frame::new().fill(theme::bg(ui)).inner_margin(egui::Margin::symmetric(14, 4)))
            .show(ui, |ui| self.top_bar(ui, &mut actions));

        if let Some(id) = self.open_task.clone() {
            egui::Panel::right("editor")
                .resizable(true)
                .default_size(380.0)
                .size_range(300.0..=640.0)
                .frame(egui::Frame::side_top_panel(ui.style()).inner_margin(egui::Margin::same(14)).stroke(Stroke::new(1.0, line)))
                .show(ui, |ui| {
                    let focus_title = std::mem::take(&mut self.focus_title);
                    views::editor(ui, &self.store.state, &id, &mut self.edit, focus_title, &mut actions);
                });
        }

        egui::CentralPanel::no_frame().show(ui, |ui| {
            egui::Frame::new().fill(theme::bg(ui)).inner_margin(egui::Margin::symmetric(14, 8)).show(ui, |ui| {
                ui.set_min_size(ui.available_size());
                let state = &self.store.state;
                let visible = self.visible(state);
                match self.view {
                    View::Today => views::today(ui, state, &visible, &mut actions),
                    View::Summary => views::summary(ui, state, &visible, self.scope.as_deref(), &mut actions),
                    View::Table => views::table(ui, state, &visible, self.scope.is_none(), &mut self.views, &mut actions),
                    View::Board => views::board(ui, state, &visible, self.scope.is_none(), &mut actions),
                    View::Flow => views::flow(ui, state, &visible, self.open_task.as_deref(), &mut self.views, &mut actions),
                }
            });
        });

        self.palette(&ctx, &mut actions);
        self.confirm_dialog(&ctx);
        self.toasts(&ctx, &mut actions);

        if let Some(p) = self.store_update_project_later.take() {
            self.store.update_project(p);
            self.renaming = None;
        }
        for a in actions {
            self.apply(&ctx, a);
        }

        match self.store.autosave() {
            Ok(Some(wait)) => ctx.request_repaint_after(wait),
            Ok(None) => self.save_error = None,
            Err(e) => {
                if self.save_error.as_deref() != Some(&e) {
                    self.toast_long(e.clone());
                }
                self.save_error = Some(e);
                ctx.request_repaint_after(Duration::from_secs(5));
            }
        }
    }

    fn on_exit(&mut self, _gl: Option<&eframe::glow::Context>) {
        if let Some(p) = self.store_update_project_later.take() {
            self.store.update_project(p);
        }
        if let Err(e) = self.store.save_now() {
            eprintln!("asaka: {e}");
        }
    }
}

// ---------------------------------------------------------------------------
// Pengaturan kecil (tema) disimpan terpisah dari data tugas.

fn settings_path(store: &Store) -> std::path::PathBuf {
    store.data_file.with_file_name("settings.json")
}

fn settings_dark(store: &Store) -> bool {
    std::fs::read_to_string(settings_path(store))
        .ok()
        .and_then(|s| serde_json::from_str::<serde_json::Value>(&s).ok())
        .and_then(|v| v.get("dark").and_then(|d| d.as_bool()))
        .unwrap_or(true)
}

fn save_settings(store: &Store, dark: bool) {
    let path = settings_path(store);
    if let Some(dir) = path.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    let _ = std::fs::write(path, serde_json::json!({ "dark": dark }).to_string());
}

fn open_path(p: &std::path::Path) {
    #[cfg(windows)]
    let cmd = "explorer";
    #[cfg(target_os = "macos")]
    let cmd = "open";
    #[cfg(all(unix, not(target_os = "macos")))]
    let cmd = "xdg-open";
    let _ = std::process::Command::new(cmd).arg(p).stdout(std::process::Stdio::null()).stderr(std::process::Stdio::null()).spawn();
}

