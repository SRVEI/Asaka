//! Tampilan: Hari Ini, Ringkasan, Tabel, Papan, Flowchart, dan panel edit tugas.

use eframe::egui::{self, Align, Color32, CornerRadius, Layout, Pos2, Rect, RichText, Sense, Stroke, StrokeKind, Ui, Vec2, pos2, vec2};

use crate::app::{Action, EditBuf};
use crate::flow::{self, NODE_H, NODE_W};
use crate::model::{self, DueTone, Priority, Repeat, State, Status, Subtask, Task, due_info};
use crate::theme;

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum SortKey {
    Title,
    Project,
    Status,
    Priority,
    Due,
    Created,
}

pub struct ViewState {
    pub sort: SortKey,
    pub sort_asc: bool,
    pub flow_rect: Rect,
    /// Tugas sumber saat menarik garis dependensi baru di flowchart
    pub flow_link: Option<String>,
    pub flow_key: String,
}

impl Default for ViewState {
    fn default() -> Self {
        ViewState { sort: SortKey::Priority, sort_asc: true, flow_rect: Rect::NOTHING, flow_link: None, flow_key: String::new() }
    }
}

// ---------------------------------------------------------------------------
// Komponen kecil

fn empty(ui: &mut Ui, text: &str) {
    ui.add_space(30.0);
    ui.vertical_centered(|ui| ui.label(RichText::new(text).color(theme::weak(ui))));
}

fn project_label(state: &State, t: &Task) -> String {
    state.project(&t.project_id).map(|p| format!("{} {}", p.emoji, p.name)).unwrap_or_default()
}

fn due_label(ui: &mut Ui, t: &Task) {
    let (label, tone) = due_info(t);
    if tone != DueTone::None {
        ui.label(RichText::new(format!("📅 {label}")).small().color(theme::due_color(ui, tone)));
    }
}

fn blocked_badge(ui: &mut Ui, state: &State, t: &Task) {
    if state.is_blocked(t) {
        let waiting: Vec<&str> = t.deps.iter().filter_map(|d| state.task(d)).filter(|d| !d.is_done()).map(|d| d.title.as_str()).collect();
        ui.label(RichText::new("⛔ terblokir").small().color(theme::RED)).on_hover_text(format!("Menunggu: {}", waiting.join(", ")));
    }
}

/// Kotak centang "selesai" kecil.
fn done_toggle(ui: &mut Ui, t: &Task, actions: &mut Vec<Action>) {
    let mut done = t.is_done();
    if ui.checkbox(&mut done, "").on_hover_text(if done { "Tandai belum selesai" } else { "Tandai selesai" }).changed() {
        actions.push(Action::SetStatus(t.id.clone(), if done { Status::Done } else { Status::Todo }));
    }
}

fn title_text(t: &Task) -> RichText {
    let r = RichText::new(t.display_title());
    if t.is_done() { r.strikethrough().weak() } else { r }
}

fn status_combo(ui: &mut Ui, id: impl std::hash::Hash + std::fmt::Debug, t: &Task, actions: &mut Vec<Action>) {
    let mut s = t.status;
    egui::ComboBox::from_id_salt(id).width(118.0).selected_text(s.label()).show_ui(ui, |ui| {
        for x in Status::ALL {
            ui.selectable_value(&mut s, x, x.label());
        }
    });
    if s != t.status {
        actions.push(Action::SetStatus(t.id.clone(), s));
    }
}

/// Baris tugas ringkas yang bisa diklik (dipakai di Hari Ini & Ringkasan).
fn task_row(ui: &mut Ui, state: &State, t: &Task, show_project: bool, actions: &mut Vec<Action>) {
    ui.horizontal(|ui| {
        done_toggle(ui, t, actions);
        theme::dot(ui, theme::rgb(t.priority.rgb()));
        let r = ui.add(egui::Label::new(title_text(t)).sense(Sense::click()).truncate());
        if r.clicked() {
            actions.push(Action::Open(t.id.clone()));
        }
        r.on_hover_cursor(egui::CursorIcon::PointingHand);
        if t.repeat != Repeat::None {
            ui.label(RichText::new("🔁").small()).on_hover_text(t.repeat.label());
        }
        ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
            due_label(ui, t);
            if t.status != Status::Todo && !t.is_done() {
                theme::status_pill(ui, t.status);
            }
            blocked_badge(ui, state, t);
            if show_project {
                ui.label(RichText::new(project_label(state, t)).small().color(theme::weak(ui)));
            }
        });
    });
}

fn group(ui: &mut Ui, title: &str, color: Option<Color32>, count: usize, add: impl FnOnce(&mut Ui)) {
    egui::Frame::new()
        .fill(theme::card(ui))
        .stroke(Stroke::new(1.0, theme::line(ui)))
        .corner_radius(CornerRadius::same(10))
        .inner_margin(egui::Margin::same(12))
        .show(ui, |ui| {
            ui.set_width(ui.available_width());
            ui.horizontal(|ui| {
                if let Some(c) = color {
                    theme::dot(ui, c);
                }
                ui.label(RichText::new(title).strong());
                ui.label(RichText::new(count.to_string()).small().color(theme::weak(ui)));
            });
            ui.add_space(4.0);
            add(ui);
        });
    ui.add_space(10.0);
}

// ---------------------------------------------------------------------------
// Hari Ini (fitur baru): fokus pada yang perlu dikerjakan sekarang.

