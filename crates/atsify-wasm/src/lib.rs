use std::collections::HashMap;

use atsify_core::convert::{self, OutFile};
use atsify_core::format;
use atsify_core::pdftools;
use atsify_core::sign::{self, Placement};
use atsify_core::vault;
use js_sys::{Array, Object, Reflect, Uint8Array};
use wasm_bindgen::prelude::*;

#[wasm_bindgen(start)]
pub fn init_panic_hook() {
    console_error_panic_hook::set_once();
}

#[wasm_bindgen(js_name = engineVersion)]
pub fn engine_version() -> String {
    atsify_core::ENGINE_VERSION.to_string()
}

#[wasm_bindgen]
pub fn detect(name: &str, bytes: &[u8]) -> String {
    format::detect(name, bytes).ext().to_string()
}

#[wasm_bindgen(js_name = supportedTargets)]
pub fn supported_targets(src: &str) -> Result<JsValue, JsValue> {
    let list = format::supported_targets(src);
    serde_wasm_bindgen::to_value(&list).map_err(|e| JsValue::from_str(&e.to_string()))
}

#[wasm_bindgen]
pub fn convert(name: &str, bytes: &[u8], target: &str) -> Result<Array, JsValue> {
    let out = convert::convert(name, bytes, target).map_err(err_to_js)?;
    out_files_to_js_array(out)
}

#[wasm_bindgen(js_name = convertMany)]
pub fn convert_many(names: Vec<String>, files_js: Array, target: &str) -> Result<Array, JsValue> {
    if names.len() != files_js.length() as usize {
        return Err(JsValue::from_str("Jumlah nama dan file tidak cocok"));
    }
    let mut pairs = Vec::with_capacity(names.len());
    for (idx, name) in names.into_iter().enumerate() {
        let item = files_js.get(idx as u32);
        let u8arr = Uint8Array::new(&item);
        pairs.push((name, u8arr.to_vec()));
    }
    let out = convert::convert_many(pairs, target).map_err(err_to_js)?;
    out_files_to_js_array(out)
}

#[wasm_bindgen(js_name = signPdf)]
pub fn sign_pdf(
    pdf_bytes: &[u8],
    placements_js: JsValue,
    assets_js: JsValue,
) -> Result<JsValue, JsValue> {
    let placements: Vec<Placement> = serde_wasm_bindgen::from_value(placements_js)
        .map_err(|e| JsValue::from_str(&format!("Placement tidak valid: {e}")))?;
    let assets = js_assets_to_map(assets_js)?;
    let signed = sign::sign_pdf(pdf_bytes, &placements, &assets).map_err(err_to_js)?;
    signed_to_js(signed)
}

#[wasm_bindgen(js_name = signImage)]
pub fn sign_image(
    img_bytes: &[u8],
    placements_js: JsValue,
    assets_js: JsValue,
    out_fmt: &str,
) -> Result<JsValue, JsValue> {
    let placements: Vec<Placement> = serde_wasm_bindgen::from_value(placements_js)
        .map_err(|e| JsValue::from_str(&format!("Placement tidak valid: {e}")))?;
    let assets = js_assets_to_map(assets_js)?;
    let signed = sign::sign_image(img_bytes, &placements, &assets, out_fmt).map_err(err_to_js)?;
    signed_to_js(signed)
}

#[wasm_bindgen(js_name = knockoutBackground)]
pub fn knockout_background(img_bytes: &[u8], threshold: u8) -> Result<Uint8Array, JsValue> {
    let out = vault::knockout_background(img_bytes, threshold).map_err(err_to_js)?;
    Ok(Uint8Array::from(out.as_slice()))
}

#[wasm_bindgen(js_name = smartExtractSignature)]
pub fn smart_extract_signature(
    img_bytes: &[u8],
    sensitivity: u8,
    ink_mode: &str,
) -> Result<JsValue, JsValue> {
    let extracted =
        vault::smart_extract_signature(img_bytes, sensitivity, ink_mode).map_err(err_to_js)?;
    let obj = Object::new();
    let u8arr = Uint8Array::from(extracted.png_bytes.as_slice());
    Reflect::set(&obj, &JsValue::from_str("pngBytes"), &u8arr)?;
    let bbox_arr = Array::new();
    for val in extracted.bbox {
        bbox_arr.push(&JsValue::from_f64(val as f64));
    }
    Reflect::set(&obj, &JsValue::from_str("bbox"), &bbox_arr)?;
    Reflect::set(
        &obj,
        &JsValue::from_str("width"),
        &JsValue::from_f64(extracted.width as f64),
    )?;
    Reflect::set(
        &obj,
        &JsValue::from_str("height"),
        &JsValue::from_f64(extracted.height as f64),
    )?;
    Ok(obj.into())
}

#[wasm_bindgen(js_name = vaultEncrypt)]
pub fn vault_encrypt(plain: &[u8], passphrase: &str) -> Result<Uint8Array, JsValue> {
    let out = vault::vault_encrypt(plain, passphrase).map_err(err_to_js)?;
    Ok(Uint8Array::from(out.as_slice()))
}

