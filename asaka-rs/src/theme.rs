//! Tema ala Positivus: latar hitam pekat, kartu biru-arang (#191a23),
//! aksen hijau limau (#b9ff66). Warna fungsional tetap dipakai untuk makna:
//! status, prioritas, tenggat, dan jalur kritis.

use eframe::egui::{self, Color32, CornerRadius, RichText, Stroke, Theme, Ui, Visuals};

use crate::model::{DueTone, Priority, Status};

// ----- Palet Positivus -------------------------------------------------------
const BLACK: Color32 = Color32::from_rgb(0x00, 0x00, 0x00);
const DARK: Color32 = Color32::from_rgb(0x19, 0x1a, 0x23);
const INK: Color32 = Color32::from_rgb(0x12, 0x13, 0x1a);
const CARD: Color32 = Color32::from_rgb(0x1f, 0x21, 0x2c);
const HOVER: Color32 = Color32::from_rgb(0x2c, 0x2f, 0x3d);
const LINE_DARK: Color32 = Color32::from_rgb(0x30, 0x33, 0x42);
const LIME: Color32 = Color32::from_rgb(0xb9, 0xff, 0x66);
const WHITE: Color32 = Color32::from_rgb(0xff, 0xff, 0xff);
const TEXT_DARK: Color32 = Color32::from_rgb(0xe8, 0xea, 0xf0);
const TEXT_DIM: Color32 = Color32::from_rgb(0xa0, 0xa3, 0xb0);

// Light Positivus palette
const PAPER: Color32 = Color32::from_rgb(0xf3, 0xf3, 0xf3);
const LINE_LIGHT: Color32 = Color32::from_rgb(0x19, 0x1a, 0x23);
const TEXT_LIGHT_DIM: Color32 = Color32::from_rgb(0x5a, 0x5d, 0x6e);

