import { lazy } from 'react';
import type { CategoryId, CustomTool, Tool } from '../types';

const Audio = lazy(() => import('../custom/AudioTools'));
const Video = lazy(() => import('../custom/VideoTools'));
const Rec = lazy(() => import('../custom/Recorders'));

const mk = (component: CustomTool['component'], id: string, name: string, desc: string, mode: string, category: CategoryId = 'media', keywords?: string[]): CustomTool =>
  ({ kind: 'custom', category, id, name, desc, component, props: { mode }, keywords });
const a = (id: string, name: string, desc: string, mode: string, keywords?: string[]) => mk(Audio, id, name, desc, mode, 'media', keywords);
const v = (id: string, name: string, desc: string, mode: string, keywords?: string[]) => mk(Video, id, name, desc, mode, 'media', keywords);

export const mediaTools: Tool[] = [
  a('audio-inspector', 'Audio Inspector', 'Length, levels, channels and waveform of any audio file', 'inspector', ['metadata']),
  a('audio-trimmer', 'Audio Trimmer', 'Keep one stretch of a recording and discard the rest', 'trimmer', ['cut']),
  a('audio-waveform', 'Waveform Viewer', 'Draw the loudness shape of a recording as a picture', 'waveform'),
  a('audio-spectrogram', 'Audio Spectrogram', 'See frequencies over time and find the strongest pitch', 'spectrogram'),
  a('extract-audio', 'Extract Audio from Video', "Save a video's soundtrack as WAV", 'extract'),
  a('audio-volume', 'Change Audio Volume', 'Make audio louder or quieter', 'volume', ['gain']),
  a('audio-fade', 'Audio Fade In / Out', 'Ease the volume in at the start and out at the end', 'fade'),
  a('audio-speed', 'Audio Speed', 'Speed up or slow down, pitch follows', 'speed'),
  a('audio-tempo', 'Audio Tempo', 'Change speed while keeping pitch', 'tempo', ['time stretch']),
  a('audio-pitch', 'Audio Pitch', 'Shift pitch up or down while keeping length', 'pitch', ['transpose']),
  a('reverse-audio', 'Reverse Audio', 'Play a clip backwards', 'reverse'),
  a('normalize-audio', 'Normalize Audio', 'Bring the loudest peak up to a target level', 'normalize'),
  a('remove-silence', 'Remove Silence', 'Cut quiet gaps out of a recording', 'silence'),
  a('stereo-to-mono', 'Stereo to Mono', 'Mix both channels into one', 'mono'),
  a('audio-converter', 'Audio Converter', 'Convert MP3, M4A, OGG, FLAC and more to WAV', 'converter', ['mp3 to wav']),
  a('audio-joiner', 'Audio Joiner', 'Join several audio files into one', 'joiner', ['merge', 'concatenate']),
  a('frequency-sweep', 'Frequency Sweep', 'Generate a rising or falling test tone', 'sweep', ['chirp']),
  a('binaural-beats', 'Binaural Beats', 'Two close tones, one per ear', 'binaural'),
  a('dtmf-generator', 'DTMF Generator', 'The dual tones a phone keypad makes, for any digits', 'dtmf', ['touch tone']),

  v('video-inspector', 'Video Metadata', 'Duration, resolution and bitrate of a video', 'inspector'),
  v('video-frames', 'Video Frame Extractor', 'Pull still images out of a video at set intervals', 'frames', ['screenshot']),
  v('video-thumbnails', 'Video Thumbnails', 'One sheet of stills sampled across the whole video', 'thumbnails', ['contact sheet']),
  v('video-to-gif', 'Video to GIF', 'Convert a few seconds of video into a looping GIF', 'gif'),
  v('video-trim', 'Trim Video', 'Cut a clip out of a video', 'trim', ['cut']),
  v('video-crop', 'Crop Video', 'Crop to 1:1, 9:16, 4:5, 16:9 or 4:3', 'crop'),
  v('video-resize', 'Resize Video', 'Scale a video down to a smaller width', 'resize'),
  v('video-compress', 'Compress Video', 'Shrink a video by reducing its size and data rate', 'compress'),
  v('mute-video', 'Mute Video', 'Remove the audio track from a video', 'mute'),
  v('video-rotate', 'Rotate Video', 'Turn a video by 90 or 180 degrees', 'rotate'),
  v('video-speed', 'Video Speed', 'Speed a video up or slow it down', 'speed'),
  v('video-converter', 'Video Converter', 'Convert a video to WebM or MP4', 'convert'),
  mk(Video, 'gif-maker', 'GIF Maker', 'Combine pictures into a looping animation', 'images', 'images', ['animation']),

  mk(Rec, 'voice-recorder', 'Voice Recorder', 'Record from the microphone and save the audio', 'voice'),
  mk(Rec, 'webcam-recorder', 'Webcam Recorder', 'Record video from the camera', 'webcam'),
  mk(Rec, 'screen-recorder', 'Screen Recorder', 'Record a screen, window or tab', 'screen'),
  mk(Rec, 'webcam-photo', 'Webcam Photo', 'Take photos with the camera', 'photo', 'images'),
];
