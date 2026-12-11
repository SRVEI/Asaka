//! Penyimpanan lokal: satu file JSON di folder data pengguna, ditulis secara
//! atomik, dengan backup harian bergilir dan riwayat undo/redo di memori.

use std::fs;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

use crate::model::{self, Project, Repeat, State, Status, Task, now_ms};

const HISTORY_LIMIT: usize = 100;
const MERGE_WINDOW: Duration = Duration::from_millis(1200);
const SAVE_DELAY: Duration = Duration::from_millis(400);
const BACKUPS_KEPT: usize = 14;

pub struct Store {
    pub state: State,
    past: Vec<State>,
    future: Vec<State>,
    last_key: String,
    last_at: Option<Instant>,
    dirty_since: Option<Instant>,
    /// Bertambah setiap kali state berubah; dipakai untuk cache turunan.
    pub revision: u64,
    pub data_file: PathBuf,
    pub load_note: Option<String>,
}

/// Lokasi data. Mode portabel: jika ada file `asaka-data.json` atau folder
/// `asaka-data` di samping executable, data disimpan di sana (cocok untuk
/// flashdisk di Windows). Selain itu pakai folder data standar OS.
pub fn data_dir() -> PathBuf {
    if let Ok(exe) = std::env::current_exe()
        && let Some(dir) = exe.parent()
    {
        let portable = dir.join("asaka-data");
        if portable.is_dir() {
            return portable;
        }
    }
    if let Some(dirs) = directories::ProjectDirs::from("", "", "asaka") {
        return dirs.data_dir().to_path_buf();
    }
    PathBuf::from(".asaka")
}

impl Store {
    pub fn open() -> Self {
        let dir = data_dir();
        let data_file = dir.join("data.json");
        let (state, load_note) = match fs::read_to_string(&data_file) {
            Ok(raw) => match serde_json::from_str::<State>(&raw) {
                Ok(mut s) => {
                    s.sanitize();
                    (s, None)
                }
                Err(e) => {
                    // Jangan menimpa data rusak: simpan salinannya dulu
                    let broken = dir.join(format!("data.rusak-{}.json", now_ms()));
                    let _ = fs::copy(&data_file, &broken);
                    let restored = latest_backup(&dir).and_then(|p| fs::read_to_string(p).ok()).and_then(|r| serde_json::from_str::<State>(&r).ok());
                    let note = format!("File data tidak bisa dibaca ({e}). Salinannya disimpan di {}.", broken.display());
                    match restored {
                        Some(s) => (s, Some(format!("{note} Data dipulihkan dari backup terakhir."))),
                        None => (model::seed(), Some(note)),
                    }
                }
            },
            Err(_) => (model::seed(), None),
        };
        let mut store = Store {
            state,
            past: Vec::new(),
            future: Vec::new(),
            last_key: String::new(),
            last_at: None,
            dirty_since: None,
            revision: 0,
            data_file,
            load_note,
        };
        if !store.data_file.exists() {
            store.dirty_since = Some(Instant::now());
        }
        store
    }

    // ----- riwayat ---------------------------------------------------------

    /// Simpan state baru. `key` yang sama dalam jendela waktu singkat digabung
    /// jadi satu langkah undo, supaya mengetik tidak tercatat per huruf.
    fn commit(&mut self, next: State, key: &str) {
        if next == self.state {
            return;
        }
        let now = Instant::now();
        let merge = !key.is_empty() && key == self.last_key && self.last_at.is_some_and(|t| now - t < MERGE_WINDOW);
        let prev = std::mem::replace(&mut self.state, next);
        if !merge {
            self.past.push(prev);
            if self.past.len() > HISTORY_LIMIT {
                self.past.remove(0);
            }
        }
        self.future.clear();
        self.last_key = key.to_owned();
        self.last_at = Some(now);
        self.touch();
    }

    fn touch(&mut self) {
        self.revision += 1;
        self.dirty_since.get_or_insert_with(Instant::now);
    }

    pub fn undo(&mut self) -> bool {
        let Some(prev) = self.past.pop() else { return false };
        self.future.push(std::mem::replace(&mut self.state, prev));
        self.last_key.clear();
        self.touch();
        true
    }

    pub fn redo(&mut self) -> bool {
        let Some(next) = self.future.pop() else { return false };
        self.past.push(std::mem::replace(&mut self.state, next));
        self.last_key.clear();
        self.touch();
        true
    }

    pub fn can_undo(&self) -> bool {
        !self.past.is_empty()
    }

    pub fn can_redo(&self) -> bool {
        !self.future.is_empty()
    }

    // ----- aksi ------------------------------------------------------------

    pub fn add_task(&mut self, task: Task) -> String {
        let id = task.id.clone();
        let mut next = self.state.clone();
        next.tasks.push(task);
        self.commit(next, "");
        id
    }

