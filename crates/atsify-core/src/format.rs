use std::io::Cursor;

use serde::{Deserialize, Serialize};
use zip::ZipArchive;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Format {
    Pdf,
    Docx,
    Xlsx,
    Pptx,
    Png,
    Jpg,
    Webp,
    Bmp,
    Tiff,
    Gif,
    Ico,
    Svg,
    Csv,
    Json,
    Yaml,
    Md,
    Html,
    Txt,
    Ipynb,
    Zip,
    Unknown,
}

impl Format {
    pub fn ext(self) -> &'static str {
        match self {
            Format::Pdf => "pdf",
            Format::Docx => "docx",
            Format::Xlsx => "xlsx",
            Format::Pptx => "pptx",
            Format::Png => "png",
            Format::Jpg => "jpg",
            Format::Webp => "webp",
            Format::Bmp => "bmp",
            Format::Tiff => "tiff",
            Format::Gif => "gif",
            Format::Ico => "ico",
            Format::Svg => "svg",
            Format::Csv => "csv",
            Format::Json => "json",
            Format::Yaml => "yaml",
            Format::Md => "md",
            Format::Html => "html",
            Format::Txt => "txt",
            Format::Ipynb => "ipynb",
            Format::Zip => "zip",
            Format::Unknown => "bin",
        }
    }

    pub fn mime(self) -> &'static str {
        match self {
            Format::Pdf => "application/pdf",
            Format::Docx => {
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            }
            Format::Xlsx => "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            Format::Pptx => {
                "application/vnd.openxmlformats-officedocument.presentationml.presentation"
            }
            Format::Png => "image/png",
            Format::Jpg => "image/jpeg",
            Format::Webp => "image/webp",
            Format::Bmp => "image/bmp",
            Format::Tiff => "image/tiff",
            Format::Gif => "image/gif",
            Format::Ico => "image/x-icon",
            Format::Svg => "image/svg+xml",
            Format::Csv => "text/csv",
            Format::Json => "application/json",
            Format::Yaml => "application/yaml",
            Format::Md => "text/markdown",
            Format::Html => "text/html",
            Format::Txt => "text/plain",
            Format::Ipynb => "application/x-ipynb+json",
            Format::Zip => "application/zip",
            Format::Unknown => "application/octet-stream",
        }
    }

    pub fn from_str_ext(s: &str) -> Self {
        match s.trim().trim_start_matches('.').to_ascii_lowercase().as_str() {
            "pdf" => Format::Pdf,
            "docx" => Format::Docx,
            "xlsx" => Format::Xlsx,
            "pptx" => Format::Pptx,
            "png" => Format::Png,
            "jpg" | "jpeg" => Format::Jpg,
            "webp" => Format::Webp,
            "bmp" => Format::Bmp,
            "tif" | "tiff" => Format::Tiff,
            "gif" => Format::Gif,
            "ico" => Format::Ico,
            "svg" => Format::Svg,
            "csv" => Format::Csv,
            "json" => Format::Json,
            "yaml" | "yml" => Format::Yaml,
            "md" | "markdown" => Format::Md,
            "html" | "htm" => Format::Html,
            "txt" | "log" => Format::Txt,
            "ipynb" => Format::Ipynb,
            "zip" => Format::Zip,
            _ => Format::Unknown,
        }
    }

    pub fn is_raster_image(self) -> bool {
        matches!(
            self,
            Format::Png
                | Format::Jpg
                | Format::Webp
                | Format::Bmp
                | Format::Tiff
                | Format::Gif
                | Format::Ico
        )
    }
}

