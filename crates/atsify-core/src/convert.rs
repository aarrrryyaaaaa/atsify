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
        (Format::Html, Format::Md) => {
            let text = std::str::from_utf8(bytes)
                .map_err(|_| AtsifyError::InvalidInput("HTML bukan UTF-8 valid".into()))?;
            let md = html_to_markdown(text);
            Ok(vec![OutFile {
                name: format!("{stem}.md"),
                mime: Format::Md.mime().to_string(),
                bytes: md.into_bytes(),
            }])
        }
        (Format::Ipynb, Format::Html) => {
            let html = ipynb_to_html(bytes)?;
            Ok(vec![OutFile {
                name: format!("{stem}.html"),
                mime: Format::Html.mime().to_string(),
                bytes: html,
            }])
        }
        (Format::Ipynb, Format::Pdf) => {
            let text = ipynb_to_plain_text(bytes)?;
            let pdf = text_to_pdf(&text)?;
            Ok(vec![OutFile {
                name: format!("{stem}.pdf"),
                mime: Format::Pdf.mime().to_string(),
                bytes: pdf,
            }])
        }
        (Format::Ipynb, Format::Md) => {
            let md = ipynb_to_markdown(bytes)?;
            Ok(vec![OutFile {
                name: format!("{stem}.md"),
                mime: Format::Md.mime().to_string(),
                bytes: md,
            }])
        }
        (Format::Ipynb, Format::Txt) => {
            let text = ipynb_to_plain_text(bytes)?;
            Ok(vec![OutFile {
                name: format!("{stem}.txt"),
                mime: Format::Txt.mime().to_string(),
                bytes: text.into_bytes(),
            }])
        }
        (Format::Ipynb, Format::Json) => {
            let val: serde_json::Value =
                serde_json::from_slice(bytes).map_err(|e| AtsifyError::Data(e.to_string()))?;
            let pretty =
                serde_json::to_vec_pretty(&val).map_err(|e| AtsifyError::Data(e.to_string()))?;
            Ok(vec![OutFile {
                name: format!("{stem}.json"),
                mime: Format::Json.mime().to_string(),
                bytes: pretty,
            }])
        }
        (Format::Md, Format::Ipynb) => {
            let nb = md_to_ipynb(bytes)?;
            Ok(vec![OutFile {
                name: format!("{stem}.ipynb"),
                mime: Format::Ipynb.mime().to_string(),
                bytes: nb,
            }])
        }
        (Format::Html, Format::Ipynb) => {
            let nb = html_to_ipynb(bytes)?;
            Ok(vec![OutFile {
                name: format!("{stem}.ipynb"),
                mime: Format::Ipynb.mime().to_string(),
                bytes: nb,
            }])
        }
        (Format::Txt, Format::Ipynb) => {
            let text = std::str::from_utf8(bytes)
                .map_err(|_| AtsifyError::InvalidInput("Teks bukan UTF-8 valid".into()))?;
            let nb = plain_text_to_ipynb(text)?;
            Ok(vec![OutFile {
                name: format!("{stem}.ipynb"),
                mime: Format::Ipynb.mime().to_string(),
                bytes: nb,
            }])
        }
        (Format::Docx, Format::Ipynb) => {
            let text = extract_docx_text(bytes)?;
            let nb = plain_text_to_ipynb(&text)?;
            Ok(vec![OutFile {
                name: format!("{stem}.ipynb"),
                mime: Format::Ipynb.mime().to_string(),
                bytes: nb,
            }])
        }
        (Format::Json, Format::Ipynb) => {
            let nb = json_to_ipynb(bytes)?;
            Ok(vec![OutFile {
                name: format!("{stem}.ipynb"),
                mime: Format::Ipynb.mime().to_string(),
                bytes: nb,
            }])
        }
        (Format::Pdf, Format::Txt) => {
            let text = extract_pdf_text(bytes)?;
            Ok(vec![OutFile {
                name: format!("{stem}.txt"),
                mime: Format::Txt.mime().to_string(),
                bytes: text.into_bytes(),
            }])
        }
        (Format::Pdf, Format::Html) => {
            let text = extract_pdf_text(bytes)?;
            let doc = text_to_html_doc(&text);
            Ok(vec![OutFile {
                name: format!("{stem}.html"),
                mime: Format::Html.mime().to_string(),
                bytes: doc.into_bytes(),
            }])
        }
        (Format::Pdf, Format::Ipynb) => {
            let nb = pdf_to_ipynb(bytes)?;
            Ok(vec![OutFile {
                name: format!("{stem}.ipynb"),
                mime: Format::Ipynb.mime().to_string(),
                bytes: nb,
            }])
        }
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

