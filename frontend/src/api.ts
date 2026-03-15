const API_BASE = 'https://g4oab81nyc.execute-api.us-east-1.amazonaws.com/prod';

export async function uploadDocument(file: File): Promise<{ documentId: string; uploadUrl: string }> {
  const resp = await fetch(`${API_BASE}/documents`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fileName: file.name }),
  });
  if (!resp.ok) {
    const err = await resp.json();
    throw new Error(err.error || 'Upload failed');
  }
  const data = await resp.json();

  // Upload file to S3 via presigned URL
  const ext = file.name.split('.').pop()?.toLowerCase();
  const mimeMap: Record<string, string> = {
    jpeg: 'image/jpeg', jpg: 'image/jpeg', png: 'image/png', pdf: 'application/pdf',
  };
  const putResp = await fetch(data.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': mimeMap[ext || ''] || 'application/octet-stream' },
    body: file,
  });
  if (!putResp.ok) throw new Error('Failed to upload file to S3');

  return data;
}

export async function getDocuments(): Promise<any[]> {
  const resp = await fetch(`${API_BASE}/documents`);
  const data = await resp.json();
  return data.documents || [];
}

export async function getDocument(id: string): Promise<any> {
  const resp = await fetch(`${API_BASE}/documents/${id}`);
  return resp.json();
}
