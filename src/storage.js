const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// Saves uploads to disk under a random name (never the user's file name). Swappable for cloud storage later.
function createLocalStorage(dir = process.env.UPLOAD_DIR || path.join(__dirname, '..', 'uploads')) {
  return {
    dir,
    async save(buffer, ext) {
      await fs.promises.mkdir(dir, { recursive: true });
      const name = `${crypto.randomBytes(16).toString('hex')}.${ext}`;
      await fs.promises.writeFile(path.join(dir, name), buffer);
      return `/api/uploads/${name}`;
    },
  };
}
module.exports = { createLocalStorage };
