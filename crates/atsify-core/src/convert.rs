use std::collections::BTreeMap;
use std::io::{Cursor, Read, Write};

use image::codecs::jpeg::JpegEncoder;
use image::{DynamicImage, ImageFormat, Rgba, RgbaImage};
use lopdf::{dictionary, Document, Object, Stream};
use pulldown_cmark::{html as md_html, Options, Parser};
use serde::{Deserialize, Serialize};
use zip::write::SimpleFileOptions;
use zip::{ZipArchive, ZipWriter};

use crate::error::{AtsifyError, Result};
use crate::format::{detect, Format};
use crate::pdfimg::embed_rgba_image;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OutFile {
    pub name: String,
    pub mime: String,
    pub bytes: Vec<u8>,
}

pub fn convert(name: &str, bytes: &[u8], target: &str) -> Result<Vec<OutFile>> {
    let src_fmt = detect(name, bytes);
    let stem = strip_ext(name);

    if target.eq_ignore_ascii_case("extract") && src_fmt == Format::Zip {
        return extract_zip(bytes);
    }
    if target.eq_ignore_ascii_case("zip") {
        return convert_many(vec![(name.to_string(), bytes.to_vec())], "zip");
    }

    let tgt_fmt = Format::from_str_ext(target);
    if tgt_fmt == Format::Unknown {
        return Err(AtsifyError::UnsupportedFormat(target.to_string()));
    }

    if src_fmt == Format::Svg {
        let png_bytes = svg_to_png(bytes)?;
        if tgt_fmt == Format::Png {
            return Ok(vec![OutFile {
                name: format!("{stem}.png"),
                mime: Format::Png.mime().to_string(),
                bytes: png_bytes,
            }]);
        }
        let img = image::load_from_memory_with_format(&png_bytes, ImageFormat::Png)?;
        return raster_to_target(stem, img, tgt_fmt);
    }

    if src_fmt.is_raster_image() {
        let img = load_raster(src_fmt, bytes)?;
        return raster_to_target(stem, img, tgt_fmt);
    }

    match (src_fmt, tgt_fmt) {
        (Format::Docx, Format::Pdf) => {
            let text = extract_docx_text(bytes)?;
            let pdf = text_to_pdf(&text)?;
            Ok(vec![OutFile {
                name: format!("{stem}.pdf"),
                mime: Format::Pdf.mime().to_string(),
                bytes: pdf,
            }])
        }
        (Format::Docx, Format::Txt) => {
            let text = extract_docx_text(bytes)?;
            Ok(vec![OutFile {
                name: format!("{stem}.txt"),
                mime: Format::Txt.mime().to_string(),
                bytes: text.into_bytes(),
            }])
        }
        (Format::Docx, Format::Html) => {
            let text = extract_docx_text(bytes)?;
            let doc = text_to_html_doc(&text);
            Ok(vec![OutFile {
                name: format!("{stem}.html"),
                mime: Format::Html.mime().to_string(),
                bytes: doc.into_bytes(),
            }])
        }
        (Format::Pptx, Format::Pdf) => {
            let text = extract_pptx_text(bytes)?;
            let pdf = text_to_pdf(&text)?;
            Ok(vec![OutFile {
                name: format!("{stem}.pdf"),
                mime: Format::Pdf.mime().to_string(),
                bytes: pdf,
            }])
        }
        (Format::Pptx, Format::Txt) => {
            let text = extract_pptx_text(bytes)?;
            Ok(vec![OutFile {
                name: format!("{stem}.txt"),
                mime: Format::Txt.mime().to_string(),
                bytes: text.into_bytes(),
            }])
        }
        (Format::Pptx, Format::Html) => {
            let text = extract_pptx_text(bytes)?;
            let doc = text_to_html_doc(&text);
            Ok(vec![OutFile {
                name: format!("{stem}.html"),
                mime: Format::Html.mime().to_string(),
                bytes: doc.into_bytes(),
            }])
        }
        (Format::Xlsx, Format::Csv) => {
            let rows = extract_xlsx_rows(bytes)?;
            let csv_bytes = rows_to_csv(&rows)?;
            Ok(vec![OutFile {
                name: format!("{stem}.csv"),
                mime: Format::Csv.mime().to_string(),
                bytes: csv_bytes,
            }])
        }
        (Format::Xlsx, Format::Json) => {
            let rows = extract_xlsx_rows(bytes)?;
            let json_bytes = rows_to_json(&rows)?;
            Ok(vec![OutFile {
                name: format!("{stem}.json"),
                mime: Format::Json.mime().to_string(),
                bytes: json_bytes,
            }])
        }
        (Format::Xlsx, Format::Txt) => {
            let rows = extract_xlsx_rows(bytes)?;
            let text = rows_to_text(&rows);
            Ok(vec![OutFile {
                name: format!("{stem}.txt"),
                mime: Format::Txt.mime().to_string(),
                bytes: text.into_bytes(),
            }])
        }
        (Format::Xlsx, Format::Pdf) => {
            let rows = extract_xlsx_rows(bytes)?;
            let text = rows_to_text(&rows);
            let pdf = text_to_pdf(&text)?;
            Ok(vec![OutFile {
                name: format!("{stem}.pdf"),
                mime: Format::Pdf.mime().to_string(),
                bytes: pdf,
            }])
        }
        (Format::Csv, Format::Json) => {
            let out = csv_to_json(bytes)?;
            Ok(vec![OutFile {
                name: format!("{stem}.json"),
                mime: Format::Json.mime().to_string(),
                bytes: out,
            }])
        }
        (Format::Json, Format::Csv) => {
            let out = json_to_csv(bytes)?;
            Ok(vec![OutFile {
                name: format!("{stem}.csv"),
                mime: Format::Csv.mime().to_string(),
                bytes: out,
            }])
        }
        (Format::Json, Format::Yaml) => {
            let val: serde_json::Value =
                serde_json::from_slice(bytes).map_err(|e| AtsifyError::Data(e.to_string()))?;
            let yaml = serde_yaml::to_string(&val).map_err(|e| AtsifyError::Data(e.to_string()))?;
            Ok(vec![OutFile {
                name: format!("{stem}.yaml"),
                mime: Format::Yaml.mime().to_string(),
                bytes: yaml.into_bytes(),
            }])
        }
        (Format::Yaml, Format::Json) => {
            let val: serde_json::Value =
                serde_yaml::from_slice(bytes).map_err(|e| AtsifyError::Data(e.to_string()))?;
            let json = serde_json::to_vec_pretty(&val)
                .map_err(|e| AtsifyError::Data(e.to_string()))?;
            Ok(vec![OutFile {
                name: format!("{stem}.json"),
                mime: Format::Json.mime().to_string(),
                bytes: json,
            }])
        }
        (Format::Md, Format::Html) => {
            let html = md_to_html(bytes)?;
            Ok(vec![OutFile {
                name: format!("{stem}.html"),
                mime: Format::Html.mime().to_string(),
                bytes: html,
            }])
        }
        (Format::Txt | Format::Md | Format::Csv | Format::Json | Format::Yaml | Format::Html, Format::Pdf) => {
            let text = std::str::from_utf8(bytes)
                .map_err(|_| AtsifyError::InvalidInput("Teks bukan UTF-8 valid".into()))?;
            let pdf = text_to_pdf(text)?;
            Ok(vec![OutFile {
                name: format!("{stem}.pdf"),
                mime: Format::Pdf.mime().to_string(),
                bytes: pdf,
            }])
        }
        (Format::Txt | Format::Html | Format::Csv | Format::Json | Format::Yaml, Format::Txt)
        | (Format::Md, Format::Txt) => Ok(vec![OutFile {
            name: format!("{stem}.txt"),
            mime: Format::Txt.mime().to_string(),
            bytes: bytes.to_vec(),
        }]),
        (Format::Txt, Format::Html) => {
            let text = std::str::from_utf8(bytes)
                .map_err(|_| AtsifyError::InvalidInput("Teks bukan UTF-8 valid".into()))?;
            let escaped = escape_html(text);
            let doc = format!(
                "<!doctype html><html lang=\"id\"><meta charset=\"utf-8\"><pre>{escaped}</pre></html>"
            );
            Ok(vec![OutFile {
                name: format!("{stem}.html"),
                mime: Format::Html.mime().to_string(),
                bytes: doc.into_bytes(),
            }])
        }
        (Format::Txt, Format::Md) => Ok(vec![OutFile {
            name: format!("{stem}.md"),
            mime: Format::Md.mime().to_string(),
            bytes: bytes.to_vec(),
        }]),
        _ => Err(AtsifyError::UnsupportedFormat(format!(
            "{} -> {}",
            src_fmt.ext(),
            tgt_fmt.ext()
        ))),
    }
}

