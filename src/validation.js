export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

export function validateProfile(profile) {
  if (profile.full_name.trim().length < 2 || profile.full_name.trim().length > 120) {
    throw new Error('Please enter your full name (2-120 characters).');
  }
  const phone = profile.phone.trim();
  const digits = phone.replace(/\D/g, '').length;
  if (!/^\+?[0-9 ()-]{7,25}$/.test(phone) || digits < 7 || digits > 15) {
    throw new Error('Enter a valid contact number, including your country code.');
  }
  if (!profile.city.trim() || profile.city.trim().length > 100) {
    throw new Error('Please enter your city in Poland (up to 100 characters).');
  }
  if (!profile.college.trim() || profile.college.trim().length > 150) {
    throw new Error('Please enter your UP campus and college (up to 150 characters).');
  }
  const year = Number(profile.graduation_year);
  if (!Number.isInteger(year) || year < 1908 || year > new Date().getFullYear()) {
    throw new Error('Please enter a valid graduation year.');
  }
  if (!profile.privacy_accepted) {
    throw new Error('Please read and accept the privacy notice before submitting.');
  }
}

export async function validatePhoto(file) {
  if (file.size > 2 * 1024 * 1024) throw new Error('Your photo must be 2 MB or smaller.');
  const extensions = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
  if (!extensions[file.type]) throw new Error('Please choose a JPEG, PNG, or WebP photo.');
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  const png = [137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => bytes[index] === value);
  const webp = String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF'
    && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP';
  if (!({ 'image/jpeg': jpeg, 'image/png': png, 'image/webp': webp }[file.type])) {
    throw new Error('This file does not match its image format. Please choose another photo.');
  }
  return extensions[file.type];
}

export function isPublishableKey(key) {
  if (key.startsWith('sb_publishable_')) return true;
  try {
    const payload = JSON.parse(atob(key.split('.')[1]));
    return payload.role === 'anon';
  } catch {
    return false;
  }
}
