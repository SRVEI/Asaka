//! Model data. Format JSON sengaja sama dengan versi web (camelCase),
//! sehingga file ekspor dari versi web bisa diimpor langsung.

use chrono::{Datelike, Duration, Local, NaiveDate};
use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Status {
    Todo,
    Doing,
    Review,
    Done,
}

impl Status {
    pub const ALL: [Status; 4] = [Status::Todo, Status::Doing, Status::Review, Status::Done];

    pub fn label(self) -> &'static str {
        match self {
            Status::Todo => "Belum mulai",
            Status::Doing => "Dikerjakan",
            Status::Review => "Ditinjau",
            Status::Done => "Selesai",
        }
    }

    pub fn rgb(self) -> [u8; 3] {
        match self {
            Status::Todo => [0xa8, 0xa2, 0x9e],
            Status::Doing => [0x3b, 0x82, 0xf6],
            Status::Review => [0xf5, 0x9e, 0x0b],
            Status::Done => [0x10, 0xb9, 0x81],
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Priority {
    Low,
    Medium,
    High,
    Urgent,
}

impl Priority {
    /// Urut dari yang paling penting.
    pub const ALL: [Priority; 4] = [Priority::Urgent, Priority::High, Priority::Medium, Priority::Low];

    pub fn label(self) -> &'static str {
        match self {
            Priority::Urgent => "Mendesak",
            Priority::High => "Tinggi",
            Priority::Medium => "Sedang",
            Priority::Low => "Rendah",
        }
    }

    pub fn rank(self) -> u8 {
        match self {
            Priority::Urgent => 0,
            Priority::High => 1,
            Priority::Medium => 2,
            Priority::Low => 3,
        }
    }

    pub fn rgb(self) -> [u8; 3] {
        match self {
            Priority::Urgent => [0xef, 0x44, 0x44],
            Priority::High => [0xf9, 0x73, 0x16],
            Priority::Medium => [0x0e, 0xa5, 0xe9],
            Priority::Low => [0xa8, 0xa2, 0x9e],
        }
    }
}

/// Pengulangan tugas (fitur baru). Saat tugas berulang diselesaikan,
/// salinan berikutnya dibuat otomatis dengan tenggat yang digeser.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Repeat {
    #[default]
    None,
    Daily,
    Weekly,
    Monthly,
}

impl Repeat {
    pub const ALL: [Repeat; 4] = [Repeat::None, Repeat::Daily, Repeat::Weekly, Repeat::Monthly];

    pub fn label(self) -> &'static str {
        match self {
            Repeat::None => "Tidak berulang",
            Repeat::Daily => "Setiap hari",
            Repeat::Weekly => "Setiap minggu",
            Repeat::Monthly => "Setiap bulan",
        }
    }

    pub fn next(self, from: NaiveDate) -> Option<NaiveDate> {
        match self {
            Repeat::None => None,
            Repeat::Daily => Some(from + Duration::days(1)),
            Repeat::Weekly => Some(from + Duration::days(7)),
            Repeat::Monthly => {
                let (y, m) = if from.month() == 12 { (from.year() + 1, 1) } else { (from.year(), from.month() + 1) };
                // tanggal 31 -> hari terakhir bulan berikutnya
                (0..4).find_map(|back| NaiveDate::from_ymd_opt(y, m, from.day() - back))
            }
        }
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Subtask {
    pub id: String,
    pub title: String,
    pub done: bool,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Task {
    pub id: String,
    pub project_id: String,
    pub title: String,
    /// Emoji ikon halaman (sama dengan field `icon` di versi web)
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub icon: Option<String>,
    #[serde(default)]
    pub notes: String,
    pub status: Status,
    pub priority: Priority,
    /// Format yyyy-MM-dd
    #[serde(default)]
    pub due: Option<String>,
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default)]
    pub subtasks: Vec<Subtask>,
    /// ID tugas yang harus selesai lebih dulu
    #[serde(default)]
    pub deps: Vec<String>,
    pub created_at: i64,
    #[serde(default)]
    pub completed_at: Option<i64>,
    #[serde(default, skip_serializing_if = "is_no_repeat")]
    pub repeat: Repeat,
}

fn is_no_repeat(r: &Repeat) -> bool {
    *r == Repeat::None
}

impl Task {
    pub fn new(project_id: &str, title: &str) -> Self {
        Task {
            id: uid(),
            project_id: project_id.to_owned(),
            title: title.to_owned(),
            icon: None,
            notes: String::new(),
            status: Status::Todo,
            priority: Priority::Medium,
            due: None,
            tags: Vec::new(),
            subtasks: Vec::new(),
            deps: Vec::new(),
            created_at: now_ms(),
            completed_at: None,
            repeat: Repeat::None,
        }
    }