pub fn convert_many(files: Vec<(String, Vec<u8>)>, target: &str) -> Result<Vec<OutFile>> {
    if !target.eq_ignore_ascii_case("zip") {
        return Err(AtsifyError::UnsupportedFormat(target.to_string()));
    }
    let mut buf = Cursor::new(Vec::new());
    {
        let mut writer = ZipWriter::new(&mut buf);
        let opts = SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);
        for (name, data) in files {
            let safe_name = name.trim_start_matches(['/', '\\']).replace('\\', "/");
            writer
                .start_file(safe_name, opts)
                .map_err(|e| AtsifyError::Zip(e.to_string()))?;
            writer.write_all(&data)?;
        }
        writer.finish().map_err(|e| AtsifyError::Zip(e.to_string()))?;
    }
    Ok(vec![OutFile {
        name: "atsify-bundle.zip".to_string(),
        mime: Format::Zip.mime().to_string(),
        bytes: buf.into_inner(),
    }])
}

fn extract_zip(bytes: &[u8]) -> Result<Vec<OutFile>> {
    let mut archive =
        ZipArchive::new(Cursor::new(bytes)).map_err(|e| AtsifyError::Zip(e.to_string()))?;
    let mut out = Vec::new();
    for i in 0..archive.len() {
        let mut file = archive
            .by_index(i)
            .map_err(|e| AtsifyError::Zip(e.to_string()))?;
        if file.is_dir() {
            continue;
        }
        let mut data = Vec::with_capacity(file.size() as usize);
        file.read_to_end(&mut data)?;
        let fname = file.name().to_string();
        let fmt = detect(&fname, &data);
        out.push(OutFile {
            name: fname,
            mime: fmt.mime().to_string(),
            bytes: data,
        });
    }
    Ok(out)
}

