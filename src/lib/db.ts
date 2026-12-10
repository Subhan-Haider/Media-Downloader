import fs from 'fs';
import path from 'path';
import { randomUUID } from 'node:crypto';

const DB_PATH = path.join(process.cwd(), 'data', 'db.json');
const SETTINGS_PATH = path.join(path.dirname(DB_PATH), 'settings.json');

export interface MediaItem {
  id: string; // The youtube ID or unique tempId
  title: string;
  url: string;
  filename: string; // e.g. "dQw4w9WgXcQ.mp4"
  status: 'queued' | 'downloading' | 'completed' | 'error';
  progress?: string;
  thumbnail?: string;
  duration?: string;
  error?: string;
  addedAt: number;
  isPrivate?: boolean;
  ownerKey?: string;
  userEmail?: string;
  userId?: string;
  neverExpire?: boolean;
  type?: 'video' | 'audio' | 'image';
}

export function isMediaRestricted(item: Pick<MediaItem, 'isPrivate' | 'ownerKey' | 'userEmail'>) {
  return !!item.ownerKey || item.isPrivate === true || (!!item.userEmail && item.isPrivate !== false);
}

export interface Subscription {
  id: string;
  url: string;
  title: string;
  addedAt: number;
}

export interface AccessKey {
  key: string;
  name: string;
  maxGb: number;
  usedGb: number;
  ownerEmail?: string;
  allowedEmails?: string[];
  isActive?: boolean;
}

export type UserRole = 'super_admin' | 'admin' | 'moderator' | 'vip' | 'user';

export interface UserRecord {
  id: string;
  email: string;
  name?: string;
  role: UserRole;
  totpSecret?: string;
  totpEnabled?: boolean;
  totpRequired?: boolean;
  preferred2FA?: 'totp' | 'email';
  backupCodes?: string[];
  emailOtpCode?: string;
  emailOtpExpires?: number;
  createdAt: number;
  lastLoginAt?: number;
  status?: 'active' | 'suspended';
  storageQuotaGb?: number; // -1 for unlimited, 10, 50, etc.
  spaceKey?: string;
}

export interface UserSettings extends Partial<UserRecord> {
  email: string;
  totpSecret?: string;
  totpEnabled?: boolean;
  emailOtpCode?: string;
  emailOtpExpires?: number;
  preferred2FA?: 'totp' | 'email';
  totpRequired?: boolean;
}

export interface FailedDownloadItem {
  id: string;
  url: string;
  title?: string;
  error: string;
  type?: string;
  quality?: string;
  failedAt: number;
  retryCount: number;
  lastRetriedAt?: number;
  isPrivate?: boolean;
  ownerKey?: string;
  userEmail?: string;
  userId?: string;
}

export interface DatabaseSchema {
  queue: MediaItem[];
  library: MediaItem[];
  subscriptions: Subscription[];
  failedDownloads?: FailedDownloadItem[];
  settings: {
    autoDeleteDays: number;
    enableWatermark?: boolean;
    enableImageZoomEnhance?: boolean;
    themeColor?: string;
    siteTitle?: string;
    siteDescription?: string;
    announcementText?: string;
    bannedIps?: string[];
    maxFileSizeMB?: number;
    sponsorHtml?: string;
    watermarkPosition?: 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left' | 'center';
    watermarkOpacity?: number;
    watermarkSize?: number;
    proxyUrl?: string;
  };
  notificationPreferences: Record<string, boolean>;
  admins: any[];
  whitelist?: any[];
  accessKeys?: AccessKey[];
  users?: UserRecord[];
}

const defaultSchema: DatabaseSchema = {
  queue: [],
  library: [],
  subscriptions: [],
  failedDownloads: [],
  settings: {
    autoDeleteDays: 2,
    enableWatermark: true,
    enableImageZoomEnhance: true,
    themeColor: '#0070f3',
    siteTitle: 'Media Downloader',
    siteDescription: 'Download your favorite media easily.',
    announcementText: '',
    bannedIps: [],
    maxFileSizeMB: 500,
    sponsorHtml: '',
    watermarkPosition: 'bottom-right',
    watermarkOpacity: 1.0,
    watermarkSize: 120,
  },
  notificationPreferences: {}, // empty = all enabled by default
  admins: ['setupg98@gmail.com'], // Default hardcoded admin
  accessKeys: [],
  users: [],
};

