#!/usr/bin/env node

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const archiver = require('archiver');
const yauzl = require('yauzl');
const { Command } = require('commander');
const chalk = require('chalk');

const program = new Command();

 
function success(message) {
  console.log(chalk.green(`✔ ${message}`));
}

function error(message) {
  console.error(chalk.red(`✖ ${message}`));
}

function info(message) {
  console.log(chalk.cyan(message));
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';

  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let size = bytes;
  let index = 0;

  while (size >= 1024 && index < units.length - 1) {
    size /= 1024;
    index++;
  }

  return `${size.toFixed(index === 0 ? 0 : 2)} ${units[index]}`;
}

function showProgress(label, current, total) {
  const percent = total > 0
    ? Math.min(100, Math.floor((current / total) * 100))
    : 100;

  const width = 25;
  const filled = Math.floor((percent / 100) * width);
  const bar = '#'.repeat(filled) + '-'.repeat(width - filled);

  process.stdout.write(
    `\r${label} [${bar}] ${percent}%`
  );
}

function finishProgress() {
  process.stdout.write('\n');
}

function getExistingPath(input) {
  const resolved = path.resolve(input);

  if (!fs.existsSync(resolved)) {
    throw new Error(`Path does not exist: ${input}`);
  }

  return resolved;
}

function ensureDirectory(directory) {
  fs.mkdirSync(directory, { recursive: true });
}

function ensureZipExtension(output) {
  return output.toLowerCase().endsWith('.zip')
    ? output
    : `${output}.zip`;
}

function isInsideDirectory(parent, target) {
  const relative = path.relative(parent, target);

  return (
    relative === '' ||
    (!path.isAbsolute(relative) &&
      relative !== '..' &&
      !relative.startsWith(`..${path.sep}`))
  );
}

 
async function compress(outputInput, sourceInput) {
  const source = getExistingPath(sourceInput);
  const output = path.resolve(ensureZipExtension(outputInput));

  if (source === output) {
    throw new Error('The output archive cannot be the source.');
  }

  if (fs.statSync(source).isDirectory() &&
      isInsideDirectory(source, output)) {
    throw new Error(
      'The output ZIP cannot be inside the folder being compressed.'
    );
  }

  if (fs.existsSync(output)) {
    throw new Error(
      `Output already exists: ${output}\n` +
      'Choose another name to avoid overwriting files.'
    );
  }

  ensureDirectory(path.dirname(output));

  const sourceName = path.basename(source);
  const sourceIsDirectory = fs.statSync(source).isDirectory();

  return new Promise((resolve, reject) => {
    const outputStream = fs.createWriteStream(output);
    const archive = archiver('zip', {
      zlib: { level: 6 }
    });

    let settled = false;

    function fail(err) {
      if (settled) return;
      settled = true;

      outputStream.destroy();

      fs.rm(output, { force: true }, () => {});
      reject(err);
    }

    outputStream.on('close', () => {
      if (settled) return;
      settled = true;

      finishProgress();

      success(`Archive created: ${output}`);
      info(`Archive size: ${formatBytes(archive.pointer())}`);

      resolve();
    });

    outputStream.on('error', fail);
    archive.on('error', fail);
    archive.on('warning', (err) => {
      // Missing files are errors for this tool.
      if (err.code === 'ENOENT') {
        fail(err);
      } else {
        fail(err);
      }
    });

    archive.on('progress', (data) => {
      const total = data.entries.total || 0;
      const processed = data.entries.processed || 0;

      showProgress('Compressing', processed, total);
    });

    archive.pipe(outputStream);

    if (sourceIsDirectory) {
      // Include the source directory itself in the archive.
      archive.directory(source, sourceName);
    } else {
      archive.file(source, { name: sourceName });
    }

    archive.finalize().catch(fail);
  });
}

 
function openZip(archivePath) {
  return new Promise((resolve, reject) => {
    yauzl.open(
      archivePath,
      {
        lazyEntries: true,
        autoClose: false,
        decodeStrings: true,
        validateEntrySizes: true
      },
      (err, zipfile) => {
        if (err) return reject(err);
        resolve(zipfile);
      }
    );
  });
}

