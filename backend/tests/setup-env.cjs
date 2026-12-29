const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'family-tree-test-'));
process.env.FAMILY_DATA_PATH = path.join(dir, 'family.json');
process.env.FAMILY_PHOTOS_DIR = path.join(dir, 'photos');