// Ensure db exists
export function initDB() {
  if (!fs.existsSync(path.dirname(DB_PATH))) {
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  }
  if (!fs.existsSync(DB_PATH)) {
    fs.writeFileSync(DB_PATH, JSON.stringify(defaultSchema, null, 2));
  }
}

export function readDB(): DatabaseSchema {
  initDB();
  let db: DatabaseSchema;
  try {
    const data = fs.readFileSync(DB_PATH, 'utf-8');
    db = JSON.parse(data) as DatabaseSchema;
  } catch (err) {
    db = structuredClone(defaultSchema);
  }
  try {
    const settings = JSON.parse(fs.readFileSync(SETTINGS_PATH, 'utf-8'));
    if (settings && typeof settings === 'object' && !Array.isArray(settings)) {
      db.settings = settings;
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  return db;
}

export function writeSettings(settings: NonNullable<DatabaseSchema['settings']>) {
  const temporaryPath = `${SETTINGS_PATH}.${randomUUID()}.tmp`;
  try {
    fs.writeFileSync(temporaryPath, JSON.stringify(settings, null, 2), { flag: 'wx' });
    fs.renameSync(temporaryPath, SETTINGS_PATH);
  } finally {
    fs.rmSync(temporaryPath, { force: true });
  }
}

export function writeDB(data: DatabaseSchema) {
  initDB();
  fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2));
}

// Helper methods

export function addToQueue(item: MediaItem) {
  const db = readDB();
  db.queue.push(item);
  writeDB(db);
}

export function updateQueueItem(id: string, updates: Partial<MediaItem>) {
  const db = readDB();
  const index = db.queue.findIndex(i => i.id === id);
  if (index !== -1) {
    db.queue[index] = { ...db.queue[index], ...updates };
    writeDB(db);
  }
}

export function moveToLibrary(id: string) {
  const db = readDB();
  const index = db.queue.findIndex(i => i.id === id);
  if (index !== -1) {
    const item = { ...db.queue[index], status: 'completed' as const, progress: 'Completed' };
    db.queue[index] = item;
    // Add or update in library
    const existingLibIdx = db.library.findIndex(i => i.id === id);
    if (existingLibIdx !== -1) {
      db.library[existingLibIdx] = { ...item };
    } else {
      db.library.push({ ...item });
    }
    if (db.failedDownloads) {
      db.failedDownloads = db.failedDownloads.filter(f => f.id !== id && f.url !== item.url);
    }

    // For space downloads, remove from queue immediately so it does not stay in Active Downloads
    if (item.ownerKey) {
      db.queue = db.queue.filter(i => i.id !== id);
    }

    // Save successful link
    try {
      if (item.url) {
        fs.appendFileSync(path.join(process.cwd(), 'data', 'successful_downloads.txt'), item.url + '\n');
      }
    } catch (e) {
      console.error('Failed to save successful download link:', e);
    }

    writeDB(db);
  }
}

export function clearErrorsFromQueue() {
  const db = readDB();
  db.queue = db.queue.filter(i => i.status !== 'error' && i.status !== 'completed');
  writeDB(db);
}

export function clearAllQueue() {
  const db = readDB();
  db.queue = [];
  writeDB(db);
}

export function cleanupOldMedia() {
  const db = readDB();
  const days = db.settings?.autoDeleteDays ?? 2;

  if (days <= 0) return; // Disabled

  const now = Date.now();
  const threshold = days * 24 * 60 * 60 * 1000;
  let changed = false;

  const filterOld = (item: MediaItem) => {
    if (item.neverExpire || !item.addedAt || item.addedAt <= 0) return true;
    const itemAddedAt = item.addedAt < 10000000000 ? item.addedAt * 1000 : item.addedAt;
    if (now - itemAddedAt > threshold) {
      if (item.filename) {
        const filePath = path.join(process.cwd(), 'data', 'library', item.filename);
        if (fs.existsSync(filePath)) {
          try { fs.unlinkSync(filePath); } catch (e) { }
        }
      }
      changed = true;
      return false;
    }
    return true;
  };

  db.library = db.library.filter(filterOld);

  db.queue = db.queue.filter(item => {
    if (!item.addedAt || item.addedAt <= 0) return true;
    const itemAddedAt = item.addedAt < 10000000000 ? item.addedAt * 1000 : item.addedAt;
    if ((item.status === 'completed' || item.status === 'error') && (now - itemAddedAt > threshold)) {
      changed = true;
      return false;
    }
    return true;
  });

  if (changed) {
    writeDB(db);
  }
}