function readNext(zipfile) {
  return new Promise((resolve, reject) => {
    const onEntry = (entry) => {
      cleanup();
      resolve(entry);
    };

    const onEnd = () => {
      cleanup();
      resolve(null);
    };

    const onError = (err) => {
      cleanup();
      reject(err);
    };

    function cleanup() {
      zipfile.removeListener('entry', onEntry);
      zipfile.removeListener('end', onEnd);
      zipfile.removeListener('error', onError);
    }

    zipfile.once('entry', onEntry);
    zipfile.once('end', onEnd);
    zipfile.once('error', onError);

    zipfile.readEntry();
  });
}

function readEntryStream(zipfile, entry) {
  return new Promise((resolve, reject) => {
    zipfile.openReadStream(entry, (err, stream) => {
      if (err) return reject(err);
      resolve(stream);
    });
  });
}

// --------------------------------------------------
// LIST: display archive contents
// --------------------------------------------------

async function listArchive(archiveInput) {
  const archivePath = getExistingPath(archiveInput);

  if (!fs.statSync(archivePath).isFile()) {
    throw new Error('The archive path must be a file.');
  }

  const zipfile = await openZip(archivePath);
  let count = 0;
  let totalBytes = 0;

  try {
    info(`Contents of: ${archivePath}\n`);

    console.log(
      `${'TYPE'.padEnd(10)} ${'SIZE'.padStart(12)}  NAME`
    );
    console.log('-'.repeat(65));

    while (true) {
      const entry = await readNext(zipfile);
      if (!entry) break;

      const name = entry.fileName;
      const isDirectory = name.endsWith('/');
      const size = Number(entry.uncompressedSize) || 0;

      console.log(
        `${(isDirectory ? 'Directory' : 'File').padEnd(10)} ` +
        `${formatBytes(size).padStart(12)}  ${name}`
      );

      if (!isDirectory) {
        totalBytes += size;
      }

      count++;
    }

    console.log('-'.repeat(65));
    info(`Entries: ${count}`);
    info(`Uncompressed file size: ${formatBytes(totalBytes)}`);
  } finally {
    zipfile.close();
  }
}

 
function getSafeEntryPath(destination, entryName) {
 
  
  const normalized = entryName.replace(/\\/g, '/');

  if (
    normalized.startsWith('/') ||
    /^[a-zA-Z]:/.test(normalized) ||
    normalized.includes('\0')
  ) {
    throw new Error(`Unsafe path inside archive: ${entryName}`);
  }

  const target = path.resolve(
    destination,
    ...normalized.split('/')
  );

  if (!isInsideDirectory(destination, target)) {
    throw new Error(`Unsafe path inside archive: ${entryName}`);
  }

  return target;
}

function extractEntry(zipfile, entry, destination) {
  return new Promise(async (resolve, reject) => {
    let stream;

    try {
      const name = entry.fileName;
      const target = getSafeEntryPath(destination, name);

      // Directory entry.
      if (name.endsWith('/')) {
        ensureDirectory(target);
        return resolve();
      }

      // Reject Unix symbolic links and other special file types.
      const unixMode = (entry.externalFileAttributes >>> 16) & 0xffff;
      const fileType = unixMode & 0o170000;

      if (fileType && fileType !== 0o100000) {
        throw new Error(`Unsupported special file in ZIP: ${name}`);
      }

      ensureDirectory(path.dirname(target));

      // Do not overwrite existing files.
      if (fs.existsSync(target)) {
        throw new Error(
          `Destination already contains: ${target}`
        );
      }

      stream = await readEntryStream(zipfile, entry);

      const output = fs.createWriteStream(target, {
        flags: 'wx'
      });

      stream.on('error', reject);
      output.on('error', reject);
      output.on('finish', resolve);

      stream.pipe(output);
    } catch (err) {
      if (stream) stream.destroy();
      reject(err);
    }
  });
}