fn load_raster(fmt: Format, bytes: &[u8]) -> Result<DynamicImage> {
    let img_fmt = match fmt {
        Format::Png => ImageFormat::Png,
        Format::Jpg => ImageFormat::Jpeg,
        Format::Webp => ImageFormat::WebP,
        Format::Bmp => ImageFormat::Bmp,
        Format::Tiff => ImageFormat::Tiff,
        Format::Gif => ImageFormat::Gif,
        Format::Ico => ImageFormat::Ico,
        _ => return Ok(image::load_from_memory(bytes)?),
    };
    Ok(image::load_from_memory_with_format(bytes, img_fmt)?)
}

fn raster_to_target(stem: &str, img: DynamicImage, tgt: Format) -> Result<Vec<OutFile>> {
    if tgt == Format::Pdf {
        let pdf = image_to_pdf(&img.to_rgba8())?;
        return Ok(vec![OutFile {
            name: format!("{stem}.pdf"),
            mime: Format::Pdf.mime().to_string(),
            bytes: pdf,
        }]);
    }

    let mut out = Cursor::new(Vec::new());
    match tgt {
        Format::Png => img.write_to(&mut out, ImageFormat::Png)?,
        Format::Webp => img.write_to(&mut out, ImageFormat::WebP)?,
        Format::Bmp => img.write_to(&mut out, ImageFormat::Bmp)?,
        Format::Tiff => img.write_to(&mut out, ImageFormat::Tiff)?,
        Format::Gif => img.write_to(&mut out, ImageFormat::Gif)?,
        Format::Ico => {
            let resized = if img.width() > 256 || img.height() > 256 {
                img.resize(256, 256, image::imageops::FilterType::Lanczos3)
            } else {
                img
            };
            resized.write_to(&mut out, ImageFormat::Ico)?;
        }
        Format::Jpg => {
            let flat = flatten_alpha_white(&img.to_rgba8());
            let mut enc = JpegEncoder::new_with_quality(&mut out, 90);
            enc.encode_image(&DynamicImage::ImageRgba8(flat).to_rgb8())?;
        }
        _ => return Err(AtsifyError::UnsupportedFormat(tgt.ext().to_string())),
    }

    Ok(vec![OutFile {
        name: format!("{stem}.{}", tgt.ext()),
        mime: tgt.mime().to_string(),
        bytes: out.into_inner(),
    }])
}

pub fn flatten_alpha_white(rgba: &RgbaImage) -> RgbaImage {
    let mut out = RgbaImage::new(rgba.width(), rgba.height());
    for (x, y, p) in rgba.enumerate_pixels() {
        let a = p[3] as f32 / 255.0;
        let inv = 1.0 - a;
        let r = (p[0] as f32 * a + 255.0 * inv).round().clamp(0.0, 255.0) as u8;
        let g = (p[1] as f32 * a + 255.0 * inv).round().clamp(0.0, 255.0) as u8;
        let b = (p[2] as f32 * a + 255.0 * inv).round().clamp(0.0, 255.0) as u8;
        out.put_pixel(x, y, Rgba([r, g, b, 255]));
    }
    out
}

