use std::collections::BTreeMap;

use flate2::read::ZlibDecoder;
use image::codecs::jpeg::JpegEncoder;
use image::imageops::FilterType;
use image::{DynamicImage, GrayImage, RgbImage};
use lopdf::{dictionary, Dictionary, Document, Object, ObjectId, Stream};
use serde::{Deserialize, Serialize};
use std::io::Read;

use crate::convert::OutFile;
use crate::error::{AtsifyError, Result};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PdfCompressStats {
    pub bytes: Vec<u8>,
    pub original_size: usize,
    pub compressed_size: usize,
    pub page_count: usize,
}

/// Propagates inherited `/MediaBox`, `/CropBox`, `/Resources`, and `/Rotate` from parent `/Pages`
/// nodes onto a leaf `/Page` dictionary before re-parenting it into a new document.
fn materialize_inherited_page_attrs(doc: &Document, page_id: ObjectId) -> Dictionary {
    let mut leaf = doc
        .get_object(page_id)
        .and_then(Object::as_dict)
        .cloned()
        .unwrap_or_default();

    let inherited_keys: [&[u8]; 4] = [b"MediaBox", b"CropBox", b"Resources", b"Rotate"];
    for key in inherited_keys {
        if leaf.has(key) {
            continue;
        }
        let mut cursor_parent = leaf.get(b"Parent").ok().and_then(|o| o.as_reference().ok());
        let mut hops = 0usize;
        while let Some(pid) = cursor_parent {
            hops += 1;
            if hops > 16 {
                break;
            }
            let Ok(pdict) = doc.get_object(pid).and_then(Object::as_dict) else {
                break;
            };
            if let Ok(val) = pdict.get(key) {
                leaf.set(key.to_vec(), val.clone());
                break;
            }
            cursor_parent = pdict.get(b"Parent").ok().and_then(|o| o.as_reference().ok());
        }
    }
    leaf
}

/// Merges two or more PDF documents into a single vector-preserving PDF.
pub fn merge_pdfs(inputs: Vec<Vec<u8>>) -> Result<Vec<u8>> {
    if inputs.is_empty() {
        return Err(AtsifyError::InvalidInput(
            "Minimal satu berkas PDF diperlukan untuk digabungkan".into(),
        ));
    }
    if inputs.len() == 1 {
        // Validate single PDF and return clean copy
        let mut single =
            Document::load_mem(&inputs[0]).map_err(|e| AtsifyError::Pdf(e.to_string()))?;
        single.compress();
        let mut out = Vec::new();
        single
            .save_to(&mut out)
            .map_err(|e| AtsifyError::Pdf(e.to_string()))?;
        return Ok(out);
    }

    let mut max_id = 1u32;
    let mut documents_pages: Vec<(ObjectId, Dictionary)> = Vec::new();
    let mut documents_objects: BTreeMap<ObjectId, Object> = BTreeMap::new();

    for raw in inputs {
        let mut doc = Document::load_mem(&raw).map_err(|e| AtsifyError::Pdf(e.to_string()))?;
        doc.renumber_objects_with(max_id);
        max_id = doc.max_id + 1;

        let pages_map = doc.get_pages();
        let mut page_ids_ordered: Vec<ObjectId> = Vec::with_capacity(pages_map.len());
        for (_num, pid) in pages_map {
            let page_dict = materialize_inherited_page_attrs(&doc, pid);
            documents_pages.push((pid, page_dict));
            page_ids_ordered.push(pid);
        }

        let page_id_set: std::collections::HashSet<ObjectId> =
            page_ids_ordered.into_iter().collect();

        for (object_id, object) in doc.objects {
            if page_id_set.contains(&object_id) {
                continue;
            }
            match object.type_name().unwrap_or("") {
                "Catalog" | "Pages" | "Outlines" | "Outline" => continue,
                _ => {
                    documents_objects.insert(object_id, object);
                }
            }
        }
    }

    if documents_pages.is_empty() {
        return Err(AtsifyError::Pdf(
            "Tidak ditemukan halaman valid dari berkas yang digabungkan".into(),
        ));
    }

    let mut merged = Document::with_version("1.5");
    for (id, obj) in documents_objects {
        merged.objects.insert(id, obj);
    }

    let pages_root_id: ObjectId = (max_id, 0);
    max_id += 1;
    let catalog_id: ObjectId = (max_id, 0);
    max_id += 1;
    merged.max_id = max_id;

    let mut kids = Vec::with_capacity(documents_pages.len());
    for (pid, mut pdict) in documents_pages {
        pdict.set("Parent", pages_root_id);
        merged.objects.insert(pid, Object::Dictionary(pdict));
        kids.push(Object::Reference(pid));
    }

    let pages_dict = dictionary! {
        "Type" => "Pages",
        "Count" => kids.len() as i64,
        "Kids" => kids,
    };
    merged
        .objects
        .insert(pages_root_id, Object::Dictionary(pages_dict));

    let catalog_dict = dictionary! {
        "Type" => "Catalog",
        "Pages" => pages_root_id,
    };
    merged
        .objects
        .insert(catalog_id, Object::Dictionary(catalog_dict));

    merged.trailer.set("Root", catalog_id);
    merged.compress();

    let mut out = Vec::new();
    merged
        .save_to(&mut out)
        .map_err(|e| AtsifyError::Pdf(e.to_string()))?;
    Ok(out)
}