pub fn today(ui: &mut Ui, state: &State, tasks: &[&Task], actions: &mut Vec<Action>) {
    let today = model::today();
    let week = today + chrono::Duration::days(7);
    let open: Vec<&Task> = tasks.iter().copied().filter(|t| !t.is_done()).collect();
    let sort = |v: &mut Vec<&Task>| v.sort_by_key(|t| (t.due_date(), t.priority.rank(), t.created_at));

    let mut overdue: Vec<&Task> = open.iter().copied().filter(|t| t.due_date().is_some_and(|d| d < today)).collect();
    let mut due_today: Vec<&Task> = open.iter().copied().filter(|t| t.due_date() == Some(today)).collect();
    let mut soon: Vec<&Task> = open.iter().copied().filter(|t| t.due_date().is_some_and(|d| d > today && d <= week)).collect();
    let mut doing: Vec<&Task> = open.iter().copied().filter(|t| t.status != Status::Todo && t.due_date().is_none_or(|d| d > week)).collect();
    let mut done_today: Vec<&Task> = tasks
        .iter()
        .copied()
        .filter(|t| t.is_done() && t.completed_at.and_then(chrono::DateTime::from_timestamp_millis).is_some_and(|d| d.with_timezone(&chrono::Local).date_naive() == today))
        .collect();
    for v in [&mut overdue, &mut due_today, &mut soon, &mut doing, &mut done_today] {
        sort(v);
    }

    let weekday = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"][chrono::Datelike::weekday(&today).num_days_from_monday() as usize];
    ui.horizontal(|ui| {
        ui.label(RichText::new(format!("{weekday}, {}", model::short_date(today))).heading().strong());
        let total = overdue.len() + due_today.len();
        let msg = if total == 0 { "Tidak ada yang mendesak hari ini.".to_string() } else { format!("{total} tugas perlu perhatian hari ini.") };
        ui.label(RichText::new(msg).color(theme::weak(ui)));
    });
    ui.add_space(8.0);

    egui::ScrollArea::vertical().auto_shrink([false, false]).show(ui, |ui| {
        let show_project = state.projects.len() > 1;
        let mut section = |ui: &mut Ui, title: &str, color: Option<Color32>, list: &[&Task]| {
            if list.is_empty() {
                return;
            }
            group(ui, title, color, list.len(), |ui| {
                for t in list {
                    task_row(ui, state, t, show_project, actions);
                }
            });
        };
        section(ui, "Terlambat", Some(theme::RED), &overdue);
        section(ui, "Hari ini", Some(theme::AMBER), &due_today);
        section(ui, "7 hari ke depan", None, &soon);
        section(ui, "Sedang berjalan tanpa tenggat dekat", Some(theme::rgb(Status::Doing.rgb())), &doing);
        section(ui, "Selesai hari ini", Some(theme::rgb(Status::Done.rgb())), &done_today);
        if overdue.is_empty() && due_today.is_empty() && soon.is_empty() && doing.is_empty() && done_today.is_empty() {
            empty(ui, "Kosong. Pakai kolom tambah cepat di atas, misalnya: Belajar Rust #kuliah @besok");
        }
    });
}

// ---------------------------------------------------------------------------
// Ringkasan

pub fn summary(ui: &mut Ui, state: &State, tasks: &[&Task], scope: Option<&str>, actions: &mut Vec<Action>) {
    let total = tasks.len();
    let done = tasks.iter().filter(|t| t.is_done()).count();
    let doing = tasks.iter().filter(|t| t.status == Status::Doing).count();
    let blocked = tasks.iter().filter(|t| state.is_blocked(t)).count();
    let overdue = tasks.iter().filter(|t| due_info(t).1 == DueTone::Overdue).count();
    let pct = if total == 0 { 0.0 } else { done as f32 / total as f32 };

    egui::ScrollArea::vertical().auto_shrink([false, false]).show(ui, |ui| {
        ui.horizontal_wrapped(|ui| {
            stat(ui, "Total tugas", total.to_string(), None);
            stat(ui, "Selesai", format!("{done}  ({:.0}%)", pct * 100.0), Some(theme::rgb(Status::Done.rgb())));
            stat(ui, "Dikerjakan", doing.to_string(), Some(theme::rgb(Status::Doing.rgb())));
            stat(ui, "Terblokir", blocked.to_string(), (blocked > 0).then_some(theme::RED));
            stat(ui, "Terlambat", overdue.to_string(), (overdue > 0).then_some(theme::RED));
        });
        ui.add_space(12.0);

        ui.columns(2, |cols| {
            let ui = &mut cols[0];
            group(ui, "Per status", None, total, |ui| {
                for s in Status::ALL {
                    let n = tasks.iter().filter(|t| t.status == s).count();
                    bar(ui, s.label(), n, total, theme::rgb(s.rgb()));
                }
            });
            group(ui, "Per prioritas (belum selesai)", None, total - done, |ui| {
                for p in Priority::ALL {
                    let n = tasks.iter().filter(|t| t.priority == p && !t.is_done()).count();
                    bar(ui, p.label(), n, total - done, theme::rgb(p.rgb()));
                }
            });
            if scope.is_none() {
                group(ui, "Progres proyek", None, state.projects.len(), |ui| {
                    for p in &state.projects {
                        let all = tasks.iter().filter(|t| t.project_id == p.id).count();
                        let d = tasks.iter().filter(|t| t.project_id == p.id && t.is_done()).count();
                        bar(ui, &format!("{} {}", p.emoji, p.name), d, all, theme::strong(ui));
                    }
                });
            }

            let ui = &mut cols[1];
            let mut upcoming: Vec<&Task> = tasks.iter().copied().filter(|t| !t.is_done() && t.due.is_some()).collect();
            upcoming.sort_by_key(|t| (t.due_date(), t.priority.rank()));
            group(ui, "Tenggat terdekat", Some(theme::AMBER), upcoming.len(), |ui| {
                for t in upcoming.iter().take(8) {
                    task_row(ui, state, t, scope.is_none(), actions);
                }
                if upcoming.is_empty() {
                    ui.label(RichText::new("Tidak ada tenggat.").color(theme::weak(ui)));
                }
            });
            let mut recent: Vec<&Task> = tasks.iter().copied().filter(|t| t.is_done()).collect();
            recent.sort_by_key(|t| std::cmp::Reverse(t.completed_at));
            group(ui, "Baru selesai", Some(theme::rgb(Status::Done.rgb())), recent.len(), |ui| {
                for t in recent.iter().take(6) {
                    task_row(ui, state, t, scope.is_none(), actions);
                }
                if recent.is_empty() {
                    ui.label(RichText::new("Belum ada.").color(theme::weak(ui)));
                }
            });
        });
    });
}