pub fn image_to_pdf(rgba: &RgbaImage) -> Result<Vec<u8>> {
    let (w, h) = rgba.dimensions();
    let w_pt = w.max(1) as f32;
    let h_pt = h.max(1) as f32;

    let mut doc = Document::with_version("1.5");
    let pages_id = doc.new_object_id();
    let img_id = embed_rgba_image(&mut doc, rgba);

    let content_str = format!("q {w_pt} 0 0 {h_pt} 0 0 cm /Im0 Do Q\n");
    let content_id = doc.add_object(Object::Stream(Stream::new(
        dictionary! {},
        content_str.into_bytes(),
    )));

    let page_id = doc.add_object(dictionary! {
        "Type" => "Page",
        "Parent" => pages_id,
        "MediaBox" => vec![0.into(), 0.into(), w_pt.into(), h_pt.into()],
        "Resources" => dictionary! {
            "XObject" => dictionary! {
                "Im0" => img_id,
            }
        },
        "Contents" => content_id,
    });

    let pages = dictionary! {
        "Type" => "Pages",
        "Kids" => vec![page_id.into()],
        "Count" => 1,
    };
    doc.objects.insert(pages_id, Object::Dictionary(pages));

    let catalog_id = doc.add_object(dictionary! {
        "Type" => "Catalog",
        "Pages" => pages_id,
    });
    doc.trailer.set("Root", catalog_id);
    doc.compress();

    let mut out = Vec::new();
    doc.save_to(&mut out)
        .map_err(|e| AtsifyError::Pdf(e.to_string()))?;
    Ok(out)
}

fn svg_to_png(bytes: &[u8]) -> Result<Vec<u8>> {
    let opt = resvg::usvg::Options::default();
    let tree = resvg::usvg::Tree::from_data(bytes, &opt)
        .map_err(|e| AtsifyError::InvalidInput(format!("SVG tidak valid: {e}")))?;
    let size = tree.size();
    let src_w = size.width().max(1.0);
    let src_h = size.height().max(1.0);
    let scale = if src_w < 512.0 { 512.0 / src_w } else { 1.0 };
    let target_w = (src_w * scale).ceil().max(1.0) as u32;
    let target_h = (src_h * scale).ceil().max(1.0) as u32;

    let mut pixmap = resvg::tiny_skia::Pixmap::new(target_w, target_h)
        .ok_or_else(|| AtsifyError::InvalidInput("Ukuran SVG tidak valid".into()))?;
    resvg::render(
        &tree,
        resvg::tiny_skia::Transform::from_scale(scale, scale),
        &mut pixmap.as_mut(),
    );
    pixmap
        .encode_png()
        .map_err(|e| AtsifyError::InvalidInput(format!("Gagal encode PNG: {e}")))
}

fn csv_to_json(bytes: &[u8]) -> Result<Vec<u8>> {
    let mut rdr = csv::Reader::from_reader(bytes);
    let headers: Vec<String> = rdr
        .headers()
        .map_err(|e| AtsifyError::Data(e.to_string()))?
        .iter()
        .map(|s| s.to_string())
        .collect();
    let mut rows = Vec::new();
    for rec in rdr.records() {
        let rec = rec.map_err(|e| AtsifyError::Data(e.to_string()))?;
        let mut map = serde_json::Map::new();
        for (i, h) in headers.iter().enumerate() {
            map.insert(
                h.clone(),
                serde_json::Value::String(rec.get(i).unwrap_or("").to_string()),
            );
        }
        rows.push(serde_json::Value::Object(map));
    }
    serde_json::to_vec_pretty(&rows).map_err(|e| AtsifyError::Data(e.to_string()))
}

fn json_to_csv(bytes: &[u8]) -> Result<Vec<u8>> {
    let rows: Vec<BTreeMap<String, serde_json::Value>> =
        serde_json::from_slice(bytes).map_err(|e| {
            AtsifyError::Data(format!(
                "JSON harus berupa array objek datar untuk konversi ke CSV: {e}"
            ))
        })?;
    if rows.is_empty() {
        return Ok(Vec::new());
    }
    let mut headers: Vec<String> = Vec::new();
    for row in &rows {
        for k in row.keys() {
            if !headers.contains(k) {
                headers.push(k.clone());
            }
        }
    }
    let mut wtr = csv::Writer::from_writer(Vec::new());
    wtr.write_record(&headers)
        .map_err(|e| AtsifyError::Data(e.to_string()))?;
    for row in &rows {
        let rec: Vec<String> = headers
            .iter()
            .map(|h| match row.get(h) {
                Some(serde_json::Value::String(s)) => s.clone(),
                Some(serde_json::Value::Null) | None => String::new(),
                Some(v) => v.to_string(),
            })
            .collect();
        wtr.write_record(&rec)
            .map_err(|e| AtsifyError::Data(e.to_string()))?;
    }
    wtr.into_inner()
        .map_err(|e| AtsifyError::Data(e.to_string()))
}