/// Reorders, extracts a subset of pages, and/or applies per-page clockwise rotation deltas
/// (`0`, `90`, `180`, `270`, `-90`) on a PDF document while keeping vector content intact.
pub fn transform_pdf_pages(
    pdf_bytes: &[u8],
    selected_zero_based: &[u32],
    rotation_deltas: &[i32],
) -> Result<Vec<u8>> {
    if selected_zero_based.is_empty() {
        return Err(AtsifyError::InvalidInput(
            "Pilih minimal satu halaman untuk disimpan".into(),
        ));
    }

    let src = Document::load_mem(pdf_bytes).map_err(|e| AtsifyError::Pdf(e.to_string()))?;
    let pages_map = src.get_pages();
    let src_page_ids: Vec<ObjectId> = pages_map.into_values().collect();
    if src_page_ids.is_empty() {
        return Err(AtsifyError::Pdf("Dokumen PDF tidak memiliki halaman".into()));
    }

    let mut doc = src.clone();
    let mut next_id = doc.max_id + 1;
    let mut new_kids: Vec<Object> = Vec::with_capacity(selected_zero_based.len());
    let pages_root_id: ObjectId = (next_id, 0);
    next_id += 1;

    // Create distinct leaf Page dictionaries (supports extracting, reordering, or even duplicating pages)
    for (out_idx, &page_idx) in selected_zero_based.iter().enumerate() {
        let Some(&orig_pid) = src_page_ids.get(page_idx as usize) else {
            return Err(AtsifyError::InvalidInput(format!(
                "Nomor halaman {} melebihi jumlah halaman dokumen ({})",
                page_idx + 1,
                src_page_ids.len()
            )));
        };

        let mut leaf = materialize_inherited_page_attrs(&src, orig_pid);
        let delta = rotation_deltas.get(out_idx).copied().unwrap_or(0);
        if delta != 0 {
            let cur_rot = leaf
                .get(b"Rotate")
                .ok()
                .and_then(|o| o.as_i64().ok())
                .unwrap_or(0) as i32;
            let next_rot = (cur_rot + delta).rem_euclid(360);
            leaf.set("Rotate", next_rot as i64);
        }
        leaf.set("Parent", pages_root_id);

        let cloned_pid: ObjectId = (next_id, 0);
        next_id += 1;
        doc.objects.insert(cloned_pid, Object::Dictionary(leaf));
        new_kids.push(Object::Reference(cloned_pid));
    }

    // Remove old page leaf entries so prune_objects drops discarded pages cleanly
    for old_pid in src_page_ids {
        doc.objects.remove(&old_pid);
    }

    let pages_dict = dictionary! {
        "Type" => "Pages",
        "Count" => new_kids.len() as i64,
        "Kids" => new_kids,
    };
    doc.objects
        .insert(pages_root_id, Object::Dictionary(pages_dict));

    // Point Catalog -> new Pages root
    if let Ok(root_id) = doc.trailer.get(b"Root").and_then(Object::as_reference) {
        if let Ok(Object::Dictionary(cat)) = doc.get_object_mut(root_id) {
            cat.set("Pages", pages_root_id);
        }
    } else {
        let cat_id: ObjectId = (next_id, 0);
        next_id += 1;
        doc.objects.insert(
            cat_id,
            Object::Dictionary(dictionary! {
                "Type" => "Catalog",
                "Pages" => pages_root_id,
            }),
        );
        doc.trailer.set("Root", cat_id);
    }

    doc.max_id = next_id;
    doc.prune_objects();
    doc.renumber_objects();
    doc.compress();

    let mut out = Vec::new();
    doc.save_to(&mut out)
        .map_err(|e| AtsifyError::Pdf(e.to_string()))?;
    Ok(out)
}

