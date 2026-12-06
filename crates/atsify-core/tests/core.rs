use std::collections::HashMap;
use std::io::{Cursor, Write};

use atsify_core::convert::{convert, convert_many};
use atsify_core::format::{detect, Format};
use atsify_core::sign::{sha256_hex, sign_image, sign_pdf, Placement};
use atsify_core::vault::{knockout_background, smart_extract_signature, vault_decrypt, vault_encrypt};
use image::{DynamicImage, ImageFormat, Rgba, RgbaImage};
use lopdf::Document;
use zip::write::SimpleFileOptions;
use zip::ZipWriter;

fn make_png(w: u32, h: u32, color: Rgba<u8>) -> Vec<u8> {
    let img = RgbaImage::from_pixel(w, h, color);
    let mut cur = Cursor::new(Vec::new());
    DynamicImage::ImageRgba8(img)
        .write_to(&mut cur, ImageFormat::Png)
        .unwrap();
    cur.into_inner()
}

#[test]
fn image_conversions_round_trip() {
    let png = make_png(32, 32, Rgba([217, 79, 42, 180]));
    assert_eq!(detect("test.png", &png), Format::Png);

    for target in ["webp", "jpg", "bmp", "tiff", "ico", "gif"] {
        let out = convert("test.png", &png, target).unwrap();
        assert_eq!(out.len(), 1);
        assert!(!out[0].bytes.is_empty(), "empty output for {target}");
        let decoded = image::load_from_memory(&out[0].bytes).unwrap();
        assert!(decoded.width() > 0);
    }

    let pdf_out = convert("test.png", &png, "pdf").unwrap();
    let pdf_doc = Document::load_mem(&pdf_out[0].bytes).unwrap();
    assert_eq!(pdf_doc.get_pages().len(), 1);
}

#[test]
fn svg_to_png_renders() {
    let svg = br##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#D94F2A"/></svg>"##;
    let out = convert("mark.svg", svg, "png").unwrap();
    assert_eq!(out.len(), 1);
    let img = image::load_from_memory(&out[0].bytes).unwrap();
    assert!(img.width() >= 512);
}

#[test]
fn structured_and_text_conversions() {
    let csv_bytes = b"nama,kota\nArya,Bandung\nToni,Jakarta\n";
    let json_out = convert("data.csv", csv_bytes, "json").unwrap();
    let csv_back = convert(&json_out[0].name, &json_out[0].bytes, "csv").unwrap();
    let back_str = std::str::from_utf8(&csv_back[0].bytes).unwrap();
    assert!(back_str.contains("Arya"));
    assert!(back_str.contains("Bandung"));

    let yaml_out = convert("data.json", &json_out[0].bytes, "yaml").unwrap();
    let json_back = convert("data.yaml", &yaml_out[0].bytes, "json").unwrap();
    let v1: serde_json::Value = serde_json::from_slice(&json_out[0].bytes).unwrap();
    let v2: serde_json::Value = serde_json::from_slice(&json_back[0].bytes).unwrap();
    assert_eq!(v1, v2);

    let html_out = convert("readme.md", b"# Judul Utama\nParagraf", "html").unwrap();
    let html_str = std::str::from_utf8(&html_out[0].bytes).unwrap();
    assert!(html_str.contains("<h1>Judul Utama</h1>"));

    let pdf_out = convert("notes.txt", b"Halo Atsify Local-First E-Sign!", "pdf").unwrap();
    let doc = Document::load_mem(&pdf_out[0].bytes).unwrap();
    assert!(!doc.get_pages().is_empty());
}

#[test]
fn zip_round_trip() {
    let files = vec![
        ("a.txt".to_string(), b"hello".to_vec()),
        ("b.txt".to_string(), b"world".to_vec()),
    ];
    let zipped = convert_many(files, "zip").unwrap();
    assert_eq!(detect(&zipped[0].name, &zipped[0].bytes), Format::Zip);
    let extracted = convert(&zipped[0].name, &zipped[0].bytes, "extract").unwrap();
    assert_eq!(extracted.len(), 2);
    assert_eq!(extracted[0].bytes, b"hello");
    assert_eq!(extracted[1].bytes, b"world");
}

#[test]
fn knockout_makes_white_transparent_and_keeps_dark_ink() {
    let mut img = RgbaImage::from_pixel(40, 40, Rgba([255, 255, 255, 255]));
    for y in 15..25 {
        for x in 15..25 {
            img.put_pixel(x, y, Rgba([30, 15, 10, 255]));
        }
    }
    let mut buf = Cursor::new(Vec::new());
    DynamicImage::ImageRgba8(img)
        .write_to(&mut buf, ImageFormat::Png)
        .unwrap();

    let clean = knockout_background(&buf.into_inner(), 210).unwrap();
    let decoded = image::load_from_memory(&clean).unwrap().to_rgba8();
    assert_eq!(decoded.get_pixel(0, 0)[3], 0);
    let center = decoded.get_pixel(decoded.width() / 2, decoded.height() / 2);
    assert_eq!(center[3], 255);
}