fn md_to_html(bytes: &[u8]) -> Result<Vec<u8>> {
    let md = std::str::from_utf8(bytes)
        .map_err(|_| AtsifyError::InvalidInput("Markdown bukan UTF-8 valid".into()))?;
    let parser = Parser::new_ext(md, Options::all());
    let mut body = String::new();
    md_html::push_html(&mut body, parser);
    let doc = format!(
        "<!doctype html>\n<html lang=\"id\">\n<head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>Atsify Document</title></head>\n<body>\n{body}</body>\n</html>\n"
    );
    Ok(doc.into_bytes())
}

pub fn text_to_pdf(text: &str) -> Result<Vec<u8>> {
    let lines = wrap_lines(text, 84);
    let lines_per_page = 45usize;
    let chunks: Vec<&[String]> = if lines.is_empty() {
        vec![&[]]
    } else {
        lines.chunks(lines_per_page).collect()
    };

    let mut doc = Document::with_version("1.5");
    let pages_id = doc.new_object_id();
    let font_id = doc.add_object(dictionary! {
        "Type" => "Font",
        "Subtype" => "Type1",
        "BaseFont" => "Helvetica",
    });

    let mut page_ids = Vec::with_capacity(chunks.len());
    for chunk in &chunks {
        let mut ops = String::from("BT\n/F1 11 Tf\n16 TL\n54 788 Td\n");
        for (idx, line) in chunk.iter().enumerate() {
            let safe = pdf_escape_winansi(line);
            if idx == 0 {
                ops.push_str(&format!("({safe}) Tj\n"));
            } else {
                ops.push_str(&format!("T* ({safe}) Tj\n"));
            }
        }
        ops.push_str("ET\n");
        let content_id = doc.add_object(Object::Stream(Stream::new(dictionary! {}, ops.into_bytes())));
        let page_id = doc.add_object(dictionary! {
            "Type" => "Page",
            "Parent" => pages_id,
            "MediaBox" => vec![0.into(), 0.into(), 595.into(), 842.into()],
            "Resources" => dictionary! {
                "Font" => dictionary! {
                    "F1" => font_id,
                }
            },
            "Contents" => content_id,
        });
        page_ids.push(page_id.into());
    }

    let pages = dictionary! {
        "Type" => "Pages",
        "Kids" => page_ids,
        "Count" => chunks.len() as i64,
    };
    doc.objects.insert(pages_id, Object::Dictionary(pages));

    let catalog_id = doc.add_object(dictionary! {
        "Type" => "Catalog",
        "Pages" => pages_id,
    });
    doc.trailer.set("Root", catalog_id);

    let mut out = Vec::new();
    doc.save_to(&mut out)
        .map_err(|e| AtsifyError::Pdf(e.to_string()))?;
    Ok(out)
}

fn wrap_lines(text: &str, max_cols: usize) -> Vec<String> {
    let mut out = Vec::new();
    for raw_line in text.lines() {
        if raw_line.is_empty() {
            out.push(String::new());
            continue;
        }
        let mut current = String::new();
        for ch in raw_line.chars() {
            current.push(ch);
            if current.chars().count() >= max_cols {
                out.push(std::mem::take(&mut current));
            }
        }
        if !current.is_empty() {
            out.push(current);
        }
    }
    out
}

fn pdf_escape_winansi(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for ch in s.chars() {
        match ch {
            '\\' => out.push_str("\\\\"),
            '(' => out.push_str("\\("),
            ')' => out.push_str("\\)"),
            c if (' '..='~').contains(&c) => out.push(c),
            '\t' => out.push_str("    "),
            _ => out.push('?'),
        }
    }
    out
}

fn escape_html(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
}

fn strip_ext(name: &str) -> &str {
    match name.rsplit_once('.') {
        Some((stem, _)) if !stem.is_empty() => stem,
        _ => name,
    }
}

