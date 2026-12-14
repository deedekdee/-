/**
 * Generates a valid Windows 64x64 PNG-compressed .ico binary for desktop shortcuts.
 */
export async function generateLibraryIcoBytes(): Promise<Uint8Array> {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Rounded dark-blue badge background
    ctx.fillStyle = '#0B162C';
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(2, 2, 60, 60, 14);
    } else {
      ctx.rect(2, 2, 60, 60);
    }
    ctx.fill();

    // Accent border
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(3, 3, 58, 58, 13);
    } else {
      ctx.rect(3, 3, 58, 58);
    }
    ctx.stroke();

    // Open book left page
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.moveTo(14, 20);
    ctx.quadraticCurveTo(24, 17, 32, 22);
    ctx.lineTo(32, 46);
    ctx.quadraticCurveTo(23, 42, 14, 45);
    ctx.closePath();
    ctx.fill();

    // Open book right page
    ctx.fillStyle = '#E0F2FE';
    ctx.beginPath();
    ctx.moveTo(50, 20);
    ctx.quadraticCurveTo(40, 17, 32, 22);
    ctx.lineTo(32, 46);
    ctx.quadraticCurveTo(41, 42, 50, 45);
    ctx.closePath();
    ctx.fill();

    // Gold spine ribbon
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(30.5, 21, 3, 27);

    // Text lines inside pages
    ctx.fillStyle = '#0284C7';
    ctx.fillRect(18, 27, 9, 2);
    ctx.fillRect(18, 32, 9, 2);
    ctx.fillRect(18, 37, 7, 2);
    ctx.fillRect(37, 27, 9, 2);
    ctx.fillRect(37, 32, 9, 2);
    ctx.fillRect(37, 37, 7, 2);
  }

  const pngBlob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to create icon PNG'));
    }, 'image/png');
  });

  const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());
  const ico = new Uint8Array(22 + pngBytes.length);
  const view = new DataView(ico.buffer);

  // ICONDIR header (6 bytes)
  view.setUint16(0, 0, true); // reserved
  view.setUint16(2, 1, true); // type = 1 (ICO)
  view.setUint16(4, 1, true); // count = 1 image

  // ICONDIRENTRY (16 bytes)
  ico[6] = size; // width
  ico[7] = size; // height
  ico[8] = 0; // color count
  ico[9] = 0; // reserved
  view.setUint16(10, 1, true); // color planes
  view.setUint16(12, 32, true); // bits per pixel
  view.setUint32(14, pngBytes.length, true); // image data size
  view.setUint32(18, 22, true); // image data offset

  ico.set(pngBytes, 22);
  return ico;
}
