use std::io::Write;

use flate2::{write::ZlibEncoder, Compression};
use image::RgbaImage;
use lopdf::{dictionary, Document, Object, ObjectId, Stream};

/// Embeds an RGBA image into a `lopdf::Document` as a DeviceRGB XObject with an optional
/// separate `/SMask` DeviceGray alpha stream so transparent signatures preserve transparency.
pub fn embed_rgba_image(doc: &mut Document, rgba: &RgbaImage) -> ObjectId {
    let (width, height) = rgba.dimensions();
    let pixel_count = (width as usize) * (height as usize);
    let mut rgb_raw = Vec::with_capacity(pixel_count * 3);
    let mut alpha_raw = Vec::with_capacity(pixel_count);
    let mut has_alpha = false;

    for p in rgba.pixels() {
        rgb_raw.push(p[0]);
        rgb_raw.push(p[1]);
        rgb_raw.push(p[2]);
        alpha_raw.push(p[3]);
        if p[3] < 255 {
            has_alpha = true;
        }
    }

    let rgb_compressed = zlib_compress(&rgb_raw);
    let mut img_dict = dictionary! {
        "Type" => "XObject",
        "Subtype" => "Image",
        "Width" => width as i64,
        "Height" => height as i64,
        "ColorSpace" => "DeviceRGB",
        "BitsPerComponent" => 8,
        "Filter" => "FlateDecode",
    };

    if has_alpha {
        let alpha_compressed = zlib_compress(&alpha_raw);
        let smask_dict = dictionary! {
            "Type" => "XObject",
            "Subtype" => "Image",
            "Width" => width as i64,
            "Height" => height as i64,
            "ColorSpace" => "DeviceGray",
            "BitsPerComponent" => 8,
            "Filter" => "FlateDecode",
        };
        let smask_id = doc.add_object(Object::Stream(Stream::new(smask_dict, alpha_compressed)));
        img_dict.set("SMask", smask_id);
    }

    doc.add_object(Object::Stream(Stream::new(img_dict, rgb_compressed)))
}

fn zlib_compress(data: &[u8]) -> Vec<u8> {
    let mut encoder = ZlibEncoder::new(Vec::new(), Compression::default());
    let _ = encoder.write_all(data);
    encoder.finish().unwrap_or_else(|_| data.to_vec())
}