fn text_to_html_doc(text: &str) -> String {
    let escaped = escape_html(text);
    format!(
        "<!doctype html><html lang=\"id\"><meta charset=\"utf-8\"><body style=\"font-family:system-ui,sans-serif;max-width:780px;margin:32px auto;line-height:1.6\"><pre style=\"white-space:pre-wrap;font-family:inherit\">{escaped}</pre></body></html>"
    )
}

fn read_zip_entry_utf8(archive: &mut ZipArchive<Cursor<&[u8]>>, path: &str) -> Option<String> {
    let mut file = archive.by_name(path).ok()?;
    let mut s = String::new();
    file.read_to_string(&mut s).ok()?;
    Some(s)
}

fn decode_xml_entities(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let mut rest = input;
    while let Some(amp) = rest.find('&') {
        out.push_str(&rest[..amp]);
        let after = &rest[amp + 1..];
        if let Some(semi) = after.find(';') {
            let ent = &after[..semi];
            let decoded = match ent {
                "amp" => Some('&'),
                "lt" => Some('<'),
                "gt" => Some('>'),
                "quot" => Some('"'),
                "apos" => Some('\''),
                _ if ent.starts_with("#x") || ent.starts_with("#X") => {
                    u32::from_str_radix(&ent[2..], 16).ok().and_then(char::from_u32)
                }
                _ if ent.starts_with('#') => ent[1..].parse::<u32>().ok().and_then(char::from_u32),
                _ => None,
            };
            if let Some(ch) = decoded {
                out.push(ch);
                rest = &after[semi + 1..];
                continue;
            }
        }
        out.push('&');
        rest = after;
    }
    out.push_str(rest);
    out
}

fn extract_docx_text(bytes: &[u8]) -> Result<String> {
    let mut archive =
        ZipArchive::new(Cursor::new(bytes)).map_err(|e| AtsifyError::Zip(e.to_string()))?;
    let xml = read_zip_entry_utf8(&mut archive, "word/document.xml")
        .ok_or_else(|| AtsifyError::InvalidInput("word/document.xml tidak ditemukan dalam DOCX".into()))?;
    Ok(parse_word_xml(&xml))
}

fn parse_word_xml(xml: &str) -> String {
    let mut out = String::new();
    let mut pos = 0usize;
    let mut in_text = false;
    while pos < xml.len() {
        if let Some(lt_rel) = xml[pos..].find('<') {
            if in_text && lt_rel > 0 {
                out.push_str(&decode_xml_entities(&xml[pos..pos + lt_rel]));
            }
            let tag_start = pos + lt_rel + 1;
            let Some(gt_rel) = xml[tag_start..].find('>') else {
                break;
            };
            let raw_tag = xml[tag_start..tag_start + gt_rel].trim();
            let self_closing = raw_tag.ends_with('/');
            let tag_name = raw_tag
                .trim_end_matches('/')
                .split_whitespace()
                .next()
                .unwrap_or("");
            match tag_name {
                "w:t" | "w:delText" | "w:instrText" if !self_closing => in_text = true,
                "/w:t" | "/w:delText" | "/w:instrText" => in_text = false,
                "w:tab" | "w:tc" if self_closing || !raw_tag.starts_with('/') => {
                    if tag_name == "w:tab" {
                        out.push('\t');
                    }
                }
                "/w:tc" => out.push('\t'),
                "w:br" => out.push('\n'),
                "/w:p" | "/w:tr" => {
                    while out.ends_with('\t') {
                        out.pop();
                    }
                    out.push('\n');
                }
                _ => {}
            }
            pos = tag_start + gt_rel + 1;
        } else {
            if in_text {
                out.push_str(&decode_xml_entities(&xml[pos..]));
            }
            break;
        }
    }
    out.trim().to_string()
}

fn extract_pptx_text(bytes: &[u8]) -> Result<String> {
    let mut archive =
        ZipArchive::new(Cursor::new(bytes)).map_err(|e| AtsifyError::Zip(e.to_string()))?;
    let mut slide_paths: Vec<(u32, String)> = archive
        .file_names()
        .filter_map(|name| {
            let num_part = name
                .strip_prefix("ppt/slides/slide")?
                .strip_suffix(".xml")?;
            let idx = num_part.parse::<u32>().ok()?;
            Some((idx, name.to_string()))
        })
        .collect();
    slide_paths.sort_by_key(|(idx, _)| *idx);
    if slide_paths.is_empty() {
        return Err(AtsifyError::InvalidInput(
            "Slide XML tidak ditemukan dalam PPTX".into(),
        ));
    }

    let mut out = String::new();
    for (idx, path) in slide_paths {
        if let Some(xml) = read_zip_entry_utf8(&mut archive, &path) {
            if !out.is_empty() {
                out.push_str("\n\n");
            }
            out.push_str(&format!("--- Slide {idx} ---\n"));
            out.push_str(&parse_drawing_xml(&xml));
        }
    }
    Ok(out.trim().to_string())
}

