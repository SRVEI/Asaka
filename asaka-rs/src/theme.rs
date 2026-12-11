//! Tema monokrom (hitam/putih/abu) dengan warna hanya untuk makna:
//! status, prioritas, tenggat, dan jalur kritis.

use eframe::egui::{self, Color32, CornerRadius, RichText, Stroke, Theme, Ui, Visuals};

use crate::model::{DueTone, Priority, Status};

pub fn apply(ctx: &egui::Context, dark: bool) {
    ctx.set_theme(if dark { egui::ThemePreference::Dark } else { egui::ThemePreference::Light });
    ctx.set_visuals_of(Theme::Dark, visuals(true));
    ctx.set_visuals_of(Theme::Light, visuals(false));
    ctx.all_styles_mut(|s| {
        s.spacing.item_spacing = egui::vec2(8.0, 6.0);
        s.spacing.button_padding = egui::vec2(8.0, 4.0);
        s.spacing.interact_size.y = 24.0;
        s.interaction.tooltip_delay = 0.3;
        use egui::{FontFamily::Proportional, FontId, TextStyle};
        s.text_styles.insert(TextStyle::Heading, FontId::new(20.0, Proportional));
        s.text_styles.insert(TextStyle::Body, FontId::new(14.0, Proportional));
        s.text_styles.insert(TextStyle::Button, FontId::new(14.0, Proportional));
        s.text_styles.insert(TextStyle::Small, FontId::new(11.5, Proportional));
    });
}

fn visuals(dark: bool) -> Visuals {
    let mut v = if dark { Visuals::dark() } else { Visuals::light() };
    let g = |x: u8| Color32::from_gray(x);
    let (bg, panel, field, faint, line, text, weak, hover, active) = if dark {
        (g(8), g(14), g(22), g(18), g(38), g(232), g(150), g(34), g(52))
    } else {
        (g(250), g(244), g(255), g(238), g(214), g(20), g(110), g(228), g(210))
    };
    v.panel_fill = panel;
    v.window_fill = panel;
    v.extreme_bg_color = field;
    v.faint_bg_color = faint;
    v.window_stroke = Stroke::new(1.0, line);
    v.override_text_color = None;
    v.hyperlink_color = text;
    v.selection.bg_fill = if dark { g(70) } else { g(200) };
    v.selection.stroke = Stroke::new(1.0, text);
    let r = CornerRadius::same(6);
    v.window_corner_radius = CornerRadius::same(10);
    v.menu_corner_radius = r;
    for (w, fill) in [
        (&mut v.widgets.noninteractive, panel),
        (&mut v.widgets.inactive, faint),
        (&mut v.widgets.hovered, hover),
        (&mut v.widgets.active, active),
        (&mut v.widgets.open, hover),
    ] {
        w.bg_fill = fill;
        w.weak_bg_fill = fill;
        w.corner_radius = r;
        w.expansion = 0.0;
    }
    v.widgets.noninteractive.bg_stroke = Stroke::new(1.0, line);
    v.widgets.noninteractive.fg_stroke = Stroke::new(1.0, text);
    v.widgets.inactive.fg_stroke = Stroke::new(1.0, text);
    v.widgets.inactive.bg_stroke = Stroke::NONE;
    v.widgets.hovered.fg_stroke = Stroke::new(1.5, text);
    v.widgets.hovered.bg_stroke = Stroke::new(1.0, line);
    v.widgets.active.fg_stroke = Stroke::new(1.5, text);
    v.widgets.active.bg_stroke = Stroke::new(1.0, weak);
    v.widgets.open.fg_stroke = Stroke::new(1.0, text);
    let _ = bg;
    v
}

pub fn bg(ui: &Ui) -> Color32 {
    if ui.visuals().dark_mode { Color32::from_gray(8) } else { Color32::from_gray(250) }
}

pub fn card(ui: &Ui) -> Color32 {
    if ui.visuals().dark_mode { Color32::from_gray(18) } else { Color32::WHITE }
}

pub fn line(ui: &Ui) -> Color32 {
    ui.visuals().widgets.noninteractive.bg_stroke.color
}

pub fn weak(ui: &Ui) -> Color32 {
    if ui.visuals().dark_mode { Color32::from_gray(140) } else { Color32::from_gray(115) }
}

