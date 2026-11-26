use std::io::Write;
use std::path::Path;

/// Minimal, dependency-free 16-bit PCM WAV writer used for the decode cache.
pub fn write_wav_i16(
    path: &Path,
    sample_rate: u32,
    channels: u16,
    samples: &[i16],
) -> std::io::Result<()> {
    let data_len = (samples.len() as u64) * 2;
    let block_align = channels * 2;
    let byte_rate = sample_rate * u32::from(block_align);

    let mut f = std::fs::File::create(path)?;
    f.write_all(b"RIFF")?;
    f.write_all(&((36u64 + data_len) as u32).to_le_bytes())?;
    f.write_all(b"WAVE")?;
    f.write_all(b"fmt ")?;
    f.write_all(&16u32.to_le_bytes())?; // fmt chunk size
    f.write_all(&1u16.to_le_bytes())?; // PCM
    f.write_all(&channels.to_le_bytes())?;
    f.write_all(&sample_rate.to_le_bytes())?;
    f.write_all(&byte_rate.to_le_bytes())?;
    f.write_all(&block_align.to_le_bytes())?;
    f.write_all(&16u16.to_le_bytes())?; // bits per sample
    f.write_all(b"data")?;
    f.write_all(&(data_len as u32).to_le_bytes())?;
    let mut buf = Vec::with_capacity(samples.len() * 2);
    for s in samples {
        buf.extend_from_slice(&s.to_le_bytes());
    }
    f.write_all(&buf)?;
    f.flush()?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn wav_header_is_well_formed() {
        let dir = std::env::temp_dir().join("cav-wav-test");
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("t.wav");
        write_wav_i16(&path, 44100, 2, &[0, 1, -1, 32767, -32768, 0]).unwrap();

        let bytes = std::fs::read(&path).unwrap();
        assert_eq!(&bytes[0..4], b"RIFF");
        assert_eq!(&bytes[8..12], b"WAVE");
        assert_eq!(&bytes[12..16], b"fmt ");
        assert_eq!(&bytes[20..22], &[1, 0]); // PCM
        assert_eq!(&bytes[22..24], &[2, 0]); // 2 channels
        assert_eq!(&bytes[24..28], &44100u32.to_le_bytes());
        assert_eq!(&bytes[34..36], &[16, 0]); // 16 bit
        assert_eq!(&bytes[36..40], b"data");
        assert_eq!(&bytes[40..44], &12u32.to_le_bytes()); // 6 samples * 2 bytes
        assert_eq!(bytes.len(), 44 + 12);
        let _ = std::fs::remove_dir_all(&dir);
    }
}