#[derive(Debug, Clone)]
struct NbCell {
    cell_type: &'static str,
    source: String,
    execution_count: Option<u64>,
}

fn json_source_to_string(val: Option<&serde_json::Value>) -> String {
    match val {
        Some(serde_json::Value::String(s)) => s.clone(),
        Some(serde_json::Value::Array(arr)) => arr
            .iter()
            .filter_map(|v| v.as_str())
            .collect::<Vec<_>>()
            .join(""),
        _ => String::new(),
    }
}

fn string_to_nb_lines(s: &str) -> Vec<serde_json::Value> {
    if s.is_empty() {
        return Vec::new();
    }
    let normalized = s.replace("\r\n", "\n");
    normalized
        .split_inclusive('\n')
        .map(|line| serde_json::Value::String(line.to_string()))
        .collect()
}

fn build_ipynb_json(cells: Vec<NbCell>, language: &str) -> Result<Vec<u8>> {
    let json_cells: Vec<serde_json::Value> = cells
        .into_iter()
        .map(|c| {
            let lines = string_to_nb_lines(&c.source);
            if c.cell_type == "code" {
                serde_json::json!({
                    "cell_type": "code",
                    "execution_count": c.execution_count,
                    "metadata": {},
                    "outputs": [],
                    "source": lines
                })
            } else {
                serde_json::json!({
                    "cell_type": c.cell_type,
                    "metadata": {},
                    "source": lines
                })
            }
        })
        .collect();

    let display_lang = if language == "python" {
        "Python 3"
    } else {
        language
    };

    let notebook = serde_json::json!({
        "cells": json_cells,
        "metadata": {
            "kernelspec": {
                "display_name": display_lang,
                "language": language,
                "name": "python3"
            },
            "language_info": {
                "name": language
            }
        },
        "nbformat": 4,
        "nbformat_minor": 5
    });

    serde_json::to_vec_pretty(&notebook).map_err(|e| AtsifyError::Data(e.to_string()))
}

fn parse_notebook(bytes: &[u8]) -> Result<(String, Vec<serde_json::Value>)> {
    let val: serde_json::Value =
        serde_json::from_slice(bytes).map_err(|e| AtsifyError::Data(format!("IPYNB tidak valid: {e}")))?;
    let lang = val
        .pointer("/metadata/language_info/name")
        .or_else(|| val.pointer("/metadata/kernelspec/language"))
        .and_then(|v| v.as_str())
        .unwrap_or("python")
        .to_string();
    let cells = val
        .get("cells")
        .and_then(|v| v.as_array())
        .ok_or_else(|| AtsifyError::InvalidInput("Struktur notebook IPYNB tidak memiliki daftar cells".into()))?
        .clone();
    Ok((lang, cells))
}

fn render_markdown_fragment(md: &str) -> String {
    let parser = Parser::new_ext(md, Options::all());
    let mut html = String::new();
    md_html::push_html(&mut html, parser);
    html
}

