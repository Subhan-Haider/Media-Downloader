import { guard } from '@/lib/lootops';
import { NextResponse } from 'next/server';
import { readDB, writeDB } from '@/lib/db';
import { notifyDiscord } from '@/lib/discord';

export async function GET() {
  const denied = await guard();
  if (denied) return denied;
  const db = readDB();
  return NextResponse.json({ 
    settings: db.settings || { autoDeleteDays: 2 },
    accessKeysRequired: db.accessKeys && db.accessKeys.length > 0
  });
}

export async function POST(req: Request) {
  const denied = await guard();
  if (denied) return denied;
  try {
    const { settings } = await req.json();
    const db = readDB();
    
    if (!db.settings) {
      db.settings = { autoDeleteDays: 2 };
    }
    
    if (typeof settings?.autoDeleteDays === 'number') {
      const oldValue = db.settings.autoDeleteDays;
      db.settings.autoDeleteDays = settings.autoDeleteDays;

      // 🔔 Discord: settings changed
      notifyDiscord({
        event: 'settings_changed',
        title: 'Auto-delete setting updated',
        url: '',
        id: 'settings',
        settingKey: 'autoDeleteDays',
        settingValue: settings.autoDeleteDays === 0
          ? 'Never (Keep Forever)'
          : `${settings.autoDeleteDays} day${settings.autoDeleteDays !== 1 ? 's' : ''}`,
      }).catch(() => {});
    }

    if (settings?.themeColor !== undefined) db.settings.themeColor = settings.themeColor;
    if (settings?.siteTitle !== undefined) db.settings.siteTitle = settings.siteTitle;
    if (settings?.siteDescription !== undefined) db.settings.siteDescription = settings.siteDescription;
    if (settings?.announcementText !== undefined) db.settings.announcementText = settings.announcementText;
    
    if (settings?.bannedIps !== undefined) db.settings.bannedIps = settings.bannedIps;
    if (settings?.maxFileSizeMB !== undefined) db.settings.maxFileSizeMB = settings.maxFileSizeMB;
    if (settings?.sponsorHtml !== undefined) db.settings.sponsorHtml = settings.sponsorHtml;

    
    writeDB(db);
    return NextResponse.json({ success: true, settings: db.settings });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
}