    /// Judul dengan ikon di depannya (jika ada), untuk daftar dan kartu.
    pub fn display_title(&self) -> String {
        match self.icon.as_deref().filter(|i| !i.is_empty()) {
            Some(i) => format!("{i}  {}", self.title),
            None => self.title.clone(),
        }
    }

    pub fn due_date(&self) -> Option<NaiveDate> {
        self.due.as_deref().and_then(parse_date)
    }

    pub fn is_done(&self) -> bool {
        self.status == Status::Done
    }

    pub fn subtask_progress(&self) -> Option<(usize, usize)> {
        if self.subtasks.is_empty() {
            None
        } else {
            Some((self.subtasks.iter().filter(|s| s.done).count(), self.subtasks.len()))
        }
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Project {
    pub id: String,
    pub name: String,
    #[serde(default = "default_emoji")]
    pub emoji: String,
}

fn default_emoji() -> String {
    "📁".into()
}

/// Pilihan ikon untuk tugas dan proyek (tanpa variation selector supaya
/// tampil benar dengan font emoji bawaan egui).
pub const ICONS: &[&str] = &[
    "📁", "📄", "📝", "📌", "📎", "📊", "📈", "📅", "⏰", "✅", "🎯", "🧩", "🔧", "🔬", "🧪", "💡",
    "🚀", "🔥", "⭐", "✨", "🧠", "🎨", "💻", "📱", "🔒", "🐛", "🌐", "📣", "🌿", "🌱", "🏠", "📚",
    "🎓", "💪", "🏃", "🍳", "☕", "🎵", "🎮", "💰", "🛒", "❤", "🔴", "🟢", "🔵", "🟡", "❗", "❓",
];

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct State {
    pub projects: Vec<Project>,
    pub tasks: Vec<Task>,
}

impl State {
    pub fn task(&self, id: &str) -> Option<&Task> {
        self.tasks.iter().find(|t| t.id == id)
    }

    pub fn project(&self, id: &str) -> Option<&Project> {
        self.projects.iter().find(|p| p.id == id)
    }

    /// Tugas terblokir: belum selesai dan ada dependensi yang belum selesai.
    pub fn is_blocked(&self, task: &Task) -> bool {
        !task.is_done() && task.deps.iter().any(|d| self.task(d).is_some_and(|t| !t.is_done()))
    }

    /// Menambah dependensi `task_id -> dep_id` membuat siklus jika dep_id
    /// (secara transitif) bergantung pada task_id.
    pub fn would_cycle(&self, task_id: &str, dep_id: &str) -> bool {
        if task_id == dep_id {
            return true;
        }
        let mut seen = std::collections::HashSet::new();
        let mut stack = vec![dep_id.to_owned()];
        while let Some(cur) = stack.pop() {
            if cur == task_id {
                return true;
            }
            if !seen.insert(cur.clone()) {
                continue;
            }
            if let Some(t) = self.task(&cur) {
                stack.extend(t.deps.iter().cloned());
            }
        }
        false
    }

    /// Validasi ringan setelah impor: buang dependensi ke tugas yang tidak ada
    /// dan tugas yang proyeknya hilang.
    pub fn sanitize(&mut self) {
        let projects: std::collections::HashSet<String> = self.projects.iter().map(|p| p.id.clone()).collect();
        self.tasks.retain(|t| projects.contains(&t.project_id));
        let ids: std::collections::HashSet<String> = self.tasks.iter().map(|t| t.id.clone()).collect();
        for t in &mut self.tasks {
            let own = t.id.clone();
            t.deps.retain(|d| ids.contains(d) && *d != own);
            t.deps.dedup();
        }
    }
}

// ---------------------------------------------------------------------------

pub fn now_ms() -> i64 {
    Local::now().timestamp_millis()
}

pub fn today() -> NaiveDate {
    Local::now().date_naive()
}

pub fn parse_date(s: &str) -> Option<NaiveDate> {
    NaiveDate::parse_from_str(s.trim(), "%Y-%m-%d").ok()
}

pub fn fmt_date(d: NaiveDate) -> String {
    d.format("%Y-%m-%d").to_string()
}

const MONTHS: [&str; 12] = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

pub fn short_date(d: NaiveDate) -> String {
    format!("{} {}", d.day(), MONTHS[d.month0() as usize])
}

/// ID acak pendek tanpa dependensi tambahan.
pub fn uid() -> String {
    use std::sync::atomic::{AtomicU64, Ordering};
    static COUNTER: AtomicU64 = AtomicU64::new(0);
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_nanos() as u64)
        .unwrap_or(0);
    let c = COUNTER.fetch_add(1, Ordering::Relaxed);
    // splitmix64 untuk menyebar bit
    let mut x = nanos ^ c.wrapping_mul(0x9E37_79B9_7F4A_7C15) ^ (std::process::id() as u64).rotate_left(32);
    x = (x ^ (x >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
    x = (x ^ (x >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
    x ^= x >> 31;
    const ALPHA: &[u8] = b"0123456789abcdefghijklmnopqrstuvwxyz";
    (0..8).map(|i| ALPHA[((x >> (i * 6)) % 36) as usize] as char).collect()
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum DueTone {
    None,
    Overdue,
    Soon,
    Ok,
}

pub fn due_info(task: &Task) -> (String, DueTone) {
    let Some(date) = task.due_date() else { return (String::new(), DueTone::None) };
    let short = short_date(date);
    if task.is_done() {
        return (short, DueTone::Ok);
    }
    let diff = (date - today()).num_days();
    match diff {
        d if d < 0 => (format!("Terlambat {} hr", -d), DueTone::Overdue),
        0 => ("Hari ini".into(), DueTone::Soon),
        1 => ("Besok".into(), DueTone::Soon),
        d => (short, if d <= 3 { DueTone::Soon } else { DueTone::Ok }),
    }
}

// ---------------------------------------------------------------------------

/// Data awal saat aplikasi pertama kali dibuka.
pub fn seed() -> State {
    let iso = |n: i64| fmt_date(today() + Duration::days(n));
    let mk = |id: &str, pid: &str, title: &str, status: Status, priority: Priority, due: Option<i64>, deps: &[&str], tags: &[&str], subs: &[&str]| {
        let done = status == Status::Done;
        Task {
            id: id.into(),
            project_id: pid.into(),
            title: title.into(),
            icon: None,
            notes: String::new(),
            status,
            priority,
            due: due.map(iso),
            tags: tags.iter().map(|s| s.to_string()).collect(),
            subtasks: subs
                .iter()
                .enumerate()
                .map(|(i, s)| Subtask { id: format!("{id}-s{i}"), title: s.to_string(), done: done || (status == Status::Doing && i == 0) })
                .collect(),
            deps: deps.iter().map(|s| s.to_string()).collect(),
            created_at: now_ms(),
            completed_at: done.then(now_ms),
            repeat: Repeat::None,
        }
    };
    use Priority::*;
    use Status::*;
    let mut daily = mk("a1", "p2", "Rapikan jadwal minggu ini", Doing, Medium, Some(0), &[], &["rutin"], &[]);
    daily.repeat = Repeat::Weekly;
    State {
        projects: vec![
            Project { id: "p1".into(), name: "Peluncuran Aplikasi".into(), emoji: "🚀".into() },
            Project { id: "p2".into(), name: "Pribadi".into(), emoji: "🌿".into() },
        ],
        tasks: vec![
            mk("t1", "p1", "Riset pengguna", Done, High, Some(-12), &[], &["riset"], &[]),
            mk("t2", "p1", "Susun spesifikasi produk", Done, High, Some(-8), &["t1"], &["produk"], &[]),
            mk("t3", "p1", "Desain UI/UX", Doing, High, Some(2), &["t2"], &["desain"], &["Wireframe", "Prototipe", "Review desain"]),
            mk("t4", "p1", "Setup backend dan database", Doing, Urgent, Some(1), &["t2"], &["backend"], &["Skema database", "Autentikasi"]),
            mk("t5", "p1", "Bangun API", Todo, High, Some(6), &["t4"], &["backend"], &[]),
            mk("t6", "p1", "Implementasi frontend", Todo, Medium, Some(10), &["t3", "t5"], &["frontend"], &[]),
            mk("t7", "p1", "Pengujian dan QA", Todo, Medium, Some(13), &["t6"], &["qa"], &[]),
            mk("t8", "p1", "Tulis dokumentasi", Todo, Low, Some(12), &["t5"], &["docs"], &[]),
            mk("t9", "p1", "Peluncuran", Todo, Urgent, Some(16), &["t7", "t8"], &["rilis"], &[]),
            daily,
            mk("a2", "p2", "Baca satu bab buku", Todo, Low, Some(3), &[], &[], &[]),
        ],
    }
}

// ---------------------------------------------------------------------------

/// Tambah cepat (fitur baru): "Beli susu #rumah !tinggi @besok".
/// `#label`, `!prioritas` (mendesak/tinggi/sedang/rendah atau 1-4),
/// `@tanggal` (hariini, besok, lusa, senin..minggu, +3, 2026-12-31).
pub struct QuickAdd {
    pub title: String,
    pub tags: Vec<String>,
    pub priority: Option<Priority>,
    pub due: Option<NaiveDate>,
}

pub fn parse_quick_add(input: &str) -> QuickAdd {
    let mut words = Vec::new();
    let mut q = QuickAdd { title: String::new(), tags: Vec::new(), priority: None, due: None };
    for w in input.split_whitespace() {
        if let Some(tag) = w.strip_prefix('#').filter(|s| !s.is_empty()) {
            q.tags.push(tag.to_lowercase());
        } else if let Some(p) = w.strip_prefix('!').and_then(parse_priority) {
            q.priority = Some(p);
        } else if let Some(d) = w.strip_prefix('@').and_then(parse_relative_date) {
            q.due = Some(d);
        } else {
            words.push(w);
        }
    }
    q.title = words.join(" ");
    q
}

fn parse_priority(s: &str) -> Option<Priority> {
    Some(match s.to_lowercase().as_str() {
        "1" | "mendesak" | "urgent" => Priority::Urgent,
        "2" | "tinggi" | "high" => Priority::High,
        "3" | "sedang" | "medium" => Priority::Medium,
        "4" | "rendah" | "low" => Priority::Low,
        _ => return None,
    })
}

pub fn parse_relative_date(s: &str) -> Option<NaiveDate> {
    let t = today();
    let s = s.to_lowercase();
    let days = match s.as_str() {
        "hariini" | "today" | "hari-ini" => 0,
        "besok" | "tomorrow" => 1,
        "lusa" => 2,
        _ => {
            if let Some(n) = s.strip_prefix('+').and_then(|n| n.parse::<i64>().ok()) {
                n
            } else if let Some(wd) = weekday(&s) {
                let cur = t.weekday().num_days_from_monday() as i64;
                let want = wd as i64;
                let d = (want - cur).rem_euclid(7);
                if d == 0 { 7 } else { d }
            } else {
                return parse_date(&s);
            }
        }
    };
    Some(t + Duration::days(days))
}

fn weekday(s: &str) -> Option<u32> {
    Some(match s {
        "senin" => 0,
        "selasa" => 1,
        "rabu" => 2,
        "kamis" => 3,
        "jumat" => 4,
        "sabtu" => 5,
        "minggu" => 6,
        _ => return None,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn quick_add_parses_tokens() {
        let q = parse_quick_add("Beli susu #rumah !tinggi @besok");
        assert_eq!(q.title, "Beli susu");
        assert_eq!(q.tags, vec!["rumah"]);
        assert_eq!(q.priority, Some(Priority::High));
        assert_eq!(q.due, Some(today() + Duration::days(1)));
    }

    #[test]
    fn monthly_repeat_clamps_end_of_month() {
        let d = NaiveDate::from_ymd_opt(2026, 1, 31).unwrap();
        assert_eq!(Repeat::Monthly.next(d), NaiveDate::from_ymd_opt(2026, 2, 28));
        let d = NaiveDate::from_ymd_opt(2026, 12, 15).unwrap();
        assert_eq!(Repeat::Monthly.next(d), NaiveDate::from_ymd_opt(2027, 1, 15));
    }

    #[test]
    fn cycle_detection() {
        let s = seed();
        // t9 bergantung (transitif) pada t1, jadi t1 -> t9 membentuk siklus
        assert!(s.would_cycle("t1", "t9"));
        assert!(!s.would_cycle("t9", "a2"));
        assert!(s.would_cycle("t1", "t1"));
    }

    #[test]
    fn web_export_roundtrip() {
        let json = r#"{"projects":[{"id":"p1","name":"X","emoji":"🚀"}],"tasks":[{"id":"t1","projectId":"p1","title":"A","notes":"","status":"doing","priority":"urgent","due":null,"tags":[],"subtasks":[],"deps":[],"createdAt":1,"completedAt":null}]}"#;
        let s: State = serde_json::from_str(json).unwrap();
        assert_eq!(s.tasks[0].status, Status::Doing);
        assert_eq!(s.tasks[0].repeat, Repeat::None);
        let out = serde_json::to_string(&s).unwrap();
        assert!(out.contains("\"projectId\"") && !out.contains("repeat"));
    }

    #[test]
    fn icon_roundtrips_with_web_and_is_optional() {
        let json = r#"{"projects":[{"id":"p1","name":"X","emoji":"🚀"}],"tasks":[{"id":"t1","projectId":"p1","title":"A","icon":"🎨","status":"todo","priority":"low","createdAt":1}]}"#;
        let s: State = serde_json::from_str(json).unwrap();
        assert_eq!(s.tasks[0].icon.as_deref(), Some("🎨"));
        assert_eq!(s.tasks[0].display_title(), "🎨  A");
        assert!(serde_json::to_string(&s).unwrap().contains("\"icon\":\"🎨\""));
        let plain = Task::new("p1", "B");
        assert_eq!(plain.display_title(), "B");
        assert!(!serde_json::to_string(&plain).unwrap().contains("icon"));
    }

    #[test]
    fn uid_is_unique() {
        let a: std::collections::HashSet<String> = (0..1000).map(|_| uid()).collect();
        assert_eq!(a.len(), 1000);
    }
}