pub fn detect(name: &str, bytes: &[u8]) -> Format {
    if bytes.starts_with(b"%PDF-") {
        return Format::Pdf;
    }
    if bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        return Format::Png;
    }
    if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) {
        return Format::Jpg;
    }
    if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        return Format::Webp;
    }
    if bytes.starts_with(b"BM") {
        return Format::Bmp;
    }
    if bytes.starts_with(b"II*\0") || bytes.starts_with(b"MM\0*") {
        return Format::Tiff;
    }
    if bytes.starts_with(b"GIF87a") || bytes.starts_with(b"GIF89a") {
        return Format::Gif;
    }
    if bytes.starts_with(&[0x00, 0x00, 0x01, 0x00]) {
        return Format::Ico;
    }
    if bytes.starts_with(b"PK\x03\x04") || bytes.starts_with(b"PK\x05\x06") {
        if let Some(ooxml) = detect_ooxml_zip(name, bytes) {
            return ooxml;
        }
        return Format::Zip;
    }

    // Check UTF-8 text markers for SVG, HTML, IPYNB notebook JSON, or generic JSON
    if let Ok(text) = std::str::from_utf8(&bytes[..bytes.len().min(1024)]) {
        let trimmed = text.trim_start().to_ascii_lowercase();
        if trimmed.starts_with("<svg") || (trimmed.starts_with("<?xml") && trimmed.contains("<svg")) {
            return Format::Svg;
        }
        if trimmed.starts_with("<!doctype html") || trimmed.starts_with("<html") {
            return Format::Html;
        }
    }

    if let Ok(full_text) = std::str::from_utf8(bytes) {
        let trimmed_start = full_text.trim_start();
        if trimmed_start.starts_with('{') {
            if let Ok(serde_json::Value::Object(map)) =
                serde_json::from_str::<serde_json::Value>(trimmed_start)
            {
                if map.get("cells").is_some_and(|v| v.is_array()) && map.contains_key("nbformat") {
                    return Format::Ipynb;
                }
            }
        }
    }

    let ext = name.rsplit('.').next().unwrap_or("");
    let by_ext = Format::from_str_ext(ext);
    if by_ext != Format::Unknown {
        return by_ext;
    }

    if std::str::from_utf8(bytes).is_ok() {
        return Format::Txt;
    }
    Format::Unknown
}

fn detect_ooxml_zip(name: &str, bytes: &[u8]) -> Option<Format> {
    let ext = name.rsplit('.').next().unwrap_or("");
    let by_ext = Format::from_str_ext(ext);
    if matches!(by_ext, Format::Docx | Format::Xlsx | Format::Pptx) {
        return Some(by_ext);
    }
    let archive = ZipArchive::new(Cursor::new(bytes)).ok()?;
    for entry_name in archive.file_names() {
        if entry_name == "word/document.xml" {
            return Some(Format::Docx);
        }
        if entry_name == "xl/workbook.xml" {
            return Some(Format::Xlsx);
        }
        if entry_name == "ppt/presentation.xml" {
            return Some(Format::Pptx);
        }
    }
    None
}

pub fn supported_targets(src: &str) -> Vec<&'static str> {
    match Format::from_str_ext(src) {
        f if f.is_raster_image() => vec!["png", "jpg", "webp", "bmp", "tiff", "ico", "gif", "pdf"],
        Format::Svg => vec!["png", "jpg", "webp", "pdf"],
        Format::Ipynb => vec!["html", "pdf", "md", "txt", "json", "zip"],
        Format::Docx => vec!["pdf", "html", "txt", "ipynb"],
        Format::Xlsx => vec!["pdf", "csv", "json", "txt"],
        Format::Pptx => vec!["pdf", "txt", "html"],
        Format::Pdf => vec!["ipynb", "txt", "html", "zip"],
        Format::Csv => vec!["json", "txt", "pdf"],
        Format::Json => vec!["csv", "yaml", "txt", "pdf", "ipynb"],
        Format::Yaml => vec!["json", "txt", "pdf"],
        Format::Md => vec!["html", "pdf", "ipynb", "txt"],
        Format::Txt => vec!["pdf", "html", "md", "ipynb"],
        Format::Html => vec!["pdf", "ipynb", "txt", "md"],
        Format::Zip => vec!["extract"],
        _ => vec!["zip"],
    }
}
