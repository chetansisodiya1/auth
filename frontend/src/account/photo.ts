export async function makeAvatar(file: File) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
    throw new Error('Choose a JPG, PNG or WebP photo.')
  if (file.size > 5 * 1024 * 1024) throw new Error('Choose a photo under 5 MB.')
  const image = await createImageBitmap(file).catch(() => null)
  if (!image) throw new Error('This photo couldn’t be read. Choose another file.')
  try {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 256
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('This browser couldn’t resize the photo.')
    const side = Math.min(image.width, image.height)
    ctx.fillStyle = '#f7f7f8'
    ctx.fillRect(0, 0, 256, 256)
    ctx.drawImage(
      image,
      (image.width - side) / 2,
      (image.height - side) / 2,
      side,
      side,
      0,
      0,
      256,
      256,
    )
    return canvas.toDataURL('image/jpeg', 0.88)
  } finally {
    image.close()
  }
}
