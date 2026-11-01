#!/usr/bin/env node
/** Copy the product's reviewed image inventory without changing its PNG bytes. */
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { basename, dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const sourceFlag = args.indexOf('--source');
if (sourceFlag < 0 || !args[sourceFlag + 1]) throw new Error('Pass --source <product repository>');
const source = resolve(args[sourceFlag + 1]);
const approvedSourceCommit = 'd82ebd2df19bb86cef00b038d03e05d7b02058d2';
const currentCaptureCommit = '62563ae1626f966bd063ce0e38c53353de84ba22';
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const sourceHead = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: source, encoding: 'utf8' }).trim();
if (sourceHead !== approvedSourceCommit) throw new Error(`Expected product source ${approvedSourceCommit}; found ${sourceHead}`);

async function findInventories(directory) {
  const found = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) found.push(...await findInventories(path));
    else if (entry.isFile() && entry.name === 'inventory.json') found.push(path);
  }
  return found;
}

const approvedBytes = await readFile(resolve(source, 'apps/docs/approved-assets.json'));
const approved = JSON.parse(approvedBytes);
if (!Array.isArray(approved) || approved.length !== 40 || approved.some((item) => item.reviewedForPublication !== true)) {
  throw new Error('The product approval list must contain exactly 40 publication-approved images.');
}

const records = new Map();
for (const inventoryPath of await findInventories(resolve(source, 'docs/evidence'))) {
  const inventoryBytes = await readFile(inventoryPath);
  const inventory = JSON.parse(inventoryBytes);
  const relativeInventory = relative(source, inventoryPath).split(sep).join('/');
  const inventoryHash = digest(inventoryBytes);
  for (const record of inventory.records || inventory.images || []) {
    if (typeof record.path !== 'string') continue;
    const previous = records.get(record.path);
    if (previous) {
      if (JSON.stringify(previous.record) !== JSON.stringify(record)) throw new Error(`Conflicting source inventory rows: ${record.path}`);
      if (relativeInventory.split('/').length <= previous.relativeInventory.split('/').length) continue;
    }
    records.set(record.path, { record, inventory, relativeInventory, inventoryHash });
  }
}
const documentedRoutes = new Map([
  ['docs/evidence/desktop/current-20261101/inventory.json', 'Lowlevel direct CLI on a named off-screen desktop; page-only capture with CDP.'],
  ['docs/evidence/desktop/layout-20261101/inventory.json', 'Lowlevel direct CLI on a named off-screen desktop; page-only capture with CDP and renderer keyboard events.'],
  ['docs/evidence/desktop/repair-20261101/inventory.json', 'Named off-screen desktop with isolated application data and page-only CDP capture.'],
  ['docs/evidence/handbook/inventory.json', 'Named off-screen desktop with an isolated reading profile and emulated page viewport.'],
]);

