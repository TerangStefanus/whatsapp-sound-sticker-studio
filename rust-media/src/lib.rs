use std::alloc::{alloc_zeroed, dealloc, Layout};
use std::slice;

const SIZE: u32 = 512;
const LIMIT: usize = 950_000;

#[derive(Debug, PartialEq)]
#[repr(u8)]
enum Invalid {
    Size = 1,
    Container,
    Header,
    Chunk,
    Metadata,
    Frame,
    FrameDuration,
    Duration,
    Ogg,
    Opus,
}

fn u24(bytes: &[u8]) -> u32 {
    u32::from_le_bytes([bytes[0], bytes[1], bytes[2], 0])
}

fn u32le(bytes: &[u8]) -> u32 {
    u32::from_le_bytes(bytes.try_into().unwrap())
}

fn validate(webp: &[u8], audio: &[u8], expected_exif: &[u8]) -> Result<(u32, u32), Invalid> {
    if webp.len() > LIMIT || audio.len() > LIMIT {
        return Err(Invalid::Size);
    }
    if webp.len() < 12 || &webp[..4] != b"RIFF" || &webp[8..12] != b"WEBP"
        || u32le(&webp[4..8]) as usize != webp.len() - 8
    {
        return Err(Invalid::Container);
    }

    let mut chunks = Vec::new();
    let mut remaining = &webp[12..];
    while !remaining.is_empty() {
        let header = remaining.get(..8).ok_or(Invalid::Header)?;
        let length = u32le(&header[4..]) as usize;
        let payload = remaining.get(8..).ok_or(Invalid::Chunk)?;
        let body = payload.get(..length).ok_or(Invalid::Chunk)?;
        remaining = payload.get(length..).ok_or(Invalid::Chunk)?;
        if length % 2 == 1 {
            remaining = remaining.get(1..).ok_or(Invalid::Chunk)?;
        }
        chunks.push((&header[..4], body));
    }
    let Some((b"VP8X", feature)) = chunks.first().copied() else {
        return Err(Invalid::Metadata);
    };
    if feature.len() != 10 || feature[0] & 0x0a != 0x0a
        || u24(&feature[4..7]) + 1 != SIZE || u24(&feature[7..10]) + 1 != SIZE
        || chunks.get(1).map(|chunk| chunk.0) != Some(b"ANIM")
        || chunks.last().copied() != Some((b"EXIF", expected_exif))
    {
        return Err(Invalid::Metadata);
    }

    let mut frames = 0;
    let mut duration = 0u64;
    for (_, frame) in chunks.into_iter().filter(|(kind, _)| *kind == b"ANMF") {
        if frame.len() < 25 || u24(&frame[0..3]) * 2 + u24(&frame[6..9]) + 1 > SIZE
            || u24(&frame[3..6]) * 2 + u24(&frame[9..12]) + 1 > SIZE
        {
            return Err(Invalid::Frame);
        }
        let milliseconds = u24(&frame[12..15]);
        if milliseconds == 0 {
            return Err(Invalid::FrameDuration);
        }
        duration += u64::from(milliseconds);
        frames += 1;
    }
    if frames == 0 {
        return Err(Invalid::Metadata);
    }
    if duration > 10_150 {
        return Err(Invalid::Duration);
    }
    if audio.len() < 47 || &audio[..4] != b"OggS" {
        return Err(Invalid::Ogg);
    }
    let offset = 27 + usize::from(audio[26]);
    let opus = audio.get(offset..offset + 19).ok_or(Invalid::Opus)?;
    if &opus[..8] != b"OpusHead" || opus[9] != 1 || u32le(&opus[12..16]) != 48_000 {
        return Err(Invalid::Opus);
    }
    Ok((duration as u32, frames))
}

// The host reserves one input region, writes three consecutive byte arrays,
// and releases the region after the synchronous call returns.
#[no_mangle]
pub extern "C" fn studio_alloc(length: usize) -> *mut u8 {
    let Ok(layout) = Layout::array::<u8>(length) else { return std::ptr::null_mut() };
    if length == 0 { return std::ptr::null_mut() }
    unsafe { alloc_zeroed(layout) }
}

/// # Safety
/// `pointer` must have been allocated by `studio_alloc` with this length.
#[no_mangle]
pub unsafe extern "C" fn studio_free(pointer: *mut u8, length: usize) {
    dealloc(pointer, Layout::array::<u8>(length).unwrap());
}

/// # Safety
/// `pointer` must address readable memory for the sum of the three lengths.
#[no_mangle]
pub unsafe extern "C" fn studio_validate(pointer: *const u8, webp: usize, audio: usize, exif: usize) -> u64 {
    let bytes = slice::from_raw_parts(pointer, webp + audio + exif);
    match validate(&bytes[..webp], &bytes[webp..webp + audio], &bytes[webp + audio..]) {
        Ok((duration, frames)) => u64::from(duration) << 32 | u64::from(frames),
        Err(error) => u64::from(error as u8),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn chunk(dst: &mut Vec<u8>, kind: &[u8; 4], data: &[u8]) {
        dst.extend_from_slice(kind);
        dst.extend_from_slice(&(data.len() as u32).to_le_bytes());
        dst.extend_from_slice(data);
        if data.len() % 2 == 1 {
            dst.push(0);
        }
    }

    fn fixture(duration: u16) -> (Vec<u8>, Vec<u8>) {
        let mut webp = b"RIFF\0\0\0\0WEBP".to_vec();
        chunk(&mut webp, b"VP8X", &[0x0a, 0, 0, 0, 255, 1, 0, 255, 1, 0]);
        chunk(&mut webp, b"ANIM", &[0; 6]);
        let mut frame = [0; 25];
        frame[6..8].copy_from_slice(&511u16.to_le_bytes());
        frame[9..11].copy_from_slice(&511u16.to_le_bytes());
        frame[12..14].copy_from_slice(&duration.to_le_bytes());
        chunk(&mut webp, b"ANMF", &frame);
        chunk(&mut webp, b"EXIF", b"audio hash");
        let size = (webp.len() - 8) as u32;
        webp[4..8].copy_from_slice(&size.to_le_bytes());
        let mut audio = vec![0; 47];
        audio[..4].copy_from_slice(b"OggS");
        audio[26] = 1;
        audio[28..36].copy_from_slice(b"OpusHead");
        audio[37] = 1;
        audio[40..44].copy_from_slice(&48_000u32.to_le_bytes());
        (webp, audio)
    }

    #[test]
    fn accepts_native_sticker_metadata_and_mono_opus() {
        let (webp, audio) = fixture(1200);
        assert_eq!(validate(&webp, &audio, b"audio hash"), Ok((1200, 1)));
        assert_eq!(validate(&webp, &audio, b"different"), Err(Invalid::Metadata));
    }

    #[test]
    fn rejects_invalid_duration_and_stereo() {
        let (webp, audio) = fixture(0);
        assert_eq!(validate(&webp, &audio, b"audio hash"), Err(Invalid::FrameDuration));
        let (webp, audio) = fixture(10_151);
        assert_eq!(validate(&webp, &audio, b"audio hash"), Err(Invalid::Duration));
        let (webp, mut audio) = fixture(1200);
        audio[37] = 2;
        assert_eq!(validate(&webp, &audio, b"audio hash"), Err(Invalid::Opus));
    }
}