fn stat(ui: &mut Ui, label: &str, value: String, color: Option<Color32>) {
    egui::Frame::new()
        .fill(theme::card(ui))
        .stroke(Stroke::new(1.0, theme::line(ui)))
        .corner_radius(CornerRadius::same(10))
        .inner_margin(egui::Margin::symmetric(14, 10))
        .show(ui, |ui| {
            ui.set_min_width(130.0);
            ui.vertical(|ui| {
                ui.label(RichText::new(label).small().color(theme::weak(ui)));
                let v = RichText::new(value).size(22.0).strong();
                ui.label(match color {
                    Some(c) => v.color(c),
                    None => v,
                });
            });
        });
}

fn bar(ui: &mut Ui, label: &str, n: usize, total: usize, color: Color32) {
    ui.horizontal(|ui| {
        ui.add_sized([130.0, 18.0], egui::Label::new(RichText::new(label).small()).truncate());
        let w = (ui.available_width() - 44.0).max(40.0);
        let (rect, _) = ui.allocate_exact_size(vec2(w, 8.0), Sense::hover());
        ui.painter().rect_filled(rect, CornerRadius::same(4), theme::line(ui));
        if total > 0 && n > 0 {
            let mut fill = rect;
            fill.set_width(rect.width() * n as f32 / total as f32);
            ui.painter().rect_filled(fill, CornerRadius::same(4), color);
        }
        ui.label(RichText::new(n.to_string()).small().color(theme::weak(ui)));
    });
}

// ---------------------------------------------------------------------------
// Tabel dengan kolom yang bisa diurutkan (fitur baru)

pub fn table(ui: &mut Ui, state: &State, tasks: &[&Task], show_project: bool, vs: &mut ViewState, actions: &mut Vec<Action>) {
    if tasks.is_empty() {
        empty(ui, "Tidak ada tugas yang cocok dengan filter.");
        return;
    }
    let mut rows: Vec<&Task> = tasks.to_vec();
    let pname = |t: &Task| state.project(&t.project_id).map(|p| p.name.to_lowercase()).unwrap_or_default();
    rows.sort_by(|a, b| {
        let o = match vs.sort {
            SortKey::Title => a.title.to_lowercase().cmp(&b.title.to_lowercase()),
            SortKey::Project => pname(a).cmp(&pname(b)),
            SortKey::Status => (a.status as u8).cmp(&(b.status as u8)),
            SortKey::Priority => a.priority.rank().cmp(&b.priority.rank()).then((a.status == Status::Done).cmp(&(b.status == Status::Done))),
            // tanpa tenggat selalu di bawah
            SortKey::Due => match (a.due_date(), b.due_date()) {
                (Some(x), Some(y)) => x.cmp(&y),
                (Some(_), None) => std::cmp::Ordering::Less,
                (None, Some(_)) => std::cmp::Ordering::Greater,
                (None, None) => std::cmp::Ordering::Equal,
            },
            SortKey::Created => a.created_at.cmp(&b.created_at),
        };
        if vs.sort_asc { o } else { o.reverse() }
    });

    let mut header = |ui: &mut Ui, label: &str, key: SortKey| {
        let arrow = if vs.sort == key { if vs.sort_asc { " ▲" } else { " ▼" } } else { "" };
        let r = ui.add(egui::Label::new(RichText::new(format!("{label}{arrow}")).small().strong().color(theme::weak(ui))).sense(Sense::click()));
        if r.clicked() {
            if vs.sort == key {
                vs.sort_asc = !vs.sort_asc;
            } else {
                vs.sort = key;
                vs.sort_asc = true;
            }
        }
        r.on_hover_cursor(egui::CursorIcon::PointingHand);
    };

    egui::ScrollArea::both().auto_shrink([false, false]).show(ui, |ui| {
        egui::Grid::new("task-table").striped(true).min_col_width(20.0).spacing(vec2(14.0, 6.0)).show(ui, |ui| {
            ui.label("");
            header(ui, "TUGAS", SortKey::Title);
            if show_project {
                header(ui, "PROYEK", SortKey::Project);
            }
            header(ui, "STATUS", SortKey::Status);
            header(ui, "PRIORITAS", SortKey::Priority);
            header(ui, "TENGGAT", SortKey::Due);
            header(ui, "DIBUAT", SortKey::Created);
            ui.label(RichText::new("LABEL").small().strong().color(theme::weak(ui)));
            ui.end_row();

            for t in rows {
                done_toggle(ui, t, actions);
                ui.horizontal(|ui| {
                    ui.set_min_width(240.0);
                    let r = ui.add(egui::Label::new(title_text(t)).sense(Sense::click()).truncate());
                    if r.clicked() {
                        actions.push(Action::Open(t.id.clone()));
                    }
                    r.on_hover_cursor(egui::CursorIcon::PointingHand);
                    if let Some((a, b)) = t.subtask_progress() {
                        ui.label(RichText::new(format!("☑ {a}/{b}")).small().color(theme::weak(ui)));
                    }
                    if t.repeat != Repeat::None {
                        ui.label(RichText::new("🔁").small()).on_hover_text(t.repeat.label());
                    }
                    blocked_badge(ui, state, t);
                });
                if show_project {
                    ui.label(RichText::new(project_label(state, t)).small());
                }
                status_combo(ui, ("tbl-status", &t.id), t, actions);
                let mut p = t.priority;
                egui::ComboBox::from_id_salt(("tbl-prio", &t.id)).width(96.0).selected_text(p.label()).show_ui(ui, |ui| {
                    for x in Priority::ALL {
                        ui.selectable_value(&mut p, x, x.label());
                    }
                });
                if p != t.priority {
                    let mut n = t.clone();
                    n.priority = p;
                    actions.push(Action::Update(n));
                }
                ui.horizontal(|ui| due_label(ui, t));
                let created = chrono::DateTime::from_timestamp_millis(t.created_at).map(|d| model::short_date(d.with_timezone(&chrono::Local).date_naive())).unwrap_or_default();
                ui.label(RichText::new(created).small().color(theme::weak(ui)));
                ui.horizontal(|ui| {
                    for tag in &t.tags {
                        theme::tag_chip(ui, tag);
                    }
                });
                ui.end_row();
            }
        });
    });
}

