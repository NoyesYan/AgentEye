use std::collections::HashMap;
use std::io::Cursor;
use std::sync::mpsc;
use tracing::{info, warn};

/// Thread-safe sound manager using a channel to a dedicated audio thread
pub struct SoundManager {
    sender: mpsc::Sender<SoundCommand>,
    pub enabled: bool,
    pub volume: f32,
}

enum SoundCommand {
    Play(String, f32),
}

// Safety: SoundManager only holds a mpsc::Sender which is Send+Sync
unsafe impl Send for SoundManager {}
unsafe impl Sync for SoundManager {}

impl SoundManager {
    pub fn new() -> Self {
        let (tx, rx) = mpsc::channel::<SoundCommand>();

        // Spawn a dedicated thread for audio playback (OutputStream is !Send)
        std::thread::Builder::new()
            .name("agenteye-audio".into())
            .spawn(move || {
                let output = match rodio::OutputStream::try_default() {
                    Ok((stream, handle)) => Some((stream, handle)),
                    Err(e) => {
                        warn!("Failed to initialize audio: {e}");
                        None
                    }
                };

                let sounds = load_builtin_sounds();

                for cmd in rx {
                    match cmd {
                        SoundCommand::Play(name, volume) => {
                            if let Some((_, ref handle)) = output {
                                if let Some(data) = sounds.get(&name) {
                                    let cursor = Cursor::new(data.clone());
                                    match handle.play_once(cursor) {
                                        Ok(sink) => {
                                            sink.set_volume(volume);
                                            sink.detach();
                                        }
                                        Err(e) => {
                                            warn!("Play error '{name}': {e}");
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            })
            .ok();

        info!("Sound manager initialized");

        Self {
            sender: tx,
            enabled: true,
            volume: 0.7,
        }
    }

    pub fn play(&self, name: &str) {
        if !self.enabled {
            return;
        }
        let _ = self
            .sender
            .send(SoundCommand::Play(name.to_string(), self.volume));
    }
}

fn load_builtin_sounds() -> HashMap<String, Vec<u8>> {
    let mut sounds = HashMap::new();
    sounds.insert("permission_request".into(), generate_beep(880.0, 0.15));
    sounds.insert("session_start".into(), generate_beep(523.0, 0.1));
    sounds.insert("approval".into(), generate_beep(1046.0, 0.08));
    sounds.insert("error".into(), generate_beep(220.0, 0.2));
    sounds
}

/// Generate a simple sine wave beep as a WAV in memory
fn generate_beep(freq: f32, duration_secs: f32) -> Vec<u8> {
    let sample_rate: u32 = 44100;
    let num_samples = (sample_rate as f32 * duration_secs) as usize;
    let mut samples = Vec::with_capacity(num_samples);

    for i in 0..num_samples {
        let t = i as f32 / sample_rate as f32;
        let fade_samples = (sample_rate as f32 * 0.01) as usize;
        let envelope = if i < fade_samples {
            i as f32 / fade_samples as f32
        } else if i > num_samples - fade_samples {
            (num_samples - i) as f32 / fade_samples as f32
        } else {
            1.0
        };
        let sample = (t * freq * 2.0 * std::f32::consts::PI).sin() * envelope * 0.3;
        samples.push((sample * i16::MAX as f32) as i16);
    }

    let data_size = (num_samples * 2) as u32;
    let file_size = 36 + data_size;
    let mut wav = Vec::with_capacity(file_size as usize + 8);

    wav.extend_from_slice(b"RIFF");
    wav.extend_from_slice(&file_size.to_le_bytes());
    wav.extend_from_slice(b"WAVE");
    wav.extend_from_slice(b"fmt ");
    wav.extend_from_slice(&16u32.to_le_bytes());
    wav.extend_from_slice(&1u16.to_le_bytes());
    wav.extend_from_slice(&1u16.to_le_bytes());
    wav.extend_from_slice(&sample_rate.to_le_bytes());
    wav.extend_from_slice(&(sample_rate * 2).to_le_bytes());
    wav.extend_from_slice(&2u16.to_le_bytes());
    wav.extend_from_slice(&16u16.to_le_bytes());
    wav.extend_from_slice(b"data");
    wav.extend_from_slice(&data_size.to_le_bytes());
    for sample in samples {
        wav.extend_from_slice(&sample.to_le_bytes());
    }

    wav
}
