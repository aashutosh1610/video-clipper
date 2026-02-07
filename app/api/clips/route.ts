import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export async function GET() {
  try {
    const clipsDir = path.join(process.cwd(), 'public', 'clips');

    if (!fs.existsSync(clipsDir)) {
      return NextResponse.json({ clips: [] });
    }

    const files = fs.readdirSync(clipsDir)
      .filter(file => file.endsWith('.mp4'))
      .map(file => ({
        filename: file,
        url: `/clips/${file}`,
        createdAt: fs.statSync(path.join(clipsDir, file)).birthtime
      }))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    return NextResponse.json({ clips: files });
  } catch (error) {
    console.error('Error listing clips:', error);
    return NextResponse.json({ error: 'Failed to list clips' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const { filename } = await req.json();

    if (!filename) {
      return NextResponse.json({ error: 'Filename is required' }, { status: 400 });
    }

    const filePath = path.join(process.cwd(), 'public', 'clips', filename);

    // Security check to prevent directory traversal
    if (!filePath.startsWith(path.join(process.cwd(), 'public', 'clips'))) {
      return NextResponse.json({ error: 'Invalid file path' }, { status: 403 });
    }

    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
      return NextResponse.json({ success: true });
    } else {
      return NextResponse.json({ error: 'File not found' }, { status: 404 });
    }
  } catch (error) {
    console.error('Error deleting clip:', error);
    return NextResponse.json({ error: 'Failed to delete clip' }, { status: 500 });
  }
}