fn ipynb_to_html(bytes: &[u8]) -> Result<Vec<u8>> {
    let (lang, cells) = parse_notebook(bytes)?;
    let mut body = String::new();
    for (idx, cell) in cells.iter().enumerate() {
        let cell_type = cell
            .get("cell_type")
            .and_then(|v| v.as_str())
            .unwrap_or("code");
        let source = json_source_to_string(cell.get("source"));
        match cell_type {
            "markdown" => {
                let rendered = render_markdown_fragment(&source);
                body.push_str(&format!("<section class=\"nb-cell nb-md\">{rendered}</section>\n"));
            }
            "raw" => {
                let esc = escape_html(&source);
                body.push_str(&format!("<section class=\"nb-cell nb-raw\"><pre>{esc}</pre></section>\n"));
            }
            _ => {
                let exec_label = cell
                    .get("execution_count")
                    .and_then(|v| v.as_u64())
                    .map(|n| format!("In [{n}]"))
                    .unwrap_or_else(|| format!("In [{}]", idx + 1));
                let esc_code = escape_html(&source);
                body.push_str("<section class=\"nb-cell nb-code\">\n");
                body.push_str(&format!(
                    "<div class=\"nb-prompt\">{exec_label} · {}</div>\n<pre class=\"nb-src\"><code>{esc_code}</code></pre>\n",
                    escape_html(&lang)
                ));
                if let Some(outputs) = cell.get("outputs").and_then(|v| v.as_array()) {
                    for out in outputs {
                        let out_type = out.get("output_type").and_then(|v| v.as_str()).unwrap_or("");
                        if out_type == "stream" {
                            let txt = escape_html(&json_source_to_string(out.get("text")));
                            body.push_str(&format!("<pre class=\"nb-out\">{txt}</pre>\n"));
                        } else if out_type == "error" {
                            let ename = out.get("ename").and_then(|v| v.as_str()).unwrap_or("Error");
                            let evalue = out.get("evalue").and_then(|v| v.as_str()).unwrap_or("");
                            body.push_str(&format!(
                                "<pre class=\"nb-err\">{}: {}</pre>\n",
                                escape_html(ename),
                                escape_html(evalue)
                            ));
                        } else if let Some(data) = out.get("data").and_then(|v| v.as_object()) {
                            if let Some(png) = data.get("image/png").map(|v| json_source_to_string(Some(v))) {
                                let clean_b64: String = png.chars().filter(|c| !c.is_whitespace()).collect();
                                body.push_str(&format!(
                                    "<div class=\"nb-img\"><img src=\"data:image/png;base64,{clean_b64}\" alt=\"Output\"></div>\n"
                                ));
                            } else if let Some(jpg) = data.get("image/jpeg").map(|v| json_source_to_string(Some(v))) {
                                let clean_b64: String = jpg.chars().filter(|c| !c.is_whitespace()).collect();
                                body.push_str(&format!(
                                    "<div class=\"nb-img\"><img src=\"data:image/jpeg;base64,{clean_b64}\" alt=\"Output\"></div>\n"
                                ));
                            } else if let Some(html_out) = data.get("text/html") {
                                body.push_str(&format!(
                                    "<div class=\"nb-html\">{}</div>\n",
                                    json_source_to_string(Some(html_out))
                                ));
                            } else if let Some(plain_out) = data.get("text/plain") {
                                let txt = escape_html(&json_source_to_string(Some(plain_out)));
                                body.push_str(&format!("<pre class=\"nb-out\">{txt}</pre>\n"));
                            }
                        }
                    }
                }
                body.push_str("</section>\n");
            }
        }
    }

    let doc = format!(
        "<!doctype html>\n<html lang=\"id\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<title>Notebook IPYNB</title>\n<style>\nbody{{margin:0;padding:32px 20px;background:#FBF7F0;color:#3D2117;font-family:system-ui,-apple-system,sans-serif;line-height:1.6}}\nmain{{max-width:920px;margin:0 auto}}\n.nb-cell{{background:#FFFFFF;border:1.5px solid #E4CDBA;padding:18px 22px;margin-bottom:14px}}\n.nb-prompt{{font-family:monospace;font-size:12px;font-weight:700;color:#D94F2A;margin-bottom:8px}}\n.nb-src,.nb-out,.nb-err{{margin:0;padding:12px 14px;overflow-x:auto;font-family:ui-monospace,Consolas,monospace;font-size:13px;white-space:pre-wrap}}\n.nb-src{{background:#FBF7F0;border:1px solid #E4CDBA}}\n.nb-out{{background:#F5EADB;margin-top:10px}}\n.nb-err{{background:#FCE8DD;color:#BC3E1C;margin-top:10px}}\n.nb-img img{{max-width:100%;height:auto;margin-top:10px;border:1px solid #E4CDBA}}\nh1,h2,h3{{margin-top:0;color:#3D2117}}\n</style>\n</head>\n<body>\n<main>\n{body}</main>\n</body>\n</html>\n"
    );
    Ok(doc.into_bytes())
}