export function syncDiskLibrary() {
  const db = readDB();
  const libraryDir = path.join(process.cwd(), 'data', 'library');
  if (!fs.existsSync(libraryDir)) return;

  try {
    const files = fs.readdirSync(libraryDir);
    let changed = false;

    for (const filename of files) {
      if (!filename || filename.startsWith('.') || filename.endsWith('.txt')) continue;
      const exists = db.library.some(i => i.filename === filename);
      if (!exists) {
        const ext = path.extname(filename).toLowerCase();
        const isVideo = ['.mp4', '.webm', '.mkv', '.mov', '.avi'].includes(ext);
        const isImage = ['.jpg', '.jpeg', '.png', '.webp', '.avif', '.gif'].includes(ext);
        const isAudio = ['.mp3', '.m4a', '.wav', '.flac', '.aac'].includes(ext);
        if (!isVideo && !isImage && !isAudio) continue;

        const crypto = require('crypto');
        const id = crypto.createHash('md5').update(filename).digest('hex').substring(0, 16);
        const cleanTitle = path.basename(filename, ext).replace(/[-_]/g, ' ');

        const adminEmail = db.admins?.[0]?.email || 'setupg98@gmail.com';
        db.library.push({
          id,
          url: 'local',
          title: cleanTitle,
          filename,
          status: 'completed',
          progress: 'Completed',
          addedAt: Date.now(),
          isPrivate: false,
          userEmail: adminEmail,
          neverExpire: true,
          type: isVideo ? 'video' : isImage ? 'image' : 'audio'
        });
        changed = true;
      }
    }

    // Auto-link posters to matching video filenames
    for (const item of db.library) {
      if (!item.thumbnail && item.filename) {
        const ext = path.extname(item.filename).toLowerCase();
        if (['.mp4', '.webm', '.mkv', '.mov'].includes(ext)) {
          const baseName = path.basename(item.filename, ext);
          const matchingPoster = db.library.find(i => 
            i.filename &&
            ['.jpg', '.jpeg', '.png', '.webp'].includes(path.extname(i.filename).toLowerCase()) &&
            (i.filename.startsWith(baseName + '-poster') || i.filename.startsWith(baseName + '-landscape') || i.filename.startsWith(baseName + '-backdrop'))
          );
          if (matchingPoster) {
            item.thumbnail = `/api/media/${matchingPoster.id}`;
            changed = true;
          }
        }
      }
    }

    if (changed) {
      writeDB(db);
    }
  } catch (e) {
    console.error('Error syncing disk library:', e);
  }
}

export type AdminRole = 'super' | 'full' | 'limited';

export interface AdminUser {
  email: string;
  role: AdminRole;
}

export function getAdmins(): AdminUser[] {
  const db = readDB();
  let admins: any[] = db.admins;

  const defaultEmails = [
    'setupg98@gmail.com',
  ];

  if (!admins || !Array.isArray(admins) || admins.length === 0) {
    admins = defaultEmails.map(email => ({ email, role: 'super' as const }));
    setAdmins(admins);
    return admins;
  }

  // Migration: Normalize all admin records to AdminUser objects with lowercased email
  let changed = false;
  const normalized: AdminUser[] = [];

  for (const item of admins) {
    let email = '';
    let role: AdminRole = 'limited';
    if (typeof item === 'string') {
      changed = true;
      email = item.trim().toLowerCase();
      role = email === 'setupg98@gmail.com' ? 'super' : 'limited';
    } else if (item && typeof item === 'object' && item.email) {
      email = item.email.trim().toLowerCase();
      role = item.role || 'limited';
    }

    if (email) {
      // ONLY setupg98@gmail.com is allowed to be super admin - all other super admins are deleted
      if (role === 'super' && email !== 'setupg98@gmail.com') {
        changed = true;
        continue;
      }
      normalized.push({
        email,
        role: email === 'setupg98@gmail.com' ? 'super' : role
      });
    }
  }

  // Ensure all recognized admin emails are always present in the admin list
  for (const def of defaultEmails) {
    if (!normalized.some(a => a.email.toLowerCase() === def.toLowerCase())) {
      normalized.push({ email: def, role: 'super' });
      changed = true;
    }
  }

  if (changed) {
    setAdmins(normalized);
  }

  return normalized;
}