// ---------------------------------------------------------------------------
// Papan kanban dengan drag and drop antar status

pub fn board(ui: &mut Ui, state: &State, tasks: &[&Task], show_project: bool, actions: &mut Vec<Action>) {
    let col_w = ((ui.available_width() - 3.0 * 12.0) / 4.0).max(220.0);
    egui::ScrollArea::horizontal().auto_shrink([false, false]).show(ui, |ui| {
        ui.horizontal_top(|ui| {
            ui.spacing_mut().item_spacing.x = 12.0;
            for s in Status::ALL {
                let mut col: Vec<&Task> = tasks.iter().copied().filter(|t| t.status == s).collect();
                col.sort_by_key(|t| (t.priority.rank(), t.due_date().is_none(), t.due_date(), t.created_at));
                let frame = egui::Frame::new().fill(theme::card(ui).gamma_multiply(0.6)).corner_radius(CornerRadius::same(10)).inner_margin(egui::Margin::same(8));
                let (_, dropped) = ui.dnd_drop_zone::<String, ()>(frame, |ui| {
                    ui.set_width(col_w);
                    ui.set_min_height(ui.available_height() - 20.0);
                    ui.horizontal(|ui| {
                        theme::dot(ui, theme::rgb(s.rgb()));
                        ui.label(RichText::new(s.label()).strong());
                        ui.label(RichText::new(col.len().to_string()).small().color(theme::weak(ui)));
                        ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                            if ui.small_button("+").on_hover_text(format!("Tugas baru di {}", s.label())).clicked() {
                                actions.push(Action::NewTask(Some(s)));
                            }
                        });
                    });
                    ui.add_space(4.0);
                    egui::ScrollArea::vertical().id_salt(("col", s as u8)).auto_shrink([false, false]).show(ui, |ui| {
                        for t in &col {
                            board_card(ui, state, t, show_project, actions);
                        }
                        if col.is_empty() {
                            ui.label(RichText::new("Tarik kartu ke sini").small().color(theme::weak(ui)));
                        }
                    });
                });
                if let Some(id) = dropped
                    && state.task(&id).is_some_and(|t| t.status != s)
                {
                    actions.push(Action::SetStatus((*id).clone(), s));
                }
            }
        });
    });
}

fn board_card(ui: &mut Ui, state: &State, t: &Task, show_project: bool, actions: &mut Vec<Action>) {
    let id = egui::Id::unique(("card", &t.id));
    ui.dnd_drag_source(id, t.id.clone(), |ui| {
        let r = egui::Frame::new()
            .fill(theme::card(ui))
            .stroke(Stroke::new(1.0, theme::line(ui)))
            .corner_radius(CornerRadius::same(8))
            .inner_margin(egui::Margin::same(10))
            .show(ui, |ui| {
                ui.set_width(ui.available_width());
                ui.add(egui::Label::new(title_text(t).strong()).wrap());
                ui.add_space(2.0);
                ui.horizontal_wrapped(|ui| {
                    theme::priority_pill(ui, t.priority);
                    due_label(ui, t);
                    if let Some((a, b)) = t.subtask_progress() {
                        ui.label(RichText::new(format!("☑ {a}/{b}")).small().color(theme::weak(ui)));
                    }
                    if t.repeat != Repeat::None {
                        ui.label(RichText::new("🔁").small());
                    }
                    blocked_badge(ui, state, t);
                });
                if show_project || !t.tags.is_empty() {
                    ui.horizontal_wrapped(|ui| {
                        if show_project {
                            ui.label(RichText::new(project_label(state, t)).small().color(theme::weak(ui)));
                        }
                        for tag in &t.tags {
                            theme::tag_chip(ui, tag);
                        }
                    });
                }
            })
            .response;
        if ui.interact(r.rect, id.with("click"), Sense::click()).on_hover_cursor(egui::CursorIcon::PointingHand).clicked() {
            actions.push(Action::Open(t.id.clone()));
        }
    });
    ui.add_space(6.0);
}