fn ipynb_to_markdown(bytes: &[u8]) -> Result<Vec<u8>> {
    let (lang, cells) = parse_notebook(bytes)?;
    let mut parts = Vec::new();
    for cell in cells {
        let cell_type = cell
            .get("cell_type")
            .and_then(|v| v.as_str())
            .unwrap_or("code");
        let source = json_source_to_string(cell.get("source"));
        if source.trim().is_empty() {
            continue;
        }
        if cell_type == "markdown" || cell_type == "raw" {
            parts.push(source.trim_end().to_string());
        } else {
            let mut block = format!("```{lang}\n{}\n```", source.trim_end());
            if let Some(outputs) = cell.get("outputs").and_then(|v| v.as_array()) {
                let mut text_outs = Vec::new();
                for out in outputs {
                    if let Some(t) = out.get("text") {
                        text_outs.push(json_source_to_string(Some(t)));
                    } else if let Some(t) = out.pointer("/data/text/plain") {
                        text_outs.push(json_source_to_string(Some(t)));
                    }
                }
                let merged = text_outs.join("").trim().to_string();
                if !merged.is_empty() {
                    block.push_str(&format!("\n\nOutput:\n```text\n{merged}\n```"));
                }
            }
            parts.push(block);
        }
    }
    Ok(parts.join("\n\n").into_bytes())
}

fn ipynb_to_plain_text(bytes: &[u8]) -> Result<String> {
    let (_, cells) = parse_notebook(bytes)?;
    let mut lines = Vec::new();
    let mut code_idx = 0usize;
    for cell in cells {
        let cell_type = cell
            .get("cell_type")
            .and_then(|v| v.as_str())
            .unwrap_or("code");
        let source = json_source_to_string(cell.get("source"));
        if source.trim().is_empty() {
            continue;
        }
        if cell_type == "markdown" {
            lines.push(source.trim_end().to_string());
            lines.push(String::new());
        } else {
            code_idx += 1;
            let count = cell
                .get("execution_count")
                .and_then(|v| v.as_u64())
                .unwrap_or(code_idx as u64);
            lines.push(format!("In [{count}]:"));
            lines.push(source.trim_end().to_string());
            if let Some(outputs) = cell.get("outputs").and_then(|v| v.as_array()) {
                for out in outputs {
                    if let Some(t) = out.get("text") {
                        let s = json_source_to_string(Some(t));
                        if !s.trim().is_empty() {
                            lines.push(format!("Out [{count}]: {}", s.trim_end()));
                        }
                    } else if let Some(t) = out.pointer("/data/text/plain") {
                        let s = json_source_to_string(Some(t));
                        if !s.trim().is_empty() {
                            lines.push(format!("Out [{count}]: {}", s.trim_end()));
                        }
                    } else if out.pointer("/data/image/png").is_some()
                        || out.pointer("/data/image/jpeg").is_some()
                    {
                        lines.push(format!("Out [{count}]: [Output Gambar]"));
                    }
                }
            }
            lines.push(String::new());
        }
    }
    Ok(lines.join("\n").trim().to_string())
}

fn md_to_ipynb(bytes: &[u8]) -> Result<Vec<u8>> {
    let md = std::str::from_utf8(bytes)
        .map_err(|_| AtsifyError::InvalidInput("Markdown bukan UTF-8 valid".into()))?;
    let mut cells = Vec::new();
    let mut md_buf = String::new();
    let mut code_buf = String::new();
    let mut in_code = false;
    let mut detected_lang = "python".to_string();
    let mut exec_counter = 1u64;

    for line in md.lines() {
        let trimmed = line.trim_start();
        if let Some(after_fence) = trimmed.strip_prefix("```") {
            if !in_code {
                if !md_buf.trim().is_empty() {
                    cells.push(NbCell {
                        cell_type: "markdown",
                        source: std::mem::take(&mut md_buf).trim().to_string(),
                        execution_count: None,
                    });
                } else {
                    md_buf.clear();
                }
                let lang = after_fence.trim();
                if !lang.is_empty() && lang != "text" {
                    detected_lang = lang.to_string();
                }
                in_code = true;
            } else {
                cells.push(NbCell {
                    cell_type: "code",
                    source: std::mem::take(&mut code_buf).trim_end().to_string(),
                    execution_count: Some(exec_counter),
                });
                exec_counter += 1;
                in_code = false;
            }
        } else if in_code {
            code_buf.push_str(line);
            code_buf.push('\n');
        } else {
            md_buf.push_str(line);
            md_buf.push('\n');
        }
    }

    if !code_buf.trim().is_empty() {
        cells.push(NbCell {
            cell_type: "code",
            source: code_buf.trim_end().to_string(),
            execution_count: Some(exec_counter),
        });
    }
    if !md_buf.trim().is_empty() || cells.is_empty() {
        cells.push(NbCell {
            cell_type: "markdown",
            source: md_buf.trim().to_string(),
            execution_count: None,
        });
    }

    build_ipynb_json(cells, &detected_lang)
}

