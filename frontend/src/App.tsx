import React, { useState, useEffect, useCallback } from 'react';
import { uploadDocument, getDocuments, getDocument } from './api';

const VALID_EXTENSIONS = ['jpeg', 'jpg', 'png', 'pdf'];

type View = 'upload' | 'list' | 'detail';

function App() {
  const [view, setView] = useState<View>('upload');
  const [documents, setDocuments] = useState<any[]>([]);
  const [selectedDoc, setSelectedDoc] = useState<any>(null);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const fetchDocs = useCallback(async () => {
    try {
      const docs = await getDocuments();
      setDocuments(docs);
    } catch (e: any) {
      console.error('Failed to fetch documents:', e);
    }
  }, []);

  useEffect(() => {
    if (view === 'list') {
      fetchDocs();
      const interval = setInterval(fetchDocs, 5000);
      return () => clearInterval(interval);
    }
  }, [view, fetchDocs]);

  useEffect(() => {
    if (view === 'detail' && selectedDoc && selectedDoc.status === 'PROCESSING') {
      const interval = setInterval(async () => {
        const doc = await getDocument(selectedDoc.documentId);
        setSelectedDoc(doc);
        if (doc.status !== 'PROCESSING') clearInterval(interval);
      }, 5000);
      return () => clearInterval(interval);
    }
  }, [view, selectedDoc]);

  const handleUpload = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    setMessage('');
    const input = (e.currentTarget.elements.namedItem('file') as HTMLInputElement);
    const file = input?.files?.[0];
    if (!file) { setError('Please select a file'); return; }

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!VALID_EXTENSIONS.includes(ext)) {
      setError(`Unsupported format. Supported: ${VALID_EXTENSIONS.join(', ')}`);
      return;
    }

    setUploading(true);
    try {
      const result = await uploadDocument(file);
      setMessage(`Uploaded! Document ID: ${result.documentId}`);
      input.value = '';
    } catch (e: any) {
      setError(e.message);
    } finally {
      setUploading(false);
    }
  };

  const viewDetail = async (docId: string) => {
    const doc = await getDocument(docId);
    setSelectedDoc(doc);
    setView('detail');
  };

  const statusColor = (status: string) => {
    if (status === 'COMPLETED') return '#28a745';
    if (status === 'FAILED') return '#dc3545';
    return '#ffc107';
  };

  return (
    <div style={{ maxWidth: 900, margin: '0 auto', padding: 20, fontFamily: 'Arial, sans-serif' }}>
      <h1 style={{ borderBottom: '2px solid #333', paddingBottom: 10 }}>Intelligent Document Processing</h1>

      <nav style={{ marginBottom: 20 }}>
        <button onClick={() => setView('upload')} style={navBtn(view === 'upload')}>Upload</button>
        <button onClick={() => setView('list')} style={navBtn(view === 'list')}>Documents</button>
      </nav>

      {view === 'upload' && (
        <div>
          <h2>Upload Document</h2>
          <form onSubmit={handleUpload}>
            <input type="file" name="file" accept=".jpeg,.jpg,.png,.pdf" style={{ marginRight: 10 }} />
            <button type="submit" disabled={uploading} style={{ padding: '8px 20px', cursor: 'pointer' }}>
              {uploading ? 'Uploading...' : 'Upload'}
            </button>
          </form>
          {uploading && <p style={{ color: '#666' }}>⏳ Uploading document...</p>}
          {message && <p style={{ color: '#28a745', marginTop: 10 }}>{message}</p>}
          {error && <p style={{ color: '#dc3545', marginTop: 10 }}>{error}</p>}
          <p style={{ color: '#666', fontSize: 14, marginTop: 10 }}>Supported formats: JPEG, PNG, PDF</p>
        </div>
      )}

      {view === 'list' && (
        <div>
          <h2>Documents</h2>
          <button onClick={fetchDocs} style={{ marginBottom: 10, padding: '5px 15px', cursor: 'pointer' }}>Refresh</button>
          {documents.length === 0 ? (
            <p>No documents yet. Upload one to get started.</p>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid #333', textAlign: 'left' }}>
                  <th style={thStyle}>File Name</th>
                  <th style={thStyle}>Status</th>
                  <th style={thStyle}>Uploaded</th>
                  <th style={thStyle}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {documents.map((doc) => (
                  <tr key={doc.documentId} style={{ borderBottom: '1px solid #ddd' }}>
                    <td style={tdStyle}>{doc.fileName}</td>
                    <td style={tdStyle}>
                      <span style={{ color: statusColor(doc.status), fontWeight: 'bold' }}>{doc.status}</span>
                    </td>
                    <td style={tdStyle}>{new Date(doc.uploadedAt).toLocaleString()}</td>
                    <td style={tdStyle}>
                      <button onClick={() => viewDetail(doc.documentId)} style={{ cursor: 'pointer', padding: '4px 12px' }}>View</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {view === 'detail' && selectedDoc && (
        <div>
          <button onClick={() => setView('list')} style={{ marginBottom: 15, padding: '5px 15px', cursor: 'pointer' }}>← Back</button>
          <h2>{selectedDoc.fileName}</h2>
          <p>Status: <span style={{ color: statusColor(selectedDoc.status), fontWeight: 'bold' }}>{selectedDoc.status}</span></p>
          <p>Type: {selectedDoc.fileType?.toUpperCase()}</p>
          <p>Uploaded: {new Date(selectedDoc.uploadedAt).toLocaleString()}</p>

          {selectedDoc.status === 'PROCESSING' && <p style={{ color: '#ffc107' }}>⏳ Processing... (auto-refreshing)</p>}
          {selectedDoc.error && <p style={{ color: '#dc3545' }}>Error: {selectedDoc.error}</p>}

          {selectedDoc.extractedData && (
            <div style={{ marginTop: 20 }}>
              <h3>Extracted Data</h3>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid #333', textAlign: 'left' }}>
                    <th style={thStyle}>Key</th>
                    <th style={thStyle}>Value</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(selectedDoc.extractedData).map(([k, v]) => (
                    <tr key={k} style={{ borderBottom: '1px solid #ddd' }}>
                      <td style={tdStyle}>{k}</td>
                      <td style={tdStyle}>{typeof v === 'object' ? JSON.stringify(v) : String(v)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {selectedDoc.classification && (
            <div style={{ marginTop: 20 }}>
              <h3>Classification</h3>
              <p>Category: <strong>{selectedDoc.classification}</strong></p>
              {selectedDoc.classificationConfidence !== undefined && (
                <p>Confidence: {(selectedDoc.classificationConfidence * 100).toFixed(1)}%</p>
              )}
            </div>
          )}

          {selectedDoc.summary && (
            <div style={{ marginTop: 20 }}>
              <h3>Summary</h3>
              <p style={{ background: '#f5f5f5', padding: 15, borderRadius: 5, lineHeight: 1.6 }}>{selectedDoc.summary}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const navBtn = (active: boolean): React.CSSProperties => ({
  padding: '8px 20px',
  marginRight: 10,
  cursor: 'pointer',
  background: active ? '#333' : '#fff',
  color: active ? '#fff' : '#333',
  border: '1px solid #333',
  borderRadius: 4,
});

const thStyle: React.CSSProperties = { padding: '10px 8px' };
const tdStyle: React.CSSProperties = { padding: '10px 8px' };

export default App;