#[test]
fn sign_pdf_embeds_xobject_and_changes_hash() {
    let sample_pdf = convert("doc.txt", b"Surat Perjanjian Atsify", "pdf").unwrap();
    let orig_hash = sha256_hex(&sample_pdf[0].bytes);

    let sig_png = make_png(64, 32, Rgba([61, 33, 23, 255]));
    let mut assets = HashMap::new();
    assets.insert("sig-1".to_string(), sig_png);

    let placements = vec![Placement {
        page: 0,
        x: 0.6,
        y: 0.7,
        w: 0.25,
        h: 0.1,
        rotation: 15.0,
        asset_id: "sig-1".to_string(),
    }];

    let signed = sign_pdf(&sample_pdf[0].bytes, &placements, &assets).unwrap();
    assert_eq!(signed.sha256.len(), 64);
    assert_ne!(signed.sha256, orig_hash);

    let reloaded = Document::load_mem(&signed.bytes).unwrap();
    let page_id = *reloaded.get_pages().values().next().unwrap();
    let page_dict = reloaded.get_dictionary(page_id).unwrap();
    let res = page_dict.get(b"Resources").unwrap().as_dict().unwrap();
    let xobj = res.get(b"XObject").unwrap().as_dict().unwrap();
    assert!(xobj.has(b"AtsSig0"));

    // Also test sign_image
    let base_png = make_png(120, 120, Rgba([251, 247, 240, 255]));
    let signed_img = sign_image(&base_png, &placements, &assets, "png").unwrap();
    assert_eq!(signed_img.sha256.len(), 64);
}

#[test]
fn vault_encryption_round_trip_and_wrong_passphrase() {
    let secret = b"{\"signatures\":[1,2,3]}";
    let enc = vault_encrypt(secret, "rahasia-atsify").unwrap();
    assert!(enc.starts_with(b"ATSV1"));
    let dec = vault_decrypt(&enc, "rahasia-atsify").unwrap();
    assert_eq!(dec, secret);
    assert!(vault_decrypt(&enc, "salah").is_err());
}

#[test]
fn smart_extract_handles_shadowed_paper_and_detects_bbox() {
    let mut img = RgbaImage::new(200, 120);
    // Simulate uneven shadow gradient across warm paper background (dark top-left ~170, bright bottom-right ~250)
    for y in 0..120 {
        for x in 0..200 {
            let bg = (172 + ((x + y) * 75) / 320).min(252) as u8;
            img.put_pixel(x, y, Rgba([bg, bg.saturating_sub(6), bg.saturating_sub(14), 255]));
        }
    }
    // Draw a cohesive handwritten-like stroke cluster in center [70..145, 42..78]
    for x in 70..145 {
        let y = 58 + ((x as i32 - 105).abs() / 6) as u32;
        for dy in 0..4 {
            img.put_pixel(x, y + dy, Rgba([30, 18, 12, 255]));
        }
    }

    let mut cur = Cursor::new(Vec::new());
    DynamicImage::ImageRgba8(img)
        .write_to(&mut cur, ImageFormat::Png)
        .unwrap();

    let extracted = smart_extract_signature(&cur.into_inner(), 58, "umber").unwrap();
    assert!(extracted.width >= 65 && extracted.width <= 105);
    assert!(extracted.bbox[0] > 0.25 && extracted.bbox[0] < 0.45);
    assert!(extracted.bbox[1] > 0.20 && extracted.bbox[1] < 0.45);

    let decoded = image::load_from_memory(&extracted.png_bytes).unwrap().to_rgba8();
    assert_eq!(decoded.get_pixel(0, 0)[3], 0);
    let opaque_strokes: Vec<_> = decoded.pixels().filter(|p| p[3] > 200).collect();
    assert!(
        opaque_strokes.len() >= 180,
        "expected >= 180 extracted stroke pixels, got {}",
        opaque_strokes.len()
    );
    let first = opaque_strokes[0];
    assert_eq!([first[0], first[1], first[2]], [61, 33, 23]);
}

