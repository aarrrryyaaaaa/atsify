use thiserror::Error;

pub type Result<T> = std::result::Result<T, AtsifyError>;

#[derive(Debug, Error)]
pub enum AtsifyError {
    #[error("Format tidak didukung atau tidak dikenali: {0}")]
    UnsupportedFormat(String),

    #[error("Input tidak valid: {0}")]
    InvalidInput(String),

    #[error("Gagal memproses gambar: {0}")]
    Image(#[from] image::ImageError),

    #[error("Gagal memproses PDF: {0}")]
    Pdf(String),

    #[error("Gagal memproses arsip ZIP: {0}")]
    Zip(String),

    #[error("Gagal membaca/menulis data terstruktur: {0}")]
    Data(String),

    #[error("Kunci sandi salah atau data brankas rusak")]
    Crypto,

    #[error("Kesalahan IO: {0}")]
    Io(#[from] std::io::Error),
}
