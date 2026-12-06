use std::collections::VecDeque;
use std::io::Cursor;

use aes_gcm::aead::{Aead, KeyInit};
use aes_gcm::{Aes256Gcm, Nonce};
use argon2::Argon2;
use image::imageops::FilterType;
use image::{DynamicImage, ImageFormat, Rgba, RgbaImage};
use rand_core::{OsRng, RngCore};
use serde::{Deserialize, Serialize};

use crate::error::{AtsifyError, Result};

const VAULT_MAGIC: &[u8; 5] = b"ATSV1";
const SALT_LEN: usize = 16;
const NONCE_LEN: usize = 12;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExtractedSignature {
    pub png_bytes: Vec<u8>,
    /// Normalized [x, y, w, h] in [0..1] of detected signature region on source image
    pub bbox: [f32; 4],
    pub width: u32,
    pub height: u32,
}

/// Automatically detects the dominant handwritten signature / stamp region using
/// local adaptive background estimation (shadow-proof integral image), despeckling,
/// coarse connected-component clustering, transparent cutout, and optional ink recoloring.
pub fn smart_extract_signature(
    img_bytes: &[u8],
    sensitivity: u8,
    ink_mode: &str,
) -> Result<ExtractedSignature> {
    let mut img = image::load_from_memory(img_bytes)?;
    let (raw_w, raw_h) = (img.width(), img.height());
    let max_dim = raw_w.max(raw_h);
    if max_dim > 1800 {
        let scale = 1800.0 / max_dim as f32;
        let nw = ((raw_w as f32 * scale).round() as u32).max(1);
        let nh = ((raw_h as f32 * scale).round() as u32).max(1);
        img = img.resize_exact(nw, nh, FilterType::Lanczos3);
    }

    let mut rgba = img.to_rgba8();
    let (w, h) = rgba.dimensions();
    if w == 0 || h == 0 {
        return Err(AtsifyError::InvalidInput("Gambar kosong".into()));
    }

    // Build summed-area table (integral image) of pixel luminance.
    // Transparent pixels contribute 255.0 so alpha padding never biases local paper brightness.
    let stride = w as usize + 1;
    let mut sat = vec![0.0_f64; (h as usize + 1) * stride];
    for y in 0..h as usize {
        let mut row_sum = 0.0_f64;
        for x in 0..w as usize {
            let [r, g, b, a] = rgba.get_pixel(x as u32, y as u32).0;
            let lum = if a < 24 {
                255.0
            } else {
                0.2126 * r as f64 + 0.7152 * g as f64 + 0.0722 * b as f64
            };
            row_sum += lum;
            sat[(y + 1) * stride + (x + 1)] = sat[y * stride + (x + 1)] + row_sum;
        }
    }

    let sens = (sensitivity.clamp(1, 100) as f32) / 100.0;
    let low_diff = 38.0 - sens * 28.0; // 10..38 contrast floor
    let high_diff = low_diff + 26.0;
    let radius = ((w.min(h) / 14).max(16)) as i32;

    for y in 0..h {
        let y0 = (y as i32 - radius).max(0) as usize;
        let y1 = (y as i32 + radius + 1).min(h as i32) as usize;
        for x in 0..w {
            let px = rgba.get_pixel_mut(x, y);
            let [r, g, b, a] = px.0;
            if a < 8 {
                *px = Rgba([0, 0, 0, 0]);
                continue;
            }
            let x0 = (x as i32 - radius).max(0) as usize;
            let x1 = (x as i32 + radius + 1).min(w as i32) as usize;
            let area = ((x1 - x0) * (y1 - y0)).max(1) as f64;
            let local_sum = sat[y1 * stride + x1]
                - sat[y0 * stride + x1]
                - sat[y1 * stride + x0]
                + sat[y0 * stride + x0];
            let local_bg = (local_sum / area) as f32;

            let lum = 0.2126 * r as f32 + 0.7152 * g as f32 + 0.0722 * b as f32;
            let chroma = (r.max(g).max(b) - r.min(g).min(b)) as f32;
            let darkness = (local_bg - lum).max(0.0) + 0.35 * chroma;

            // Fallback against pure white paper when entire crop contains solid dark ink
            let global_darkness = (242.0 - lum).max(0.0) * 0.85;
            let score = darkness.max(if local_bg < 165.0 { global_darkness } else { 0.0 });

            let norm_alpha = if score <= low_diff {
                0.0
            } else if score >= high_diff {
                1.0
            } else {
                (score - low_diff) / (high_diff - low_diff)
            };
            let new_alpha = ((a as f32) * norm_alpha).round().clamp(0.0, 255.0) as u8;
            *px = Rgba([r, g, b, new_alpha]);
        }
    }

    // Zero outer 1% edge frame noise from mobile camera shadows/scanner borders (skip tiny <64px icons)
    if w >= 64 && h >= 64 {
        let bx = (w / 100).max(2);
        let by = (h / 100).max(2);
        for y in 0..h {
            for x in 0..w {
                if x < bx || x >= w - bx || y < by || y >= h - by {
                    rgba.get_pixel_mut(x, y).0[3] = 0;
                }
            }
        }
    }

    // Remove isolated 1px speckles with zero opaque 8-neighbors
    let alpha_copy: Vec<u8> = rgba.pixels().map(|p| p.0[3]).collect();
    for y in 0..h {
        for x in 0..w {
            let idx = (y * w + x) as usize;
            if alpha_copy[idx] == 0 {
                continue;
            }
            let mut neighbors = 0u8;
            let y_start = y.saturating_sub(1);
            let y_end = (y + 1).min(h - 1);
            let x_start = x.saturating_sub(1);
            let x_end = (x + 1).min(w - 1);
            for ny in y_start..=y_end {
                for nx in x_start..=x_end {
                    if nx == x && ny == y {
                        continue;
                    }
                    if alpha_copy[(ny * w + nx) as usize] > 28 {
                        neighbors += 1;
                    }
                }
            }
            if neighbors == 0 {
                rgba.get_pixel_mut(x, y).0[3] = 0;
            }
        }
    }

    // Coarse grid connected-component cluster detection to locate dominant signature strokes
    let cell = (w.min(h) / 36).clamp(4, 24);
    let gw = (w + cell - 1) / cell;
    let gh = (h + cell - 1) / cell;
    let mut cell_mass = vec![0u32; (gw * gh) as usize];
    for (x, y, p) in rgba.enumerate_pixels() {
        if p.0[3] > 32 {
            let cx = x / cell;
            let cy = y / cell;
            cell_mass[(cy * gw + cx) as usize] += 1;
        }
    }

    let mut comp_id = vec![0u32; (gw * gh) as usize];
    let mut comp_masses: Vec<u32> = vec![0]; // 1-based
    let mut next_id = 1u32;
    let mut queue = VecDeque::new();

    for sy in 0..gh {
        for sx in 0..gw {
            let s_idx = (sy * gw + sx) as usize;
            if cell_mass[s_idx] == 0 || comp_id[s_idx] != 0 {
                continue;
            }
            let cid = next_id;
            next_id += 1;
            let mut total = 0u32;
            comp_id[s_idx] = cid;
            queue.push_back((sx as i32, sy as i32));
            while let Some((cx, cy)) = queue.pop_front() {
                total += cell_mass[(cy as u32 * gw + cx as u32) as usize];
                for dy in -2..=2 {
                    for dx in -2..=2 {
                        let nx = cx + dx;
                        let ny = cy + dy;
                        if nx >= 0 && ny >= 0 && nx < gw as i32 && ny < gh as i32 {
                            let n_idx = (ny as u32 * gw + nx as u32) as usize;
                            if cell_mass[n_idx] > 0 && comp_id[n_idx] == 0 {
                                comp_id[n_idx] = cid;
                                queue.push_back((nx, ny));
                            }
                        }
                    }
                }
            }
            comp_masses.push(total);
        }
    }

    let max_mass = comp_masses.iter().copied().max().unwrap_or(0);
    let keep_min_mass = ((max_mass as f32) * 0.015).max(1.0) as u32;

    let mut min_x = w;
    let mut min_y = h;
    let mut max_x = 0u32;
    let mut max_y = 0u32;
    let mut any = false;

    for y in 0..h {
        for x in 0..w {
            let px = rgba.get_pixel_mut(x, y);
            let a = px.0[3];
            if a <= 12 {
                px.0[3] = 0;
                continue;
            }
            let cx = x / cell;
            let cy = y / cell;
            let cid = comp_id[(cy * gw + cx) as usize];
            if cid == 0 || comp_masses[cid as usize] < keep_min_mass {
                px.0[3] = 0;
                continue;
            }
            any = true;
            min_x = min_x.min(x);
            min_y = min_y.min(y);
            max_x = max_x.max(x);
            max_y = max_y.max(y);

            let [r, g, b, a] = px.0;
            *px = match ink_mode.to_ascii_lowercase().as_str() {
                "umber" => Rgba([61, 33, 23, a]),
                "ink" => Rgba([28, 18, 14, a]),
                "vermilion" => Rgba([217, 79, 42, a]),
                _ => Rgba([
                    ((r as f32) * 0.86).round() as u8,
                    ((g as f32) * 0.86).round() as u8,
                    ((b as f32) * 0.86).round() as u8,
                    a,
                ]),
            };
        }
    }

    if !any {
        let mut out = Cursor::new(Vec::new());
        DynamicImage::ImageRgba8(rgba).write_to(&mut out, ImageFormat::Png)?;
        return Ok(ExtractedSignature {
            png_bytes: out.into_inner(),
            bbox: [0.0, 0.0, 1.0, 1.0],
            width: w,
            height: h,
        });
    }

    let pad = 6u32;
    let x0 = min_x.saturating_sub(pad);
    let y0 = min_y.saturating_sub(pad);
    let x1 = (max_x + pad + 1).min(w);
    let y1 = (max_y + pad + 1).min(h);
    let cw = (x1 - x0).max(1);
    let ch = (y1 - y0).max(1);

    let cropped = image::imageops::crop_imm(&rgba, x0, y0, cw, ch).to_image();
    let mut out = Cursor::new(Vec::new());
    DynamicImage::ImageRgba8(cropped).write_to(&mut out, ImageFormat::Png)?;

    Ok(ExtractedSignature {
        png_bytes: out.into_inner(),
        bbox: [
            x0 as f32 / w as f32,
            y0 as f32 / h as f32,
            cw as f32 / w as f32,
            ch as f32 / h as f32,
        ],
        width: cw,
        height: ch,
    })
}