fn parse_drawing_xml(xml: &str) -> String {
    let mut out = String::new();
    let mut pos = 0usize;
    let mut in_text = false;
    while pos < xml.len() {
        if let Some(lt_rel) = xml[pos..].find('<') {
            if in_text && lt_rel > 0 {
                out.push_str(&decode_xml_entities(&xml[pos..pos + lt_rel]));
            }
            let tag_start = pos + lt_rel + 1;
            let Some(gt_rel) = xml[tag_start..].find('>') else {
                break;
            };
            let raw_tag = xml[tag_start..tag_start + gt_rel].trim();
            let self_closing = raw_tag.ends_with('/');
            let tag_name = raw_tag
                .trim_end_matches('/')
                .split_whitespace()
                .next()
                .unwrap_or("");
            match tag_name {
                "a:t" if !self_closing => in_text = true,
                "/a:t" => in_text = false,
                "a:br" => out.push('\n'),
                "/a:p" => out.push('\n'),
                _ => {}
            }
            pos = tag_start + gt_rel + 1;
        } else {
            break;
        }
    }
    out.trim().to_string()
}

fn extract_xlsx_rows(bytes: &[u8]) -> Result<Vec<Vec<String>>> {
    let mut archive =
        ZipArchive::new(Cursor::new(bytes)).map_err(|e| AtsifyError::Zip(e.to_string()))?;
    let shared = read_zip_entry_utf8(&mut archive, "xl/sharedStrings.xml")
        .map(|s| parse_xlsx_shared_strings(&s))
        .unwrap_or_default();

    let mut sheet_paths: Vec<(u32, String)> = archive
        .file_names()
        .filter_map(|name| {
            let num_part = name
                .strip_prefix("xl/worksheets/sheet")?
                .strip_suffix(".xml")?;
            let idx = num_part.parse::<u32>().ok()?;
            Some((idx, name.to_string()))
        })
        .collect();
    sheet_paths.sort_by_key(|(idx, _)| *idx);
    if sheet_paths.is_empty() {
        return Err(AtsifyError::InvalidInput(
            "Worksheet XML tidak ditemukan dalam XLSX".into(),
        ));
    }

    let mut all_rows = Vec::new();
    for (sheet_idx, (_, path)) in sheet_paths.iter().enumerate() {
        if let Some(xml) = read_zip_entry_utf8(&mut archive, path) {
            if sheet_paths.len() > 1 && sheet_idx > 0 {
                all_rows.push(vec![format!("--- Sheet {} ---", sheet_idx + 1)]);
            }
            all_rows.extend(parse_xlsx_sheet_rows(&xml, &shared));
        }
    }
    Ok(all_rows)
}

fn parse_xlsx_shared_strings(xml: &str) -> Vec<String> {
    let mut strings = Vec::new();
    let mut pos = 0usize;
    let mut current = String::new();
    let mut in_si = false;
    let mut in_t = false;
    while pos < xml.len() {
        if let Some(lt_rel) = xml[pos..].find('<') {
            if in_t && lt_rel > 0 {
                current.push_str(&decode_xml_entities(&xml[pos..pos + lt_rel]));
            }
            let tag_start = pos + lt_rel + 1;
            let Some(gt_rel) = xml[tag_start..].find('>') else {
                break;
            };
            let raw_tag = xml[tag_start..tag_start + gt_rel].trim();
            let self_closing = raw_tag.ends_with('/');
            let tag_name = raw_tag
                .trim_end_matches('/')
                .split_whitespace()
                .next()
                .unwrap_or("");
            match tag_name {
                "si" if !self_closing => {
                    in_si = true;
                    current.clear();
                }
                "/si" => {
                    if in_si {
                        strings.push(std::mem::take(&mut current));
                    }
                    in_si = false;
                    in_t = false;
                }
                "t" if in_si && !self_closing => in_t = true,
                "/t" => in_t = false,
                _ => {}
            }
            pos = tag_start + gt_rel + 1;
        } else {
            break;
        }
    }
    strings
}