/// Splits a PDF into individual single-page PDF files (returned as `Vec<OutFile>`).
pub fn split_pdf_each_page(base_name: &str, pdf_bytes: &[u8]) -> Result<Vec<OutFile>> {
    let doc = Document::load_mem(pdf_bytes).map_err(|e| AtsifyError::Pdf(e.to_string()))?;
    let total = doc.get_pages().len();
    if total == 0 {
        return Err(AtsifyError::Pdf("Dokumen PDF kosong".into()));
    }

    let stem = base_name
        .strip_suffix(".pdf")
        .or_else(|| base_name.strip_suffix(".PDF"))
        .unwrap_or(base_name);

    let mut files = Vec::with_capacity(total);
    for idx in 0..total {
        let single_bytes = transform_pdf_pages(pdf_bytes, &[idx as u32], &[0])?;
        files.push(OutFile {
            name: format!("{stem}-hal-{:02}.pdf", idx + 1),
            mime: "application/pdf".into(),
            bytes: single_bytes,
        });
    }
    Ok(files)
}

/// Compresses a PDF by pruning dead objects, removing metadata/thumbnail bloat, Flate-compressing
/// streams, and downsampling + JPEG-recompressing embedded raster XObject images while preserving
/// vector text and transparent signature masks.
pub fn compress_pdf(pdf_bytes: &[u8], level: &str) -> Result<PdfCompressStats> {
    let original_size = pdf_bytes.len();
    let mut doc = Document::load_mem(pdf_bytes).map_err(|e| AtsifyError::Pdf(e.to_string()))?;
    let page_count = doc.get_pages().len();

    let (max_dim, jpeg_quality): (u32, u8) = match level.trim().to_ascii_lowercase().as_str() {
        "ringan" | "high" => (1850, 80),
        "maksimal" | "extreme" | "low" => (1000, 44),
        _ => (1380, 62), // "sedang" / balanced default (< 2 MB target)
    };

    // Strip non-essential metadata/thumbnail references on dictionaries
    let all_ids: Vec<ObjectId> = doc.objects.keys().copied().collect();
    for oid in &all_ids {
        if let Some(Object::Dictionary(dict)) = doc.objects.get_mut(oid) {
            dict.remove(b"PieceInfo");
            dict.remove(b"Thumb");
            dict.remove(b"Metadata");
        }
    }

    // Downsample & DCT-recompress opaque embedded raster images
    for oid in all_ids {
        let maybe_replacement = {
            let Some(Object::Stream(stream)) = doc.objects.get(&oid) else {
                continue;
            };
            try_recompress_image_stream(stream, max_dim, jpeg_quality)
        };

        if let Some(new_stream) = maybe_replacement {
            doc.objects.insert(oid, Object::Stream(new_stream));
        }
    }

    doc.prune_objects();
    doc.renumber_objects();
    doc.compress();

    let mut out = Vec::new();
    doc.save_to(&mut out)
        .map_err(|e| AtsifyError::Pdf(e.to_string()))?;

    let final_bytes = if out.len() < original_size {
        out
    } else {
        pdf_bytes.to_vec()
    };
    let compressed_size = final_bytes.len();

    Ok(PdfCompressStats {
        bytes: final_bytes,
        original_size,
        compressed_size,
        page_count,
    })
}

fn obj_token_str(obj: &Object) -> Option<&str> {
    match obj {
        Object::Name(b) => std::str::from_utf8(b).ok(),
        Object::String(b, _) => std::str::from_utf8(b).ok(),
        Object::Array(arr) => arr.first().and_then(obj_token_str),
        _ => None,
    }
}