/// Converts light/paper background pixels of a scanned signature image into transparent alpha,
/// applies a 24-level soft edge ramp, trims transparent borders, and returns PNG bytes.
pub fn knockout_background(img_bytes: &[u8], threshold: u8) -> Result<Vec<u8>> {
    let mut rgba = image::load_from_memory(img_bytes)?.to_rgba8();
    let thresh = threshold as f32;
    let ramp = 24.0_f32;
    let low = (thresh - ramp).max(0.0);

    for pixel in rgba.pixels_mut() {
        let [r, g, b, a] = pixel.0;
        if a == 0 {
            continue;
        }
        let lum = 0.2126 * (r as f32) + 0.7152 * (g as f32) + 0.0722 * (b as f32);
        let new_alpha = if lum >= thresh {
            0
        } else if lum <= low {
            a
        } else {
            let factor = (thresh - lum) / (thresh - low).max(1.0);
            ((a as f32) * factor).round().clamp(0.0, 255.0) as u8
        };
        *pixel = Rgba([r, g, b, new_alpha]);
    }

    let trimmed = trim_transparent(&rgba);
    let mut out = Cursor::new(Vec::new());
    DynamicImage::ImageRgba8(trimmed).write_to(&mut out, ImageFormat::Png)?;
    Ok(out.into_inner())
}