// ---------------------------------------------------------------------------
// Flowchart dependensi: pan/zoom, jalur kritis, tarik titik kanan ke kartu
// lain untuk membuat dependensi, klik panah untuk menghapusnya.

pub fn flow(ui: &mut Ui, state: &State, tasks: &[&Task], selected: Option<&str>, vs: &mut ViewState, actions: &mut Vec<Action>) {
    if tasks.is_empty() {
        empty(ui, "Tidak ada tugas untuk digambar.");
        return;
    }
    let layout = flow::layout(tasks);

    // Pas-kan tampilan saat himpunan tugas berubah
    let key: String = tasks.iter().map(|t| t.id.as_str()).collect::<Vec<_>>().join(",");
    let fit = key != vs.flow_key;
    ui.horizontal(|ui| {
        ui.label(RichText::new("Seret latar untuk menggeser, Ctrl+gulir untuk zoom. Tarik titik di kanan kartu ke kartu lain untuk membuat dependensi; klik panah untuk menghapusnya.").small().color(theme::weak(ui)));
        ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
            if ui.small_button("Pas layar").clicked() {
                vs.flow_key.clear();
            }
            ui.label(RichText::new("━ jalur kritis").small().color(theme::RED));
        });
    });
    if fit {
        vs.flow_key = key;
        vs.flow_rect = Rect::from_min_size(Pos2::ZERO, vec2(layout.width, layout.height));
    }

    let frame = egui::Frame::new().fill(theme::card(ui).gamma_multiply(0.5)).corner_radius(CornerRadius::same(10)).stroke(Stroke::new(1.0, theme::line(ui)));
    frame.show(ui, |ui| {
        let mut scene_rect = vs.flow_rect;
        egui::Scene::new().zoom_range(0.3..=1.6).show(ui, &mut scene_rect, |ui| {
            let painter = ui.painter().clone();
            let rect_of = |i: usize| {
                let n = &layout.nodes[i];
                Rect::from_min_size(pos2(n.x, n.y), vec2(NODE_W, NODE_H))
            };
            let pointer = ui.ctx().input(|i| i.pointer.hover_pos()).map(|p| match ui.ctx().layer_transform_from_global(ui.layer_id()) {
                Some(tf) => tf * p,
                None => p,
            });
            let line_col = theme::weak(ui);

            // Panah dependensi
            let mut edge_hit: Option<(usize, usize)> = None;
            for e in &layout.edges {
                let (a, b) = (rect_of(e.from), rect_of(e.to));
                let p0 = pos2(a.right(), a.center().y);
                let p3 = pos2(b.left() - 6.0, b.center().y);
                let dx = ((p3.x - p0.x) * 0.5).max(40.0);
                let pts = [p0, p0 + vec2(dx, 0.0), p3 - vec2(dx, 0.0), p3];
                let hovered = pointer.is_some_and(|p| bezier_dist(pts, p) < 6.0) && vs.flow_link.is_none();
                if hovered {
                    edge_hit = Some((e.from, e.to));
                }
                let (w, col) = match (hovered, e.critical) {
                    (true, _) => (3.0, theme::strong(ui)),
                    (false, true) => (2.2, theme::RED),
                    (false, false) => (1.4, line_col),
                };
                painter.add(egui::epaint::CubicBezierShape::from_points_stroke(pts, false, Color32::TRANSPARENT, Stroke::new(w, col)));
                arrow_head(&painter, p3, col);
            }

            // Kartu
            let mut hovered_node = None;
            for (i, n) in layout.nodes.iter().enumerate() {
                let t = tasks[n.idx];
                let r = rect_of(i);
                let resp = ui.interact(r, egui::Id::unique(("flow-node", &t.id)), Sense::click());
                if resp.contains_pointer() {
                    hovered_node = Some(i);
                }
                let critical = layout.critical.contains(&n.idx);
                let is_sel = selected == Some(t.id.as_str());
                let link_target = vs.flow_link.is_some() && resp.contains_pointer() && vs.flow_link.as_deref() != Some(&t.id);
                let stroke = if is_sel || link_target {
                    Stroke::new(2.0, theme::strong(ui))
                } else if critical {
                    Stroke::new(1.5, theme::RED)
                } else {
                    Stroke::new(1.0, theme::line(ui))
                };
                painter.rect(r, CornerRadius::same(8), theme::card(ui), stroke, StrokeKind::Inside);
                let strip = Rect::from_min_max(r.min, pos2(r.min.x + 4.0, r.max.y));
                painter.rect_filled(strip, CornerRadius { nw: 8, sw: 8, ne: 0, se: 0 }, theme::rgb(t.status.rgb()));

                let text_col = if t.is_done() { theme::weak(ui) } else { theme::strong(ui) };
                let galley = painter.layout(t.display_title(), egui::FontId::proportional(13.5), text_col, NODE_W - 30.0);
                let title_rows = galley.rows.len().min(2);
                let clip = painter.with_clip_rect(Rect::from_min_size(r.min + vec2(12.0, 8.0), vec2(NODE_W - 30.0, 18.0 * title_rows as f32)));
                clip.galley(r.min + vec2(12.0, 8.0), galley, text_col);

                let (due, tone) = due_info(t);
                let mut meta = t.status.label().to_string();
                if !due.is_empty() {
                    meta = format!("{meta} · {due}");
                }
                if state.is_blocked(t) {
                    meta = format!("⛔ {meta}");
                }
                let meta_col = if tone == DueTone::Overdue { theme::RED } else { theme::weak(ui) };
                painter.text(pos2(r.min.x + 12.0, r.max.y - 9.0), egui::Align2::LEFT_BOTTOM, meta, egui::FontId::proportional(11.0), meta_col);

                // Titik untuk menarik dependensi baru
                let handle = pos2(r.right(), r.center().y);
                let h_resp = ui.interact(Rect::from_center_size(handle, Vec2::splat(16.0)), egui::Id::unique(("flow-handle", &t.id)), Sense::drag());
                let h_hot = h_resp.hovered() || h_resp.dragged();
                painter.circle(handle, if h_hot { 6.0 } else { 4.5 }, theme::card(ui), Stroke::new(1.5, if h_hot { theme::strong(ui) } else { line_col }));
                h_resp.clone().on_hover_cursor(egui::CursorIcon::Crosshair).on_hover_text("Tarik ke tugas yang bergantung pada tugas ini");
                if h_resp.drag_started() {
                    vs.flow_link = Some(t.id.clone());
                }

                if resp.clicked() {
                    actions.push(Action::Open(t.id.clone()));
                }
                resp.on_hover_cursor(egui::CursorIcon::PointingHand);
            }

            // Garis sementara saat menarik dependensi
            if let Some(src) = vs.flow_link.clone() {
                let released = ui.ctx().input(|i| i.pointer.any_released());
                if let (Some(si), Some(p)) = (tasks.iter().position(|t| t.id == src), pointer) {
                    let n = layout.nodes.iter().position(|n| n.idx == si).unwrap_or(si);
                    let a = rect_of(n);
                    let p0 = pos2(a.right(), a.center().y);
                    let dx = ((p.x - p0.x) * 0.5).abs().max(30.0);
                    let pts = [p0, p0 + vec2(dx, 0.0), p - vec2(dx, 0.0), p];
                    painter.add(egui::epaint::CubicBezierShape::from_points_stroke(pts, false, Color32::TRANSPARENT, Stroke::new(2.0, theme::strong(ui))));
                }
                if released {
                    if let Some(i) = hovered_node {
                        let target = &tasks[layout.nodes[i].idx].id;
                        if *target != src {
                            actions.push(Action::AddDep { task: target.clone(), dep: src.clone() });
                        }
                    }
                    vs.flow_link = None;
                }
                ui.ctx().request_repaint();
            } else if let Some((from, to)) = edge_hit {
                let (a, b) = (tasks[layout.nodes[from].idx], tasks[layout.nodes[to].idx]);
                let clicked = ui.ctx().input(|i| i.pointer.primary_clicked());
                egui::Tooltip::always_open(ui.ctx().clone(), ui.layer_id(), egui::Id::unique("edge-tip"), egui::PopupAnchor::Pointer).show(|ui| {
                    ui.label(format!("{} → {}\nKlik untuk menghapus dependensi", a.title, b.title));
                });
                if clicked && hovered_node.is_none() {
                    actions.push(Action::RemoveDep { task: b.id.clone(), dep: a.id.clone() });
                }
            }
        });
        vs.flow_rect = scene_rect;
    });
}