pub fn strong(ui: &Ui) -> Color32 {
    ui.visuals().widgets.noninteractive.fg_stroke.color
}

pub fn rgb(c: [u8; 3]) -> Color32 {
    Color32::from_rgb(c[0], c[1], c[2])
}

pub const RED: Color32 = Color32::from_rgb(0xef, 0x44, 0x44);
pub const AMBER: Color32 = Color32::from_rgb(0xf5, 0x9e, 0x0b);

pub fn due_color(ui: &Ui, tone: DueTone) -> Color32 {
    match tone {
        DueTone::Overdue => RED,
        DueTone::Soon => AMBER,
        _ => weak(ui),
    }
}

/// Titik berwarna + label status.
pub fn status_pill(ui: &mut Ui, s: Status) -> egui::Response {
    pill(ui, rgb(s.rgb()), s.label())
}

pub fn priority_pill(ui: &mut Ui, p: Priority) -> egui::Response {
    pill(ui, rgb(p.rgb()), p.label())
}

fn pill(ui: &mut Ui, color: Color32, text: &str) -> egui::Response {
    let fill = color.gamma_multiply(if ui.visuals().dark_mode { 0.18 } else { 0.14 });
    egui::Frame::new()
        .fill(fill)
        .corner_radius(CornerRadius::same(9))
        .inner_margin(egui::Margin::symmetric(7, 1))
        .show(ui, |ui| {
            ui.horizontal(|ui| {
                ui.spacing_mut().item_spacing.x = 5.0;
                dot(ui, color);
                ui.label(RichText::new(text).small().color(strong(ui)));
            });
        })
        .response
}

pub fn dot(ui: &mut Ui, color: Color32) {
    let (r, _) = ui.allocate_exact_size(egui::vec2(7.0, 7.0), egui::Sense::hover());
    ui.painter().circle_filled(r.center(), 3.5, color);
}

pub fn tag_chip(ui: &mut Ui, tag: &str) {
    egui::Frame::new()
        .stroke(Stroke::new(1.0, line(ui)))
        .corner_radius(CornerRadius::same(9))
        .inner_margin(egui::Margin::symmetric(6, 0))
        .show(ui, |ui| {
            ui.label(RichText::new(format!("#{tag}")).small().color(weak(ui)));
        });
}

pub fn section_title(ui: &mut Ui, text: &str) {
    ui.label(RichText::new(text.to_uppercase()).small().strong().color(weak(ui)));
}

/// Ikon jendela 64x64: lingkaran putih dengan tiga titik alur, di atas hitam.
pub fn app_icon() -> egui::IconData {
    const N: usize = 64;
    let mut rgba = vec![0u8; N * N * 4];
    let c = (N as f32 - 1.0) / 2.0;
    let nodes = [(18.0, 22.0), (32.0, 42.0), (46.0, 22.0)];
    for y in 0..N {
        for x in 0..N {
            let (fx, fy) = (x as f32, y as f32);
            let i = (y * N + x) * 4;
            // kotak membulat hitam
            let dx = (fx - c).abs() - (c - 12.0);
            let dy = (fy - c).abs() - (c - 12.0);
            let outside = (dx.max(0.0).powi(2) + dy.max(0.0).powi(2)).sqrt() + dx.max(dy).min(0.0) - 12.0;
            if outside > 0.5 {
                continue;
            }
            let mut v = 12u8;
            let near_node = nodes.iter().any(|&(nx, ny)| ((fx - nx).powi(2) + (fy - ny).powi(2)).sqrt() < 6.0);
            let near_edge = seg_dist(fx, fy, nodes[0], nodes[1]) < 1.6 || seg_dist(fx, fy, nodes[1], nodes[2]) < 1.6;
            if near_node || near_edge {
                v = 240;
            }
            rgba[i..i + 4].copy_from_slice(&[v, v, v, 255]);
        }
    }
    egui::IconData { rgba, width: N as u32, height: N as u32 }
}

fn seg_dist(px: f32, py: f32, a: (f32, f32), b: (f32, f32)) -> f32 {
    let (vx, vy) = (b.0 - a.0, b.1 - a.1);
    let t = (((px - a.0) * vx + (py - a.1) * vy) / (vx * vx + vy * vy)).clamp(0.0, 1.0);
    ((px - a.0 - t * vx).powi(2) + (py - a.1 - t * vy).powi(2)).sqrt()
}