fn parse_xml_attr(raw_tag: &str, attr: &str) -> Option<String> {
    for quote in ['"', '\''] {
        let pat = format!("{attr}={quote}");
        if let Some(idx) = raw_tag.find(&pat) {
            let start = idx + pat.len();
            if let Some(end) = raw_tag[start..].find(quote) {
                return Some(raw_tag[start..start + end].to_string());
            }
        }
    }
    None
}

fn col_ref_to_index(cell_ref: &str) -> Option<usize> {
    let mut col = 0usize;
    let mut found = false;
    for b in cell_ref.bytes() {
        if b.is_ascii_alphabetic() {
            found = true;
            col = col * 26 + ((b.to_ascii_uppercase() - b'A') as usize + 1);
        } else {
            break;
        }
    }
    if found && col > 0 {
        Some(col - 1)
    } else {
        None
    }
}

fn parse_xlsx_sheet_rows(xml: &str, shared: &[String]) -> Vec<Vec<String>> {
    let mut rows = Vec::new();
    let mut pos = 0usize;
    let mut cur_row: Vec<String> = Vec::new();
    let mut in_row = false;
    let mut cell_type = String::new();
    let mut cell_col: Option<usize> = None;
    let mut in_val = false;
    let mut val_buf = String::new();

    while pos < xml.len() {
        if let Some(lt_rel) = xml[pos..].find('<') {
            if in_val && lt_rel > 0 {
                val_buf.push_str(&decode_xml_entities(&xml[pos..pos + lt_rel]));
            }
            let tag_start = pos + lt_rel + 1;
            let Some(gt_rel) = xml[tag_start..].find('>') else {
                break;
            };
            let raw_tag = xml[tag_start..tag_start + gt_rel].trim();
            let self_closing = raw_tag.ends_with('/');
            let tag_name = raw_tag
                .trim_end_matches('/')
                .split_whitespace()
                .next()
                .unwrap_or("");
            match tag_name {
                "row" if !self_closing => {
                    in_row = true;
                    cur_row.clear();
                }
                "/row" => {
                    if in_row && !cur_row.is_empty() {
                        rows.push(std::mem::take(&mut cur_row));
                    }
                    in_row = false;
                }
                "c" if in_row && !self_closing => {
                    cell_type = parse_xml_attr(raw_tag, "t").unwrap_or_default();
                    cell_col = parse_xml_attr(raw_tag, "r").and_then(|r| col_ref_to_index(&r));
                    val_buf.clear();
                }
                "v" | "t" if in_row && !self_closing => {
                    in_val = true;
                    val_buf.clear();
                }
                "/v" | "/t" => in_val = false,
                "/c" if in_row => {
                    let text = if cell_type == "s" {
                        val_buf
                            .trim()
                            .parse::<usize>()
                            .ok()
                            .and_then(|i| shared.get(i).cloned())
                            .unwrap_or_default()
                    } else {
                        std::mem::take(&mut val_buf)
                    };
                    let idx = cell_col.unwrap_or(cur_row.len());
                    if idx >= cur_row.len() {
                        cur_row.resize(idx + 1, String::new());
                    }
                    cur_row[idx] = text;
                    cell_type.clear();
                    cell_col = None;
                }
                _ => {}
            }
            pos = tag_start + gt_rel + 1;
        } else {
            break;
        }
    }
    rows
}

fn rows_to_csv(rows: &[Vec<String>]) -> Result<Vec<u8>> {
    let mut wtr = csv::Writer::from_writer(Vec::new());
    for row in rows {
        wtr.write_record(row)
            .map_err(|e| AtsifyError::Data(e.to_string()))?;
    }
    wtr.into_inner()
        .map_err(|e| AtsifyError::Data(e.to_string()))
}

fn rows_to_json(rows: &[Vec<String>]) -> Result<Vec<u8>> {
    if rows.is_empty() {
        return Ok(b"[]".to_vec());
    }
    let headers = &rows[0];
    let mut objects = Vec::new();
    for row in rows.iter().skip(1) {
        let mut map = serde_json::Map::new();
        for (idx, h) in headers.iter().enumerate() {
            let key = if h.trim().is_empty() {
                format!("col_{}", idx + 1)
            } else {
                h.clone()
            };
            map.insert(
                key,
                serde_json::Value::String(row.get(idx).cloned().unwrap_or_default()),
            );
        }
        objects.push(serde_json::Value::Object(map));
    }
    serde_json::to_vec_pretty(&objects).map_err(|e| AtsifyError::Data(e.to_string()))
}

fn rows_to_text(rows: &[Vec<String>]) -> String {
    rows.iter()
        .map(|r| r.join("  |  "))
        .collect::<Vec<_>>()
        .join("\n")
}
