//! Tata letak DAG berlapis untuk flowchart dependensi (port dari flow.ts).
//! Kolom = kedalaman dependensi terpanjang, baris dirapikan berdasarkan
//! rata-rata posisi dependensinya. Jalur kritis = rantai terpanjang dari
//! tugas yang belum selesai.

use std::collections::{HashMap, HashSet};

use crate::model::Task;

pub const NODE_W: f32 = 220.0;
pub const NODE_H: f32 = 68.0;
const GAP_X: f32 = 96.0;
const GAP_Y: f32 = 24.0;
const PAD: f32 = 40.0;

pub struct FlowNode {
    /// Indeks ke slice tugas yang diberikan
    pub idx: usize,
    pub x: f32,
    pub y: f32,
}

pub struct FlowEdge {
    pub from: usize,
    pub to: usize,
    pub critical: bool,
}

#[derive(Default)]
pub struct FlowLayout {
    pub nodes: Vec<FlowNode>,
    pub edges: Vec<FlowEdge>,
    pub width: f32,
    pub height: f32,
    pub critical: HashSet<usize>,
}

pub fn layout(tasks: &[&Task]) -> FlowLayout {
    let n = tasks.len();
    if n == 0 {
        return FlowLayout::default();
    }
    let index: HashMap<&str, usize> = tasks.iter().enumerate().map(|(i, t)| (t.id.as_str(), i)).collect();
    let deps: Vec<Vec<usize>> = tasks
        .iter()
        .map(|t| t.deps.iter().filter_map(|d| index.get(d.as_str()).copied()).collect())
        .collect();

    // Kedalaman tiap simpul (iteratif, aman dari siklus pada data rusak)
    let mut level: Vec<Option<usize>> = vec![None; n];
    for start in 0..n {
        if level[start].is_some() {
            continue;
        }
        let mut stack = vec![(start, false)];
        let mut on_trail = vec![false; n];
        while let Some((v, expanded)) = stack.pop() {
            if level[v].is_some() {
                continue;
            }
            if expanded {
                on_trail[v] = false;
                let l = deps[v].iter().map(|&d| level[d].map_or(0, |x| x + 1)).max().unwrap_or(0);
                level[v] = Some(l);
                continue;
            }
            on_trail[v] = true;
            stack.push((v, true));
            for &d in &deps[v] {
                if level[d].is_none() && !on_trail[d] {
                    stack.push((d, false));
                }
            }
        }
    }
    let level: Vec<usize> = level.into_iter().map(|l| l.unwrap_or(0)).collect();
    let max_level = level.iter().copied().max().unwrap_or(0);

    let mut cols: Vec<Vec<usize>> = vec![Vec::new(); max_level + 1];
    for i in 0..n {
        cols[level[i]].push(i);
    }

    let step = NODE_H + GAP_Y;
    let mut raw_y: Vec<Option<f32>> = vec![None; n];
    for col in &cols {
        let mut want: Vec<(usize, f32)> = col
            .iter()
            .enumerate()
            .map(|(row, &i)| {
                let ys: Vec<f32> = deps[i].iter().filter_map(|&d| raw_y[d]).collect();
                let y = if ys.is_empty() { row as f32 * step } else { ys.iter().sum::<f32>() / ys.len() as f32 };
                (i, y)
            })
            .collect();
        want.sort_by(|a, b| a.1.total_cmp(&b.1));
        let mut prev = f32::NEG_INFINITY;
        for (i, y) in want {
            let yy = y.max(prev + step);
            raw_y[i] = Some(yy);
            prev = yy;
        }
    }

    let mut max_y: f32 = 0.0;
    let nodes: Vec<FlowNode> = (0..n)
        .map(|i| {
            let y = raw_y[i].unwrap_or(0.0);
            max_y = max_y.max(y);
            FlowNode { idx: i, x: PAD + level[i] as f32 * (NODE_W + GAP_X), y: PAD + y }
        })
        .collect();

    // Jalur kritis di antara tugas yang belum selesai
    let mut open: Vec<usize> = (0..n).filter(|&i| !tasks[i].is_done()).collect();
    open.sort_by_key(|&i| level[i]);
    let is_open: Vec<bool> = (0..n).map(|i| !tasks[i].is_done()).collect();
    let mut len = vec![0usize; n];
    let mut back: Vec<Option<usize>> = vec![None; n];
    for &t in &open {
        let mut best = 0;
        let mut bp = None;
        for &d in &deps[t] {
            if is_open[d] && len[d] > best {
                best = len[d];
                bp = Some(d);
            }
        }
        len[t] = best + 1;
        back[t] = bp;
    }
    let mut critical = HashSet::new();
    let mut critical_edges = HashSet::new();
    if let Some((end, &end_len)) = open.iter().map(|&i| (i, &len[i])).max_by_key(|(_, l)| **l)
        && end_len > 1
    {
        let mut cur = Some(end);
        while let Some(c) = cur {
            if !critical.insert(c) {
                break;
            }
            if let Some(p) = back[c] {
                critical_edges.insert((p, c));
            }
            cur = back[c];
        }
    }

    let mut edges = Vec::new();
    for t in 0..n {
        for &d in &deps[t] {
            edges.push(FlowEdge { from: d, to: t, critical: critical_edges.contains(&(d, t)) });
        }
    }

    FlowLayout {
        nodes,
        edges,
        width: PAD * 2.0 + (max_level + 1) as f32 * NODE_W + max_level as f32 * GAP_X,
        height: PAD * 2.0 + max_y + NODE_H,
        critical,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::seed;

    #[test]
    fn seed_layout_has_critical_path() {
        let s = seed();
        let tasks: Vec<&Task> = s.tasks.iter().filter(|t| t.project_id == "p1").collect();
        let l = layout(&tasks);
        assert_eq!(l.nodes.len(), 9);
        let name = |i: usize| tasks[i].id.as_str();
        let crit: HashSet<&str> = l.critical.iter().map(|&i| name(i)).collect();
        // t4 -> t5 -> t6 -> t7 -> t9 adalah rantai terbuka terpanjang
        for id in ["t4", "t5", "t6", "t7", "t9"] {
            assert!(crit.contains(id), "{id} harus di jalur kritis");
        }
        assert!(!crit.contains("t1"));
        // t9 berada di kolom paling kanan
        let x9 = l.nodes.iter().find(|n| name(n.idx) == "t9").unwrap().x;
        assert!(l.nodes.iter().all(|n| n.x <= x9));
    }

    #[test]
    fn survives_cycles_in_bad_data() {
        let mut s = seed();
        let i1 = s.tasks.iter().position(|t| t.id == "t1").unwrap();
        s.tasks[i1].deps.push("t9".into());
        let tasks: Vec<&Task> = s.tasks.iter().collect();
        let l = layout(&tasks);
        assert_eq!(l.nodes.len(), s.tasks.len());
    }
}
