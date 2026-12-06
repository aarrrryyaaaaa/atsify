use std::collections::HashMap;
use std::io::Cursor;

use image::imageops::FilterType;
use image::{DynamicImage, ImageFormat};
use lopdf::{dictionary, Dictionary, Document, Object, ObjectId, Stream};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use crate::convert::{flatten_alpha_white, image_to_pdf};
use crate::error::{AtsifyError, Result};
use crate::pdfimg::embed_rgba_image;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Placement {
    /// 0-based page index
    pub page: u32,
    /// Normalized [0..1] top-left X coordinate
    pub x: f32,
    /// Normalized [0..1] top-left Y coordinate
    pub y: f32,
    /// Normalized [0..1] width fraction of page
    pub w: f32,
    /// Normalized [0..1] height fraction of page
    pub h: f32,
    /// Clockwise rotation in degrees (visual preview)
    pub rotation: f32,
    pub asset_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SignedOutput {
    pub bytes: Vec<u8>,
    pub sha256: String,
}

pub fn sha256_hex(bytes: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(bytes);
    hex::encode(hasher.finalize())
}

/// Stamps signature placements onto a PDF document.
/// Known MVP limitation: assumes upright page coordinates (ignores page `/Rotate` dictionary entries).
pub fn sign_pdf(
    pdf_bytes: &[u8],
    placements: &[Placement],
    assets: &HashMap<String, Vec<u8>>,
) -> Result<SignedOutput> {
    let mut doc =
        Document::load_mem(pdf_bytes).map_err(|e| AtsifyError::Pdf(e.to_string()))?;

    let pages = doc.get_pages();
    if pages.is_empty() {
        return Err(AtsifyError::Pdf("Dokumen PDF tidak memiliki halaman".into()));
    }
    let page_list: Vec<ObjectId> = pages.into_values().collect();

    // Decode & embed each referenced PNG asset once
    let mut embedded_xobjs: HashMap<String, ObjectId> = HashMap::new();
    for p in placements {
        if embedded_xobjs.contains_key(&p.asset_id) {
            continue;
        }
        let raw = assets.get(&p.asset_id).ok_or_else(|| {
            AtsifyError::InvalidInput(format!("Aset TTD '{}' tidak ditemukan", p.asset_id))
        })?;
        let img = image::load_from_memory_with_format(raw, ImageFormat::Png)?.to_rgba8();
        let xobj_id = embed_rgba_image(&mut doc, &img);
        embedded_xobjs.insert(p.asset_id.clone(), xobj_id);
    }

    // Group placements by page index
    let mut by_page: HashMap<u32, Vec<&Placement>> = HashMap::new();
    for p in placements {
        by_page.entry(p.page).or_default().push(p);
    }

    let mut sig_counter = 0usize;
    for (page_idx, page_placements) in by_page {
        let Some(&page_id) = page_list.get(page_idx as usize) else {
            return Err(AtsifyError::InvalidInput(format!(
                "Halaman {} di luar jangkauan",
                page_idx
            )));
        };

        let media_box = resolve_media_box(&doc, page_id);
        let page_w = (media_box[2] - media_box[0]).abs().max(1.0);
        let page_h = (media_box[3] - media_box[1]).abs().max(1.0);
        let origin_x = media_box[0].min(media_box[2]);
        let origin_y = media_box[1].min(media_box[3]);

        // Resolve/clone page Resources so we don't mutate a shared Parent Resources dict
        let mut res_dict = resolve_resources_dict(&doc, page_id);
        let mut xobj_dict = extract_subdict(&doc, &res_dict, b"XObject");

        let mut draw_ops = String::from("\nQ\n");
        for p in page_placements {
            let xobj_name = format!("AtsSig{sig_counter}");
            sig_counter += 1;
            let xobj_id = embedded_xobjs[&p.asset_id];
            xobj_dict.set(xobj_name.as_bytes(), xobj_id);

            let box_w = (p.w * page_w).max(1.0);
            let box_h = (p.h * page_h).max(1.0);
            // PDF user space origin is bottom-left; placement input is top-left normalized
            let llx = origin_x + p.x * page_w;
            let lly = origin_y + (1.0 - p.y - p.h) * page_h;
            let cx = llx + box_w * 0.5;
            let cy = lly + box_h * 0.5;

            // CSS positive rotation is clockwise; in PDF y-up space, clockwise = -theta
            let theta = (-p.rotation as f64).to_radians();
            let cos_t = theta.cos();
            let sin_t = theta.sin();

            // Combined matrix: T(cx, cy) * R(theta) * T(-bw/2, -bh/2) * S(bw, bh)
            let bw = box_w as f64;
            let bh = box_h as f64;
            let a = bw * cos_t;
            let b = bw * sin_t;
            let c = -bh * sin_t;
            let d = bh * cos_t;
            let e = cx as f64 - 0.5 * (a + c);
            let f = cy as f64 - 0.5 * (b + d);

            draw_ops.push_str(&format!(
                "q {a:.4} {b:.4} {c:.4} {d:.4} {e:.4} {f:.4} cm /{xobj_name} Do Q\n"
            ));
        }

        res_dict.set("XObject", Object::Dictionary(xobj_dict));

        // Wrap existing contents in `q ... Q` and append draw_ops
        let existing_contents = doc.get_page_contents(page_id);
        let q_open_id = doc.add_object(Object::Stream(Stream::new(
            dictionary! {},
            b"q\n".to_vec(),
        )));
        let sig_stream_id = doc.add_object(Object::Stream(Stream::new(
            dictionary! {},
            draw_ops.into_bytes(),
        )));

        let mut new_contents: Vec<Object> = Vec::with_capacity(existing_contents.len() + 2);
        new_contents.push(q_open_id.into());
        for cid in existing_contents {
            new_contents.push(cid.into());
        }
        new_contents.push(sig_stream_id.into());

        if let Ok(Object::Dictionary(page_dict)) = doc.get_object_mut(page_id) {
            page_dict.set("Resources", Object::Dictionary(res_dict));
            page_dict.set("Contents", Object::Array(new_contents));
        }
    }

    let mut out = Vec::new();
    doc.save_to(&mut out)
        .map_err(|e| AtsifyError::Pdf(e.to_string()))?;
    let sha256 = sha256_hex(&out);
    Ok(SignedOutput { bytes: out, sha256 })
}

/// Stamps signature placements onto a raster image (PNG/JPG/WEBP), exporting PNG, JPG, or PDF.
/// MVP supports 90-degree rotation steps for raster image stamping.
pub fn sign_image(
    img_bytes: &[u8],
    placements: &[Placement],
    assets: &HashMap<String, Vec<u8>>,
    out_fmt: &str,
) -> Result<SignedOutput> {
    let mut base = image::load_from_memory(img_bytes)?.to_rgba8();
    let (bw, bh) = base.dimensions();

    for p in placements {
        if p.page != 0 {
            continue;
        }
        let raw = assets.get(&p.asset_id).ok_or_else(|| {
            AtsifyError::InvalidInput(format!("Aset TTD '{}' tidak ditemukan", p.asset_id))
        })?;
        let mut sig = image::load_from_memory_with_format(raw, ImageFormat::Png)?;

        let steps = ((p.rotation / 90.0).round() as i32).rem_euclid(4);
        sig = match steps {
            1 => sig.rotate90(),
            2 => sig.rotate180(),
            3 => sig.rotate270(),
            _ => sig,
        };

        let target_w = (p.w * bw as f32).round().max(1.0) as u32;
        let target_h = (p.h * bh as f32).round().max(1.0) as u32;
        let resized = sig
            .resize_exact(target_w, target_h, FilterType::Lanczos3)
            .to_rgba8();
        let px = (p.x * bw as f32).round() as i64;
        let py = (p.y * bh as f32).round() as i64;
        image::imageops::overlay(&mut base, &resized, px, py);
    }

    let out_bytes = match out_fmt.to_ascii_lowercase().as_str() {
        "pdf" => image_to_pdf(&base)?,
        "jpg" | "jpeg" => {
            let flat = flatten_alpha_white(&base);
            let mut cur = Cursor::new(Vec::new());
            DynamicImage::ImageRgba8(flat)
                .to_rgb8()
                .write_to(&mut cur, ImageFormat::Jpeg)?;
            cur.into_inner()
        }
        _ => {
            let mut cur = Cursor::new(Vec::new());
            DynamicImage::ImageRgba8(base).write_to(&mut cur, ImageFormat::Png)?;
            cur.into_inner()
        }
    };

    let sha256 = sha256_hex(&out_bytes);
    Ok(SignedOutput {
        bytes: out_bytes,
        sha256,
    })
}

fn resolve_media_box(doc: &Document, start_id: ObjectId) -> [f32; 4] {
    let mut cur = Some(start_id);
    for _ in 0..16 {
        let Some(id) = cur else { break };
        let Ok(dict) = doc.get_dictionary(id) else {
            break;
        };
        if let Ok(mb) = dict.get(b"MediaBox") {
            if let Ok(arr) = resolve_array(doc, mb) {
                if arr.len() >= 4 {
                    return [
                        obj_to_f32(&arr[0]),
                        obj_to_f32(&arr[1]),
                        obj_to_f32(&arr[2]),
                        obj_to_f32(&arr[3]),
                    ];
                }
            }
        }
        cur = dict.get(b"Parent").ok().and_then(|o| o.as_reference().ok());
    }
    [0.0, 0.0, 595.28, 841.89]
}

fn resolve_resources_dict(doc: &Document, start_id: ObjectId) -> Dictionary {
    let mut cur = Some(start_id);
    for _ in 0..16 {
        let Some(id) = cur else { break };
        let Ok(dict) = doc.get_dictionary(id) else {
            break;
        };
        if let Ok(res) = dict.get(b"Resources") {
            match res {
                Object::Dictionary(d) => return d.clone(),
                Object::Reference(rid) => {
                    if let Ok(d) = doc.get_dictionary(*rid) {
                        return d.clone();
                    }
                }
                _ => {}
            }
        }
        cur = dict.get(b"Parent").ok().and_then(|o| o.as_reference().ok());
    }
    Dictionary::new()
}

fn extract_subdict(doc: &Document, dict: &Dictionary, key: &[u8]) -> Dictionary {
    match dict.get(key) {
        Ok(Object::Dictionary(d)) => d.clone(),
        Ok(Object::Reference(rid)) => doc.get_dictionary(*rid).cloned().unwrap_or_default(),
        _ => Dictionary::new(),
    }
}

fn resolve_array<'a>(doc: &'a Document, obj: &'a Object) -> Result<&'a Vec<Object>> {
    match obj {
        Object::Array(a) => Ok(a),
        Object::Reference(id) => match doc.get_object(*id) {
            Ok(Object::Array(a)) => Ok(a),
            _ => Err(AtsifyError::Pdf("MediaBox tidak valid".into())),
        },
        _ => Err(AtsifyError::Pdf("MediaBox tidak valid".into())),
    }
}

fn obj_to_f32(obj: &Object) -> f32 {
    match obj {
        Object::Integer(i) => *i as f32,
        Object::Real(f) => *f,
        _ => 0.0,
    }
}