    /// Ganti satu tugas dengan versi barunya. Mengurus `completedAt` dan
    /// tugas berulang. Mengembalikan judul salinan berikutnya jika dibuat.
    pub fn update_task(&mut self, updated: Task) -> Option<String> {
        let Some(pos) = self.state.tasks.iter().position(|t| t.id == updated.id) else { return None };
        let old = &self.state.tasks[pos];
        let only_text = old.status == updated.status
            && old.priority == updated.priority
            && old.due == updated.due
            && old.deps == updated.deps
            && old.subtasks.len() == updated.subtasks.len()
            && old.repeat == updated.repeat
            && old.project_id == updated.project_id;
        let key = if only_text { format!("text:{}", updated.id) } else { String::new() };
        let status_changed = old.status != updated.status;

        let mut next = self.state.clone();
        let mut task = updated;
        let mut spawned = None;
        if status_changed {
            task.completed_at = (task.status == Status::Done).then(now_ms);
            if task.status == Status::Done && task.repeat != Repeat::None {
                let base = task.due_date().unwrap_or_else(model::today).max(model::today());
                if let Some(next_due) = task.repeat.next(base) {
                    let mut copy = task.clone();
                    copy.id = model::uid();
                    copy.status = Status::Todo;
                    copy.completed_at = None;
                    copy.created_at = now_ms();
                    copy.due = Some(model::fmt_date(next_due));
                    for s in &mut copy.subtasks {
                        s.done = false;
                        s.id = model::uid();
                    }
                    // Hanya salinan baru yang tetap berulang
                    task.repeat = Repeat::None;
                    spawned = Some(format!("{} ({})", copy.title, model::short_date(next_due)));
                    next.tasks.push(copy);
                }
            }
        }
        next.tasks[pos] = task;
        self.commit(next, &key);
        spawned
    }

    pub fn set_status(&mut self, id: &str, status: Status) -> Option<String> {
        let mut t = self.state.task(id)?.clone();
        t.status = status;
        self.update_task(t)
    }

    /// Tambah dependensi; ditolak jika membentuk siklus.
    pub fn add_dep(&mut self, task_id: &str, dep_id: &str) -> Result<(), &'static str> {
        if self.state.would_cycle(task_id, dep_id) {
            return Err("Dependensi itu akan membentuk lingkaran");
        }
        let mut t = self.state.task(task_id).ok_or("Tugas tidak ditemukan")?.clone();
        if t.deps.iter().any(|d| d == dep_id) {
            return Err("Dependensi sudah ada");
        }
        t.deps.push(dep_id.to_owned());
        self.update_task(t);
        Ok(())
    }

    pub fn remove_dep(&mut self, task_id: &str, dep_id: &str) {
        if let Some(t) = self.state.task(task_id) {
            let mut t = t.clone();
            t.deps.retain(|d| d != dep_id);
            self.update_task(t);
        }
    }

    pub fn remove_task(&mut self, id: &str) {
        let mut next = self.state.clone();
        next.tasks.retain(|t| t.id != id);
        for t in &mut next.tasks {
            t.deps.retain(|d| d != id);
        }
        self.commit(next, "");
    }

    pub fn duplicate_task(&mut self, id: &str) -> Option<String> {
        let mut copy = self.state.task(id)?.clone();
        copy.id = model::uid();
        copy.title = format!("{} (salinan)", copy.title);
        copy.status = Status::Todo;
        copy.completed_at = None;
        copy.created_at = now_ms();
        for s in &mut copy.subtasks {
            s.id = model::uid();
            s.done = false;
        }
        Some(self.add_task(copy))
    }

    pub fn add_project(&mut self, name: &str, emoji: &str) -> String {
        let p = Project { id: model::uid(), name: name.to_owned(), emoji: emoji.to_owned() };
        let id = p.id.clone();
        let mut next = self.state.clone();
        next.projects.push(p);
        self.commit(next, "");
        id
    }

    pub fn update_project(&mut self, p: Project) {
        let mut next = self.state.clone();
        if let Some(slot) = next.projects.iter_mut().find(|x| x.id == p.id) {
            let key = format!("project:{}", p.id);
            *slot = p;
            self.commit(next, &key);
        }
    }

    pub fn remove_project(&mut self, id: &str) {
        let mut next = self.state.clone();
        let gone: Vec<String> = next.tasks.iter().filter(|t| t.project_id == id).map(|t| t.id.clone()).collect();
        next.projects.retain(|p| p.id != id);
        next.tasks.retain(|t| t.project_id != id);
        for t in &mut next.tasks {
            t.deps.retain(|d| !gone.contains(d));
        }
        self.commit(next, "");
    }

    /// Hapus semua tugas yang sudah selesai di cakupan tertentu.
    pub fn clear_done(&mut self, project: Option<&str>) -> usize {
        let mut next = self.state.clone();
        let gone: Vec<String> = next
            .tasks
            .iter()
            .filter(|t| t.is_done() && project.is_none_or(|p| t.project_id == p))
            .map(|t| t.id.clone())
            .collect();
        if gone.is_empty() {
            return 0;
        }
        next.tasks.retain(|t| !gone.contains(&t.id));
        for t in &mut next.tasks {
            t.deps.retain(|d| !gone.contains(d));
        }
        self.commit(next, "");
        gone.len()
    }

    pub fn replace_all(&mut self, mut next: State) {
        next.sanitize();
        self.commit(next, "");
    }

    pub fn reset(&mut self) {
        self.commit(model::seed(), "");
    }

    // ----- penyimpanan -----------------------------------------------------

    /// Dipanggil tiap frame: simpan jika ada perubahan yang sudah "tenang".
    /// Mengembalikan waktu tunggu yang dibutuhkan sebelum penyimpanan berikutnya.
    pub fn autosave(&mut self) -> Result<Option<Duration>, String> {
        let Some(since) = self.dirty_since else { return Ok(None) };
        let waited = since.elapsed();
        if waited < SAVE_DELAY {
            return Ok(Some(SAVE_DELAY - waited));
        }
        self.save_now().map(|_| None)
    }

    pub fn save_now(&mut self) -> Result<(), String> {
        if self.dirty_since.is_none() {
            return Ok(());
        }
        let json = serde_json::to_string_pretty(&self.state).map_err(|e| e.to_string())?;
        write_atomic(&self.data_file, json.as_bytes()).map_err(|e| format!("Gagal menyimpan ke {}: {e}", self.data_file.display()))?;
        self.dirty_since = None;
        if let Some(dir) = self.data_file.parent() {
            daily_backup(dir, json.as_bytes());
        }
        Ok(())
    }
}

