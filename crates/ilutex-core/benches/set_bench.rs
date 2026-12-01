//! Bench criterion del camino puro de `ilutex set` (sin ioctl ni hardware).

#![allow(missing_docs)]

use std::hint::black_box;

use criterion::{criterion_group, criterion_main, Criterion};
use ilutex::color::{parse_color, scale};
use ilutex::protocol::{autonomous_report, color_report};

const COLORS: [&str; 4] = ["ff6400", "#00ff00", "cyan", "A1b2C3"];
const RGBS: [(u8, u8, u8); 4] = [(255, 100, 0), (0, 255, 128), (17, 34, 51), (255, 255, 255)];

fn set_pure_path(c: &mut Criterion) {
    let mut group = c.benchmark_group("set_pure");

    group.bench_function("parse_color", |b| {
        let mut t = 0u32;
        b.iter(|| {
            t = t.wrapping_add(1);
            let s = COLORS[usize::try_from(t % 4).unwrap()];
            parse_color(black_box(s)).unwrap()
        });
    });

    group.bench_function("scale_and_color_report", |b| {
        let mut t = 0u32;
        b.iter(|| {
            t = t.wrapping_add(1);
            let rgb = RGBS[usize::try_from(t % 4).unwrap()];
            let scaled = scale(black_box(rgb), black_box(t % 101));
            color_report(
                black_box(u16::try_from(t % 1024).unwrap().max(1)),
                black_box(scaled),
            )
        });
    });

    group.bench_function("autonomous_report", |b| {
        let mut t = 0u32;
        b.iter(|| {
            t = t.wrapping_add(1);
            autonomous_report(black_box(t.is_multiple_of(2)))
        });
    });

    group.finish();
}

criterion_group!(benches, set_pure_path);
criterion_main!(benches);