#[wasm_bindgen(js_name = vaultDecrypt)]
pub fn vault_decrypt(blob: &[u8], passphrase: &str) -> Result<Uint8Array, JsValue> {
    let out = vault::vault_decrypt(blob, passphrase).map_err(err_to_js)?;
    Ok(Uint8Array::from(out.as_slice()))
}

#[wasm_bindgen(js_name = sha256Hex)]
pub fn sha256_hex(bytes: &[u8]) -> String {
    sign::sha256_hex(bytes)
}

#[wasm_bindgen(js_name = mergePdfs)]
pub fn merge_pdfs(files_js: Array) -> Result<Uint8Array, JsValue> {
    let mut vecs = Vec::with_capacity(files_js.length() as usize);
    for idx in 0..files_js.length() {
        let item = files_js.get(idx);
        let u8arr = Uint8Array::new(&item);
        vecs.push(u8arr.to_vec());
    }
    let merged = pdftools::merge_pdfs(vecs).map_err(err_to_js)?;
    Ok(Uint8Array::from(merged.as_slice()))
}

#[wasm_bindgen(js_name = transformPdfPages)]
pub fn transform_pdf_pages(
    pdf_bytes: &[u8],
    selected_pages: &[u32],
    rotation_deltas: &[i32],
) -> Result<Uint8Array, JsValue> {
    let out = pdftools::transform_pdf_pages(pdf_bytes, selected_pages, rotation_deltas)
        .map_err(err_to_js)?;
    Ok(Uint8Array::from(out.as_slice()))
}

#[wasm_bindgen(js_name = splitPdfEachPage)]
pub fn split_pdf_each_page(base_name: &str, pdf_bytes: &[u8]) -> Result<Array, JsValue> {
    let files = pdftools::split_pdf_each_page(base_name, pdf_bytes).map_err(err_to_js)?;
    out_files_to_js_array(files)
}

#[wasm_bindgen(js_name = compressPdf)]
pub fn compress_pdf(pdf_bytes: &[u8], level: &str) -> Result<JsValue, JsValue> {
    let stats = pdftools::compress_pdf(pdf_bytes, level).map_err(err_to_js)?;
    let obj = Object::new();
    let u8arr = Uint8Array::from(stats.bytes.as_slice());
    Reflect::set(&obj, &JsValue::from_str("bytes"), &u8arr)?;
    Reflect::set(
        &obj,
        &JsValue::from_str("originalSize"),
        &JsValue::from_f64(stats.original_size as f64),
    )?;
    Reflect::set(
        &obj,
        &JsValue::from_str("compressedSize"),
        &JsValue::from_f64(stats.compressed_size as f64),
    )?;
    Reflect::set(
        &obj,
        &JsValue::from_str("pageCount"),
        &JsValue::from_f64(stats.page_count as f64),
    )?;
    Ok(obj.into())
}

fn out_files_to_js_array(files: Vec<OutFile>) -> Result<Array, JsValue> {
    let arr = Array::new();
    for f in files {
        let obj = Object::new();
        Reflect::set(&obj, &JsValue::from_str("name"), &JsValue::from_str(&f.name))?;
        Reflect::set(&obj, &JsValue::from_str("mime"), &JsValue::from_str(&f.mime))?;
        let u8arr = Uint8Array::from(f.bytes.as_slice());
        Reflect::set(&obj, &JsValue::from_str("bytes"), &u8arr)?;
        arr.push(&obj);
    }
    Ok(arr)
}

fn signed_to_js(signed: sign::SignedOutput) -> Result<JsValue, JsValue> {
    let obj = Object::new();
    let u8arr = Uint8Array::from(signed.bytes.as_slice());
    Reflect::set(&obj, &JsValue::from_str("bytes"), &u8arr)?;
    Reflect::set(
        &obj,
        &JsValue::from_str("sha256"),
        &JsValue::from_str(&signed.sha256),
    )?;
    Ok(obj.into())
}

fn js_assets_to_map(assets_js: JsValue) -> Result<HashMap<String, Vec<u8>>, JsValue> {
    let obj: Object = assets_js
        .dyn_into()
        .map_err(|_| JsValue::from_str("assets harus berupa object {id: Uint8Array}"))?;
    let keys = Object::keys(&obj);
    let mut map = HashMap::with_capacity(keys.length() as usize);
    for idx in 0..keys.length() {
        let key_val = keys.get(idx);
        let key = key_val
            .as_string()
            .ok_or_else(|| JsValue::from_str("Key aset harus string"))?;
        let val = Reflect::get(&obj, &key_val)?;
        let u8arr = Uint8Array::new(&val);
        map.insert(key, u8arr.to_vec());
    }
    Ok(map)
}

fn err_to_js(e: atsify_core::AtsifyError) -> JsValue {
    JsValue::from_str(&e.to_string())
}