export function setAdmins(admins: AdminUser[]) {
  const db = readDB();
  db.admins = admins;
  writeDB(db);
}

export function getUsers(): UserRecord[] {
  const db = readDB();
  const admins = getAdmins();
  const users: UserRecord[] = [];
  const existingUsers = (db.users || []) as any[];

  // Normalize existing users
  for (const u of existingUsers) {
    if (!u || !u.email) continue;
    const lowerEmail = u.email.trim().toLowerCase();
    const adminMatch = admins.find(a => a.email.toLowerCase() === lowerEmail);

    let resolvedRole: UserRole = u.role || 'user';
    if (adminMatch) {
      if (adminMatch.role === 'super') resolvedRole = 'super_admin';
      else if (adminMatch.role === 'full') resolvedRole = 'admin';
      else if (adminMatch.role === 'limited') resolvedRole = 'moderator';
    }
    // Only setupg98@gmail.com is allowed as super_admin
    if (resolvedRole === 'super_admin' && lowerEmail !== 'setupg98@gmail.com') {
      resolvedRole = 'user';
    }

    users.push({
      id: u.id || ('usr_' + Math.random().toString(36).substring(2, 10)),
      email: lowerEmail,
      name: u.name,
      role: resolvedRole,
      totpSecret: u.totpSecret,
      totpEnabled: !!u.totpEnabled,
      totpRequired: !!u.totpRequired,
      preferred2FA: u.preferred2FA || 'totp',
      backupCodes: u.backupCodes || [],
      emailOtpCode: u.emailOtpCode,
      emailOtpExpires: u.emailOtpExpires,
      createdAt: u.createdAt || Date.now(),
      lastLoginAt: u.lastLoginAt,
      status: u.status || 'active',
      storageQuotaGb: u.storageQuotaGb ?? (resolvedRole === 'super_admin' || resolvedRole === 'admin' ? -1 : 25),
      spaceKey: u.spaceKey,
    });
  }

  // Ensure all admins are in the users list
  for (const admin of admins) {
    const lowerEmail = admin.email.toLowerCase();
    if (!users.some(u => u.email === lowerEmail)) {
      const resolvedRole: UserRole = admin.role === 'super' ? 'super_admin' : admin.role === 'full' ? 'admin' : 'moderator';
      users.push({
        id: 'usr_' + Math.random().toString(36).substring(2, 10),
        email: lowerEmail,
        role: resolvedRole,
        totpEnabled: false,
        totpRequired: false,
        preferred2FA: 'totp',
        backupCodes: [],
        createdAt: Date.now(),
        status: 'active',
        storageQuotaGb: -1,
      });
    }
  }

  return users;
}

export function getUserByEmail(email: string): UserRecord | null {
  if (!email) return null;
  const users = getUsers();
  const lower = email.trim().toLowerCase();
  return users.find(u => u.email === lower) || null;
}

export function saveUser(userData: Partial<UserRecord> & { email: string }): UserRecord {
  const db = readDB();
  db.users = (db.users || []) as any[];
  const lowerEmail = userData.email.trim().toLowerCase();

  const existingIdx = db.users.findIndex(u => u.email?.toLowerCase() === lowerEmail);
  const now = Date.now();

  let updatedUser: UserRecord;
  if (existingIdx !== -1) {
    updatedUser = {
      ...db.users[existingIdx],
      ...userData,
      email: lowerEmail,
      id: db.users[existingIdx].id || userData.id || ('usr_' + Math.random().toString(36).substring(2, 10)),
      role: userData.role || db.users[existingIdx].role || 'user',
    };
    db.users[existingIdx] = updatedUser;
  } else {
    updatedUser = {
      id: userData.id || ('usr_' + Math.random().toString(36).substring(2, 10)),
      email: lowerEmail,
      name: userData.name,
      role: userData.role || 'user',
      totpSecret: userData.totpSecret,
      totpEnabled: !!userData.totpEnabled,
      totpRequired: !!userData.totpRequired,
      preferred2FA: userData.preferred2FA || 'totp',
      backupCodes: userData.backupCodes || [],
      emailOtpCode: userData.emailOtpCode,
      emailOtpExpires: userData.emailOtpExpires,
      createdAt: userData.createdAt || now,
      lastLoginAt: userData.lastLoginAt,
      status: userData.status || 'active',
      storageQuotaGb: userData.storageQuotaGb ?? 25,
      spaceKey: userData.spaceKey,
    };
    db.users.push(updatedUser);
  }

  // Synchronize admin list if role changed
  const admins = getAdmins();
  const adminIdx = admins.findIndex(a => a.email.toLowerCase() === lowerEmail);
  if (updatedUser.role === 'super_admin' || updatedUser.role === 'admin' || updatedUser.role === 'moderator') {
    const adminRole: AdminRole = updatedUser.role === 'super_admin' ? 'super' : updatedUser.role === 'admin' ? 'full' : 'limited';
    if (adminIdx !== -1) {
      admins[adminIdx].role = adminRole;
    } else {
      admins.push({ email: lowerEmail, role: adminRole });
    }
    db.admins = admins;
  } else if (adminIdx !== -1 && admins[adminIdx].role !== 'super') {
    // Demoted from admin
    db.admins = admins.filter(a => a.email.toLowerCase() !== lowerEmail);
  }

  writeDB(db);
  return updatedUser;
}