pub fn apply(ctx: &egui::Context, dark: bool) {
    ctx.set_theme(if dark { egui::ThemePreference::Dark } else { egui::ThemePreference::Light });
    ctx.set_visuals_of(Theme::Dark, visuals(true));
    ctx.set_visuals_of(Theme::Light, visuals(false));
    ctx.all_styles_mut(|s| {
        s.spacing.item_spacing = egui::vec2(8.0, 6.0);
        s.spacing.button_padding = egui::vec2(10.0, 5.0);
        s.spacing.interact_size.y = 26.0;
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
    v.override_text_color = None;
    let r = CornerRadius::same(9);
    v.window_corner_radius = CornerRadius::same(12);
    v.menu_corner_radius = r;

    if dark {
        v.panel_fill = DARK;
        v.window_fill = DARK;
        v.extreme_bg_color = CARD;
        v.faint_bg_color = INK;
        v.window_stroke = Stroke::new(1.0, LINE_DARK);
        v.hyperlink_color = LIME;
        v.selection.bg_fill = LIME;
        v.selection.stroke = Stroke::new(1.0, BLACK);

        for (w, fill) in [
            (&mut v.widgets.noninteractive, DARK),
            (&mut v.widgets.inactive, CARD),
            (&mut v.widgets.hovered, HOVER),
            (&mut v.widgets.active, LIME),
            (&mut v.widgets.open, HOVER),
        ] {
            w.bg_fill = fill;
            w.weak_bg_fill = fill;
            w.corner_radius = r;
            w.expansion = 0.0;
        }
        v.widgets.noninteractive.bg_stroke = Stroke::new(1.0, LINE_DARK);
        v.widgets.noninteractive.fg_stroke = Stroke::new(1.0, TEXT_DARK);
        v.widgets.inactive.fg_stroke = Stroke::new(1.0, TEXT_DARK);
        v.widgets.inactive.bg_stroke = Stroke::NONE;
        v.widgets.hovered.fg_stroke = Stroke::new(1.5, LIME);
        v.widgets.hovered.bg_stroke = Stroke::new(1.0, LIME);
        v.widgets.active.fg_stroke = Stroke::new(1.5, BLACK);
        v.widgets.active.bg_stroke = Stroke::NONE;
        v.widgets.open.fg_stroke = Stroke::new(1.0, TEXT_DARK);
    } else {
        v.panel_fill = PAPER;
        v.window_fill = WHITE;
        v.extreme_bg_color = WHITE;
        v.faint_bg_color = PAPER;
        v.window_stroke = Stroke::new(1.0, LINE_LIGHT);
        v.hyperlink_color = LINE_LIGHT;
        v.selection.bg_fill = LIME;
        v.selection.stroke = Stroke::new(1.0, BLACK);

        for (w, fill) in [
            (&mut v.widgets.noninteractive, WHITE),
            (&mut v.widgets.inactive, WHITE),
            (&mut v.widgets.hovered, PAPER),
            (&mut v.widgets.active, LINE_LIGHT),
            (&mut v.widgets.open, PAPER),
        ] {
            w.bg_fill = fill;
            w.weak_bg_fill = fill;
            w.corner_radius = r;
            w.expansion = 0.0;
        }
        v.widgets.noninteractive.bg_stroke = Stroke::new(1.0, LINE_LIGHT);
        v.widgets.noninteractive.fg_stroke = Stroke::new(1.0, LINE_LIGHT);
        v.widgets.inactive.fg_stroke = Stroke::new(1.0, LINE_LIGHT);
        v.widgets.inactive.bg_stroke = Stroke::NONE;
        v.widgets.hovered.fg_stroke = Stroke::new(1.5, BLACK);
        v.widgets.hovered.bg_stroke = Stroke::new(1.0, LIME);
        v.widgets.active.fg_stroke = Stroke::new(1.5, WHITE);
        v.widgets.active.bg_stroke = Stroke::NONE;
        v.widgets.open.fg_stroke = Stroke::new(1.0, LINE_LIGHT);
    }
    v
}

pub fn bg(ui: &Ui) -> Color32 {
    if ui.visuals().dark_mode { BLACK } else { PAPER }
}

pub fn card(ui: &Ui) -> Color32 {
    if ui.visuals().dark_mode { DARK } else { WHITE }
}

pub fn line(ui: &Ui) -> Color32 {
    ui.visuals().widgets.noninteractive.bg_stroke.color
}

pub fn weak(ui: &Ui) -> Color32 {
    if ui.visuals().dark_mode { TEXT_DIM } else { TEXT_LIGHT_DIM }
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
    let fill = color.gamma_multiply(if ui.visuals().dark_mode { 0.22 } else { 0.16 });
    egui::Frame::new()
        .fill(fill)
        .corner_radius(CornerRadius::same(9))
        .inner_margin(egui::Margin::symmetric(8, 2))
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

/// Ikon jendela 64x64 ala Positivus: kotak hitam membulat dengan tiga titik
/// alur hijau limau.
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
            let near_node = nodes.iter().any(|&(nx, ny)| ((fx - nx).powi(2) + (fy - ny).powi(2)).sqrt() < 6.0);
            let near_edge = seg_dist(fx, fy, nodes[0], nodes[1]) < 1.6 || seg_dist(fx, fy, nodes[1], nodes[2]) < 1.6;
            let (r, g, b) = if near_node || near_edge {
                (0xb9, 0xff, 0x66)
            } else {
                (0x0f, 0x10, 0x16)
            };
            rgba[i..i + 4].copy_from_slice(&[r, g, b, 255]);
        }
    }
    egui::IconData { rgba, width: N as u32, height: N as u32 }
}

fn seg_dist(px: f32, py: f32, a: (f32, f32), b: (f32, f32)) -> f32 {
    let (vx, vy) = (b.0 - a.0, b.1 - a.1);
    let t = (((px - a.0) * vx + (py - a.1) * vy) / (vx * vx + vy * vy)).clamp(0.0, 1.0);
    ((px - a.0 - t * vx).powi(2) + (py - a.1 - t * vy).powi(2)).sqrt()
}