#[test]
fn ooxml_docx_and_xlsx_convert_locally() {
    // Minimal synthetic DOCX
    let mut docx_buf = Cursor::new(Vec::new());
    {
        let mut zw = ZipWriter::new(&mut docx_buf);
        let opts = SimpleFileOptions::default();
        zw.start_file("word/document.xml", opts).unwrap();
        zw.write_all(
            br#"<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Kontrak Kerja Atsify</w:t></w:r></w:p><w:p><w:r><w:t>Pihak Pertama &amp; Kedua</w:t></w:r></w:p></w:body></w:document>"#,
        )
        .unwrap();
        zw.finish().unwrap();
    }
    let docx_bytes = docx_buf.into_inner();
    assert_eq!(detect("kontrak.docx", &docx_bytes), Format::Docx);
    let pdf_out = convert("kontrak.docx", &docx_bytes, "pdf").unwrap();
    assert_eq!(pdf_out[0].name, "kontrak.pdf");
    let pdf_doc = Document::load_mem(&pdf_out[0].bytes).unwrap();
    assert_eq!(pdf_doc.get_pages().len(), 1);

    // Minimal synthetic XLSX
    let mut xlsx_buf = Cursor::new(Vec::new());
    {
        let mut zw = ZipWriter::new(&mut xlsx_buf);
        let opts = SimpleFileOptions::default();
        zw.start_file("xl/workbook.xml", opts).unwrap();
        zw.write_all(b"<workbook/>").unwrap();
        zw.start_file("xl/sharedStrings.xml", opts).unwrap();
        zw.write_all(b"<sst><si><t>Nama</t></si><si><t>Arya</t></si></sst>").unwrap();
        zw.start_file("xl/worksheets/sheet1.xml", opts).unwrap();
        zw.write_all(b"<worksheet><sheetData><row r=\"1\"><c r=\"A1\" t=\"s\"><v>0</v></c></row><row r=\"2\"><c r=\"A2\" t=\"s\"><v>1</v></c></row></sheetData></worksheet>").unwrap();
        zw.finish().unwrap();
    }
    let xlsx_bytes = xlsx_buf.into_inner();
    assert_eq!(detect("laporan.xlsx", &xlsx_bytes), Format::Xlsx);
    let csv_out = convert("laporan.xlsx", &xlsx_bytes, "csv").unwrap();
    let csv_str = std::str::from_utf8(&csv_out[0].bytes).unwrap();
    assert!(csv_str.contains("Nama"));
    assert!(csv_str.contains("Arya"));
}

#[test]
fn ipynb_bidirectional_conversions() {
    let nb = serde_json::json!({
        "cells": [
            {
                "cell_type": "markdown",
                "metadata": {},
                "source": ["# Analisis Data\n", "Ringkasan eksperimen."]
            },
            {
                "cell_type": "code",
                "execution_count": 1,
                "metadata": {},
                "outputs": [
                    {
                        "name": "stdout",
                        "output_type": "stream",
                        "text": ["Hasil = 42\n"]
                    }
                ],
                "source": ["x = 21 * 2\n", "print(f'Hasil = {x}')"]
            }
        ],
        "metadata": {
            "kernelspec": { "display_name": "Python 3", "language": "python", "name": "python3" },
            "language_info": { "name": "python" }
        },
        "nbformat": 4,
        "nbformat_minor": 5
    });
    let nb_bytes = serde_json::to_vec(&nb).unwrap();

    // Auto-detect even if file extension was omitted or masked
    assert_eq!(detect("notebook.bin", &nb_bytes), Format::Ipynb);
    assert_eq!(detect("notebook.ipynb", &nb_bytes), Format::Ipynb);

    // IPYNB -> HTML
    let html_out = convert("notebook.ipynb", &nb_bytes, "html").unwrap();
    let html_str = std::str::from_utf8(&html_out[0].bytes).unwrap();
    assert!(html_str.contains("Analisis Data"));
    assert!(html_str.contains("Hasil = 42"));
    assert!(html_str.contains("In [1]"));

    // IPYNB -> PDF
    let pdf_out = convert("notebook.ipynb", &nb_bytes, "pdf").unwrap();
    let pdf_doc = Document::load_mem(&pdf_out[0].bytes).unwrap();
    assert!(!pdf_doc.get_pages().is_empty());

    // HTML -> IPYNB
    let rev_from_html = convert("export.html", &html_out[0].bytes, "ipynb").unwrap();
    assert_eq!(detect(&rev_from_html[0].name, &rev_from_html[0].bytes), Format::Ipynb);

    // PDF -> IPYNB
    let rev_from_pdf = convert("export.pdf", &pdf_out[0].bytes, "ipynb").unwrap();
    assert_eq!(detect(&rev_from_pdf[0].name, &rev_from_pdf[0].bytes), Format::Ipynb);
    let parsed_back: serde_json::Value = serde_json::from_slice(&rev_from_pdf[0].bytes).unwrap();
    assert_eq!(parsed_back["nbformat"], 4);
    assert!(!parsed_back["cells"].as_array().unwrap().is_empty());

    // MD -> IPYNB
    let md = b"# Judul\n\n```python\nprint('ok')\n```\n";
    let rev_from_md = convert("notes.md", md, "ipynb").unwrap();
    let parsed_md: serde_json::Value = serde_json::from_slice(&rev_from_md[0].bytes).unwrap();
    assert_eq!(parsed_md["cells"].as_array().unwrap().len(), 2);
}