export function deleteUserRecord(email: string): boolean {
  const db = readDB();
  const lower = email.trim().toLowerCase();

  // Super admins cannot be deleted
  const defaultSuperAdmins = ['setupg98@gmail.com'];
  if (defaultSuperAdmins.includes(lower)) {
    return false;
  }

  const admins = getAdmins();
  const targetAdmin = admins.find(a => a.email.toLowerCase() === lower);
  if (targetAdmin?.role === 'super') {
    return false;
  }

  db.users = ((db.users || []) as any[]).filter(u => u.email?.toLowerCase() !== lower);
  db.admins = admins.filter(a => a.email.toLowerCase() !== lower);
  writeDB(db);
  return true;
}

export function getFailedDownloads(): FailedDownloadItem[] {
  const db = readDB();
  return db.failedDownloads || [];
}

export function addFailedDownload(item: Omit<FailedDownloadItem, 'failedAt' | 'retryCount'> & { failedAt?: number, retryCount?: number }) {
  const db = readDB();
  if (!db.failedDownloads) db.failedDownloads = [];

  // If URL already exists in failed downloads, update the error and timestamp
  const existingIdx = db.failedDownloads.findIndex(f => f.url === item.url || f.id === item.id);
  if (existingIdx !== -1) {
    db.failedDownloads[existingIdx] = {
      ...db.failedDownloads[existingIdx],
      error: item.error || db.failedDownloads[existingIdx].error,
      title: item.title || db.failedDownloads[existingIdx].title,
      failedAt: Date.now(),
      type: item.type || db.failedDownloads[existingIdx].type,
      quality: item.quality || db.failedDownloads[existingIdx].quality,
      isPrivate: item.isPrivate ?? db.failedDownloads[existingIdx].isPrivate,
      ownerKey: item.ownerKey ?? db.failedDownloads[existingIdx].ownerKey,
    };
  } else {
    db.failedDownloads.unshift({
      id: item.id,
      url: item.url,
      title: item.title,
      error: item.error,
      type: item.type || 'video',
      quality: item.quality || '1080',
      failedAt: item.failedAt || Date.now(),
      retryCount: item.retryCount || 0,
      isPrivate: item.isPrivate,
      ownerKey: item.ownerKey,
    });
  }

  // Cap at 200 failed items
  if (db.failedDownloads.length > 200) {
    db.failedDownloads = db.failedDownloads.slice(0, 200);
  }
  writeDB(db);
}

export function removeFailedDownload(idOrUrl: string) {
  const db = readDB();
  if (!db.failedDownloads) return;
  db.failedDownloads = db.failedDownloads.filter(f => f.id !== idOrUrl && f.url !== idOrUrl);
  writeDB(db);
}

export function clearFailedDownloads() {
  const db = readDB();
  db.failedDownloads = [];
  writeDB(db);
}

export function incrementFailedDownloadRetry(idOrUrl: string) {
  const db = readDB();
  if (!db.failedDownloads) return;
  const item = db.failedDownloads.find(f => f.id === idOrUrl || f.url === idOrUrl);
  if (item) {
    item.retryCount = (item.retryCount || 0) + 1;
    item.lastRetriedAt = Date.now();
    writeDB(db);
  }
}
