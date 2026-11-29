const form = document.querySelector('#login');
const entry = document.querySelector('#password');
const status = document.querySelector('#status');
const utf8 = new TextDecoder();
let loading = false;
let bundle;

async function getBundle() {
  if (bundle) return bundle;
  const response = await fetch(new URL('./assets/room.bin', import.meta.url));
  if (!response.ok) throw new Error('Download failed. Please try again.');
  bundle = new Uint8Array(await response.arrayBuffer());
  return bundle;
}

async function unlock(password) {
  if (!globalThis.crypto?.subtle) throw new Error('Open this page using HTTPS or localhost.');
  const bytes = await getBundle();
  const source = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({
    name:'PBKDF2', salt:bytes.slice(0,16), iterations:600000, hash:'SHA-256'
  },source,{name:'AES-GCM',length:256},false,['decrypt']);
  let clear;
  try {
    clear = await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(16,28)},key,bytes.subarray(28));
  } catch {
    throw new Error('That password didn’t work. Try again.');
  }
  const stream = new Blob([clear]).stream().pipeThrough(new DecompressionStream('gzip'));
  const data = await new Response(stream).arrayBuffer();
  const headerLength = new DataView(data).getUint32(0,true);
  const files = JSON.parse(utf8.decode(new Uint8Array(data,4,headerLength)));
  const read = name => {
    const [start,length] = files[name];
    return data.slice(4+headerLength+start,4+headerLength+start+length);
  };
  const sceneURL = URL.createObjectURL(new Blob([read('walk.js')],{type:'text/javascript'}));
  try {
    const [three,{Reflector},{start}] = await Promise.all([
      import('./vendor/three.module.min.js'),import('./vendor/Reflector.js'),import(sceneURL)
    ]);
    await start(three,Reflector,read);
  } finally { URL.revokeObjectURL(sceneURL); }
}

form.addEventListener('submit',async event => {
  event.preventDefault();
  if (loading) return;
  loading = true;
  const submit = form.querySelector('button');
  submit.disabled = true;
  status.textContent = 'Opening the room…';
  try {
    await unlock(entry.value);
    entry.value = '';
    document.querySelector('#gate').hidden = true;
    document.querySelector('#experience').hidden = false;
    document.querySelector('#view').focus();
  } catch (error) {
    console.error(error.message);
    status.textContent = error.message;
    entry.focus(); entry.select();
  } finally {
    loading = false; submit.disabled = false;
  }
});