fn strip_html_tags(html: &str) -> String {
    let mut out = String::with_capacity(html.len());
    let mut in_tag = false;
    for ch in html.chars() {
        match ch {
            '<' => in_tag = true,
            '>' => in_tag = false,
            _ if !in_tag => out.push(ch),
            _ => {}
        }
    }
    decode_xml_entities(&out)
}

fn html_to_markdown(html: &str) -> String {
    let mut work = html.replace("\r\n", "\n");
    for (open, prefix) in [
        ("<h1>", "\n# "),
        ("<h2>", "\n## "),
        ("<h3>", "\n### "),
        ("<h4>", "\n#### "),
        ("<li>", "\n- "),
        ("<p>", "\n"),
        ("<br>", "\n"),
        ("<br/>", "\n"),
        ("<br />", "\n"),
    ] {
        work = work.replace(open, prefix);
    }
    for close in ["</h1>", "</h2>", "</h3>", "</h4>", "</p>", "</li>", "</div>", "</section>"] {
        work = work.replace(close, "\n");
    }
    work = work.replace("<pre><code>", "\n```python\n");
    work = work.replace("<pre class=\"nb-src\"><code>", "\n```python\n");
    work = work.replace("</code></pre>", "\n```\n");
    work = work.replace("<pre>", "\n```text\n");
    work = work.replace("</pre>", "\n```\n");
    let stripped = strip_html_tags(&work);
    let collapsed: Vec<&str> = stripped.lines().map(|l| l.trim_end()).collect();
    collapsed.join("\n").trim().to_string()
}

fn html_to_ipynb(bytes: &[u8]) -> Result<Vec<u8>> {
    let html = std::str::from_utf8(bytes)
        .map_err(|_| AtsifyError::InvalidInput("HTML bukan UTF-8 valid".into()))?;
    let md = html_to_markdown(html);
    md_to_ipynb(md.as_bytes())
}

fn plain_text_to_ipynb(text: &str) -> Result<Vec<u8>> {
    let normalized = text.replace("\r\n", "\n");
    let mut cells: Vec<NbCell> = normalized
        .split("\n\n")
        .map(|chunk| chunk.trim())
        .filter(|chunk| !chunk.is_empty())
        .map(|chunk| NbCell {
            cell_type: "markdown",
            source: chunk.to_string(),
            execution_count: None,
        })
        .collect();
    if cells.is_empty() {
        cells.push(NbCell {
            cell_type: "markdown",
            source: String::new(),
            execution_count: None,
        });
    }
    build_ipynb_json(cells, "python")
}

fn json_to_ipynb(bytes: &[u8]) -> Result<Vec<u8>> {
    let val: serde_json::Value =
        serde_json::from_slice(bytes).map_err(|e| AtsifyError::Data(e.to_string()))?;
    if val.get("cells").is_some_and(|v| v.is_array()) && val.get("nbformat").is_some() {
        return serde_json::to_vec_pretty(&val).map_err(|e| AtsifyError::Data(e.to_string()));
    }
    let pretty =
        serde_json::to_string_pretty(&val).map_err(|e| AtsifyError::Data(e.to_string()))?;
    build_ipynb_json(
        vec![
            NbCell {
                cell_type: "markdown",
                source: "# Data JSON".to_string(),
                execution_count: None,
            },
            NbCell {
                cell_type: "code",
                source: format!("data = {pretty}"),
                execution_count: Some(1),
            },
        ],
        "python",
    )
}

fn extract_pdf_text(bytes: &[u8]) -> Result<String> {
    let doc = Document::load_mem(bytes).map_err(|e| AtsifyError::Pdf(e.to_string()))?;
    let pages = doc.get_pages();
    if pages.is_empty() {
        return Err(AtsifyError::InvalidInput("PDF tidak memiliki halaman".into()));
    }
    let mut parts = Vec::new();
    for (page_num, _) in pages {
        let extracted = doc.extract_text(&[page_num]).unwrap_or_default();
        let trimmed = extracted.trim();
        if trimmed.is_empty() {
            parts.push(format!("## Halaman {page_num}\n\n[Halaman gambar atau tanpa teks terseleksi]"));
        } else {
            parts.push(format!("## Halaman {page_num}\n\n{trimmed}"));
        }
    }
    Ok(parts.join("\n\n"))
}

fn pdf_to_ipynb(bytes: &[u8]) -> Result<Vec<u8>> {
    let text = extract_pdf_text(bytes)?;
    plain_text_to_ipynb(&text)
}
