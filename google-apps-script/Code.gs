const APP = {
  title: 'CloudVault',
  folderProperty: 'CLOUDVAULT_FOLDER_ID',
  saltProperty: 'CLOUDVAULT_ADMIN_SALT',
  hashProperty: 'CLOUDVAULT_ADMIN_HASH',
  sessionPrefix: 'CV_SESSION_',
  sessionSeconds: 21600,
  maxUploadBytes: 8 * 1024 * 1024
};

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle(APP.title)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function getAppStatus() {
  const props = PropertiesService.getScriptProperties();
  return { initialized: !!props.getProperty(APP.hashProperty) };
}

function setupAdmin(password) {
  if (PropertiesService.getScriptProperties().getProperty(APP.hashProperty)) {
    throw new Error('管理员已经初始化，请直接登录。');
  }
  if (typeof password !== 'string' || password.length < 12) {
    throw new Error('管理员密码至少需要 12 位。');
  }
  const props = PropertiesService.getScriptProperties();
  const salt = Utilities.getUuid() + Utilities.getUuid();
  props.setProperty(APP.saltProperty, salt);
  props.setProperty(APP.hashProperty, hashPassword_(password, salt));
  const existing = DriveApp.getFoldersByName('CloudVault-Storage');
  const folder = existing.hasNext() ? existing.next() : DriveApp.createFolder('CloudVault-Storage');
  props.setProperty(APP.folderProperty, folder.getId());
  return { ok: true, message: '管理员初始化成功。请妥善保存密码。' };
}

function login(password) {
  const props = PropertiesService.getScriptProperties();
  const salt = props.getProperty(APP.saltProperty);
  const expected = props.getProperty(APP.hashProperty);
  if (!salt || !expected) throw new Error('尚未初始化管理员。');
  if (hashPassword_(String(password || ''), salt) !== expected) {
    throw new Error('密码错误。');
  }
  const token = Utilities.getUuid() + Utilities.getUuid();
  CacheService.getScriptCache().put(APP.sessionPrefix + token, 'admin', APP.sessionSeconds);
  return { ok: true, token: token };
}

function logout(token) {
  if (token) CacheService.getScriptCache().remove(APP.sessionPrefix + token);
  return { ok: true };
}

function getPublicFiles() {
  const folder = getStorageFolder_();
  const files = [];
  const it = folder.getFiles();
  while (it.hasNext()) {
    const f = it.next();
    if (f.isTrashed()) continue;
    files.push(fileInfo_(f));
  }
  files.sort((a, b) => b.updated.localeCompare(a.updated));
  return files;
}

function uploadFile(token, name, mimeType, base64Data) {
  requireAdmin_(token);
  if (!name || typeof base64Data !== 'string') throw new Error('上传参数不完整。');
  const bytes = Utilities.base64Decode(base64Data);
  if (bytes.length > APP.maxUploadBytes) throw new Error('单个文件暂限 8 MB，请拆分后再上传。');
  const safeName = String(name).replace(/[\\/\\\\]/g, '_').slice(0, 180);
  const blob = Utilities.newBlob(bytes, mimeType || 'application/octet-stream', safeName);
  const file = getStorageFolder_().createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return fileInfo_(file);
}

function renameFile(token, fileId, newName) {
  requireAdmin_(token);
  if (!newName || /[\\/\\\\]/.test(newName)) throw new Error('文件名无效。');
  const file = getManagedFile_(fileId);
  file.setName(String(newName).slice(0, 180));
  return fileInfo_(file);
}

function deleteFile(token, fileId) {
  requireAdmin_(token);
  getManagedFile_(fileId).setTrashed(true);
  return { ok: true };
}

function getManagedFile_(fileId) {
  if (!fileId || typeof fileId !== 'string') throw new Error('文件编号无效。');
  // DriveApp Folder has no getFileById() method; retrieve by ID via DriveApp,
  // then verify that the file belongs to this application's storage folder.
  const file = DriveApp.getFileById(fileId);
  const folderId = getStorageFolder_().getId();
  const parents = file.getParents();
  let belongsToStorage = false;
  while (parents.hasNext()) {
    if (parents.next().getId() === folderId) {
      belongsToStorage = true;
      break;
    }
  }
  if (!belongsToStorage) throw new Error('该文件不属于 CloudVault 存储目录，操作已拒绝。');
  return file;
}

function fileInfo_(file) {
  return {
    id: file.getId(),
    name: file.getName(),
    size: file.getSize(),
    mimeType: file.getMimeType(),
    updated: file.getLastUpdated().toISOString(),
    url: 'https://drive.google.com/uc?export=download&id=' + encodeURIComponent(file.getId())
  };
}

function getStorageFolder_() {
  const id = PropertiesService.getScriptProperties().getProperty(APP.folderProperty);
  if (!id) throw new Error('存储目录尚未初始化。');
  return DriveApp.getFolderById(id);
}

function requireAdmin_(token) {
  if (!token || CacheService.getScriptCache().get(APP.sessionPrefix + token) !== 'admin') {
    throw new Error('登录已过期，请重新登录。');
  }
}

function hashPassword_(password, salt) {
  const digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    salt + password,
    Utilities.Charset.UTF_8
  );
  return Utilities.base64Encode(digest);
}
