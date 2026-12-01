//! Bench criterion del camino puro de `ilutex info` (sin ioctl ni hardware).

#![allow(missing_docs)]

use std::hint::black_box;

use criterion::{criterion_group, criterion_main, Criterion};
use ilutex::protocol::{
    hid_ioctl_request, parse_attrs, ATTRS_LAMP_COUNT_OFFSET, ATTRS_LAMP_KIND_OFFSET,
    ATTRS_REPORT_LEN, HIDIOCGFEATURE_NR,
};

fn attrs_buf(count: u16, kind: u32) -> Vec<u8> {
    let mut b = vec![0u8; ATTRS_REPORT_LEN];
    b[ATTRS_LAMP_COUNT_OFFSET..=ATTRS_LAMP_COUNT_OFFSET + 1].copy_from_slice(&count.to_le_bytes());
    b[ATTRS_LAMP_KIND_OFFSET..ATTRS_LAMP_KIND_OFFSET + 4].copy_from_slice(&kind.to_le_bytes());
    b
}

fn info_pure_path(c: &mut Criterion) {
    let mut group = c.benchmark_group("info_pure");

    group.bench_function("parse_attrs", |b| {
        let buf = attrs_buf(1024, 3);
        b.iter(|| parse_attrs(black_box(&buf)).unwrap());
    });

    group.bench_function("hid_ioctl_request", |b| {
        b.iter(|| {
            hid_ioctl_request(black_box(HIDIOCGFEATURE_NR), black_box(ATTRS_REPORT_LEN)).unwrap()
        });
    });

    group.finish();
}

criterion_group!(benches, info_pure_path);
criterion_main!(benches);
