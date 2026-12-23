// A short local voice note travels with the task in normal backup/restore.
export const VOICE_MAX_BYTES = 512 * 1024;
export const VOICE_MAX_SECONDS = 60;
export const VOICE_MIMES = ['audio/webm','audio/mp4','audio/ogg','audio/mpeg','audio/wav','audio/x-wav','audio/aac','audio/m4a','audio/x-m4a'];
export const voiceMime = type => { const t = String(type || '').toLowerCase().split(';')[0].trim(); return VOICE_MIMES.includes(t) ? t : ''; };
export function validVoiceData(value) {
  if (typeof value !== 'string' || value.length > Math.ceil(VOICE_MAX_BYTES/3)*4+128) return false;
  const m = /^data:(audio\/[a-z0-9-]+);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!m || !voiceMime(m[1]) || m[2].length % 4 !== 0) return false;
  return (m[2].length/4*3 - (m[2].endsWith('==') ? 2 : m[2].endsWith('=') ? 1 : 0)) <= VOICE_MAX_BYTES;
}
