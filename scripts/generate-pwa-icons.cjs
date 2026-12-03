const sharp = require("sharp");
const fs = require("fs");

const dir = "public/pwa";
fs.mkdirSync(dir, { recursive: true });

async function makeIcon(size, maskable, filename) {
  const pad = maskable ? Math.round(size * 0.14) : Math.round(size * 0.08);
  const inner = size - pad * 2;
  const svg = `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">
    <rect width="100%" height="100%" rx="${maskable ? 0 : Math.round(size * 0.18)}" fill="#08111f"/>
    <g transform="translate(${pad} ${pad}) scale(${inner / 52})" fill="none">
      <defs><linearGradient id="g" x1="7" y1="42" x2="43" y2="9" gradientUnits="userSpaceOnUse"><stop stop-color="#2563EB"/><stop offset="1" stop-color="#4DD4DF"/></linearGradient></defs>
      <path d="M40.4 13.3A19 19 0 1 0 40.4 38.7" stroke="url(#g)" stroke-width="5.5" stroke-linecap="round"/>
      <path d="M25.8 35V17.5h12.5M31.4 23.1l6.9-6.9 6.1 6.1" stroke="#F5F8FC" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="14.7" cy="17" r="2.3" fill="#4DD4DF"/>
      <circle cx="14.7" cy="35" r="2.3" fill="#60A5FA"/>
    </g>
  </svg>`;
  await sharp(Buffer.from(svg)).png().toFile(`${dir}/${filename}`);
}

Promise.all([
  makeIcon(192, false, "icon-192x192.png"),
  makeIcon(512, false, "icon-512x512.png"),
  makeIcon(192, true, "maskable-icon-192x192.png"),
  makeIcon(512, true, "maskable-icon-512x512.png"),
  makeIcon(180, false, "icon-180x180.png"),
]).then(() => console.log("Generated PWA PNG icons"));