fn arrow_head(p: &egui::Painter, tip: Pos2, col: Color32) {
    let tip = tip + vec2(6.0, 0.0);
    p.add(egui::Shape::convex_polygon(vec![tip, tip + vec2(-8.0, -4.5), tip + vec2(-8.0, 4.5)], col, Stroke::NONE));
}

fn bezier_dist(p: [Pos2; 4], q: Pos2) -> f32 {
    let mut best = f32::MAX;
    let mut prev = p[0];
    for i in 1..=24 {
        let t = i as f32 / 24.0;
        let u = 1.0 - t;
        let pt = (p[0].to_vec2() * (u * u * u) + p[1].to_vec2() * (3.0 * u * u * t) + p[2].to_vec2() * (3.0 * u * t * t) + p[3].to_vec2() * (t * t * t)).to_pos2();
        best = best.min(seg_dist(prev, pt, q));
        prev = pt;
    }
    best
}

fn seg_dist(a: Pos2, b: Pos2, q: Pos2) -> f32 {
    let ab = b - a;
    let t = if ab.length_sq() == 0.0 { 0.0 } else { ((q - a).dot(ab) / ab.length_sq()).clamp(0.0, 1.0) };
    (a + ab * t).distance(q)
}

// ---------------------------------------------------------------------------
// Panel edit tugas