const previous = JSON.parse(await readFile(resolve(root, 'public/evidence.json'), 'utf8'));
const priorWorldLens = new Map(previous.images.filter((item) => item.file.startsWith('images/worldlens/')).map((item) => [item.sourceCommit + ':' + basename(item.file), item]));
const staged = [];
for (const approval of approved) {
  const sourceImage = resolve(source, approval.path);
  const sourceBytes = await readFile(sourceImage);
  const sourceHash = digest(sourceBytes);
  if (sourceHash !== approval.sha256) throw new Error(`Approved PNG hash mismatch: ${approval.path}`);
  if (sourceBytes.toString('hex', 0, 8) !== '89504e470d0a1a0a') throw new Error(`Invalid PNG signature: ${approval.path}`);
  const dimensions = { width: sourceBytes.readUInt32BE(16), height: sourceBytes.readUInt32BE(20) };
  const match = records.get(approval.path);
  if (!match) throw new Error(`Approved image has no source inventory row: ${approval.path}`);
  const { record, inventory, relativeInventory, inventoryHash } = match;
  if (record.captureSha256 !== sourceHash || record.inspectionStatus !== 'inspected') throw new Error(`Source record does not match reviewed bytes: ${approval.path}`);
  if (record.sourceCommit !== currentCaptureCommit && !/^[a-f0-9]{40}$/u.test(record.sourceCommit || '')) throw new Error(`Invalid source revision: ${approval.path}`);

  const worldLens = approval.path.startsWith('docs/evidence/desktop/worldlens/');
  const imagePath = worldLens
    ? `images/worldlens/${basename(approval.path)}`
    : `images/material-browser/${approval.path.slice('docs/evidence/'.length)}`;
  const destination = resolve(root, 'public', imagePath);
  const allowed = resolve(root, 'public') + sep;
  if (!destination.startsWith(allowed)) throw new Error(`Image target escaped the public folder: ${approval.path}`);
  if (worldLens) {
    const existing = await readFile(destination);
    if (digest(existing) !== sourceHash) throw new Error(`Existing gallery image differs from approved original: ${imagePath}`);
  } else {
    await mkdir(dirname(destination), { recursive: true });
    let existingBytes;
    try { existingBytes = await readFile(destination); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    if (existingBytes) {
      if (digest(existingBytes) !== sourceHash) throw new Error(`Existing staged image differs from approved original: ${imagePath}`);
    } else {
      await copyFile(sourceImage, destination, 0x1);
      if (digest(await readFile(destination)) !== sourceHash) throw new Error(`Staged image readback differs: ${imagePath}`);
    }
  }

  const sourceInventoryUrl = `https://github.com/Ding-Ding-Projects/material-browser/blob/${approvedSourceCommit}/${relativeInventory}`;
  const productImageUrl = `https://github.com/Ding-Ding-Projects/material-browser/blob/${approvedSourceCommit}/${approval.path}`;
  const existing = worldLens ? priorWorldLens.get(`${record.sourceCommit}:${basename(approval.path)}`) : null;
  const capturedAtUtc = record.capturedAt || record.capturedAtUtc || null;
  const viewport = record.viewport || (Number.isFinite(record.viewportWidth) && Number.isFinite(record.viewportHeight)
    ? { width: record.viewportWidth, height: record.viewportHeight }
    : null);
  const limitations = Array.isArray(record.limitations)
    ? record.limitations.join(' ')
    : record.limits || record.limitation || 'This image records the listed visual state. It does not prove behavior outside the linked interaction evidence.';
  const route = inventory.route || documentedRoutes.get(relativeInventory) || 'Not recorded in the linked source inventory.';

  const item = existing ? { ...existing } : {
    id: `${record.id}-${digest(Buffer.from(approval.path)).slice(0, 8)}`,
    file: imagePath,
    surface: record.screen || 'interface',
    title: record.state || record.title || record.id,
    alt: `Visual capture of ${record.state || record.title || record.id}`,
    sourceCommit: record.sourceCommit,
    theme: record.theme || 'not recorded',
    language: record.language || 'not recorded',
    capturedAtUtc,
    imageSha256: sourceHash,
    imageDimensions: dimensions,
    recordedViewport: viewport,
    windowSize: record.window || null,
    cssViewport: record.cssViewport || null,
    zoomFactor: record.zoom,
    recordedScale: record.scale,
    artifactLabel: 'Not named in the linked source inventory',
    artifactSha256: record.artifactSha256,
    receiptSha256: record.interactionReceiptSha256,
    interactionProofId: record.interactionProofId,
    interactionReceiptSha256: record.interactionReceiptSha256,
    captureRoute: route,
    scaleMethod: record.scaleEvidence || record.scaleMethod || (record.scale !== undefined
      ? 'The source inventory records this scale value but does not identify physical display scaling.'
      : 'Not recorded in the linked source inventory.'),
    limitations,
  };
  Object.assign(item, {
    sourceImagePath: approval.path,
    sourceImageUrl: productImageUrl,
    sourceInventoryPath: relativeInventory,
    sourceInventoryUrl,
    sourceInventorySha256: inventoryHash,
    publicationReview: 'Included in the product publication approval list and visually reviewed in this refresh.',
    imageDimensions: dimensions,
    capturedAtUtc,
    recordedViewport: viewport,
    windowSize: record.window || item.windowSize || null,
    cssViewport: record.cssViewport || item.cssViewport || null,
    artifactSha256: record.artifactSha256,
    interactionReceiptSha256: record.interactionReceiptSha256,
    captureRoute: route,
    limitations,
  });
  staged.push(item);
}

if (new Set(staged.map((item) => item.id)).size !== 40 || new Set(staged.map((item) => item.file)).size !== 40) {
  throw new Error('The approved inventory contains duplicate image identifiers or public paths.');
}
staged.sort((a, b) => Number(b.sourceCommit === currentCaptureCommit) - Number(a.sourceCommit === currentCaptureCommit));
const data = {
  galleryTitle: 'Material Browser reviewed interface evidence',
  sourceRepository: 'https://github.com/Ding-Ding-Projects/material-browser',
  sourceMainCommit: approvedSourceCommit,
  currentCaptureCommit,
  approvedInventoryPath: 'apps/docs/approved-assets.json',
  approvedInventoryUrl: `https://github.com/Ding-Ding-Projects/material-browser/blob/${approvedSourceCommit}/apps/docs/approved-assets.json`,
  approvedInventorySha256: digest(approvedBytes),
  summaryLimitations: 'The images show only the listed captured states. They do not establish Windows installation, updates, physical display scale, complete accessibility, or any unlisted workflow.',
  images: staged,
};
await writeFile(resolve(root, 'public/evidence.json'), `${JSON.stringify(data, null, 2)}\n`);
console.log(`Staged ${staged.length} unchanged approved originals from ${approvedSourceCommit}; newest capture source is ${currentCaptureCommit}.`);