fn try_recompress_image_stream(
    stream: &Stream,
    max_dim: u32,
    jpeg_quality: u8,
) -> Option<Stream> {
    let subtype = stream.dict.get(b"Subtype").ok().and_then(obj_token_str)?;
    if subtype != "Image" {
        return None;
    }
    // Preserve transparent images (e.g. PNG signatures with /SMask or /Mask)
    if stream.dict.has(b"SMask") || stream.dict.has(b"Mask") {
        return None;
    }

    let width = stream.dict.get(b"Width").ok()?.as_i64().ok()? as u32;
    let height = stream.dict.get(b"Height").ok()?.as_i64().ok()? as u32;
    if width < 64 || height < 64 || stream.content.len() < 8_192 {
        return None;
    }

    let filter_name = stream
        .dict
        .get(b"Filter")
        .ok()
        .and_then(obj_token_str)
        .unwrap_or("");

    let cs_name = stream
        .dict
        .get(b"ColorSpace")
        .ok()
        .and_then(obj_token_str)
        .unwrap_or("");

    let dyn_img: DynamicImage = if filter_name == "DCTDecode" {
        image::load_from_memory_with_format(&stream.content, image::ImageFormat::Jpeg).ok()?
    } else if filter_name == "FlateDecode" || filter_name.is_empty() {
        let bits = stream
            .dict
            .get(b"BitsPerComponent")
            .ok()
            .and_then(|o| o.as_i64().ok())
            .unwrap_or(8);
        if bits != 8 || stream.dict.has(b"DecodeParms") {
            return None;
        }
        let raw_pixels = if filter_name == "FlateDecode" {
            let mut dec = ZlibDecoder::new(stream.content.as_slice());
            let mut buf = Vec::new();
            if dec.read_to_end(&mut buf).is_ok() {
                buf
            } else {
                stream.decompressed_content().ok()?
            }
        } else {
            stream.content.clone()
        };

        if cs_name == "DeviceRGB" {
            let expected = (width as usize) * (height as usize) * 3;
            if raw_pixels.len() != expected {
                return None;
            }
            DynamicImage::ImageRgb8(RgbImage::from_raw(width, height, raw_pixels)?)
        } else if cs_name == "DeviceGray" {
            let expected = (width as usize) * (height as usize);
            if raw_pixels.len() != expected {
                return None;
            }
            DynamicImage::ImageLuma8(GrayImage::from_raw(width, height, raw_pixels)?)
        } else {
            return None;
        }
    } else {
        return None;
    };

    let resized = if width > max_dim || height > max_dim {
        dyn_img.resize(max_dim, max_dim, FilterType::Triangle)
    } else {
        dyn_img
    };

    let rgb = resized.to_rgb8();
    let (new_w, new_h) = rgb.dimensions();
    let mut jpeg_buf = Vec::new();
    let mut encoder = JpegEncoder::new_with_quality(&mut jpeg_buf, jpeg_quality);
    encoder.encode_image(&rgb).ok()?;

    if jpeg_buf.len() >= stream.content.len() {
        return None;
    }

    let new_dict = dictionary! {
        "Type" => Object::Name(b"XObject".to_vec()),
        "Subtype" => Object::Name(b"Image".to_vec()),
        "Width" => new_w as i64,
        "Height" => new_h as i64,
        "ColorSpace" => Object::Name(b"DeviceRGB".to_vec()),
        "BitsPerComponent" => 8,
        "Filter" => Object::Name(b"DCTDecode".to_vec()),
    };

    Some(Stream::new(new_dict, jpeg_buf).with_compression(false))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::convert::convert;

    #[test]
    fn merge_split_rotate_compress_roundtrip() {
        let p1 = convert("a.txt", b"Halaman pertama dokumen uji", "pdf").unwrap()[0]
            .bytes
            .clone();
        let p2 = convert("b.txt", b"Halaman kedua dokumen uji", "pdf").unwrap()[0]
            .bytes
            .clone();

        // 1. Merge 2 PDFs -> 2 pages
        let merged = merge_pdfs(vec![p1, p2]).expect("merge_pdfs should succeed");
        let merged_doc = Document::load_mem(&merged).expect("merged PDF valid");
        assert_eq!(merged_doc.get_pages().len(), 2);

        // 2. Reorder + Rotate ([1, 0], [90, 180])
        let rotated =
            transform_pdf_pages(&merged, &[1, 0], &[90, 180]).expect("transform should succeed");
        let rot_doc = Document::load_mem(&rotated).expect("rotated PDF valid");
        let rot_pages: Vec<ObjectId> = rot_doc.get_pages().into_values().collect();
        assert_eq!(rot_pages.len(), 2);
        let r0 = rot_doc
            .get_object(rot_pages[0])
            .unwrap()
            .as_dict()
            .unwrap()
            .get(b"Rotate")
            .unwrap()
            .as_i64()
            .unwrap();
        assert_eq!(r0, 90);

        // 3. Split each page -> 2 single-page PDFs
        let split_files = split_pdf_each_page("gabungan.pdf", &merged).expect("split succeeds");
        assert_eq!(split_files.len(), 2);

        // 4. Compress high-res noisy scan PDF -> markedly smaller bytes
        let mut big_img = RgbImage::new(1600, 1200);
        for (x, y, px) in big_img.enumerate_pixels_mut() {
            let noise = ((x.wrapping_mul(73856093) ^ y.wrapping_mul(19349663)) & 0x3F) as u8;
            *px = image::Rgb([
                200u8.saturating_add(noise / 2),
                195u8.saturating_add(noise / 3),
                188u8.saturating_add(noise / 2),
            ]);
        }
        let mut png_bytes = Vec::new();
        DynamicImage::ImageRgb8(big_img)
            .write_to(&mut std::io::Cursor::new(&mut png_bytes), image::ImageFormat::Png)
            .unwrap();
        let bloated_pdf = convert("scan.png", &png_bytes, "pdf").unwrap()[0]
            .bytes
            .clone();

        let stats = compress_pdf(&bloated_pdf, "sedang").expect("compress succeeds");
        assert!(
            stats.compressed_size < stats.original_size,
            "Expected {} < {}",
            stats.compressed_size,
            stats.original_size
        );
        assert_eq!(stats.page_count, 1);
    }
}