async function extractArchive(archiveInput, destinationInput = '.') {
  const archivePath = getExistingPath(archiveInput);

  if (!fs.statSync(archivePath).isFile()) {
    throw new Error('The archive path must be a file.');
  }

  const destination = path.resolve(destinationInput);

  // Avoid extracting an archive into itself.
  if (destination === archivePath) {
    throw new Error('The destination cannot be the ZIP file itself.');
  }

  ensureDirectory(destination);

  const zipfile = await openZip(archivePath);
  let entries = [];
  let totalBytes = 0;

  try {
    // First pass: calculate progress and validate every path.
    while (true) {
      const entry = await readNext(zipfile);
      if (!entry) break;

      getSafeEntryPath(destination, entry.fileName);

      const name = entry.fileName;
      const unixMode =
        (entry.externalFileAttributes >>> 16) & 0xffff;
      const fileType = unixMode & 0o170000;

      if (fileType && fileType !== 0o100000 &&
          !name.endsWith('/')) {
        throw new Error(`Unsupported special file in ZIP: ${name}`);
      }

      entries.push({
        fileName: name,
        uncompressedSize: entry.uncompressedSize,
        compressedSize: entry.compressedSize,
        externalFileAttributes: entry.externalFileAttributes,
        crc32: entry.crc32
      });

      if (!name.endsWith('/')) {
        totalBytes += Number(entry.uncompressedSize) || 0;
      }
    }

    zipfile.close();
  } catch (err) {
    zipfile.close();
    throw err;
  }

  // Reopen for the extraction pass.
  const extractZip = await openZip(archivePath);
  let completedBytes = 0;
  let completedEntries = 0;

  try {
    info(`Extracting to: ${destination}\n`);

    while (true) {
      const entry = await readNext(extractZip);
      if (!entry) break;

      await extractEntry(extractZip, entry, destination);

      completedEntries++;

      if (!entry.fileName.endsWith('/')) {
        completedBytes += Number(entry.uncompressedSize) || 0;
      }

      
      const percent = totalBytes > 0
        ? Math.min(100, completedBytes / totalBytes * 100)
        : (entries.length
            ? completedEntries / entries.length * 100
            : 100);

      showProgress(
        'Extracting',
        percent,
        100
      );
    }

    finishProgress();
    success(`Extracted ${completedEntries} entries.`);
    info(`Destination: ${destination}`);
  } finally {
    extractZip.close();
  }
}

 
program
  .name('ziptool')
  .description('A simple ZIP compression and extraction tool')
  .version('1.0.0');

program
  .command('compress')
  .description('Compress a file or folder into a ZIP archive')
  .argument('<output.zip>', 'Output ZIP archive')
  .argument('<file_or_folder>', 'File or folder to compress')
  .action(async (output, source) => {
    await compress(output, source);
  });

program
  .command('extract')
  .description('Extract a ZIP archive')
  .argument('<archive.zip>', 'ZIP archive to extract')
  .argument('[destination_folder]', 'Destination folder', '.')
  .action(async (archive, destination) => {
    await extractArchive(archive, destination);
  });

program
  .command('list')
  .description('List files and folders inside a ZIP archive')
  .argument('<archive.zip>', 'ZIP archive to inspect')
  .action(async (archive) => {
    await listArchive(archive);
  });

program
  .command('help')
  .description('Show help and usage examples')
  .action(() => {
    program.outputHelp();
    console.log(`
Examples:
  node ziptool.js compress backup.zip ./my-folder
  node ziptool.js compress photos.zip ./photo.jpg
  node ziptool.js extract backup.zip ./restored
  node ziptool.js list backup.zip
  node ziptool.js help
`);
  });

program.showHelpAfterError();

program.parseAsync(process.argv).catch((err) => {
  finishProgress();
  error(err.message || 'An unexpected error occurred.');
  process.exitCode = 1;
});