fn trim_transparent(rgba: &RgbaImage) -> RgbaImage {
    let (w, h) = rgba.dimensions();
    let mut min_x = w;
    let mut min_y = h;
    let mut max_x = 0u32;
    let mut max_y = 0u32;
    let mut any = false;

    for (x, y, p) in rgba.enumerate_pixels() {
        if p[3] > 4 {
            any = true;
            min_x = min_x.min(x);
            min_y = min_y.min(y);
            max_x = max_x.max(x);
            max_y = max_y.max(y);
        }
    }

    if !any {
        return rgba.clone();
    }

    let pad = 4u32;
    let x0 = min_x.saturating_sub(pad);
    let y0 = min_y.saturating_sub(pad);
    let x1 = (max_x + pad + 1).min(w);
    let y1 = (max_y + pad + 1).min(h);
    image::imageops::crop_imm(rgba, x0, y0, x1 - x0, y1 - y0).to_image()
}

/// Format: `b"ATSV1" | salt[16] | nonce[12] | ciphertext`
pub fn vault_encrypt(plain: &[u8], passphrase: &str) -> Result<Vec<u8>> {
    if passphrase.is_empty() {
        return Err(AtsifyError::InvalidInput("Passphrase tidak boleh kosong".into()));
    }
    let mut salt = [0u8; SALT_LEN];
    let mut nonce_bytes = [0u8; NONCE_LEN];
    OsRng.fill_bytes(&mut salt);
    OsRng.fill_bytes(&mut nonce_bytes);

    let key = derive_key(passphrase, &salt)?;
    let cipher = Aes256Gcm::new_from_slice(&key).map_err(|_| AtsifyError::Crypto)?;
    let ciphertext = cipher
        .encrypt(Nonce::from_slice(&nonce_bytes), plain)
        .map_err(|_| AtsifyError::Crypto)?;

    let mut out = Vec::with_capacity(VAULT_MAGIC.len() + SALT_LEN + NONCE_LEN + ciphertext.len());
    out.extend_from_slice(VAULT_MAGIC);
    out.extend_from_slice(&salt);
    out.extend_from_slice(&nonce_bytes);
    out.extend_from_slice(&ciphertext);
    Ok(out)
}

pub fn vault_decrypt(blob: &[u8], passphrase: &str) -> Result<Vec<u8>> {
    let header_len = VAULT_MAGIC.len() + SALT_LEN + NONCE_LEN;
    if blob.len() <= header_len || &blob[..5] != VAULT_MAGIC {
        return Err(AtsifyError::Crypto);
    }
    let salt = &blob[5..5 + SALT_LEN];
    let nonce_bytes = &blob[5 + SALT_LEN..header_len];
    let ciphertext = &blob[header_len..];

    let key = derive_key(passphrase, salt)?;
    let cipher = Aes256Gcm::new_from_slice(&key).map_err(|_| AtsifyError::Crypto)?;
    cipher
        .decrypt(Nonce::from_slice(nonce_bytes), ciphertext)
        .map_err(|_| AtsifyError::Crypto)
}

fn derive_key(passphrase: &str, salt: &[u8]) -> Result<[u8; 32]> {
    let mut key = [0u8; 32];
    Argon2::default()
        .hash_password_into(passphrase.as_bytes(), salt, &mut key)
        .map_err(|_| AtsifyError::Crypto)?;
    Ok(key)
}