fn write_atomic(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir)?;
    }
    let tmp = path.with_extension("json.tmp");
    {
        use std::io::Write;
        let mut f = fs::File::create(&tmp)?;
        f.write_all(bytes)?;
        f.sync_all()?;
    }
    fs::rename(&tmp, path)
}

/// Satu backup per hari di folder `backup/`, simpan BACKUPS_KEPT terakhir.
fn daily_backup(dir: &Path, bytes: &[u8]) {
    let bdir = dir.join("backup");
    let file = bdir.join(format!("data-{}.json", model::fmt_date(model::today())));
    if file.exists() {
        return;
    }
    if write_atomic(&file, bytes).is_err() {
        return;
    }
    let mut all = list_backups(dir);
    while all.len() > BACKUPS_KEPT {
        let _ = fs::remove_file(all.remove(0));
    }
}

fn list_backups(dir: &Path) -> Vec<PathBuf> {
    let mut v: Vec<PathBuf> = fs::read_dir(dir.join("backup"))
        .into_iter()
        .flatten()
        .flatten()
        .map(|e| e.path())
        .filter(|p| p.file_name().and_then(|n| n.to_str()).is_some_and(|n| n.starts_with("data-") && n.ends_with(".json")))
        .collect();
    v.sort();
    v
}

fn latest_backup(dir: &Path) -> Option<PathBuf> {
    list_backups(dir).pop()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn mem_store() -> Store {
        Store {
            state: model::seed(),
            past: Vec::new(),
            future: Vec::new(),
            last_key: String::new(),
            last_at: None,
            dirty_since: None,
            revision: 0,
            data_file: std::env::temp_dir().join(format!("asaka-test-{}", model::uid())).join("data.json"),
            load_note: None,
        }
    }

    #[test]
    fn undo_redo_and_typing_merge() {
        let mut s = mem_store();
        let mut t = s.state.task("a2").unwrap().clone();
        for title in ["B", "Ba", "Bac"] {
            t.title = title.into();
            s.update_task(t.clone());
        }
        assert_eq!(s.past.len(), 1, "ketikan beruntun digabung jadi satu langkah");
        assert!(s.undo());
        assert_eq!(s.state.task("a2").unwrap().title, "Baca satu bab buku");
        assert!(s.redo());
        assert_eq!(s.state.task("a2").unwrap().title, "Bac");
    }

    #[test]
    fn completing_recurring_task_spawns_next() {
        let mut s = mem_store();
        let before = s.state.tasks.len();
        let spawned = s.set_status("a1", Status::Done);
        assert!(spawned.is_some());
        assert_eq!(s.state.tasks.len(), before + 1);
        let new = s.state.tasks.last().unwrap();
        assert_eq!(new.status, Status::Todo);
        assert_eq!(new.repeat, Repeat::Weekly);
        assert_eq!(s.state.task("a1").unwrap().repeat, Repeat::None);
        assert!(s.state.task("a1").unwrap().completed_at.is_some());
    }

    #[test]
    fn remove_task_cleans_deps_and_cycle_rejected() {
        let mut s = mem_store();
        assert!(s.add_dep("t1", "t9").is_err());
        s.remove_task("t5");
        assert!(s.state.tasks.iter().all(|t| !t.deps.contains(&"t5".to_string())));
    }

    #[test]
    fn save_writes_file_and_backup() {
        let mut s = mem_store();
        s.set_status("t3", Status::Review);
        s.save_now().unwrap();
        let raw = fs::read_to_string(&s.data_file).unwrap();
        let back: State = serde_json::from_str(&raw).unwrap();
        assert_eq!(back.task("t3").unwrap().status, Status::Review);
        assert_eq!(list_backups(s.data_file.parent().unwrap()).len(), 1);
        let _ = fs::remove_dir_all(s.data_file.parent().unwrap());
    }
}