pub fn editor(ui: &mut Ui, state: &State, id: &str, buf: &mut EditBuf, focus_title: bool, actions: &mut Vec<Action>) {
    let Some(orig) = state.task(id) else { return };
    if buf.id != id {
        *buf = EditBuf { id: id.to_owned(), tags: orig.tags.join(", "), due: orig.due.clone().unwrap_or_default(), new_sub: String::new() };
    }
    let mut t = orig.clone();

    ui.horizontal(|ui| {
        ui.label(RichText::new(project_label(state, orig)).small().color(theme::weak(ui)));
        ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
            if ui.small_button("✕").on_hover_text("Tutup (Esc)").clicked() {
                actions.push(Action::Close);
            }
        });
    });

    egui::ScrollArea::vertical().auto_shrink([false, false]).show(ui, |ui| {
        // Ikon halaman ala Notion: klik untuk memilih atau menghapus
        let icon_label = match t.icon.as_deref().filter(|i| !i.is_empty()) {
            Some(i) => RichText::new(i).size(30.0),
            None => RichText::new("+ Tambah ikon").small().color(theme::weak(ui)),
        };
        ui.menu_button(icon_label, |ui| {
            egui::Grid::new("icon-grid").spacing(vec2(2.0, 2.0)).show(ui, |ui| {
                for (i, e) in model::ICONS.iter().enumerate() {
                    let b = egui::Button::new(RichText::new(*e).size(18.0)).frame(false).min_size(vec2(28.0, 28.0));
                    if ui.add(b).clicked() {
                        t.icon = Some((*e).to_owned());
                        ui.close();
                    }
                    if i % 8 == 7 {
                        ui.end_row();
                    }
                }
            });
            if t.icon.is_some() {
                ui.separator();
                if ui.button("Hapus ikon").clicked() {
                    t.icon = None;
                    ui.close();
                }
            }
        });
        let title = ui.add(egui::TextEdit::multiline(&mut t.title).font(egui::FontId::proportional(19.0)).desired_rows(1).desired_width(f32::INFINITY).frame(egui::Frame::NONE).hint_text("Judul tugas"));
        if focus_title {
            title.request_focus();
            if let Some(mut st) = egui::TextEdit::load_state(ui.ctx(), title.id) {
                let all = egui::text::CCursorRange::two(egui::text::CCursor::new(0), egui::text::CCursor::new(t.title.chars().count()));
                st.cursor.set_char_range(Some(all));
                st.store(ui.ctx(), title.id);
            }
        }
        // Judul satu baris: Enter tidak menambah baris baru
        if t.title.contains('\n') {
            t.title = t.title.replace('\n', " ");
            title.surrender_focus();
        }
        ui.add_space(8.0);

        egui::Grid::new("editor-props").num_columns(2).spacing(vec2(12.0, 8.0)).show(ui, |ui| {
            ui.label(RichText::new("Status").color(theme::weak(ui)));
            egui::ComboBox::from_id_salt("ed-status").width(160.0).selected_text(t.status.label()).show_ui(ui, |ui| {
                for s in Status::ALL {
                    ui.selectable_value(&mut t.status, s, s.label());
                }
            });
            ui.end_row();

            ui.label(RichText::new("Prioritas").color(theme::weak(ui)));
            egui::ComboBox::from_id_salt("ed-prio").width(160.0).selected_text(t.priority.label()).show_ui(ui, |ui| {
                for p in Priority::ALL {
                    ui.selectable_value(&mut t.priority, p, p.label());
                }
            });
            ui.end_row();

            ui.label(RichText::new("Proyek").color(theme::weak(ui)));
            let cur = state.project(&t.project_id).map(|p| format!("{} {}", p.emoji, p.name)).unwrap_or_default();
            egui::ComboBox::from_id_salt("ed-project").width(160.0).selected_text(cur).show_ui(ui, |ui| {
                for p in &state.projects {
                    ui.selectable_value(&mut t.project_id, p.id.clone(), format!("{} {}", p.emoji, p.name));
                }
            });
            ui.end_row();

            ui.label(RichText::new("Tenggat").color(theme::weak(ui)));
            ui.vertical(|ui| {
                let r = ui.add(egui::TextEdit::singleline(&mut buf.due).hint_text("2026-12-31 atau besok, +3, jumat").desired_width(200.0));
                if r.changed() {
                    if buf.due.trim().is_empty() {
                        t.due = None;
                    } else if let Some(d) = model::parse_relative_date(buf.due.trim()) {
                        t.due = Some(model::fmt_date(d));
                    }
                }
                if r.lost_focus() {
                    buf.due = t.due.clone().unwrap_or_default();
                }
                ui.horizontal(|ui| {
                    let today = model::today();
                    for (label, days) in [("Hari ini", 0), ("Besok", 1), ("+1 minggu", 7)] {
                        if ui.small_button(label).clicked() {
                            t.due = Some(model::fmt_date(today + chrono::Duration::days(days)));
                            buf.due = t.due.clone().unwrap_or_default();
                        }
                    }
                    if t.due.is_some() && ui.small_button("Hapus").clicked() {
                        t.due = None;
                        buf.due.clear();
                    }
                });
                let (label, tone) = due_info(&t);
                if tone != DueTone::None {
                    ui.label(RichText::new(label).small().color(theme::due_color(ui, tone)));
                }
            });
            ui.end_row();

            ui.label(RichText::new("Berulang").color(theme::weak(ui)));
            egui::ComboBox::from_id_salt("ed-repeat").width(160.0).selected_text(t.repeat.label()).show_ui(ui, |ui| {
                for r in Repeat::ALL {
                    ui.selectable_value(&mut t.repeat, r, r.label());
                }
            });
            ui.end_row();

            ui.label(RichText::new("Label").color(theme::weak(ui)));
            let r = ui.add(egui::TextEdit::singleline(&mut buf.tags).hint_text("pisahkan dengan koma").desired_width(200.0));
            if r.changed() {
                t.tags = buf.tags.split(',').map(|s| s.trim().trim_start_matches('#').to_lowercase()).filter(|s| !s.is_empty()).collect();
                t.tags.dedup();
            }
            ui.end_row();
        });

        // Dependensi
        ui.add_space(14.0);
        theme::section_title(ui, "Bergantung pada");
        let mut remove_dep = None;
        for d in &orig.deps {
            if let Some(dt) = state.task(d) {
                ui.horizontal(|ui| {
                    theme::dot(ui, theme::rgb(dt.status.rgb()));
                    if ui.add(egui::Label::new(title_text(dt)).sense(Sense::click()).truncate()).clicked() {
                        actions.push(Action::Open(dt.id.clone()));
                    }
                    ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                        if ui.small_button("✕").on_hover_text("Hapus dependensi").clicked() {
                            remove_dep = Some(d.clone());
                        }
                    });
                });
            }
        }
        if let Some(d) = remove_dep {
            t.deps.retain(|x| *x != d);
        }
        let candidates: Vec<&Task> = state.tasks.iter().filter(|c| c.project_id == orig.project_id && !orig.deps.contains(&c.id) && !state.would_cycle(&orig.id, &c.id)).collect();
        if !candidates.is_empty() {
            egui::ComboBox::from_id_salt("ed-add-dep").width(ui.available_width().min(300.0)).selected_text("+ Tambah dependensi").show_ui(ui, |ui| {
                for c in candidates {
                    if ui.selectable_label(false, &c.title).clicked() {
                        t.deps.push(c.id.clone());
                    }
                }
            });
        }
        let blocks: Vec<&Task> = state.tasks.iter().filter(|x| x.deps.contains(&orig.id)).collect();
        if !blocks.is_empty() {
            ui.add_space(8.0);
            theme::section_title(ui, "Menahan tugas");
            for b in blocks {
                ui.horizontal(|ui| {
                    theme::dot(ui, theme::rgb(b.status.rgb()));
                    if ui.add(egui::Label::new(title_text(b)).sense(Sense::click()).truncate()).clicked() {
                        actions.push(Action::Open(b.id.clone()));
                    }
                });
            }
        }

        // Sub-tugas
        ui.add_space(14.0);
        let prog = t.subtask_progress().map(|(a, b)| format!("  {a}/{b}")).unwrap_or_default();
        theme::section_title(ui, &format!("Sub-tugas{prog}"));
        let mut remove_sub = None;
        for (i, s) in t.subtasks.iter_mut().enumerate() {
            ui.horizontal(|ui| {
                ui.checkbox(&mut s.done, "");
                ui.add(egui::TextEdit::singleline(&mut s.title).desired_width(ui.available_width() - 30.0).frame(egui::Frame::NONE));
                if ui.small_button("✕").clicked() {
                    remove_sub = Some(i);
                }
            });
        }
        if let Some(i) = remove_sub {
            t.subtasks.remove(i);
        }
        let r = ui.add(egui::TextEdit::singleline(&mut buf.new_sub).hint_text("+ Sub-tugas baru, lalu Enter").desired_width(f32::INFINITY));
        if r.lost_focus() && ui.input(|i| i.key_pressed(egui::Key::Enter)) && !buf.new_sub.trim().is_empty() {
            t.subtasks.push(Subtask { id: model::uid(), title: buf.new_sub.trim().to_owned(), done: false });
            buf.new_sub.clear();
            r.request_focus();
        }

        // Catatan
        ui.add_space(14.0);
        theme::section_title(ui, "Catatan");
        ui.add(egui::TextEdit::multiline(&mut t.notes).desired_rows(6).desired_width(f32::INFINITY).hint_text("Tulis catatan…"));

        ui.add_space(14.0);
        ui.horizontal(|ui| {
            if ui.button("Duplikat").clicked() {
                actions.push(Action::Duplicate(orig.id.clone()));
            }
            if ui.button(RichText::new("🗑 Hapus").color(theme::RED)).clicked() {
                actions.push(Action::Delete(orig.id.clone()));
            }
        });
        ui.add_space(6.0);
        let fmt_ts = |ms: i64| chrono::DateTime::from_timestamp_millis(ms).map(|d| d.with_timezone(&chrono::Local).format("%Y-%m-%d %H:%M").to_string()).unwrap_or_default();
        let mut meta = format!("Dibuat {}", fmt_ts(orig.created_at));
        if let Some(c) = orig.completed_at {
            meta.push_str(&format!(" · Selesai {}", fmt_ts(c)));
        }
        ui.label(RichText::new(meta).small().color(theme::weak(ui)));
    });

    if t != *orig {
        // Pindah proyek: buang dependensi lintas proyek
        if t.project_id != orig.project_id {
            let proj = t.project_id.clone();
            t.deps.retain(|d| state.task(d).is_some_and(|x| x.project_id == proj));
        }
        actions.push(Action::Update(t));
    }
}

